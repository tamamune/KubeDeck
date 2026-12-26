import { ExtensionSettings, SubscriptionFolder } from '../../shared/types';
import { getCachedSubscribedChannels } from '../subscriptionsFetcher';
import { getActiveProfileContext } from './playerProfileManager';

const BTN_CLASS = 'ytc-watch-folder-btn';
const POPOVER_ID = 'ytc-watch-folder-popover';

const FOLDER_SVG = `
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
  </svg>
`;

const CHEVRON_SVG = `
  <svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true">
    <path d="M7.41 8.59 12 13.17l4.59-4.58L18 10l-6 6-6-6z"/>
  </svg>
`;

interface ResolvedChannel {
  preferredKey: string;
  candidateKeys: Set<string>;
  channelTitle: string;
}

let activeMode: 'watch' | 'channel' | null = null;
let activeVideoId = '';
let activeChannelBasePath = '';
let latestSettings: ExtensionSettings | null = null;
let latestUpdateCb: ((patch: Partial<ExtensionSettings>) => void) | null = null;
let buttonEl: HTMLButtonElement | null = null;
let popoverEl: HTMLElement | null = null;
let listenersAttached = false;

const CHANNEL_PATH_PATTERNS = [
  /^\/(@[^/]+)/i,
  /^\/(channel\/[^/]+)/i,
  /^\/(c\/[^/]+)/i,
  /^\/(user\/[^/]+)/i,
];

function normalizeChannelKey(raw: string): string {
  return raw.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
}

/**
 * URL pathname からチャンネルページのベースパス（例: /@handle, /channel/UC...）を抽出する
 */
function extractChannelBasePath(pathname: string): string {
  for (const re of CHANNEL_PATH_PATTERNS) {
    const m = pathname.match(re);
    if (m) return `/${m[1]}`;
  }
  return '';
}

/**
 * 表示中のチャンネルページ（ytd-browse[page-subtype="channels"]）を返す
 */
function getActiveChannelBrowse(): HTMLElement | null {
  const nonHidden = document.querySelector<HTMLElement>(
    'ytd-browse[page-subtype="channels"]:not([hidden])',
  );
  if (nonHidden) return nonHidden;
  const all = document.querySelectorAll<HTMLElement>('ytd-browse[page-subtype="channels"]');
  for (const el of all) {
    const rect = el.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) return el;
  }
  return null;
}

/**
 * チャンネルページヘッダーのアクションボタン行（登録済み／メンバーになる等のコンテナ）を探す
 */
function findChannelActionContainer(browse: HTMLElement): HTMLElement | null {
  return (
    browse.querySelector<HTMLElement>('yt-page-header-view-model yt-flexible-actions-view-model') ??
    browse.querySelector<HTMLElement>('yt-flexible-actions-view-model') ??
    browse.querySelector<HTMLElement>('.yt-flexible-actions-view-model-wiz__action-row') ??
    browse.querySelector<HTMLElement>('yt-page-header-view-model yt-subscribe-button-view-model')
      ?.parentElement ??
    browse.querySelector<HTMLElement>('#channel-header #buttons')
  );
}

/**
 * チャンネルページのベースパスとDOMからチャンネル情報を解決する
 */
function resolveChannelPageInfo(basePath: string): ResolvedChannel | null {
  const normBase = normalizeChannelKey(basePath);
  if (!normBase) return null;

  const idMatch = basePath.match(/^\/channel\/(UC[\w-]+)/i);
  let channelId = idMatch ? idMatch[1] : '';

  if (!channelId) {
    const cached = getCachedSubscribedChannels();
    if (cached) {
      const hit = cached.find((ch) => normalizeChannelKey(ch.href) === normBase);
      if (hit?.channelId) {
        channelId = hit.channelId;
      }
    }
  }

  const browse = getActiveChannelBrowse();
  const titleEl =
    browse?.querySelector<HTMLElement>('yt-page-header-view-model h1') ??
    browse?.querySelector<HTMLElement>('#channel-header #text.ytd-channel-name');
  const channelTitle = titleEl?.textContent?.trim() ?? '';

  const preferredKey = channelId ? `/channel/${channelId.toLowerCase()}` : normBase;
  const candidateKeys = new Set<string>([preferredKey, normBase]);
  if (channelId) {
    candidateKeys.add(channelId.toLowerCase());
    candidateKeys.add(`/channel/${channelId.toLowerCase()}`);
  }

  return {
    preferredKey,
    candidateKeys,
    channelTitle: channelTitle || basePath,
  };
}

