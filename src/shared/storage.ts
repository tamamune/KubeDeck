import { mergeMusicPlayerSettings } from './musicPlayerTypes';
import {
  DEFAULT_DRIVE_SYNC_STATE,
  DriveSyncState,
  DriveSyncStatus,
} from './syncTypes';
import {
  AiFolderSuggestSettings,
  AudioEnhancerSettings,
  ChannelWatchStat,
  CollectedTagEntry,
  CollectedTagVideo,
  CustomNotificationSettings,
  DEFAULT_AI_FOLDER_SUGGEST_SETTINGS,
  DEFAULT_AUDIO_ENHANCER_SETTINGS,
  DEFAULT_CUSTOM_NOTIFICATIONS,
  DEFAULT_DOCUMENT_PIP_SETTINGS,
  DEFAULT_FEED_FILTER,
  DEFAULT_NEXT_PART_DETECTOR_SETTINGS,
  DEFAULT_PLAYER_SETTINGS,
  DEFAULT_RESUME_WATCH_SETTINGS,
  DEFAULT_GOOGLE_TRENDS_SETTINGS,
  DEFAULT_KEYBOARD_SHORTCUTS,
  DEFAULT_SETTINGS,
  DEFAULT_STORAGE_GC_SETTINGS,
  DEFAULT_SUBSCRIPTION_FOLDERS,
  DEFAULT_TAG_COLLECTION,
  DEFAULT_WATCH_STATS_STORE,
  DigestQueuePreset,
  GoogleTrendsSettings,
  DocumentPipSettings,
  ExtensionSettings,
  FeedFilterSettings,
  FloatCommentEndBehavior,
  FloatCommentPosition,
  HomeSortMode,
  KeyboardShortcutsSettings,
  LiveFilterMode,
  MiniPlayerCorner,
  NextPartDetectorSettings,
  PlayerAutoProfile,
  PlayerSettings,
  RandomPlayFilter,
  ResumeWatchEntry,
  ResumeWatchSettings,
  ShortcutActionId,
  ShortcutBinding,
  SmartFolderDefinition,
  SmartFolderRuleType,
  SponsorBlockAction,
  SponsorBlockCategory,
  STORAGE_GC_RETENTION_OPTIONS,
  StorageGcRetentionDays,
  StorageGcSettings,
  SubscriptionFilterMode,
  SubscriptionFolder,
  SubscriptionFolderSettings,
  TAG_COLLECTION_MAX_LIMITS,
  TagCollectionMaxLimit,
  TagCollectionSettings,
  TemporaryMuteEntry,
  WatchStatsStore,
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
      ...DEFAULT_CUSTOM_NOTIFICATIONS,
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

  const hhmmRe = /^\d{2}:\d{2}$/;
  const quietHoursEnabled =
    typeof obj.quietHoursEnabled === 'boolean'
      ? obj.quietHoursEnabled
      : DEFAULT_CUSTOM_NOTIFICATIONS.quietHoursEnabled;
  const quietHoursStart =
    typeof obj.quietHoursStart === 'string' && hhmmRe.test(obj.quietHoursStart)
      ? obj.quietHoursStart
      : DEFAULT_CUSTOM_NOTIFICATIONS.quietHoursStart;
  const quietHoursEnd =
    typeof obj.quietHoursEnd === 'string' && hhmmRe.test(obj.quietHoursEnd)
      ? obj.quietHoursEnd
      : DEFAULT_CUSTOM_NOTIFICATIONS.quietHoursEnd;
  const digestEnabled =
    typeof obj.digestEnabled === 'boolean'
      ? obj.digestEnabled
      : DEFAULT_CUSTOM_NOTIFICATIONS.digestEnabled;
  const digestTime =
    typeof obj.digestTime === 'string' && hhmmRe.test(obj.digestTime)
      ? obj.digestTime
      : DEFAULT_CUSTOM_NOTIFICATIONS.digestTime;

  return {
    enabled:
      typeof obj.enabled === 'boolean' ? obj.enabled : DEFAULT_CUSTOM_NOTIFICATIONS.enabled,
    channelKeys,
    keywords: normalizeStringList(obj.keywords),
    seenVideoIds:
      seenVideoIds.length > MAX_SEEN_VIDEO_IDS
        ? seenVideoIds.slice(seenVideoIds.length - MAX_SEEN_VIDEO_IDS)
        : seenVideoIds,
    quietHoursEnabled,
    quietHoursStart,
    quietHoursEnd,
    digestEnabled,
    digestTime,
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

const VALID_SUBTITLE_MODES: ReadonlySet<string> = new Set([
  'inherit',
  'on',
  'off',
  'autoTranslate',
]);

const VALID_DIGEST_SORT_ORDERS: ReadonlySet<string> = new Set([
  'newest',
  'oldest',
  'folderOrder',
  'shuffle',
]);

const VALID_AI_PROVIDERS: ReadonlySet<string> = new Set([
  'ollama',
  'openaiCompatible',
  'gemini',
]);

/**
 * オーディオ拡張設定を正規化する
 */
export function mergeAudioEnhancerSettings(raw: unknown): AudioEnhancerSettings {
  const def = DEFAULT_AUDIO_ENHANCER_SETTINGS;
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const offsets: Record<string, number> = {};
  if (obj.channelGainOffsets && typeof obj.channelGainOffsets === 'object' && !Array.isArray(obj.channelGainOffsets)) {
    for (const [k, v] of Object.entries(obj.channelGainOffsets as Record<string, unknown>)) {
      const chId = k.trim();
      if (!chId || typeof v !== 'number' || !Number.isFinite(v)) continue;
      offsets[chId] = Math.round(clampNumber(v, -12, 12, 0) * 10) / 10;
    }
  }
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : def.enabled,
    nightMode: typeof obj.nightMode === 'boolean' ? obj.nightMode : def.nightMode,
    normalizeEnabled:
      typeof obj.normalizeEnabled === 'boolean' ? obj.normalizeEnabled : def.normalizeEnabled,
    boostPercent: Math.round(clampNumber(obj.boostPercent, 100, 300, def.boostPercent)),
    channelGainOffsets: offsets,
  };
}

/**
 * プレイヤー自動プロファイル一覧を正規化する
 */
export function mergePlayerAutoProfiles(raw: unknown): PlayerAutoProfile[] {
  if (!Array.isArray(raw)) return [];
  const result: PlayerAutoProfile[] = [];
  const seenTargets = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const targetType = obj.targetType === 'channel' || obj.targetType === 'folder' ? obj.targetType : null;
    const targetId = typeof obj.targetId === 'string' ? obj.targetId.trim() : '';
    if (!targetType || !targetId) continue;
    const targetKey = `${targetType}:${targetId}`;
    if (seenTargets.has(targetKey)) continue;
    seenTargets.add(targetKey);

    const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim() : targetKey;
    const profile: PlayerAutoProfile = { id, targetType, targetId };
    if (typeof obj.targetName === 'string' && obj.targetName.trim()) {
      profile.targetName = obj.targetName.trim();
    }
    if (typeof obj.targetUrl === 'string' && obj.targetUrl.trim()) {
      profile.targetUrl = obj.targetUrl.trim();
    }
    if (typeof obj.playbackRate === 'number' && Number.isFinite(obj.playbackRate)) {
      profile.playbackRate = Math.round(clampNumber(obj.playbackRate, 0.25, 4, 1) * 100) / 100;
    }
    if (typeof obj.preferredQuality === 'string' && obj.preferredQuality.trim()) {
      profile.preferredQuality = obj.preferredQuality.trim();
    }
    if (typeof obj.subtitleMode === 'string' && VALID_SUBTITLE_MODES.has(obj.subtitleMode)) {
      profile.subtitleMode = obj.subtitleMode as PlayerAutoProfile['subtitleMode'];
    }
    if (typeof obj.subtitleLang === 'string' && obj.subtitleLang.trim()) {
      profile.subtitleLang = obj.subtitleLang.trim().toLowerCase();
    }
    if (typeof obj.autoTranslateDescription === 'boolean') {
      profile.autoTranslateDescription = obj.autoTranslateDescription;
    }
    if (typeof obj.audioGainOffsetDb === 'number' && Number.isFinite(obj.audioGainOffsetDb)) {
      profile.audioGainOffsetDb = Math.round(clampNumber(obj.audioGainOffsetDb, -12, 12, 0) * 10) / 10;
    }
    result.push(profile);
  }
  return result;
}

