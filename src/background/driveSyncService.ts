import { createRollbackSnapshot } from './backupService';
import {
  DRIVE_SYNC_SCHEMA_VERSION,
  DriveSyncConfigPatch,
  DriveSyncEnvelope,
  DriveSyncState,
  HandoffQueueItem,
  hasTimestampConflict,
  SyncMessageResponse,
  SyncStatusSnapshot,
} from '../shared/syncTypes';
import {
  filterRecentWatchStats,
  loadDriveSyncState,
  loadResumeCompletedVideoIds,
  loadResumeWatchList,
  loadSettings,
  loadWatchStats,
  mergeResumeWatchDataSafely,
  mergeWatchStatsSafely,
  patchDriveSyncState,
  restoreLocalSecretsAfterSync,
  RESUME_COMPLETED_IDS_KEY,
  RESUME_WATCH_LIST_KEY,
  saveResumeCompletedVideoIds,
  saveResumeWatchList,
  saveSettings,
  saveWatchStats,
  SETTINGS_STORAGE_KEY,
  stripLocalSecretsForSync,
} from '../shared/storage';
import {
  clearCachedAccessToken,
  clearTokenRefreshAlarm,
  DriveAuthUnconfiguredError,
  getAccessToken,
  getDriveRedirectUri,
  hasManifestOAuthConfig,
  hasStoredRefreshToken,
  TOKEN_REFRESH_ALARM_NAME,
  withValidToken,
} from './googleAuthClient';
import { loadTaLedger, loadTaSettings, saveTaLedger, saveTaSettings } from './taService';

const ACTIVE_DIGEST_QUEUE_KEY = 'ytc_active_digest_queue';

async function loadHandoffQueueForSync(): Promise<HandoffQueueItem[]> {
  try {
    const data = await chrome.storage.local.get(ACTIVE_DIGEST_QUEUE_KEY);
    const raw = data[ACTIVE_DIGEST_QUEUE_KEY] as { items?: unknown } | undefined;
    if (!raw || !Array.isArray(raw.items)) return [];
    const items: HandoffQueueItem[] = [];
    for (const item of raw.items) {
      if (!item || typeof item !== 'object') continue;
      const it = item as Record<string, unknown>;
      const videoId = typeof it.videoId === 'string' ? it.videoId.trim() : '';
      if (!videoId) continue;
      items.push({
        videoId,
        title: typeof it.title === 'string' ? it.title : '',
        channelName: typeof it.channelName === 'string' ? it.channelName : '',
        thumbnailUrl: typeof it.thumbnailUrl === 'string' ? it.thumbnailUrl : '',
        watchUrl: typeof it.watchUrl === 'string' ? it.watchUrl : `https://www.youtube.com/watch?v=${videoId}`,
        durationText: typeof it.durationText === 'string' ? it.durationText : undefined,
        completed: Boolean(it.completed),
      });
    }
    // 未完了を優先し最大30件を同期対象にする
    const pending = items.filter((i) => !i.completed);
    const done = items.filter((i) => i.completed);
    return [...pending, ...done].slice(0, 30);
  } catch {
    return [];
  }
}

async function restoreHandoffQueueIfEmpty(incoming: HandoffQueueItem[] | undefined): Promise<void> {
  if (!Array.isArray(incoming) || incoming.length === 0) return;
  try {
    const existing = await chrome.storage.local.get(ACTIVE_DIGEST_QUEUE_KEY);
    const cur = existing[ACTIVE_DIGEST_QUEUE_KEY] as { items?: unknown } | undefined;
    if (cur && Array.isArray(cur.items) && cur.items.length > 0) return;
    await chrome.storage.local.set({
      [ACTIVE_DIGEST_QUEUE_KEY]: {
        name: '引き継ぎキュー',
        createdAt: Date.now(),
        items: incoming.map((it) => ({
          videoId: it.videoId,
          title: it.title,
          channelName: it.channelName,
          thumbnailUrl: it.thumbnailUrl,
          watchUrl: it.watchUrl,
          durationText: it.durationText ?? '',
          publishedText: '',
          completed: Boolean(it.completed),
        })),
      },
    });
  } catch {
    // 復元失敗時は同期全体を止めない
  }
}
import {
  downloadSettingsFile,
  DriveApiError,
  findSettingsFile,
  uploadSettingsFile,
} from './googleDriveClient';

