/** ミュージックプレイヤーのサムネイル表示モード */
export type ThumbnailMode = 'cd' | 'video';

/** CD ディスクの回転速度 */
export type CdSpinSpeed = 'slow' | 'normal' | 'fast';

/** リピート再生モード */
export type RepeatMode = 'off' | 'all' | 'one';

/** ミュージックプレイヤーのテーマ設定 */
export type MusicTheme = 'dark' | 'light' | 'system';

/**
 * 楽曲（YouTube 動画）情報
 */
export interface MusicTrack {
  /** YouTube 動画 ID */
  videoId: string;
  /** 曲名（動画タイトル） */
  title: string;
  /** アーティスト・チャンネル名 */
  channelTitle: string;
  /** サムネイル画像 URL */
  thumbnailUrl: string;
  /** 元の再生リスト ID（任意） */
  playlistId?: string;
  /** 再生時間の表示文字列（任意） */
  durationText?: string;
}

/**
 * YouTube 再生リスト情報
 */
export interface MusicPlaylist {
  /** 再生リスト ID */
  id: string;
  /** 再生リスト名 */
  title: string;
  /** サムネイル画像 URL */
  thumbnailUrl: string;
  /** 収録曲数 */
  itemCount: number;
  /** 説明文（任意） */
  description?: string;
}

/**
 * 再生リスト「音楽」向け YouTube 急上昇音楽自動追加・自動削除設定
 */
export interface MusicTrendingAutoSettings {
  /** 1日1回の自動追加・期限削除を有効にするか */
  enabled: boolean;
  /** YouTube Data API v3 キー */
  apiKey: string;
  /** 1日あたりの最大追加件数（1〜50） */
  maxAddPerDay: number;
  /** 登録後の自動削除までの日数（デフォルト 30） */
  retentionDays: number;
  /** 最終実行日（YYYY-MM-DD） */
  lastRunDate: string;
  /** 自動削除しないピン留め動画 ID 一覧 */
  pinnedVideoIds: string[];
  /** 動画登録日時マップ（videoId -> Unix ms） */
  addedAtMap: Record<string, number>;
}

export const DEFAULT_MUSIC_TRENDING_AUTO_SETTINGS: MusicTrendingAutoSettings = {
  enabled: true,
  apiKey: '',
  maxAddPerDay: 10,
  retentionDays: 30,
  lastRunDate: '',
  pinnedVideoIds: [],
  addedAtMap: {},
};

/**
 * KubeDeck ミュージックプレイヤー設定（Google Drive の kubedeck-settings.json に統合保存）
 */
export interface MusicPlayerSettings {
  /** サムネイル表示モード（'cd': CD画像 / 'video': 動画） */
  thumbnailMode: ThumbnailMode;
  /** 再生中に CD を回転させるかどうか */
  cdSpinEnabled: boolean;
  /** CD 回転速度 */
  cdSpinSpeed: CdSpinSpeed;
  /** CD スワイプで曲を切り替えるかどうか */
  swipeToChangeTrack: boolean;
  /** ライブラリタブを表示するかどうか */
  showLibrary: boolean;
  /** リピートモード */
  repeatMode: RepeatMode;
  /** シャッフル再生の有効・無効 */
  shuffle: boolean;
  /** 再生速度（0.5〜2.0） */
  playbackRate: number;
  /** カラーテーマ */
  theme: MusicTheme;
  /** 最後に開いた再生リスト ID */
  lastPlaylistId: string;
  /** ライブラリ用のお気に入り曲一覧 */
  favoriteTracks: MusicTrack[];
  /** プレイヤー内で非表示にする再生リスト ID 一覧 */
  hiddenPlaylistIds: string[];
  /** ホーム画面右側にミュージックドックを表示するか */
  dockOpen: boolean;
  /** 再生リスト「音楽」向け急上昇音楽自動追加・期限削除設定 */
  trendingAuto: MusicTrendingAutoSettings;
}

/**
 * ミュージックプレイヤー設定のデフォルト値
 */