/**
 * ランダム再生フィルタ一覧を正規化する
 */
export function mergeRandomPlayFilters(raw: unknown): RandomPlayFilter[] {
  if (!Array.isArray(raw)) return [];
  const result: RandomPlayFilter[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    const filter: RandomPlayFilter = {
      id,
      name,
      folderIds: normalizeStringList(obj.folderIds),
      unwatchedOnly: Boolean(obj.unwatchedOnly),
      excludeShorts: Boolean(obj.excludeShorts),
      excludeLive: Boolean(obj.excludeLive),
    };
    if (typeof obj.includeWatchLater === 'boolean') filter.includeWatchLater = obj.includeWatchLater;
    if (typeof obj.minDurationSec === 'number' && Number.isFinite(obj.minDurationSec) && obj.minDurationSec >= 0) {
      filter.minDurationSec = Math.floor(obj.minDurationSec);
    }
    if (typeof obj.maxDurationSec === 'number' && Number.isFinite(obj.maxDurationSec) && obj.maxDurationSec >= 0) {
      filter.maxDurationSec = Math.floor(obj.maxDurationSec);
    }
    if (
      typeof obj.publishedWithinDays === 'number' &&
      Number.isFinite(obj.publishedWithinDays) &&
      obj.publishedWithinDays > 0
    ) {
      filter.publishedWithinDays = Math.floor(obj.publishedWithinDays);
    }
    result.push(filter);
  }
  return result;
}

/**
 * ダイジェストキュープリセット一覧を正規化する
 */
export function mergeDigestQueuePresets(raw: unknown): DigestQueuePreset[] {
  if (!Array.isArray(raw)) return [];
  const result: DigestQueuePreset[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    if (!id || !name || seen.has(id)) continue;
    seen.add(id);
    result.push({
      id,
      name,
      folderIds: normalizeStringList(obj.folderIds),
      unwatchedOnly: Boolean(obj.unwatchedOnly),
      publishedWithinHours: Math.round(clampNumber(obj.publishedWithinHours, 1, 24 * 365, 24)),
      maxItems: Math.round(clampNumber(obj.maxItems, 1, 200, 20)),
      sortOrder:
        typeof obj.sortOrder === 'string' && VALID_DIGEST_SORT_ORDERS.has(obj.sortOrder)
          ? (obj.sortOrder as DigestQueuePreset['sortOrder'])
          : 'newest',
      excludeShorts: typeof obj.excludeShorts === 'boolean' ? obj.excludeShorts : true,
    });
  }
  return result;
}

/**
 * AI フォルダ分類提案設定を正規化する
 */
