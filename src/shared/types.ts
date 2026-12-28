import {
  DEFAULT_MUSIC_PLAYER_SETTINGS,
  DEFAULT_MUSIC_TRENDING_AUTO_SETTINGS,
  MusicPlayerSettings,
} from './musicPlayerTypes';
export {
  DEFAULT_MUSIC_PLAYER_SETTINGS,
  DEFAULT_MUSIC_TRENDING_AUTO_SETTINGS,
  type MusicPlayerSettings,
  type MusicTrendingAutoSettings,
} from './musicPlayerTypes';

/**
 * ホーム等の動画並び替えモード
 */
export type HomeSortMode =
  | 'default'
  | 'newest'
  | 'views_desc'
  | 'views_asc'
  | 'duration_asc'
  | 'duration_desc';

/**
 * ライブ配信フィルタモード
 */
export type LiveFilterMode = 'all' | 'only' | 'exclude';

/**
 * 登録チャンネル有無フィルタモード
 */
export type SubscriptionFilterMode = 'all' | 'subscribed' | 'unsubscribed';

/**
 * 期限付き一時ミュート定義
 */
export interface TemporaryMuteEntry {
  id: string;
  kind: 'channel' | 'keyword';
  value: string;
  expiresAt: number;
}

/**
 * 並び替え・ノイズフィルタ・NGミュート設定
 */
export interface FeedFilterSettings {
  /** 並び替えモード */
  sortMode: HomeSortMode;
  /** 並び替え時にライブ配信中の動画を先頭固定するかどうか */
  pinLiveFirst: boolean;
  /** ライブ配信フィルタ */
  liveFilter: LiveFilterMode;
  /** 登録チャンネルの有無フィルタ */
  subscriptionFilter: SubscriptionFilterMode;
  /** 視聴済み動画を非表示にする */
  hideWatched: boolean;
  /** ショート棚を非表示にする */
  hideShortsShelf: boolean;
  /** ミックスリストを非表示にする */
  hideMixes: boolean;
  /** メンバー限定動画を非表示にする */
  hideMembersOnly: boolean;
  /** ホーム画面で適用中のスマートフォルダID（null の場合は未適用） */
  activeSmartFolderId: string | null;
  /** NGキーワード（動画タイトル部分一致） */
  mutedKeywords: string[];
  /** NGチャンネル名（チャンネル名部分一致） */
  mutedChannels: string[];
  /** ワンクリックで非表示にした動画ID一覧（最大500件） */
  hiddenVideoIds: string[];
  /** ワンクリックで視聴済みマークした動画ID一覧（最大500件） */
  markedWatchedVideoIds: string[];
  /** 期限付き一時ミュート（チャンネル / キーワード） */
  temporaryMutes: TemporaryMuteEntry[];
  /** フィード上のホバー自動再生プレビューを無効化する（軽量化） */
  disableHoverPreview: boolean;
  /** スポイラー（ネタバレ）ぼかし対象キーワード */
  spoilerKeywords: string[];
}

/**
 * 初期フィルタ設定
 */
export const DEFAULT_FEED_FILTER: FeedFilterSettings = {
  sortMode: 'default',
  pinLiveFirst: true,
  liveFilter: 'all',
  subscriptionFilter: 'all',
  hideWatched: false,
  hideShortsShelf: false,
  hideMixes: false,
  hideMembersOnly: false,
  activeSmartFolderId: null,
  mutedKeywords: [],
  mutedChannels: [],
  hiddenVideoIds: [],
  markedWatchedVideoIds: [],
  temporaryMutes: [],
  disableHoverPreview: false,
  spoilerKeywords: [],
};

/**
 * 登録チャンネルのフォルダ定義
 */
export interface SubscriptionFolder {
  /** フォルダ一意ID */
  id: string;
  /** フォルダ表示名 */
  name: string;
  /** 親フォルダID（null の場合はルート階層） */
  parentId: string | null;
  /** 所属チャンネルの正規化キー（href）配列 */
  channelKeys: string[];
  /** フォルダカードの開閉状態（true=閉じ、false=開き） */
  collapsed: boolean;
}