/** HTTP 401 応答判定ヘルパー */
function isUnauthorizedError(err: unknown): boolean {
  return err instanceof DriveApiError && err.status === 401;
}

/** ローカル設定変更時の自動アップロード待機時間（ms） */
const AUTO_PUSH_DEBOUNCE_MS = 3000;
/** 再生位置（15秒定期フラッシュ）やキュー変更用の長めデバウンス（連続API送信を抑制） */
const AUTO_PUSH_HANDOFF_DEBOUNCE_MS = 20_000;
/** 定期自動 Pull アラーム名 */
export const DRIVE_AUTO_PULL_ALARM_NAME = 'kubedeck_drive_auto_pull';
/** 定期自動 Pull 間隔（分） */
const AUTO_PULL_PERIOD_MINUTES = 45;

/** リモート反映中フラグ（storage.onChanged の無限ループ防止） */
let isApplyingRemote = false;

/** 同期処理実行中フラグ */
let isSyncing = false;

/** 自動アップロード用デバウンスタイマー */
let autoPushTimer: ReturnType<typeof setTimeout> | null = null;
let autoPushScheduledAt = 0;
let lastRemoteCheckAt = 0;
let lastSeenModifiedTime: string | null = null;

/** 初期化済みフラグ */
let initialized = false;

/**
 * 認証設定が構成済みかどうかを判定する
 */
function hasAnyOAuthConfig(state: DriveSyncState): boolean {
  return hasManifestOAuthConfig() || state.customClientId.trim().length > 0;
}

/**
 * 現在の同期ステータススナップショットを取得する
 */
export async function getSyncStatusSnapshot(): Promise<SyncStatusSnapshot> {
  const [state, settings] = await Promise.all([loadDriveSyncState(), loadSettings()]);
  const hasManifestOAuth = hasManifestOAuthConfig();

  // 未構成のときに status がズレていたら補正する
  const normalizedState: DriveSyncState =
    !hasManifestOAuth && state.customClientId.trim().length === 0 && state.status === 'idle'
      ? { ...state, status: 'unconfigured' }
      : state;

  const hasRefreshToken = await hasStoredRefreshToken(normalizedState.customClientId.trim());

  return {
    state: normalizedState,
    settings,
    redirectUri: getDriveRedirectUri(),
    hasManifestOAuth,
    hasRefreshToken,
  };
}

/**
 * エラーをユーザー向けメッセージへ整形する
 */
function toErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'Google Drive との同期中に不明なエラーが発生しました。';
}

/**
 * 同期設定（有効/無効・自動同期・カスタムクライアントID）を更新する
 */
export async function updateSyncConfig(
  patch: DriveSyncConfigPatch,
): Promise<SyncMessageResponse> {
  const current = await loadDriveSyncState();
  const nextCustomClientId =
    typeof patch.customClientId === 'string'
      ? patch.customClientId.trim()
      : current.customClientId;
  const nextCustomClientSecret =
    typeof patch.customClientSecret === 'string'
      ? patch.customClientSecret.trim()
      : current.customClientSecret;

  const clientIdChanged = nextCustomClientId !== current.customClientId;
  const clientSecretChanged = nextCustomClientSecret !== current.customClientSecret;
  if (clientIdChanged || clientSecretChanged) {
    await clearCachedAccessToken(undefined, { clearAll: true });
  }

  const nextHasConfig = hasManifestOAuthConfig() || nextCustomClientId.length > 0;
  const nextEnabled = typeof patch.enabled === 'boolean' ? patch.enabled : current.enabled;
  const nextAutoSync = typeof patch.autoSync === 'boolean' ? patch.autoSync : current.autoSync;

  const updated = await patchDriveSyncState({
    enabled: nextEnabled,
    autoSync: nextAutoSync,
    customClientId: nextCustomClientId,
    customClientSecret: nextCustomClientSecret,
    status: nextHasConfig ? (current.status === 'unconfigured' ? 'idle' : current.status) : 'unconfigured',
    lastError: nextHasConfig ? null : current.lastError,
  });

  if (!updated.enabled && autoPushTimer) {
    clearTimeout(autoPushTimer);
    autoPushTimer = null;
    autoPushScheduledAt = 0;
  }

  return {
    ok: true,
    snapshot: await getSyncStatusSnapshot(),
    message: '同期設定を更新しました。',
  };
}