export function mergeAiFolderSuggestSettings(raw: unknown): AiFolderSuggestSettings {
  const def = DEFAULT_AI_FOLDER_SUGGEST_SETTINGS;
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const result: AiFolderSuggestSettings = {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : def.enabled,
    provider:
      typeof obj.provider === 'string' && VALID_AI_PROVIDERS.has(obj.provider)
        ? (obj.provider as AiFolderSuggestSettings['provider'])
        : def.provider,
    endpointUrl:
      typeof obj.endpointUrl === 'string' && obj.endpointUrl.trim()
        ? obj.endpointUrl.trim()
        : def.endpointUrl,
    model: typeof obj.model === 'string' && obj.model.trim() ? obj.model.trim() : def.model,
    maxVideosPerChannel: Math.round(clampNumber(obj.maxVideosPerChannel, 1, 20, def.maxVideosPerChannel)),
  };
  if (typeof obj.apiKey === 'string' && obj.apiKey.trim()) {
    result.apiKey = obj.apiKey.trim();
  }
  return result;
}

/**
 * 視聴統計ストアを正規化する
 */
export function mergeWatchStatsStore(raw: unknown): WatchStatsStore {
  if (!raw || typeof raw !== 'object') {
    return { monthly: {}, hourlyWatchSec: {}, channelLastWatched: {} };
  }
  const obj = raw as Record<string, unknown>;

  const monthly: Record<string, Record<string, ChannelWatchStat>> = {};
  if (obj.monthly && typeof obj.monthly === 'object' && !Array.isArray(obj.monthly)) {
    for (const [ym, chMap] of Object.entries(obj.monthly as Record<string, unknown>)) {
      if (!/^\d{4}-\d{2}$/.test(ym) || !chMap || typeof chMap !== 'object' || Array.isArray(chMap)) {
        continue;
      }
      const nextChMap: Record<string, ChannelWatchStat> = {};
      for (const [chId, statRaw] of Object.entries(chMap as Record<string, unknown>)) {
        if (!chId || !statRaw || typeof statRaw !== 'object') continue;
        const s = statRaw as Record<string, unknown>;
        nextChMap[chId] = {
          channelId: typeof s.channelId === 'string' && s.channelId.trim() ? s.channelId.trim() : chId,
          channelTitle: typeof s.channelTitle === 'string' ? s.channelTitle : '',
          lastWatchedAt: typeof s.lastWatchedAt === 'number' && Number.isFinite(s.lastWatchedAt) ? s.lastWatchedAt : 0,
          totalWatchSec:
            typeof s.totalWatchSec === 'number' && Number.isFinite(s.totalWatchSec) && s.totalWatchSec > 0
              ? Math.floor(s.totalWatchSec)
              : 0,
          videoCount:
            typeof s.videoCount === 'number' && Number.isFinite(s.videoCount) && s.videoCount > 0
              ? Math.floor(s.videoCount)
              : 0,
          completedCount:
            typeof s.completedCount === 'number' && Number.isFinite(s.completedCount) && s.completedCount > 0
              ? Math.floor(s.completedCount)
              : 0,
        };
      }
      if (Object.keys(nextChMap).length > 0) {
        monthly[ym] = nextChMap;
      }
    }
  }

  const hourlyWatchSec: Record<string, number> = {};
  if (obj.hourlyWatchSec && typeof obj.hourlyWatchSec === 'object' && !Array.isArray(obj.hourlyWatchSec)) {
    for (const [hour, sec] of Object.entries(obj.hourlyWatchSec as Record<string, unknown>)) {
      const h = Number(hour);
      if (!Number.isInteger(h) || h < 0 || h > 23) continue;
      if (typeof sec === 'number' && Number.isFinite(sec) && sec > 0) {
        hourlyWatchSec[String(h)] = Math.floor(sec);
      }
    }
  }

  const channelLastWatched: Record<string, number> = {};
  if (
    obj.channelLastWatched &&
    typeof obj.channelLastWatched === 'object' &&
    !Array.isArray(obj.channelLastWatched)
  ) {
    for (const [chId, ts] of Object.entries(obj.channelLastWatched as Record<string, unknown>)) {
      if (!chId || typeof ts !== 'number' || !Number.isFinite(ts) || ts <= 0) continue;
      channelLastWatched[chId] = Math.floor(ts);
    }
  }

  return { monthly, hourlyWatchSec, channelLastWatched };
}

const VALID_SMART_FOLDER_RULES: ReadonlySet<SmartFolderRuleType> = new Set([
  'topWatchedChannels',
  'recentUploads',
  'unwatchedLongVideos',
  'tagOrKeyword',
  'trendingMusicPlaylist',
  'trendingScrape',
  'trendingApi',
  'custom',
]);

/**
 * 視聴中リスト（続きから再生）設定を正規化する
 */
export function mergeResumeWatchSettings(raw: unknown): ResumeWatchSettings {
  const def = DEFAULT_RESUME_WATCH_SETTINGS;
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : def.enabled,
    minDurationSec: Math.round(clampNumber(obj.minDurationSec, 60, 36000, def.minDurationSec)),
    targetFolderIds: normalizeStringList(obj.targetFolderIds),
    completionThreshold: clampNumber(obj.completionThreshold, 0.5, 0.99, def.completionThreshold),
    autoSeekOnOpen:
      typeof obj.autoSeekOnOpen === 'boolean' ? obj.autoSeekOnOpen : def.autoSeekOnOpen,
    maxEntries: Math.round(clampNumber(obj.maxEntries, 5, 200, def.maxEntries)),
  };
}

/**
 * 次パート自動検知設定を正規化する
 */
export function mergeNextPartDetectorSettings(raw: unknown): NextPartDetectorSettings {
  const def = DEFAULT_NEXT_PART_DETECTOR_SETTINGS;
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : def.enabled,
    showInCustomEndscreen:
      typeof obj.showInCustomEndscreen === 'boolean'
        ? obj.showInCustomEndscreen
        : def.showInCustomEndscreen,
    autoPlayNextPart:
      typeof obj.autoPlayNextPart === 'boolean' ? obj.autoPlayNextPart : def.autoPlayNextPart,
    allowChannelSearchFallback:
      typeof obj.allowChannelSearchFallback === 'boolean'
        ? obj.allowChannelSearchFallback
        : def.allowChannelSearchFallback,
  };
}