/**
 * 登録チャンネルのフォルダ分け＆YouTube同期設定
 */
export interface SubscriptionFolderSettings {
  /** フォルダ一覧 */
  folders: SubscriptionFolder[];
  /** ページを開いたときに YouTube の登録チャンネルと自動同期するか */
  autoSyncWithYouTube: boolean;
  /** 同期時に YouTube で登録解除されたチャンネルをフォルダから自動削除するか */
  removeUnsubscribedOnSync: boolean;
  /** 最終同期日時（Unix ms） */
  lastSyncedAt: number | null;
  /** 適用済みの既定フォルダ構成バージョン */
  presetVersion: number;
}

/**
 * 初期フォルダ設定
 */
export const DEFAULT_SUBSCRIPTION_FOLDERS: SubscriptionFolderSettings = {
  folders: [],
  autoSyncWithYouTube: true,
  removeUnsubscribedOnSync: true,
  lastSyncedAt: null,
  presetVersion: 0,
};

/** タグ保存上限の選択肢（1,000〜5,000件） */
export const TAG_COLLECTION_MAX_LIMITS = [1000, 2000, 3000, 4000, 5000] as const;

/** タグ保存上限の型 */
export type TagCollectionMaxLimit = (typeof TAG_COLLECTION_MAX_LIMITS)[number];

/**
 * タグが使用された動画のメタ情報
 */
export interface CollectedTagVideo {
  /** 動画タイトル */
  title: string;
  /** 最終取得日時（Unix ms） */
  lastSeenAt: number;
}

/**
 * 収集した動画タグ（ハッシュタグ・バックタグ統合）の1件データ
 */
export interface CollectedTagEntry {
  /** 正規化タグ文字列（先頭の # を除いた表記） */
  tag: string;
  /** 出現回数 */
  count: number;
  /** 最終取得日時（Unix ms） */
  lastSeenAt: number;
  /** このタグが使用された動画ID一覧（新しい順） */
  videoIds: string[];
  /** ピン留め状態 */
  pinned?: boolean;
}

/**
 * 動画タグ収集管理設定（ハッシュタグ・バックタグ統合管理）
 */
export interface TagCollectionSettings {
  /** 動画再生時に自動収集するか */
  autoCollect: boolean;
  /** 保存上限件数（超過時は古いものから自動削除） */
  maxEntries: TagCollectionMaxLimit;
  /** 収集したタグ一覧 */
  tags: CollectedTagEntry[];
  /** 使用動画IDとタイトルの辞書 */
  videos: Record<string, CollectedTagVideo>;
}

/**
 * 初期タグ収集設定
 */
export const DEFAULT_TAG_COLLECTION: TagCollectionSettings = {
  autoCollect: true,
  maxEntries: 1000,
  tags: [],
  videos: {},
};

/**
 * カスタム通知設定（チャンネル指定通知・タイトルキーワード必須通知）
 */
export interface CustomNotificationSettings {
  /** カスタム通知機能を有効にするか */
  enabled: boolean;
  /** 通知ONにした登録チャンネルの正規化キー配列 */
  channelKeys: string[];
  /** タイトルに含まれていたら必ず通知するキーワード配列 */
  keywords: string[];
  /** 既読にした動画ID配列（最新200件まで保持） */
  seenVideoIds: string[];
  /** おやすみモード（指定時間帯はポップアップ・休憩割り込みを抑止） */
  quietHoursEnabled: boolean;
  /** おやすみ開始時刻（HH:MM） */
  quietHoursStart: string;
  /** おやすみ終了時刻（HH:MM） */
  quietHoursEnd: string;
  /** ダイジェスト（まとめ）通知を有効にするか */
  digestEnabled: boolean;
  /** ダイジェスト通知時刻（HH:MM） */
  digestTime: string;
}

/**
 * 初期カスタム通知設定
 */