/**
 * ローカル設定を Google Drive にアップロードする（Push）
 */
export async function pushToDrive(interactive = true): Promise<SyncMessageResponse> {
  if (isSyncing) {
    return {
      ok: false,
      snapshot: await getSyncStatusSnapshot(),
      error: '別の同期処理を実行中です。少し待ってから再度お試しください。',
    };
  }

  isSyncing = true;
  const currentState = await loadDriveSyncState();

  try {
    await patchDriveSyncState({ status: 'syncing', lastError: null });
    const settings = await loadSettings();
    const now = Date.now();
    const envelope: DriveSyncEnvelope = {
      schemaVersion: DRIVE_SYNC_SCHEMA_VERSION,
      app: 'KubeDeck',
      updatedAt: currentState.localUpdatedAt > 0 ? currentState.localUpdatedAt : now,
      settings: stripLocalSecretsForSync(settings),
    };
    const [resumeWatchList, resumeCompletedVideoIds, taSet, taLed, handoffQueue] = await Promise.all([
      loadResumeWatchList(settings.player.resumeWatch.maxEntries),
      loadResumeCompletedVideoIds(),
      loadTaSettings(),
      loadTaLedger(),
      loadHandoffQueueForSync(),
    ]);
    envelope.resumeWatchList = resumeWatchList;
    envelope.resumeCompletedVideoIds = resumeCompletedVideoIds;
    envelope.taSet = taSet;
    envelope.taLed = taLed;
    if (handoffQueue.length > 0) {
      envelope.handoffQueue = handoffQueue;
    }
    if (currentState.syncWatchStats) {
      const stats = await loadWatchStats();
      envelope.watchStats = filterRecentWatchStats(stats, 12);
    }

    const meta = await withValidToken(
      currentState.customClientId,
      currentState.customClientSecret,
      interactive,
      async (token) => {
        const existing = currentState.driveFileId
          ? { id: currentState.driveFileId, name: '' }
          : await findSettingsFile(token);
        return uploadSettingsFile(token, envelope, existing?.id ?? null);
      },
      isUnauthorizedError,
    );

    await patchDriveSyncState({
      status: 'synced',
      driveFileId: meta.id,
      lastSyncedAt: Date.now(),
      remoteUpdatedAt: envelope.updatedAt,
      localUpdatedAt: envelope.updatedAt,
      lastError: null,
    });

    return {
      ok: true,
      snapshot: await getSyncStatusSnapshot(),
      message: '現在の KubeDeck 設定を Google Drive に保存しました。',
    };
  } catch (err) {
    const message = toErrorMessage(err);
    await patchDriveSyncState({
      status: err instanceof DriveAuthUnconfiguredError ? 'unconfigured' : 'error',
      lastError: message,
    });
    return {
      ok: false,
      snapshot: await getSyncStatusSnapshot(),
      error: message,
    };
  } finally {
    isSyncing = false;
  }
}

/**
 * Google Drive から設定を取得してローカルへ反映する（Pull）
 */