/**
 * Document PiP 設定を正規化する
 */
export function mergeDocumentPipSettings(raw: unknown): DocumentPipSettings {
  const def = DEFAULT_DOCUMENT_PIP_SETTINGS;
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    enabled: typeof obj.enabled === 'boolean' ? obj.enabled : def.enabled,
    defaultWidth: Math.round(clampNumber(obj.defaultWidth, 240, 1280, def.defaultWidth)),
    defaultHeight: Math.round(clampNumber(obj.defaultHeight, 160, 960, def.defaultHeight)),
    showFloatCommentsInPip:
      typeof obj.showFloatCommentsInPip === 'boolean'
        ? obj.showFloatCommentsInPip
        : def.showFloatCommentsInPip,
    showControlsBar:
      typeof obj.showControlsBar === 'boolean' ? obj.showControlsBar : def.showControlsBar,
  };
}

/**
 * スマートフォルダ定義一覧を正規化する
 */
export function mergeSmartFolders(raw: unknown): SmartFolderDefinition[] {
  if (!Array.isArray(raw)) return [];
  const result: SmartFolderDefinition[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const name = typeof obj.name === 'string' ? obj.name.trim() : '';
    const ruleType =
      typeof obj.ruleType === 'string' && VALID_SMART_FOLDER_RULES.has(obj.ruleType as SmartFolderRuleType)
        ? (obj.ruleType as SmartFolderRuleType)
        : null;
    if (!id || !name || !ruleType || seen.has(id)) continue;
    seen.add(id);

    const p = obj.params && typeof obj.params === 'object' ? (obj.params as Record<string, unknown>) : {};
    const params: SmartFolderDefinition['params'] = {};
    if (typeof p.topChannelCount === 'number' && Number.isFinite(p.topChannelCount)) {
      params.topChannelCount = Math.round(clampNumber(p.topChannelCount, 1, 100, 10));
    }
    if (typeof p.statsRangeMonths === 'number' && Number.isFinite(p.statsRangeMonths)) {
      params.statsRangeMonths = Math.round(clampNumber(p.statsRangeMonths, 1, 36, 3));
    }
    if (typeof p.publishedWithinHours === 'number' && Number.isFinite(p.publishedWithinHours)) {
      params.publishedWithinHours = Math.round(clampNumber(p.publishedWithinHours, 1, 8760, 48));
    }
    if (typeof p.minDurationSec === 'number' && Number.isFinite(p.minDurationSec) && p.minDurationSec >= 0) {
      params.minDurationSec = Math.floor(p.minDurationSec);
    }
    if (typeof p.maxDurationSec === 'number' && Number.isFinite(p.maxDurationSec) && p.maxDurationSec >= 0) {
      params.maxDurationSec = Math.floor(p.maxDurationSec);
    }
    if (typeof p.unwatchedOnly === 'boolean') params.unwatchedOnly = p.unwatchedOnly;
    if (typeof p.excludeShorts === 'boolean') params.excludeShorts = p.excludeShorts;
    if (typeof p.excludeLive === 'boolean') params.excludeLive = p.excludeLive;
    if (typeof p.groupByDate === 'boolean') params.groupByDate = p.groupByDate;
    if (typeof p.trendingCategory === 'string' && p.trendingCategory.trim()) {
      params.trendingCategory = p.trendingCategory.trim();
    }
    if (Array.isArray(p.keywords)) params.keywords = normalizeStringList(p.keywords);
    if (Array.isArray(p.sourceFolderIds)) params.sourceFolderIds = normalizeStringList(p.sourceFolderIds);

    result.push({
      id,
      name,
      icon: typeof obj.icon === 'string' && obj.icon.trim() ? obj.icon.trim() : '⚡',
      enabled: typeof obj.enabled === 'boolean' ? obj.enabled : true,
      builtIn: typeof obj.builtIn === 'boolean' ? obj.builtIn : undefined,
      ruleType,
      params,
    });
  }
  return result;
}

/**
 * 視聴中リストを正規化し、最大 maxEntries 件（ピン留め優先→更新日時新しい順）に整理する
 */
export function mergeResumeWatchList(raw: unknown, maxEntries = 50): ResumeWatchEntry[] {
  if (!Array.isArray(raw)) return [];
  const byVideo = new Map<string, ResumeWatchEntry>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const videoId = typeof obj.videoId === 'string' ? obj.videoId.trim() : '';
    if (!videoId) continue;
    const entry: ResumeWatchEntry = {
      videoId,
      title: typeof obj.title === 'string' ? obj.title : videoId,
      channelId: typeof obj.channelId === 'string' ? obj.channelId : '',
      channelTitle: typeof obj.channelTitle === 'string' ? obj.channelTitle : '',
      thumbnailUrl:
        typeof obj.thumbnailUrl === 'string' && obj.thumbnailUrl
          ? obj.thumbnailUrl
          : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
      currentTimeSec:
        typeof obj.currentTimeSec === 'number' && Number.isFinite(obj.currentTimeSec) && obj.currentTimeSec >= 0
          ? Math.floor(obj.currentTimeSec)
          : 0,
      durationSec:
        typeof obj.durationSec === 'number' && Number.isFinite(obj.durationSec) && obj.durationSec > 0
          ? Math.floor(obj.durationSec)
          : 0,
      updatedAt:
        typeof obj.updatedAt === 'number' && Number.isFinite(obj.updatedAt) ? obj.updatedAt : Date.now(),
    };
    if (obj.pinned === true) entry.pinned = true;

    const prev = byVideo.get(videoId);
    if (!prev || entry.updatedAt >= prev.updatedAt) {
      byVideo.set(videoId, entry);
    }
  }

  const sorted = Array.from(byVideo.values()).sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return b.updatedAt - a.updatedAt;
  });
  return sorted.slice(0, Math.max(1, maxEntries));
}

