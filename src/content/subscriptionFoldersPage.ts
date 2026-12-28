import { ensureSubscriptionsHubCss } from './lazyStyles';
import {
  applyPresetSubscriptionFolders,
  PRESET_SUBSCRIPTION_FOLDERS_VERSION,
} from '../shared/defaultSubscriptionFolders';
import { PRESET_CHANNEL_NAMES } from '../shared/presetFolderChannels';
import {
  ExtensionSettings,
  SubscriptionFolder,
  SubscriptionFolderSettings,
} from '../shared/types';
import { openAiFolderSuggestModal } from './aiFolderSuggestModal';
import { renderChannelAuditView } from './channelAuditView';
import {
  CUSTOM_VIEW_RESTORE_EVENT,
  CustomViewHistoryState,
  pushCustomViewHistory,
} from './customViewHistory';
import { closePlaylistDeck } from './playlistDeck';
import { closeSettingsModal } from './settingsModal';
import { SubscriptionChannelPreviewController } from './subscriptionChannelPreview';
import { closeFullSidebarToMini } from './subscriptionSidebarTree';
import {
  loadSubscribedChannels,
  SubscribedChannelItem,
} from './subscriptionsFetcher';

const SUB_FOLDERS_PAGE_ID = 'ytc-sub-folders-page';
let folderPageViewMode: 'folders' | 'audit' = 'folders';

const CHEVRON_DOWN_SVG = `
  <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
    <path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z"/>
  </svg>
`;

const DRAG_HANDLE_SVG = `
  <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
    <circle cx="9" cy="6" r="1.5"/>
    <circle cx="15" cy="6" r="1.5"/>
    <circle cx="9" cy="12" r="1.5"/>
    <circle cx="15" cy="12" r="1.5"/>
    <circle cx="9" cy="18" r="1.5"/>
    <circle cx="15" cy="18" r="1.5"/>
  </svg>
`;

const FOLDER_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
  </svg>
`;

const ALL_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="7" height="7" rx="1.5"/>
    <rect x="14" y="3" width="7" height="7" rx="1.5"/>
    <rect x="3" y="14" width="7" height="7" rx="1.5"/>
    <rect x="14" y="14" width="7" height="7" rx="1.5"/>
  </svg>
`;

const INBOX_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M22 12h-6l-2 3h-4l-2-3H2"/>
    <path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>
  </svg>
`;

const PLUS_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
    <path d="M12 5v14M5 12h14"/>
  </svg>
`;

const EDIT_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 20h9"/>
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>
  </svg>
`;

const TRASH_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 6h18"/>
    <path d="M8 6V4h8v2"/>
    <path d="M19 6l-1 14H6L5 6"/>
  </svg>
`;

const BELL_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/>
    <path d="M13.73 21a2 2 0 0 1-3.46 0"/>
  </svg>
`;

type DragPayload =
  | { kind: 'folder'; folderId: string }
  | { kind: 'channel'; channelKey: string }
  | null;

type SelectedView =
  | { kind: 'all' }
  | { kind: 'unassigned' }
  | { kind: 'folder'; folderId: string };

let pageOpen = false;
let latestSettings: ExtensionSettings | null = null;
let latestUpdateCallback: ((patch: Partial<ExtensionSettings>) => void) | null = null;
let hookListenerAttached = false;

let channelsCache: SubscribedChannelItem[] = [];
let syncing = false;
let syncMessage: { kind: 'success' | 'error'; text: string } | null = null;
let searchQuery = '';
let newFolderDraft = '';
let createPopoverOutsideHandler: ((e: MouseEvent) => void) | null = null;
let lastRenderKey = '';
let lastRenderedViewKey = '';
let lastRenderedFoldersRef: SubscriptionFolder[] | null = null;
let lastRenderedNotifiedRef: string[] | null = null;
let searchDebounceTimer: number | null = null;
let activeDrag: DragPayload = null;
let selectedView: SelectedView = { kind: 'unassigned' };

const channelPreview = new SubscriptionChannelPreviewController();
channelPreview.setOnClose(() => {
  document
    .querySelectorAll('#ytc-sub-folders-page .ytc-sf-channel-card.is-preview-selected')
    .forEach((el) => el.classList.remove('is-preview-selected'));
});

/**
 * 保留中の検索デバウンスタイマーを解除する
 */
function clearSearchDebounceTimer(): void {
  if (searchDebounceTimer !== null) {
    window.clearTimeout(searchDebounceTimer);
    searchDebounceTimer = null;
  }
}

/**
 * 再描画の要否判定キーを軽量に生成する（巨大配列の JSON.stringify を避ける）
 */
function buildRenderKey(settings: ExtensionSettings): string {
  const sf = settings.subscriptionFolders;
  const viewKey =
    selectedView.kind === 'folder' ? `folder:${selectedView.folderId}` : selectedView.kind;
  return [
    viewKey,
    sf.folders.length,
    sf.autoSyncWithYouTube ? 1 : 0,
    sf.removeUnsubscribedOnSync ? 1 : 0,
    sf.lastSyncedAt ?? 0,
    settings.customNotifications.channelKeys.length,
    channelsCache.length,
    syncing ? 1 : 0,
    syncMessage?.kind ?? '',
    syncMessage?.text ?? '',
  ].join('::');
}

/**
 * 前回描画結果と同じ状態で再描画をスキップできるか判定する
 */
function shouldSkipRender(settings: ExtensionSettings): boolean {
  return (
    lastRenderedFoldersRef === settings.subscriptionFolders.folders &&
    lastRenderedNotifiedRef === settings.customNotifications.channelKeys &&
    buildRenderKey(settings) === lastRenderKey
  );
}

/**
 * チャンネル href を比較・保存用の正規化キーに変換する
 */
function normalizeChannelKey(href: string): string {
  return href.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
}

/**
 * チャンネルの保存・照合用の優先キー（channelId がある場合は /channel/<id>）を返す
 */
function getPreferredChannelKey(ch: SubscribedChannelItem): string {
  if (ch.channelId) {
    return `/channel/${ch.channelId.toLowerCase()}`;
  }
  return normalizeChannelKey(ch.href);
}

/**
 * チャンネルが持つすべての照合用キー（href 正規化 + /channel/<id>）を返す
 */
function getChannelLookupKeys(ch: SubscribedChannelItem): string[] {
  const keys: string[] = [];
  if (ch.channelId) {
    keys.push(`/channel/${ch.channelId.toLowerCase()}`);
  }
  const hrefKey = normalizeChannelKey(ch.href);
  if (hrefKey && !keys.includes(hrefKey)) {
    keys.push(hrefKey);
  }
  return keys;
}

/**
 * チャンネルの表示名を取得する（未同期時はプリセット名をフォールバック）
 */
function getChannelDisplayName(
  channelKey: string,
  channel?: SubscribedChannelItem,
): string {
  return channel?.title ?? PRESET_CHANNEL_NAMES[channelKey] ?? channelKey;
}

/**
 * フォルダ設定を部分更新して保存する
 */
function updateFolderSettings(patch: Partial<SubscriptionFolderSettings>): void {
  if (!latestSettings || !latestUpdateCallback) return;
  latestUpdateCallback({
    subscriptionFolders: {
      ...latestSettings.subscriptionFolders,
      ...patch,
    },
  });
}

/**
 * フォルダIDを生成する
 */
function createFolderId(): string {
  return `sf_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * 新規フォルダ作成ポップオーバーの外クリックリスナーを解除する
 */
