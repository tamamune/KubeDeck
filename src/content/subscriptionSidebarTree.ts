import { ExtensionSettings, SubscriptionFolder } from '../shared/types';
import {
  getActiveSubscriptionFolderFeedView,
  openSubscriptionFolderFeedPage,
} from './subscriptionFolderFeedPage';
import {
  isSubscriptionFoldersPageOpen,
  openSubscriptionFoldersPage,
} from './subscriptionFoldersPage';
import {
  loadSubscribedChannels,
  SubscribedChannelItem,
} from './subscriptionsFetcher';

const SIDEBAR_SECTION_ID = 'ytc-sidebar-subs-section';
const SIDEBAR_TREE_ID = 'ytc-sidebar-sub-folders';
const MINI_SIDEBAR_SUBS_CLASS = 'ytc-mini-sidebar-subs-entry';
const ACCORDION_TOGGLE_CLASS = 'ytc-sst-accordion-toggle';
const EXPANDED_STORAGE_KEY = 'ytc-sidebar-expanded-folders';
const ACCORDION_STORAGE_KEY = 'ytc-sidebar-sub-accordion-open';

const SUBSCRIPTIONS_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
    <path d="M20 8H4V6h16v2zm-2-6H6v2h12V2zm4 10v8c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2v-8c0-1.1.9-2 2-2h16c1.1 0 2 .9 2 2zm-6 4l-6-3.27v6.53L16 16z"/>
  </svg>
`;

const ACCORDION_CHEVRON_SVG = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
    <path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z"/>
  </svg>
`;

const CHEVRON_RIGHT_SVG = `
  <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true">
    <path d="M9.41 7.41 14 12l-4.59 4.59L10.83 18l6-6-6-6z"/>
  </svg>
`;

const FOLDER_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
  </svg>
`;

const ALL_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <rect x="3" y="3" width="7" height="7" rx="1.5"/>
    <rect x="14" y="3" width="7" height="7" rx="1.5"/>
    <rect x="3" y="14" width="7" height="7" rx="1.5"/>
    <rect x="14" y="14" width="7" height="7" rx="1.5"/>
  </svg>
`;

const INBOX_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M22 12h-6l-2 3h-4l-2-3H2"/>
    <path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z"/>
  </svg>
`;

const ORGANIZE_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 20h9"/>
    <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>
  </svg>
`;

let latestSettings: ExtensionSettings | null = null;
let channelsCache: SubscribedChannelItem[] = [];
let loadingChannels = false;
let channelsLoadedOnce = false;
let viewListenerAttached = false;
let lastRenderKey = '';
let drawerObserver: MutationObserver | null = null;
let observedDrawer: HTMLElement | null = null;

/**
 * 展開サイドバー（ドロワー）が開いているかを判定する
 */
function isGuideDrawerOpen(): boolean {
  const drawer = document.querySelector<HTMLElement>('tp-yt-app-drawer#guide');
  if (!drawer) return true;
  return drawer.hasAttribute('opened');
}

/**
 * 展開サイドバーの開閉属性（opened）を監視し、開かれたタイミングで最新ツリーを描画する
 */
function ensureDrawerObserver(): void {
  const drawer = document.querySelector<HTMLElement>('tp-yt-app-drawer#guide');
  if (!drawer || drawer === observedDrawer) return;
  drawerObserver?.disconnect();
  observedDrawer = drawer;
  drawerObserver = new MutationObserver(() => {
    if (drawer.hasAttribute('opened')) {
      refreshTree();
    }
  });
  drawerObserver.observe(drawer, { attributes: true, attributeFilter: ['opened'] });
}

/**
 * YouTube標準の登録チャンネルアイコンSVGを検索する
 */
function findNativeSubscriptionsSvg(): SVGElement | null {
  const candidates = [
    ...Array.from(
      document.querySelectorAll<SVGElement>('ytd-guide-renderer a[href="/feed/subscriptions"] yt-icon svg'),
    ).filter((svg) => !svg.closest(`#${SIDEBAR_SECTION_ID}`)),
    ...Array.from(
      document.querySelectorAll<SVGElement>('ytd-mini-guide-renderer a[href="/feed/subscriptions"] yt-icon svg'),
    ),
  ];

  return (
    candidates.find((svg) =>
      Boolean(svg.querySelector('path, g, circle, rect, polygon, polyline, line')),
    ) ?? null
  );
}

