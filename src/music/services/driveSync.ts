import {
  mergeMusicPlayerSettings,
  type MusicPlayerSettings,
} from '../../shared/musicPlayerTypes';
import {
  DRIVE_SYNC_FILE_NAME,
  DRIVE_SYNC_SCHEMA_VERSION,
  type DriveSyncEnvelope,
  type HandoffQueueItem,
} from '../../shared/syncTypes';
import { DEFAULT_SETTINGS, type ResumeWatchEntry } from '../../shared/types';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';

interface DriveFileMeta {
  id: string;
  name: string;
  modifiedTime?: string;
}

/**
 * Google Drive API の HTTP エラーを日本語メッセージにする
 */
async function createDriveError(res: Response, actionLabel: string): Promise<Error> {
  let detail = '';
  try {
    const json = (await res.json()) as { error?: { message?: string } };
    if (typeof json.error?.message === 'string') {
      detail = ` (${json.error.message})`;
    }
  } catch {
    // 応答が JSON でない場合は無視
  }
  return new Error(`${actionLabel}に失敗しました [HTTP ${res.status}]${detail}`);
}

/**
 * appDataFolder から kubedeck-settings.json を検索する
 */
async function findKubeDeckSettingsFile(token: string): Promise<DriveFileMeta | null> {
  const params = new URLSearchParams({
    spaces: 'appDataFolder',
    q: `name='${DRIVE_SYNC_FILE_NAME}' and trashed=false`,
    fields: 'files(id,name,modifiedTime)',
    pageSize: '5',
  });

  const res = await fetch(`${DRIVE_API_BASE}/files?${params.toString()}`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    throw await createDriveError(res, 'Google Drive 上の設定ファイル検索');
  }

  const data = (await res.json()) as { files?: DriveFileMeta[] };
  return Array.isArray(data.files) && data.files.length > 0 ? data.files[0] : null;
}

/**
 * kubedeck-settings.json の生 JSON をダウンロードする
 */
async function downloadRawEnvelope(
  token: string,
  fileId: string,
): Promise<Record<string, unknown>> {
  const res = await fetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    throw await createDriveError(res, 'Google Drive からの設定読み込み');
  }

  const json = (await res.json()) as unknown;
  if (!json || typeof json !== 'object' || Array.isArray(json)) {
    throw new Error('Google Drive 上の設定ファイル形式が不正です。');
  }
  return json as Record<string, unknown>;
}

/**
 * Google Drive の kubedeck-settings.json から musicPlayer 設定のみを取得する
 */
export async function pullMusicSettingsFromDrive(token: string): Promise<{
  settings: MusicPlayerSettings;
  updatedAt: number;
} | null> {
  const meta = await findKubeDeckSettingsFile(token);
  if (!meta) return null;

  const rawEnvelope = await downloadRawEnvelope(token, meta.id);
  const rawSettings =
    rawEnvelope.settings && typeof rawEnvelope.settings === 'object'
      ? (rawEnvelope.settings as Record<string, unknown>)
      : {};

  return {
    settings: mergeMusicPlayerSettings(rawSettings.musicPlayer),
    updatedAt: typeof rawEnvelope.updatedAt === 'number' ? rawEnvelope.updatedAt : Date.now(),
  };
}

/**
 * Google Drive の kubedeck-settings.json へ musicPlayer 設定を統合保存する
 * ※既存ファイルがある場合は必ず全フィールド（KubeDeck 本体の設定・視聴統計など）を保持したままマージ更新する
 */