export const DEFAULT_CUSTOM_NOTIFICATIONS: CustomNotificationSettings = {
  enabled: true,
  channelKeys: [],
  keywords: [],
  seenVideoIds: [],
  quietHoursEnabled: false,
  quietHoursStart: '23:00',
  quietHoursEnd: '07:00',
  digestEnabled: false,
  digestTime: '20:00',
};

/** 透明フロートコメントの配置モード */
export type FloatCommentPosition = 'left' | 'right' | 'manual';

/** 透明フロートコメントの終了時挙動 */
export type FloatCommentEndBehavior = 'loop' | 'hide';

/** SponsorBlock のカテゴリ */
export type SponsorBlockCategory =
  | 'sponsor'
  | 'selfpromo'
  | 'interaction'
  | 'intro'
  | 'outro'
  | 'preview'
  | 'music_offtopic'
  | 'filler';

/** SponsorBlock のカテゴリ別アクション */
export type SponsorBlockAction = 'skip' | 'manual' | 'mute' | 'ignore';

/** スクロール追従ミニプレイヤーの配置隅 */
export type MiniPlayerCorner = 'bottom-right' | 'bottom-left' | 'top-right' | 'top-left';

/** ランダム再生フィルタプリセット */
export interface RandomPlayFilter {
  id: string;
  name: string;
  folderIds: string[];
  includeWatchLater?: boolean;
  unwatchedOnly: boolean;
  minDurationSec?: number;
  maxDurationSec?: number;
  publishedWithinDays?: number;
  excludeShorts: boolean;
  excludeLive: boolean;
}

/** ダイジェストキュープリセット */
export interface DigestQueuePreset {
  id: string;
  name: string;
  folderIds: string[];
  unwatchedOnly: boolean;
  publishedWithinHours: number;
  maxItems: number;
  sortOrder: 'newest' | 'oldest' | 'folderOrder' | 'shuffle';
  excludeShorts: boolean;
}

/** チャンネル／フォルダ別 プレイヤー自動プロファイル */
export interface PlayerAutoProfile {
  id: string;
  targetType: 'channel' | 'folder';
  targetId: string;
  /** 表示用ターゲット名（チャンネル名／フォルダ名） */
  targetName?: string;
  /** チャンネルページURL（例: /channel/UC... または /@handle） */
  targetUrl?: string;
  playbackRate?: number;
  preferredQuality?: string;
  subtitleMode?: 'inherit' | 'on' | 'off' | 'autoTranslate';
  subtitleLang?: string;
  autoTranslateDescription?: boolean;
  audioGainOffsetDb?: number;
}

/** Web Audio API オーディオ拡張設定 */
export interface AudioEnhancerSettings {
  enabled: boolean;             // デフォルト false
  nightMode: boolean;           // デフォルト false
  normalizeEnabled: boolean;    // デフォルト true
  boostPercent: number;         // 100〜300（デフォルト 100）
  channelGainOffsets: Record<string, number>; // channelId -> dB (-12〜+12)
}

/** 初期オーディオ拡張設定 */
export const DEFAULT_AUDIO_ENHANCER_SETTINGS: AudioEnhancerSettings = {
  enabled: false,
  nightMode: false,
  normalizeEnabled: true,
  boostPercent: 100,
  channelGainOffsets: {},
};

/** チャンネル別視聴統計 */
export interface ChannelWatchStat {
  channelId: string;
  channelTitle: string;
  lastWatchedAt: number;
  totalWatchSec: number;
  videoCount: number;
  completedCount: number;
}

/** 視聴統計ストア（端末ローカル専用） */
export interface WatchStatsStore {
  monthly: Record<string, Record<string, ChannelWatchStat>>; // "YYYY-MM" -> channelId
  hourlyWatchSec: Record<string, number>;                    // "0".."23"
  channelLastWatched: Record<string, number>;                // channelId -> epoch ms
}

/** 初期視聴統計ストア */
export const DEFAULT_WATCH_STATS_STORE: WatchStatsStore = {
  monthly: {},
  hourlyWatchSec: {},
  channelLastWatched: {},
};

