import { TaLedger, TaSettings } from './taTypes';
import { ExtensionSettings, ResumeWatchEntry, WatchStatsStore } from './types';

/** Google Drive 同期データのスキーマバージョン */
export const DRIVE_SYNC_SCHEMA_VERSION = 1;

/** Google Drive appDataFolder に保存する設定ファイル名 */
export const DRIVE_SYNC_FILE_NAME = 'kubedeck-settings.json';

/** Google Drive アプリ専用領域のみの OAuth スコープ */
export const DRIVE_SYNC_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';

/** タイムスタンプ誤差の競合判定しきい値（1時間 = 3,600,000 ms） */
export const DRIVE_SYNC_CONFLICT_THRESHOLD_MS = 60 * 60 * 1000;

/**
 * ローカルと Google Drive のタイムスタンプ誤差が1時間以上かどうかを判定する
 * ※初回端末（localUpdatedAt === 0）やリモート未取得時は競合扱いにしない
 */
export function hasTimestampConflict(
  localUpdatedAt: number,
  remoteUpdatedAt: number | null,
): boolean {
  if (!localUpdatedAt || localUpdatedAt <= 0) return false;
  if (remoteUpdatedAt === null || remoteUpdatedAt <= 0) return false;
  return Math.abs(remoteUpdatedAt - localUpdatedAt) >= DRIVE_SYNC_CONFLICT_THRESHOLD_MS;
}

/**
 * ミリ秒単位の時間差を日本語のわかりやすい表記へ整形する
 */
export function formatTimestampDiff(diffMs: number): string {
  const totalMinutes = Math.max(1, Math.floor(Math.abs(diffMs) / (60 * 1000)));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const minutes = totalMinutes % 60;

  if (days > 0) {
    return hours > 0 ? `${days}日${hours}時間` : `${days}日`;
  }
  if (hours > 0) {
    return minutes > 0 ? `${hours}時間${minutes}分` : `${hours}時間`;
  }
  return `${minutes}分`;
}

/**
 * Google Drive に保存する設定エンベロープ
 */
/**
 * PC・モバイル間引き継ぎ用の軽量キューアイテム
 */
export interface HandoffQueueItem {
  videoId: string;
  title: string;
  channelName: string;
  thumbnailUrl: string;
  watchUrl: string;
  durationText?: string;
  completed?: boolean;
}

export interface DriveSyncEnvelope {
  /** スキーマバージョン（将来の互換性管理用） */
  schemaVersion: number;
  /** アプリ識別子 */
  app: 'KubeDeck';
  /** 設定の最終更新日時（Unix ms） */
  updatedAt: number;
  /** 同期対象の KubeDeck 独自設定 */
  settings: ExtensionSettings;
  /** 視聴統計（syncWatchStats が ON の場合のみ直近12ヶ月分を含める） */
  watchStats?: WatchStatsStore;
  /** 視聴中リスト（長尺動画の続きから再生） */
  resumeWatchList?: ResumeWatchEntry[];
  /** 視聴完了トゥームストーン（videoId -> completedAt） */
  resumeCompletedVideoIds?: Record<string, number>;
  /** 音楽自動登録の設定（tf-ta-set） */
  taSet?: TaSettings;
  /** 音楽自動登録の台帳・履歴（tf-ta-led） */
  taLed?: TaLedger;
  /** PC・モバイル間引き継ぎ用の軽量キュー（未完了優先・最大30件） */
  handoffQueue?: HandoffQueueItem[];
}

/**
 * Google Drive 同期ステータス
 */
export type DriveSyncStatus =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'conflict'
  | 'error'
  | 'unconfigured';

/**
 * 端末ローカルに保持する同期状態（Drive には保存しない）
 */
export interface DriveSyncState {
  /** Google Drive 同期の有効・無効 */
  enabled: boolean;
  /** 設定変更時に自動アップロードするかどうか */
  autoSync: boolean;
  /** 視聴統計（直近12ヶ月）を同期対象に含めるかどうか */
  syncWatchStats: boolean;
  /** オプション画面から入力されたカスタム OAuth 2.0 クライアント ID */
  customClientId: string;
  /** オプション画面から入力されたカスタム OAuth 2.0 クライアント シークレット（リフレッシュトークン取得用・任意） */
  customClientSecret: string;
  /** 最終同期成功日時（Unix ms） */
  lastSyncedAt: number | null;
  /** ローカル設定の最終更新日時（Unix ms） */
  localUpdatedAt: number;
  /** リモート設定の最終更新日時（Unix ms） */
  remoteUpdatedAt: number | null;
  /** Google Drive 上のファイル ID キャッシュ */
  driveFileId: string | null;
  /** 現在の同期状態 */
  status: DriveSyncStatus;
  /** 直近のエラーメッセージ（日本語） */
  lastError: string | null;
}

