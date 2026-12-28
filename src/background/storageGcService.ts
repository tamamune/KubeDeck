import {
  RESUME_COMPLETED_IDS_KEY,
  RESUME_WATCH_LIST_KEY,
  SETTINGS_STORAGE_KEY,
  WATCH_STATS_STORAGE_KEY,
} from '../shared/storage';
import {
  DEFAULT_STORAGE_GC_SETTINGS,
  ExtensionSettings,
  ResumeWatchEntry,
  STORAGE_GC_RETENTION_OPTIONS,
  StorageGcRetentionDays,
  WatchStatsStore,
} from '../shared/types';

/** 1日1回実行するストレージ GC アラーム名 */
export const STORAGE_GC_ALARM_NAME = 'kubedeck_storage_gc';
/** 最終 GC 実行結果を保持するストレージキー */
export const STORAGE_GC_META_KEY = 'ytc_storage_gc_meta';
/** chrome.storage.local の標準上限目安（10MB） */
export const STORAGE_LOCAL_QUOTA_BYTES = 10 * 1024 * 1024;

const GC_INTERVAL_MS = 24 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const LIVE_REMINDERS_KEY = 'ytc_live_reminders';
const TREND_CACHE_PREFIXES = [
  'tf-trd-all-v3-',
  'tf-trd-all-',
  'tf-trdc-',
  'tf-ta-cache-',
] as const;
const VALID_RETENTIONS = new Set<number>(STORAGE_GC_RETENTION_OPTIONS);

/** GC 実行結果 */
export interface StorageGcResult {
  runAt: number;
  retentionDays: StorageGcRetentionDays;
  removedItems: number;
  freedBytesApprox: number;
  details: string[];
}

/** キー別ストレージ使用量 */
export interface StorageKeyUsage {
  key: string;
  label: string;
  bytes: number;
}

/** ストレージ健全性レポート */
export interface StorageHealthReport {
  totalBytes: number;
  quotaBytes: number;
  keyCount: number;
  topKeys: StorageKeyUsage[];
  lastGc: StorageGcResult | null;
}

const KEY_LABELS: Record<string, string> = {
  ytc_settings: '拡張機能設定・タグ・フォルダ',
  ytc_watch_stats: '視聴統計データ',
  ytc_resume_watch_list: '続きから再生リスト',
  ytc_resume_completed_video_ids: '視聴完了ID履歴',
  ytc_drive_sync_state: 'Drive同期状態',
  ytc_live_reminders: 'ライブ配信リマインダー',
  ytc_storage_gc_meta: '自動クリーンアップ履歴',
  'tf-ta-led': '音楽自動登録 台帳',
  'tf-ta-set': '音楽自動登録 設定',
  'tf-yt-api-quota': 'YouTube Data API 利用量',
};

function getKeyLabel(key: string): string {
  if (KEY_LABELS[key]) return KEY_LABELS[key];
  if (key.startsWith('tf-trd-all-')) return '急上昇ランキング全カテゴリ日次キャッシュ';
  if (key.startsWith('tf-trdc-')) return '急上昇ランキング日次キャッシュ';
  if (key.startsWith('tf-ta-cache-')) return '急上昇ミュージック日次キャッシュ';
  if (key.includes('oauth') || key.includes('token')) return '認証キャッシュ（秘匿）';
  return key;
}

function estimateBytes(value: unknown): number {
  try {
    return new TextEncoder().encode(JSON.stringify(value)).length;
  } catch {
    return 0;
  }
}

function normalizeRetentionDays(raw: unknown): StorageGcRetentionDays {
  if (typeof raw === 'number' && VALID_RETENTIONS.has(raw)) {
    return raw as StorageGcRetentionDays;
  }
  return DEFAULT_STORAGE_GC_SETTINGS.retentionDays;
}

function parseDateKeyMs(key: string): number | null {
  const m = /(\d{4})-(\d{2})-(\d{2})/.exec(key);
  if (!m) return null;
  const ts = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isFinite(ts) ? ts : null;
}

function parseYearMonthMs(ym: string): number | null {
  const m = /^(\d{4})-(\d{2})$/.exec(ym);
  if (!m) return null;
  const ts = Date.UTC(Number(m[1]), Number(m[2]) - 1, 1);
  return Number.isFinite(ts) ? ts : null;
}

/**
 * 1日1回のストレージ自動クリーンアップアラームを登録する
 */
export function ensureStorageGcAlarm(): void {
  try {
    chrome.alarms.get(STORAGE_GC_ALARM_NAME, (existing) => {
      if (existing) return;
      chrome.alarms.create(STORAGE_GC_ALARM_NAME, {
        delayInMinutes: 5,
        periodInMinutes: 1440,
      });
    });
  } catch {
    // alarms API 非対応環境では無視
  }
}

/**
 * 前回実行から24時間以上経過していれば GC を実行する
 */