/** AI フォルダ分類提案設定 */
export interface AiFolderSuggestSettings {
  enabled: boolean;             // デフォルト false
  provider: 'ollama' | 'openaiCompatible' | 'gemini';
  endpointUrl: string;          // デフォルト "http://localhost:11434/api/chat"
  model: string;                // 例: "qwen2.5:14b"
  apiKey?: string;              // ローカル専用（Drive同期から必ず除外）
  maxVideosPerChannel: number;  // デフォルト 3
}

/** 初期 AI フォルダ分類提案設定 */
export const DEFAULT_AI_FOLDER_SUGGEST_SETTINGS: AiFolderSuggestSettings = {
  enabled: false,
  provider: 'ollama',
  endpointUrl: 'http://localhost:11434/api/chat',
  model: 'qwen2.5:14b',
  maxVideosPerChannel: 3,
};

/** 長尺動画の続きから再生（視聴中リスト）1件 */
export interface ResumeWatchEntry {
  videoId: string;
  title: string;
  channelId: string;
  channelTitle: string;
  thumbnailUrl: string;
  currentTimeSec: number;
  durationSec: number;
  updatedAt: number;
  pinned?: boolean;
}

/** 視聴中リスト（続きから再生）設定 */
export interface ResumeWatchSettings {
  enabled: boolean;             // デフォルト true
  minDurationSec: number;       // デフォルト 1800（30分）
  targetFolderIds: string[];    // 尺に関係なく自動記録するフォルダID
  completionThreshold: number;  // デフォルト 0.85
  autoSeekOnOpen: boolean;      // デフォルト true
  maxEntries: number;           // デフォルト 50
}

export const DEFAULT_RESUME_WATCH_SETTINGS: ResumeWatchSettings = {
  enabled: true,
  minDurationSec: 1800,
  targetFolderIds: [],
  completionThreshold: 0.85,
  autoSeekOnOpen: true,
  maxEntries: 50,
};

/** シリーズ動画の次パート自動検知設定 */
export interface NextPartDetectorSettings {
  enabled: boolean;                    // デフォルト true
  showInCustomEndscreen: boolean;      // デフォルト true
  autoPlayNextPart: boolean;           // デフォルト false
  allowChannelSearchFallback: boolean; // デフォルト true
}

export const DEFAULT_NEXT_PART_DETECTOR_SETTINGS: NextPartDetectorSettings = {
  enabled: true,
  showInCustomEndscreen: true,
  autoPlayNextPart: false,
  allowChannelSearchFallback: true,
};

/** 検知された次パート動画情報 */
export interface DetectedNextPart {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  durationText?: string;
  channelId: string;
  detectedSeriesLabel: string;
  confidence: number;
}

/** スマートフォルダのルール種別 */
export type SmartFolderRuleType =
  | 'topWatchedChannels'
  | 'recentUploads'
  | 'unwatchedLongVideos'
  | 'tagOrKeyword'
  | 'trendingMusicPlaylist'
  | 'trendingScrape'
  | 'trendingApi'
  | 'custom';

/** スマートフォルダ定義 */
export interface SmartFolderDefinition {
  id: string;
  name: string;
  icon: string;
  enabled: boolean;
  builtIn?: boolean;
  ruleType: SmartFolderRuleType;
  params: {
    topChannelCount?: number;
    statsRangeMonths?: number;
    publishedWithinHours?: number;
    minDurationSec?: number;
    maxDurationSec?: number;
    unwatchedOnly?: boolean;
    excludeShorts?: boolean;
    excludeLive?: boolean;
    /** 日付毎に分けて表示するか（未指定時は true） */
    groupByDate?: boolean;
    /** 急上昇ランキングの初期表示ジャンル（未指定時は 'all'） */
    trendingCategory?: string;
    keywords?: string[];
    sourceFolderIds?: string[];
  };
}

