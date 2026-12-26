import { shouldTranslateToJapanese } from '../descriptionTranslator';
import { PlayerSettings } from '../../shared/types';
import {
  fetchVideoMetaFromMain,
  getCaptionStateFromMain,
  setSubtitlesJapaneseInMain,
  setSubtitlesLanguageInMain,
  setSubtitlesOffInMain,
  toggleSubtitlesInMain,
} from './playerBridge';
import { isAdCurrentlyPlaying } from './types';

type DetectedVideoLang = 'ja' | 'foreign' | 'unknown';

/** プロファイルによる字幕動作上書き指定 */
export interface SubtitleProfileOverride {
  mode: 'on' | 'off' | 'autoTranslate';
  lang?: string;
}

const SUB_BTN_CLASS = 'ytc-sub-lang-btn';
const MAX_RETRIES = 12;
const RETRY_INTERVAL_MS = 700;

let toolbarBtn: HTMLButtonElement | null = null;
let currentVideoId = '';
let detectedLang: DetectedVideoLang = 'unknown';
let captionsOn = false;
let userOverrode = false;
let autoAppliedForVideo = false;
let commentReEvaluated = false;
let enabled = true;
let profileOverride: SubtitleProfileOverride | null = null;
let profileOverrideAppliedForVideo = '';
let retryTimer: number | null = null;
let retryCount = 0;
let evaluating = false;
let onStateChangeCb: (() => void) | null = null;

function clearRetryTimer(): void {
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer);
    retryTimer = null;
  }
}

function scheduleRetry(videoId: string): void {
  if (retryTimer !== null || retryCount >= MAX_RETRIES) return;
  if (currentVideoId !== videoId || userOverrode) return;
  retryCount++;
  retryTimer = window.setTimeout(() => {
    retryTimer = null;
    void evaluateAndApply(videoId);
  }, RETRY_INTERVAL_MS);
}

/**
 * プロファイルによる字幕モード上書きを設定する（null で標準の言語自動判定へ戻す）
 */
export function setSubtitleProfileOverride(override: SubtitleProfileOverride | null): void {
  const prevKey = profileOverride ? `${profileOverride.mode}:${profileOverride.lang ?? ''}` : '';
  const nextKey = override ? `${override.mode}:${override.lang ?? ''}` : '';
  profileOverride = override;
  if (prevKey !== nextKey) {
    profileOverrideAppliedForVideo = '';
  }
  if (currentVideoId && profileOverride && !userOverrode && profileOverrideAppliedForVideo !== currentVideoId) {
    void applyProfileSubtitle();
  }
}

/**
 * コメント欄上位10件の日本語比率を算出する
 */
function sampleCommentsJapaneseRatio(): { count: number; ratio: number } {
  const nodes = document.querySelectorAll<HTMLElement>(
    'ytd-comment-thread-renderer #content-text',
  );
  const maxSample = Math.min(10, nodes.length);
  if (maxSample === 0) return { count: 0, ratio: 0 };

  let jaCount = 0;
  for (let i = 0; i < maxSample; i++) {
    const text = (nodes[i].innerText || nodes[i].textContent || '').trim();
    if (!text) continue;
    if (!shouldTranslateToJapanese(text)) {
      jaCount++;
    }
  }
  return { count: maxSample, ratio: jaCount / maxSample };
}

/**
 * 音声トラック・タイトル・コメントから日本語か外国語かを判定する
 */
function detectLanguage(audioLang: string, title: string): DetectedVideoLang {
  const normAudio = audioLang.trim().toLowerCase();
  const titleIsJa = title.trim().length > 0 && !shouldTranslateToJapanese(title);
  const comments = sampleCommentsJapaneseRatio();

  if (normAudio === 'ja' || normAudio === 'jpn') return 'ja';
  if (normAudio && normAudio !== 'ja') {
    // 音声トラックが明確に外国語でも、タイトル・コメントが日本語優勢なら日本語と判定する
    if (titleIsJa && comments.count >= 3 && comments.ratio >= 0.7) {
      return 'ja';
    }
    return 'foreign';
  }

  // 音声トラック不明時はタイトルとコメントで判定
  if (titleIsJa) return 'ja';
  if (comments.count >= 3) {
    return comments.ratio >= 0.45 ? 'ja' : 'foreign';
  }
  return title.trim().length > 0 ? 'foreign' : 'unknown';
}

