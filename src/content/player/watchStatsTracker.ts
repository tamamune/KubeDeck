import { updateWatchStats } from '../../shared/storage';
import { fetchVideoMetaFromMain } from './playerBridge';
import { getMainVideo, isAdCurrentlyPlaying } from './types';

const FLUSH_INTERVAL_SECONDS = 15;
const COMPLETION_RATIO = 0.85;

let tickTimer: number | null = null;
let globalListenersAttached = false;

let activeVideoId = '';
let activeChannelId = '';
let activeChannelTitle = '';
let metaFetchedForVideoId = '';

let pendingSec = 0;
let pendingVideoCount = 0;
let pendingCompleted = 0;
let currentVideoWatchSec = 0;

const countedVideoIds = new Set<string>();
const completedVideoIds = new Set<string>();
const flushHooks = new Set<() => void>();
let flushQueue: Promise<void> = Promise.resolve();

/**
 * 視聴統計の定期フラッシュ（15秒・動画切替・非表示・pagehide）に相乗りするコールバックを登録する
 */
export function registerWatchStatsFlushHook(callback: () => void): () => void {
  flushHooks.add(callback);
  return () => {
    flushHooks.delete(callback);
  };
}

function invokeFlushHooks(): void {
  for (const hook of flushHooks) {
    try {
      hook();
    } catch {
      // 個別フックの例外で他の保存処理を止めない
    }
  }
}

/**
 * 現在の年月キー（"YYYY-MM"）を取得する
 */
function getYearMonthKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/**
 * DOM からチャンネルIDとチャンネル名をフォールバック取得する
 */
function readChannelFromDom(): { channelId: string; channelTitle: string } {
  const link =
    document.querySelector<HTMLAnchorElement>('ytd-watch-metadata ytd-channel-name a[href]') ??
    document.querySelector<HTMLAnchorElement>('#owner ytd-channel-name a[href]');
  const title = link?.textContent?.trim() ?? '';
  const href = link?.getAttribute('href') ?? '';
  const m = href.match(/\/channel\/(UC[\w-]+)/i);
  if (m) {
    return { channelId: m[1], channelTitle: title };
  }
  const cleanHref = href.split('?')[0].replace(/\/$/, '').trim();
  return { channelId: cleanHref, channelTitle: title };
}

/**
 * 未反映の視聴統計を WatchStatsStore へ差分保存する
 */
function flushPendingStats(): void {
  invokeFlushHooks();
  if (pendingSec <= 0 && pendingVideoCount <= 0 && pendingCompleted <= 0) {
    return;
  }

  let channelId = activeChannelId;
  let channelTitle = activeChannelTitle;
  if (!channelId) {
    const domCh = readChannelFromDom();
    channelId = domCh.channelId;
    channelTitle = channelTitle || domCh.channelTitle;
    if (channelId) {
      activeChannelId = channelId;
      activeChannelTitle = channelTitle;
    }
  }
  // チャンネルIDが未確定の場合は次回フラッシュへ持ち越す（動画切替時でも安全に保持）
  if (!channelId) {
    return;
  }

  const deltaSec = pendingSec;
  const deltaVideos = pendingVideoCount;
  const deltaCompleted = pendingCompleted;
  pendingSec = 0;
  pendingVideoCount = 0;
  pendingCompleted = 0;

  const now = Date.now();
  const nowDate = new Date(now);
  const ym = getYearMonthKey(nowDate);
  const hourKey = String(nowDate.getHours());

  flushQueue = flushQueue
    .then(async () => {
      await updateWatchStats((current) => {
        const monthly = { ...current.monthly };
        const monthMap = { ...(monthly[ym] ?? {}) };
        const prev = monthMap[channelId];
        monthMap[channelId] = {
          channelId,
          channelTitle: channelTitle || prev?.channelTitle || channelId,
          lastWatchedAt: now,
          totalWatchSec: (prev?.totalWatchSec ?? 0) + deltaSec,
          videoCount: (prev?.videoCount ?? 0) + deltaVideos,
          completedCount: (prev?.completedCount ?? 0) + deltaCompleted,
        };
        monthly[ym] = monthMap;

        const hourlyWatchSec = { ...current.hourlyWatchSec };
        if (deltaSec > 0) {
          hourlyWatchSec[hourKey] = (hourlyWatchSec[hourKey] ?? 0) + deltaSec;
        }

        const channelLastWatched = {
          ...current.channelLastWatched,
          [channelId]: now,
        };

        return { monthly, hourlyWatchSec, channelLastWatched };
      });
    })
    .catch(() => {
      // ストレージ書き込みエラー時は次回以降の計測を継続する
    });
}

