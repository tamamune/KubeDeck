import { mergeTaLedger, mergeTaSettings } from '../shared/taTypes';
import {
  DRIVE_SYNC_FILE_NAME,
  DRIVE_SYNC_SCHEMA_VERSION,
  DriveSyncEnvelope,
} from '../shared/syncTypes';
import { mergeSettings } from '../shared/storage';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';

/**
 * Google Drive API の HTTP エラー
 */
export class DriveApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'DriveApiError';
    this.status = status;
  }
}

/**
 * Drive 上のファイルメタデータ
 */
export interface DriveFileMeta {
  id: string;
  name: string;
  modifiedTime?: string;
}

/**
 * HTTP エラー応答から日本語のエラーメッセージを生成する
 */
async function createDriveApiError(res: Response, actionLabel: string): Promise<DriveApiError> {
  let detail = '';
  try {
    const json = (await res.json()) as { error?: { message?: string } };
    if (typeof json?.error?.message === 'string') {
      detail = ` (${json.error.message})`;
    }
  } catch {
    // 応答ボディが JSON でない場合は無視する
  }
  return new DriveApiError(
    `${actionLabel}に失敗しました [HTTP ${res.status}]${detail}`,
    res.status,
  );
}

/**
 * Google Drive の appDataFolder から KubeDeck 設定ファイルを検索する
 */
export async function findSettingsFile(token: string): Promise<DriveFileMeta | null> {
  const query = `name='${DRIVE_SYNC_FILE_NAME}' and trashed=false`;
  const params = new URLSearchParams({
    spaces: 'appDataFolder',
    q: query,
    fields: 'files(id,name,modifiedTime)',
    pageSize: '5',
  });

  const res = await fetch(`${DRIVE_API_BASE}/files?${params.toString()}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    throw await createDriveApiError(res, 'Google Drive 上の設定ファイル検索');
  }

  const data = (await res.json()) as { files?: DriveFileMeta[] };
  if (!Array.isArray(data.files) || data.files.length === 0) {
    return null;
  }
  return data.files[0];
}

/**
 * Google Drive から設定ファイルをダウンロードし正規化して返す
 */
export async function downloadSettingsFile(
  token: string,
  fileId: string,
): Promise<DriveSyncEnvelope> {
  const res = await fetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });

  if (!res.ok) {
    throw await createDriveApiError(res, 'Google Drive からの設定読み込み');
  }

  const raw = (await res.json()) as Partial<DriveSyncEnvelope> | null;
  if (!raw || typeof raw !== 'object' || !raw.settings) {
    throw new Error('Google Drive 上の設定ファイル形式が不正です。');
  }

  return {
    schemaVersion:
      typeof raw.schemaVersion === 'number' ? raw.schemaVersion : DRIVE_SYNC_SCHEMA_VERSION,
    app: 'KubeDeck',
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : Date.now(),
    settings: mergeSettings(raw.settings),
    ...(raw.watchStats ? { watchStats: raw.watchStats } : {}),
    ...(raw.resumeWatchList ? { resumeWatchList: raw.resumeWatchList } : {}),
    ...(raw.resumeCompletedVideoIds ? { resumeCompletedVideoIds: raw.resumeCompletedVideoIds } : {}),
    ...(raw.taSet ? { taSet: mergeTaSettings(raw.taSet) } : {}),
    ...(raw.taLed ? { taLed: mergeTaLedger(raw.taLed) } : {}),
  };
}

/**
 * Google Drive の appDataFolder に設定ファイルをアップロード（新規作成または上書き更新）する
 */
export async function uploadSettingsFile(
  token: string,
  envelope: DriveSyncEnvelope,
  existingFileId?: string | null,
): Promise<DriveFileMeta> {
  const bodyJson = JSON.stringify(envelope, null, 2);

  if (existingFileId) {
    const res = await fetch(
      `${DRIVE_UPLOAD_BASE}/files/${encodeURIComponent(existingFileId)}?uploadType=media&fields=id,name,modifiedTime`,
      {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json; charset=UTF-8',
        },
        body: bodyJson,
      },
    );

    if (!res.ok) {
      throw await createDriveApiError(res, 'Google Drive への設定更新');
    }

    const updated = (await res.json()) as { id: string; modifiedTime?: string };
    return {
      id: updated.id,
      name: DRIVE_SYNC_FILE_NAME,
      modifiedTime: updated.modifiedTime,
    };
  }

  const boundary = `-------kubedeck-${Date.now()}`;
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
    bodyJson,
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
    throw await createDriveApiError(res, 'Google Drive への設定新規保存');
  }

  const created = (await res.json()) as { id: string; modifiedTime?: string };
  return {
    id: created.id,
    name: DRIVE_SYNC_FILE_NAME,
    modifiedTime: created.modifiedTime,
  };
}
