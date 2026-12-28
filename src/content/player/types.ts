import { querySelectorWithFallback } from '../selectors';

/** タイムスタンプ／チャプターの1項目 */
export interface PlayerTimestampItem {
  /** 秒数 */
  seconds: number;
  /** 表示用時刻文字列（例: "1:23"） */
  timeText: string;
  /** 表示ラベル（コメント本文またはチャプター名） */
  label: string;
  /** 種別 */
  source: 'comment' | 'chapter';
}

/** MAIN ワールドから取得する動画メタデータ */
export interface PlayerVideoMeta {
  videoId: string;
  title: string;
  shortDescription: string;
  duration: number;
  /** 推定またはプレイヤー内部APIから取得した音声トラック言語コード（例: "ja", "en"） */
  audioLang: string;
  /** 動画チャプター一覧 */
  chapters: PlayerTimestampItem[];
  /** 広告再生中か */
  isAdPlaying: boolean;
  /** チャンネルID（例: "UC..."） */
  channelId: string;
  /** チャンネル名 */
  channelTitle: string;
  /** 現在の再生画質（例: "hd1080"） */
  currentQuality: string;
  /** 利用可能な再生画質レベル一覧 */
  availableQualities: string[];
}

/** 字幕状態 */
export interface PlayerCaptionState {
  isOn: boolean;
  hasCaptions: boolean;
  languageCode: string;
  isAutoTranslated: boolean;
}

/** ブリッジ経由で受け渡すコメント1件 */
export interface PlayerCommentItem {
  avatarUrl: string;
  authorRaw: string;
  authorUrl: string;
  text: string;
}

/** ブリッジ要求アクション */
export type PlayerBridgeAction =
  | 'getVideoMeta'
  | 'getCaptionState'
  | 'setSubtitlesOff'
  | 'setSubtitlesJapanese'
  | 'setSubtitlesLanguage'
  | 'toggleSubtitles'
  | 'setPlaybackQuality'
  | 'fetchComments';

/** Content -> MAIN ブリッジリクエスト */
export interface PlayerBridgeRequest {
  source: 'kubedeck-player-cs';
  requestId: string;
  action: PlayerBridgeAction;
  videoId?: string;
  /** 画質設定（例: "hd1080", "hd720", "auto"） */
  quality?: string;
  /** 字幕言語コード（例: "ja", "en"） */
  languageCode?: string;
  /** 自動翻訳を使用するか */
  autoTranslate?: boolean;
}

/** MAIN -> Content ブリッジレスポンス */
export interface PlayerBridgeResponse {
  source: 'kubedeck-player-main';
  requestId: string;
  ok: boolean;
  data?: unknown;
  error?: string;
}

/** SponsorBlock の1セグメント */
export interface SponsorBlockSegment {
  uuid: string;
  start: number;
  end: number;
  category: string;
}

/** 秒数を M:SS または H:MM:SS 形式へ整形する */
export function formatSecondsToTime(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  if (hours > 0) {
    return `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/** 時刻文字列（M:SS または H:MM:SS）を秒数へ変換する */
export function parseTimeTextToSeconds(text: string): number | null {
  const parts = text.trim().split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
  if (parts.length === 2) {
    const [m, s] = parts;
    if (s >= 60) return null;
    return m * 60 + s;
  }
  if (parts.length === 3) {
    const [h, m, s] = parts;
    if (m >= 60 || s >= 60) return null;
    return h * 3600 + m * 60 + s;
  }
  return null;
}

/** YouTube の視聴ページ上の #movie_player と <video> を取得する */
export function getMoviePlayer(): HTMLElement | null {
  return querySelectorWithFallback<HTMLElement>('playerContainer', document, { silent: true });
}

export function getMainVideo(): HTMLVideoElement | null {
  const player = getMoviePlayer();
  if (player) {
    const inPlayer = querySelectorWithFallback<HTMLVideoElement>('videoElement', player, {
      silent: true,
    });
    if (inPlayer) return inPlayer;
  }
  return querySelectorWithFallback<HTMLVideoElement>('videoElement', document, { silent: true });
}

export function isAdCurrentlyPlaying(): boolean {
  const player = getMoviePlayer();
  if (!player) return false;
  return (
    player.classList.contains('ad-showing') ||
    player.classList.contains('ad-interrupting')
  );
}

export function getCurrentWatchVideoId(): string {
  if (location.pathname !== '/watch') return '';
  const v = new URLSearchParams(location.search).get('v');
  return v ? v.trim() : '';
}