/**
 * 現在のコンテキスト（視聴ページ / チャンネルページ）に応じたチャンネル情報を解決する
 */
function resolveActiveChannel(): ResolvedChannel | null {
  if (activeMode === 'channel') {
    return activeChannelBasePath ? resolveChannelPageInfo(activeChannelBasePath) : null;
  }
  if (activeMode === 'watch') {
    return resolveCurrentChannel();
  }
  return null;
}

/**
 * 現在の視聴ページからチャンネルの保存用優先キー・照合用候補キー・表示名を解決する
 */
function resolveCurrentChannel(): ResolvedChannel | null {
  const ctx = getActiveProfileContext();
  const useCtx = ctx.videoId !== '' && ctx.videoId === activeVideoId;

  const link =
    document.querySelector<HTMLAnchorElement>('ytd-watch-metadata ytd-channel-name a[href]') ??
    document.querySelector<HTMLAnchorElement>('#owner ytd-channel-name a[href]');
  const domHref = link?.getAttribute('href') ?? '';
  const domTitle = link?.textContent?.trim() ?? '';
  const domIdMatch = domHref.match(/\/channel\/(UC[\w-]+)/i);

  let channelId = (useCtx ? ctx.channelId : '') || (domIdMatch ? domIdMatch[1] : '');
  const channelHref = (useCtx ? ctx.channelKey : '') || domHref;
  const channelTitle = (useCtx ? ctx.channelTitle : '') || domTitle;

  const normHref = channelHref ? normalizeChannelKey(channelHref) : '';
  if (!channelId && normHref) {
    const cached = getCachedSubscribedChannels();
    if (cached) {
      const hit = cached.find((ch) => normalizeChannelKey(ch.href) === normHref);
      if (hit?.channelId) {
        channelId = hit.channelId;
      }
    }
  }

  const preferredKey = channelId
    ? `/channel/${channelId.toLowerCase()}`
    : normHref;
  if (!preferredKey) return null;

  const candidateKeys = new Set<string>();
  candidateKeys.add(preferredKey);
  if (normHref) candidateKeys.add(normHref);
  if (channelId) {
    candidateKeys.add(channelId.toLowerCase());
    candidateKeys.add(`/channel/${channelId.toLowerCase()}`);
  }

  return {
    preferredKey,
    candidateKeys,
    channelTitle: channelTitle || preferredKey,
  };
}

/**
 * チャンネルが所属しているすべてのフォルダを返す
 */
function findAssignedFolders(
  folders: SubscriptionFolder[],
  candidateKeys: Set<string>,
): SubscriptionFolder[] {
  return folders.filter((folder) =>
    folder.channelKeys.some((k) => candidateKeys.has(normalizeChannelKey(k))),
  );
}

/**
 * フォルダ一覧を親子階層の深さ順にフラット化する
 */
