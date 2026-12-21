import {
  DEFAULT_DRIVE_SYNC_STATE,
  DriveSyncState,
  DriveSyncStatus,
} from './syncTypes';
import {
  CollectedTagEntry,
  CustomNotificationSettings,
  DEFAULT_CUSTOM_NOTIFICATIONS,
  DEFAULT_FEED_FILTER,
  DEFAULT_SETTINGS,
  DEFAULT_SUBSCRIPTION_FOLDERS,
  DEFAULT_TAG_COLLECTION,
  ExtensionSettings,
  FeedFilterSettings,
  HomeSortMode,
  LiveFilterMode,
  SubscriptionFilterMode,
  SubscriptionFolder,
  SubscriptionFolderSettings,
  TagCollectionSettings,
} from './types';

const VALID_SORT_MODES: ReadonlySet<HomeSortMode> = new Set([
  'default',
  'newest',
  'views_desc',
  'views_asc',
  'duration_asc',
  'duration_desc',
]);

const VALID_LIVE_FILTER_MODES: ReadonlySet<LiveFilterMode> = new Set([
  'all',
  'only',
  'exclude',
]);

const VALID_SUBSCRIPTION_FILTER_MODES: ReadonlySet<SubscriptionFilterMode> = new Set([
  'all',
  'subscribed',
  'unsubscribed',
]);

/**
 * 文字列配列をトリム・空文字除外・重複排除して正規化する
 */
function normalizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const trimmed = item.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

/**
 * 登録チャンネルフォルダ＆同期設定を正規化する
 */
export function mergeSubscriptionFolders(raw: unknown): SubscriptionFolderSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SUBSCRIPTION_FOLDERS, folders: [] };
  }
  const obj = raw as Record<string, unknown>;
  const folders: SubscriptionFolder[] = [];
  const seenIds = new Set<string>();

  if (Array.isArray(obj.folders)) {
    for (const item of obj.folders) {
      if (!item || typeof item !== 'object') continue;
      const f = item as Record<string, unknown>;
      const id = typeof f.id === 'string' && f.id.trim() ? f.id.trim() : '';
      const name = typeof f.name === 'string' && f.name.trim() ? f.name.trim() : '';
      if (!id || !name || seenIds.has(id)) continue;
      seenIds.add(id);

      const channelKeys: string[] = [];
      const seenKeys = new Set<string>();
      if (Array.isArray(f.channelKeys)) {
        for (const k of f.channelKeys) {
          if (typeof k !== 'string') continue;
          const norm = k.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
          if (!norm || seenKeys.has(norm)) continue;
          seenKeys.add(norm);
          channelKeys.push(norm);
        }
      }

      const parentId =
        typeof f.parentId === 'string' && f.parentId.trim() ? f.parentId.trim() : null;

      folders.push({
        id,
        name,
        parentId,
        channelKeys,
        collapsed: typeof f.collapsed === 'boolean' ? f.collapsed : false,
      });
    }
  }

  // 存在しない parentId・自己参照・循環参照を安全にルート（null）へ補正する
  const byId = new Map(folders.map((f) => [f.id, f]));
  for (const folder of folders) {
    if (!folder.parentId || folder.parentId === folder.id || !byId.has(folder.parentId)) {
      folder.parentId = null;
      continue;
    }
    const visited = new Set<string>([folder.id]);
    let cursor: string | null = folder.parentId;
    while (cursor) {
      if (visited.has(cursor)) {
        folder.parentId = null;
        break;
      }
      visited.add(cursor);
      cursor = byId.get(cursor)?.parentId ?? null;
    }
  }

  return {
    folders,
    autoSyncWithYouTube:
      typeof obj.autoSyncWithYouTube === 'boolean'
        ? obj.autoSyncWithYouTube
        : DEFAULT_SUBSCRIPTION_FOLDERS.autoSyncWithYouTube,
    removeUnsubscribedOnSync:
      typeof obj.removeUnsubscribedOnSync === 'boolean'
        ? obj.removeUnsubscribedOnSync
        : DEFAULT_SUBSCRIPTION_FOLDERS.removeUnsubscribedOnSync,
    lastSyncedAt: typeof obj.lastSyncedAt === 'number' ? obj.lastSyncedAt : null,
    presetVersion: typeof obj.presetVersion === 'number' ? obj.presetVersion : 0,
  };
}

