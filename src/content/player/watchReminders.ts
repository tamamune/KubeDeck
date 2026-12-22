import { PlayerSettings } from '../../shared/types';
import { getCurrentWatchVideoId, getMainVideo, isAdCurrentlyPlaying } from './types';

const OVERLAY_CLASS = 'ytc-reminder-overlay';
const STORAGE_BEDTIME_SNOOZE = 'ytc_bedtime_snooze_until';
const STORAGE_BEDTIME_SKIP = 'ytc_bedtime_skip_until';
const STORAGE_BREAK_SKIP = 'ytc_break_skip_until';

let settingsRef: PlayerSettings | null = null;
let tickTimer: number | null = null;
let overlayEl: HTMLElement | null = null;
let activeMode: 'bedtime' | 'break' | null = null;
let continuousWatchSeconds = 0;

function readTimestamp(key: string): number {
  try {
    const raw = localStorage.getItem(key);
    const n = raw ? Number(raw) : 0;
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

function writeTimestamp(key: string, value: number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // 無視
  }
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

/**
 * 現在時刻が就寝時間帯（日跨ぎ対応）に含まれるか判定する
 */
function isInBedtimeWindow(startTime: string, endTime: string, now = new Date()): boolean {
  const start = parseMinutes(startTime);
  const end = parseMinutes(endTime);
  if (start === end) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  if (start < end) {
    return cur >= start && cur < end;
  }
  // 例: 23:30 〜 05:00
  return cur >= start || cur < end;
}

/**
 * 次に endTime が到来する Unix ms を算出する
 */
function getNextEndTimeMs(endTime: string): number {
  const now = new Date();
  const [h, m] = endTime.split(':').map(Number);
  const target = new Date(now);
  target.setHours(h || 0, m || 0, 0, 0);
  if (target.getTime() <= now.getTime()) {
    target.setDate(target.getDate() + 1);
  }
  return target.getTime();
}

function getEndOfTodayMs(): number {
  const target = new Date();
  target.setHours(23, 59, 59, 999);
  return target.getTime();
}

function closeOverlay(resumeVideo: boolean): void {
  activeMode = null;
  if (overlayEl) {
    overlayEl.remove();
    overlayEl = null;
  }
  if (resumeVideo) {
    const video = getMainVideo();
    if (video && video.paused && !video.ended) {
      void video.play().catch(() => {});
    }
  }
}

function showBedtimeOverlay(): void {
  if (activeMode === 'bedtime' && overlayEl?.isConnected) return;
  closeOverlay(false);
  activeMode = 'bedtime';

  const video = getMainVideo();
  if (video && !video.paused) {
    video.pause();
  }

  const backdrop = document.createElement('div');
  backdrop.className = OVERLAY_CLASS;

  const card = document.createElement('div');
  card.className = 'ytc-reminder-card';

  const title = document.createElement('h2');
  title.className = 'ytc-reminder-title';
  title.textContent = '就寝時間になりました';

  const desc = document.createElement('p');
  desc.className = 'ytc-reminder-desc';
  const br = settingsRef?.bedtimeReminder;
  desc.textContent = br
    ? `設定時間帯（${br.startTime} 〜 ${br.endTime}）のため、動画を一時停止しました。`
    : '設定された就寝時間帯のため、動画を一時停止しました。';

  const primaryBtn = document.createElement('button');
  primaryBtn.type = 'button';
  primaryBtn.className = 'ytc-reminder-btn is-primary';
  primaryBtn.textContent = '就寝する（タブを閉じる）';
  primaryBtn.addEventListener('click', () => {
    try {
      void chrome.runtime.sendMessage({ type: 'KUBEDECK_CLOSE_CURRENT_TAB' });
    } catch {
      window.close();
    }
  });

  const extendRow = document.createElement('div');
  extendRow.className = 'ytc-reminder-extend-row';
  for (const mins of [10, 15, 30, 60]) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ytc-reminder-btn';
    btn.textContent = `+${mins}分`;
    btn.addEventListener('click', () => {
      writeTimestamp(STORAGE_BEDTIME_SNOOZE, Date.now() + mins * 60_000);
      closeOverlay(true);
    });
    extendRow.appendChild(btn);
  }

  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.className = 'ytc-reminder-btn is-ghost';
  skipBtn.textContent = '夜更かし（今日は表示しない）';
  skipBtn.addEventListener('click', () => {
    const endTime = settingsRef?.bedtimeReminder.endTime ?? '05:00';
    writeTimestamp(STORAGE_BEDTIME_SKIP, getNextEndTimeMs(endTime));
    closeOverlay(true);
  });

  card.append(title, desc, primaryBtn, extendRow, skipBtn);
  backdrop.appendChild(card);
  document.body.appendChild(backdrop);
  overlayEl = backdrop;
}

function showBreakOverlay(): void {
  if (activeMode === 'break' && overlayEl?.isConnected) return;
  closeOverlay(false);
  activeMode = 'break';

  const video = getMainVideo();
  if (video && !video.paused) {
    video.pause();
  }

  const backdrop = document.createElement('div');
  backdrop.className = OVERLAY_CLASS;

  const card = document.createElement('div');
  card.className = 'ytc-reminder-card';

  const title = document.createElement('h2');
  title.className = 'ytc-reminder-title';
  title.textContent = 'そろそろ休憩しませんか？';

  const mins = Math.round(continuousWatchSeconds / 60);
  const desc = document.createElement('p');
  desc.className = 'ytc-reminder-desc';
  desc.textContent = `約 ${mins} 分間連続で再生しています。目を休めて少しストレッチしましょう。`;

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'ytc-reminder-btn is-primary';
  resetBtn.textContent = '休憩した（タイマーをリセットして再開）';
  resetBtn.addEventListener('click', () => {
    continuousWatchSeconds = 0;
    closeOverlay(true);
  });

  const snoozeBtn = document.createElement('button');
  snoozeBtn.type = 'button';
  snoozeBtn.className = 'ytc-reminder-btn';
  snoozeBtn.textContent = '+10分後に再通知';
  snoozeBtn.addEventListener('click', () => {
    const intervalSec = (settingsRef?.breakReminder.intervalMinutes ?? 60) * 60;
    continuousWatchSeconds = Math.max(0, intervalSec - 600);
    closeOverlay(true);
  });

  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.className = 'ytc-reminder-btn is-ghost';
  skipBtn.textContent = '今日は表示しない';
  skipBtn.addEventListener('click', () => {
    writeTimestamp(STORAGE_BREAK_SKIP, getEndOfTodayMs());
    continuousWatchSeconds = 0;
    closeOverlay(true);
  });

  card.append(title, desc, resetBtn, snoozeBtn, skipBtn);
  backdrop.appendChild(card);
  document.body.appendChild(backdrop);
  overlayEl = backdrop;
}

function tick(): void {
  if (!settingsRef) return;
  if (!getCurrentWatchVideoId()) {
    if (activeMode) closeOverlay(false);
    return;
  }

  const video = getMainVideo();
  const isPlaying = Boolean(video && !video.paused && !video.ended && !isAdCurrentlyPlaying());
  const now = Date.now();

  // 1. 就寝時間リマインダー
  if (settingsRef.bedtimeReminder.enabled) {
    const snoozeUntil = readTimestamp(STORAGE_BEDTIME_SNOOZE);
    const skipUntil = readTimestamp(STORAGE_BEDTIME_SKIP);
    const suppressed = now < snoozeUntil || now < skipUntil;
    if (
      !suppressed &&
      isInBedtimeWindow(settingsRef.bedtimeReminder.startTime, settingsRef.bedtimeReminder.endTime) &&
      isPlaying
    ) {
      showBedtimeOverlay();
      return;
    }
  }

  // 2. 休憩リマインダー
  if (settingsRef.breakReminder.enabled) {
    const skipUntil = readTimestamp(STORAGE_BREAK_SKIP);
    if (now >= skipUntil && isPlaying && activeMode === null) {
      continuousWatchSeconds++;
      const thresholdSec = settingsRef.breakReminder.intervalMinutes * 60;
      if (continuousWatchSeconds >= thresholdSec) {
        showBreakOverlay();
      }
    }
  }
}

/**
 * 視聴管理・リマインダー機能を更新する
 */
export function updateWatchReminders(playerSettings: PlayerSettings): void {
  settingsRef = playerSettings;

  const anyEnabled = playerSettings.bedtimeReminder.enabled || playerSettings.breakReminder.enabled;
  if (!anyEnabled) {
    if (activeMode) closeOverlay(false);
    if (tickTimer !== null) {
      window.clearInterval(tickTimer);
      tickTimer = null;
    }
    return;
  }

  if (activeMode === 'bedtime' && !playerSettings.bedtimeReminder.enabled) {
    closeOverlay(false);
  }
  if (activeMode === 'break' && !playerSettings.breakReminder.enabled) {
    closeOverlay(false);
  }

  if (tickTimer === null) {
    tickTimer = window.setInterval(tick, 1000);
  }
}
