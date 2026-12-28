import { PlayerSettings } from '../../shared/types';
import { getMainVideo, getMoviePlayer, isAdCurrentlyPlaying } from './types';

const BADGE_CLASS = 'ytc-end-time-badge';
const REFRESH_INTERVAL_MS = 5000;

let boundVideo: HTMLVideoElement | null = null;
let badgeEl: HTMLElement | null = null;
let tickTimer: number | null = null;
let currentVideoId = '';
let enabled = false;

const VIDEO_EVENTS = ['ratechange', 'seeked', 'play', 'pause', 'loadedmetadata'] as const;

function formatClockHHMM(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function ensureBadgeElement(): HTMLElement | null {
  if (badgeEl && badgeEl.isConnected) return badgeEl;
  const player = getMoviePlayer();
  if (!player) return null;

  const anchor =
    player.querySelector<HTMLElement>('.ytp-time-display') ??
    player.querySelector<HTMLElement>('.ytp-left-controls');
  if (!anchor) return null;

  const el = document.createElement('span');
  el.className = BADGE_CLASS;
  el.title = '現在の再生速度に基づく終了予定時刻';
  anchor.insertAdjacentElement('afterend', el);
  badgeEl = el;
  return el;
}

function renderEndTime(): void {
  if (!enabled || !currentVideoId) return;
  const video = boundVideo ?? getMainVideo();
  if (!video) return;

  const el = ensureBadgeElement();
  if (!el) return;

  if (
    isAdCurrentlyPlaying() ||
    !Number.isFinite(video.duration) ||
    video.duration <= 0 ||
    video.currentTime >= video.duration
  ) {
    el.style.display = 'none';
    return;
  }

  const rate = Math.max(0.25, video.playbackRate || 1);
  const remainingRealSec = (video.duration - video.currentTime) / rate;
  const endDate = new Date(Date.now() + remainingRealSec * 1000);
  const hhmm = formatClockHHMM(endDate);

  el.style.display = '';
  el.textContent = video.paused ? `終了 ${hhmm} (停止)` : `終了 ${hhmm}`;
}

function unbindVideoEvents(): void {
  if (!boundVideo) return;
  for (const evt of VIDEO_EVENTS) {
    boundVideo.removeEventListener(evt, renderEndTime);
  }
  boundVideo = null;
}

function bindVideoEvents(video: HTMLVideoElement): void {
  if (boundVideo === video) return;
  unbindVideoEvents();
  boundVideo = video;
  for (const evt of VIDEO_EVENTS) {
    video.addEventListener(evt, renderEndTime);
  }
}

/**
 * 視聴ページの終了予定時刻（時計ベース・再生速度連動）表示を更新する
 * OFF 時はイベントリスナー・タイマー・バッジ要素を完全停止する
 */
export function updateEndTimeDisplay(
  videoId: string,
  playerSettings: PlayerSettings,
): void {
  if (!playerSettings.showEndTimeDisplay || !videoId) {
    resetEndTimeDisplay();
    return;
  }

  enabled = true;
  currentVideoId = videoId;

  const video = getMainVideo();
  if (video) {
    bindVideoEvents(video);
  }
  if (tickTimer === null) {
    tickTimer = window.setInterval(renderEndTime, REFRESH_INTERVAL_MS);
  }
  renderEndTime();
}

/**
 * 終了予定時刻表示を完全に停止・削除する
 */
export function resetEndTimeDisplay(): void {
  enabled = false;
  currentVideoId = '';
  unbindVideoEvents();
  if (tickTimer !== null) {
    window.clearInterval(tickTimer);
    tickTimer = null;
  }
  if (badgeEl) {
    badgeEl.remove();
    badgeEl = null;
  }
}
