import {
  BACKUP_SCHEMA_VERSION,
  BACKUP_SNAPSHOT_STORAGE_KEY,
  BackupSnapshotMeta,
  BackupSnapshotReason,
  extractBackupCounts,
  KubeDeckBackupEnvelope,
  StoredRollbackSnapshot,
  validateAndPreviewBackup,
} from '../shared/backupTypes';
import {
  loadResumeCompletedVideoIds,
  loadResumeWatchList,
  loadSettings,
  loadWatchStats,
  mergeSettings,
  saveResumeCompletedVideoIds,
  saveResumeWatchList,
  saveSettings,
  saveWatchStats,
} from '../shared/storage';
import { ExtensionSettings, ResumeWatchEntry, WatchStatsStore } from '../shared/types';

function getAppVersion(): string {
  try {
    return chrome.runtime.getManifest().version;
  } catch {
    return 'unknown';
  }
}

/**
 * バックアップ出力からローカル秘匿情報（AI APIキー）を除外する
 */
export function stripSecretsForBackup(settings: ExtensionSettings): ExtensionSettings {
  return {
    ...settings,
    aiFolderSuggest: {
      ...settings.aiFolderSuggest,
      apiKey: '',
    },
  };
}

/**
 * インポート／ロールバック時に現在のローカル秘匿情報（AI APIキー）を保護する
 */
export function restoreLocalSecrets(
  incoming: ExtensionSettings,
  local: ExtensionSettings,
): ExtensionSettings {
  const incomingKey = incoming.aiFolderSuggest?.apiKey?.trim() ?? '';
  return {
    ...incoming,
    aiFolderSuggest: {
      ...incoming.aiFolderSuggest,
      apiKey: incomingKey || local.aiFolderSuggest.apiKey,
    },
  };
}

/**
 * 現在のローカルデータからバックアップエンベロープを生成する
 */
export async function exportLocalBackup(): Promise<KubeDeckBackupEnvelope> {
  const [settings, watchStats, resumeWatchList, resumeCompletedVideoIds] = await Promise.all([
    loadSettings(),
    loadWatchStats(),
    loadResumeWatchList(),
    loadResumeCompletedVideoIds(),
  ]);

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: Date.now(),
    appVersion: getAppVersion(),
    settings: stripSecretsForBackup(settings),
    watchStats,
    resumeWatchList,
    resumeCompletedVideoIds,
  };
}

/**
 * 上書き前の直前世代スナップショットを1世代保存する
 */
export async function createRollbackSnapshot(
  reason: BackupSnapshotReason,
): Promise<BackupSnapshotMeta> {
  const envelope = await exportLocalBackup();
  const meta: BackupSnapshotMeta = {
    createdAt: Date.now(),
    reason,
    counts: extractBackupCounts(
      envelope.settings,
      envelope.watchStats,
      envelope.resumeWatchList,
    ),
  };
  const stored: StoredRollbackSnapshot = { meta, envelope };
  await chrome.storage.local.set({ [BACKUP_SNAPSHOT_STORAGE_KEY]: stored });
  return meta;
}

/**
 * 保存済みロールバックスナップショットのメタ情報を取得する
 */
export async function getRollbackSnapshotMeta(): Promise<BackupSnapshotMeta | null> {
  try {
    const data = await chrome.storage.local.get(BACKUP_SNAPSHOT_STORAGE_KEY);
    const stored = data[BACKUP_SNAPSHOT_STORAGE_KEY] as Partial<StoredRollbackSnapshot> | undefined;
    if (stored?.meta && typeof stored.meta.createdAt === 'number') {
      return stored.meta;
    }
  } catch {
    // 読み込み失敗時は null
  }
  return null;
}

/**
 * バックアップ JSON を検証し、直前世代スナップショットを退避してから復元する
 */
export async function importLocalBackup(raw: unknown): Promise<{
  ok: boolean;
  message?: string;
  error?: string;
  snapshotMeta?: BackupSnapshotMeta;
}> {
  const [localSettings, localWatchStats, localResumeList] = await Promise.all([
    loadSettings(),
    loadWatchStats(),
    loadResumeWatchList(),
  ]);

  const preview = validateAndPreviewBackup(raw, {
    settings: localSettings,
    watchStats: localWatchStats,
    resumeWatchList: localResumeList,
  });
  if (!preview.ok) {
    return { ok: false, error: preview.error };
  }

  const snapshotMeta = await createRollbackSnapshot('manual-import');
  const envelope = raw as Partial<KubeDeckBackupEnvelope>;
  const mergedSettings = mergeSettings(envelope.settings);
  await saveSettings(restoreLocalSecrets(mergedSettings, localSettings));

  if (envelope.watchStats && typeof envelope.watchStats === 'object') {
    await saveWatchStats(envelope.watchStats as WatchStatsStore);
  }
  if (Array.isArray(envelope.resumeWatchList)) {
    const maxEntries = mergedSettings.player.resumeWatch.maxEntries;
    await saveResumeWatchList(envelope.resumeWatchList as ResumeWatchEntry[], maxEntries);
  }
  if (
    envelope.resumeCompletedVideoIds &&
    typeof envelope.resumeCompletedVideoIds === 'object' &&
    !Array.isArray(envelope.resumeCompletedVideoIds)
  ) {
    await saveResumeCompletedVideoIds(envelope.resumeCompletedVideoIds);
  }

  return {
    ok: true,
    message: 'バックアップをインポートしました。直前の状態はロールバックから復元できます。',
    snapshotMeta,
  };
}

/**
 * 保存済みの直前世代スナップショットへロールバックする
 */
export async function rollbackFromSnapshot(): Promise<{
  ok: boolean;
  message?: string;
  error?: string;
}> {
  const data = await chrome.storage.local.get(BACKUP_SNAPSHOT_STORAGE_KEY);
  const stored = data[BACKUP_SNAPSHOT_STORAGE_KEY] as Partial<StoredRollbackSnapshot> | undefined;
  if (!stored?.envelope?.settings) {
    return { ok: false, error: '復元できる直前世代のスナップショットがありません。' };
  }

  const localSettings = await loadSettings();
  const mergedSettings = mergeSettings(stored.envelope.settings);
  await saveSettings(restoreLocalSecrets(mergedSettings, localSettings));

  if (stored.envelope.watchStats) {
    await saveWatchStats(stored.envelope.watchStats);
  }
  if (Array.isArray(stored.envelope.resumeWatchList)) {
    await saveResumeWatchList(
      stored.envelope.resumeWatchList,
      mergedSettings.player.resumeWatch.maxEntries,
    );
  }
  if (stored.envelope.resumeCompletedVideoIds) {
    await saveResumeCompletedVideoIds(stored.envelope.resumeCompletedVideoIds);
  }

  return {
    ok: true,
    message: '直前のスナップショットからデータを復元しました。',
  };
}