/** Document Picture-in-Picture 設定 */
export interface DocumentPipSettings {
  enabled: boolean;                // デフォルト true
  defaultWidth: number;            // デフォルト 480
  defaultHeight: number;           // デフォルト 320
  showFloatCommentsInPip: boolean; // デフォルト true
  showControlsBar: boolean;        // デフォルト true
}

export const DEFAULT_DOCUMENT_PIP_SETTINGS: DocumentPipSettings = {
  enabled: true,
  defaultWidth: 480,
  defaultHeight: 320,
  showFloatCommentsInPip: true,
  showControlsBar: true,
};

/**
 * YouTube プレイヤー拡張機能の設定
 */
export interface PlayerSettings {
  /** タイムスタンプ＆チャプターまとめ表示のON/OFF */
  timestampsEnabled: boolean;
  /** 透明フロートコメント設定 */
  floatComments: {
    /** 表示ON/OFF */
    enabled: boolean;
    /** 配置（左 / 右 / 手動） */
    position: FloatCommentPosition;
    /** 手動配置X（プレイヤー幅に対する 0〜90%） */
    manualX: number;
    /** 手動配置Y（プレイヤー高さに対する 0〜80%） */
    manualY: number;
    /** 終了時の挙動（ループ / 消す） */
    endBehavior: FloatCommentEndBehavior;
    /** 文字サイズ（10〜24px） */
    fontSize: number;
    /** スクロール速度（0〜3、0=停止） */
    scrollSpeed: number;
  };
  /** 言語判定＆字幕自動操作設定 */
  subtitleAuto: {
    /** 自動判定・自動切替ON/OFF */
    enabled: boolean;
  };
  /** カスタムおすすめ動画（4枚横並び）設定 */
  customEndscreen: {
    /** カスタムおすすめ動画のON/OFF */
    enabled: boolean;
    /** 終了何秒前から表示するか（5〜60秒） */
    showBeforeEndSeconds: number;
    /** ランダム選出元フォルダ（再生リスト）ID（空時は後で見る設定→WL） */
    folderPlaylistId: string;
    /** ランダム選出元フォルダ名（表示用キャッシュ） */
    folderPlaylistTitle: string;
  };
  /** SponsorBlock 設定 */
  sponsorBlock: {
    /** 有効ON/OFF */
    enabled: boolean;
    /** スキップ時に通知トーストを表示するか */
    showNotice: boolean;
    /** シークバー上にセグメント色バーを表示するか */
    showBarOverlay: boolean;
    /** カテゴリ別アクション */
    categories: Record<SponsorBlockCategory, SponsorBlockAction>;
  };
  /** スクロール追従ミニプレイヤー設定 */
  miniPlayer: {
    /** 有効ON/OFF */
    enabled: boolean;
    /** 初期配置隅 */
    corner: MiniPlayerCorner;
    /** 横幅（280〜560px） */
    width: number;
  };
  /** 就寝時間リマインダー設定 */
  bedtimeReminder: {
    /** 有効ON/OFF */
    enabled: boolean;
    /** 開始時刻（HH:MM） */
    startTime: string;
    /** 終了時刻（HH:MM） */
    endTime: string;
  };
  /** 休憩リマインダー設定 */
  breakReminder: {
    /** 有効ON/OFF */
    enabled: boolean;
    /** 連続再生時間しきい値（5〜240分） */
    intervalMinutes: number;
  };
  /** オーディオ拡張設定（Web Audio API） */
  audioEnhancer: AudioEnhancerSettings;
  /** チャンネル／フォルダ別プレイヤー自動プロファイル一覧 */
  autoProfiles: PlayerAutoProfile[];
  /** チャンネルID／キー別の再生速度（プロファイルとは独立管理） */
  channelPlaybackRates: Record<string, number>;
  /** 長尺動画の続きから再生（視聴中リスト）設定 */
  resumeWatch: ResumeWatchSettings;
  /** シリーズ動画の次パート自動検知設定 */
  nextPartDetector: NextPartDetectorSettings;
  /** Document Picture-in-Picture 設定 */
  documentPip: DocumentPipSettings;
  /** 終了予定時刻（時計ベース・再生速度連動）をプレイヤーに表示するか */
  showEndTimeDisplay: boolean;
}