/**
 * 指定されたアイコンコンテナへ YouTube標準の登録チャンネルアイコンSVGを複製して差し込む
 */
function syncNativeIconInto(iconWrap: HTMLElement | null): void {
  if (!iconWrap || iconWrap.dataset.ytcNativeIconSynced === 'true') return;
  const sourceSvg = findNativeSubscriptionsSvg();
  if (!sourceSvg) return;

  const cloned = sourceSvg.cloneNode(true) as SVGElement;
  cloned.setAttribute('width', '24');
  cloned.setAttribute('height', '24');
  cloned.setAttribute('aria-hidden', 'true');
  iconWrap.replaceChildren(cloned);
  iconWrap.dataset.ytcNativeIconSynced = 'true';
}

/**
 * YouTube標準の登録チャンネルアイコンSVGを複製して独自ヘッダーのアイコンを統一する
 */
function syncNativeSubscriptionsIcon(section: HTMLElement): void {
  syncNativeIconInto(
    section.querySelector<HTMLElement>('.ytc-sidebar-subs-main-btn .ytc-sidebar-icon'),
  );
}

/**
 * ミニサイドバーに KubeDeck 独自の「登録チャンネル」ボタンを確保・同期する
 * （YouTube標準要素のホバーポップアップを回避しつつ、クリックでフルサイズサイドバーを開く）
 */
function ensureMiniSidebarSubsButton(): void {
  const miniItems = document.querySelector<HTMLElement>('ytd-mini-guide-renderer #items');
  if (!miniItems) return;

  let btn = miniItems.querySelector<HTMLButtonElement>(`.${MINI_SIDEBAR_SUBS_CLASS}`);
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = MINI_SIDEBAR_SUBS_CLASS;
    btn.title = '登録チャンネル';
    btn.setAttribute('aria-label', '登録チャンネル');
    btn.innerHTML = `<span class="ytc-sidebar-icon">${SUBSCRIPTIONS_ICON_SVG}</span><span class="ytc-mini-sidebar-label">登録チャンネル</span>`;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openFullSidebarForSubscriptions();
    });
    miniItems.appendChild(btn);
  }

  syncNativeIconInto(btn.querySelector<HTMLElement>('.ytc-sidebar-icon'));
  const activeKey = getActiveViewKey();
  btn.classList.toggle('ytc-sidebar-active', activeKey !== 'none');
}

let expandedIds: Set<string> = loadExpandedIds();
let accordionOpen: boolean = loadAccordionOpen();

/**
 * localStorage から蛇腹全体の開閉状態を読み込む（初期値は展開）
 */
function loadAccordionOpen(): boolean {
  try {
    const raw = window.localStorage.getItem(ACCORDION_STORAGE_KEY);
    if (raw === 'false') return false;
  } catch {
    // 読み込み失敗時は展開状態とする
  }
  return true;
}

/**
 * 蛇腹全体の開閉状態を localStorage へ保存する
 */
function saveAccordionOpen(): void {
  try {
    window.localStorage.setItem(ACCORDION_STORAGE_KEY, String(accordionOpen));
  } catch {
    // 保存失敗は無視する
  }
}

/**
 * localStorage から展開状態を読み込む（初期状態はすべて折りたたみ）
 */
function loadExpandedIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(EXPANDED_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return new Set(parsed.filter((v): v is string => typeof v === 'string'));
    }
  } catch {
    // 読み込み失敗時は空集合のままにする
  }
  return new Set();
}

/**
 * 展開状態を localStorage へ保存する
 */
function saveExpandedIds(): void {
  try {
    window.localStorage.setItem(
      EXPANDED_STORAGE_KEY,
      JSON.stringify(Array.from(expandedIds)),
    );
  } catch {
    // 保存失敗は無視する
  }
}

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
 * 全フォルダの配下ユニーク所属チャンネル数を1パス（メモ化）で算出する
 */