const MAX_RESUME_COMPLETED_IDS = 100;

/**
 * 視聴完了トゥームストーン辞書（videoId -> completedAt）を直近100件に正規化する
 */
export function mergeResumeCompletedVideoIds(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const entries = Object.entries(raw as Record<string, unknown>)
    .filter(
      (pair): pair is [string, number] =>
        Boolean(pair[0].trim()) && typeof pair[1] === 'number' && Number.isFinite(pair[1]) && pair[1] > 0,
    )
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_RESUME_COMPLETED_IDS);

  const result: Record<string, number> = {};
  for (const [k, v] of entries) {
    result[k.trim()] = Math.floor(v);
  }
  return result;
}

/**
 * 視聴中リスト（続きから再生）のストレージ保存キー
 */
export const RESUME_WATCH_LIST_KEY = 'ytc_resume_watch_list';

/**
 * 視聴完了トゥームストーンのストレージ保存キー
 */
export const RESUME_COMPLETED_IDS_KEY = 'ytc_resume_completed_video_ids';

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
    audioEnhancer: mergeAudioEnhancerSettings(obj.audioEnhancer),
    autoProfiles: mergePlayerAutoProfiles(obj.autoProfiles),
    channelPlaybackRates: (() => {
      const out: Record<string, number> = {};
      if (obj.channelPlaybackRates && typeof obj.channelPlaybackRates === 'object') {
        for (const [k, v] of Object.entries(obj.channelPlaybackRates as Record<string, unknown>)) {
          const normKey = k.trim().toLowerCase();
          if (!normKey || typeof v !== 'number' || !Number.isFinite(v)) continue;
          out[normKey] = Math.round(clampNumber(v, 0.25, 4, 1) * 100) / 100;
        }
      }
      return out;
    })(),
    resumeWatch: mergeResumeWatchSettings(obj.resumeWatch),
    nextPartDetector: mergeNextPartDetectorSettings(obj.nextPartDetector),
    documentPip: mergeDocumentPipSettings(obj.documentPip),
    showEndTimeDisplay:
      typeof obj.showEndTimeDisplay === 'boolean'
        ? obj.showEndTimeDisplay
        : def.showEndTimeDisplay,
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
      hiddenVideoIds: [],
      markedWatchedVideoIds: [],
      temporaryMutes: [],
      spoilerKeywords: [],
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
    activeSmartFolderId:
      typeof obj.activeSmartFolderId === 'string' && obj.activeSmartFolderId.trim() !== ''
        ? obj.activeSmartFolderId
        : null,
    mutedKeywords: normalizeStringList(obj.mutedKeywords),
    mutedChannels: normalizeStringList(obj.mutedChannels),
    hiddenVideoIds: normalizeStringList(obj.hiddenVideoIds).slice(-500),
    markedWatchedVideoIds: normalizeStringList(obj.markedWatchedVideoIds).slice(-500),
    temporaryMutes: (() => {
      if (!Array.isArray(obj.temporaryMutes)) return [];
      const now = Date.now();
      const out: TemporaryMuteEntry[] = [];
      const seen = new Set<string>();
      for (const item of obj.temporaryMutes) {
        if (!item || typeof item !== 'object') continue;
        const m = item as Record<string, unknown>;
        const kind = m.kind === 'channel' || m.kind === 'keyword' ? m.kind : null;
        const value = typeof m.value === 'string' ? m.value.trim() : '';
        const expiresAt = typeof m.expiresAt === 'number' && Number.isFinite(m.expiresAt) ? m.expiresAt : 0;
        if (!kind || !value || expiresAt <= now) continue;
        const dedupeKey = `${kind}:${value.toLowerCase()}`;
        if (seen.has(dedupeKey)) continue;
        seen.add(dedupeKey);
        const id = typeof m.id === 'string' && m.id.trim() ? m.id.trim() : `${kind}_${expiresAt}`;
        out.push({ id, kind, value, expiresAt });
      }
      return out.slice(-100);
    })(),
    disableHoverPreview:
      typeof obj.disableHoverPreview === 'boolean'
        ? obj.disableHoverPreview
        : DEFAULT_FEED_FILTER.disableHoverPreview,
    spoilerKeywords: normalizeStringList(obj.spoilerKeywords),
  };
}

/** ストレージ保存キー */
export const SETTINGS_STORAGE_KEY = 'ytc_settings';

/** 拡張機能リロード後に再読み込みするタブIDの保存キー */
export const PENDING_RELOAD_TAB_KEY = 'ytc_pending_reload_tab_id';

/** Google Drive 同期状態の保存キー（端末ローカル専用） */
export const DRIVE_SYNC_STATE_KEY = 'ytc_drive_sync_state';