export async function pullFromDrive(interactive = true): Promise<SyncMessageResponse> {
  if (isSyncing) {
    return {
      ok: false,
      snapshot: await getSyncStatusSnapshot(),
      error: '別の同期処理を実行中です。少し待ってから再度お試しください。',
    };
  }

  isSyncing = true;
  const currentState = await loadDriveSyncState();

  try {
    await patchDriveSyncState({ status: 'syncing', lastError: null });

    const result = await withValidToken(
      currentState.customClientId,
      currentState.customClientSecret,
      interactive,
      async (token) => {
        const file = await findSettingsFile(token);
        if (!file) return null;
        const envelope = await downloadSettingsFile(token, file.id);
        return { fileId: file.id, envelope };
      },
      isUnauthorizedError,
    );

    if (!result) {
      await patchDriveSyncState({
        status: 'idle',
        driveFileId: null,
        lastError: null,
      });
      return {
        ok: true,
        snapshot: await getSyncStatusSnapshot(),
        message: 'Google Drive 上に保存済みの設定ファイルはまだ見つかりませんでした。',
      };
    }

    isApplyingRemote = true;
    try {
      // 上書き前に直前世代のロールバックスナップショットを自動退避
      try {
        await createRollbackSnapshot('drive-pull');
      } catch {
        // スナップショット保存失敗時も同期自体は継続する
      }
      const localSettings = await loadSettings();
      await saveSettings(
        restoreLocalSecretsAfterSync(result.envelope.settings, localSettings),
        { fromRemote: true },
      );
      if (currentState.syncWatchStats && result.envelope.watchStats) {
        const localStats = await loadWatchStats();
        await saveWatchStats(mergeWatchStatsSafely(localStats, result.envelope.watchStats));
      }
      if (result.envelope.resumeWatchList || result.envelope.resumeCompletedVideoIds) {
        const maxEntries = localSettings.player.resumeWatch.maxEntries;
        const [localList, localCompleted] = await Promise.all([
          loadResumeWatchList(maxEntries),
          loadResumeCompletedVideoIds(),
        ]);
        const mergedResume = mergeResumeWatchDataSafely(
          localList,
          localCompleted,
          result.envelope.resumeWatchList ?? [],
          result.envelope.resumeCompletedVideoIds ?? {},
          maxEntries,
        );
        await Promise.all([
          saveResumeWatchList(mergedResume.list, maxEntries),
          saveResumeCompletedVideoIds(mergedResume.completedIds),
        ]);
      }
      if (result.envelope.taSet) {
        await saveTaSettings(result.envelope.taSet);
      }
      if (result.envelope.taLed) {
        await saveTaLedger(result.envelope.taLed);
      }
      if (result.envelope.handoffQueue) {
        await restoreHandoffQueueIfEmpty(result.envelope.handoffQueue);
      }
    } finally {
      // storage.onChanged イベントが非同期に届く可能性を考慮して少し遅らせて解除する
      setTimeout(() => {
        isApplyingRemote = false;
      }, 200);
    }

    await patchDriveSyncState({
      status: 'synced',
      driveFileId: result.fileId,
      lastSyncedAt: Date.now(),
      remoteUpdatedAt: result.envelope.updatedAt,
      localUpdatedAt: result.envelope.updatedAt,
      lastError: null,
    });

    return {
      ok: true,
      snapshot: await getSyncStatusSnapshot(),
      message: 'Google Drive から KubeDeck 設定を復元しました。',
    };
  } catch (err) {
    const message = toErrorMessage(err);
    await patchDriveSyncState({
      status: err instanceof DriveAuthUnconfiguredError ? 'unconfigured' : 'error',
      lastError: message,
    });
    return {
      ok: false,
      snapshot: await getSyncStatusSnapshot(),
      error: message,
    };
  } finally {
    isSyncing = false;
  }
}

/**
 * Google Drive 上の設定ファイルのタイムスタンプのみを確認してローカル状態を更新する
 * ※非対話呼び出し時の失敗では status や lastError を汚さず静かに返す
 */
export async function refreshRemoteTimestamp(
  interactive = false,
): Promise<SyncMessageResponse> {
  const currentState = await loadDriveSyncState();
  if (isSyncing || !hasAnyOAuthConfig(currentState)) {
    return {
      ok: true,
      snapshot: await getSyncStatusSnapshot(),
    };
  }

  try {
    const remote = await withValidToken(
      currentState.customClientId,
      currentState.customClientSecret,
      interactive,
      async (token) => {
        const file = await findSettingsFile(token);
        if (!file) return null;
        const envelope = await downloadSettingsFile(token, file.id);
        return { fileId: file.id, envelope };
      },
      isUnauthorizedError,
    );

    if (!remote) {
      await patchDriveSyncState({
        driveFileId: null,
        remoteUpdatedAt: null,
        status: currentState.status === 'conflict' ? 'idle' : currentState.status,
      });
      return {
        ok: true,
        snapshot: await getSyncStatusSnapshot(),
      };
    }

    const remoteUpdatedAt = remote.envelope.updatedAt;
    const conflict = hasTimestampConflict(currentState.localUpdatedAt, remoteUpdatedAt);
    const nextStatus: DriveSyncState['status'] = conflict
      ? 'conflict'
      : currentState.status === 'conflict'
        ? 'idle'
        : currentState.status;

    await patchDriveSyncState({
      driveFileId: remote.fileId,
      remoteUpdatedAt,
      status: nextStatus,
    });

    return {
      ok: true,
      conflictDetected: conflict,
      snapshot: await getSyncStatusSnapshot(),
    };
  } catch (err) {
    if (!interactive) {
      return {
        ok: true,
        snapshot: await getSyncStatusSnapshot(),
      };
    }
    const message = toErrorMessage(err);
    await patchDriveSyncState({
      status: err instanceof DriveAuthUnconfiguredError ? 'unconfigured' : 'error',
      lastError: message,
    });
    return {
      ok: false,
      snapshot: await getSyncStatusSnapshot(),
      error: message,
    };
  }
}