function flattenFoldersByHierarchy(
  folders: SubscriptionFolder[],
): Array<{ folder: SubscriptionFolder; depth: number }> {
  const byParent = new Map<string | null, SubscriptionFolder[]>();
  const idSet = new Set(folders.map((f) => f.id));
  for (const folder of folders) {
    const key = folder.parentId && idSet.has(folder.parentId) ? folder.parentId : null;
    const list = byParent.get(key) ?? [];
    list.push(folder);
    byParent.set(key, list);
  }

  const out: Array<{ folder: SubscriptionFolder; depth: number }> = [];
  const visited = new Set<string>();
  const visit = (parentId: string | null, depth: number) => {
    for (const f of byParent.get(parentId) ?? []) {
      if (visited.has(f.id)) continue;
      visited.add(f.id);
      out.push({ folder: f, depth });
      visit(f.id, depth + 1);
    }
  };
  visit(null, 0);
  // 念のため循環などで未訪問のフォルダも末尾に追加
  for (const f of folders) {
    if (!visited.has(f.id)) {
      out.push({ folder: f, depth: 0 });
    }
  }
  return out;
}

function commitFolders(nextFolders: SubscriptionFolder[], channel: ResolvedChannel): void {
  if (!latestSettings || !latestUpdateCb) return;
  const nextSubscriptionFolders = {
    ...latestSettings.subscriptionFolders,
    folders: nextFolders,
  };
  latestSettings = {
    ...latestSettings,
    subscriptionFolders: nextSubscriptionFolders,
  };
  latestUpdateCb({ subscriptionFolders: nextSubscriptionFolders });
  if (buttonEl) {
    updateButtonState(buttonEl);
  }
  if (popoverEl) {
    const prevList = popoverEl.querySelector<HTMLElement>('.ytc-wfp-list');
    const prevScrollTop = prevList?.scrollTop ?? 0;
    renderPopoverContent(popoverEl, channel);
    const nextList = popoverEl.querySelector<HTMLElement>('.ytc-wfp-list');
    if (nextList) {
      nextList.scrollTop = prevScrollTop;
    }
  }
}

/**
 * 指定フォルダにおけるチャンネルの所属状態をトグルする（他フォルダの所属は維持）
 */
function toggleChannelInFolder(channel: ResolvedChannel, targetFolderId: string): void {
  if (!latestSettings) return;
  const nextFolders = latestSettings.subscriptionFolders.folders.map((folder) => {
    if (folder.id !== targetFolderId) return folder;
    const exists = folder.channelKeys.some((k) =>
      channel.candidateKeys.has(normalizeChannelKey(k)),
    );
    const filtered = folder.channelKeys.filter(
      (k) => !channel.candidateKeys.has(normalizeChannelKey(k)),
    );
    return {
      ...folder,
      channelKeys: exists ? filtered : [...filtered, channel.preferredKey],
    };
  });
  commitFolders(nextFolders, channel);
}

/**
 * 全フォルダからチャンネルを除外し、未分類にする
 */
function clearChannelFromAllFolders(channel: ResolvedChannel): void {
  if (!latestSettings) return;
  const nextFolders = latestSettings.subscriptionFolders.folders.map((folder) => ({
    ...folder,
    channelKeys: folder.channelKeys.filter(
      (k) => !channel.candidateKeys.has(normalizeChannelKey(k)),
    ),
  }));
  commitFolders(nextFolders, channel);
}

/**
 * 新規フォルダを作成してその場でチャンネルを登録する（他フォルダの所属は維持）
 */