/** 視聴統計ストアの保存キー（端末ローカル専用・Drive 同期対象外） */
export const WATCH_STATS_STORAGE_KEY = 'ytc_watch_stats';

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
  const pauseVideoOnTabOpen =
    typeof obj.pauseVideoOnTabOpen === 'boolean'
      ? obj.pauseVideoOnTabOpen
      : DEFAULT_SETTINGS.pauseVideoOnTabOpen;
  const player = mergePlayerSettings(obj.player);
  const randomPlayFilters = mergeRandomPlayFilters(obj.randomPlayFilters);
  const digestQueuePresets = mergeDigestQueuePresets(obj.digestQueuePresets);
  const aiFolderSuggest = mergeAiFolderSuggestSettings(obj.aiFolderSuggest);
  const smartFolders = mergeSmartFolders(obj.smartFolders);
  const musicPlayer = mergeMusicPlayerSettings(obj.musicPlayer);
  const trends = mergeGoogleTrendsSettings(obj.trends);
  const storageGc = mergeStorageGcSettings(obj.storageGc);
  const shortcuts = mergeKeyboardShortcuts(obj.shortcuts);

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
    pauseVideoOnTabOpen,
    player,
    randomPlayFilters,
    digestQueuePresets,
    aiFolderSuggest,
    smartFolders,
    musicPlayer,
    trends,
    storageGc,
    shortcuts,
  };
}

const SHORTCUT_ACTION_IDS: readonly ShortcutActionId[] = [
  'speedUp',
  'speedDown',
  'speedReset',
  'toggleDocumentPip',
  'toggleFloatComments',
  'toggleMiniPlayer',
];

function mergeShortcutBinding(raw: unknown, fallback: ShortcutBinding): ShortcutBinding {
  if (!raw || typeof raw !== 'object') {
    return { ...fallback };
  }
  const obj = raw as Record<string, unknown>;
  return {
    key: typeof obj.key === 'string' ? obj.key : fallback.key,
    altKey: typeof obj.altKey === 'boolean' ? obj.altKey : fallback.altKey,
    ctrlKey: typeof obj.ctrlKey === 'boolean' ? obj.ctrlKey : fallback.ctrlKey,
    shiftKey: typeof obj.shiftKey === 'boolean' ? obj.shiftKey : fallback.shiftKey,
  };
}

/**
 * キーボードショートカット統合設定を正規化する
 */
function mergeKeyboardShortcuts(raw: unknown): KeyboardShortcutsSettings {
  const defaultBindings = DEFAULT_KEYBOARD_SHORTCUTS.bindings;
  const bindings: Record<ShortcutActionId, ShortcutBinding> = {
    speedUp: { ...defaultBindings.speedUp },
    speedDown: { ...defaultBindings.speedDown },
    speedReset: { ...defaultBindings.speedReset },
    toggleDocumentPip: { ...defaultBindings.toggleDocumentPip },
    toggleFloatComments: { ...defaultBindings.toggleFloatComments },
    toggleMiniPlayer: { ...defaultBindings.toggleMiniPlayer },
  };
  if (!raw || typeof raw !== 'object') {
    return { enabled: DEFAULT_KEYBOARD_SHORTCUTS.enabled, bindings };
  }
  const obj = raw as Record<string, unknown>;
  const rawBindings =
    obj.bindings && typeof obj.bindings === 'object'
      ? (obj.bindings as Record<string, unknown>)
      : {};
  for (const id of SHORTCUT_ACTION_IDS) {
    bindings[id] = mergeShortcutBinding(rawBindings[id], defaultBindings[id]);
  }
  return {
    enabled:
      typeof obj.enabled === 'boolean' ? obj.enabled : DEFAULT_KEYBOARD_SHORTCUTS.enabled,
    bindings,
  };
}

/**
 * ストレージ自動クリーンアップ（GC）設定を正規化する
 */
function mergeStorageGcSettings(raw: unknown): StorageGcSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_STORAGE_GC_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const valid = new Set<number>(STORAGE_GC_RETENTION_OPTIONS);
  const retentionDays =
    typeof obj.retentionDays === 'number' && valid.has(obj.retentionDays)
      ? (obj.retentionDays as StorageGcRetentionDays)
      : DEFAULT_STORAGE_GC_SETTINGS.retentionDays;
  return { retentionDays };
}

/**
 * Google 急上昇の地域設定を正規化する
 */
function mergeGoogleTrendsSettings(raw: unknown): GoogleTrendsSettings {
  const validGeoRe = /^(JP|JP-(0[1-9]|[1-3][0-9]|4[0-7]))$/;
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      defaultGeo: DEFAULT_GOOGLE_TRENDS_SETTINGS.defaultGeo,
      trackedRegions: [...DEFAULT_GOOGLE_TRENDS_SETTINGS.trackedRegions],
    };
  }
  const obj = raw as Record<string, unknown>;
  const defaultGeo =
    typeof obj.defaultGeo === 'string' && validGeoRe.test(obj.defaultGeo)
      ? obj.defaultGeo
      : DEFAULT_GOOGLE_TRENDS_SETTINGS.defaultGeo;

  const trackedRegions: string[] = [];
  if (Array.isArray(obj.trackedRegions)) {
    for (const r of obj.trackedRegions) {
      if (
        typeof r === 'string' &&
        r !== 'JP' &&
        validGeoRe.test(r) &&
        !trackedRegions.includes(r)
      ) {
        trackedRegions.push(r);
        if (trackedRegions.length >= 6) break;
      }
    }
  }

  return {
    defaultGeo,
    trackedRegions:
      trackedRegions.length > 0
        ? trackedRegions
        : [...DEFAULT_GOOGLE_TRENDS_SETTINGS.trackedRegions],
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
    syncWatchStats:
      typeof obj.syncWatchStats === 'boolean'
        ? obj.syncWatchStats
        : DEFAULT_DRIVE_SYNC_STATE.syncWatchStats,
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
 * Drive 同期アップロード前にローカル専用の秘密情報（API キー）を除外したコピーを返す
 */
export function stripLocalSecretsForSync(settings: ExtensionSettings): ExtensionSettings {
  const { apiKey: _ignored, ...safeAi } = settings.aiFolderSuggest;
  return {
    ...settings,
    aiFolderSuggest: safeAi,
  };
}

/**
 * Drive 同期復元時にローカル専用の秘密情報（API キー）を保持したコピーを返す
 */
export function restoreLocalSecretsAfterSync(
  remoteSettings: ExtensionSettings,
  localSettings: ExtensionSettings,
): ExtensionSettings {
  const merged = mergeSettings(remoteSettings);
  const localApiKey = localSettings.aiFolderSuggest?.apiKey;
  if (localApiKey) {
    return {
      ...merged,
      aiFolderSuggest: {
        ...merged.aiFolderSuggest,
        apiKey: localApiKey,
      },
    };
  }
  const { apiKey: _ignored, ...safeAi } = merged.aiFolderSuggest;
  return {
    ...merged,
    aiFolderSuggest: safeAi,
  };
}

/**
 * 視聴統計ストアを読み込む（端末ローカル専用）
 */
export async function loadWatchStats(): Promise<WatchStatsStore> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(WATCH_STATS_STORAGE_KEY);
    return mergeWatchStatsStore(result[WATCH_STATS_STORAGE_KEY]);
  }
  try {
    const json = localStorage.getItem(WATCH_STATS_STORAGE_KEY);
    return mergeWatchStatsStore(json ? JSON.parse(json) : undefined);
  } catch {
    return {
      monthly: { ...DEFAULT_WATCH_STATS_STORE.monthly },
      hourlyWatchSec: { ...DEFAULT_WATCH_STATS_STORE.hourlyWatchSec },
      channelLastWatched: { ...DEFAULT_WATCH_STATS_STORE.channelLastWatched },
    };
  }
}

