import {
  SyncMessageRequest,
  SyncMessageResponse,
  SyncStatusSnapshot,
} from '../shared/syncTypes';
import { subscribeDriveSyncState } from '../shared/storage';
import { DEFAULT_SETTINGS, ExtensionSettings } from '../shared/types';
import { fetchUserPlaylists, PlaylistSummary } from './playlistFetcher';
import { buildChannelsNotifTab } from './settings/channelsNotifTab';
import { buildDriveSyncTab } from './settings/driveSyncTab';
import { buildFeedDisplayTab } from './settings/feedDisplayTab';
import { el, SettingsTabContext } from './settings/helpers';
import { buildPlayerTab } from './settings/playerTab';
import { buildTagsStatsTab } from './settings/tagsStatsTab';

const SETTINGS_MODAL_ID = 'ytc-settings-modal-backdrop';

export type SettingsTab = 'general' | 'channels' | 'player' | 'tags' | 'drive';
type LegacySettingsTab = SettingsTab | 'notifications' | 'stats' | 'test';

const TABS: ReadonlyArray<{ id: SettingsTab; label: string }> = [
  { id: 'general', label: '表示・フィード' },
  { id: 'channels', label: 'チャンネル・通知' },
  { id: 'player', label: 'プレイヤー' },
  { id: 'tags', label: 'タグ・統計' },
  { id: 'drive', label: 'データ・同期' },
];

function normalizeTab(tab: LegacySettingsTab): SettingsTab {
  if (tab === 'notifications') return 'channels';
  if (tab === 'stats') return 'tags';
  if (tab === 'test') return 'general';
  return tab;
}

let modalBackdrop: HTMLElement | null = null;
let activeTab: SettingsTab = 'general';
let latestSettings: ExtensionSettings = { ...DEFAULT_SETTINGS };
let latestUpdateCallback: ((patch: Partial<ExtensionSettings>) => void) | null = null;

let syncSnapshot: SyncStatusSnapshot | null = null;
let clientIdDraft = '';
let clientIdDirty = false;
let clientSecretDraft = '';
let clientSecretDirty = false;
let busy = false;
let notice: { kind: 'success' | 'warning' | 'error'; text: string } | null = null;

let unsubDriveState: (() => void) | null = null;
let keydownHandler: ((e: KeyboardEvent) => void) | null = null;

let userPlaylistsCache: PlaylistSummary[] | null = null;
let userPlaylistsLoading = false;
let userPlaylistsError: string | null = null;

async function loadUserPlaylistsForModal(force = false): Promise<void> {
  if (userPlaylistsLoading) return;
  if (!force && userPlaylistsCache !== null) return;
  userPlaylistsLoading = true;
  userPlaylistsError = null;
  renderModalContent();

  try {
    userPlaylistsCache = await fetchUserPlaylists();
  } catch (err) {
    userPlaylistsError =
      err instanceof Error ? err.message : '再生リスト一覧の取得に失敗しました。';
  } finally {
    userPlaylistsLoading = false;
    renderModalContent();
  }
}

function sendSyncMessage(request: SyncMessageRequest): Promise<SyncMessageResponse> {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      resolve({ ok: false, error: '拡張機能バックグラウンドに接続できませんでした。' });
      return;
    }
    chrome.runtime.sendMessage(request, (response: SyncMessageResponse | undefined) => {
      if (chrome.runtime.lastError) {
        resolve({
          ok: false,
          error:
            chrome.runtime.lastError.message ?? '拡張機能バックグラウンドとの通信に失敗しました。',
        });
        return;
      }
      resolve(response ?? { ok: false, error: 'バックグラウンドからの応答が空でした。' });
    });
  });
}

