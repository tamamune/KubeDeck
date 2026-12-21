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

/**
 * 収集した動画タグ・ハッシュタグの1件データ
 */
export interface CollectedTagEntry {
  /** タグ文字列（ハッシュタグは先頭に # を含む） */
  tag: string;
  /** 出現回数 */
  count: number;
  /** 最終取得日時（Unix ms） */
  lastSeenAt: number;
  /** ピン留め状態 */
  pinned?: boolean;
}

/**
 * 動画タグ・ハッシュタグ収集管理設定
 */
export interface TagCollectionSettings {
  /** 動画再生時に自動収集するか */
  autoCollect: boolean;
  /** 概要欄から収集した #ハッシュタグ一覧 */
  hashtags: CollectedTagEntry[];
  /** 動画の裏側（keywords）から収集したバックタグ一覧 */
  videoTags: CollectedTagEntry[];
}

/**
 * 初期タグ収集設定
 */
export const DEFAULT_TAG_COLLECTION: TagCollectionSettings = {
  autoCollect: true,
  hashtags: [],
  videoTags: [],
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
  tagCollection: { autoCollect: true, hashtags: [], videoTags: [] },
  customNotifications: { ...DEFAULT_CUSTOM_NOTIFICATIONS, channelKeys: [], keywords: [], seenVideoIds: [] },
  hideCreateButton: false,
};