/**
 * 視聴統計ストアを保存する（端末ローカル専用）
 */
export async function saveWatchStats(store: WatchStatsStore): Promise<void> {
  const normalized = mergeWatchStatsStore(store);
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [WATCH_STATS_STORAGE_KEY]: normalized });
    return;
  }
  try {
    localStorage.setItem(WATCH_STATS_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // 無視
  }
}

/**
 * 視聴統計から直近 N ヶ月分のみを抽出して返す（同期サイズ抑制用）
 */
export function filterRecentWatchStats(store: WatchStatsStore, months = 12): WatchStatsStore {
  const now = new Date();
  const allowedMonths = new Set<string>();
  for (let i = 0; i < months; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    allowedMonths.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  const monthly: WatchStatsStore['monthly'] = {};
  for (const [ym, chMap] of Object.entries(store.monthly)) {
    if (allowedMonths.has(ym)) {
      monthly[ym] = chMap;
    }
  }
  return {
    monthly,
    hourlyWatchSec: { ...store.hourlyWatchSec },
    channelLastWatched: { ...store.channelLastWatched },
  };
}

/**
 * ローカルとリモートの視聴統計を単純上書きせず、各指標の大きい方を採用して安全にマージする
 */
export function mergeWatchStatsSafely(
  local: WatchStatsStore,
  remote: WatchStatsStore,
): WatchStatsStore {
  const monthly: WatchStatsStore['monthly'] = {};
  const allMonths = new Set([...Object.keys(local.monthly), ...Object.keys(remote.monthly)]);

  for (const ym of allMonths) {
    const lMap = local.monthly[ym] ?? {};
    const rMap = remote.monthly[ym] ?? {};
    const allChIds = new Set([...Object.keys(lMap), ...Object.keys(rMap)]);
    const mergedChMap: Record<string, ChannelWatchStat> = {};

    for (const chId of allChIds) {
      const l = lMap[chId];
      const r = rMap[chId];
      if (l && r) {
        mergedChMap[chId] = {
          channelId: chId,
          channelTitle:
            l.lastWatchedAt >= r.lastWatchedAt
              ? l.channelTitle || r.channelTitle
              : r.channelTitle || l.channelTitle,
          lastWatchedAt: Math.max(l.lastWatchedAt, r.lastWatchedAt),
          totalWatchSec: Math.max(l.totalWatchSec, r.totalWatchSec),
          videoCount: Math.max(l.videoCount, r.videoCount),
          completedCount: Math.max(l.completedCount, r.completedCount),
        };
      } else {
        const single = l ?? r!;
        mergedChMap[chId] = { ...single };
      }
    }
    if (Object.keys(mergedChMap).length > 0) {
      monthly[ym] = mergedChMap;
    }
  }

  const hourlyWatchSec: Record<string, number> = {};
  const allHours = new Set([
    ...Object.keys(local.hourlyWatchSec),
    ...Object.keys(remote.hourlyWatchSec),
  ]);
  for (const h of allHours) {
    hourlyWatchSec[h] = Math.max(local.hourlyWatchSec[h] ?? 0, remote.hourlyWatchSec[h] ?? 0);
  }

  const channelLastWatched: Record<string, number> = {};
  const allLastCh = new Set([
    ...Object.keys(local.channelLastWatched),
    ...Object.keys(remote.channelLastWatched),
  ]);
  for (const chId of allLastCh) {
    channelLastWatched[chId] = Math.max(
      local.channelLastWatched[chId] ?? 0,
      remote.channelLastWatched[chId] ?? 0,
    );
  }

  return mergeWatchStatsStore({ monthly, hourlyWatchSec, channelLastWatched });
}

/**
 * 視聴統計ストアを差分更新して保存後のデータを返す
 */
export async function updateWatchStats(
  updater: (current: WatchStatsStore) => WatchStatsStore,
): Promise<WatchStatsStore> {
  const current = await loadWatchStats();
  const next = mergeWatchStatsStore(updater(current));
  await saveWatchStats(next);
  return next;
}

/**
 * 視聴中リストを読み込む
 */
export async function loadResumeWatchList(maxEntries = 50): Promise<ResumeWatchEntry[]> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(RESUME_WATCH_LIST_KEY);
    return mergeResumeWatchList(result[RESUME_WATCH_LIST_KEY], maxEntries);
  }
  try {
    const json = localStorage.getItem(RESUME_WATCH_LIST_KEY);
    return mergeResumeWatchList(json ? JSON.parse(json) : undefined, maxEntries);
  } catch {
    return [];
  }
}