export const DEFAULT_MUSIC_PLAYER_SETTINGS: MusicPlayerSettings = {
  thumbnailMode: 'cd',
  cdSpinEnabled: true,
  cdSpinSpeed: 'normal',
  swipeToChangeTrack: true,
  showLibrary: true,
  repeatMode: 'off',
  shuffle: false,
  playbackRate: 1,
  theme: 'dark',
  lastPlaylistId: '',
  favoriteTracks: [],
  hiddenPlaylistIds: [],
  dockOpen: true,
  trendingAuto: {
    ...DEFAULT_MUSIC_TRENDING_AUTO_SETTINGS,
    pinnedVideoIds: [],
    addedAtMap: {},
  },
};

const VALID_THUMBNAIL_MODES: ReadonlySet<ThumbnailMode> = new Set(['cd', 'video']);
const VALID_CD_SPIN_SPEEDS: ReadonlySet<CdSpinSpeed> = new Set(['slow', 'normal', 'fast']);
const VALID_REPEAT_MODES: ReadonlySet<RepeatMode> = new Set(['off', 'all', 'one']);
const VALID_THEMES: ReadonlySet<MusicTheme> = new Set(['dark', 'light', 'system']);

/**
 * 楽曲配列を正規化する（不正データや重複 videoId を除外）
 */
function normalizeTrackList(raw: unknown): MusicTrack[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: MusicTrack[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const videoId = typeof obj.videoId === 'string' ? obj.videoId.trim() : '';
    const title = typeof obj.title === 'string' ? obj.title.trim() : '';
    if (!videoId || !title || seen.has(videoId)) continue;
    seen.add(videoId);

    const track: MusicTrack = {
      videoId,
      title,
      channelTitle: typeof obj.channelTitle === 'string' ? obj.channelTitle.trim() : '',
      thumbnailUrl: typeof obj.thumbnailUrl === 'string' ? obj.thumbnailUrl.trim() : '',
    };
    if (typeof obj.playlistId === 'string' && obj.playlistId.trim()) {
      track.playlistId = obj.playlistId.trim();
    }
    if (typeof obj.durationText === 'string' && obj.durationText.trim()) {
      track.durationText = obj.durationText.trim();
    }
    result.push(track);
  }

  return result;
}

/**
 * 急上昇音楽自動追加・自動削除設定を安全に正規化する
 */
function mergeTrendingAutoSettings(raw: unknown): MusicTrendingAutoSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_MUSIC_TRENDING_AUTO_SETTINGS,
      pinnedVideoIds: [],
      addedAtMap: {},
    };
  }
  const obj = raw as Record<string, unknown>;

  const rawMaxAdd =
    typeof obj.maxAddPerDay === 'number'
      ? obj.maxAddPerDay
      : DEFAULT_MUSIC_TRENDING_AUTO_SETTINGS.maxAddPerDay;
  const maxAddPerDay = Number.isFinite(rawMaxAdd)
    ? Math.min(50, Math.max(1, Math.round(rawMaxAdd)))
    : DEFAULT_MUSIC_TRENDING_AUTO_SETTINGS.maxAddPerDay;

  const rawRetention =
    typeof obj.retentionDays === 'number'
      ? obj.retentionDays
      : DEFAULT_MUSIC_TRENDING_AUTO_SETTINGS.retentionDays;
  const retentionDays = Number.isFinite(rawRetention)
    ? Math.min(365, Math.max(1, Math.round(rawRetention)))
    : DEFAULT_MUSIC_TRENDING_AUTO_SETTINGS.retentionDays;

  const pinnedVideoIds = Array.isArray(obj.pinnedVideoIds)
    ? Array.from(
        new Set(
          obj.pinnedVideoIds
            .filter((id): id is string => typeof id === 'string')
            .map((id) => id.trim())
            .filter(Boolean),
        ),
      )
    : [];

  const addedAtMap: Record<string, number> = {};
  if (obj.addedAtMap && typeof obj.addedAtMap === 'object' && !Array.isArray(obj.addedAtMap)) {
    for (const [vid, ts] of Object.entries(obj.addedAtMap as Record<string, unknown>)) {
      if (vid && typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
        addedAtMap[vid] = ts;
      }
    }
  }

  return {
    enabled:
      typeof obj.enabled === 'boolean'
        ? obj.enabled
        : DEFAULT_MUSIC_TRENDING_AUTO_SETTINGS.enabled,
    apiKey: typeof obj.apiKey === 'string' ? obj.apiKey.trim() : '',
    maxAddPerDay,
    retentionDays,
    lastRunDate: typeof obj.lastRunDate === 'string' ? obj.lastRunDate.trim() : '',
    pinnedVideoIds,
    addedAtMap,
  };
}

