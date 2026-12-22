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
  /** NGキーワード（動画タイトル部分一致） */
  mutedKeywords: string[];
  /** NGチャンネル名（チャンネル名部分一致） */
  mutedChannels: string[];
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
  mutedKeywords: [],
  mutedChannels: [],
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
}

/**
 * 初期カスタム通知設定
 */
export const DEFAULT_CUSTOM_NOTIFICATIONS: CustomNotificationSettings = {
  enabled: true,
  channelKeys: [],
  keywords: [],
  seenVideoIds: [],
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
}

/**
 * 初期プレイヤー設定
 */
export const DEFAULT_PLAYER_SETTINGS: PlayerSettings = {
  timestampsEnabled: true,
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
  /** YouTube プレイヤー拡張機能の設定 */
  player: PlayerSettings;
}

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
  },
};