export async function pushMusicSettingsToDrive(
  token: string,
  musicPlayer: MusicPlayerSettings,
): Promise<{ updatedAt: number; fileId: string }> {
  const existingMeta = await findKubeDeckSettingsFile(token);
  const updatedAt = Date.now();

  if (existingMeta) {
    const rawEnvelope = await downloadRawEnvelope(token, existingMeta.id);
    const existingSettings =
      rawEnvelope.settings && typeof rawEnvelope.settings === 'object' && !Array.isArray(rawEnvelope.settings)
        ? (rawEnvelope.settings as Record<string, unknown>)
        : { ...DEFAULT_SETTINGS };

    const mergedEnvelope: Record<string, unknown> = {
      ...rawEnvelope,
      schemaVersion:
        typeof rawEnvelope.schemaVersion === 'number'
          ? rawEnvelope.schemaVersion
          : DRIVE_SYNC_SCHEMA_VERSION,
      app: 'KubeDeck',
      updatedAt,
      settings: {
        ...existingSettings,
        musicPlayer,
      },
    };

    const res = await fetch(
      `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(existingMeta.id)}?uploadType=media&fields=id,name,modifiedTime`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: JSON.stringify(mergedEnvelope, null, 2),
      },
    );

    if (!res.ok) {
      throw await createDriveError(res, 'Google Drive への設定更新');
    }

    const updated = (await res.json()) as { id: string };
    return { updatedAt, fileId: updated.id };
  }

  // ファイルがまだ存在しない場合は新規作成する
  const newEnvelope: DriveSyncEnvelope = {
    schemaVersion: DRIVE_SYNC_SCHEMA_VERSION,
    app: 'KubeDeck',
    updatedAt,
    settings: {
      ...DEFAULT_SETTINGS,
      musicPlayer,
    },
  };

  const boundary = `-------kubedeck-music-${Date.now()}`;
  const metadata = {
    name: DRIVE_SYNC_FILE_NAME,
    parents: ['appDataFolder'],
    mimeType: 'application/json',
  };

  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(newEnvelope, null, 2),
    `--${boundary}--`,
  ].join('\r\n');

  const res = await fetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,modifiedTime`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    },
  );

  if (!res.ok) {
    throw await createDriveError(res, 'Google Drive への設定新規保存');
  }

  const created = (await res.json()) as { id: string };
  return { updatedAt, fileId: created.id };
}

/** PC・モバイル間引き継ぎデータ */
export interface MobileHandoffData {
  resumeWatchList: ResumeWatchEntry[];
  handoffQueue: HandoffQueueItem[];
  updatedAt: number;
}

/**
 * Google Drive の kubedeck-settings.json から PC 側の「続きから再生」と「引き継ぎキュー」を読み込む
 */
export async function pullHandoffFromDrive(token: string): Promise<MobileHandoffData | null> {
  const meta = await findKubeDeckSettingsFile(token);
  if (!meta) return null;

  const rawEnvelope = await downloadRawEnvelope(token, meta.id);
  const resumeWatchList = Array.isArray(rawEnvelope.resumeWatchList)
    ? (rawEnvelope.resumeWatchList as ResumeWatchEntry[]).filter(
        (e) => e && typeof e.videoId === 'string' && e.videoId.trim().length > 0,
      )
    : [];
  const handoffQueue = Array.isArray(rawEnvelope.handoffQueue)
    ? (rawEnvelope.handoffQueue as HandoffQueueItem[]).filter(
        (e) => e && typeof e.videoId === 'string' && e.videoId.trim().length > 0,
      )
    : [];

  return {
    resumeWatchList,
    handoffQueue,
    updatedAt: typeof rawEnvelope.updatedAt === 'number' ? rawEnvelope.updatedAt : Date.now(),
  };
}

const MAX_RESUME_ENTRIES = 50;
const MAX_RESUME_COMPLETED_IDS = 100;

/**
 * 完了トゥームストーン辞書と途中再生リストを PC 側の mergeResumeWatchDataSafely と互換マージする
 */
function mergeResumeDataCompat(
  remoteList: ResumeWatchEntry[],
  remoteCompleted: Record<string, number>,
  localEntries: ResumeWatchEntry[],
  localCompleted: Record<string, number>,
): { list: ResumeWatchEntry[]; completedIds: Record<string, number> } {
  const mergedCompletedRaw: Record<string, number> = { ...remoteCompleted };
  for (const [vid, ts] of Object.entries(localCompleted)) {
    if (!vid || typeof ts !== 'number' || !Number.isFinite(ts)) continue;
    const prev = mergedCompletedRaw[vid] ?? 0;
    if (ts > prev) mergedCompletedRaw[vid] = ts;
  }

  const completedSorted = Object.entries(mergedCompletedRaw)
    .filter(([vid, ts]) => Boolean(vid) && typeof ts === 'number' && Number.isFinite(ts))
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_RESUME_COMPLETED_IDS);
  const completedIds: Record<string, number> = {};
  for (const [vid, ts] of completedSorted) {
    completedIds[vid] = ts;
  }

  const byVideo = new Map<string, ResumeWatchEntry>();
  for (const entry of [...remoteList, ...localEntries]) {
    if (!entry?.videoId) continue;
    const prev = byVideo.get(entry.videoId);
    if (!prev || entry.updatedAt >= prev.updatedAt) {
      byVideo.set(entry.videoId, { ...entry });
    }
  }

  const list = Array.from(byVideo.values())
    .filter((entry) => {
      const doneAt = completedIds[entry.videoId];
      return !(doneAt && doneAt > entry.updatedAt);
    })
    .sort((a, b) => {
      const ap = a.pinned ? 1 : 0;
      const bp = b.pinned ? 1 : 0;
      if (ap !== bp) return bp - ap;
      return b.updatedAt - a.updatedAt;
    })
    .slice(0, MAX_RESUME_ENTRIES);

  return { list, completedIds };
}

/**
 * モバイル側で再生した続き位置・完了履歴を Google Drive の kubedeck-settings.json へマージ保存する
 * ※必ず最新ファイルを取得し、他フィールド（settings, watchStats, taSet, taLed, handoffQueue 等）をすべて保持する
 */
export async function pushResumeProgressToDrive(
  token: string,
  entries: ResumeWatchEntry[],
  completedIds: Record<string, number>,
): Promise<{
  updatedAt: number;
  fileId: string;
  resumeWatchList: ResumeWatchEntry[];
  resumeCompletedVideoIds: Record<string, number>;
} | null> {
  const existingMeta = await findKubeDeckSettingsFile(token);
  if (!existingMeta) return null;

  const rawEnvelope = await downloadRawEnvelope(token, existingMeta.id);
  const remoteList = Array.isArray(rawEnvelope.resumeWatchList)
    ? (rawEnvelope.resumeWatchList as ResumeWatchEntry[]).filter(
        (e) => e && typeof e.videoId === 'string' && e.videoId.trim().length > 0,
      )
    : [];
  const remoteCompleted =
    rawEnvelope.resumeCompletedVideoIds &&
    typeof rawEnvelope.resumeCompletedVideoIds === 'object' &&
    !Array.isArray(rawEnvelope.resumeCompletedVideoIds)
      ? (rawEnvelope.resumeCompletedVideoIds as Record<string, number>)
      : {};

  const merged = mergeResumeDataCompat(remoteList, remoteCompleted, entries, completedIds);
  const updatedAt = Date.now();
  const mergedEnvelope: Record<string, unknown> = {
    ...rawEnvelope,
    schemaVersion:
      typeof rawEnvelope.schemaVersion === 'number'
        ? rawEnvelope.schemaVersion
        : DRIVE_SYNC_SCHEMA_VERSION,
    app: 'KubeDeck',
    updatedAt,
    resumeWatchList: merged.list,
    resumeCompletedVideoIds: merged.completedIds,
  };

  const res = await fetch(
    `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(existingMeta.id)}?uploadType=media&fields=id,name,modifiedTime`,
    {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json; charset=UTF-8',
      },
      body: JSON.stringify(mergedEnvelope, null, 2),
    },
  );

  if (!res.ok) {
    throw await createDriveError(res, 'Google Drive への続き位置更新');
  }

  const updated = (await res.json()) as { id: string };
  return {
    updatedAt,
    fileId: updated.id,
    resumeWatchList: merged.list,
    resumeCompletedVideoIds: merged.completedIds,
  };
}
