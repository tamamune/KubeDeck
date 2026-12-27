/**
 * カスタム画面（再生リストデッキ・登録チャンネル整理・フォルダ別フィード）の
 * ブラウザ履歴（history.state）管理モジュール。
 *
 * 動画再生後にブラウザバックで戻った際、ホームではなく直前のカスタム画面を復元する。
 */

export type CustomFolderFeedView =
  | { kind: 'all' }
  | { kind: 'unassigned' }
  | { kind: 'folder'; folderId: string };

export type CustomViewHistoryState =
  | { type: 'playlist-deck'; activeLibraryPlaylistId: string | null }
  | { type: 'sub-folders' }
  | { type: 'sub-folder-feed'; view: CustomFolderFeedView };

export const CUSTOM_VIEW_RESTORE_EVENT = 'ytc-restore-custom-view';

const HISTORY_STATE_KEY = 'ytcCustomView';
const HASH_PREFIX = '#ytc-view=';

/**
 * カスタム画面状態を URL ハッシュ文字列へ変換する
 */
function encodeViewToHash(viewState: CustomViewHistoryState): string {
  const params = new URLSearchParams();
  params.set('type', viewState.type);
  if (viewState.type === 'playlist-deck' && viewState.activeLibraryPlaylistId) {
    params.set('lib', viewState.activeLibraryPlaylistId);
  } else if (viewState.type === 'sub-folder-feed') {
    params.set('kind', viewState.view.kind);
    if (viewState.view.kind === 'folder') {
      params.set('id', viewState.view.folderId);
    }
  }
  return `${HASH_PREFIX}${params.toString()}`;
}

/**
 * URL ハッシュ文字列からカスタム画面状態を復元する
 */
function decodeViewFromHash(hash: string): CustomViewHistoryState | null {
  if (!hash.startsWith(HASH_PREFIX)) return null;
  const params = new URLSearchParams(hash.slice(HASH_PREFIX.length));
  const type = params.get('type');
  if (type === 'playlist-deck') {
    return {
      type: 'playlist-deck',
      activeLibraryPlaylistId: params.get('lib') || null,
    };
  }
  if (type === 'sub-folders') {
    return { type: 'sub-folders' };
  }
  if (type === 'sub-folder-feed') {
    const kind = params.get('kind');
    if (kind === 'all' || kind === 'unassigned') {
      return { type: 'sub-folder-feed', view: { kind } };
    }
    const id = params.get('id');
    if (kind === 'folder' && id) {
      return { type: 'sub-folder-feed', view: { kind: 'folder', folderId: id } };
    }
  }
  return null;
}

/**
 * カスタム画面用の URL（pathname + search + ハッシュ）を生成する
 */
function buildUrlWithViewHash(viewState: CustomViewHistoryState): string {
  return `${window.location.pathname}${window.location.search}${encodeViewToHash(viewState)}`;
}

/**
 * 現在の history.state または URL ハッシュからカスタム画面状態を取得する
 */
export function getCustomViewHistoryState(): CustomViewHistoryState | null {
  const raw = window.history.state;
  if (raw && typeof raw === 'object') {
    const candidate = (raw as Record<string, unknown>)[HISTORY_STATE_KEY];
    if (candidate && typeof candidate === 'object') {
      const state = candidate as Record<string, unknown>;
      if (state.type === 'playlist-deck') {
        return {
          type: 'playlist-deck',
          activeLibraryPlaylistId:
            typeof state.activeLibraryPlaylistId === 'string'
              ? state.activeLibraryPlaylistId
              : null,
        };
      }
      if (state.type === 'sub-folders') {
        return { type: 'sub-folders' };
      }
      if (state.type === 'sub-folder-feed' && state.view && typeof state.view === 'object') {
        const view = state.view as Record<string, unknown>;
        if (view.kind === 'all' || view.kind === 'unassigned') {
          return { type: 'sub-folder-feed', view: { kind: view.kind } };
        }
        if (view.kind === 'folder' && typeof view.folderId === 'string') {
          return { type: 'sub-folder-feed', view: { kind: 'folder', folderId: view.folderId } };
        }
      }
    }
  }
  // YouTube SPA が history.state を上書きした場合に備えて URL ハッシュからも復元する
  return decodeViewFromHash(window.location.hash);
}

/**
 * 2つのカスタム画面状態が同一ビューを指しているか判定する
 */
function isSameCustomView(
  a: CustomViewHistoryState | null,
  b: CustomViewHistoryState,
): boolean {
  if (!a || a.type !== b.type) return false;
  if (a.type === 'playlist-deck' && b.type === 'playlist-deck') {
    return true;
  }
  if (a.type === 'sub-folders' && b.type === 'sub-folders') {
    return true;
  }
  if (a.type === 'sub-folder-feed' && b.type === 'sub-folder-feed') {
    if (a.view.kind !== b.view.kind) return false;
    if (a.view.kind === 'folder' && b.view.kind === 'folder') {
      return a.view.folderId === b.view.folderId;
    }
    return true;
  }
  return false;
}

/**
 * 既存の YouTube SPA の history.state を壊さずにカスタム画面状態だけをマージして返す
 */
function buildMergedHistoryState(viewState: CustomViewHistoryState): Record<string, unknown> {
  const base =
    window.history.state && typeof window.history.state === 'object'
      ? (window.history.state as Record<string, unknown>)
      : {};
  return {
    ...base,
    [HISTORY_STATE_KEY]: viewState,
  };
}

/**
 * カスタム画面を開いたときにブラウザ履歴エントリを追加（または同一ビューなら上書き）する
 */
export function pushCustomViewHistory(viewState: CustomViewHistoryState): void {
  try {
    const current = getCustomViewHistoryState();
    const nextState = buildMergedHistoryState(viewState);
    const nextUrl = buildUrlWithViewHash(viewState);
    if (isSameCustomView(current, viewState)) {
      window.history.replaceState(nextState, '', nextUrl);
    } else {
      window.history.pushState(nextState, '', nextUrl);
    }
  } catch {
    // 履歴操作が制限された環境では無視する
  }
}

/**
 * 現在の履歴エントリのカスタム画面状態（選択中ライブラリ再生リストなど）を上書き更新する
 */
export function replaceCustomViewHistory(viewState: CustomViewHistoryState): void {
  try {
    const current = getCustomViewHistoryState();
    if (!current || current.type !== viewState.type) return;
    const nextState = buildMergedHistoryState(viewState);
    const nextUrl = buildUrlWithViewHash(viewState);
    window.history.replaceState(nextState, '', nextUrl);
  } catch {
    // 履歴操作が制限された環境では無視する
  }
}

/**
 * 現在の history.state に合わせてカスタム画面の表示・非表示を同期する
 */
export function syncCustomViewWithHistory(): void {
  // 動画視聴ページ等では誤ってカスタム画面を重ねない
  const pathname = window.location.pathname;
  if (pathname === '/watch' || pathname.startsWith('/shorts/')) {
    return;
  }
  const viewState = getCustomViewHistoryState();
  window.dispatchEvent(
    new CustomEvent<CustomViewHistoryState | null>(CUSTOM_VIEW_RESTORE_EVENT, {
      detail: viewState,
    }),
  );
}
