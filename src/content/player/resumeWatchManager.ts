import {
  loadResumeCompletedVideoIds,
  loadResumeWatchList,
  recordResumeCompletedVideoId,
  removeResumeCompletedVideoId,
  saveResumeWatchList,
} from '../../shared/storage';
import { ExtensionSettings, ResumeWatchEntry } from '../../shared/types';
import { fetchVideoMetaFromMain } from './playerBridge';
import {
  formatSecondsToTime,
  getMainVideo,
  getMoviePlayer,
  isAdCurrentlyPlaying,
} from './types';
import { registerWatchStatsFlushHook } from './watchStatsTracker';

const RESUME_TOAST_CLASS = 'ytc-resume-toast';
const MIN_SAVE_POSITION_SEC = 30;
const AUTO_SEEK_DIFF_SEC = 10;
const COMPLETE_REMAINING_SEC = 60;

let activeVideoId = '';
let activeMeta: {
  title: string;
  channelId: string;
  channelTitle: string;
  durationSec: number;
} | null = null;
let latestSettings: ExtensionSettings | null = null;

let cachedList: ResumeWatchEntry[] = [];
let cachedCompleted: Record<string, number> = {};
let listLoaded = false;

let flushHookRegistered = false;
let pauseListenerVideo: HTMLVideoElement | null = null;
let autoSeekAttemptedForVideoId = '';
let toastTimer: number | null = null;
let saveQueue: Promise<void> = Promise.resolve();

function normalizeKey(raw: string): string {
  return raw.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
}

function hasExplicitTimeParam(): boolean {
  const params = new URLSearchParams(location.search);
  return params.has('t') || params.has('start');
}

function readChannelFromDom(): { channelId: string; channelTitle: string } {
  const link =
    document.querySelector<HTMLAnchorElement>('ytd-watch-metadata ytd-channel-name a[href]') ??
    document.querySelector<HTMLAnchorElement>('#owner ytd-channel-name a[href]');
  const channelTitle = link?.textContent?.trim() ?? '';
  const href = link?.getAttribute('href') ?? '';
  const m = href.match(/\/channel\/(UC[\w-]+)/i);
  return {
    channelId: m ? m[1] : '',
    channelTitle,
  };
}

function isChannelInTargetFolders(
  settings: ExtensionSettings,
  channelId: string,
): boolean {
  const targetIds = settings.player.resumeWatch.targetFolderIds;
  if (!targetIds || targetIds.length === 0 || !channelId) return false;
  const targetSet = new Set(targetIds);
  const candidates = [normalizeKey(`/channel/${channelId}`), normalizeKey(channelId)];
  return settings.subscriptionFolders.folders.some(
    (f) => targetSet.has(f.id) && f.channelKeys.some((k) => candidates.includes(normalizeKey(k))),
  );
}

function removeResumeToast(): void {
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }
  document.querySelectorAll(`.${RESUME_TOAST_CLASS}`).forEach((el) => el.remove());
}

/**
 * プレイヤー左上に「前回の続きから再開」軽量トーストを表示する
 */
function showResumeToast(savedSec: number): void {
  removeResumeToast();
  const host = getMoviePlayer() ?? document.body;

  const toast = document.createElement('div');
  toast.className = RESUME_TOAST_CLASS;

  const text = document.createElement('span');
  text.textContent = `前回の続き ${formatSecondsToTime(savedSec)} から再開しました`;

  const restartBtn = document.createElement('button');
  restartBtn.type = 'button';
  restartBtn.className = 'ytc-resume-toast-btn';
  restartBtn.textContent = '最初から見る';
  restartBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const video = getMainVideo();
    if (video) {
      video.currentTime = 0;
    }
    removeResumeToast();
  });

  toast.append(text, restartBtn);
  host.appendChild(toast);

  toastTimer = window.setTimeout(() => {
    removeResumeToast();
  }, 5000);
}

function enqueueSaveList(next: ResumeWatchEntry[], maxEntries: number): void {
  cachedList = next;
  saveQueue = saveQueue
    .then(async () => {
      cachedList = await saveResumeWatchList(next, maxEntries);
    })
    .catch(() => {
      // 無視
    });
}

/**
 * 現在の再生位置を視聴中リストへ記録・または完了時に自動消去する
 */