/**
 * リモートとローカルの更新日時を比較し、新しい方を優先して同期する
 * ※誤差が1時間以上ある場合は自動上書きせずユーザー選択待ち（conflict）にする
 */
export async function syncNow(interactive = true): Promise<SyncMessageResponse> {
  if (isSyncing) {
    return {
      ok: false,
      snapshot: await getSyncStatusSnapshot(),
      error: '別の同期処理を実行中です。少し待ってから再度お試しください。',
    };
  }

  isSyncing = true;
  const currentState = await loadDriveSyncState();

  try {
    await patchDriveSyncState({ status: 'syncing', lastError: null });

    const remote = await withValidToken(
      currentState.customClientId,
      currentState.customClientSecret,
      interactive,
      async (token) => {
        const file = await findSettingsFile(token);
        if (!file) return null;
        const envelope = await downloadSettingsFile(token, file.id);
        return { fileId: file.id, envelope };
      },
      isUnauthorizedError,
    );

    // リモートにファイルが存在しない場合は現在のローカル設定を初回保存する
    if (!remote) {
      isSyncing = false;
      return pushToDrive(interactive);
    }

    const remoteUpdatedAt = remote.envelope.updatedAt;
    const localUpdatedAt = currentState.localUpdatedAt;

    // タイムスタンプの誤差が1時間以上の場合は自動同期せずユーザーに選択させる
    if (hasTimestampConflict(localUpdatedAt, remoteUpdatedAt)) {
      await patchDriveSyncState({
        status: 'conflict',
        driveFileId: remote.fileId,
        remoteUpdatedAt,
        lastError: null,
      });

      return {
        ok: true,
        conflictDetected: true,
        snapshot: await getSyncStatusSnapshot(),
        message:
          'Google Drive とローカルのタイムスタンプに1時間以上の差があります。ダウンロードするかアップロードするか選択してください。',
      };
    }

    if (remoteUpdatedAt > localUpdatedAt) {
      isApplyingRemote = true;
      try {
        try {
          await createRollbackSnapshot('drive-pull');
        } catch {
          // スナップショット保存失敗時も同期自体は継続する
        }
        const localSettings = await loadSettings();
        await saveSettings(
          restoreLocalSecretsAfterSync(remote.envelope.settings, localSettings),
          { fromRemote: true },
        );
        if (currentState.syncWatchStats && remote.envelope.watchStats) {
          const localStats = await loadWatchStats();
          await saveWatchStats(mergeWatchStatsSafely(localStats, remote.envelope.watchStats));
        }
        if (remote.envelope.resumeWatchList || remote.envelope.resumeCompletedVideoIds) {
          const maxEntries = localSettings.player.resumeWatch.maxEntries;
          const [localList, localCompleted] = await Promise.all([
            loadResumeWatchList(maxEntries),
            loadResumeCompletedVideoIds(),
          ]);
          const mergedResume = mergeResumeWatchDataSafely(
            localList,
            localCompleted,
            remote.envelope.resumeWatchList ?? [],
            remote.envelope.resumeCompletedVideoIds ?? {},
            maxEntries,
          );
          await Promise.all([
            saveResumeWatchList(mergedResume.list, maxEntries),
            saveResumeCompletedVideoIds(mergedResume.completedIds),
          ]);
        }
        if (remote.envelope.taSet) {
          await saveTaSettings(remote.envelope.taSet);
        }
        if (remote.envelope.taLed) {
          await saveTaLedger(remote.envelope.taLed);
        }
        if (remote.envelope.handoffQueue) {
          await restoreHandoffQueueIfEmpty(remote.envelope.handoffQueue);
        }
      } finally {
        setTimeout(() => {
          isApplyingRemote = false;
        }, 200);
      }

      await patchDriveSyncState({
        status: 'synced',
        driveFileId: remote.fileId,
        lastSyncedAt: Date.now(),
        remoteUpdatedAt,
        localUpdatedAt: remoteUpdatedAt,
        lastError: null,
      });

      return {
        ok: true,
        snapshot: await getSyncStatusSnapshot(),
        message: 'Google Drive の新しい設定をこの端末に反映しました。',
      };
    }

    if (localUpdatedAt > remoteUpdatedAt) {
      isSyncing = false;
      return pushToDrive(interactive);
    }

    await patchDriveSyncState({
      status: 'synced',
      driveFileId: remote.fileId,
      lastSyncedAt: Date.now(),
      remoteUpdatedAt,
      lastError: null,
    });

    return {
      ok: true,
      snapshot: await getSyncStatusSnapshot(),
      message: 'Google Drive とこの端末の設定はすでに最新です。',
    };
  } catch (err) {
    const message = toErrorMessage(err);
    await patchDriveSyncState({
      status: err instanceof DriveAuthUnconfiguredError ? 'unconfigured' : 'error',
      lastError: message,
    });
    return {
      ok: false,
      snapshot: await getSyncStatusSnapshot(),
      error: message,
    };
  } finally {
    isSyncing = false;
  }
}

