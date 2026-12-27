import { DRIVE_SYNC_SCOPE } from '../../shared/syncTypes';

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const DRIVE_ABOUT_ENDPOINT = 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)';

/** YouTube 再生リスト読み取りスコープ */
export const YOUTUBE_READONLY_SCOPE = 'https://www.googleapis.com/auth/youtube.readonly';

/** Google ログイン時に要求する統合スコープ */
export const MUSIC_OAUTH_SCOPE = `${DRIVE_SYNC_SCOPE} ${YOUTUBE_READONLY_SCOPE}`;

const AUTH_STORAGE_KEY = 'kd_music_auth_state_v1';
const PKCE_VERIFIER_KEY = 'kd_music_pkce_verifier_v1';
const OAUTH_STATE_KEY = 'kd_music_oauth_state_v1';

/**
 * 保存する認証状態
 */
export interface MusicAuthState {
  /** OAuth 2.0 クライアント ID */
  clientId: string;
  /** OAuth 2.0 クライアント シークレット（任意：入力時は PKCE + refresh_token 対応） */
  clientSecret: string;
  /** アクセストークン */
  accessToken: string;
  /** アクセストークン有効期限（Unix ms） */
  expiresAt: number;
  /** リフレッシュトークン（Authorization Code Flow 利用時） */
  refreshToken: string;
  /** ログイン中のメールアドレス */
  userEmail: string;
}

const DEFAULT_AUTH_STATE: MusicAuthState = {
  clientId: '',
  clientSecret: '',
  accessToken: '',
  expiresAt: 0,
  refreshToken: '',
  userEmail: '',
};

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  refresh_token?: string;
  error?: string;
  error_description?: string;
}

/**
 * 現在のページから OAuth リダイレクト URI を生成する
 */