/**
 * 現在の言語判定・字幕ON/OFF状態を返す（クイック設定メニュー表示用）
 */
export function getSubtitleAutoState(): {
  detectedLang: DetectedVideoLang;
  captionsOn: boolean;
} {
  return { detectedLang, captionsOn };
}

/**
 * 字幕を手動でON/OFF切替する（再生バー・クイック設定メニューから呼び出し）
 */
export async function toggleSubtitlesManual(): Promise<void> {
  userOverrode = true;
  const state = await toggleSubtitlesInMain();
  if (state) {
    captionsOn = state.isOn;
  }
  notifyStateChange();
}

function ensureToolbarButton(): HTMLButtonElement | null {
  const rightControls = document.querySelector<HTMLElement>('#movie_player .ytp-right-controls');
  if (!rightControls) return null;

  if (toolbarBtn && toolbarBtn.isConnected && rightControls.contains(toolbarBtn)) {
    return toolbarBtn;
  }

  const existing = rightControls.querySelector<HTMLButtonElement>(`.${SUB_BTN_CLASS}`);
  if (existing) {
    toolbarBtn = existing;
    return existing;
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ytp-button ${SUB_BTN_CLASS}`;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    void toggleSubtitlesManual();
  });

  const settingsBtn = rightControls.querySelector('.ytc-player-settings-btn');
  const tsBtn = rightControls.querySelector('.ytc-ts-btn');
  if (settingsBtn) {
    rightControls.insertBefore(btn, settingsBtn);
  } else if (tsBtn) {
    rightControls.insertBefore(btn, tsBtn.nextSibling);
  } else {
    rightControls.insertBefore(btn, rightControls.firstChild);
  }
  toolbarBtn = btn;
  return btn;
}

function renderToolbarButton(): void {
  if (!currentVideoId || (!enabled && !profileOverride)) {
    if (toolbarBtn) {
      toolbarBtn.style.display = 'none';
    }
    return;
  }
  const btn = ensureToolbarButton();
  if (!btn) return;
  const label = detectedLang === 'ja' ? '日' : detectedLang === 'foreign' ? '外' : '…';
  const langName =
    detectedLang === 'ja' ? '日本語' : detectedLang === 'foreign' ? '外国語' : '判定中';
  btn.style.display = 'inline-flex';
  btn.textContent = label;
  btn.classList.toggle('is-sub-on', captionsOn);
  const titleText = `言語判定: ${langName} / 字幕: ${captionsOn ? 'ON' : 'OFF'}（クリックで切替）`;
  btn.title = titleText;
  btn.setAttribute('aria-label', titleText);
}

function notifyStateChange(): void {
  renderToolbarButton();
  onStateChangeCb?.();
}

async function applyProfileSubtitle(): Promise<boolean> {
  if (!profileOverride || userOverrode || isAdCurrentlyPlaying() || !currentVideoId) return false;
  const targetVideoId = currentVideoId;
  profileOverrideAppliedForVideo = targetVideoId;
  let state;
  if (profileOverride.mode === 'off') {
    state = await setSubtitlesOffInMain();
  } else if (profileOverride.mode === 'autoTranslate') {
    state = await setSubtitlesLanguageInMain(profileOverride.lang || 'ja', true);
  } else {
    state = await setSubtitlesLanguageInMain(profileOverride.lang || 'ja', false);
  }
  if (currentVideoId !== targetVideoId) return false;
  if (state) captionsOn = state.isOn;
  const applied =
    profileOverride.mode === 'off'
      ? Boolean(state && !state.isOn)
      : Boolean(!state || !state.hasCaptions || state.isOn);
  if (applied) {
    autoAppliedForVideo = true;
  } else {
    profileOverrideAppliedForVideo = '';
  }
  notifyStateChange();
  return applied;
}

async function applyAutoSubtitle(): Promise<boolean> {
  if (userOverrode || isAdCurrentlyPlaying()) return false;
  if (profileOverride) {
    return applyProfileSubtitle();
  }
  if (!enabled) return false;
  if (detectedLang === 'ja') {
    const state = await setSubtitlesOffInMain();
    if (state) captionsOn = state.isOn;
    const applied = Boolean(state && !state.isOn);
    if (applied) {
      autoAppliedForVideo = true;
    }
    notifyStateChange();
    return applied;
  }
  if (detectedLang === 'foreign') {
    const state = await setSubtitlesJapaneseInMain();
    if (state) captionsOn = state.isOn;
    const applied = Boolean(!state || !state.hasCaptions || state.isOn);
    if (applied) {
      autoAppliedForVideo = true;
    }
    notifyStateChange();
    return applied;
  }
  return false;
}

async function evaluateAndApply(videoId: string): Promise<void> {
  if (evaluating || currentVideoId !== videoId || userOverrode) return;
  if (!enabled && !profileOverride) return;

  if (isAdCurrentlyPlaying()) {
    scheduleRetry(videoId);
    return;
  }

  evaluating = true;
  try {
    const [meta, capState] = await Promise.all([
      fetchVideoMetaFromMain(),
      getCaptionStateFromMain(),
    ]);
    if (currentVideoId !== videoId || userOverrode) return;
    if (capState) captionsOn = capState.isOn;

    // SPA遷移直後の古い動画メタデータ・広告再生中はリトライ
    if (!meta || (meta.videoId && meta.videoId !== videoId) || meta.isAdPlaying) {
      scheduleRetry(videoId);
      return;
    }

    const prevLang = detectedLang;
    detectedLang = detectLanguage(meta.audioLang, meta.title);
    if (detectedLang !== prevLang) {
      notifyStateChange();
    }

    if (detectedLang === 'unknown') {
      scheduleRetry(videoId);
      return;
    }

    const applied = await applyAutoSubtitle();
    if (!applied && !autoAppliedForVideo && !userOverrode && currentVideoId === videoId) {
      scheduleRetry(videoId);
    }
  } finally {
    evaluating = false;
  }
}

/**
 * 言語判定と字幕自動操作を更新する
 */
export function updateSubtitleAuto(
  videoId: string,
  playerSettings: PlayerSettings,
  onStateChange?: () => void,
): void {
  if (onStateChange) {
    onStateChangeCb = onStateChange;
  }
  const prevEnabled = enabled;
  enabled = playerSettings.subtitleAuto.enabled;
  if (!videoId) {
    resetSubtitleAuto();
    return;
  }

  const isNewVideo = videoId !== currentVideoId;
  if (isNewVideo) {
    clearRetryTimer();
    currentVideoId = videoId;
    detectedLang = 'unknown';
    userOverrode = false;
    autoAppliedForVideo = false;
    commentReEvaluated = false;
    profileOverrideAppliedForVideo = '';
    retryCount = 0;
  } else if (!prevEnabled && enabled) {
    // OFF -> ON 切替時は即座に再評価する
    clearRetryTimer();
    autoAppliedForVideo = false;
    retryCount = 0;
  }

  renderToolbarButton();

  if (
    isNewVideo ||
    (!prevEnabled && enabled) ||
    (!autoAppliedForVideo && !evaluating && retryTimer === null && !userOverrode)
  ) {
    void evaluateAndApply(videoId);
    return;
  }

  // コメント読み込み後に1回だけ再評価（手動操作前のみ）
  if (!commentReEvaluated && !userOverrode) {
    const comments = sampleCommentsJapaneseRatio();
    if (comments.count >= 3) {
      commentReEvaluated = true;
      void fetchVideoMetaFromMain().then((meta) => {
        if (!meta || meta.videoId !== videoId || currentVideoId !== videoId || userOverrode) {
          return;
        }
        const nextLang = detectLanguage(meta.audioLang, meta.title);
        if (nextLang !== detectedLang || !autoAppliedForVideo) {
          detectedLang = nextLang;
          notifyStateChange();
          void applyAutoSubtitle();
        }
      });
    }
  }
}

export function resetSubtitleAuto(): void {
  clearRetryTimer();
  currentVideoId = '';
  detectedLang = 'unknown';
  captionsOn = false;
  userOverrode = false;
  autoAppliedForVideo = false;
  commentReEvaluated = false;
  profileOverride = null;
  profileOverrideAppliedForVideo = '';
  retryCount = 0;
  evaluating = false;
  if (toolbarBtn) {
    toolbarBtn.style.display = 'none';
  }
}