/**
 * Google Drive 連携を解除し、キャッシュされたトークンを破棄する
 */
export async function signOutDrive(): Promise<SyncMessageResponse> {
  if (autoPushTimer) {
    clearTimeout(autoPushTimer);
    autoPushTimer = null;
    autoPushScheduledAt = 0;
  }
  lastRemoteCheckAt = 0;
  lastSeenModifiedTime = null;

  const current = await loadDriveSyncState();
  await clearCachedAccessToken(undefined, { clearAll: true });
  await clearTokenRefreshAlarm();

  const hasConfig = hasAnyOAuthConfig(current);
  await patchDriveSyncState({
    enabled: false,
    driveFileId: null,
    remoteUpdatedAt: null,
    status: hasConfig ? 'idle' : 'unconfigured',
    lastError: null,
  });

  return {
    ok: true,
    snapshot: await getSyncStatusSnapshot(),
    message: 'Google Drive 連携を解除しました。',
  };
}

/**
 * ローカル変更時のデバウンス自動アップロードを予約する
 * - 設定変更は短いデバウンス（3秒）で即時反映する
 * - 再生位置・キュー変更は長めのデバウンス（20秒）で定期フラッシュ時の連続送信を抑制する
 */
function scheduleAutoPush(delayMs = AUTO_PUSH_DEBOUNCE_MS): void {
  const targetAt = Date.now() + delayMs;
  // 短いデバウンス（設定変更）が既に予約済みなら、長いデバウンスで遅らせない
  if (
    autoPushTimer &&
    delayMs > AUTO_PUSH_DEBOUNCE_MS &&
    autoPushScheduledAt > 0 &&
    autoPushScheduledAt < targetAt
  ) {
    return;
  }

  if (autoPushTimer) {
    clearTimeout(autoPushTimer);
  }
  autoPushScheduledAt = targetAt;
  autoPushTimer = setTimeout(() => {
    autoPushTimer = null;
    autoPushScheduledAt = 0;
    void (async () => {
      const state = await loadDriveSyncState();
      if (!state.enabled || !state.autoSync || !hasAnyOAuthConfig(state)) {
        return;
      }
      // 競合解決前は意図しない上書きを防ぐため自動アップロードしない
      if (state.status === 'conflict') {
        return;
      }
      await pushToDrive(false);
    })();
  }, delayMs);
}

/**
 * クールダウン制御と modifiedTime 軽量チェック付きでリモート更新を確認し、
 * 変化があった場合のみ syncNow(false) で本体をダウンロード・同期する
 */