/**
 * 初期プレイヤー設定
 */
export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  timestampsEnabled: true,
  showEndTimeDisplay: true,
  floatComments: {
    enabled: true,
    position: 'left',
    manualX: 2,
    manualY: 10,
    endBehavior: 'loop',
    fontSize: 14,
    scrollSpeed: 1,
  },
  subtitleAuto: {
    enabled: true,
  },
  customEndscreen: {
    enabled: true,
    showBeforeEndSeconds: 15,
    folderPlaylistId: '',
    folderPlaylistTitle: '',
  },
  sponsorBlock: {
    enabled: true,
    showNotice: true,
    showBarOverlay: true,
    categories: {
      sponsor: 'skip',
      selfpromo: 'skip',
      interaction: 'manual',
      intro: 'manual',
      outro: 'manual',
      preview: 'ignore',
      music_offtopic: 'ignore',
      filler: 'ignore',
    },
  },
  miniPlayer: {
    enabled: true,
    corner: 'bottom-right',
    width: 384,
  },
  bedtimeReminder: {
    enabled: false,
    startTime: '23:30',
    endTime: '05:00',
  },
  breakReminder: {
    enabled: false,
    intervalMinutes: 60,
  },
  audioEnhancer: {
    ...DEFAULT_AUDIO_ENHANCER_SETTINGS,
    channelGainOffsets: {},
  },
  autoProfiles: [],
  channelPlaybackRates: {},
  resumeWatch: {
    ...DEFAULT_RESUME_WATCH_SETTINGS,
    targetFolderIds: [],
  },
  nextPartDetector: { ...DEFAULT_NEXT_PART_DETECTOR_SETTINGS },
  documentPip: { ...DEFAULT_DOCUMENT_PIP_SETTINGS },
};

/**
 * 拡張機能の設定データ（動画・ショートの列数、再生リスト順序・開閉状態、各種表示設定）
 */
export interface ExtensionSettings {
  /** ホーム等の動画グリッド列数（0の場合はYouTube標準） */
  gridColumns: number;
  /** ショート動画グリッド列数（0の場合はYouTube標準） */
  shortsColumns: number;
  /** 再生リストの表示順（playlistIdの配列） */
  playlistOrder: string[];
  /** 再生リストごとの蛇腹閉じ状態（true=閉じ、false=開き） */
  collapsedPlaylists: Record<string, boolean>;
  /** テスト用：サムネイルをダミー画像に置き換えるかどうか */
  dummyThumbnails: boolean;
  /** ホーム等の並び替え・ノイズフィルタ・NGミュート設定 */
  feedFilter: FeedFilterSettings;
  /** 登録チャンネル過去7日間ビューの日付別開閉状態（true=閉じ、false=開き） */
  collapsedSubscriptionDates: Record<string, boolean>;
  /** 登録チャンネルのフォルダ分け＆YouTube同期設定 */
  subscriptionFolders: SubscriptionFolderSettings;
  /** サムネイル左下に再生リスト直接登録ボタンを表示するか */
  quickAddPlaylistEnabled: boolean;
  /** 直接登録先の再生リストID */
  quickAddPlaylistId: string;
  /** 直接登録先の再生リスト名（表示用キャッシュ） */
  quickAddPlaylistTitle: string;
  /** サムネイル外側に登録／未登録チャンネルの L 字ラインを表示するか */
  showSubscriptionStatusLine: boolean;
  /** 動画タグ・ハッシュタグ収集管理設定 */
  tagCollection: TagCollectionSettings;
  /** カスタム通知設定 */
  customNotifications: CustomNotificationSettings;
  /** ヘッダーの「＋ 作成」ボタンを非表示にするか */
  hideCreateButton: boolean;
  /** 動画タブを開いたときに自動再生せず停止したままにするか */
  pauseVideoOnTabOpen: boolean;
  /** YouTube プレイヤー拡張機能の設定 */
  player: PlayerSettings;
  /** ランダム再生フィルタプリセット一覧 */
  randomPlayFilters: RandomPlayFilter[];
  /** ダイジェストキュープリセット一覧 */
  digestQueuePresets: DigestQueuePreset[];
  /** AI フォルダ分類提案設定（apiKey は Drive 同期から除外） */
  aiFolderSuggest: AiFolderSuggestSettings;
  /** スマートフォルダ（動的自動フォルダ）定義一覧 */
  smartFolders: SmartFolderDefinition[];
  /** Android対応ミュージックプレイヤー設定 */
  musicPlayer: MusicPlayerSettings;
  /** Google 急上昇ワードの地域設定 */
  trends: GoogleTrendsSettings;
  /** ストレージ自動クリーンアップ（GC）設定 */
  storageGc: StorageGcSettings;
  /** キーボードショートカット統合設定 */
  shortcuts: KeyboardShortcutsSettings;
}

