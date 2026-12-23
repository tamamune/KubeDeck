import { shouldTranslateToJapanese } from '../descriptionTranslator';
import { PlayerSettings } from '../../shared/types';
import {
  fetchVideoMetaFromMain,
  getCaptionStateFromMain,
  setSubtitlesJapaneseInMain,
  setSubtitlesOffInMain,
  toggleSubtitlesInMain,
} from './playerBridge';
import { isAdCurrentlyPlaying } from './types';

const SUB_BTN_CLASS = 'ytc-sub-lang-btn';

type DetectedVideoLang = 'ja' | 'foreign' | 'unknown';

let currentVideoId = '';
let detectedLang: DetectedVideoLang = 'unknown';
let captionsOn = false;
let userOverrode = false;
let autoAppliedForVideo = false;
let lastMetaVideoId = '';
let commentReEvaluated = false;
let enabled = true;
let langBtn: HTMLButtonElement | null = null;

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

function ensureButton(): HTMLButtonElement | null {
  const rightControls = document.querySelector<HTMLElement>('#movie_player .ytp-right-controls');
  if (!rightControls) return null;

  if (langBtn && langBtn.isConnected && rightControls.contains(langBtn)) {
    return langBtn;
  }

  const existing = rightControls.querySelector<HTMLButtonElement>(`.${SUB_BTN_CLASS}`);
  if (existing) {
    langBtn = existing;
    return existing;
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ytp-button ${SUB_BTN_CLASS}`;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    userOverrode = true;
    void toggleSubtitlesInMain().then((state) => {
      if (state) {
        captionsOn = state.isOn;
        renderButton();
      }
    });
  });

  // 表示順: コメント＆チャプター → 外国語日本語 → ツール
  const tsBtn = rightControls.querySelector('.ytc-ts-btn');
  const settingsBtn = rightControls.querySelector('.ytc-player-settings-btn');
  if (tsBtn) {
    rightControls.insertBefore(btn, tsBtn.nextSibling);
  } else if (settingsBtn) {
    rightControls.insertBefore(btn, settingsBtn);
  } else {
    rightControls.insertBefore(btn, rightControls.firstChild);
  }
  langBtn = btn;
  return btn;
}

function renderButton(): void {
  const btn = ensureButton();
  if (!btn) return;
  if (!currentVideoId) {
    btn.style.display = 'none';
    return;
  }
  btn.style.display = 'inline-flex';
  const label = detectedLang === 'ja' ? '日' : detectedLang === 'foreign' ? '外' : '？';
  btn.textContent = label;
  btn.classList.toggle('is-sub-on', captionsOn);
  btn.dataset.lang = detectedLang;
  const langName = detectedLang === 'ja' ? '日本語判定' : detectedLang === 'foreign' ? '外国語判定' : '判定中';
  btn.title = `${langName} / 字幕${captionsOn ? 'ON' : 'OFF'}（クリックで切替）`;
}

async function applyAutoSubtitle(): Promise<void> {
  if (!enabled || userOverrode || isAdCurrentlyPlaying()) return;
  if (detectedLang === 'ja') {
    const state = await setSubtitlesOffInMain();
    if (state) captionsOn = state.isOn;
    autoAppliedForVideo = true;
    renderButton();
  } else if (detectedLang === 'foreign') {
    const state = await setSubtitlesJapaneseInMain();
    if (state) captionsOn = state.isOn;
    autoAppliedForVideo = true;
    renderButton();
  }
}

/**
 * 言語判定と字幕自動操作を更新する
 */
export function updateSubtitleAuto(videoId: string, playerSettings: PlayerSettings): void {
  enabled = playerSettings.subtitleAuto.enabled;
  if (!videoId) {
    resetSubtitleAuto();
    return;
  }

  if (videoId !== currentVideoId) {
    currentVideoId = videoId;
    detectedLang = 'unknown';
    userOverrode = false;
    autoAppliedForVideo = false;
    lastMetaVideoId = '';
    commentReEvaluated = false;
  }

  renderButton();

  if (lastMetaVideoId !== videoId) {
    lastMetaVideoId = videoId;
    void Promise.all([fetchVideoMetaFromMain(), getCaptionStateFromMain()]).then(
      ([meta, capState]) => {
        if (currentVideoId !== videoId) return;
        if (capState) captionsOn = capState.isOn;
        if (meta) {
          detectedLang = detectLanguage(meta.audioLang, meta.title);
        }
        renderButton();
        if (!autoAppliedForVideo && detectedLang !== 'unknown') {
          void applyAutoSubtitle();
        }
      },
    );
    return;
  }

  // コメント読み込み後に1回だけ再評価（手動操作前のみ）
  if (!commentReEvaluated && !userOverrode) {
    const comments = sampleCommentsJapaneseRatio();
    if (comments.count >= 3) {
      commentReEvaluated = true;
      void fetchVideoMetaFromMain().then((meta) => {
        if (!meta || currentVideoId !== videoId || userOverrode) return;
        const nextLang = detectLanguage(meta.audioLang, meta.title);
        if (nextLang !== detectedLang || !autoAppliedForVideo) {
          detectedLang = nextLang;
          renderButton();
          void applyAutoSubtitle();
        }
      });
    }
  }
}

export function resetSubtitleAuto(): void {
  currentVideoId = '';
  detectedLang = 'unknown';
  captionsOn = false;
  userOverrode = false;
  autoAppliedForVideo = false;
  lastMetaVideoId = '';
  commentReEvaluated = false;
  if (langBtn) {
    langBtn.style.display = 'none';
  }
}