async function fetchSyncSnapshot(): Promise<void> {
  const res = await sendSyncMessage({ type: 'KUBEDECK_SYNC_GET_STATUS' });
  if (res.ok && res.snapshot) {
    syncSnapshot = res.snapshot;
    if (!clientIdDirty) clientIdDraft = res.snapshot.state.customClientId;
    if (!clientSecretDirty) clientSecretDraft = res.snapshot.state.customClientSecret;
    renderModalContent();

    const hasOAuth =
      res.snapshot.hasManifestOAuth || res.snapshot.state.customClientId.trim().length > 0;
    if (hasOAuth) {
      const refreshed = await sendSyncMessage({
        type: 'KUBEDECK_SYNC_REFRESH_REMOTE',
        interactive: false,
      });
      if (refreshed.ok && refreshed.snapshot) {
        syncSnapshot = refreshed.snapshot;
        if (!clientIdDirty) clientIdDraft = refreshed.snapshot.state.customClientId;
        if (!clientSecretDirty) clientSecretDraft = refreshed.snapshot.state.customClientSecret;
        renderModalContent();
      }
    }
  } else if (res.error) {
    notice = { kind: 'error', text: res.error };
    renderModalContent();
  }
}

async function runSyncAction(
  request: SyncMessageRequest,
  successFallback?: string,
): Promise<void> {
  busy = true;
  notice = null;
  renderModalContent();
  try {
    const res = await sendSyncMessage(request);
    if (res.snapshot) {
      syncSnapshot = res.snapshot;
      if (request.type === 'KUBEDECK_SYNC_UPDATE_CONFIG' && res.ok) {
        clientIdDirty = false;
        clientSecretDirty = false;
      }
      if (!clientIdDirty) clientIdDraft = res.snapshot.state.customClientId;
      if (!clientSecretDirty) clientSecretDraft = res.snapshot.state.customClientSecret;
    }
    if (res.ok) {
      const text = res.message ?? successFallback;
      if (text) {
        notice = { kind: res.conflictDetected ? 'warning' : 'success', text };
      }
    } else if (res.error) {
      notice = { kind: 'error', text: res.error };
    }
  } finally {
    busy = false;
    renderModalContent();
  }
}

function renderModalContent(): void {
  if (!modalBackdrop) return;
  const body = modalBackdrop.querySelector<HTMLElement>('.ytc-modal-body');
  if (!body) return;

  modalBackdrop.querySelectorAll<HTMLButtonElement>('[data-ytc-settings-tab]').forEach((btn) => {
    const isActive = btn.dataset.ytcSettingsTab === activeTab;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });

  // 入力欄フォーカス中の再描画をスキップ
  const activeEl = document.activeElement as HTMLElement | null;
  if (
    activeEl &&
    (activeEl.id === 'ytc-modal-client-id-input' ||
      activeEl.id === 'ytc-modal-client-secret-input' ||
      activeEl.id === 'ytc-modal-tag-search-input' ||
      activeEl.id === 'ytc-modal-notif-kw-input' ||
      activeEl.id.startsWith('ytc-modal-ai-') ||
      activeEl.id.startsWith('ytc-modal-profile-'))
  ) {
    return;
  }

  const prevScrollTop = body.scrollTop;
  const ctx: SettingsTabContext = {
    settings: latestSettings,
    updateSettings: (patch) => latestUpdateCallback?.(patch),
    rerender: () => renderModalContent(),
  };

  body.innerHTML = '';
  if (activeTab === 'general') {
    body.appendChild(
      buildFeedDisplayTab(ctx, {
        playlists: userPlaylistsCache,
        playlistsLoading: userPlaylistsLoading,
        playlistsError: userPlaylistsError,
        onReloadPlaylists: (force) => void loadUserPlaylistsForModal(force),
      }),
    );
  } else if (activeTab === 'channels') {
    body.appendChild(buildChannelsNotifTab(ctx));
  } else if (activeTab === 'player') {
    body.appendChild(
      buildPlayerTab(ctx, {
        playlists: userPlaylistsCache,
        playlistsLoading: userPlaylistsLoading,
      }),
    );
  } else if (activeTab === 'tags') {
    body.appendChild(buildTagsStatsTab(ctx));
  } else {
    body.appendChild(
      buildDriveSyncTab({
        snapshot: syncSnapshot,
        busy,
        notice,
        clientIdDraft,
        clientSecretDraft,
        onChangeClientId: (val) => {
          clientIdDraft = val;
          clientIdDirty = true;
        },
        onChangeClientSecret: (val) => {
          clientSecretDraft = val;
          clientSecretDirty = true;
        },
        onRunAction: runSyncAction,
        onSetNotice: (next) => {
          notice = next;
          renderModalContent();
        },
      }),
    );
  }

  body.scrollTop = prevScrollTop;
}