function detachCreatePopoverOutsideListener(): void {
  if (createPopoverOutsideHandler) {
    document.removeEventListener('mousedown', createPopoverOutsideHandler, true);
    createPopoverOutsideHandler = null;
  }
}

/**
 * ドロップハイライトとドラッグ中クラスをすべて解除する
 */
function clearDropHighlights(): void {
  const page = document.getElementById(SUB_FOLDERS_PAGE_ID);
  if (!page) return;
  page
    .querySelectorAll('.is-drop-inside, .is-drop-before, .is-drop-after, .is-drop-target, .is-dragging')
    .forEach((el) => {
      el.classList.remove(
        'is-drop-inside',
        'is-drop-before',
        'is-drop-after',
        'is-drop-target',
        'is-dragging',
      );
    });
  page.classList.remove('is-dragging-folder', 'is-dragging-channel');
}

/**
 * targetId が ancestorId の子孫フォルダ（または同一）かを判定する（循環参照防止）
 */
function isSameOrDescendant(
  folders: SubscriptionFolder[],
  ancestorId: string,
  targetId: string | null,
): boolean {
  if (!targetId) return false;
  if (ancestorId === targetId) return true;
  const byId = new Map(folders.map((f) => [f.id, f]));
  const visited = new Set<string>();
  let cursor: string | null = targetId;
  while (cursor) {
    if (cursor === ancestorId) return true;
    if (visited.has(cursor)) return false;
    visited.add(cursor);
    cursor = byId.get(cursor)?.parentId ?? null;
  }
  return false;
}

/**
 * 指定フォルダのパンくずリスト（ルート → 現在）を返す
 */
function getFolderBreadcrumbs(
  folders: SubscriptionFolder[],
  folderId: string,
): SubscriptionFolder[] {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const chain: SubscriptionFolder[] = [];
  const visited = new Set<string>();
  let cursor: string | null = folderId;
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const f = byId.get(cursor);
    if (!f) break;
    chain.unshift(f);
    cursor = f.parentId ?? null;
  }
  return chain;
}

/**
 * 全フォルダの配下合計チャンネル数（子孫含む）を1パスで算出する
 */
function buildFolderTotalCountMap(folders: SubscriptionFolder[]): Map<string, number> {
  const byParent = new Map<string | null, SubscriptionFolder[]>();
  const byId = new Map<string, SubscriptionFolder>();
  for (const f of folders) {
    byId.set(f.id, f);
    const pid = f.parentId ?? null;
    const list = byParent.get(pid) ?? [];
    list.push(f);
    byParent.set(pid, list);
  }
  const memo = new Map<string, number>();
  const visiting = new Set<string>();
  const calc = (id: string): number => {
    const cached = memo.get(id);
    if (cached !== undefined) return cached;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    let total = byId.get(id)?.channelKeys.length ?? 0;
    for (const child of byParent.get(id) ?? []) {
      total += calc(child.id);
    }
    visiting.delete(id);
    memo.set(id, total);
    return total;
  };
  for (const f of folders) {
    calc(f.id);
  }
  return memo;
}

/**
 * フォルダを移動する（子フォルダ化・ルート戻し・順序変更）
 */
function moveFolder(
  folderId: string,
  targetParentId: string | null,
  beforeFolderId?: string,
  afterFolderId?: string,
): void {
  if (!latestSettings) return;
  const folders = latestSettings.subscriptionFolders.folders;
  const moving = folders.find((f) => f.id === folderId);
  if (!moving) return;

  if (isSameOrDescendant(folders, folderId, targetParentId)) return;
  if (beforeFolderId === folderId) return;
  if (afterFolderId === folderId) return;

  const updatedMoving: SubscriptionFolder = {
    ...moving,
    parentId: targetParentId,
  };
  const rest = folders.filter((f) => f.id !== folderId);

  if (beforeFolderId) {
    const insertIdx = rest.findIndex((f) => f.id === beforeFolderId);
    if (insertIdx >= 0) {
      rest.splice(insertIdx, 0, updatedMoving);
      updateFolderSettings({ folders: rest });
      return;
    }
  }

  if (afterFolderId) {
    const insertIdx = rest.findIndex((f) => f.id === afterFolderId);
    if (insertIdx >= 0) {
      rest.splice(insertIdx + 1, 0, updatedMoving);
      updateFolderSettings({ folders: rest });
      return;
    }
  }

  rest.push(updatedMoving);
  updateFolderSettings({ folders: rest });
}

/**
 * 指定チャンネルをフォルダへ移動・並び替えする（targetFolderId が null なら未分類へ戻す）
 */
function moveChannel(
  channelKey: string,
  targetFolderId: string | null,
  beforeChannelKey?: string,
): void {
  if (!latestSettings) return;
  if (beforeChannelKey === channelKey) return;

  const nextFolders = latestSettings.subscriptionFolders.folders.map((folder) => {
    const filtered = folder.channelKeys.filter((k) => k !== channelKey);
    if (folder.id !== targetFolderId) {
      return {
        ...folder,
        channelKeys: filtered,
      };
    }

    if (beforeChannelKey) {
      const idx = filtered.indexOf(beforeChannelKey);
      if (idx >= 0) {
        filtered.splice(idx, 0, channelKey);
        return { ...folder, channelKeys: filtered };
      }
    }
    return {
      ...folder,
      channelKeys: [...filtered, channelKey],
    };
  });

  updateFolderSettings({ folders: nextFolders });
}

/**
 * 左サイドバーの「登録チャンネル」ボタンのアクティブ状態を更新する
 */
function updateSubSidebarActiveState(): void {
  document
    .querySelectorAll<HTMLElement>(
      'ytd-mini-guide-renderer .ytc-mini-sidebar-subs-entry',
    )
    .forEach((entry) => {
      entry.classList.toggle('ytc-sidebar-active', pageOpen);
      entry.setAttribute('aria-current', pageOpen ? 'page' : 'false');
    });
}

/**
 * ytd-page-manager 配下にページコンテナを確保する
 */
function ensurePageContainer(): HTMLElement | null {
  let page = document.getElementById(SUB_FOLDERS_PAGE_ID);
  if (page) return page;

  const pageManager = document.querySelector<HTMLElement>('ytd-page-manager');
  if (!pageManager) return null;

  page = document.createElement('div');
  page.id = SUB_FOLDERS_PAGE_ID;
  pageManager.appendChild(page);
  return page;
}

/**
 * YouTube の登録チャンネル全件と同期し、フォルダから登録解除済みの削除（設定時）を行う
 */