export function getWebRedirectUri(): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}${window.location.pathname}`;
}

/**
 * バイト配列を base64url 形式に変換する
 */
function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * PKCE 用の code_verifier を生成する
 */
function createCodeVerifier(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

/**
 * PKCE 用の S256 code_challenge を生成する
 */
async function createCodeChallenge(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return toBase64Url(new Uint8Array(digest));
}

/**
 * 保存済みの認証状態を読み込む
 */
export function loadAuthState(): MusicAuthState {
  try {
    const raw = localStorage.getItem(AUTH_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AUTH_STATE };
    const parsed = JSON.parse(raw) as Partial<MusicAuthState>;
    return {
      clientId: typeof parsed.clientId === 'string' ? parsed.clientId.trim() : '',
      clientSecret: typeof parsed.clientSecret === 'string' ? parsed.clientSecret.trim() : '',
      accessToken: typeof parsed.accessToken === 'string' ? parsed.accessToken : '',
      expiresAt: typeof parsed.expiresAt === 'number' ? parsed.expiresAt : 0,
      refreshToken: typeof parsed.refreshToken === 'string' ? parsed.refreshToken : '',
      userEmail: typeof parsed.userEmail === 'string' ? parsed.userEmail : '',
    };
  } catch {
    return { ...DEFAULT_AUTH_STATE };
  }
}

/**
 * 認証状態を localStorage へ保存する
 */
export function saveAuthState(next: MusicAuthState): void {
  localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(next));
}

/**
 * OAuth 設定（クライアント ID / シークレット）のみ保存する
 */
export function saveOAuthConfig(clientId: string, clientSecret: string): MusicAuthState {
  const current = loadAuthState();
  const next: MusicAuthState = {
    ...current,
    clientId: clientId.trim(),
    clientSecret: clientSecret.trim(),
  };
  saveAuthState(next);
  return next;
}

/**
 * サインアウト（トークン情報を消去し、クライアント設定は残す）
 */
export function clearAuthTokens(): MusicAuthState {
  const current = loadAuthState();
  const next: MusicAuthState = {
    ...current,
    accessToken: '',
    expiresAt: 0,
    refreshToken: '',
    userEmail: '',
  };
  saveAuthState(next);
  return next;
}

/**
 * Drive API からユーザーのメールアドレスを取得する
 */
async function fetchUserEmail(accessToken: string): Promise<string> {
  try {
    const res = await fetch(DRIVE_ABOUT_ENDPOINT, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) return '';
    const json = (await res.json()) as { user?: { emailAddress?: string } };
    return typeof json.user?.emailAddress === 'string' ? json.user.emailAddress : '';
  } catch {
    return '';
  }
}

/**
 * トークン応答を保存して認証状態を更新する
 */
async function applyTokenResponse(
  base: MusicAuthState,
  data: TokenResponse,
): Promise<MusicAuthState> {
  if (!data.access_token) {
    throw new Error(data.error_description || data.error || 'アクセストークンを取得できませんでした。');
  }
  const expiresInSec = typeof data.expires_in === 'number' ? data.expires_in : 3600;
  const email = await fetchUserEmail(data.access_token);
  const next: MusicAuthState = {
    ...base,
    accessToken: data.access_token,
    expiresAt: Date.now() + expiresInSec * 1000,
    refreshToken: data.refresh_token || base.refreshToken,
    userEmail: email || base.userEmail,
  };
  saveAuthState(next);
  return next;
}

/**
 * Google ログイン画面へリダイレクトする
 * - clientSecret がある場合は Authorization Code Flow + PKCE（refresh_token 対応）
 * - clientSecret がない場合は Implicit Flow（クライアント単体動作）
 */
export async function startGoogleLogin(clientId: string, clientSecret: string): Promise<void> {
  const trimmedId = clientId.trim();
  const trimmedSecret = clientSecret.trim();
  if (!trimmedId) {
    throw new Error('OAuth 2.0 クライアント ID を入力してください。');
  }

  const saved = saveOAuthConfig(trimmedId, trimmedSecret);
  const redirectUri = getWebRedirectUri();
  const state = createCodeVerifier().slice(0, 24);
  sessionStorage.setItem(OAUTH_STATE_KEY, state);

  const params = new URLSearchParams({
    client_id: trimmedId,
    redirect_uri: redirectUri,
    scope: MUSIC_OAUTH_SCOPE,
    state,
    include_granted_scopes: 'true',
  });

  if (saved.userEmail) {
    params.set('login_hint', saved.userEmail);
  }

  if (trimmedSecret) {
    const verifier = createCodeVerifier();
    const challenge = await createCodeChallenge(verifier);
    sessionStorage.setItem(PKCE_VERIFIER_KEY, verifier);
    params.set('response_type', 'code');
    params.set('access_type', 'offline');
    params.set('prompt', 'consent');
    params.set('code_challenge', challenge);
    params.set('code_challenge_method', 'S256');
  } else {
    sessionStorage.removeItem(PKCE_VERIFIER_KEY);
    params.set('response_type', 'token');
    params.set('prompt', 'consent');
  }

  window.location.assign(`${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`);
}

/**
 * ページ読み込み時に URL の OAuth コールバック（?code=... または #access_token=...）を処理する
 */
export async function handleOAuthCallbackIfPresent(): Promise<{
  handled: boolean;
  auth: MusicAuthState;
  error: string | null;
}> {
  const current = loadAuthState();
  const url = new URL(window.location.href);
  const queryParams = url.searchParams;
  const hashString = url.hash.startsWith('#') ? url.hash.slice(1) : '';
  const hashParams = new URLSearchParams(hashString);

  const errorParam = queryParams.get('error') || hashParams.get('error');
  if (errorParam) {
    const desc = queryParams.get('error_description') || hashParams.get('error_description') || errorParam;
    window.history.replaceState({}, document.title, getWebRedirectUri());
    return {
      handled: true,
      auth: current,
      error: `Google ログインがキャンセルされたか失敗しました: ${desc}`,
    };
  }

  const code = queryParams.get('code');
  if (code) {
    const returnedState = queryParams.get('state') || '';
    const expectedState = sessionStorage.getItem(OAUTH_STATE_KEY) || '';
    const verifier = sessionStorage.getItem(PKCE_VERIFIER_KEY) || '';
    sessionStorage.removeItem(OAUTH_STATE_KEY);
    sessionStorage.removeItem(PKCE_VERIFIER_KEY);
    window.history.replaceState({}, document.title, getWebRedirectUri());

    if (expectedState && returnedState !== expectedState) {
      return {
        handled: true,
        auth: current,
        error: '認証状態の検証（state）に失敗しました。もう一度ログインしてください。',
      };
    }

    if (!current.clientId || !current.clientSecret) {
      return {
        handled: true,
        auth: current,
        error: 'OAuth クライアント情報が不足しているためトークン交換できませんでした。',
      };
    }

    try {
      const body = new URLSearchParams({
        client_id: current.clientId,
        client_secret: current.clientSecret,
        code,
        grant_type: 'authorization_code',
        redirect_uri: getWebRedirectUri(),
      });
      if (verifier) {
        body.set('code_verifier', verifier);
      }

      const res = await fetch(GOOGLE_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });
      const json = (await res.json()) as TokenResponse;
      if (!res.ok) {
        throw new Error(json.error_description || json.error || `HTTP ${res.status}`);
      }
      const next = await applyTokenResponse(current, json);
      return { handled: true, auth: next, error: null };
    } catch (err) {
      return {
        handled: true,
        auth: current,
        error: err instanceof Error ? err.message : 'トークン交換に失敗しました。',
      };
    }
  }

  const accessToken = hashParams.get('access_token');
  if (accessToken) {
    const expiresIn = Number(hashParams.get('expires_in') || '3600');
    sessionStorage.removeItem(OAUTH_STATE_KEY);
    window.history.replaceState({}, document.title, getWebRedirectUri());

    try {
      const next = await applyTokenResponse(current, {
        access_token: accessToken,
        expires_in: Number.isFinite(expiresIn) ? expiresIn : 3600,
      });
      return { handled: true, auth: next, error: null };
    } catch (err) {
      return {
        handled: true,
        auth: current,
        error: err instanceof Error ? err.message : '認証情報の保存に失敗しました。',
      };
    }
  }

  return { handled: false, auth: current, error: null };
}

/**
 * 有効なアクセストークンを返す（期限切れかつ refresh_token がある場合は自動更新）
 */
export async function getValidAccessToken(): Promise<string | null> {
  const current = loadAuthState();
  if (!current.accessToken && !current.refreshToken) return null;

  const marginMs = 60 * 1000;
  if (current.accessToken && current.expiresAt > Date.now() + marginMs) {
    return current.accessToken;
  }

  if (current.refreshToken && current.clientId && current.clientSecret) {
    try {
      const body = new URLSearchParams({
        client_id: current.clientId,
        client_secret: current.clientSecret,
        refresh_token: current.refreshToken,
        grant_type: 'refresh_token',
      });
      const res = await fetch(GOOGLE_TOKEN_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body.toString(),
      });
      if (!res.ok) return null;
      const json = (await res.json()) as TokenResponse;
      const updated = await applyTokenResponse(current, json);
      return updated.accessToken;
    } catch {
      return null;
    }
  }

  return null;
}