/**
 * 任意の入力値を MusicPlayerSettings として安全に正規化する
 */
export function mergeMusicPlayerSettings(raw: unknown): MusicPlayerSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_MUSIC_PLAYER_SETTINGS,
      favoriteTracks: [],
      hiddenPlaylistIds: [],
      trendingAuto: {
        ...DEFAULT_MUSIC_TRENDING_AUTO_SETTINGS,
        pinnedVideoIds: [],
        addedAtMap: {},
      },
    };
  }

  const obj = raw as Record<string, unknown>;

  const thumbnailMode =
    typeof obj.thumbnailMode === 'string' && VALID_THUMBNAIL_MODES.has(obj.thumbnailMode as ThumbnailMode)
      ? (obj.thumbnailMode as ThumbnailMode)
      : DEFAULT_MUSIC_PLAYER_SETTINGS.thumbnailMode;

  const cdSpinSpeed =
    typeof obj.cdSpinSpeed === 'string' && VALID_CD_SPIN_SPEEDS.has(obj.cdSpinSpeed as CdSpinSpeed)
      ? (obj.cdSpinSpeed as CdSpinSpeed)
      : DEFAULT_MUSIC_PLAYER_SETTINGS.cdSpinSpeed;

  const repeatMode =
    typeof obj.repeatMode === 'string' && VALID_REPEAT_MODES.has(obj.repeatMode as RepeatMode)
      ? (obj.repeatMode as RepeatMode)
      : DEFAULT_MUSIC_PLAYER_SETTINGS.repeatMode;

  const theme =
    typeof obj.theme === 'string' && VALID_THEMES.has(obj.theme as MusicTheme)
      ? (obj.theme as MusicTheme)
      : DEFAULT_MUSIC_PLAYER_SETTINGS.theme;

  const rawRate = typeof obj.playbackRate === 'number' ? obj.playbackRate : DEFAULT_MUSIC_PLAYER_SETTINGS.playbackRate;
  const playbackRate = Number.isFinite(rawRate)
    ? Math.min(2, Math.max(0.5, Math.round(rawRate * 100) / 100))
    : DEFAULT_MUSIC_PLAYER_SETTINGS.playbackRate;

  return {
    thumbnailMode,
    cdSpinEnabled:
      typeof obj.cdSpinEnabled === 'boolean'
        ? obj.cdSpinEnabled
        : DEFAULT_MUSIC_PLAYER_SETTINGS.cdSpinEnabled,
    cdSpinSpeed,
    swipeToChangeTrack:
      typeof obj.swipeToChangeTrack === 'boolean'
        ? obj.swipeToChangeTrack
        : DEFAULT_MUSIC_PLAYER_SETTINGS.swipeToChangeTrack,
    showLibrary:
      typeof obj.showLibrary === 'boolean'
        ? obj.showLibrary
        : DEFAULT_MUSIC_PLAYER_SETTINGS.showLibrary,
    repeatMode,
    shuffle:
      typeof obj.shuffle === 'boolean' ? obj.shuffle : DEFAULT_MUSIC_PLAYER_SETTINGS.shuffle,
    playbackRate,
    theme,
    lastPlaylistId:
      typeof obj.lastPlaylistId === 'string'
        ? obj.lastPlaylistId.trim()
        : DEFAULT_MUSIC_PLAYER_SETTINGS.lastPlaylistId,
    favoriteTracks: normalizeTrackList(obj.favoriteTracks),
    hiddenPlaylistIds: Array.isArray(obj.hiddenPlaylistIds)
      ? Array.from(
          new Set(
            obj.hiddenPlaylistIds
              .filter((id): id is string => typeof id === 'string')
              .map((id) => id.trim())
              .filter(Boolean),
          ),
        )
      : [],
    dockOpen:
      typeof obj.dockOpen === 'boolean' ? obj.dockOpen : DEFAULT_MUSIC_PLAYER_SETTINGS.dockOpen,
    trendingAuto: mergeTrendingAutoSettings(obj.trendingAuto),
  };
}