async function syncWithYouTubeSubscriptions(force = true): Promise<void> {
  if (syncing || !latestSettings) return;
  syncing = true;
  syncMessage = null;
  renderPage();

  try {
    const prevKeySet = new Set<string>();
    for (const c of channelsCache) {
      for (const k of getChannelLookupKeys(c)) prevKeySet.add(k);
    }
    const hadPrevCache = channelsCache.length > 0;

    const latestChannels = await loadSubscribedChannels(force);
    if (latestChannels.length === 0) {
      syncMessage = {
        kind: 'error',
        text: 'YouTube から登録チャンネルを取得できませんでした（安全のためフォルダ内容は変更していません）。',
      };
      return;
    }

    channelsCache = latestChannels;
    const ytKeySet = new Set<string>();
    const ytPreferredKeys = new Set<string>();
    for (const c of latestChannels) {
      ytPreferredKeys.add(getPreferredChannelKey(c));
      for (const k of getChannelLookupKeys(c)) ytKeySet.add(k);
    }

    const sf = latestSettings.subscriptionFolders;
    let removedCount = 0;
    const nextFolders = sf.folders.map((folder) => {
      const kept: string[] = [];
      for (const key of folder.channelKeys) {
        if (ytKeySet.has(key)) {
          kept.push(key);
        } else if (sf.removeUnsubscribedOnSync) {
          removedCount++;
        } else {
          kept.push(key);
        }
      }
      return {
        ...folder,
        channelKeys: kept,
      };
    });

    let addedCount = 0;
    if (hadPrevCache) {
      for (const key of ytPreferredKeys) {
        if (!prevKeySet.has(key)) addedCount++;
      }
    }

    updateFolderSettings({
      folders: nextFolders,
      lastSyncedAt: Date.now(),
    });

    const parts = [`YouTube と同期しました（全 ${latestChannels.length} チャンネル）`];
    if (hadPrevCache && addedCount > 0) parts.push(`新規 ${addedCount} 件`);
    if (removedCount > 0) parts.push(`登録解除 ${removedCount} 件をフォルダから削除`);
    syncMessage = { kind: 'success', text: parts.join(' / ') };
  } catch (err) {
    syncMessage = {
      kind: 'error',
      text: err instanceof Error ? err.message : 'YouTube との同期に失敗しました。',
    };
  } finally {
    syncing = false;
    renderPage();
  }
}

/**
 * 左ペインのフォルダツリーノードを再帰構築する
 */
function createTreeFolderNode(
  folder: SubscriptionFolder,
  allFolders: SubscriptionFolder[],
  folderTotalCountMap: ReadonlyMap<string, number>,
): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.className = `ytc-sf-tree-node${folder.collapsed ? ' is-collapsed' : ''}`;
  wrapper.dataset.folderId = folder.id;

  const childFolders = allFolders.filter((f) => (f.parentId ?? null) === folder.id);
  const isActive =
    selectedView.kind === 'folder' && selectedView.folderId === folder.id;

  const row = document.createElement('div');
  row.className = `ytc-sf-tree-row${isActive ? ' is-active' : ''}`;
  row.draggable = true;
  row.dataset.folderId = folder.id;

  row.addEventListener('dragstart', (e) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button')) {
      e.preventDefault();
      return;
    }
    e.stopPropagation();
    activeDrag = { kind: 'folder', folderId: folder.id };
    row.classList.add('is-dragging');
    document.getElementById(SUB_FOLDERS_PAGE_ID)?.classList.add('is-dragging-folder');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', `folder:${folder.id}`);
    }
  });

  row.addEventListener('dragend', () => {
    activeDrag = null;
    clearDropHighlights();
  });

  row.addEventListener('dragover', (e) => {
    if (!activeDrag) return;
    if (
      activeDrag.kind === 'folder' &&
      isSameOrDescendant(allFolders, activeDrag.folderId, folder.id)
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    row.classList.remove('is-drop-before', 'is-drop-after', 'is-drop-inside');

    if (activeDrag.kind === 'folder') {
      const rect = row.getBoundingClientRect();
      const ratio = rect.height > 0 ? (e.clientY - rect.top) / rect.height : 0.5;
      if (ratio < 0.25) {
        row.classList.add('is-drop-before');
      } else if (ratio > 0.75) {
        row.classList.add('is-drop-after');
      } else {
        row.classList.add('is-drop-inside');
      }
    } else {
      row.classList.add('is-drop-inside');
    }
  });

  row.addEventListener('dragleave', () => {
    row.classList.remove('is-drop-before', 'is-drop-after', 'is-drop-inside');
  });

  row.addEventListener('drop', (e) => {
    if (!activeDrag) return;
    if (
      activeDrag.kind === 'folder' &&
      isSameOrDescendant(allFolders, activeDrag.folderId, folder.id)
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();

    const dropBefore = row.classList.contains('is-drop-before');
    const dropAfter = row.classList.contains('is-drop-after');
    const drag = activeDrag;
    activeDrag = null;
    clearDropHighlights();

    if (drag.kind === 'channel') {
      moveChannel(drag.channelKey, folder.id);
    } else if (dropBefore) {
      moveFolder(drag.folderId, folder.parentId ?? null, folder.id);
    } else if (dropAfter) {
      moveFolder(drag.folderId, folder.parentId ?? null, undefined, folder.id);
    } else {
      moveFolder(drag.folderId, folder.id);
    }
  });

  row.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    selectedView = { kind: 'folder', folderId: folder.id };
    renderPage();
  });

  // 開閉シェブロン（子フォルダがある時のみ表示・CSSクラスで0ms即時開閉）
  const chevronBtn = document.createElement('button');
  chevronBtn.type = 'button';
  chevronBtn.className = `ytc-sf-tree-chevron${childFolders.length === 0 ? ' is-leaf' : ''}`;
  chevronBtn.setAttribute('aria-expanded', folder.collapsed ? 'false' : 'true');
  chevronBtn.setAttribute('aria-label', folder.collapsed ? '展開' : '折りたたむ');
  chevronBtn.innerHTML = CHEVRON_DOWN_SVG;
  chevronBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (childFolders.length === 0 || !latestSettings) return;
    const nextCollapsed = !wrapper.classList.contains('is-collapsed');
    // 1. まずDOMクラスだけを即座に切り替える（0msレスポンス）
    wrapper.classList.toggle('is-collapsed', nextCollapsed);
    chevronBtn.setAttribute('aria-expanded', nextCollapsed ? 'false' : 'true');
    chevronBtn.setAttribute('aria-label', nextCollapsed ? '展開' : '折りたたむ');

    // 2. 次回の不要な全再描画を抑止するため、先に latestSettings と lastRenderKey を更新
    const nextFolders = latestSettings.subscriptionFolders.folders.map((f) =>
      f.id === folder.id ? { ...f, collapsed: nextCollapsed } : f,
    );
    latestSettings = {
      ...latestSettings,
      subscriptionFolders: {
        ...latestSettings.subscriptionFolders,
        folders: nextFolders,
      },
    };
    lastRenderedFoldersRef = nextFolders;
    lastRenderKey = buildRenderKey(latestSettings);

    // 3. ストレージ保存と同期予約は次ティックで非同期に実行し、UI描画をブロックしない
    window.setTimeout(() => {
      updateFolderSettings({ folders: nextFolders });
    }, 0);
  });

  const iconSpan = document.createElement('span');
  iconSpan.className = 'ytc-sf-tree-icon';
  iconSpan.innerHTML = FOLDER_ICON_SVG;

  const label = document.createElement('span');
  label.className = 'ytc-sf-tree-label';
  label.textContent = folder.name;
  label.title = folder.name;

  const totalCount = folderTotalCountMap.get(folder.id) ?? 0;
  const count = document.createElement('span');
  count.className = 'ytc-sf-tree-count';
  count.textContent = String(totalCount);

  // ホバー時のみ表示するアイコンアクション
  const actions = document.createElement('div');
  actions.className = 'ytc-sf-tree-actions';

  const addChildBtn = document.createElement('button');
  addChildBtn.type = 'button';
  addChildBtn.className = 'ytc-sf-icon-btn';
  addChildBtn.title = `「${folder.name}」に子フォルダを追加`;
  addChildBtn.innerHTML = PLUS_ICON_SVG;
  addChildBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const childName = window
      .prompt(`「${folder.name}」の中に作成する子フォルダ名を入力してください`)
      ?.trim();
    if (!childName) return;
    const childFolder: SubscriptionFolder = {
      id: createFolderId(),
      name: childName,
      parentId: folder.id,
      channelKeys: [],
      collapsed: false,
    };
    const nextFolders = allFolders.map((f) =>
      f.id === folder.id ? { ...f, collapsed: false } : f,
    );
    updateFolderSettings({ folders: [...nextFolders, childFolder] });
  });

  const renameBtn = document.createElement('button');
  renameBtn.type = 'button';
  renameBtn.className = 'ytc-sf-icon-btn';
  renameBtn.title = '名前変更';
  renameBtn.innerHTML = EDIT_ICON_SVG;
  renameBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const nextName = window.prompt('新しいフォルダ名を入力してください', folder.name)?.trim();
    if (!nextName || nextName === folder.name) return;
    const nextFolders = allFolders.map((f) =>
      f.id === folder.id ? { ...f, name: nextName } : f,
    );
    updateFolderSettings({ folders: nextFolders });
  });

  const deleteBtn = document.createElement('button');
  deleteBtn.type = 'button';
  deleteBtn.className = 'ytc-sf-icon-btn is-danger';
  deleteBtn.title = '削除';
  deleteBtn.innerHTML = TRASH_ICON_SVG;
  deleteBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (
      !window.confirm(
        `フォルダ「${folder.name}」を削除しますか？（子フォルダは親階層へ移動し、チャンネルは未分類に戻ります）`,
      )
    ) {
      return;
    }
    const nextFolders = allFolders
      .filter((f) => f.id !== folder.id)
      .map((f) =>
        f.parentId === folder.id ? { ...f, parentId: folder.parentId ?? null } : f,
      );
    if (selectedView.kind === 'folder' && selectedView.folderId === folder.id) {
      selectedView = folder.parentId
        ? { kind: 'folder', folderId: folder.parentId }
        : { kind: 'unassigned' };
    }
    updateFolderSettings({ folders: nextFolders });
  });

  actions.append(addChildBtn, renameBtn, deleteBtn);
  row.append(chevronBtn, iconSpan, label, count, actions);
  wrapper.appendChild(row);

  if (childFolders.length > 0) {
    const childrenWrap = document.createElement('div');
    childrenWrap.className = 'ytc-sf-tree-children';
    for (const child of childFolders) {
      childrenWrap.appendChild(createTreeFolderNode(child, allFolders, folderTotalCountMap));
    }
    wrapper.appendChild(childrenWrap);
  }

  return wrapper;
}