/**
 * 初期同期状態
 */
export const DEFAULT_DRIVE_SYNC_STATE: DriveSyncState = {
  enabled: false,
  autoSync: true,
  syncWatchStats: false,
  customClientId: '',
  customClientSecret: '',
  lastSyncedAt: null,
  localUpdatedAt: 0,
  remoteUpdatedAt: null,
  driveFileId: null,
  status: 'unconfigured',
  lastError: null,
};

/**
 * ユーザー向け説明カタログ項目
 */
export interface SyncCatalogItem {
  /** 識別キー */
  key: string;
  /** 表示名 */
  label: string;
  /** ユーザー向けの分かりやすい日本語説明 */
  description: string;
}

/**
 * Google Drive で共有する KubeDeck 設定一覧
 * ※今後 ExtensionSettings に項目を追加した場合は必ずここにも追記すること
 */
export const SYNCABLE_SETTINGS_CATALOG: SyncCatalogItem[] = [
  {
    key: 'gridColumns',
    label: '通常動画の列数',
    description:
      'ホーム画面や検索結果などに並ぶ通常動画グリッドの1行あたり表示列数です（「標準」は YouTube デフォルト）。',
  },
  {
    key: 'shortsColumns',
    label: 'ショート動画の列数',
    description:
      'ショート動画グリッドの1行あたり表示列数です（「標準」は YouTube デフォルト）。',
  },
  {
    key: 'playlistOrder',
    label: '再生リストの表示順',
    description:
      'KubeDeck の「再生リスト」デッキ内でドラッグ＆ドロップして並べ替えた再生リストの順序です。',
  },
  {
    key: 'collapsedPlaylists',
    label: '再生リストの開閉状態',
    description:
      '各再生リストのカードを閉じているか開いているかという表示状態です。',
  },
  {
    key: 'dummyThumbnails',
    label: 'ダミーサムネイル表示（テスト）',
    description:
      '動画やショート動画のサムネイル画像をテスト用のダミー画像に置き換える切り替え設定です。',
  },
  {
    key: 'feedFilter',
    label: '並び替え・フィルタ・NGミュート',
    description:
      'ホーム等の並び替え設定、登録チャンネルの有無フィルタ、視聴済み・ショート棚・ミックス・メンバー限定・ライブのフィルタ、および NG キーワード・NG チャンネル設定です。',
  },
  {
    key: 'collapsedSubscriptionDates',
    label: '登録チャンネル日付の開閉状態',
    description:
      '登録チャンネル（過去7日間）画面で、日付ごとのセクションを閉じているか開いているかの状態です。',
  },
  {
    key: 'subscriptionFolders',
    label: '登録チャンネルのフォルダ分け・同期設定',
    description:
      '登録チャンネルを分類するフォルダ構成、各フォルダへの割り当て、および YouTube 登録チャンネルとの自動同期・登録解除時の削除設定です。',
  },
  {
    key: 'quickAddPlaylistId',
    label: '後で見る設定',
    description:
      'サムネイル左下の「後で見る」ボタンの表示有無と、追加先となる再生リストの指定です。',
  },
  {
    key: 'showSubscriptionStatusLine',
    label: '登録／未登録ライン表示',
    description:
      'サムネイルの外側（右側〜下側）に緑（登録チャンネル）／オレンジ（未登録チャンネル）のラインを表示するかどうかです。',
  },
  {
    key: 'tagCollection',
    label: '動画タグ・ハッシュタグ管理',
    description:
      '動画再生時に取得した概要欄の #ハッシュタグ、裏側のバックタグ、ピン留め状態、および自動取得の ON/OFF 設定です。',
  },
  {
    key: 'customNotifications',
    label: 'カスタム通知設定',
    description:
      '登録チャンネルごとの通知ON設定、タイトルに指定キーワードを含む動画を必ず通知するキーワード一覧、および既読状態です。',
  },
  {
    key: 'hideCreateButton',
    label: '「＋ 作成」ボタンの非表示',
    description:
      'YouTube ヘッダー右上にある「＋ 作成」ボタンを非表示にするかどうかです。',
  },
  {
    key: 'pauseVideoOnTabOpen',
    label: '動画タブを開いたときの自動停止',
    description:
      '新しいタブやURL直開きで動画ページを開いた際、自動再生せず停止したままにするかどうかです。',
  },
  {
    key: 'player',
    label: 'プレイヤー拡張設定',
    description:
      'タイムスタンプ＆チャプター表示、透明フロートコメント、字幕自動切替、カスタムおすすめ動画、SponsorBlock、ミニプレイヤー、就寝／休憩リマインダー、オーディオ拡張、自動プロファイル、視聴中リスト、次パート検知、Document PiP の設定です。',
  },
  {
    key: 'randomPlayFilters',
    label: 'ランダム再生フィルタ',
    description:
      'フォルダや動画尺・公開日・未視聴条件などを保存したランダム再生プリセット一覧です。',
  },
  {
    key: 'digestQueuePresets',
    label: 'ダイジェストキュー設定',
    description:
      '特定フォルダの新着動画をまとめて再生するためのダイジェストプリセット一覧です。',
  },
  {
    key: 'aiFolderSuggest',
    label: 'AI フォルダ分類提案設定',
    description:
      'AI プロバイダー・エンドポイント・モデル名・取得件数設定です（API キーはセキュリティのため端末ローカル専用で同期から除外されます）。',
  },
  {
    key: 'smartFolders',
    label: 'スマートフォルダ設定',
    description:
      'よく見るチャンネルや未視聴の長尺動画などを自動集計する動的フォルダの定義一覧です（視聴中リスト・完了状態も安全マージ同期）。',
  },
  {
    key: 'trends',
    label: 'Google 急上昇の地域設定',
    description:
      'Google 急上昇トレンドモーダルで既定表示する地域（全国・47都道府県）と、地域別検索インタレストに表示する都道府県リストです。',
  },
];