export async function runStorageGcIfDue(): Promise<void> {
  try {
    const data = await chrome.storage.local.get(STORAGE_GC_META_KEY);
    const meta = data[STORAGE_GC_META_KEY] as Partial<StorageGcResult> | undefined;
    const lastRunAt = typeof meta?.runAt === 'number' ? meta.runAt : 0;
    if (Date.now() - lastRunAt < GC_INTERVAL_MS) return;
    await runStorageGc();
  } catch {
    // 起動時チェックの失敗は致命的でないため握りつぶす
  }
}

/**
 * chrome.storage.local の古い履歴・一時キャッシュ・不要タグをクリーンアップする
 */
export async function runStorageGc(
  overrideRetentionDays?: StorageGcRetentionDays,
): Promise<StorageGcResult> {
  const now = Date.now();
  const all = await chrome.storage.local.get(null);
  const rawSettings = all[SETTINGS_STORAGE_KEY] as Partial<ExtensionSettings> | undefined;
  const retentionDays =
    overrideRetentionDays !== undefined
      ? normalizeRetentionDays(overrideRetentionDays)
      : normalizeRetentionDays(rawSettings?.storageGc?.retentionDays);
  const cutoffMs = retentionDays > 0 ? now - retentionDays * DAY_MS : null;

  let removedItems = 0;
  let freedBytesApprox = 0;
  const details: string[] = [];
  const keysToRemove: string[] = [];
  const updates: Record<string, unknown> = {};

  // 1. 終了済みライブリマインダー（予定時刻から24時間超）を削除
  const rawReminders = all[LIVE_REMINDERS_KEY];
  if (rawReminders && typeof rawReminders === 'object' && !Array.isArray(rawReminders)) {
    const map = rawReminders as Record<string, { scheduledStartAt?: unknown }>;
    const nextMap: Record<string, unknown> = {};
    let removed = 0;
    for (const [vid, item] of Object.entries(map)) {
      const startAt = typeof item?.scheduledStartAt === 'number' ? item.scheduledStartAt : 0;
      if (startAt > 0 && now - startAt > DAY_MS) {
        removed++;
      } else {
        nextMap[vid] = item;
      }
    }
    if (removed > 0) {
      freedBytesApprox += Math.max(0, estimateBytes(map) - estimateBytes(nextMap));
      removedItems += removed;
      updates[LIVE_REMINDERS_KEY] = nextMap;
      details.push(`終了済みライブリマインダー: ${removed}件削除`);
    }
  }

  // 2. 期限切れトレンド一時キャッシュ（通常は最大7日保持、無制限設定時も14日超を整理）
  const dailyRetentionDays = retentionDays > 0 ? Math.min(retentionDays, 7) : 14;
  const trendCutoffMs = now - dailyRetentionDays * DAY_MS;
  let removedTrendKeys = 0;
  for (const key of Object.keys(all)) {
    if (!TREND_CACHE_PREFIXES.some((prefix) => key.startsWith(prefix))) continue;
    const dateMs = parseDateKeyMs(key);
    if (dateMs !== null && dateMs < trendCutoffMs) {
      keysToRemove.push(key);
      freedBytesApprox += estimateBytes(all[key]);
      removedTrendKeys++;
    }
  }
  if (removedTrendKeys > 0) {
    removedItems += removedTrendKeys;
    details.push(`期限切れトレンドキャッシュ: ${removedTrendKeys}件削除`);
  }

  // 3. 古い視聴統計月次データ（保持期間設定時のみ）
  if (cutoffMs !== null && all[WATCH_STATS_STORAGE_KEY]) {
    const stats = all[WATCH_STATS_STORAGE_KEY] as Partial<WatchStatsStore>;
    if (stats.monthly && typeof stats.monthly === 'object') {
      const nextMonthly: Record<string, unknown> = {};
      let removedMonths = 0;
      for (const [ym, bucket] of Object.entries(stats.monthly)) {
        const ymMs = parseYearMonthMs(ym);
        // 月末までの猶予（32日）を加えて判定
        if (ymMs !== null && ymMs + 32 * DAY_MS < cutoffMs) {
          removedMonths++;
        } else {
          nextMonthly[ym] = bucket;
        }
      }
      if (removedMonths > 0) {
        const nextStats = { ...stats, monthly: nextMonthly };
        freedBytesApprox += Math.max(0, estimateBytes(stats) - estimateBytes(nextStats));
        removedItems += removedMonths;
        updates[WATCH_STATS_STORAGE_KEY] = nextStats;
        details.push(`古い視聴統計（月次）: ${removedMonths}か月分削除`);
      }
    }
  }

  // 4. 古い視聴中リスト（未ピン留めのみ）& 視聴完了トゥームストーン
  if (cutoffMs !== null) {
    const rawResume = all[RESUME_WATCH_LIST_KEY];
    if (Array.isArray(rawResume)) {
      const nextResume = (rawResume as ResumeWatchEntry[]).filter(
        (entry) => entry?.pinned || (typeof entry?.updatedAt === 'number' && entry.updatedAt >= cutoffMs),
      );
      const removed = rawResume.length - nextResume.length;
      if (removed > 0) {
        freedBytesApprox += Math.max(0, estimateBytes(rawResume) - estimateBytes(nextResume));
        removedItems += removed;
        updates[RESUME_WATCH_LIST_KEY] = nextResume;
        details.push(`古い続きから再生エントリ: ${removed}件削除`);
      }
    }

    const rawCompleted = all[RESUME_COMPLETED_IDS_KEY];
    if (rawCompleted && typeof rawCompleted === 'object' && !Array.isArray(rawCompleted)) {
      const map = rawCompleted as Record<string, number>;
      const nextMap: Record<string, number> = {};
      let removed = 0;
      for (const [vid, ts] of Object.entries(map)) {
        if (typeof ts === 'number' && ts < cutoffMs) {
          removed++;
        } else {
          nextMap[vid] = ts;
        }
      }
      if (removed > 0) {
        freedBytesApprox += Math.max(0, estimateBytes(map) - estimateBytes(nextMap));
        removedItems += removed;
        updates[RESUME_COMPLETED_IDS_KEY] = nextMap;
        details.push(`古い視聴完了ID履歴: ${removed}件削除`);
      }
    }
  }

  // 5. 古い非ピン留めタグ & 参照切れ動画タグキャッシュ
  if (cutoffMs !== null && rawSettings?.tagCollection) {
    const tc = rawSettings.tagCollection;
    if (Array.isArray(tc.tags) && tc.videos && typeof tc.videos === 'object') {
      const nextTags = tc.tags.filter(
        (t) => t?.pinned || (typeof t?.lastSeenAt === 'number' && t.lastSeenAt >= cutoffMs),
      );
      const referencedIds = new Set<string>();
      for (const t of nextTags) {
        if (Array.isArray(t.videoIds)) {
          for (const vid of t.videoIds) referencedIds.add(vid);
        }
      }
      const nextVideos: Record<string, unknown> = {};
      let removedVideos = 0;
      for (const [vid, meta] of Object.entries(tc.videos)) {
        if (referencedIds.has(vid)) {
          nextVideos[vid] = meta;
        } else {
          removedVideos++;
        }
      }
      const removedTagCount = tc.tags.length - nextTags.length;
      if (removedTagCount > 0 || removedVideos > 0) {
        const nextSettings = {
          ...rawSettings,
          tagCollection: {
            ...tc,
            tags: nextTags,
            videos: nextVideos,
          },
        };
        freedBytesApprox += Math.max(0, estimateBytes(rawSettings) - estimateBytes(nextSettings));
        removedItems += removedTagCount + removedVideos;
        updates[SETTINGS_STORAGE_KEY] = nextSettings;
        details.push(`不要タグキャッシュ: タグ${removedTagCount}件 / 動画${removedVideos}件削除`);
      }
    }
  }

  if (keysToRemove.length > 0) {
    await chrome.storage.local.remove(keysToRemove);
  }
  if (Object.keys(updates).length > 0) {
    await chrome.storage.local.set(updates);
  }

  const result: StorageGcResult = {
    runAt: now,
    retentionDays,
    removedItems,
    freedBytesApprox,
    details,
  };
  await chrome.storage.local.set({ [STORAGE_GC_META_KEY]: result });
  return result;
}

/**
 * ストレージ使用量・キー別上位ランキング・最終 GC 結果を返す
 */
export async function getStorageHealthReport(): Promise<StorageHealthReport> {
  const all = await chrome.storage.local.get(null);
  const usages: StorageKeyUsage[] = [];
  let sumBytes = 0;

  for (const [key, value] of Object.entries(all)) {
    const bytes = estimateBytes(value);
    sumBytes += bytes;
    usages.push({
      key,
      label: getKeyLabel(key),
      bytes,
    });
  }

  usages.sort((a, b) => b.bytes - a.bytes);

  let totalBytes = sumBytes;
  try {
    if (typeof chrome.storage.local.getBytesInUse === 'function') {
      totalBytes = await chrome.storage.local.getBytesInUse(null);
    }
  } catch {
    // 取得失敗時は概算合算値を使用
  }

  const rawMeta = all[STORAGE_GC_META_KEY] as StorageGcResult | undefined;
  const lastGc =
    rawMeta && typeof rawMeta.runAt === 'number' ? rawMeta : null;

  return {
    totalBytes,
    quotaBytes: STORAGE_LOCAL_QUOTA_BYTES,
    keyCount: usages.length,
    topKeys: usages.slice(0, 10),
    lastGc,
  };
}
