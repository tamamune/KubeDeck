import {
  DRIVE_SYNC_FILE_NAME,
  DRIVE_SYNC_SCHEMA_VERSION,
  DRIVE_SYNC_SCOPE,
  DriveSyncEnvelope,
} from '../shared/syncTypes';
import { mergeSettings } from '../shared/storage';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';
const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const WEB_TOKEN_CACHE_KEY = 'ytc_drive_web_token';

interface CachedWebToken {
  token: string;
  expiresAt: number;
  clientId: string;
}

/** launchWebAuthFlow で取得したアクセストークンのメモリキャッシュ */
let cachedWebToken: CachedWebToken | null = null;

/**
 * OAuth 2.0 が未設定であることを表すエラー
 */
export class DriveAuthUnconfiguredError extends Error {
  constructor() {
    super(
      'Google Drive 同期の OAuth 2.0 クライアント ID が未設定です。オプション画面でクライアント ID を入力するか、manifest.json に oauth2 を設定してください。',
    );
    this.name = 'DriveAuthUnconfiguredError';
  }
}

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
 * manifest.json に oauth2.client_id が有効に設定されているかを返す
 */
export function hasManifestOAuthConfig(): boolean {
  try {
    const manifest = chrome.runtime.getManifest();
    const clientId = manifest.oauth2?.client_id;
    return (
      typeof clientId === 'string' &&
      clientId.trim().length > 0 &&
      !clientId.includes('YOUR_CLIENT_ID')
    );
  } catch {
    return false;
  }
}

/**
 * launchWebAuthFlow 用のリダイレクト URI を返す
 */
export function getDriveRedirectUri(): string {
  try {
    return chrome.identity.getRedirectURL();
  } catch {
    return '';
  }
}

/**
 * manifest の getAuthToken 経由でアクセストークンを取得する
 */
function getManifestAuthToken(interactive: boolean): Promise<string> {
  return new Promise((resolve, reject) => {
    chrome.identity.getAuthToken({ interactive }, (result) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message ?? '認証トークンの取得に失敗しました'));
        return;
      }
      const token =
        typeof result === 'string'
          ? result
          : result && typeof result === 'object' && 'token' in result
            ? result.token
            : undefined;
      if (!token) {
        reject(new Error('Google アカウントの認証トークンを取得できませんでした。'));
        return;
      }
      resolve(token);
    });
  });
}

/**
 * 有効なキャッシュ済みアクセストークンを読み込む（メモリ → chrome.storage.local）
 */
async function loadCachedWebToken(clientId: string): Promise<string | null> {
  const isValid = (entry: CachedWebToken | null | undefined): entry is CachedWebToken =>
    Boolean(
      entry &&
        typeof entry.token === 'string' &&
        entry.token.length > 0 &&
        typeof entry.expiresAt === 'number' &&
        entry.clientId === clientId &&
        entry.expiresAt - 60_000 > Date.now(),
    );

  if (isValid(cachedWebToken)) {
    return cachedWebToken.token;
  }

  try {
    const data = await chrome.storage.local.get(WEB_TOKEN_CACHE_KEY);
    const stored = data[WEB_TOKEN_CACHE_KEY] as CachedWebToken | undefined;
    if (isValid(stored)) {
      cachedWebToken = stored;
      return stored.token;
    }
  } catch {
    // ストレージ読み込み失敗時は再取得フローへ進む
  }

  return null;
}

/**
 * 取得したアクセストークンをメモリと chrome.storage.local に保存する
 */
async function saveCachedWebToken(entry: CachedWebToken): Promise<void> {
  cachedWebToken = entry;
  try {
    await chrome.storage.local.set({ [WEB_TOKEN_CACHE_KEY]: entry });
  } catch {
    // ストレージ保存失敗時もメモリキャッシュは維持する
  }
}

/**
 * launchWebAuthFlow でアクセストークンを取得する
 */
