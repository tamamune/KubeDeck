import { CustomNotificationSettings, PlayerSettings } from '../../shared/types';
import { isInQuietHours } from '../customNotifications';
import { getCurrentWatchVideoId, getMainVideo, isAdCurrentlyPlaying } from './types';

const OVERLAY_CLASS = 'ytc-reminder-overlay';
const STORAGE_BEDTIME_SNOOZE = 'ytc_bedtime_snooze_until';
const STORAGE_BEDTIME_SKIP = 'ytc_bedtime_skip_until';
const STORAGE_BREAK_SKIP = 'ytc_break_skip_until';
const STORAGE_DEFERRED_REMINDER_COUNT = 'ytc_reminder_deferred_count';

let settingsRef: PlayerSettings | null = null;
let notifSettingsRef: CustomNotificationSettings | null = null;
let tickTimer: number | null = null;
let overlayEl: HTMLElement | null = null;
let activeMode: 'bedtime' | 'break' | null = null;
let continuousWatchSeconds = 0;

/**
 * 現在の連続視聴秒数を取得する
 */
export function getContinuousWatchSeconds(): number {
  return continuousWatchSeconds;
}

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

function showBedtimeOverlay(isPreview = false): void {
  if (!isPreview && activeMode === 'bedtime' && overlayEl?.isConnected) return;
  closeOverlay(false);
  activeMode = isPreview ? null : 'bedtime';

  if (!isPreview) {
    const video = getMainVideo();
    if (video && !video.paused) {
      video.pause();
    }
  }

  const backdrop = document.createElement('div');
  backdrop.className = OVERLAY_CLASS;

  const card = document.createElement('div');
  card.className = 'ytc-reminder-card';

  const title = document.createElement('h2');
  title.className = 'ytc-reminder-title';
  title.textContent = isPreview ? '就寝時間になりました（テスト表示）' : '就寝時間になりました';

  const desc = document.createElement('p');
  desc.className = 'ytc-reminder-desc';
  const br = settingsRef?.bedtimeReminder;
  desc.textContent = br
    ? `設定時間帯（${br.startTime} 〜 ${br.endTime}）のため、動画を一時停止しました。`
    : '設定された就寝時間帯のため、動画を一時停止しました。';

  const primaryBtn = document.createElement('button');
  primaryBtn.type = 'button';
  primaryBtn.className = 'ytc-reminder-btn is-primary';
  primaryBtn.textContent = isPreview ? '閉じる（テスト終了）' : '就寝する（タブを閉じる）';
  primaryBtn.addEventListener('click', () => {
    if (isPreview) {
      closeOverlay(false);
      return;
    }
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
      if (isPreview) {
        closeOverlay(false);
        return;
      }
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
    if (isPreview) {
      closeOverlay(false);
      return;
    }
    const endTime = settingsRef?.bedtimeReminder.endTime ?? '05:00';
    writeTimestamp(STORAGE_BEDTIME_SKIP, getNextEndTimeMs(endTime));
    closeOverlay(true);
  });

  card.append(title, desc, primaryBtn, extendRow, skipBtn);
  backdrop.appendChild(card);
  document.body.appendChild(backdrop);
  overlayEl = backdrop;
}

function showBreakOverlay(isPreview = false): void {
  if (!isPreview && activeMode === 'break' && overlayEl?.isConnected) return;
  closeOverlay(false);
  activeMode = isPreview ? null : 'break';

  if (!isPreview) {
    const video = getMainVideo();
    if (video && !video.paused) {
      video.pause();
    }
  }

  const backdrop = document.createElement('div');
  backdrop.className = OVERLAY_CLASS;

  const card = document.createElement('div');
  card.className = 'ytc-reminder-card';

  const title = document.createElement('h2');
  title.className = 'ytc-reminder-title';
  title.textContent = isPreview
    ? 'そろそろ休憩しませんか？（テスト表示）'
    : 'そろそろ休憩しませんか？';

  const mins = isPreview
    ? (settingsRef?.breakReminder.intervalMinutes ?? 60)
    : Math.round(continuousWatchSeconds / 60);
  const desc = document.createElement('p');
  desc.className = 'ytc-reminder-desc';
  desc.textContent = `約 ${mins} 分間連続で再生しています。目を休めて少しストレッチしましょう。`;

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'ytc-reminder-btn is-primary';
  resetBtn.textContent = isPreview
    ? '閉じる（テスト終了）'
    : '休憩した（タイマーをリセットして再開）';
  resetBtn.addEventListener('click', () => {
    if (isPreview) {
      closeOverlay(false);
      return;
    }
    continuousWatchSeconds = 0;
    closeOverlay(true);
  });

  const snoozeBtn = document.createElement('button');
  snoozeBtn.type = 'button';
  snoozeBtn.className = 'ytc-reminder-btn';
  snoozeBtn.textContent = '+10分後に再通知';
  snoozeBtn.addEventListener('click', () => {
    if (isPreview) {
      closeOverlay(false);
      return;
    }
    const intervalSec = (settingsRef?.breakReminder.intervalMinutes ?? 60) * 60;
    continuousWatchSeconds = Math.max(0, intervalSec - 600);
    closeOverlay(true);
  });

  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.className = 'ytc-reminder-btn is-ghost';
  skipBtn.textContent = '今日は表示しない';
  skipBtn.addEventListener('click', () => {
    if (isPreview) {
      closeOverlay(false);
      return;
    }
    writeTimestamp(STORAGE_BREAK_SKIP, getEndOfTodayMs());
    continuousWatchSeconds = 0;
    closeOverlay(true);
  });

  card.append(title, desc, resetBtn, snoozeBtn, skipBtn);
  backdrop.appendChild(card);
  document.body.appendChild(backdrop);
  overlayEl = backdrop;
}

/**
 * 設定画面のテストボタンからリマインダーオーバーレイをプレビュー表示する
 * （動画停止やスヌーズ／スキップ時刻の保存は行わない）
 */
export function previewWatchReminder(
  mode: 'bedtime' | 'break',
  playerSettings?: PlayerSettings,
): void {
  if (playerSettings) {
    settingsRef = playerSettings;
  }
  if (mode === 'bedtime') {
    showBedtimeOverlay(true);
  } else {
    showBreakOverlay(true);
  }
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
        if (notifSettingsRef && isInQuietHours(notifSettingsRef)) {
          // おやすみ時間帯中は割り込みを抑止し、まとめ通知用にカウントだけ記録
          continuousWatchSeconds = 0;
          try {
            const prev = Number(localStorage.getItem(STORAGE_DEFERRED_REMINDER_COUNT) ?? '0') || 0;
            localStorage.setItem(STORAGE_DEFERRED_REMINDER_COUNT, String(prev + 1));
          } catch {
            // 無視
          }
        } else {
          showBreakOverlay();
        }
      }
    }
  }
}

/**
 * 視聴管理・リマインダー機能を更新する
 */
export function updateWatchReminders(
  playerSettings: PlayerSettings,
  customNotifications?: CustomNotificationSettings,
): void {
  settingsRef = playerSettings;
  if (customNotifications) {
    notifSettingsRef = customNotifications;
  }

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