function createFolderAndAssign(channel: ResolvedChannel, rawName: string): void {
  if (!latestSettings) return;
  const name = rawName.trim();
  if (!name) return;

  const newId = `folder_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const newFolder: SubscriptionFolder = {
    id: newId,
    name,
    parentId: null,
    channelKeys: [channel.preferredKey],
    collapsed: false,
  };
  commitFolders([...latestSettings.subscriptionFolders.folders, newFolder], channel);
}

function handleDocumentMouseDown(e: MouseEvent): void {
  if (!popoverEl) return;
  const target = e.target as Node | null;
  if (!target) return;
  if (popoverEl.contains(target) || buttonEl?.contains(target)) return;
  closePopover();
}

function handleDocumentKeyDown(e: KeyboardEvent): void {
  if (e.key === 'Escape' && popoverEl) {
    closePopover();
  }
}

function handleViewportChange(e: Event): void {
  if (e.type === 'scroll' && e.target instanceof Node && popoverEl?.contains(e.target)) {
    return;
  }
  if (popoverEl) {
    closePopover();
  }
}

function attachGlobalListeners(): void {
  if (listenersAttached) return;
  listenersAttached = true;
  document.addEventListener('mousedown', handleDocumentMouseDown, true);
  document.addEventListener('keydown', handleDocumentKeyDown, true);
  window.addEventListener('scroll', handleViewportChange, { passive: true, capture: true });
  window.addEventListener('resize', handleViewportChange, { passive: true });
}

function detachGlobalListeners(): void {
  if (!listenersAttached) return;
  listenersAttached = false;
  document.removeEventListener('mousedown', handleDocumentMouseDown, true);
  document.removeEventListener('keydown', handleDocumentKeyDown, true);
  window.removeEventListener('scroll', handleViewportChange, true);
  window.removeEventListener('resize', handleViewportChange);
}

function closePopover(): void {
  if (popoverEl) {
    popoverEl.remove();
    popoverEl = null;
  }
  buttonEl?.setAttribute('aria-expanded', 'false');
  buttonEl?.classList.remove('is-open');
  detachGlobalListeners();
}

function positionPopover(popover: HTMLElement, anchor: HTMLElement): void {
  const rect = anchor.getBoundingClientRect();
  const popRect = popover.getBoundingClientRect();
  const margin = 12;

  let left = rect.left;
  left = Math.max(margin, Math.min(left, window.innerWidth - popRect.width - margin));

  let top = rect.bottom + 8;
  if (top + popRect.height > window.innerHeight - margin) {
    top = Math.max(margin, rect.top - popRect.height - 8);
  }

  popover.style.left = `${Math.round(left)}px`;
  popover.style.top = `${Math.round(top)}px`;
}

function renderPopoverContent(popover: HTMLElement, channel: ResolvedChannel): void {
  if (!latestSettings) return;
  const folders = latestSettings.subscriptionFolders.folders;
  const assignedFolders = findAssignedFolders(folders, channel.candidateKeys);
  const assignedIdSet = new Set(assignedFolders.map((f) => f.id));

  popover.innerHTML = '';

  // ヘッダー
  const header = document.createElement('div');
  header.className = 'ytc-wfp-header';
  const titleEl = document.createElement('span');
  titleEl.className = 'ytc-wfp-title';
  titleEl.textContent = channel.channelTitle;
  titleEl.title = channel.channelTitle;
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ytc-wfp-close';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', '閉じる');
  closeBtn.addEventListener('click', () => closePopover());
  header.append(titleEl, closeBtn);
  popover.appendChild(header);

  // 選択肢リスト（複数選択対応）
  const list = document.createElement('div');
  list.className = 'ytc-wfp-list';

  const makeClearItem = (): HTMLButtonElement => {
    const isUnassigned = assignedFolders.length === 0;
    const item = document.createElement('button');
    item.type = 'button';
    item.className = `ytc-wfp-item${isUnassigned ? ' is-active' : ''}`;
    const check = document.createElement('span');
    check.className = 'ytc-wfp-check';
    check.textContent = isUnassigned ? '✓' : '';
    const label = document.createElement('span');
    label.className = 'ytc-wfp-item-label';
    label.textContent = '未分類（すべて外す）';
    item.append(check, label);
    item.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const latestCh = resolveActiveChannel() ?? channel;
      clearChannelFromAllFolders(latestCh);
    });
    return item;
  };

  const makeFolderItem = (
    folder: SubscriptionFolder,
    isActive: boolean,
    depth: number,
  ): HTMLButtonElement => {
    const item = document.createElement('button');
    item.type = 'button';
    item.className = `ytc-wfp-item${isActive ? ' is-active' : ''}`;
    item.setAttribute('role', 'menuitemcheckbox');
    item.setAttribute('aria-checked', String(isActive));
    if (depth > 0) {
      item.style.paddingLeft = `${12 + Math.min(depth, 5) * 14}px`;
    }
    const checkbox = document.createElement('span');
    checkbox.className = `ytc-wfp-checkbox${isActive ? ' is-checked' : ''}`;
    checkbox.textContent = isActive ? '✓' : '';
    const label = document.createElement('span');
    label.className = 'ytc-wfp-item-label';
    label.textContent = folder.name;
    item.append(checkbox, label);
    item.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const latestCh = resolveActiveChannel() ?? channel;
      toggleChannelInFolder(latestCh, folder.id);
    });
    return item;
  };

  list.appendChild(makeClearItem());

  const divider = document.createElement('div');
  divider.className = 'ytc-wfp-divider';
  list.appendChild(divider);

  const flatFolders = flattenFoldersByHierarchy(folders);
  if (flatFolders.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'ytc-wfp-empty';
    empty.textContent = 'フォルダがありません。下から新規作成できます。';
    list.appendChild(empty);
  } else {
    for (const { folder, depth } of flatFolders) {
      list.appendChild(makeFolderItem(folder, assignedIdSet.has(folder.id), depth));
    }
  }
  popover.appendChild(list);

  // 新規フォルダ作成フォーム
  const footer = document.createElement('form');
  footer.className = 'ytc-wfp-footer';
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'ytc-wfp-input';
  input.placeholder = '新規フォルダ名';
  const createBtn = document.createElement('button');
  createBtn.type = 'submit';
  createBtn.className = 'ytc-wfp-create-btn';
  createBtn.textContent = '作成して登録';
  footer.append(input, createBtn);
  footer.addEventListener('submit', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const rawName = input.value;
    if (!rawName.trim()) return;
    input.value = '';
    const latestCh = resolveActiveChannel() ?? channel;
    createFolderAndAssign(latestCh, rawName);
  });
  popover.appendChild(footer);
}

function openPopover(anchor: HTMLButtonElement): void {
  if (!latestSettings) return;
  const channel = resolveActiveChannel();
  if (!channel) return;

  closePopover();

  const popover = document.createElement('div');
  popover.id = POPOVER_ID;
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-label', 'フォルダ登録（複数選択可）');

  renderPopoverContent(popover, channel);

  document.body.appendChild(popover);
  popoverEl = popover;
  anchor.setAttribute('aria-expanded', 'true');
  anchor.classList.add('is-open');
  positionPopover(popover, anchor);
  attachGlobalListeners();
}

function updateButtonState(btn: HTMLButtonElement): void {
  if (!latestSettings) return;
  const channel = resolveActiveChannel();
  if (!channel) return;
  const assigned = findAssignedFolders(
    latestSettings.subscriptionFolders.folders,
    channel.candidateKeys,
  );
  const labelSpan = btn.querySelector<HTMLElement>('.ytc-watch-folder-btn-label');
  if (labelSpan) {
    if (assigned.length === 0) {
      labelSpan.textContent = 'フォルダ登録';
    } else if (assigned.length === 1) {
      labelSpan.textContent = assigned[0].name;
    } else {
      labelSpan.textContent = `${assigned[0].name} +${assigned.length - 1}`;
    }
  }
  btn.classList.toggle('is-assigned', assigned.length > 0);
  btn.title =
    assigned.length > 0
      ? `所属フォルダ: ${assigned.map((f) => f.name).join(', ')}（クリックして追加・解除）`
      : 'このチャンネルをフォルダに登録（複数選択可）';
}

function createFolderButton(extraClass?: string): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = extraClass ? `${BTN_CLASS} ${extraClass}` : BTN_CLASS;
  btn.setAttribute('aria-haspopup', 'dialog');
  btn.setAttribute('aria-expanded', 'false');

  const icon = document.createElement('span');
  icon.className = 'ytc-watch-folder-btn-icon';
  icon.innerHTML = FOLDER_SVG;

  const label = document.createElement('span');
  label.className = 'ytc-watch-folder-btn-label';
  label.textContent = 'フォルダ登録';

  const chevron = document.createElement('span');
  chevron.className = 'ytc-watch-folder-btn-chevron';
  chevron.innerHTML = CHEVRON_SVG;

  btn.append(icon, label, chevron);
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (popoverEl) {
      closePopover();
    } else {
      openPopover(btn);
    }
  });

  return btn;
}

function ensureButtonMounted(): void {
  if (!latestSettings || activeMode !== 'watch' || !activeVideoId) return;
  const channel = resolveActiveChannel();
  if (!channel) return;

  const owner =
    document.querySelector<HTMLElement>('ytd-watch-metadata #owner') ??
    document.querySelector<HTMLElement>('#owner');
  if (!owner) return;

  const existing = owner.querySelector<HTMLButtonElement>(`.${BTN_CLASS}`);
  if (existing) {
    buttonEl = existing;
    updateButtonState(existing);
    return;
  }

  buttonEl?.remove();
  const btn = createFolderButton();
  owner.appendChild(btn);
  buttonEl = btn;
  updateButtonState(btn);
}

function resetChannelFolderButton(): void {
  closePopover();
  if (buttonEl) {
    buttonEl.remove();
    buttonEl = null;
  }
  activeChannelBasePath = '';
  if (activeMode === 'channel') {
    activeMode = null;
  }
}

/**
 * チャンネルページのアクション行にフォルダ登録ボタンを配置・更新する
 */
export function applyChannelFolderButton(
  settings: ExtensionSettings,
  updateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  const basePath = extractChannelBasePath(location.pathname);
  if (!basePath) {
    if (activeMode === 'channel') {
      resetChannelFolderButton();
    }
    return;
  }

  if (activeMode !== 'channel' || activeChannelBasePath !== basePath) {
    closePopover();
    if (buttonEl) {
      buttonEl.remove();
      buttonEl = null;
    }
  }

  activeMode = 'channel';
  activeChannelBasePath = basePath;
  latestSettings = settings;
  latestUpdateCb = updateSettings;

  const browse = getActiveChannelBrowse();
  if (!browse) return;
  const container = findChannelActionContainer(browse);
  if (!container) return;

  const existing = container.querySelector<HTMLButtonElement>(`.${BTN_CLASS}`);
  if (existing) {
    buttonEl = existing;
    updateButtonState(existing);
    return;
  }

  buttonEl?.remove();
  const btn = createFolderButton('ytc-channel-folder-btn');
  container.appendChild(btn);
  buttonEl = btn;
  updateButtonState(btn);
}

/**
 * 視聴ページのチャンネル行にフォルダ登録ボタンを配置・更新する
 */
export function updateWatchFolderButton(
  videoId: string,
  settings: ExtensionSettings,
  updateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  if (activeMode !== 'watch' || (activeVideoId && activeVideoId !== videoId)) {
    closePopover();
    if (activeMode === 'channel' && buttonEl) {
      buttonEl.remove();
      buttonEl = null;
    }
  }
  activeMode = 'watch';
  activeVideoId = videoId;
  latestSettings = settings;
  latestUpdateCb = updateSettings;
  ensureButtonMounted();
}

/**
 * プロファイル解決完了後などにボタン表示を再同期する
 */
export function refreshWatchFolderButton(): void {
  if (activeMode === 'watch') {
    ensureButtonMounted();
  }
}

/**
 * ページ遷移時・視聴ページ離脱時にボタンとポップオーバーを破棄する
 */
export function resetWatchFolderButton(): void {
  if (activeMode !== 'watch') return;
  closePopover();
  if (buttonEl) {
    buttonEl.remove();
    buttonEl = null;
  }
  activeVideoId = '';
  activeMode = null;
}