const MAX_COLLECTED_TAGS = 500;

/**
 * タグエントリ配列を正規化（重複排除・上限カット）する
 */
function normalizeTagEntries(raw: unknown): CollectedTagEntry[] {
  if (!Array.isArray(raw)) return [];
  const byKey = new Map<string, CollectedTagEntry>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const tag = typeof obj.tag === 'string' ? obj.tag.trim() : '';
    if (!tag) continue;
    const key = tag.toLowerCase();
    const count =
      typeof obj.count === 'number' && Number.isFinite(obj.count) && obj.count > 0
        ? Math.floor(obj.count)
        : 1;
    const lastSeenAt =
      typeof obj.lastSeenAt === 'number' && Number.isFinite(obj.lastSeenAt)
        ? obj.lastSeenAt
        : Date.now();
    const pinned = obj.pinned === true;

    const existing = byKey.get(key);
    if (existing) {
      existing.count += count;
      existing.lastSeenAt = Math.max(existing.lastSeenAt, lastSeenAt);
      if (pinned) existing.pinned = true;
    } else {
      byKey.set(key, pinned ? { tag, count, lastSeenAt, pinned: true } : { tag, count, lastSeenAt });
    }
  }

  const list = Array.from(byKey.values());
  if (list.length <= MAX_COLLECTED_TAGS) return list;

  // 上限超過時はピン留め優先→最終取得が新しい順で保持する
  list.sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return b.lastSeenAt - a.lastSeenAt;
  });
  return list.slice(0, MAX_COLLECTED_TAGS);
}

/**
 * 動画タグ・ハッシュタグ収集管理設定を正規化する
 */
export function mergeTagCollection(raw: unknown): TagCollectionSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      autoCollect: DEFAULT_TAG_COLLECTION.autoCollect,
      hashtags: [],
      videoTags: [],
    };
  }
  const obj = raw as Record<string, unknown>;
  return {
    autoCollect:
      typeof obj.autoCollect === 'boolean'
        ? obj.autoCollect
        : DEFAULT_TAG_COLLECTION.autoCollect,
    hashtags: normalizeTagEntries(obj.hashtags),
    videoTags: normalizeTagEntries(obj.videoTags),
  };
}

const MAX_SEEN_VIDEO_IDS = 200;

/**
 * カスタム通知設定を正規化する
 */
export function mergeCustomNotifications(raw: unknown): CustomNotificationSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      enabled: DEFAULT_CUSTOM_NOTIFICATIONS.enabled,
      channelKeys: [],
      keywords: [],
      seenVideoIds: [],
    };
  }
  const obj = raw as Record<string, unknown>;

  const channelKeys: string[] = [];
  const seenCh = new Set<string>();
  if (Array.isArray(obj.channelKeys)) {
    for (const k of obj.channelKeys) {
      if (typeof k !== 'string') continue;
      const norm = k.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
      if (!norm || seenCh.has(norm)) continue;
      seenCh.add(norm);
      channelKeys.push(norm);
    }
  }

  const seenVideoIds: string[] = [];
  const seenVid = new Set<string>();
  if (Array.isArray(obj.seenVideoIds)) {
    for (const id of obj.seenVideoIds) {
      if (typeof id !== 'string') continue;
      const trimmed = id.trim();
      if (!trimmed || seenVid.has(trimmed)) continue;
      seenVid.add(trimmed);
      seenVideoIds.push(trimmed);
    }
  }

  return {
    enabled:
      typeof obj.enabled === 'boolean' ? obj.enabled : DEFAULT_CUSTOM_NOTIFICATIONS.enabled,
    channelKeys,
    keywords: normalizeStringList(obj.keywords),
    seenVideoIds:
      seenVideoIds.length > MAX_SEEN_VIDEO_IDS
        ? seenVideoIds.slice(seenVideoIds.length - MAX_SEEN_VIDEO_IDS)
        : seenVideoIds,
  };
}

/**
 * 並び替え・フィルタ・NGミュート設定を正規化する
 */
