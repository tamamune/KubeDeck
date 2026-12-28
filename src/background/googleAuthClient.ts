import { DRIVE_SYNC_SCOPE } from '../shared/syncTypes';

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const DRIVE_ABOUT_ENDPOINT = 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)';
const WEB_TOKEN_CACHE_KEY = 'ytc_drive_web_token';

/** トークン先行更新用アラーム名 */
export const TOKEN_REFRESH_ALARM_NAME = 'kubedeck_drive_token_refresh';

interface CachedWebToken {
  token: string;
  expiresAt: number;
  clientId: string;
  refreshToken?: string;
  loginHint?: string;
}

interface TokenEndpointResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  error?: string;
  error_description?: string;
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
 * バイト配列を base64url 形式の文字列にエンコードする
 */
function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * PKCE 用の code_verifier を生成する（32バイト乱数）
 */
function generateCodeVerifier(): string {
  const randomBytes = new Uint8Array(32);
  crypto.getRandomValues(randomBytes);
  return toBase64Url(randomBytes);
}

/**
 * PKCE 用の code_challenge（S256）を生成する
 */
async function generateCodeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return toBase64Url(new Uint8Array(digest));
}

/**
 * トークン有効期限の5分前に先行更新アラームを予約する
 */
function scheduleTokenRefreshAlarm(expiresAt: number): void {
  try {
    const when = Math.max(Date.now() + 60_000, expiresAt - 5 * 60_000);
    chrome.alarms?.create(TOKEN_REFRESH_ALARM_NAME, { when });
  } catch {
    // アラーム予約失敗時はオンデマンド更新にフォールバックする
  }
}

/**
 * 先行更新アラームを解除する
 */
export async function clearTokenRefreshAlarm(): Promise<void> {
  try {
    await chrome.alarms?.clear(TOKEN_REFRESH_ALARM_NAME);
  } catch {
    // 解除失敗は無視する
  }
}

/**
 * 認証キャッシュ全体を読み込む（メモリ → chrome.storage.local）
 */
async function loadCachedWebTokenEntry(clientId: string): Promise<CachedWebToken | null> {
  if (cachedWebToken && cachedWebToken.clientId === clientId) {
    return cachedWebToken;
  }

  try {
    const data = await chrome.storage.local.get(WEB_TOKEN_CACHE_KEY);
    const stored = data[WEB_TOKEN_CACHE_KEY] as CachedWebToken | undefined;
    if (stored && stored.clientId === clientId) {
      cachedWebToken = stored;
      return stored;
    }
  } catch {
    // ストレージ読み込み失敗時は null を返す
  }

  return null;
}

/**
 * 有効なアクセストークンがあれば返す（期限まで60秒未満なら無効扱い）
 */
function getValidTokenFromEntry(entry: CachedWebToken | null): string | null {
  if (
    entry &&
    typeof entry.token === 'string' &&
    entry.token.length > 0 &&
    typeof entry.expiresAt === 'number' &&
    entry.expiresAt - 60_000 > Date.now()
  ) {
    return entry.token;
  }
  return null;
}

/**
 * 認証キャッシュをメモリと chrome.storage.local に保存する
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
 * 指定クライアント ID に対してリフレッシュトークンが保存済みかどうかを返す
 */
export async function hasStoredRefreshToken(clientId: string): Promise<boolean> {
  const trimmed = clientId.trim();
  if (!trimmed) return false;
  const entry = await loadCachedWebTokenEntry(trimmed);
  return Boolean(entry && typeof entry.refreshToken === 'string' && entry.refreshToken.length > 0);
}

/**
 * 診断表示用の認証メタ情報を返す（トークン文字列そのものは絶対に返さない）
 */
export interface AuthHealthInfo {
  hasAccessToken: boolean;
  expiresAt: number | null;
  hasRefreshToken: boolean;
  authMode: 'pkce' | 'implicit' | 'manifest' | 'none';
}

export async function getAuthHealthInfo(customClientId: string): Promise<AuthHealthInfo> {
  const trimmed = customClientId.trim();
  if (trimmed) {
    const entry = await loadCachedWebTokenEntry(trimmed);
    const hasAccessToken = Boolean(getValidTokenFromEntry(entry));
    const hasRefreshToken = Boolean(
      entry && typeof entry.refreshToken === 'string' && entry.refreshToken.length > 0,
    );
    return {
      hasAccessToken,
      expiresAt: entry && typeof entry.expiresAt === 'number' ? entry.expiresAt : null,
      hasRefreshToken,
      authMode: hasRefreshToken ? 'pkce' : entry ? 'implicit' : 'none',
    };
  }
  if (hasManifestOAuthConfig()) {
    return {
      hasAccessToken: false,
      expiresAt: null,
      hasRefreshToken: false,
      authMode: 'manifest',
    };
  }
  return {
    hasAccessToken: false,
    expiresAt: null,
    hasRefreshToken: false,
    authMode: 'none',
  };
}

/**
 * Drive API の about エンドポイントからメールアドレスを取得し login_hint 用に返す
 */