function buildSubtreeCountMap(folders: SubscriptionFolder[]): Map<string, number> {
  const folderMap = new Map<string, SubscriptionFolder>();
  const childrenMap = new Map<string | null, SubscriptionFolder[]>();
  const idSet = new Set(folders.map((f) => f.id));

  for (const f of folders) {
    folderMap.set(f.id, f);
    const parentKey = f.parentId && idSet.has(f.parentId) ? f.parentId : null;
    const list = childrenMap.get(parentKey) ?? [];
    list.push(f);
    childrenMap.set(parentKey, list);
  }

  const countMap = new Map<string, number>();

  if (channelsCache.length > 0) {
    const keyToChannelIdx = new Map<string, number>();
    for (let i = 0; i < channelsCache.length; i++) {
      for (const k of getChannelLookupKeys(channelsCache[i])) {
        keyToChannelIdx.set(k, i);
      }
    }

    const memo = new Map<string, Set<number>>();
    const visiting = new Set<string>();

    const collect = (id: string): Set<number> => {
      const cached = memo.get(id);
      if (cached) return cached;
      if (visiting.has(id)) return new Set<number>();
      visiting.add(id);

      const result = new Set<number>();
      const folder = folderMap.get(id);
      if (folder) {
        for (const k of folder.channelKeys) {
          const idx = keyToChannelIdx.get(normalizeChannelKey(k));
          if (idx !== undefined) result.add(idx);
        }
      }
      for (const child of childrenMap.get(id) ?? []) {
        for (const idx of collect(child.id)) {
          result.add(idx);
        }
      }

      visiting.delete(id);
      memo.set(id, result);
      countMap.set(id, result.size);
      return result;
    };

    for (const f of folders) {
      collect(f.id);
    }
    return countMap;
  }

  // キャッシュ未取得時は正規化キーのユニーク件数を集計する
  const memoKeys = new Map<string, Set<string>>();
  const visitingKeys = new Set<string>();

  const collectKeys = (id: string): Set<string> => {
    const cached = memoKeys.get(id);
    if (cached) return cached;
    if (visitingKeys.has(id)) return new Set<string>();
    visitingKeys.add(id);

    const result = new Set<string>();
    const folder = folderMap.get(id);
    if (folder) {
      for (const k of folder.channelKeys) {
        result.add(normalizeChannelKey(k));
      }
    }
    for (const child of childrenMap.get(id) ?? []) {
      for (const k of collectKeys(child.id)) {
        result.add(k);
      }
    }

    visitingKeys.delete(id);
    memoKeys.set(id, result);
    countMap.set(id, result.size);
    return result;
  };

  for (const f of folders) {
    collectKeys(f.id);
  }
  return countMap;
}

/**
 * 未分類チャンネル数を返す（キャッシュ未取得時は null）
 */
function countUnassignedChannels(folders: SubscriptionFolder[]): number | null {
  if (channelsCache.length === 0) return null;
  const assigned = new Set<string>();
  for (const f of folders) {
    for (const k of f.channelKeys) {
      assigned.add(normalizeChannelKey(k));
    }
  }
  let count = 0;
  for (const ch of channelsCache) {
    if (!getChannelLookupKeys(ch).some((k) => assigned.has(k))) {
      count++;
    }
  }
  return count;
}

/**
 * 現在のアクティブビューを文字列化する
 */
function getActiveViewKey(): string {
  if (isSubscriptionFoldersPageOpen()) return 'manage';
  const view = getActiveSubscriptionFolderFeedView();
  if (!view) return 'none';
  if (view.kind === 'folder') return `folder:${view.folderId}`;
  return view.kind;
}

/**
 * 再描画の要否判定キーを生成する
 */
function buildRenderKey(settings: ExtensionSettings): string {
  const folders = settings.subscriptionFolders.folders;
  const folderSig = folders
    .map((f) => `${f.id}:${f.parentId ?? ''}:${f.name}:${f.channelKeys.length}`)
    .join('|');
  const expandedSig = Array.from(expandedIds).sort().join(',');
  return `${getActiveViewKey()}::${channelsCache.length}::${expandedSig}::${folderSig}`;
}

/**
 * 蛇腹トグルボタンとフォルダツリーコンテナの開閉表示・ヘッダーアクティブ状態を同期する
 */