function persistCurrentPosition(forceRemoveIfComplete = true): void {
  if (!activeVideoId || !latestSettings) return;
  const cfg = latestSettings.player.resumeWatch;
  if (!cfg.enabled) return;
  if (isAdCurrentlyPlaying()) return;

  const video = getMainVideo();
  if (!video) return;

  const durationSec = Number(video.duration);
  // ライブ配信中や duration 不定の動画は対象外
  if (!Number.isFinite(durationSec) || durationSec <= 0) return;

  const currentTimeSec = Number(video.currentTime || 0);
  if (!Number.isFinite(currentTimeSec)) return;

  const videoId = activeVideoId;
  const existing = cachedList.find((e) => e.videoId === videoId);
  const pinned = Boolean(existing?.pinned);

  // 完了判定：進捗率が completionThreshold 以上 または 残り60秒未満
  const progress = currentTimeSec / durationSec;
  const remaining = durationSec - currentTimeSec;
  if (forceRemoveIfComplete && (progress >= cfg.completionThreshold || remaining < COMPLETE_REMAINING_SEC)) {
    if (existing) {
      enqueueSaveList(
        cachedList.filter((e) => e.videoId !== videoId),
        cfg.maxEntries,
      );
    }
    if (!cachedCompleted[videoId]) {
      cachedCompleted[videoId] = Date.now();
      void recordResumeCompletedVideoId(videoId);
    }
    return;
  }

  // 再生位置30秒未満は対象外（手動ピン留めを除く）
  if (!pinned && currentTimeSec < MIN_SAVE_POSITION_SEC) return;

  const domCh = readChannelFromDom();
  const channelId = activeMeta?.channelId || domCh.channelId || existing?.channelId || '';
  const channelTitle = activeMeta?.channelTitle || domCh.channelTitle || existing?.channelTitle || '';
  const title =
    activeMeta?.title ||
    existing?.title ||
    document.title.replace(/\s*-\s*YouTube\s*$/, '').trim() ||
    videoId;

  const qualifies =
    pinned ||
    durationSec >= cfg.minDurationSec ||
    isChannelInTargetFolders(latestSettings, channelId);
  if (!qualifies) return;

  const entry: ResumeWatchEntry = {
    videoId,
    title,
    channelId,
    channelTitle,
    thumbnailUrl: existing?.thumbnailUrl || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    currentTimeSec: Math.floor(currentTimeSec),
    durationSec: Math.floor(durationSec),
    updatedAt: Date.now(),
    ...(pinned ? { pinned: true } : {}),
  };

  const nextList = [entry, ...cachedList.filter((e) => e.videoId !== videoId)];
  enqueueSaveList(nextList, cfg.maxEntries);
}

/**
 * 動画オープン時に保存済み再生位置と現在位置が10秒以上ズレていれば自動シークする
 */
function tryAutoSeek(videoId: string): void {
  if (!latestSettings || !listLoaded) return;
  const cfg = latestSettings.player.resumeWatch;
  if (!cfg.enabled || !cfg.autoSeekOnOpen) return;
  if (autoSeekAttemptedForVideoId === videoId) return;
  if (hasExplicitTimeParam()) {
    autoSeekAttemptedForVideoId = videoId;
    return;
  }

  const entry = cachedList.find((e) => e.videoId === videoId);
  if (!entry || entry.currentTimeSec < MIN_SAVE_POSITION_SEC) return;

  const video = getMainVideo();
  if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
  if (isAdCurrentlyPlaying()) return;

  autoSeekAttemptedForVideoId = videoId;
  const diff = Math.abs(video.currentTime - entry.currentTimeSec);
  if (diff >= AUTO_SEEK_DIFF_SEC) {
    const safeTarget = Math.min(entry.currentTimeSec, Math.max(0, video.duration - 5));
    if (safeTarget >= MIN_SAVE_POSITION_SEC) {
      video.currentTime = safeTarget;
      showResumeToast(safeTarget);
    }
  }
}

function handlePause(): void {
  persistCurrentPosition();
}

function ensurePauseListener(video: HTMLVideoElement): void {
  if (pauseListenerVideo === video) return;
  if (pauseListenerVideo) {
    pauseListenerVideo.removeEventListener('pause', handlePause);
  }
  pauseListenerVideo = video;
  video.addEventListener('pause', handlePause);
}