/**
 * チャンネルの通知設定がONかどうかを判定する（/channel/<id> と正規化 href の両キーで確認）
 */
function isChannelNotified(
  channelKey: string,
  channel: SubscribedChannelItem | undefined,
  notifiedSet: ReadonlySet<string>,
): boolean {
  if (notifiedSet.has(channelKey)) return true;
  if (channel) {
    for (const k of getChannelLookupKeys(channel)) {
      if (notifiedSet.has(k)) return true;
    }
  }
  return false;
}

/**
 * チャンネルの通知設定をON/OFF切り替えて即時状態を更新し、保存を非同期実行する
 */
function toggleChannelNotification(
  channelKey: string,
  channel: SubscribedChannelItem | undefined,
): boolean | null {
  if (!latestSettings || !latestUpdateCallback) return null;
  const cn = latestSettings.customNotifications;
  const currentSet = new Set(cn.channelKeys);
  const allKeys = new Set<string>([channelKey]);
  if (channel) {
    for (const k of getChannelLookupKeys(channel)) {
      allKeys.add(k);
    }
  }

  const isOn = Array.from(allKeys).some((k) => currentSet.has(k));
  const nextIsOn = !isOn;
  let nextKeys: string[];
  if (isOn) {
    nextKeys = cn.channelKeys.filter((k) => !allKeys.has(k));
  } else {
    const preferredKey = channel ? getPreferredChannelKey(channel) : channelKey;
    nextKeys = currentSet.has(preferredKey) ? cn.channelKeys : [...cn.channelKeys, preferredKey];
  }

  const nextCn = {
    ...cn,
    channelKeys: nextKeys,
  };
  latestSettings = {
    ...latestSettings,
    customNotifications: nextCn,
  };
  lastRenderedNotifiedRef = nextKeys;
  lastRenderKey = buildRenderKey(latestSettings);

  window.setTimeout(() => {
    latestUpdateCallback?.({
      customNotifications: nextCn,
    });
  }, 0);

  return nextIsOn;
}

/**
 * 右ペインのチャンネルカードを構築する（左ペインのフォルダへドラッグ可能）
 */
function createChannelCard(
  channelKey: string,
  channel: SubscribedChannelItem | undefined,
  currentFolderId: string | null,
  allowReorderInFolder: boolean,
  notifiedSet: ReadonlySet<string>,
): HTMLElement {
  const card = document.createElement('div');
  card.className = 'ytc-sf-channel-card';
  if (channelPreview.getSelectedChannelKey() === channelKey) {
    card.classList.add('is-preview-selected');
  }
  card.draggable = true;
  card.dataset.channelKey = channelKey;

  card.addEventListener('dragstart', (e) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, select, input')) {
      e.preventDefault();
      return;
    }
    e.stopPropagation();
    activeDrag = { kind: 'channel', channelKey };
    card.classList.add('is-dragging');
    document.getElementById(SUB_FOLDERS_PAGE_ID)?.classList.add('is-dragging-channel');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', `channel:${channelKey}`);
    }
  });

  card.addEventListener('dragend', () => {
    activeDrag = null;
    clearDropHighlights();
  });

  if (allowReorderInFolder && currentFolderId) {
    card.addEventListener('dragover', (e) => {
      if (!activeDrag || activeDrag.kind !== 'channel') return;
      if (activeDrag.channelKey === channelKey) return;
      e.preventDefault();
      e.stopPropagation();
      card.classList.add('is-drop-before');
    });
    card.addEventListener('dragleave', () => {
      card.classList.remove('is-drop-before');
    });
    card.addEventListener('drop', (e) => {
      if (!activeDrag || activeDrag.kind !== 'channel') return;
      e.preventDefault();
      e.stopPropagation();
      const srcKey = activeDrag.channelKey;
      activeDrag = null;
      clearDropHighlights();
      moveChannel(srcKey, currentFolderId, channelKey);
    });
  }

  const handle = document.createElement('span');
  handle.className = 'ytc-sf-drag-handle';
  handle.title = '左のフォルダへドラッグして移動';
  handle.innerHTML = DRAG_HANDLE_SVG;

  const info = document.createElement('div');
  info.className = 'ytc-sf-channel-info';

  const displayName = getChannelDisplayName(channelKey, channel);
  const channelHref = channel?.href ?? channelKey;

  if (channel?.avatarUrl) {
    const img = document.createElement('img');
    img.className = 'ytc-sf-avatar';
    img.src = channel.avatarUrl;
    img.alt = '';
    img.loading = 'lazy';
    img.draggable = false;
    info.appendChild(img);
  } else {
    const fallback = document.createElement('span');
    fallback.className = 'ytc-sf-avatar-fallback';
    fallback.textContent = displayName.slice(0, 1).toUpperCase();
    info.appendChild(fallback);
  }

  const textWrap = document.createElement('div');
  textWrap.className = 'ytc-sf-channel-text';
  const name = document.createElement('a');
  name.className = 'ytc-sf-channel-name';
  name.href = channelHref;
  name.draggable = false;
  name.textContent = displayName;
  name.title = displayName;
  textWrap.appendChild(name);

  if (!channel) {
    const badge = document.createElement('span');
    badge.className = 'ytc-sf-unsub-badge';
    badge.textContent = PRESET_CHANNEL_NAMES[channelKey] ? '未同期' : '登録解除済み';
    textWrap.appendChild(badge);
  }
  info.appendChild(textWrap);

  // チャンネル名やコントロール以外のカード枠をクリックしたら右側プレビューメニューを開く
  card.addEventListener('click', (e) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest('a.ytc-sf-channel-name, button, select, option, input')) {
      return;
    }
    const grid = card.closest('.ytc-sf-channel-grid');
    if (grid) {
      grid
        .querySelectorAll('.ytc-sf-channel-card.is-preview-selected')
        .forEach((el) => el.classList.remove('is-preview-selected'));
    }
    card.classList.add('is-preview-selected');
    channelPreview.open({
      channelKey,
      displayName,
      href: channelHref,
      avatarUrl: channel?.avatarUrl,
    });
  });

  const controls = document.createElement('div');
  controls.className = 'ytc-sf-channel-controls';

  const notified = isChannelNotified(channelKey, channel, notifiedSet);
  const notifyBtn = document.createElement('button');
  notifyBtn.type = 'button';
  notifyBtn.className = `ytc-sf-notify-btn${notified ? ' is-active' : ''}`;
  notifyBtn.title = notified
    ? 'カスタム通知ON（クリックで解除）'
    : 'カスタム通知に追加（新着を通知に表示）';
  notifyBtn.setAttribute('aria-pressed', notified ? 'true' : 'false');
  notifyBtn.innerHTML = BELL_ICON_SVG;
  notifyBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const nextIsOn = toggleChannelNotification(channelKey, channel);
    if (nextIsOn === null) return;
    notifyBtn.classList.toggle('is-active', nextIsOn);
    notifyBtn.setAttribute('aria-pressed', nextIsOn ? 'true' : 'false');
    notifyBtn.title = nextIsOn
      ? 'カスタム通知ON（クリックで解除）'
      : 'カスタム通知に追加（新着を通知に表示）';
  });
  controls.appendChild(notifyBtn);

  if (currentFolderId) {
    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'ytc-sf-icon-btn is-danger';
    removeBtn.title = 'フォルダから外す（未分類へ戻す）';
    removeBtn.innerHTML = TRASH_ICON_SVG;
    removeBtn.addEventListener('click', () => {
      moveChannel(channelKey, null);
    });
    controls.appendChild(removeBtn);
  }

  card.append(handle, info, controls);
  return card;
}