/**
 * Google Drive で共有しないデータ一覧
 */
export const EXCLUDED_DATA_CATALOG: SyncCatalogItem[] = [
  {
    key: 'watch_stats_and_ai_api_key',
    label: 'AI API キー（常時除外）／視聴統計（任意同期）',
    description:
      'AI フォルダ分類提案の API キーはセキュリティのため常に端末ローカル専用で同期から除外します。視聴統計（ytc_watch_stats）は同期トグルを ON にした場合のみ直近12ヶ月分を安全マージ同期します。',
  },
  {
    key: 'youtube_playlists_and_history',
    label: 'YouTube の再生リスト中身・視聴履歴',
    description:
      '再生リスト内の動画一覧・タイトル・件数や視聴履歴は YouTube 側ですでに同期されているため、Google Drive には保存しません。',
  },
  {
    key: 'pending_reload_tab_id',
    label: 'リロード待機タブ ID',
    description:
      '拡張機能リロード直後に該当タブを再読み込みするための一時的な内部情報であり、端末固有のため除外します。',
  },
  {
    key: 'drive_sync_state_and_auth',
    label: '同期状態・認証情報',
    description:
      '各端末ごとの最終同期時刻・エラー内容・OAuth 2.0 設定・アクセストークンは端末ローカルでのみ管理します。',
  },
];

/**
 * 同期設定の更新可能フィールド
 */
export type DriveSyncConfigPatch = Partial<
  Pick<
    DriveSyncState,
    'enabled' | 'autoSync' | 'syncWatchStats' | 'customClientId' | 'customClientSecret'
  >
>;

/**
 * Background から取得する同期ステータススナップショット
 */
export interface SyncStatusSnapshot {
  /** 現在の同期状態 */
  state: DriveSyncState;
  /** 現在のローカル設定 */
  settings: ExtensionSettings;
  /** launchWebAuthFlow 用のリダイレクト URI */
  redirectUri: string;
  /** manifest.json に oauth2.client_id が設定されているか */
  hasManifestOAuth: boolean;
  /** リフレッシュトークンが保存済みかどうか */
  hasRefreshToken: boolean;
}

/**
 * Content Script / Options から Background へのメッセージ型
 */
export type SyncMessageRequest =
  | { type: 'KUBEDECK_SYNC_GET_STATUS' }
  | { type: 'KUBEDECK_SYNC_REFRESH_REMOTE'; interactive?: boolean }
  | { type: 'KUBEDECK_SYNC_UPDATE_CONFIG'; patch: DriveSyncConfigPatch }
  | { type: 'KUBEDECK_SYNC_NOW'; interactive?: boolean }
  | { type: 'KUBEDECK_SYNC_PUSH'; interactive?: boolean }
  | { type: 'KUBEDECK_SYNC_PULL'; interactive?: boolean }
  | { type: 'KUBEDECK_SYNC_SIGN_OUT' }
  | { type: 'KUBEDECK_OPEN_OPTIONS' };

/**
 * Background から返すレスポンス型
 */
export interface SyncMessageResponse {
  /** 成否 */
  ok: boolean;
  /** 1時間以上のタイムスタンプ誤差による競合を検出したかどうか */
  conflictDetected?: boolean;
  /** 同期ステータス情報 */
  snapshot?: SyncStatusSnapshot;
  /** ユーザー向けの処理結果メッセージ */
  message?: string;
  /** エラー時の詳細メッセージ */
  error?: string;
}