function handleVisibilityChange(): void {
  if (document.visibilityState === 'hidden') {
    flushPendingStats();
  }
}

function handlePageHide(): void {
  flushPendingStats();
}

function ensureGlobalListeners(): void {
  if (globalListenersAttached) return;
  globalListenersAttached = true;
  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pagehide', handlePageHide);
}

function onTick(): void {
  if (!activeVideoId) return;
  if (document.visibilityState !== 'visible') return;
  if (isAdCurrentlyPlaying()) return;

  const video = getMainVideo();
  if (!video || video.paused || video.ended) return;

  // 実再生秒数をカウント
  pendingSec += 1;
  currentVideoWatchSec += 1;

  // 同一動画の初回再生カウント
  if (!countedVideoIds.has(activeVideoId)) {
    countedVideoIds.add(activeVideoId);
    pendingVideoCount += 1;
  }

  // 85% 到達で視聴完了カウント（重複防止）
  const duration = Number(video.duration || 0);
  if (
    duration > 0 &&
    !completedVideoIds.has(activeVideoId) &&
    (video.currentTime >= duration * COMPLETION_RATIO ||
      currentVideoWatchSec >= duration * COMPLETION_RATIO)
  ) {
    completedVideoIds.add(activeVideoId);
    pendingCompleted += 1;
  }

  // 15秒ごとに差分保存
  if (pendingSec >= FLUSH_INTERVAL_SECONDS) {
    flushPendingStats();
  }
}

/**
 * 視聴統計トラッカーを開始・更新する
 */
export function updateWatchStatsTracker(videoId: string): void {
  if (!videoId) {
    resetWatchStatsTracker();
    return;
  }

  ensureGlobalListeners();

  if (videoId !== activeVideoId) {
    // 動画切替前に前動画の差分を保存
    flushPendingStats();
    activeVideoId = videoId;
    activeChannelId = '';
    activeChannelTitle = '';
    metaFetchedForVideoId = '';
    currentVideoWatchSec = 0;
  }

  if (metaFetchedForVideoId !== videoId) {
    metaFetchedForVideoId = videoId;
    void fetchVideoMetaFromMain().then((meta) => {
      if (!meta || activeVideoId !== videoId) return;
      if (meta.channelId) {
        activeChannelId = meta.channelId;
      }
      if (meta.channelTitle) {
        activeChannelTitle = meta.channelTitle;
      }
      if (!activeChannelId) {
        const domCh = readChannelFromDom();
        if (domCh.channelId) {
          activeChannelId = domCh.channelId;
          activeChannelTitle = activeChannelTitle || domCh.channelTitle;
        }
      }
    });
  }

  if (tickTimer === null) {
    tickTimer = window.setInterval(onTick, 1000);
  }
}

/**
 * 視聴統計トラッカーを停止・フラッシュする
 */
export function resetWatchStatsTracker(): void {
  flushPendingStats();
  activeVideoId = '';
  activeChannelId = '';
  activeChannelTitle = '';
  metaFetchedForVideoId = '';
  currentVideoWatchSec = 0;
  if (tickTimer !== null) {
    window.clearInterval(tickTimer);
    tickTimer = null;
  }
}