/**
 * 2ペイン・ワークスペース全体を描画する
 */
function renderPage(): void {
  if (!pageOpen || !latestSettings) return;
  const page = ensurePageContainer();
  if (!page) return;

  const activeEl = document.activeElement as HTMLElement | null;
  if (
    activeEl &&
    page.contains(activeEl) &&
    (activeEl.id === 'ytc-sf-search-input' || activeEl.id === 'ytc-sf-new-folder-input')
  ) {
    return;
  }

  const sf = latestSettings.subscriptionFolders;

  // 選択中フォルダが存在しなくなっていたら未分類へフォールバック
  if (
    selectedView.kind === 'folder' &&
    !sf.folders.some((f) => f.id === (selectedView as { kind: 'folder'; folderId: string }).folderId)
  ) {
    selectedView = { kind: 'unassigned' };
  }

  clearSearchDebounceTimer();
  detachCreatePopoverOutsideListener();
  const prevTreeScrollTop = page.querySelector<HTMLElement>('.ytc-sf-tree')?.scrollTop ?? 0;
  const prevGridScrollTop = page.querySelector<HTMLElement>('.ytc-sf-channel-grid')?.scrollTop ?? 0;
  const prevMainScrollTop = page.querySelector<HTMLElement>('.ytc-sf-main')?.scrollTop ?? 0;
  const prevPreviewScrollTop =
    page.querySelector<HTMLElement>('.ytc-sf-preview-panel')?.scrollTop ?? 0;
  const currentViewKey =
    selectedView.kind === 'folder' ? `folder:${selectedView.folderId}` : selectedView.kind;
  const isSameView = lastRenderedViewKey === currentViewKey;

  lastRenderedViewKey = currentViewKey;
  lastRenderedFoldersRef = sf.folders;
  lastRenderedNotifiedRef = latestSettings.customNotifications.channelKeys;
  lastRenderKey = buildRenderKey(latestSettings);

  const channelByKey = new Map<string, SubscribedChannelItem>();
  for (const ch of channelsCache) {
    for (const k of getChannelLookupKeys(ch)) {
      channelByKey.set(k, ch);
    }
  }

  const assignedKeys = new Set<string>();
  const channelKeyToFolderId = new Map<string, string>();
  for (const f of sf.folders) {
    for (const k of f.channelKeys) {
      assignedKeys.add(k);
      if (!channelKeyToFolderId.has(k)) {
        channelKeyToFolderId.set(k, f.id);
      }
    }
  }
  const folderTotalCountMap = buildFolderTotalCountMap(sf.folders);

  const unassignedChannels = channelsCache.filter(
    (ch) => !getChannelLookupKeys(ch).some((k) => assignedKeys.has(k)),
  );

  page.innerHTML = '';

  // 1. コンパクトなトップバー
  const topbar = document.createElement('header');
  topbar.className = 'ytc-sf-topbar';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'ytc-sf-title-wrap';
  const title = document.createElement('h1');
  title.className = 'ytc-sf-title';
  title.textContent = '登録チャンネル整理';
  const statPill = document.createElement('span');
  statPill.className = 'ytc-sf-stat-pill';
  statPill.textContent = `${channelsCache.length} チャンネル · ${sf.folders.length} フォルダ`;
  titleWrap.append(title, statPill);

  const topControls = document.createElement('div');
  topControls.className = 'ytc-sf-top-controls';

  const openFeedBtn = document.createElement('button');
  openFeedBtn.type = 'button';
  openFeedBtn.className = 'ytc-sf-btn';
  openFeedBtn.textContent = '動画フィードを見る';
  openFeedBtn.addEventListener('click', () => {
    window.dispatchEvent(new CustomEvent('ytc-open-folder-feed', { detail: selectedView }));
  });

  const auditToggleBtn = document.createElement('button');
  auditToggleBtn.type = 'button';
  auditToggleBtn.className = `ytc-sf-btn${folderPageViewMode === 'audit' ? ' is-primary' : ''}`;
  auditToggleBtn.textContent =
    folderPageViewMode === 'audit' ? 'フォルダ整理に戻る' : '棚卸しアシスタント';
  auditToggleBtn.addEventListener('click', () => {
    folderPageViewMode = folderPageViewMode === 'audit' ? 'folders' : 'audit';
    renderPage();
  });

  const aiSuggestBtn = document.createElement('button');
  aiSuggestBtn.type = 'button';
  aiSuggestBtn.className = 'ytc-sf-btn';
  aiSuggestBtn.textContent = 'AIでフォルダ提案';
  aiSuggestBtn.addEventListener('click', () => {
    if (latestSettings && latestUpdateCallback) {
      openAiFolderSuggestModal(channelsCache, latestSettings, latestUpdateCallback);
    }
  });

  const autoSyncLabel = document.createElement('label');
  autoSyncLabel.className = 'ytc-sf-check-label';
  const autoSyncCheck = document.createElement('input');
  autoSyncCheck.type = 'checkbox';
  autoSyncCheck.checked = sf.autoSyncWithYouTube;
  autoSyncCheck.addEventListener('change', () => {
    updateFolderSettings({ autoSyncWithYouTube: autoSyncCheck.checked });
  });
  autoSyncLabel.append(autoSyncCheck, '自動同期');

  const removeLabel = document.createElement('label');
  removeLabel.className = 'ytc-sf-check-label';
  const removeCheck = document.createElement('input');
  removeCheck.type = 'checkbox';
  removeCheck.checked = sf.removeUnsubscribedOnSync;
  removeCheck.addEventListener('change', () => {
    updateFolderSettings({ removeUnsubscribedOnSync: removeCheck.checked });
  });
  removeLabel.append(removeCheck, '解除済みを自動削除');

  const applyPresetBtn = document.createElement('button');
  applyPresetBtn.type = 'button';
  applyPresetBtn.className = 'ytc-sf-btn';
  applyPresetBtn.textContent = '既定フォルダ適用';
  applyPresetBtn.title = '添付構成の56フォルダ（大分類・中分類・小分類）を並び順通りに適用';
  applyPresetBtn.addEventListener('click', () => {
    if (
      !window.confirm(
        '既定のフォルダ構成（大分類・中分類・小分類）を並び順通りに適用しますか？\n（同じ名前の階層にあるチャンネル割り当てと独自フォルダは保持されます）',
      )
    ) {
      return;
    }
    const nextFolders = applyPresetSubscriptionFolders(sf.folders);
    updateFolderSettings({
      folders: nextFolders,
      presetVersion: PRESET_SUBSCRIPTION_FOLDERS_VERSION,
    });
  });

  const syncBtn = document.createElement('button');
  syncBtn.type = 'button';
  syncBtn.className = 'ytc-sf-btn is-primary';
  syncBtn.disabled = syncing;
  syncBtn.textContent = syncing ? '同期中...' : 'YouTube と同期';
  syncBtn.addEventListener('click', () => {
    void syncWithYouTubeSubscriptions(true);
  });

  topControls.append(
    openFeedBtn,
    auditToggleBtn,
    aiSuggestBtn,
    autoSyncLabel,
    removeLabel,
    applyPresetBtn,
    syncBtn,
  );
  topbar.append(titleWrap, topControls);
  page.appendChild(topbar);

  if (syncMessage) {
    const banner = document.createElement('div');
    banner.className = `ytc-sf-banner is-${syncMessage.kind}`;
    banner.textContent = syncMessage.text;
    page.appendChild(banner);
  }

  if (folderPageViewMode === 'audit') {
    const auditHost = document.createElement('div');
    auditHost.className = 'ytc-audit-host';
    page.appendChild(auditHost);
    if (latestSettings && latestUpdateCallback) {
      renderChannelAuditView(auditHost, channelsCache, latestSettings, latestUpdateCallback);
    }
    return;
  }

  // 2. 2ペイン・ワークスペース
  const workspace = document.createElement('div');
  workspace.className = 'ytc-sf-workspace';

  // --- 左ペイン：フォルダツリー ---
  const sidebar = document.createElement('aside');
  sidebar.className = 'ytc-sf-sidebar';

  const quickNav = document.createElement('div');
  quickNav.className = 'ytc-sf-nav-group';

  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = `ytc-sf-nav-item${selectedView.kind === 'all' ? ' is-active' : ''}`;
  allBtn.innerHTML = `
    <span class="ytc-sf-tree-icon">${ALL_ICON_SVG}</span>
    <span class="ytc-sf-tree-label">すべてのチャンネル</span>
    <span class="ytc-sf-tree-count">${channelsCache.length}</span>
  `;
  allBtn.addEventListener('click', () => {
    selectedView = { kind: 'all' };
    renderPage();
  });

  const unassignedBtn = document.createElement('button');
  unassignedBtn.type = 'button';
  unassignedBtn.className = `ytc-sf-nav-item${selectedView.kind === 'unassigned' ? ' is-active' : ''}`;
  unassignedBtn.innerHTML = `
    <span class="ytc-sf-tree-icon">${INBOX_ICON_SVG}</span>
    <span class="ytc-sf-tree-label">未分類</span>
    <span class="ytc-sf-tree-count">${unassignedChannels.length}</span>
  `;
  unassignedBtn.addEventListener('click', () => {
    selectedView = { kind: 'unassigned' };
    renderPage();
  });
  // 右ペインのチャンネルを「未分類」へドロップするとフォルダから解除
  unassignedBtn.addEventListener('dragover', (e) => {
    if (!activeDrag || activeDrag.kind !== 'channel') return;
    e.preventDefault();
    unassignedBtn.classList.add('is-drop-inside');
  });
  unassignedBtn.addEventListener('dragleave', () => {
    unassignedBtn.classList.remove('is-drop-inside');
  });
  unassignedBtn.addEventListener('drop', (e) => {
    if (!activeDrag || activeDrag.kind !== 'channel') return;
    e.preventDefault();
    const srcKey = activeDrag.channelKey;
    activeDrag = null;
    clearDropHighlights();
    moveChannel(srcKey, null);
  });

  quickNav.append(allBtn, unassignedBtn);
  sidebar.appendChild(quickNav);

  // フォルダ見出し行（右端に＋ボタン＋ルート階層へのドロップ受け入れ）
  const rootFolders = sf.folders.filter((f) => (f.parentId ?? null) === null);
  const folderSectionHeader = document.createElement('div');
  folderSectionHeader.className = 'ytc-sf-sidebar-label';
  const folderSectionTitle = document.createElement('span');
  folderSectionTitle.textContent = 'フォルダ';

  const addFolderBtn = document.createElement('button');
  addFolderBtn.type = 'button';
  addFolderBtn.className = 'ytc-sf-add-folder-btn';
  addFolderBtn.title = '新規フォルダを作成';
  addFolderBtn.setAttribute('aria-label', '新規フォルダを作成');
  addFolderBtn.setAttribute('aria-expanded', 'false');
  addFolderBtn.innerHTML = PLUS_ICON_SVG;

  let activePopover: HTMLElement | null = null;
  const closeCreatePopover = () => {
    if (activePopover) {
      activePopover.remove();
      activePopover = null;
    }
    addFolderBtn.setAttribute('aria-expanded', 'false');
    detachCreatePopoverOutsideListener();
  };

  addFolderBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (activePopover) {
      closeCreatePopover();
      return;
    }

    const popover = document.createElement('div');
    popover.className = 'ytc-sf-create-popover';
    popover.addEventListener('click', (ev) => ev.stopPropagation());

    const popoverTitle = document.createElement('div');
    popoverTitle.className = 'ytc-sf-create-popover-title';
    popoverTitle.textContent = '新規フォルダを作成';

    const newFolderInput = document.createElement('input');
    newFolderInput.id = 'ytc-sf-new-folder-input';
    newFolderInput.type = 'text';
    newFolderInput.className = 'ytc-sf-input is-compact';
    newFolderInput.placeholder = 'フォルダ名を入力...';
    newFolderInput.value = newFolderDraft;
    newFolderInput.addEventListener('input', () => {
      newFolderDraft = newFolderInput.value;
    });

    const submitNewFolder = () => {
      const name = (newFolderInput.value || newFolderDraft).trim();
      if (!name) return;
      const newId = createFolderId();
      const nextFolder: SubscriptionFolder = {
        id: newId,
        name,
        parentId: null,
        channelKeys: [],
        collapsed: false,
      };
      newFolderDraft = '';
      selectedView = { kind: 'folder', folderId: newId };
      closeCreatePopover();
      updateFolderSettings({
        folders: [...sf.folders, nextFolder],
      });
    };

    newFolderInput.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        submitNewFolder();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        closeCreatePopover();
      }
    });

    const actionsRow = document.createElement('div');
    actionsRow.className = 'ytc-sf-create-popover-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'ytc-sf-popover-cancel';
    cancelBtn.textContent = 'キャンセル';
    cancelBtn.addEventListener('click', closeCreatePopover);

    const submitBtn = document.createElement('button');
    submitBtn.type = 'button';
    submitBtn.className = 'ytc-sf-popover-submit';
    submitBtn.textContent = '作成';
    submitBtn.addEventListener('click', submitNewFolder);

    actionsRow.append(cancelBtn, submitBtn);
    popover.append(popoverTitle, newFolderInput, actionsRow);
    folderSectionHeader.appendChild(popover);
    activePopover = popover;
    addFolderBtn.setAttribute('aria-expanded', 'true');

    // ポップオーバー外クリックで閉じる
    createPopoverOutsideHandler = (ev: MouseEvent) => {
      const target = ev.target as Node | null;
      if (!target) return;
      if (popover.contains(target) || addFolderBtn.contains(target)) return;
      closeCreatePopover();
    };
    document.addEventListener('mousedown', createPopoverOutsideHandler, true);

    window.requestAnimationFrame(() => newFolderInput.focus());
  });

  // 見出し行へフォルダをドロップするとルート階層先頭へ移動
  folderSectionHeader.addEventListener('dragover', (e) => {
    if (!activeDrag || activeDrag.kind !== 'folder') return;
    e.preventDefault();
    e.stopPropagation();
    folderSectionHeader.classList.add('is-drop-target');
  });
  folderSectionHeader.addEventListener('dragleave', (e) => {
    if (!folderSectionHeader.contains(e.relatedTarget as Node | null)) {
      folderSectionHeader.classList.remove('is-drop-target');
    }
  });
  folderSectionHeader.addEventListener('drop', (e) => {
    if (!activeDrag || activeDrag.kind !== 'folder') return;
    e.preventDefault();
    e.stopPropagation();
    const dragId = activeDrag.folderId;
    activeDrag = null;
    clearDropHighlights();
    moveFolder(dragId, null, rootFolders[0]?.id);
  });

  folderSectionHeader.append(folderSectionTitle, addFolderBtn);
  sidebar.appendChild(folderSectionHeader);

  // 入れ子フォルダツリー（余白部分へのドロップでルート階層末尾へ移動）
  const treeWrap = document.createElement('div');
  treeWrap.className = 'ytc-sf-tree';
  if (rootFolders.length === 0) {
    const emptyTree = document.createElement('div');
    emptyTree.className = 'ytc-sf-tree-empty';
    emptyTree.textContent = '右上の「＋」ボタンからフォルダを作成できます';
    treeWrap.appendChild(emptyTree);
  } else {
    for (const folder of rootFolders) {
      treeWrap.appendChild(createTreeFolderNode(folder, sf.folders, folderTotalCountMap));
    }
  }
  treeWrap.addEventListener('dragover', (e) => {
    if (!activeDrag || activeDrag.kind !== 'folder') return;
    e.preventDefault();
    treeWrap.classList.add('is-drop-target');
  });
  treeWrap.addEventListener('dragleave', (e) => {
    if (!treeWrap.contains(e.relatedTarget as Node | null)) {
      treeWrap.classList.remove('is-drop-target');
    }
  });
  treeWrap.addEventListener('drop', (e) => {
    if (!activeDrag || activeDrag.kind !== 'folder') return;
    e.preventDefault();
    const dragId = activeDrag.folderId;
    activeDrag = null;
    clearDropHighlights();
    moveFolder(dragId, null);
  });
  sidebar.appendChild(treeWrap);

  const syncedFooter = document.createElement('div');
  syncedFooter.className = 'ytc-sf-sidebar-footer';
  syncedFooter.textContent = sf.lastSyncedAt
    ? `最終同期: ${new Date(sf.lastSyncedAt).toLocaleString('ja-JP')}`
    : '最終同期: 未同期';
  sidebar.appendChild(syncedFooter);

  // --- 右ペイン：選択中ビューのチャンネル一覧 ---
  const main = document.createElement('main');
  main.className = 'ytc-sf-main';

  const mainHeader = document.createElement('div');
  mainHeader.className = 'ytc-sf-main-header';

  const breadcrumbWrap = document.createElement('div');
  breadcrumbWrap.className = 'ytc-sf-breadcrumbs';

  let currentFolder: SubscriptionFolder | null = null;
  let targetEntries: Array<{ key: string; channel?: SubscribedChannelItem; folderId: string | null }> = [];

  if (selectedView.kind === 'all') {
    breadcrumbWrap.appendChild(elSpan('ytc-sf-main-title', 'すべてのチャンネル'));
    targetEntries = channelsCache.map((ch) => {
      const keys = getChannelLookupKeys(ch);
      const matchedFolderId =
        keys.map((k) => channelKeyToFolderId.get(k)).find((id) => id !== undefined) ?? null;
      const key = getPreferredChannelKey(ch);
      return { key, channel: ch, folderId: matchedFolderId };
    });
  } else if (selectedView.kind === 'unassigned') {
    breadcrumbWrap.appendChild(elSpan('ytc-sf-main-title', '未分類のチャンネル'));
    targetEntries = unassignedChannels.map((ch) => ({
      key: getPreferredChannelKey(ch),
      channel: ch,
      folderId: null,
    }));
  } else {
    const chain = getFolderBreadcrumbs(sf.folders, selectedView.folderId);
    currentFolder = chain[chain.length - 1] ?? null;
    chain.forEach((f, idx) => {
      if (idx > 0) {
        breadcrumbWrap.appendChild(elSpan('ytc-sf-bc-sep', '/'));
      }
      if (idx < chain.length - 1) {
        const bcBtn = document.createElement('button');
        bcBtn.type = 'button';
        bcBtn.className = 'ytc-sf-bc-link';
        bcBtn.textContent = f.name;
        bcBtn.addEventListener('click', () => {
          selectedView = { kind: 'folder', folderId: f.id };
          renderPage();
        });
        breadcrumbWrap.appendChild(bcBtn);
      } else {
        breadcrumbWrap.appendChild(elSpan('ytc-sf-main-title', f.name));
      }
    });
    if (currentFolder) {
      targetEntries = currentFolder.channelKeys.map((key) => ({
        key,
        channel: channelByKey.get(key),
        folderId: currentFolder!.id,
      }));
    }
  }

  const countPill = elSpan('ytc-sf-stat-pill', `${targetEntries.length} 件`);
  breadcrumbWrap.appendChild(countPill);

  const searchInput = document.createElement('input');
  searchInput.id = 'ytc-sf-search-input';
  searchInput.type = 'search';
  searchInput.className = 'ytc-sf-input is-search';
  searchInput.placeholder = 'チャンネル名で絞り込み...';
  searchInput.value = searchQuery;

  mainHeader.append(breadcrumbWrap, searchInput);
  main.appendChild(mainHeader);

  // 選択フォルダに子フォルダがある場合はチップで表示（クリックで移動＆ドロップ受付）
  if (currentFolder) {
    const subFolders = sf.folders.filter((f) => (f.parentId ?? null) === currentFolder!.id);
    if (subFolders.length > 0) {
      const strip = document.createElement('div');
      strip.className = 'ytc-sf-subfolders-strip';
      for (const sub of subFolders) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'ytc-sf-subfolder-chip';
        chip.innerHTML = `
          <span class="ytc-sf-tree-icon">${FOLDER_ICON_SVG}</span>
          <span>${sub.name}</span>
          <span class="ytc-sf-tree-count">${folderTotalCountMap.get(sub.id) ?? 0}</span>
        `;
        chip.addEventListener('click', () => {
          selectedView = { kind: 'folder', folderId: sub.id };
          renderPage();
        });
        chip.addEventListener('dragover', (e) => {
          if (!activeDrag || activeDrag.kind !== 'channel') return;
          e.preventDefault();
          chip.classList.add('is-drop-inside');
        });
        chip.addEventListener('dragleave', () => {
          chip.classList.remove('is-drop-inside');
        });
        chip.addEventListener('drop', (e) => {
          if (!activeDrag || activeDrag.kind !== 'channel') return;
          e.preventDefault();
          const srcKey = activeDrag.channelKey;
          activeDrag = null;
          clearDropHighlights();
          moveChannel(srcKey, sub.id);
        });
        strip.appendChild(chip);
      }
      main.appendChild(strip);
    }
  }

  // チャンネルグリッド
  const grid = document.createElement('div');
  grid.className = 'ytc-sf-channel-grid';

  const renderGrid = () => {
    grid.innerHTML = '';
    const q = searchQuery.trim().toLowerCase();
    const filtered = q
      ? targetEntries.filter((e) =>
          getChannelDisplayName(e.key, e.channel).toLowerCase().includes(q),
        )
      : targetEntries;

    if (syncing && channelsCache.length === 0) {
      const loadingEl = document.createElement('div');
      loadingEl.className = 'ytc-sf-empty-state';
      loadingEl.textContent = 'YouTube の登録チャンネルを読み込んでいます...';
      grid.appendChild(loadingEl);
      return;
    }

    if (filtered.length === 0) {
      const emptyEl = document.createElement('div');
      emptyEl.className = 'ytc-sf-empty-state';
      emptyEl.textContent = q
        ? '条件に一致するチャンネルは見つかりませんでした。'
        : selectedView.kind === 'folder'
          ? 'このフォルダにはまだチャンネルがありません。他のビューから左のフォルダへドラッグして追加できます。'
          : '該当するチャンネルはありません。';
      grid.appendChild(emptyEl);
      return;
    }

    const allowReorder = selectedView.kind === 'folder' && !q;
    const notifiedSet = new Set(latestSettings?.customNotifications.channelKeys ?? []);
    const frag = document.createDocumentFragment();
    for (const entry of filtered) {
      frag.appendChild(
        createChannelCard(
          entry.key,
          entry.channel,
          entry.folderId,
          allowReorder,
          notifiedSet,
        ),
      );
    }
    grid.appendChild(frag);
  };

  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    clearSearchDebounceTimer();
    searchDebounceTimer = window.setTimeout(() => {
      searchDebounceTimer = null;
      renderGrid();
    }, 120);
  });

  main.appendChild(grid);
  renderGrid();

  workspace.append(sidebar, main);
  channelPreview.mount(workspace, page);
  page.appendChild(workspace);

  // 再描画前のスクロール位置を復元する（別ビュー切替時は中央のみ先頭から表示）
  treeWrap.scrollTop = prevTreeScrollTop;
  if (isSameView) {
    grid.scrollTop = prevGridScrollTop;
    main.scrollTop = prevMainScrollTop;
  }
  const previewPanel = workspace.querySelector<HTMLElement>('.ytc-sf-preview-panel');
  if (previewPanel) {
    previewPanel.scrollTop = prevPreviewScrollTop;
  }
}