function syncAccordionVisualState(): void {
  const section = document.getElementById(SIDEBAR_SECTION_ID);
  if (!section) return;

  const container = section.querySelector<HTMLElement>(`#${SIDEBAR_TREE_ID}`);
  if (container) {
    container.classList.toggle('is-collapsed', !accordionOpen);
  }

  const toggleBtn = section.querySelector<HTMLButtonElement>(`.${ACCORDION_TOGGLE_CLASS}`);
  if (toggleBtn) {
    toggleBtn.classList.toggle('is-open', accordionOpen);
    toggleBtn.setAttribute('aria-expanded', String(accordionOpen));
    toggleBtn.title = accordionOpen ? 'フォルダ一覧を閉じる' : 'フォルダ一覧を開く';
  }

  const header = section.querySelector<HTMLElement>('.ytc-sidebar-subs-header');
  if (header) {
    const activeKey = getActiveViewKey();
    header.classList.toggle('ytc-sidebar-active', activeKey !== 'none');
  }

  ensureMiniSidebarSubsButton();
}

/**
 * 展開サイドバーが開いている場合、YouTube標準のガイドトグルボタンをクリックしてミニバーに戻す
 */
export function closeFullSidebarToMini(): void {
  const drawer = document.querySelector<HTMLElement>('tp-yt-app-drawer#guide');
  if (drawer && drawer.hasAttribute('opened')) {
    const toggleBtn = document.querySelector<HTMLElement>(
      'ytd-masthead #guide-button button, ytd-masthead #guide-button #button, #guide-button button, #guide-button #button',
    );
    toggleBtn?.click();
  }
}

/**
 * KubeDeck 独自の「登録チャンネル」セクション（ヘッダー＋蛇腹＋ツリー）を確保して所定位置に配置する
 * 並び順：ホーム → ショート → 再生リスト → 登録チャンネル → 設定
 */
function ensureSectionAndTree(): HTMLElement | null {
  const guideItems = document.querySelector<HTMLElement>(
    'ytd-guide-renderer #sections > ytd-guide-section-renderer:first-of-type > #items',
  );
  if (!guideItems) return null;

  let section = document.getElementById(SIDEBAR_SECTION_ID);
  if (!section) {
    section = document.createElement('div');
    section.id = SIDEBAR_SECTION_ID;

    // 独自ヘッダー行（メインボタン＋右端蛇腹トグル）
    const header = document.createElement('div');
    header.className = 'ytc-sidebar-subs-header';

    const mainBtn = document.createElement('button');
    mainBtn.type = 'button';
    mainBtn.className = 'ytc-sidebar-subs-main-btn';
    mainBtn.innerHTML = `<span class="ytc-sidebar-icon">${SUBSCRIPTIONS_ICON_SVG}</span><span class="ytc-sidebar-label">登録チャンネル</span>`;
    mainBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeFullSidebarToMini();
    });

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = ACCORDION_TOGGLE_CLASS;
    toggleBtn.innerHTML = ACCORDION_CHEVRON_SVG;
    toggleBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      accordionOpen = !accordionOpen;
      saveAccordionOpen();
      syncAccordionVisualState();
    });

    header.append(mainBtn, toggleBtn);

    const treeContainer = document.createElement('div');
    treeContainer.id = SIDEBAR_TREE_ID;

    section.append(header, treeContainer);
  }

  // 配置位置：「再生リスト」の直後に置く
  const playlistBtn = guideItems.querySelector<HTMLElement>('.ytc-sidebar-playlists-entry');
  if (playlistBtn) {
    if (section.previousElementSibling !== playlistBtn) {
      playlistBtn.insertAdjacentElement('afterend', section);
    }
  } else if (section.parentElement !== guideItems) {
    guideItems.appendChild(section);
  }

  // 「設定」ボタンは常に「登録チャンネル」の直後に配置する
  const settingsBtn = guideItems.querySelector<HTMLElement>('.ytc-sidebar-settings-entry');
  if (settingsBtn && settingsBtn.previousElementSibling !== section) {
    section.insertAdjacentElement('afterend', settingsBtn);
  }

  syncNativeSubscriptionsIcon(section);
  syncAccordionVisualState();
  return section.querySelector<HTMLElement>(`#${SIDEBAR_TREE_ID}`);
}