/**
 * 現在の動画が視聴中リストに手動ピン留めされているか返す
 */
export function isCurrentVideoResumePinned(videoId: string): boolean {
  if (!videoId) return false;
  return Boolean(cachedList.find((e) => e.videoId === videoId)?.pinned);
}

/**
 * 現在の動画の視聴中リスト手動ピン留めを切り替える（短尺でも位置記憶可能）
 */
export async function toggleCurrentVideoResumePin(
  videoId: string,
  settings: ExtensionSettings,
): Promise<boolean> {
  if (!videoId) return false;
  latestSettings = settings;
  const list = await loadResumeWatchList(settings.player.resumeWatch.maxEntries);
  cachedList = list;
  listLoaded = true;

  const existing = cachedList.find((e) => e.videoId === videoId);
  if (existing?.pinned) {
    enqueueSaveList(
      cachedList.filter((e) => e.videoId !== videoId),
      settings.player.resumeWatch.maxEntries,
    );
    return false;
  }

  const video = getMainVideo();
  const durationSec = video && Number.isFinite(video.duration) && video.duration > 0
    ? Math.floor(video.duration)
    : (existing?.durationSec ?? 0);
  const currentTimeSec = video && Number.isFinite(video.currentTime)
    ? Math.floor(video.currentTime)
    : (existing?.currentTimeSec ?? 0);
  const domCh = readChannelFromDom();

  const nextEntry: ResumeWatchEntry = {
    videoId,
    title:
      activeMeta?.title ||
      existing?.title ||
      document.title.replace(/\s*-\s*YouTube\s*$/, '').trim() ||
      videoId,
    channelId: activeMeta?.channelId || domCh.channelId || existing?.channelId || '',
    channelTitle: activeMeta?.channelTitle || domCh.channelTitle || existing?.channelTitle || '',
    thumbnailUrl: existing?.thumbnailUrl || `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    currentTimeSec,
    durationSec,
    updatedAt: Date.now(),
    pinned: true,
  };

  delete cachedCompleted[videoId];
  await removeResumeCompletedVideoId(videoId);
  enqueueSaveList(
    [nextEntry, ...cachedList.filter((e) => e.videoId !== videoId)],
    settings.player.resumeWatch.maxEntries,
  );
  return true;
}

/**
 * 視聴中リスト（確実な続きから再生）マネージャを更新する
 */
export function updateResumeWatchManager(
  videoId: string,
  settings: ExtensionSettings,
): void {
  latestSettings = settings;
  if (!videoId) {
    resetResumeWatchManager();
    return;
  }

  if (!flushHookRegistered) {
    flushHookRegistered = true;
    // watchStatsTracker の定期フラッシュ（15秒・遷移・非表示・pagehide）に相乗り
    registerWatchStatsFlushHook(() => {
      persistCurrentPosition();
    });
  }

  if (videoId !== activeVideoId) {
    if (activeVideoId) {
      persistCurrentPosition();
    }
    activeVideoId = videoId;
    activeMeta = null;
    autoSeekAttemptedForVideoId = '';
    removeResumeToast();

    void Promise.all([
      loadResumeWatchList(settings.player.resumeWatch.maxEntries),
      loadResumeCompletedVideoIds(),
      fetchVideoMetaFromMain(),
    ]).then(([list, completed, meta]) => {
      if (activeVideoId !== videoId) return;
      cachedList = list;
      cachedCompleted = completed;
      listLoaded = true;
      if (meta) {
        activeMeta = {
          title: meta.title,
          channelId: meta.channelId,
          channelTitle: meta.channelTitle,
          durationSec: meta.duration,
        };
      }
      tryAutoSeek(videoId);
    });
  } else if (listLoaded) {
    tryAutoSeek(videoId);
  }

  const video = getMainVideo();
  if (video) {
    ensurePauseListener(video);
  }
}

/**
 * ページ遷移時の保存・クリーンアップ
 */
export function resetResumeWatchManager(): void {
  if (activeVideoId) {
    persistCurrentPosition();
  }
  activeVideoId = '';
  activeMeta = null;
  autoSeekAttemptedForVideoId = '';
  removeResumeToast();
  if (pauseListenerVideo) {
    pauseListenerVideo.removeEventListener('pause', handlePause);
    pauseListenerVideo = null;
  }
}