/**
 * span 作成ヘルパー
 */
function elSpan(className: string, text: string): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = className;
  s.textContent = text;
  return s;
}

/**
 * 登録チャンネル整理ページが開いているかどうかを返す
 */
export function isSubscriptionFoldersPageOpen(): boolean {
  return pageOpen;
}

/**
 * 登録チャンネルフォルダ管理ページを開く
 */
export function openSubscriptionFoldersPage(options?: { fromHistory?: boolean }): void {
  ensureSubscriptionsHubCss();
  closeFullSidebarToMini();
  window.dispatchEvent(new CustomEvent('ytc-close-folder-feed'));
  closePlaylistDeck();
  closeSettingsModal();

  if (!options?.fromHistory) {
    pushCustomViewHistory({ type: 'sub-folders' });
  }

  pageOpen = true;
  document.documentElement.dataset.ytcSubFoldersOpen = 'true';
  updateSubSidebarActiveState();
  window.dispatchEvent(new CustomEvent('ytc-sub-view-changed'));

  const page = ensurePageContainer();
  if (page) {
    page.style.display = 'flex';
  }
  window.scrollTo({ top: 0 });
  lastRenderKey = '';
  lastRenderedViewKey = '';
  lastRenderedFoldersRef = null;
  lastRenderedNotifiedRef = null;
  renderPage();

  if (
    latestSettings &&
    (latestSettings.subscriptionFolders.autoSyncWithYouTube || channelsCache.length === 0)
  ) {
    void syncWithYouTubeSubscriptions(true);
  }
}