async function fetchUserEmailHint(accessToken: string): Promise<string | undefined> {
  try {
    const res = await fetch(DRIVE_ABOUT_ENDPOINT, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!res.ok) return undefined;
    const data = (await res.json()) as { user?: { emailAddress?: unknown } };
    return typeof data.user?.emailAddress === 'string' && data.user.emailAddress.trim().length > 0
      ? data.user.emailAddress.trim()
      : undefined;
  } catch {
    return undefined;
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
 * Authorization Code Flow + PKCE で認可コードを取得し、トークンとリフレッシュトークンに交換する
 */
async function authorizeWithCodeFlow(
  clientId: string,
  clientSecret: string,
  existingLoginHint?: string,
): Promise<string> {
  const redirectUri = getDriveRedirectUri();
  const codeVerifier = generateCodeVerifier();
  const codeChallenge = await generateCodeChallenge(codeVerifier);

  const authParams = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: DRIVE_SYNC_SCOPE,
    access_type: 'offline',
    prompt: 'consent',
    include_granted_scopes: 'true',
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });
  if (existingLoginHint) {
    authParams.set('login_hint', existingLoginHint);
  }

  const authUrl = `${GOOGLE_AUTH_ENDPOINT}?${authParams.toString()}`;
  const responseUrl = await new Promise<string>((resolve, reject) => {
    chrome.identity.launchWebAuthFlow({ url: authUrl, interactive: true }, (redirectUrl) => {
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

  // Authorization Code Flow はフラグメントではなくクエリ文字列で返る
  const parsedUrl = new URL(responseUrl);
  const errorCode = parsedUrl.searchParams.get('error');
  if (errorCode) {
    throw new Error(`Google 認証エラー: ${errorCode}`);
  }
  const code = parsedUrl.searchParams.get('code');
  if (!code) {
    throw new Error('認証応答に認可コードが含まれていませんでした。');
  }

  const tokenBody = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    code_verifier: codeVerifier,
    redirect_uri: redirectUri,
    client_id: clientId,
    client_secret: clientSecret,
  });

  const res = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: tokenBody.toString(),
  });
  const data = (await res.json().catch(() => ({}))) as TokenEndpointResponse;
  if (!res.ok || !data.access_token) {
    const detail = data.error_description || data.error || `HTTP ${res.status}`;
    throw new Error(`Google 認証トークンの取得に失敗しました (${detail})。`);
  }

  const expiresInSec =
    typeof data.expires_in === 'number' && Number.isFinite(data.expires_in) && data.expires_in > 0
      ? data.expires_in
      : 3600;
  const expiresAt = Date.now() + expiresInSec * 1000;
  const emailHint = (await fetchUserEmailHint(data.access_token)) ?? existingLoginHint;

  await saveCachedWebToken({
    token: data.access_token,
    expiresAt,
    clientId,
    refreshToken: data.refresh_token,
    loginHint: emailHint,
  });
  scheduleTokenRefreshAlarm(expiresAt);
  return data.access_token;
}

/**
 * リフレッシュトークンを使ってアクセストークンを更新する
 */
async function refreshAccessTokenWithSecret(
  clientId: string,
  clientSecret: string,
  refreshToken: string,
  loginHint?: string,
): Promise<string> {
  const tokenBody = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: clientId,
    client_secret: clientSecret,
  });

  const res = await fetch(GOOGLE_TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: tokenBody.toString(),
  });
  const data = (await res.json().catch(() => ({}))) as TokenEndpointResponse;

  if (!res.ok || !data.access_token) {
    const errorCode = data.error;
    // invalid_grant のときだけリフレッシュトークンを破棄し、一時的エラーでは維持する
    if (res.status === 400 && errorCode === 'invalid_grant') {
      await saveCachedWebToken({
        token: '',
        expiresAt: 0,
        clientId,
        loginHint,
      });
      throw new InvalidGrantError(
        'リフレッシュトークンが無効になっています。「今すぐ同期」から再認証してください。',
      );
    }
    throw new Error('トークンの自動更新に失敗しました。ネットワーク接続を確認してください。');
  }

  const expiresInSec =
    typeof data.expires_in === 'number' && Number.isFinite(data.expires_in) && data.expires_in > 0
      ? data.expires_in
      : 3600;
  const expiresAt = Date.now() + expiresInSec * 1000;

  // refresh_token は通常レスポンスに含まれないため既存の値を維持する
  await saveCachedWebToken({
    token: data.access_token,
    expiresAt,
    clientId,
    refreshToken: data.refresh_token ?? refreshToken,
    loginHint,
  });
  scheduleTokenRefreshAlarm(expiresAt);
  return data.access_token;
}

/**
 * invalid_grant を表す内部エラー
 */
class InvalidGrantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidGrantError';
  }
}

/**
 * Implicit Flow（launchWebAuthFlow の response_type=token）でトークンを取得する
 */