/** キーボードショートカットのアクションID */
export type ShortcutActionId =
  | 'speedUp'
  | 'speedDown'
  | 'speedReset'
  | 'toggleDocumentPip'
  | 'toggleFloatComments'
  | 'toggleMiniPlayer';

/** キーバインド1件（key が空文字なら未割り当て） */
export interface ShortcutBinding {
  key: string;
  altKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
}

/** キーボードショートカット設定 */
export interface KeyboardShortcutsSettings {
  enabled: boolean;
  bindings: Record<ShortcutActionId, ShortcutBinding>;
}

/** 初期キーボードショートカット設定 */
export const DEFAULT_KEYBOARD_SHORTCUTS: KeyboardShortcutsSettings = {
  enabled: true,
  bindings: {
    speedUp: { key: ']', altKey: true, ctrlKey: false, shiftKey: false },
    speedDown: { key: '[', altKey: true, ctrlKey: false, shiftKey: false },
    speedReset: { key: '0', altKey: true, ctrlKey: false, shiftKey: false },
    toggleDocumentPip: { key: 'p', altKey: true, ctrlKey: false, shiftKey: false },
    toggleFloatComments: { key: 'c', altKey: true, ctrlKey: false, shiftKey: false },
    toggleMiniPlayer: { key: 'm', altKey: true, ctrlKey: false, shiftKey: false },
  },
};

/** ストレージ自動クリーンアップ保持期間の選択肢（日数。0は無制限） */
export const STORAGE_GC_RETENTION_OPTIONS = [30, 90, 180, 0] as const;

/** ストレージ自動クリーンアップ保持期間の型 */
export type StorageGcRetentionDays = (typeof STORAGE_GC_RETENTION_OPTIONS)[number];

/** ストレージ自動クリーンアップ（GC）設定 */
export interface StorageGcSettings {
  /** 古いキャッシュ・ログを自動削除する保持期間（日数。0は無制限） */
  retentionDays: StorageGcRetentionDays;
}

export const DEFAULT_STORAGE_GC_SETTINGS: StorageGcSettings = {
  retentionDays: 90,
};

/** Google 急上昇ワードの地域設定 */
export interface GoogleTrendsSettings {
  /** モーダルを開いたときのデフォルト地域コード（'JP' または 'JP-01'〜'JP-47'） */
  defaultGeo: string;
  /** 右カラム「地域別 検索インタレスト」に表示する都道府県コード一覧（最大6件） */
  trackedRegions: string[];
}

export const DEFAULT_GOOGLE_TRENDS_SETTINGS: GoogleTrendsSettings = {
  defaultGeo: 'JP',
  trackedRegions: ['JP-13', 'JP-27', 'JP-14', 'JP-23', 'JP-40'],
};

/**
 * 初期設定値
 */