/**
 * 登録チャンネルフォルダ管理ページを閉じる
 */
export function closeSubscriptionFoldersPage(): void {
  if (!pageOpen && !document.documentElement.dataset.ytcSubFoldersOpen) return;
  pageOpen = false;
  folderPageViewMode = 'folders';
  clearSearchDebounceTimer();
  channelPreview.close();
  activeDrag = null;
  clearDropHighlights();
  delete document.documentElement.dataset.ytcSubFoldersOpen;
  updateSubSidebarActiveState();
  window.dispatchEvent(new CustomEvent('ytc-sub-view-changed'));

  const page = document.getElementById(SUB_FOLDERS_PAGE_ID);
  if (page) {
    page.style.display = 'none';
  }
}

/**
 * 設定・コールバックを同期し、サイドバーボタンイベントを登録する
 */
export function applySubscriptionFoldersPage(
  settings: ExtensionSettings,
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  latestSettings = settings;
  latestUpdateCallback = onUpdateSettings;

  if (!hookListenerAttached) {
    hookListenerAttached = true;
    window.addEventListener('ytc-open-subscription-folders-manage', () => {
      openSubscriptionFoldersPage();
    });
    window.addEventListener(CUSTOM_VIEW_RESTORE_EVENT, (e) => {
      const detail = (e as CustomEvent<CustomViewHistoryState | null>).detail;
      if (detail?.type === 'sub-folders') {
        openSubscriptionFoldersPage({ fromHistory: true });
      } else if (detail === null) {
        closeSubscriptionFoldersPage();
      }
    });
  }

  // 初回のみ既定のフォルダ構成（添付スプレッドシート準拠）を自動適用する
  if (settings.subscriptionFolders.presetVersion < PRESET_SUBSCRIPTION_FOLDERS_VERSION) {
    const nextFolders = applyPresetSubscriptionFolders(settings.subscriptionFolders.folders);
    updateFolderSettings({
      folders: nextFolders,
      presetVersion: PRESET_SUBSCRIPTION_FOLDERS_VERSION,
    });
    return;
  }

  if (pageOpen && !shouldSkipRender(settings)) {
    renderPage();
  }
}
