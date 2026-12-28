import { ExtensionSettings, ResumeWatchEntry, WatchStatsStore } from './types';

/** バックアップ JSON スキーマバージョン */
export const BACKUP_SCHEMA_VERSION = 1;

/** ロールバック用直前世代スナップショット保存キー */
export const BACKUP_SNAPSHOT_STORAGE_KEY = 'ytc_backup_rollback_snapshot';

/** ロールバック用スナップショットの作成理由 */
export type BackupSnapshotReason = 'drive-pull' | 'manual-import';

/** 件数差分プレビュー用サマリー */
export interface BackupCounts {
  folders: number;
  smartFolders: number;
  tags: number;
  profiles: number;
  shortcuts: number;
  watchStatsMonths: number;
  resumeItems: number;
}

/** ローカル JSON バックアップ全体エンベロープ */
export interface KubeDeckBackupEnvelope {
  schemaVersion: number;
  exportedAt: number;
  appVersion: string;
  settings: ExtensionSettings;
  watchStats: WatchStatsStore;
  resumeWatchList: ResumeWatchEntry[];
  resumeCompletedVideoIds: Record<string, number>;
}

/** 保存済みロールバックスナップショットのメタ情報 */
export interface BackupSnapshotMeta {
  createdAt: number;
  reason: BackupSnapshotReason;
  counts: BackupCounts;
}

/** ストレージに保持する1世代スナップショット */
export interface StoredRollbackSnapshot {
  meta: BackupSnapshotMeta;
  envelope: KubeDeckBackupEnvelope;
}

/** インポート検証＆プレビュー結果 */
export type BackupPreviewResult =
  | {
      ok: true;
      schemaVersion: number;
      exportedAt: number;
      current: BackupCounts;
      incoming: BackupCounts;
      warnings: string[];
    }
  | {
      ok: false;
      error: string;
    };

/**
 * 設定・統計・続きから再生リストから件数サマリーを抽出する
 */
export function extractBackupCounts(
  settings: Partial<ExtensionSettings> | null | undefined,
  watchStats: Partial<WatchStatsStore> | null | undefined,
  resumeWatchList: unknown,
): BackupCounts {
  const folders = Array.isArray(settings?.subscriptionFolders?.folders)
    ? settings.subscriptionFolders.folders.length
    : 0;
  const smartFolders = Array.isArray(settings?.smartFolders)
    ? settings.smartFolders.length
    : 0;
  const tags = Array.isArray(settings?.tagCollection?.tags)
    ? settings.tagCollection.tags.length
    : 0;
  const profiles = Array.isArray(settings?.player?.autoProfiles)
    ? settings.player.autoProfiles.length
    : 0;
  const shortcutsObj = settings?.shortcuts?.bindings;
  const shortcuts =
    shortcutsObj && typeof shortcutsObj === 'object'
      ? Object.values(shortcutsObj).filter(
          (b) => b && typeof b === 'object' && typeof (b as { key?: unknown }).key === 'string' && (b as { key: string }).key.trim().length > 0,
        ).length
      : 0;
  const watchStatsMonths =
    watchStats?.monthly && typeof watchStats.monthly === 'object'
      ? Object.keys(watchStats.monthly).length
      : 0;
  const resumeItems = Array.isArray(resumeWatchList) ? resumeWatchList.length : 0;

  return {
    folders,
    smartFolders,
    tags,
    profiles,
    shortcuts,
    watchStatsMonths,
    resumeItems,
  };
}

/**
 * インポート対象の JSON データをスキーマ検証し、現在データとの件数差分プレビューを返す
 */
export function validateAndPreviewBackup(
  raw: unknown,
  currentData: {
    settings: ExtensionSettings;
    watchStats: WatchStatsStore;
    resumeWatchList: ResumeWatchEntry[];
  },
): BackupPreviewResult {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'バックアップファイルの形式が不正です（JSON オブジェクトではありません）。' };
  }

  const obj = raw as Record<string, unknown>;
  const warnings: string[] = [];

  // schemaVersion 検証
  if (typeof obj.schemaVersion !== 'number' || !Number.isFinite(obj.schemaVersion)) {
    return { ok: false, error: 'スキーマバージョン（schemaVersion）が見つからないか不正です。' };
  }
  if (obj.schemaVersion > BACKUP_SCHEMA_VERSION) {
    return {
      ok: false,
      error: `未対応の新しいスキーマバージョンです（ファイル: v${obj.schemaVersion} / 対応: v${BACKUP_SCHEMA_VERSION}）。拡張機能を更新してください。`,
    };
  }
  if (obj.schemaVersion < BACKUP_SCHEMA_VERSION) {
    warnings.push(`古いスキーマバージョン（v${obj.schemaVersion}）のため、不足項目は既定値で補完されます。`);
  }

  // settings 存在検証
  if (!obj.settings || typeof obj.settings !== 'object' || Array.isArray(obj.settings)) {
    return { ok: false, error: 'バックアップファイルに settings データが含まれていません。' };
  }

  const exportedAt =
    typeof obj.exportedAt === 'number' && Number.isFinite(obj.exportedAt)
      ? obj.exportedAt
      : 0;
  if (!obj.watchStats || typeof obj.watchStats !== 'object') {
    warnings.push('視聴統計データ（watchStats）が含まれていないため、空データまたは既存保護扱いになります。');
  }
  if (!Array.isArray(obj.resumeWatchList)) {
    warnings.push('続きから再生リスト（resumeWatchList）が含まれていません。');
  }

  const current = extractBackupCounts(
    currentData.settings,
    currentData.watchStats,
    currentData.resumeWatchList,
  );
  const incoming = extractBackupCounts(
    obj.settings as Partial<ExtensionSettings>,
    (obj.watchStats as Partial<WatchStatsStore> | undefined) ?? null,
    obj.resumeWatchList,
  );

  return {
    ok: true,
    schemaVersion: obj.schemaVersion,
    exportedAt,
    current,
    incoming,
    warnings,
  };
}