/**
 * 設定モーダルを閉じる
 */
export function closeSettingsModal(): void {
  if (modalBackdrop) {
    modalBackdrop.remove();
    modalBackdrop = null;
  }
  if (unsubDriveState) {
    unsubDriveState();
    unsubDriveState = null;
  }
  if (keydownHandler) {
    document.removeEventListener('keydown', keydownHandler, true);
    keydownHandler = null;
  }
  notice = null;
  clientSecretDirty = false;
}

/**
 * 設定モーダルを画面中央に開く
 */
export function openSettingsModal(initialTab: LegacySettingsTab = 'general'): void {
  activeTab = normalizeTab(initialTab);
  notice = null;

  if (modalBackdrop && modalBackdrop.isConnected) {
    renderModalContent();
    if (activeTab === 'drive') void fetchSyncSnapshot();
    if (activeTab === 'general' || activeTab === 'player') void loadUserPlaylistsForModal(false);
    return;
  }

  const backdrop = document.createElement('div');
  backdrop.id = SETTINGS_MODAL_ID;
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeSettingsModal();
  });

  const dialog = el('div', 'ytc-modal-dialog');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', 'KubeDeck 設定');

  const header = el('div', 'ytc-modal-header');
  const titleWrap = el('div');
  titleWrap.append(
    el('h2', 'ytc-modal-title', 'KubeDeck 設定'),
    el('p', 'ytc-modal-subtitle', '表示・チャンネル・プレイヤー・同期を一元管理'),
  );
  const closeBtn = el('button', 'ytc-modal-close-btn', '×');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', '設定を閉じる');
  closeBtn.addEventListener('click', () => closeSettingsModal());
  header.append(titleWrap, closeBtn);

  const tabBar = el('div', 'ytc-modal-tabs');
  tabBar.setAttribute('role', 'tablist');

  for (const tab of TABS) {
    const btn = el('button', 'ytc-modal-tab-btn', tab.label);
    btn.type = 'button';
    btn.dataset.ytcSettingsTab = tab.id;
    btn.setAttribute('role', 'tab');
    btn.addEventListener('click', () => {
      activeTab = tab.id;
      notice = null;
      renderModalContent();
      if (tab.id === 'drive') void fetchSyncSnapshot();
      if (tab.id === 'general' || tab.id === 'player') void loadUserPlaylistsForModal(false);
    });
    tabBar.appendChild(btn);
  }

  const body = el('div', 'ytc-modal-body');
  dialog.append(header, tabBar, body);
  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);
  modalBackdrop = backdrop;

  keydownHandler = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeSettingsModal();
    }
  };
  document.addEventListener('keydown', keydownHandler, true);

  unsubDriveState = subscribeDriveSyncState((nextState) => {
    if (syncSnapshot) {
      syncSnapshot = { ...syncSnapshot, state: nextState };
      if (!clientIdDirty) clientIdDraft = nextState.customClientId;
      if (!clientSecretDirty) clientSecretDraft = nextState.customClientSecret;
      if (activeTab === 'drive') renderModalContent();
    }
  });

  renderModalContent();
  void fetchSyncSnapshot();
  if (activeTab === 'general' || activeTab === 'player') {
    void loadUserPlaylistsForModal(false);
  }
}

/**
 * 最新のローカル設定・更新コールバックをモーダルに同期する
 */
export function syncSettingsModalState(
  settings: ExtensionSettings,
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  latestSettings = settings;
  latestUpdateCallback = onUpdateSettings;
  if (syncSnapshot) {
    syncSnapshot = { ...syncSnapshot, settings };
  }
  if (modalBackdrop && modalBackdrop.isConnected) {
    renderModalContent();
  }
}