async function requestWebFlowToken(clientId: string, interactive: boolean): Promise<string> {
  const redirectUri = getDriveRedirectUri();
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'token',
    scope: DRIVE_SYNC_SCOPE,
    include_granted_scopes: 'true',
  });

  if (!interactive) {
    params.set('prompt', 'none');
  }

  const authUrl = `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`;

  const responseUrl = await new Promise<string>((resolve, reject) => {
    chrome.identity.launchWebAuthFlow({ url: authUrl, interactive }, (redirectUrl) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message ?? 'Google 認証がキャンセルされました。'));
        return;
      }
      if (!redirectUrl) {
        reject(new Error('Google 認証から応答がありませんでした。'));
        return;
      }
      resolve(redirectUrl);
    });
  });

  const hashIndex = responseUrl.indexOf('#');
  const fragment = hashIndex >= 0 ? responseUrl.slice(hashIndex + 1) : '';
  const hashParams = new URLSearchParams(fragment);

  const errorCode = hashParams.get('error');
  if (errorCode) {
    throw new Error(`Google 認証エラー: ${errorCode}`);
  }

  const accessToken = hashParams.get('access_token');
  if (!accessToken) {
    throw new Error('認証応答にアクセストークンが含まれていませんでした。');
  }

  const expiresInSec = Number(hashParams.get('expires_in') ?? '3600');
  const safeExpiresInSec = Number.isFinite(expiresInSec) && expiresInSec > 0 ? expiresInSec : 3600;

  await saveCachedWebToken({
    token: accessToken,
    expiresAt: Date.now() + safeExpiresInSec * 1000,
    clientId,
  });
  return accessToken;
}

/**
 * カスタムクライアント ID を用いて launchWebAuthFlow でアクセストークンを取得する
 * （永続キャッシュ → サイレント更新 → 必要に応じて対話認証の順に試行）
 */
async function getWebFlowAuthToken(
  clientId: string,
  interactive: boolean,
): Promise<string> {
  const cached = await loadCachedWebToken(clientId);
  if (cached) {
    return cached;
  }

  // Service Worker 再起動後や期限切れ時は、まずサイレント更新を試みる
  try {
    return await requestWebFlowToken(clientId, false);
  } catch {
    if (!interactive) {
      throw new Error(
        'アクセストークンの有効期限が切れています。「今すぐ同期」などから再認証してください。',
      );
    }
  }

  return requestWebFlowToken(clientId, true);
}

/**
 * ハイブリッド認証で有効なアクセストークンを取得する
 */
export async function getAccessToken(
  customClientId: string,
  interactive: boolean,
): Promise<string> {
  if (hasManifestOAuthConfig()) {
    return getManifestAuthToken(interactive);
  }
  const trimmedClientId = customClientId.trim();
  if (trimmedClientId.length > 0) {
    return getWebFlowAuthToken(trimmedClientId, interactive);
  }
  throw new DriveAuthUnconfiguredError();
}

/**
 * キャッシュされているアクセストークンを破棄する
 */
export async function clearCachedAccessToken(token?: string): Promise<void> {
  cachedWebToken = null;
  try {
    await chrome.storage.local.remove(WEB_TOKEN_CACHE_KEY);
  } catch {
    // 削除失敗は無視する
  }
  if (hasManifestOAuthConfig() && token) {
    await new Promise<void>((resolve) => {
      chrome.identity.removeCachedAuthToken({ token }, () => resolve());
    });
  }
}

/**
 * 401 応答時にトークンを破棄して1回だけ再試行するラッパー
 */
export async function withValidToken<T>(
  customClientId: string,
  interactive: boolean,
  operation: (token: string) => Promise<T>,
): Promise<T> {
  const token = await getAccessToken(customClientId, interactive);
  try {
    return await operation(token);
  } catch (err) {
    if (err instanceof DriveApiError && err.status === 401) {
      await clearCachedAccessToken(token);
      const refreshedToken = await getAccessToken(customClientId, interactive);
      return operation(refreshedToken);
    }
    throw err;
  }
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