export async function checkAndSyncIfStale(
  minIntervalMs = 5 * 60 * 1000,
): Promise<{ checked: boolean; synced: boolean }> {
  if (isSyncing) {
    return { checked: false, synced: false };
  }
  if (Date.now() - lastRemoteCheckAt < minIntervalMs) {
    return { checked: false, synced: false };
  }

  const state = await loadDriveSyncState();
  if (
    !state.enabled ||
    !state.autoSync ||
    !hasAnyOAuthConfig(state) ||
    state.status === 'conflict'
  ) {
    return { checked: false, synced: false };
  }

  lastRemoteCheckAt = Date.now();
  try {
    // まずメタデータ（modifiedTime）のみ取得し、変化があるときだけ JSON 本体をダウンロードする
    const file = await withValidToken(
      state.customClientId,
      state.customClientSecret,
      false,
      (token) => findSettingsFile(token),
      isUnauthorizedError,
    );
    if (!file) {
      return { checked: true, synced: false };
    }

    if (file.modifiedTime) {
      if (file.modifiedTime === lastSeenModifiedTime) {
        return { checked: true, synced: false };
      }
      const modifiedMs = Date.parse(file.modifiedTime);
      if (
        Number.isFinite(modifiedMs) &&
        state.remoteUpdatedAt !== null &&
        modifiedMs <= state.remoteUpdatedAt + 1000
      ) {
        lastSeenModifiedTime = file.modifiedTime;
        return { checked: true, synced: false };
      }
    }

    await syncNow(false);
    lastSeenModifiedTime = file.modifiedTime ?? null;
    lastRemoteCheckAt = Date.now();
    return { checked: true, synced: true };
  } catch {
    // 非インタラクティブ確認失敗時は status / lastError を汚さず次回チェックへ委ねる
    return { checked: true, synced: false };
  }
}

/**
 * Google Drive 同期サービスを初期化する（Service Worker 起動時に呼び出す）
 */
export function initializeDriveSync(): void {
  if (initialized) return;
  initialized = true;

  // 定期自動 Pull アラームを登録（45分間隔）
  try {
    chrome.alarms?.get(DRIVE_AUTO_PULL_ALARM_NAME, (existing) => {
      if (existing) return;
      chrome.alarms?.create(DRIVE_AUTO_PULL_ALARM_NAME, {
        delayInMinutes: AUTO_PULL_PERIOD_MINUTES,
        periodInMinutes: AUTO_PULL_PERIOD_MINUTES,
      });
    });
  } catch {
    // alarms API 非対応時は無視
  }

  // ローカル設定・視聴中リスト・引き継ぎキュー変更を検知して自動同期を予約する
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== 'local') return;
    if (isApplyingRemote) return;

    const hasSettingsChange = Boolean(changes[SETTINGS_STORAGE_KEY]);
    const hasHandoffChange = Boolean(
      changes[RESUME_WATCH_LIST_KEY] ||
        changes[RESUME_COMPLETED_IDS_KEY] ||
        changes[ACTIVE_DIGEST_QUEUE_KEY],
    );
    if (!hasSettingsChange && !hasHandoffChange) return;

    if (hasSettingsChange) {
      scheduleAutoPush(AUTO_PUSH_DEBOUNCE_MS);
    } else {
      void patchDriveSyncState({ localUpdatedAt: Date.now() });
      scheduleAutoPush(AUTO_PUSH_HANDOFF_DEBOUNCE_MS);
    }
  });

  // 有効期限5分前の先行更新アラーム・定期自動 Pull アラームを処理する
  chrome.alarms?.onAlarm.addListener((alarm) => {
    if (alarm.name === DRIVE_AUTO_PULL_ALARM_NAME) {
      void checkAndSyncIfStale(30 * 60 * 1000);
      return;
    }
    if (alarm.name !== TOKEN_REFRESH_ALARM_NAME) return;
    void (async () => {
      const state = await loadDriveSyncState();
      if (!state.enabled || !hasAnyOAuthConfig(state)) return;
      try {
        await getAccessToken(state.customClientId, state.customClientSecret, false);
      } catch {
        // 先行更新失敗時は status / lastError を汚さず次回同期に任せる
      }
    })();
  });

  // 起動直後はネットワーク・プロファイル準備待ちのため 2.5 秒遅延して初回同期を試みる
  setTimeout(() => {
    void (async () => {
      const state = await loadDriveSyncState();
      if (state.enabled && hasAnyOAuthConfig(state)) {
        await syncNow(false);
      }
    })();
  }, 2500);
}