export const DEFAULT_SETTINGS: ExtensionSettings = {
  gridColumns: 0,
  shortsColumns: 0,
  playlistOrder: [],
  collapsedPlaylists: {},
  dummyThumbnails: false,
  feedFilter: { ...DEFAULT_FEED_FILTER },
  collapsedSubscriptionDates: {},
  subscriptionFolders: { ...DEFAULT_SUBSCRIPTION_FOLDERS, folders: [] },
  quickAddPlaylistEnabled: true,
  quickAddPlaylistId: '',
  quickAddPlaylistTitle: '',
  showSubscriptionStatusLine: true,
  tagCollection: { autoCollect: true, maxEntries: 1000, tags: [], videos: {} },
  customNotifications: { ...DEFAULT_CUSTOM_NOTIFICATIONS, channelKeys: [], keywords: [], seenVideoIds: [] },
  hideCreateButton: false,
  pauseVideoOnTabOpen: false,
  player: {
    ...DEFAULT_PLAYER_SETTINGS,
    floatComments: { ...DEFAULT_PLAYER_SETTINGS.floatComments },
    subtitleAuto: { ...DEFAULT_PLAYER_SETTINGS.subtitleAuto },
    customEndscreen: { ...DEFAULT_PLAYER_SETTINGS.customEndscreen },
    sponsorBlock: {
      ...DEFAULT_PLAYER_SETTINGS.sponsorBlock,
      categories: { ...DEFAULT_PLAYER_SETTINGS.sponsorBlock.categories },
    },
    miniPlayer: { ...DEFAULT_PLAYER_SETTINGS.miniPlayer },
    bedtimeReminder: { ...DEFAULT_PLAYER_SETTINGS.bedtimeReminder },
    breakReminder: { ...DEFAULT_PLAYER_SETTINGS.breakReminder },
    audioEnhancer: {
      ...DEFAULT_AUDIO_ENHANCER_SETTINGS,
      channelGainOffsets: {},
    },
    autoProfiles: [],
    channelPlaybackRates: {},
    resumeWatch: {
      ...DEFAULT_RESUME_WATCH_SETTINGS,
      targetFolderIds: [],
    },
    nextPartDetector: { ...DEFAULT_NEXT_PART_DETECTOR_SETTINGS },
    documentPip: { ...DEFAULT_DOCUMENT_PIP_SETTINGS },
  },
  randomPlayFilters: [],
  digestQueuePresets: [],
  aiFolderSuggest: { ...DEFAULT_AI_FOLDER_SUGGEST_SETTINGS },
  smartFolders: [],
  musicPlayer: {
    ...DEFAULT_MUSIC_PLAYER_SETTINGS,
    favoriteTracks: [],
    hiddenPlaylistIds: [],
    trendingAuto: {
      ...DEFAULT_MUSIC_TRENDING_AUTO_SETTINGS,
      pinnedVideoIds: [],
      addedAtMap: {},
    },
  },
  trends: {
    ...DEFAULT_GOOGLE_TRENDS_SETTINGS,
    trackedRegions: [...DEFAULT_GOOGLE_TRENDS_SETTINGS.trackedRegions],
  },
  storageGc: { ...DEFAULT_STORAGE_GC_SETTINGS },
  shortcuts: {
    enabled: DEFAULT_KEYBOARD_SHORTCUTS.enabled,
    bindings: {
      speedUp: { ...DEFAULT_KEYBOARD_SHORTCUTS.bindings.speedUp },
      speedDown: { ...DEFAULT_KEYBOARD_SHORTCUTS.bindings.speedDown },
      speedReset: { ...DEFAULT_KEYBOARD_SHORTCUTS.bindings.speedReset },
      toggleDocumentPip: { ...DEFAULT_KEYBOARD_SHORTCUTS.bindings.toggleDocumentPip },
      toggleFloatComments: { ...DEFAULT_KEYBOARD_SHORTCUTS.bindings.toggleFloatComments },
      toggleMiniPlayer: { ...DEFAULT_KEYBOARD_SHORTCUTS.bindings.toggleMiniPlayer },
    },
  },
};