/**
 * 視聴中リストを保存する
 */
export async function saveResumeWatchList(
  entries: ResumeWatchEntry[],
  maxEntries = 50,
): Promise<ResumeWatchEntry[]> {
  const normalized = mergeResumeWatchList(entries, maxEntries);
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [RESUME_WATCH_LIST_KEY]: normalized });
    return normalized;
  }
  try {
    localStorage.setItem(RESUME_WATCH_LIST_KEY, JSON.stringify(normalized));
    window.dispatchEvent(new CustomEvent('ytc-resume-watch-updated', { detail: normalized }));
  } catch {
    // 無視
  }
  return normalized;
}

/**
 * 視聴中リストの変更を購読し、解除関数を返す
 */
export function subscribeResumeWatchList(
  callback: (entries: ResumeWatchEntry[]) => void,
): () => void {
  if (hasChromeStorage()) {
    const listener = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string,
    ) => {
      if (areaName === 'local' && changes[RESUME_WATCH_LIST_KEY]) {
        callback(mergeResumeWatchList(changes[RESUME_WATCH_LIST_KEY].newValue));
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }
  const handler = (event: Event) => {
    const customEvent = event as CustomEvent<ResumeWatchEntry[]>;
    callback(mergeResumeWatchList(customEvent.detail));
  };
  window.addEventListener('ytc-resume-watch-updated', handler);
  return () => window.removeEventListener('ytc-resume-watch-updated', handler);
}

/**
 * 視聴完了トゥームストーンを読み込む
 */
export async function loadResumeCompletedVideoIds(): Promise<Record<string, number>> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(RESUME_COMPLETED_IDS_KEY);
    return mergeResumeCompletedVideoIds(result[RESUME_COMPLETED_IDS_KEY]);
  }
  try {
    const json = localStorage.getItem(RESUME_COMPLETED_IDS_KEY);
    return mergeResumeCompletedVideoIds(json ? JSON.parse(json) : undefined);
  } catch {
    return {};
  }
}

/**
 * 視聴完了トゥームストーンを記録する（直近100件を保持）
 */
export async function recordResumeCompletedVideoId(videoId: string): Promise<void> {
  const id = videoId.trim();
  if (!id) return;
  const current = await loadResumeCompletedVideoIds();
  const next = mergeResumeCompletedVideoIds({ ...current, [id]: Date.now() });
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [RESUME_COMPLETED_IDS_KEY]: next });
    return;
  }
  try {
    localStorage.setItem(RESUME_COMPLETED_IDS_KEY, JSON.stringify(next));
  } catch {
    // 無視
  }
}

/**
 * 視聴完了トゥームストーン辞書をそのまま保存する
 */
export async function saveResumeCompletedVideoIds(
  map: Record<string, number>,
): Promise<Record<string, number>> {
  const normalized = mergeResumeCompletedVideoIds(map);
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [RESUME_COMPLETED_IDS_KEY]: normalized });
    return normalized;
  }
  try {
    localStorage.setItem(RESUME_COMPLETED_IDS_KEY, JSON.stringify(normalized));
  } catch {
    // 無視
  }
  return normalized;
}

/**
 * ローカルとリモートの視聴中リスト・完了トゥームストーンを安全に競合マージする
 * - completedIds は同一 videoId で新しい完了時刻を採用（最新100件）
 * - resumeWatchList は同一 videoId で updatedAt が新しい方を採用
 * - ただし completedIds[videoId] > entry.updatedAt の動画は完走済みとして除外する
 */
export function mergeResumeWatchDataSafely(
  localList: ResumeWatchEntry[],
  localCompleted: Record<string, number>,
  remoteList: ResumeWatchEntry[],
  remoteCompleted: Record<string, number>,
  maxEntries = 50,
): { list: ResumeWatchEntry[]; completedIds: Record<string, number> } {
  const mergedCompletedRaw: Record<string, number> = { ...localCompleted };
  for (const [vid, ts] of Object.entries(remoteCompleted)) {
    const prev = mergedCompletedRaw[vid] ?? 0;
    if (ts > prev) mergedCompletedRaw[vid] = ts;
  }
  const completedIds = mergeResumeCompletedVideoIds(mergedCompletedRaw);

  const byVideo = new Map<string, ResumeWatchEntry>();
  for (const entry of [...localList, ...remoteList]) {
    if (!entry?.videoId) continue;
    const prev = byVideo.get(entry.videoId);
    if (!prev || entry.updatedAt >= prev.updatedAt) {
      byVideo.set(entry.videoId, { ...entry });
    }
  }

  const filtered = Array.from(byVideo.values()).filter((entry) => {
    const completedAt = completedIds[entry.videoId];
    return !(completedAt && completedAt > entry.updatedAt);
  });

  return {
    list: mergeResumeWatchList(filtered, maxEntries),
    completedIds,
  };
}

/**
 * 視聴完了トゥームストーンから指定動画を取り除く（手動再ピン留め時など）
 */
export async function removeResumeCompletedVideoId(videoId: string): Promise<void> {
  const id = videoId.trim();
  if (!id) return;
  const current = await loadResumeCompletedVideoIds();
  if (!(id in current)) return;
  delete current[id];
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [RESUME_COMPLETED_IDS_KEY]: current });
    return;
  }
  try {
    localStorage.setItem(RESUME_COMPLETED_IDS_KEY, JSON.stringify(current));
  } catch {
    // 無視
  }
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