async function requestImplicitToken(
  clientId: string,
  interactive: boolean,
  loginHint?: string,
): Promise<string> {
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
  if (loginHint) {
    params.set('login_hint', loginHint);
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
  const expiresAt = Date.now() + safeExpiresInSec * 1000;

  let nextLoginHint = loginHint;
  if (interactive || !nextLoginHint) {
    nextLoginHint = (await fetchUserEmailHint(accessToken)) ?? loginHint;
  }

  await saveCachedWebToken({
    token: accessToken,
    expiresAt,
    clientId,
    loginHint: nextLoginHint,
  });
  scheduleTokenRefreshAlarm(expiresAt);
  return accessToken;
}

/**
 * カスタムクライアント ID を用いてアクセストークンを取得する
 * （シークレットあり時は Authorization Code Flow + リフレッシュトークン、未設定時は Implicit Flow）
 */
async function getWebFlowAuthToken(
  clientId: string,
  clientSecret: string,
  interactive: boolean,
): Promise<string> {
  const entry = await loadCachedWebTokenEntry(clientId);
  const validToken = getValidTokenFromEntry(entry);
  if (validToken) {
    return validToken;
  }

  const trimmedSecret = clientSecret.trim();
  if (trimmedSecret.length > 0) {
    if (entry?.refreshToken) {
      try {
        return await refreshAccessTokenWithSecret(
          clientId,
          trimmedSecret,
          entry.refreshToken,
          entry.loginHint,
        );
      } catch (err) {
        if (!interactive) {
          throw err;
        }
        // invalid_grant のみ対話認証へ進み、ネットワーク障害等はそのまま返す
        if (!(err instanceof InvalidGrantError)) {
          throw err;
        }
      }
    }

    if (!interactive) {
      throw new Error('初回認証または再認証が必要です。「今すぐ同期」からログインしてください。');
    }

    return authorizeWithCodeFlow(clientId, trimmedSecret, entry?.loginHint);
  }

  // シークレット未設定時は login_hint 付きサイレント更新にフォールバックする
  try {
    return await requestImplicitToken(clientId, false, entry?.loginHint);
  } catch {
    if (!interactive) {
      throw new Error(
        'アクセストークンの有効期限が切れています。「今すぐ同期」から再認証してください（OAuth 2.0 接続設定でクライアント シークレットを設定すると再起動後も自動で再接続されます）。',
      );
    }
  }

  return requestImplicitToken(clientId, true, entry?.loginHint);
}

/**
 * ハイブリッド認証で有効なアクセストークンを取得する
 */
export async function getAccessToken(
  customClientId: string,
  customClientSecret: string,
  interactive: boolean,
): Promise<string> {
  if (hasManifestOAuthConfig()) {
    return getManifestAuthToken(interactive);
  }
  const trimmedClientId = customClientId.trim();
  if (trimmedClientId.length > 0) {
    return getWebFlowAuthToken(trimmedClientId, customClientSecret, interactive);
  }
  throw new DriveAuthUnconfiguredError();
}

/**
 * キャッシュされているアクセストークンを破棄する
 * ※ clearAll: true のときのみ refreshToken / loginHint とアラームも完全削除する
 */
export async function clearCachedAccessToken(
  token?: string,
  options?: { clearAll?: boolean },
): Promise<void> {
  const clearAll = Boolean(options?.clearAll);

  if (clearAll) {
    cachedWebToken = null;
    try {
      await chrome.storage.local.remove(WEB_TOKEN_CACHE_KEY);
    } catch {
      // 削除失敗は無視する
    }
    await clearTokenRefreshAlarm();
  } else {
    // 401 再試行時などはリフレッシュトークンと loginHint を維持し、アクセストークンのみ無効化する
    try {
      const current =
        cachedWebToken ??
        ((await chrome.storage.local.get(WEB_TOKEN_CACHE_KEY))[WEB_TOKEN_CACHE_KEY] as
          | CachedWebToken
          | undefined) ??
        null;
      if (current) {
        await saveCachedWebToken({
          ...current,
          token: '',
          expiresAt: 0,
        });
      }
    } catch {
      cachedWebToken = cachedWebToken ? { ...cachedWebToken, token: '', expiresAt: 0 } : null;
    }
  }

  if (hasManifestOAuthConfig() && token) {
    await new Promise<void>((resolve) => {
      chrome.identity.removeCachedAuthToken({ token }, () => resolve());
    });
  }
}

/**
 * 401 応答時にアクセストークンのみ破棄して1回だけ再試行するラッパー
 */
export async function withValidToken<T>(
  customClientId: string,
  customClientSecret: string,
  interactive: boolean,
  operation: (token: string) => Promise<T>,
  isUnauthorizedError: (err: unknown) => boolean,
): Promise<T> {
  const token = await getAccessToken(customClientId, customClientSecret, interactive);
  try {
    return await operation(token);
  } catch (err) {
    if (isUnauthorizedError(err)) {
      await clearCachedAccessToken(token, { clearAll: false });
      const refreshedToken = await getAccessToken(customClientId, customClientSecret, interactive);
      return operation(refreshedToken);
    }
    throw err;
  }
}