export function mergeFeedFilter(raw: unknown): FeedFilterSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_FEED_FILTER,
      mutedKeywords: [],
      mutedChannels: [],
    };
  }
  const obj = raw as Record<string, unknown>;
  const sortMode =
    typeof obj.sortMode === 'string' && VALID_SORT_MODES.has(obj.sortMode as HomeSortMode)
      ? (obj.sortMode as HomeSortMode)
      : DEFAULT_FEED_FILTER.sortMode;
  const liveFilter =
    typeof obj.liveFilter === 'string' && VALID_LIVE_FILTER_MODES.has(obj.liveFilter as LiveFilterMode)
      ? (obj.liveFilter as LiveFilterMode)
      : DEFAULT_FEED_FILTER.liveFilter;
  const subscriptionFilter =
    typeof obj.subscriptionFilter === 'string' &&
    VALID_SUBSCRIPTION_FILTER_MODES.has(obj.subscriptionFilter as SubscriptionFilterMode)
      ? (obj.subscriptionFilter as SubscriptionFilterMode)
      : DEFAULT_FEED_FILTER.subscriptionFilter;

  return {
    sortMode,
    pinLiveFirst:
      typeof obj.pinLiveFirst === 'boolean' ? obj.pinLiveFirst : DEFAULT_FEED_FILTER.pinLiveFirst,
    liveFilter,
    subscriptionFilter,
    hideWatched:
      typeof obj.hideWatched === 'boolean' ? obj.hideWatched : DEFAULT_FEED_FILTER.hideWatched,
    hideShortsShelf:
      typeof obj.hideShortsShelf === 'boolean'
        ? obj.hideShortsShelf
        : DEFAULT_FEED_FILTER.hideShortsShelf,
    hideMixes: typeof obj.hideMixes === 'boolean' ? obj.hideMixes : DEFAULT_FEED_FILTER.hideMixes,
    hideMembersOnly:
      typeof obj.hideMembersOnly === 'boolean'
        ? obj.hideMembersOnly
        : DEFAULT_FEED_FILTER.hideMembersOnly,
    mutedKeywords: normalizeStringList(obj.mutedKeywords),
    mutedChannels: normalizeStringList(obj.mutedChannels),
  };
}

/** ストレージ保存キー */
export const SETTINGS_STORAGE_KEY = 'ytc_settings';

/** 拡張機能リロード後に再読み込みするタブIDの保存キー */
export const PENDING_RELOAD_TAB_KEY = 'ytc_pending_reload_tab_id';

/** Google Drive 同期状態の保存キー（端末ローカル専用） */
export const DRIVE_SYNC_STATE_KEY = 'ytc_drive_sync_state';

/**
 * 設定保存時のオプション
 */
export interface SaveSettingsOptions {
  /** リモート（Google Drive）から復元した保存かどうか */
  fromRemote?: boolean;
  /** ローカル更新日時として記録するタイムスタンプ（Unix ms） */
  updatedAt?: number;
}

/** 有効な同期ステータス一覧 */
const VALID_SYNC_STATUSES: ReadonlySet<DriveSyncStatus> = new Set([
  'idle',
  'syncing',
  'synced',
  'error',
  'unconfigured',
]);

/**
 * chrome.storage.local が利用可能かどうかを判定する
 */
function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

/**
 * 保存された設定値を正規化する（旧バージョンのネスト形式も安全に吸収）
 */
