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

let currentVideoId = '';
let detectedLang: DetectedVideoLang = 'unknown';
let captionsOn = false;
let userOverrode = false;
let autoAppliedForVideo = false;
let lastMetaVideoId = '';
let commentReEvaluated = false;
let enabled = true;
let profileOverride: SubtitleProfileOverride | null = null;
let profileOverrideAppliedForVideo = '';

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
 * 字幕を手動でON/OFF切替する（クイック設定メニューから呼び出し）
 */
export async function toggleSubtitlesManual(): Promise<void> {
  userOverrode = true;
  const state = await toggleSubtitlesInMain();
  if (state) {
    captionsOn = state.isOn;
  }
}

function renderButton(): void {
  // 個別ボタンはクイック設定メニューへ集約したためDOM操作不要
}

async function applyProfileSubtitle(): Promise<void> {
  if (!profileOverride || userOverrode || isAdCurrentlyPlaying() || !currentVideoId) return;
  const targetVideoId = currentVideoId;
  profileOverrideAppliedForVideo = targetVideoId;
  if (profileOverride.mode === 'off') {
    const state = await setSubtitlesOffInMain();
    if (currentVideoId !== targetVideoId) return;
    if (state) captionsOn = state.isOn;
  } else if (profileOverride.mode === 'autoTranslate') {
    const state = await setSubtitlesLanguageInMain(profileOverride.lang || 'ja', true);
    if (currentVideoId !== targetVideoId) return;
    if (state) captionsOn = state.isOn;
  } else {
    const state = await setSubtitlesLanguageInMain(profileOverride.lang || 'ja', false);
    if (currentVideoId !== targetVideoId) return;
    if (state) captionsOn = state.isOn;
  }
  autoAppliedForVideo = true;
  renderButton();
}

async function applyAutoSubtitle(): Promise<void> {
  if (userOverrode || isAdCurrentlyPlaying()) return;
  if (profileOverride) {
    await applyProfileSubtitle();
    return;
  }
  if (!enabled) return;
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
    profileOverrideAppliedForVideo = '';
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
  profileOverride = null;
  profileOverrideAppliedForVideo = '';
}
