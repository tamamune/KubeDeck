import {
  DEFAULT_DRIVE_SYNC_STATE,
  DriveSyncState,
  DriveSyncStatus,
} from './syncTypes';
import {
  CollectedTagEntry,
  CollectedTagVideo,
  CustomNotificationSettings,
  DEFAULT_CUSTOM_NOTIFICATIONS,
  DEFAULT_FEED_FILTER,
  DEFAULT_PLAYER_SETTINGS,
  DEFAULT_SETTINGS,
  DEFAULT_SUBSCRIPTION_FOLDERS,
  DEFAULT_TAG_COLLECTION,
  ExtensionSettings,
  FeedFilterSettings,
  FloatCommentEndBehavior,
  FloatCommentPosition,
  HomeSortMode,
  LiveFilterMode,
  MiniPlayerCorner,
  PlayerSettings,
  SponsorBlockAction,
  SponsorBlockCategory,
  SubscriptionFilterMode,
  SubscriptionFolder,
  SubscriptionFolderSettings,
  TAG_COLLECTION_MAX_LIMITS,
  TagCollectionMaxLimit,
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

const VALID_TAG_MAX_LIMITS: ReadonlySet<number> = new Set(TAG_COLLECTION_MAX_LIMITS);
const MAX_VIDEOS_PER_TAG = 50;

/**
 * タグ名を正規化する（前後の空白と先頭の # を除去）
 */
export function normalizeTagName(raw: string): string {
  return raw.trim().replace(/^#+/, '').trim();
}

/**
 * タグ保存上限を正規化する（1,000〜5,000件以外はデフォルト1,000件）
 */
export function normalizeTagMaxLimit(raw: unknown): TagCollectionMaxLimit {
  if (typeof raw === 'number' && VALID_TAG_MAX_LIMITS.has(raw)) {
    return raw as TagCollectionMaxLimit;
  }
  return DEFAULT_TAG_COLLECTION.maxEntries;
}

/**
 * タグ配列が上限を超えている場合、ピン留め優先→最終取得が新しい順で保持し、古いものから削除する
 */
export function trimTagEntries(
  entries: CollectedTagEntry[],
  maxEntries: number,
): CollectedTagEntry[] {
  if (entries.length <= maxEntries) return entries;
  const sorted = [...entries].sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return b.lastSeenAt - a.lastSeenAt;
  });
  return sorted.slice(0, maxEntries);
}

/**
 * どのタグからも参照されていない動画メタ情報を削除する
 */
export function pruneUnusedTagVideos(
  tags: CollectedTagEntry[],
  videos: Record<string, CollectedTagVideo>,
): Record<string, CollectedTagVideo> {
  const referenced = new Set<string>();
  for (const entry of tags) {
    for (const vid of entry.videoIds) {
      if (vid) referenced.add(vid);
    }
  }
  const next: Record<string, CollectedTagVideo> = {};
  for (const [vid, info] of Object.entries(videos)) {
    if (referenced.has(vid)) {
      next[vid] = info;
    }
  }
  return next;
}

/**
 * 動画ID配列を重複排除しつつ最大件数に丸める
 */
function mergeVideoIds(existing: string[], incoming: string[]): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const raw of [...incoming, ...existing]) {
    if (typeof raw !== 'string') continue;
    const vid = raw.trim();
    if (!vid || seen.has(vid)) continue;
    seen.add(vid);
    merged.push(vid);
    if (merged.length >= MAX_VIDEOS_PER_TAG) break;
  }
  return merged;
}

/**
 * タグエントリ配列（新形式・旧形式混在可）を正規化・統合マップへマージする
 */
function appendNormalizedTagEntries(
  byKey: Map<string, CollectedTagEntry>,
  raw: unknown,
): void {
  if (!Array.isArray(raw)) return;

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const rawTag = typeof obj.tag === 'string' ? obj.tag : '';
    const tag = normalizeTagName(rawTag);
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
    const videoIds = Array.isArray(obj.videoIds)
      ? mergeVideoIds([], obj.videoIds.filter((v): v is string => typeof v === 'string'))
      : [];

    const existing = byKey.get(key);
    if (existing) {
      existing.count += count;
      existing.lastSeenAt = Math.max(existing.lastSeenAt, lastSeenAt);
      existing.videoIds = mergeVideoIds(existing.videoIds, videoIds);
      if (pinned) existing.pinned = true;
    } else {
      const entry: CollectedTagEntry = {
        tag,
        count,
        lastSeenAt,
        videoIds,
      };
      if (pinned) entry.pinned = true;
      byKey.set(key, entry);
    }
  }
}