export function mergeSettings(raw: unknown): ExtensionSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }

  const obj = raw as Record<string, unknown>;
  const legacyLayout =
    obj.layout && typeof obj.layout === 'object'
      ? (obj.layout as Record<string, unknown>)
      : undefined;

  const gridColumns =
    typeof obj.gridColumns === 'number'
      ? obj.gridColumns
      : typeof legacyLayout?.gridColumns === 'number'
        ? legacyLayout.gridColumns
        : DEFAULT_SETTINGS.gridColumns;

  const shortsColumns =
    typeof obj.shortsColumns === 'number'
      ? obj.shortsColumns
      : typeof legacyLayout?.shortsColumns === 'number'
        ? legacyLayout.shortsColumns
        : DEFAULT_SETTINGS.shortsColumns;

  const playlistOrder = Array.isArray(obj.playlistOrder)
    ? obj.playlistOrder.filter((id): id is string => typeof id === 'string' && id.length > 0)
    : [...DEFAULT_SETTINGS.playlistOrder];

  const collapsedPlaylists: Record<string, boolean> = {};
  if (obj.collapsedPlaylists && typeof obj.collapsedPlaylists === 'object' && !Array.isArray(obj.collapsedPlaylists)) {
    for (const [key, value] of Object.entries(obj.collapsedPlaylists as Record<string, unknown>)) {
      if (typeof value === 'boolean') {
        collapsedPlaylists[key] = value;
      }
    }
  }

  const dummyThumbnails =
    typeof obj.dummyThumbnails === 'boolean'
      ? obj.dummyThumbnails
      : DEFAULT_SETTINGS.dummyThumbnails;

  const feedFilter = mergeFeedFilter(obj.feedFilter);

  const collapsedSubscriptionDates: Record<string, boolean> = {};
  if (
    obj.collapsedSubscriptionDates &&
    typeof obj.collapsedSubscriptionDates === 'object' &&
    !Array.isArray(obj.collapsedSubscriptionDates)
  ) {
    const expireThresholdMs = Date.now() - 14 * 86400 * 1000;
    for (const [key, value] of Object.entries(
      obj.collapsedSubscriptionDates as Record<string, unknown>,
    )) {
      if (typeof value !== 'boolean') continue;
      // YYYY/MM/DD 形式で14日以上前の古い日付キーは自動除外する
      const m = key.match(/^(\d{4})\/(\d{2})\/(\d{2})$/);
      if (m) {
        const dt = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).getTime();
        if (Number.isFinite(dt) && dt < expireThresholdMs) {
          continue;
        }
      }
      collapsedSubscriptionDates[key] = value;
    }
  }

  const subscriptionFolders = mergeSubscriptionFolders(obj.subscriptionFolders);

  const quickAddPlaylistEnabled =
    typeof obj.quickAddPlaylistEnabled === 'boolean'
      ? obj.quickAddPlaylistEnabled
      : DEFAULT_SETTINGS.quickAddPlaylistEnabled;
  const quickAddPlaylistId =
    typeof obj.quickAddPlaylistId === 'string'
      ? obj.quickAddPlaylistId
      : DEFAULT_SETTINGS.quickAddPlaylistId;
  const quickAddPlaylistTitle =
    typeof obj.quickAddPlaylistTitle === 'string'
      ? obj.quickAddPlaylistTitle
      : DEFAULT_SETTINGS.quickAddPlaylistTitle;
  const showSubscriptionStatusLine =
    typeof obj.showSubscriptionStatusLine === 'boolean'
      ? obj.showSubscriptionStatusLine
      : DEFAULT_SETTINGS.showSubscriptionStatusLine;
  const tagCollection = mergeTagCollection(obj.tagCollection);
  const customNotifications = mergeCustomNotifications(obj.customNotifications);
  const hideCreateButton =
    typeof obj.hideCreateButton === 'boolean'
      ? obj.hideCreateButton
      : DEFAULT_SETTINGS.hideCreateButton;

  return {
    gridColumns,
    shortsColumns,
    playlistOrder,
    collapsedPlaylists,
    dummyThumbnails,
    feedFilter,
    collapsedSubscriptionDates,
    subscriptionFolders,
    quickAddPlaylistEnabled,
    quickAddPlaylistId,
    quickAddPlaylistTitle,
    showSubscriptionStatusLine,
    tagCollection,
    customNotifications,
    hideCreateButton,
  };
}

/**
 * 設定を読み込む
 */
export async function loadSettings(): Promise<ExtensionSettings> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
    return mergeSettings(result[SETTINGS_STORAGE_KEY]);
  }

  try {
    const json = localStorage.getItem(SETTINGS_STORAGE_KEY);
    return mergeSettings(json ? JSON.parse(json) : undefined);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * 保存された同期状態データを正規化する
 */
export function mergeDriveSyncState(raw: unknown): DriveSyncState {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_DRIVE_SYNC_STATE };
  }

  const obj = raw as Record<string, unknown>;
  const status =
    typeof obj.status === 'string' && VALID_SYNC_STATUSES.has(obj.status as DriveSyncStatus)
      ? (obj.status as DriveSyncStatus)
      : DEFAULT_DRIVE_SYNC_STATE.status;

  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : DEFAULT_DRIVE_SYNC_STATE.enabled,
    autoSync: typeof obj.autoSync === 'boolean' ? obj.autoSync : DEFAULT_DRIVE_SYNC_STATE.autoSync,
    customClientId:
      typeof obj.customClientId === 'string'
        ? obj.customClientId
        : DEFAULT_DRIVE_SYNC_STATE.customClientId,
    lastSyncedAt: typeof obj.lastSyncedAt === 'number' ? obj.lastSyncedAt : null,
    localUpdatedAt:
      typeof obj.localUpdatedAt === 'number'
        ? obj.localUpdatedAt
        : DEFAULT_DRIVE_SYNC_STATE.localUpdatedAt,
    remoteUpdatedAt: typeof obj.remoteUpdatedAt === 'number' ? obj.remoteUpdatedAt : null,
    driveFileId: typeof obj.driveFileId === 'string' ? obj.driveFileId : null,
    status,
    lastError: typeof obj.lastError === 'string' ? obj.lastError : null,
  };
}