/**
 * クイック行（すべて・未分類・チャンネル整理）のボタン要素を生成する
 */
function createQuickRow(params: {
  iconSvg: string;
  label: string;
  count?: number | null;
  active: boolean;
  onClick: () => void;
}): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ytc-sst-row ytc-sst-quick-row';
  if (params.active) btn.classList.add('is-active');

  const icon = document.createElement('span');
  icon.className = 'ytc-sst-icon';
  icon.innerHTML = params.iconSvg;

  const label = document.createElement('span');
  label.className = 'ytc-sst-label';
  label.textContent = params.label;

  btn.append(icon, label);

  if (typeof params.count === 'number') {
    const badge = document.createElement('span');
    badge.className = 'ytc-sst-count';
    badge.textContent = String(params.count);
    btn.appendChild(badge);
  }

  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    params.onClick();
  });

  return btn;
}

/**
 * サイドバー内のフォルダツリーを描画する
 */
function renderTree(container: HTMLElement): void {
  if (!latestSettings) return;
  const folders = latestSettings.subscriptionFolders.folders;
  const activeKey = getActiveViewKey();

  const frag = document.createDocumentFragment();

  // 1. クイック行（すべて / 未分類 / チャンネル整理）
  const quickGroup = document.createElement('div');
  quickGroup.className = 'ytc-sst-quick-group';

  const unassignedCount = countUnassignedChannels(folders);
  const allCount = channelsCache.length > 0 ? channelsCache.length : null;

  quickGroup.append(
    createQuickRow({
      iconSvg: ALL_ICON_SVG,
      label: 'すべて',
      count: allCount,
      active: activeKey === 'all',
      onClick: () => openSubscriptionFolderFeedPage({ kind: 'all' }),
    }),
    createQuickRow({
      iconSvg: INBOX_ICON_SVG,
      label: '未分類',
      count: unassignedCount,
      active: activeKey === 'unassigned',
      onClick: () => openSubscriptionFolderFeedPage({ kind: 'unassigned' }),
    }),
    createQuickRow({
      iconSvg: ORGANIZE_ICON_SVG,
      label: 'チャンネル整理',
      active: activeKey === 'manage',
      onClick: () => openSubscriptionFoldersPage(),
    }),
  );
  frag.appendChild(quickGroup);

  // 2. フォルダ階層ツリー
  const treeWrap = document.createElement('div');
  treeWrap.className = 'ytc-sst-tree';

  if (folders.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'ytc-sst-empty';
    empty.textContent = 'フォルダがありません';
    treeWrap.appendChild(empty);
  } else {
    const childrenByParent = new Map<string | null, SubscriptionFolder[]>();
    const idSet = new Set(folders.map((f) => f.id));
    for (const f of folders) {
      const parentKey = f.parentId && idSet.has(f.parentId) ? f.parentId : null;
      const list = childrenByParent.get(parentKey) ?? [];
      list.push(f);
      childrenByParent.set(parentKey, list);
    }
    const subtreeCountMap = buildSubtreeCountMap(folders);

    const renderNodes = (parentId: string | null, depth: number) => {
      const nodes = childrenByParent.get(parentId) ?? [];
      for (const folder of nodes) {
        const children = childrenByParent.get(folder.id) ?? [];
        const hasChildren = children.length > 0;
        const isExpanded = expandedIds.has(folder.id);
        const isActive = activeKey === `folder:${folder.id}`;

        const row = document.createElement('div');
        row.className = 'ytc-sst-row ytc-sst-folder-row';
        if (isActive) row.classList.add('is-active');
        row.style.paddingLeft = `${2 + depth * 10}px`;
        row.title = folder.name;

        const chevronBtn = document.createElement('button');
        chevronBtn.type = 'button';
        chevronBtn.className = 'ytc-sst-chevron';
        if (!hasChildren) {
          chevronBtn.classList.add('is-leaf');
          chevronBtn.tabIndex = -1;
        } else {
          if (isExpanded) chevronBtn.classList.add('is-expanded');
          chevronBtn.setAttribute('aria-label', isExpanded ? '折りたたむ' : '展開する');
          chevronBtn.innerHTML = CHEVRON_RIGHT_SVG;
          chevronBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (expandedIds.has(folder.id)) {
              expandedIds.delete(folder.id);
            } else {
              expandedIds.add(folder.id);
            }
            saveExpandedIds();
            lastRenderKey = '';
            const cur = document.getElementById(SIDEBAR_TREE_ID);
            if (cur && latestSettings) {
              lastRenderKey = buildRenderKey(latestSettings);
              renderTree(cur);
            }
          });
        }

        const icon = document.createElement('span');
        icon.className = 'ytc-sst-icon';
        icon.innerHTML = FOLDER_ICON_SVG;

        const label = document.createElement('span');
        label.className = 'ytc-sst-label';
        label.textContent = folder.name;

        const count = subtreeCountMap.get(folder.id) ?? 0;
        const badge = document.createElement('span');
        badge.className = 'ytc-sst-count';
        badge.textContent = String(count);

        row.append(chevronBtn, icon, label, badge);

        row.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopPropagation();
          openSubscriptionFolderFeedPage({ kind: 'folder', folderId: folder.id });
        });

        treeWrap.appendChild(row);

        if (hasChildren && isExpanded) {
          renderNodes(folder.id, depth + 1);
        }
      }
    };

    renderNodes(null, 0);
  }

  frag.appendChild(treeWrap);

  container.textContent = '';
  container.appendChild(frag);
}