/**
 * 使用動画辞書を正規化する
 */
function normalizeTagVideos(raw: unknown): Record<string, CollectedTagVideo> {
  if (!raw || typeof raw !== 'object') return {};
  const result: Record<string, CollectedTagVideo> = {};
  for (const [rawId, val] of Object.entries(raw as Record<string, unknown>)) {
    const vid = rawId.trim();
    if (!vid || !val || typeof val !== 'object') continue;
    const obj = val as Record<string, unknown>;
    const title = typeof obj.title === 'string' && obj.title.trim() ? obj.title.trim() : vid;
    const lastSeenAt =
      typeof obj.lastSeenAt === 'number' && Number.isFinite(obj.lastSeenAt)
        ? obj.lastSeenAt
        : 0;
    result[vid] = { title, lastSeenAt };
  }
  return result;
}

/**
 * 動画タグ収集管理設定を正規化する（旧形式の hashtags / videoTags も自動統合する）
 */
export function mergeTagCollection(raw: unknown): TagCollectionSettings {
  if (!raw || typeof raw !== 'object') {
    return {
      autoCollect: DEFAULT_TAG_COLLECTION.autoCollect,
      maxEntries: DEFAULT_TAG_COLLECTION.maxEntries,
      tags: [],
      videos: {},
    };
  }
  const obj = raw as Record<string, unknown>;
  const maxEntries = normalizeTagMaxLimit(obj.maxEntries);

  const byKey = new Map<string, CollectedTagEntry>();
  // 新形式の統合リストと、旧形式の hashtags / videoTags をすべて統合する
  appendNormalizedTagEntries(byKey, obj.tags);
  appendNormalizedTagEntries(byKey, obj.hashtags);
  appendNormalizedTagEntries(byKey, obj.videoTags);

  const trimmedTags = trimTagEntries(Array.from(byKey.values()), maxEntries);
  const videos = pruneUnusedTagVideos(trimmedTags, normalizeTagVideos(obj.videos));

  return {
    autoCollect:
      typeof obj.autoCollect === 'boolean'
        ? obj.autoCollect
        : DEFAULT_TAG_COLLECTION.autoCollect,
    maxEntries,
    tags: trimmedTags,
    videos,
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

const VALID_FLOAT_POSITIONS: ReadonlySet<FloatCommentPosition> = new Set([
  'left',
  'right',
  'manual',
]);
const VALID_FLOAT_END_BEHAVIORS: ReadonlySet<FloatCommentEndBehavior> = new Set(['loop', 'hide']);
const VALID_SB_ACTIONS: ReadonlySet<SponsorBlockAction> = new Set([
  'skip',
  'manual',
  'mute',
  'ignore',
]);
const VALID_MINI_CORNERS: ReadonlySet<MiniPlayerCorner> = new Set([
  'bottom-right',
  'bottom-left',
  'top-right',
  'top-left',
]);
const SB_CATEGORY_KEYS: readonly SponsorBlockCategory[] = [
  'sponsor',
  'selfpromo',
  'interaction',
  'intro',
  'outro',
  'preview',
  'music_offtopic',
  'filler',
];

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function normalizeTimeHHMM(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  if (!/^\d{2}:\d{2}$/.test(trimmed)) return fallback;
  const [h, m] = trimmed.split(':').map(Number);
  if (h < 0 || h > 23 || m < 0 || m > 59) return fallback;
  return trimmed;
}

/**
 * プレイヤー拡張機能の設定を正規化する
 */
export function mergePlayerSettings(raw: unknown): PlayerSettings {
  const def = DEFAULT_PLAYER_SETTINGS;
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const fc = obj.floatComments && typeof obj.floatComments === 'object' ? (obj.floatComments as Record<string, unknown>) : {};
  const sa = obj.subtitleAuto && typeof obj.subtitleAuto === 'object' ? (obj.subtitleAuto as Record<string, unknown>) : {};
  const ce = obj.customEndscreen && typeof obj.customEndscreen === 'object' ? (obj.customEndscreen as Record<string, unknown>) : {};
  const sb = obj.sponsorBlock && typeof obj.sponsorBlock === 'object' ? (obj.sponsorBlock as Record<string, unknown>) : {};
  const sbCatsRaw = sb.categories && typeof sb.categories === 'object' ? (sb.categories as Record<string, unknown>) : {};
  const mp = obj.miniPlayer && typeof obj.miniPlayer === 'object' ? (obj.miniPlayer as Record<string, unknown>) : {};
  const br = obj.bedtimeReminder && typeof obj.bedtimeReminder === 'object' ? (obj.bedtimeReminder as Record<string, unknown>) : {};
  const bk = obj.breakReminder && typeof obj.breakReminder === 'object' ? (obj.breakReminder as Record<string, unknown>) : {};

  const categories = { ...def.sponsorBlock.categories };
  for (const key of SB_CATEGORY_KEYS) {
    const val = sbCatsRaw[key];
    if (typeof val === 'string' && VALID_SB_ACTIONS.has(val as SponsorBlockAction)) {
      categories[key] = val as SponsorBlockAction;
    }
  }

  return {
    timestampsEnabled:
      typeof obj.timestampsEnabled === 'boolean' ? obj.timestampsEnabled : def.timestampsEnabled,
    floatComments: {
      enabled: typeof fc.enabled === 'boolean' ? fc.enabled : def.floatComments.enabled,
      position:
        typeof fc.position === 'string' && VALID_FLOAT_POSITIONS.has(fc.position as FloatCommentPosition)
          ? (fc.position as FloatCommentPosition)
          : def.floatComments.position,
      manualX: clampNumber(fc.manualX, 0, 90, def.floatComments.manualX),
      manualY: clampNumber(fc.manualY, 0, 80, def.floatComments.manualY),
      endBehavior:
        typeof fc.endBehavior === 'string' &&
        VALID_FLOAT_END_BEHAVIORS.has(fc.endBehavior as FloatCommentEndBehavior)
          ? (fc.endBehavior as FloatCommentEndBehavior)
          : def.floatComments.endBehavior,
      fontSize: Math.round(clampNumber(fc.fontSize, 10, 24, def.floatComments.fontSize)),
      scrollSpeed: clampNumber(fc.scrollSpeed, 0, 3, def.floatComments.scrollSpeed),
    },
    subtitleAuto: {
      enabled: typeof sa.enabled === 'boolean' ? sa.enabled : def.subtitleAuto.enabled,
    },
    customEndscreen: {
      enabled: typeof ce.enabled === 'boolean' ? ce.enabled : def.customEndscreen.enabled,
      showBeforeEndSeconds: Math.round(
        clampNumber(ce.showBeforeEndSeconds, 5, 60, def.customEndscreen.showBeforeEndSeconds),
      ),
      folderPlaylistId:
        typeof ce.folderPlaylistId === 'string' ? ce.folderPlaylistId : def.customEndscreen.folderPlaylistId,
      folderPlaylistTitle:
        typeof ce.folderPlaylistTitle === 'string'
          ? ce.folderPlaylistTitle
          : def.customEndscreen.folderPlaylistTitle,
    },
    sponsorBlock: {
      enabled: typeof sb.enabled === 'boolean' ? sb.enabled : def.sponsorBlock.enabled,
      showNotice: typeof sb.showNotice === 'boolean' ? sb.showNotice : def.sponsorBlock.showNotice,
      showBarOverlay:
        typeof sb.showBarOverlay === 'boolean' ? sb.showBarOverlay : def.sponsorBlock.showBarOverlay,
      categories,
    },
    miniPlayer: {
      enabled: typeof mp.enabled === 'boolean' ? mp.enabled : def.miniPlayer.enabled,
      corner:
        typeof mp.corner === 'string' && VALID_MINI_CORNERS.has(mp.corner as MiniPlayerCorner)
          ? (mp.corner as MiniPlayerCorner)
          : def.miniPlayer.corner,
      width: Math.round(clampNumber(mp.width, 280, 560, def.miniPlayer.width)),
    },
    bedtimeReminder: {
      enabled: typeof br.enabled === 'boolean' ? br.enabled : def.bedtimeReminder.enabled,
      startTime: normalizeTimeHHMM(br.startTime, def.bedtimeReminder.startTime),
      endTime: normalizeTimeHHMM(br.endTime, def.bedtimeReminder.endTime),
    },
    breakReminder: {
      enabled: typeof bk.enabled === 'boolean' ? bk.enabled : def.breakReminder.enabled,
      intervalMinutes: Math.round(
        clampNumber(bk.intervalMinutes, 5, 240, def.breakReminder.intervalMinutes),
      ),
    },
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
  'conflict',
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
  const player = mergePlayerSettings(obj.player);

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
    player,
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
    customClientSecret:
      typeof obj.customClientSecret === 'string'
        ? obj.customClientSecret
        : DEFAULT_DRIVE_SYNC_STATE.customClientSecret,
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