/**
 * 同期状態を読み込む（端末ローカル専用）
 */
export async function loadDriveSyncState(): Promise<DriveSyncState> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(DRIVE_SYNC_STATE_KEY);
    return mergeDriveSyncState(result[DRIVE_SYNC_STATE_KEY]);
  }

  try {
    const json = localStorage.getItem(DRIVE_SYNC_STATE_KEY);
    return mergeDriveSyncState(json ? JSON.parse(json) : undefined);
  } catch {
    return { ...DEFAULT_DRIVE_SYNC_STATE };
  }
}

/**
 * 同期状態を保存する（端末ローカル専用）
 */
export async function saveDriveSyncState(state: DriveSyncState): Promise<void> {
  const normalized = mergeDriveSyncState(state);
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [DRIVE_SYNC_STATE_KEY]: normalized });
    return;
  }

  localStorage.setItem(DRIVE_SYNC_STATE_KEY, JSON.stringify(normalized));
  window.dispatchEvent(new CustomEvent('ytc-drive-sync-state-updated', { detail: normalized }));
}

/**
 * 同期状態を部分更新して保存後の状態を返す
 */
export async function patchDriveSyncState(
  patch: Partial<DriveSyncState>,
): Promise<DriveSyncState> {
  const current = await loadDriveSyncState();
  const next = mergeDriveSyncState({ ...current, ...patch });
  await saveDriveSyncState(next);
  return next;
}

/**
 * 同期状態の変更を購読し、解除関数を返す
 */
export function subscribeDriveSyncState(callback: (state: DriveSyncState) => void): () => void {
  if (hasChromeStorage()) {
    const listener = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string,
    ) => {
      if (areaName === 'local' && changes[DRIVE_SYNC_STATE_KEY]) {
        callback(mergeDriveSyncState(changes[DRIVE_SYNC_STATE_KEY].newValue));
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }

  const handler = (event: Event) => {
    const customEvent = event as CustomEvent<DriveSyncState>;
    callback(mergeDriveSyncState(customEvent.detail));
  };
  window.addEventListener('ytc-drive-sync-state-updated', handler);
  return () => window.removeEventListener('ytc-drive-sync-state-updated', handler);
}

/**
 * 設定を保存する
 */
export async function saveSettings(
  settings: ExtensionSettings,
  options?: SaveSettingsOptions,
): Promise<void> {
  const normalized = mergeSettings(settings);
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: normalized });
  } else {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    window.dispatchEvent(new CustomEvent('ytc-settings-updated', { detail: normalized }));
  }

  // リモートからの復元でない通常保存時はローカル更新日時を進める
  if (!options?.fromRemote) {
    await patchDriveSyncState({
      localUpdatedAt: options?.updatedAt ?? Date.now(),
    });
  }
}

/**
 * 設定の変更を購読し、解除関数を返す
 */
export function subscribeSettings(callback: (settings: ExtensionSettings) => void): () => void {
  if (hasChromeStorage()) {
    const listener = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string,
    ) => {
      if (areaName === 'local' && changes[SETTINGS_STORAGE_KEY]) {
        callback(mergeSettings(changes[SETTINGS_STORAGE_KEY].newValue));
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }

  const handler = (event: Event) => {
    const customEvent = event as CustomEvent<ExtensionSettings>;
    callback(mergeSettings(customEvent.detail));
  };
  window.addEventListener('ytc-settings-updated', handler);
  return () => window.removeEventListener('ytc-settings-updated', handler);
}