/**
 * ビュー変更時に再描画する
 */
function refreshTree(): void {
  const container = ensureSectionAndTree();
  if (!container || !latestSettings) return;
  syncAccordionVisualState();
  if (!isGuideDrawerOpen()) return;
  const nextKey = buildRenderKey(latestSettings);
  if (nextKey === lastRenderKey && container.childElementCount > 0) return;
  lastRenderKey = nextKey;
  renderTree(container);
}

/**
 * ミニサイドバーの登録チャンネル押下時に、右画面を変えずにフルサイズ展開サイドバーを開いてフォルダ一覧を表示する
 */
function openFullSidebarForSubscriptions(): void {
  if (!accordionOpen) {
    accordionOpen = true;
    saveAccordionOpen();
  }
  const drawer = document.querySelector<HTMLElement>('tp-yt-app-drawer#guide');
  if (drawer && !drawer.hasAttribute('opened')) {
    const toggleBtn = document.querySelector<HTMLElement>(
      'ytd-masthead #guide-button button, ytd-masthead #guide-button #button, #guide-button button, #guide-button #button',
    );
    toggleBtn?.click();
    return;
  }
  refreshTree();
}

/**
 * 展開サイドバーの登録チャンネルセクション（独自ヘッダー＋蛇腹＋フォルダツリー）を適用・同期する
 */
export function applySubscriptionSidebarTree(
  settings: ExtensionSettings,
  _onUpdateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  latestSettings = settings;
  ensureDrawerObserver();

  if (!viewListenerAttached) {
    viewListenerAttached = true;
    window.addEventListener('ytc-sub-view-changed', () => {
      refreshTree();
    });
    window.addEventListener('ytc-subscriptions-button-click', () => {
      openFullSidebarForSubscriptions();
    });
  }

  const container = ensureSectionAndTree();
  ensureMiniSidebarSubsButton();
  if (container && isGuideDrawerOpen()) {
    const nextKey = buildRenderKey(settings);
    if (nextKey !== lastRenderKey || container.childElementCount === 0) {
      lastRenderKey = nextKey;
      renderTree(container);
    }
  }

  // 初回のみバックグラウンドで登録チャンネル一覧を取得して件数バッジを更新
  if (!channelsLoadedOnce && !loadingChannels) {
    loadingChannels = true;
    void loadSubscribedChannels(false)
      .then((channels) => {
        channelsLoadedOnce = true;
        if (channels.length > 0) {
          channelsCache = channels;
          refreshTree();
        }
      })
      .finally(() => {
        loadingChannels = false;
      });
  }
}

/**
 * サイドバーの登録チャンネルセクションを削除する
 */
export function removeSubscriptionSidebarTree(): void {
  lastRenderKey = '';
  const section = document.getElementById(SIDEBAR_SECTION_ID);
  if (section) {
    section.remove();
  }
}
