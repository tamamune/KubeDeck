import {
  ExtensionSettings,
  SubscriptionFolder,
  SubscriptionFolderSettings,
} from '../shared/types';
import { openSubscriptionFolderFeedPage } from './subscriptionFolderFeedPage';
import { openSubscriptionFoldersPage } from './subscriptionFoldersPage';
import {
  loadSubscribedChannels,
  SubscribedChannelItem,
} from './subscriptionsFetcher';

const HOVER_MENU_ID = 'ytc-sub-hover-menu';
const CLOSE_DELAY_MS = 220;

const CHEVRON_DOWN_SVG = `
  <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
    <path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z"/>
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

let activeMenu: HTMLElement | null = null;
let activeTrigger: HTMLElement | null = null;
let closeTimer: number | null = null;
let globalListenersAttached = false;

let latestSettings: ExtensionSettings | null = null;
let latestUpdateCallback: ((patch: Partial<ExtensionSettings>) => void) | null = null;
let channelsCache: SubscribedChannelItem[] = [];
let loadingChannels = false;
let newFolderDraft = '';
let lastRenderKey = '';

/**
 * チャンネル href を比較用の正規化キーに変換する
 */
function normalizeChannelKey(href: string): string {
  return href.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
}

/**
 * チャンネルが持つ照合キーを返す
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
 * 閉じタイマーをキャンセルする
 */
function clearCloseTimer(): void {
  if (closeTimer !== null) {
    window.clearTimeout(closeTimer);
    closeTimer = null;
  }
}

/**
 * 一定時間後にホバーメニューを閉じるタイマーを開始する
 */
function scheduleClose(): void {
  clearCloseTimer();
  closeTimer = window.setTimeout(() => {
    closeTimer = null;
    if (!activeMenu) return;
    // 新規フォルダ入力欄にフォーカス中は閉じない
    const activeEl = document.activeElement;
    if (activeEl && activeMenu.contains(activeEl) && activeEl.tagName === 'INPUT') {
      return;
    }
    closeSubscriptionHoverMenu();
  }, CLOSE_DELAY_MS);
}

/**
 * フォルダ設定を部分更新する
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
 * フォルダと配下すべての合計チャンネル数を返す
 */
function countFolderTotalChannels(
  folders: SubscriptionFolder[],
  folderId: string,
): number {
  const byParent = new Map<string | null, SubscriptionFolder[]>();
  for (const f of folders) {
    const pid = f.parentId ?? null;
    const list = byParent.get(pid) ?? [];
    list.push(f);
    byParent.set(pid, list);
  }
  const byId = new Map(folders.map((f) => [f.id, f]));
  const sum = (id: string, visited: Set<string>): number => {
    if (visited.has(id)) return 0;
    visited.add(id);
    const self = byId.get(id);
    let total = self?.channelKeys.length ?? 0;
    for (const child of byParent.get(id) ?? []) {
      total += sum(child.id, visited);
    }
    return total;
  };
  return sum(folderId, new Set<string>());
}

/**
 * 再描画判定キーを作成する
 */
function buildRenderKey(settings: ExtensionSettings): string {
  return JSON.stringify({
    sf: settings.subscriptionFolders,
    channelCount: channelsCache.length,
  });
}

/**
 * 登録チャンネルホバーメニューを閉じる
 */
export function closeSubscriptionHoverMenu(): void {
  clearCloseTimer();
  if (activeMenu) {
    activeMenu.remove();
    activeMenu = null;
  }
  activeTrigger = null;
}

/**
 * トリガー要素の右横にフローティングメニューを配置する
 */
function positionMenu(menu: HTMLElement, trigger: HTMLElement): void {
  const triggerRect = trigger.getBoundingClientRect();
  const margin = 12;
  const gap = 8;

  let left = triggerRect.right + gap;
  const menuWidth = menu.offsetWidth || 296;
  if (left + menuWidth > window.innerWidth - margin) {
    left = Math.max(margin, window.innerWidth - menuWidth - margin);
  }

  let top = Math.max(margin, triggerRect.top - 12);
  const maxHeight = window.innerHeight - top - margin;
  if (maxHeight < 360) {
    top = Math.max(margin, window.innerHeight - 360 - margin);
  }

  menu.style.left = `${Math.round(left)}px`;
  menu.style.top = `${Math.round(top)}px`;
  menu.style.maxHeight = `${Math.max(240, Math.round(window.innerHeight - top - margin))}px`;
}

/**
 * 入れ子フォルダツリーのノードを生成する
 */
function createTreeFolderNode(
  folder: SubscriptionFolder,
  allFolders: SubscriptionFolder[],
): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.className = `ytc-sf-tree-node${folder.collapsed ? ' is-collapsed' : ''}`;
  wrapper.dataset.folderId = folder.id;

  const childFolders = allFolders.filter((f) => (f.parentId ?? null) === folder.id);

  const row = document.createElement('div');
  row.className = 'ytc-sf-tree-row';
  row.dataset.folderId = folder.id;

  row.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('button')) return;
    closeSubscriptionHoverMenu();
    openSubscriptionFolderFeedPage({ kind: 'folder', folderId: folder.id });
  });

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
    wrapper.classList.toggle('is-collapsed', nextCollapsed);
    chevronBtn.setAttribute('aria-expanded', nextCollapsed ? 'false' : 'true');
    chevronBtn.setAttribute('aria-label', nextCollapsed ? '展開' : '折りたたむ');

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
    lastRenderKey = buildRenderKey(latestSettings);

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

  const count = document.createElement('span');
  count.className = 'ytc-sf-tree-count';
  count.textContent = String(countFolderTotalChannels(allFolders, folder.id));

  row.append(chevronBtn, iconSpan, label, count);
  wrapper.appendChild(row);

  if (childFolders.length > 0) {
    const childrenWrap = document.createElement('div');
    childrenWrap.className = 'ytc-sf-tree-children';
    for (const child of childFolders) {
      childrenWrap.appendChild(createTreeFolderNode(child, allFolders));
    }
    wrapper.appendChild(childrenWrap);
  }

  return wrapper;
}

/**
 * ホバーメニューの中身を描画する
 */
function renderMenuContent(menu: HTMLElement): void {
  if (!latestSettings) return;
  const sf = latestSettings.subscriptionFolders;
  lastRenderKey = buildRenderKey(latestSettings);

  const assignedKeys = new Set<string>();
  for (const f of sf.folders) {
    for (const k of f.channelKeys) assignedKeys.add(k);
  }

  const totalCount = channelsCache.length > 0 ? channelsCache.length : assignedKeys.size;
  const unassignedCount =
    channelsCache.length > 0
      ? channelsCache.filter(
          (ch) => !getChannelLookupKeys(ch).some((k) => assignedKeys.has(k)),
        ).length
      : 0;

  menu.innerHTML = '';

  // 上部ナビ（すべてのチャンネル・未分類）
  const quickNav = document.createElement('div');
  quickNav.className = 'ytc-sf-nav-group';

  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = 'ytc-sf-nav-item';
  allBtn.innerHTML = `
    <span class="ytc-sf-tree-icon">${ALL_ICON_SVG}</span>
    <span class="ytc-sf-tree-label">すべてのチャンネル</span>
    <span class="ytc-sf-tree-count">${totalCount}</span>
  `;
  allBtn.addEventListener('click', () => {
    closeSubscriptionHoverMenu();
    openSubscriptionFolderFeedPage({ kind: 'all' });
  });

  const unassignedBtn = document.createElement('button');
  unassignedBtn.type = 'button';
  unassignedBtn.className = 'ytc-sf-nav-item';
  unassignedBtn.innerHTML = `
    <span class="ytc-sf-tree-icon">${INBOX_ICON_SVG}</span>
    <span class="ytc-sf-tree-label">未分類</span>
    <span class="ytc-sf-tree-count">${unassignedCount}</span>
  `;
  unassignedBtn.addEventListener('click', () => {
    closeSubscriptionHoverMenu();
    openSubscriptionFolderFeedPage({ kind: 'unassigned' });
  });

  quickNav.append(allBtn, unassignedBtn);
  menu.appendChild(quickNav);

  // フォルダ見出し＋新規フォルダ入力
  const labelEl = document.createElement('div');
  labelEl.className = 'ytc-sf-sidebar-label';
  labelEl.textContent = 'フォルダ';
  menu.appendChild(labelEl);

  const createRow = document.createElement('div');
  createRow.className = 'ytc-sf-create-row';

  const newFolderInput = document.createElement('input');
  newFolderInput.type = 'text';
  newFolderInput.className = 'ytc-sf-input is-compact';
  newFolderInput.placeholder = '新規フォルダ...';
  newFolderInput.value = newFolderDraft;
  newFolderInput.addEventListener('input', () => {
    newFolderDraft = newFolderInput.value;
  });

  const createBtn = document.createElement('button');
  createBtn.type = 'button';
  createBtn.className = 'ytc-sf-create-btn';
  createBtn.title = 'ルートフォルダを作成';
  createBtn.innerHTML = PLUS_ICON_SVG;

  const submitNewFolder = () => {
    const name = (newFolderInput.value || newFolderDraft).trim();
    if (!name) return;
    const nextFolder: SubscriptionFolder = {
      id: createFolderId(),
      name,
      parentId: null,
      channelKeys: [],
      collapsed: false,
    };
    newFolderDraft = '';
    newFolderInput.value = '';
    updateFolderSettings({
      folders: [...sf.folders, nextFolder],
    });
  };
  createBtn.addEventListener('click', submitNewFolder);
  newFolderInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitNewFolder();
    }
  });

  createRow.append(newFolderInput, createBtn);
  menu.appendChild(createRow);

  // フォルダツリー本体（スクロール可能）
  const treeWrap = document.createElement('div');
  treeWrap.className = 'ytc-sf-tree ytc-sub-hover-tree';
  const rootFolders = sf.folders.filter((f) => (f.parentId ?? null) === null);
  if (rootFolders.length === 0) {
    const emptyEl = document.createElement('div');
    emptyEl.className = 'ytc-sf-tree-empty';
    emptyEl.textContent = '上の入力欄からフォルダを作成できます';
    treeWrap.appendChild(emptyEl);
  } else {
    for (const folder of rootFolders) {
      treeWrap.appendChild(createTreeFolderNode(folder, sf.folders));
    }
  }
  menu.appendChild(treeWrap);

  // 下部フッター（最終同期日時＋管理画面ボタン）
  const footer = document.createElement('div');
  footer.className = 'ytc-sf-sidebar-footer ytc-sub-hover-footer';

  const syncedText = document.createElement('span');
  syncedText.textContent = sf.lastSyncedAt
    ? `最終同期: ${new Date(sf.lastSyncedAt).toLocaleString('ja-JP')}`
    : '最終同期: 未同期';

  const manageBtn = document.createElement('button');
  manageBtn.type = 'button';
  manageBtn.className = 'ytc-sub-hover-manage-btn';
  manageBtn.textContent = '管理画面';
  manageBtn.addEventListener('click', () => {
    closeSubscriptionHoverMenu();
    openSubscriptionFoldersPage();
  });

  footer.append(syncedText, manageBtn);
  menu.appendChild(footer);
}

/**
 * グローバルリスナー（外側クリック・Escape・リサイズ）を1回だけ登録する
 */
function ensureGlobalListeners(): void {
  if (globalListenersAttached) return;
  globalListenersAttached = true;

  document.addEventListener(
    'mousedown',
    (e) => {
      if (!activeMenu) return;
      const target = e.target as Node | null;
      if (!target) return;
      if (activeMenu.contains(target) || activeTrigger?.contains(target)) return;
      closeSubscriptionHoverMenu();
    },
    true,
  );

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && activeMenu) {
        closeSubscriptionHoverMenu();
      }
    },
    true,
  );

  window.addEventListener('resize', () => {
    if (activeMenu && activeTrigger) {
      positionMenu(activeMenu, activeTrigger);
    }
  });
}

/**
 * ホバーメニューを開く
 */
function openHoverMenu(trigger: HTMLElement): void {
  if (!latestSettings) return;
  clearCloseTimer();
  ensureGlobalListeners();

  if (activeMenu && activeTrigger === trigger) {
    positionMenu(activeMenu, trigger);
    return;
  }

  closeSubscriptionHoverMenu();

  const menu = document.createElement('aside');
  menu.id = HOVER_MENU_ID;
  menu.className = 'ytc-sf-sidebar';
  menu.setAttribute('aria-label', '登録チャンネル フォルダ一覧');

  menu.addEventListener('mouseenter', clearCloseTimer);
  menu.addEventListener('mouseleave', scheduleClose);

  renderMenuContent(menu);
  document.body.appendChild(menu);

  activeMenu = menu;
  activeTrigger = trigger;
  positionMenu(menu, trigger);

  // 未取得ならバックグラウンドで登録チャンネル一覧を取得して件数バッジを更新
  if (channelsCache.length === 0 && !loadingChannels) {
    loadingChannels = true;
    void loadSubscribedChannels(false)
      .then((channels) => {
        if (channels.length > 0) {
          channelsCache = channels;
          if (activeMenu && activeMenu.isConnected) {
            renderMenuContent(activeMenu);
            if (activeTrigger) positionMenu(activeMenu, activeTrigger);
          }
        }
      })
      .finally(() => {
        loadingChannels = false;
      });
  }
}

/**
 * 左サイドバーの「登録チャンネル」ボタンへホバーイベントをバインドし設定を同期する
 */
export function applySubscriptionHoverMenu(
  settings: ExtensionSettings,
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  latestSettings = settings;
  latestUpdateCallback = onUpdateSettings;

  const entries = document.querySelectorAll<HTMLElement>(
    'ytd-mini-guide-renderer ytd-mini-guide-entry-renderer[data-ytc-sub-intercepted="true"], ytd-guide-renderer ytd-guide-entry-renderer[data-ytc-sub-intercepted="true"]',
  );
  entries.forEach((entry) => {
    if (entry.dataset.ytcSubHoverBound === 'true') return;
    entry.dataset.ytcSubHoverBound = 'true';

    entry.addEventListener('mouseenter', () => {
      openHoverMenu(entry);
    });
    entry.addEventListener('mouseleave', () => {
      scheduleClose();
    });
    entry.addEventListener(
      'click',
      () => {
        closeSubscriptionHoverMenu();
      },
      true,
    );
  });

  if (activeMenu && activeMenu.isConnected) {
    const nextKey = buildRenderKey(settings);
    if (nextKey !== lastRenderKey) {
      const activeEl = document.activeElement;
      const isTyping =
        activeEl instanceof HTMLInputElement && activeMenu.contains(activeEl);
      if (!isTyping) {
        renderMenuContent(activeMenu);
        if (activeTrigger) positionMenu(activeMenu, activeTrigger);
      }
    }
  }
}
