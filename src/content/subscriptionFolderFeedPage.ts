import { PRESET_CHANNEL_NAMES } from '../shared/presetFolderChannels';
import { ExtensionSettings, SubscriptionFolder } from '../shared/types';
import { applyDummyThumbnails } from './dummyThumbnails';
import { ensureSubscriptionsHubCss } from './lazyStyles';
import {
  CUSTOM_VIEW_RESTORE_EVENT,
  CustomViewHistoryState,
  pushCustomViewHistory,
} from './customViewHistory';
import { closePlaylistDeck } from './playlistDeck';
import { closeSettingsModal } from './settingsModal';
import {
  closeSubscriptionFoldersPage,
  openSubscriptionFoldersPage,
} from './subscriptionFoldersPage';
import {
  fetchChannelRecentVideos,
  fetchSubscriptionFeedVideos,
  loadSubscribedChannels,
  SubscribedChannelItem,
  SubscriptionVideoItem,
} from './subscriptionsFetcher';
import { applyThumbnailEnhancements } from './thumbnailEnhancements';
import { rydScan } from './rydBadge';

export type FolderFeedView =
  | { kind: 'all' }
  | { kind: 'unassigned' }
  | { kind: 'folder'; folderId: string };

const FOLDER_FEED_PAGE_ID = 'ytc-sub-folder-feed-page';

const FOLDER_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
  </svg>
`;

const SUPPLEMENT_TRIGGER_COUNT = 16;
const SUPPLEMENT_SMALL_FOLDER_LIMIT = 15;
const SUPPLEMENT_MAX_CHANNELS = 12;
const SUPPLEMENT_CONCURRENCY = 4;

let pageOpen = false;
let currentView: FolderFeedView = { kind: 'all' };
let latestSettings: ExtensionSettings | null = null;
let closeEventBound = false;
let openEventsBound = false;

let channelsCache: SubscribedChannelItem[] = [];
let feedVideosCache: SubscriptionVideoItem[] = [];
const supplementalVideosByKey = new Map<string, SubscriptionVideoItem[]>();
let loadingFeed = false;
let fetchingMoreFeed = false;
let loadingSupplemental = false;
let lastError: string | null = null;
let loadRequestId = 0;
let lastRenderKey = '';
let supplementalVersion = 0;
let renderTimer: number | null = null;

/**
 * フォルダ動画フィードの再描画判定キーを軽量に生成する
 */
function buildRenderKey(settings: ExtensionSettings): string {
  const viewKey =
    currentView.kind === 'folder' ? `folder:${currentView.folderId}` : currentView.kind;
  const folderSig = settings.subscriptionFolders.folders
    .map((f) => `${f.id}:${f.parentId ?? ''}:${f.name}:${f.channelKeys.length}`)
    .join('|');
  return [
    viewKey,
    loadingFeed ? 1 : 0,
    fetchingMoreFeed ? 1 : 0,
    loadingSupplemental ? 1 : 0,
    lastError ?? '',
    channelsCache.length,
    feedVideosCache.length,
    supplementalVersion,
    settings.dummyThumbnails ? 1 : 0,
    settings.quickAddPlaylistEnabled ? 1 : 0,
    settings.quickAddPlaylistId,
    settings.showSubscriptionStatusLine ? 1 : 0,
    folderSig,
  ].join('::');
}

/**
 * 保留中の遅延再描画タイマーを解除する
 */
function clearScheduledRender(): void {
  if (renderTimer !== null) {
    window.clearTimeout(renderTimer);
    renderTimer = null;
  }
}

/**
 * 連続更新をまとめて遅延再描画する
 */
function scheduleRender(delayMs = 150): void {
  if (renderTimer !== null || !pageOpen) return;
  renderTimer = window.setTimeout(() => {
    renderTimer = null;
    if (pageOpen) {
      renderPage();
    }
  }, delayMs);
}

/**
 * チャンネル href を比較用の正規化キーに変換する
 */
function normalizeChannelKey(href: string): string {
  return href.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
}

/**
 * チャンネルが持つ照合キー（/channel/<id> と正規化 href）を返す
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
 * 動画が持つ照合キー（/channel/<id> と正規化 channelUrl）を返す
 */
function getVideoLookupKeys(v: SubscriptionVideoItem): string[] {
  const keys: string[] = [];
  if (v.channelId) {
    keys.push(`/channel/${v.channelId.toLowerCase()}`);
  }
  if (v.channelUrl) {
    const urlKey = normalizeChannelKey(v.channelUrl);
    if (urlKey && !keys.includes(urlKey)) {
      keys.push(urlKey);
    }
  }
  return keys;
}

/**
 * ネイティブプレビュー停止イベントを発火する
 */
function dispatchTerminatePreview(): void {
  const host = document.querySelector<HTMLElement>('ytd-app') ?? document.body;
  host?.dispatchEvent(
    new CustomEvent('yt-action', {
      bubbles: true,
      cancelable: false,
      composed: true,
      detail: {
        actionName: 'yt-terminate-video-preview-action',
        optionalAction: false,
        args: null,
        returnValue: [],
      },
    }),
  );
}

/**
 * ytd-page-manager 配下にページコンテナを確保する
 */
function ensurePageContainer(): HTMLElement | null {
  let page = document.getElementById(FOLDER_FEED_PAGE_ID);
  if (page) return page;

  const pageManager = document.querySelector<HTMLElement>('ytd-page-manager');
  if (!pageManager) return null;

  page = document.createElement('div');
  page.id = FOLDER_FEED_PAGE_ID;
  pageManager.appendChild(page);
  return page;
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
 * 指定フォルダ自身および全子孫フォルダに含まれるチャンネルキーを収集する
 */
function collectFolderSubtreeKeys(
  folders: SubscriptionFolder[],
  folderId: string,
): string[] {
  const byParent = new Map<string | null, SubscriptionFolder[]>();
  for (const f of folders) {
    const pid = f.parentId ?? null;
    const list = byParent.get(pid) ?? [];
    list.push(f);
    byParent.set(pid, list);
  }
  const byId = new Map(folders.map((f) => [f.id, f]));
  const keys = new Set<string>();
  const visited = new Set<string>();

  const visit = (id: string) => {
    if (visited.has(id)) return;
    visited.add(id);
    const self = byId.get(id);
    if (self) {
      for (const k of self.channelKeys) {
        keys.add(k);
      }
    }
    for (const child of byParent.get(id) ?? []) {
      visit(child.id);
    }
  };
  visit(folderId);
  return Array.from(keys);
}

/**
 * フォルダと配下すべての合計チャンネル数を返す
 */
function countFolderTotalChannels(
  folders: SubscriptionFolder[],
  folderId: string,
): number {
  return collectFolderSubtreeKeys(folders, folderId).length;
}

/**
 * 現在のビューに所属するチャンネルキー集合・名前集合・チャンネル情報配列を解決する
 */
function resolveTargetChannels(
  view: FolderFeedView,
  folders: SubscriptionFolder[],
): {
  targetKeySet: Set<string>;
  targetNameSet: Set<string>;
  targetKeys: string[];
  channelByKey: Map<string, SubscribedChannelItem>;
  channelByName: Map<string, SubscribedChannelItem>;
} {
  const channelByKey = new Map<string, SubscribedChannelItem>();
  const channelByName = new Map<string, SubscribedChannelItem>();
  for (const ch of channelsCache) {
    for (const k of getChannelLookupKeys(ch)) {
      channelByKey.set(k, ch);
    }
    if (ch.title) {
      channelByName.set(ch.title.trim().toLowerCase(), ch);
    }
  }

  const targetKeySet = new Set<string>();
  const targetNameSet = new Set<string>();

  if (view.kind === 'all') {
    for (const ch of channelsCache) {
      for (const k of getChannelLookupKeys(ch)) targetKeySet.add(k);
      if (ch.title) targetNameSet.add(ch.title.trim().toLowerCase());
    }
  } else if (view.kind === 'unassigned') {
    const assigned = new Set<string>();
    for (const f of folders) {
      for (const k of f.channelKeys) assigned.add(k);
    }
    for (const ch of channelsCache) {
      const keys = getChannelLookupKeys(ch);
      if (keys.some((k) => assigned.has(k))) continue;
      for (const k of keys) targetKeySet.add(k);
      if (ch.title) targetNameSet.add(ch.title.trim().toLowerCase());
    }
  } else {
    const rawKeys = collectFolderSubtreeKeys(folders, view.folderId);
    for (const k of rawKeys) {
      targetKeySet.add(k);
      const ch = channelByKey.get(k);
      if (ch) {
        for (const ck of getChannelLookupKeys(ch)) targetKeySet.add(ck);
        if (ch.title) targetNameSet.add(ch.title.trim().toLowerCase());
      }
      const presetName = PRESET_CHANNEL_NAMES[k];
      if (presetName) {
        targetNameSet.add(presetName.trim().toLowerCase());
      }
    }
  }

  return {
    targetKeySet,
    targetNameSet,
    targetKeys: Array.from(targetKeySet),
    channelByKey,
    channelByName,
  };
}

/**
 * 動画が対象チャンネル集合に一致するか判定する
 */
function doesVideoMatchTarget(
  video: SubscriptionVideoItem,
  targetKeySet: Set<string>,
  targetNameSet: Set<string>,
): boolean {
  const vKeys = getVideoLookupKeys(video);
  if (vKeys.some((k) => targetKeySet.has(k))) return true;
  if (video.channelName && targetNameSet.has(video.channelName.trim().toLowerCase())) {
    return true;
  }
  return false;
}

/**
 * フィード取得済み動画と補完取得動画をマージして重複排除・新着順に並べる
 */
function buildMatchedVideos(
  view: FolderFeedView,
  targetKeySet: Set<string>,
  targetNameSet: Set<string>,
): SubscriptionVideoItem[] {
  const seen = new Set<string>();
  const matched: SubscriptionVideoItem[] = [];

  const pushIfNew = (v: SubscriptionVideoItem) => {
    if (!v.videoId || seen.has(v.videoId)) return;
    seen.add(v.videoId);
    matched.push(v);
  };

  if (view.kind === 'all') {
    for (const v of feedVideosCache) pushIfNew(v);
  } else {
    for (const v of feedVideosCache) {
      if (doesVideoMatchTarget(v, targetKeySet, targetNameSet)) {
        pushIfNew(v);
      }
    }
  }

  for (const key of targetKeySet) {
    const extra = supplementalVideosByKey.get(key);
    if (!extra) continue;
    for (const v of extra) {
      pushIfNew(v);
    }
  }

  matched.sort((a, b) => a.ageSeconds - b.ageSeconds);
  return matched;
}

/**
 * span 生成ヘルパー
 */
function elSpan(className: string, text: string): HTMLSpanElement {
  const s = document.createElement('span');
  s.className = className;
  s.textContent = text;
  return s;
}

/**
 * ホーム風動画一覧ページ全体を描画する
 */
function renderPage(): void {
  if (!pageOpen || !latestSettings) return;
  const page = ensurePageContainer();
  if (!page) return;
  clearScheduledRender();

  const sf = latestSettings.subscriptionFolders;
  if (
    currentView.kind === 'folder' &&
    !sf.folders.some((f) => f.id === (currentView as { kind: 'folder'; folderId: string }).folderId)
  ) {
    currentView = { kind: 'all' };
  }

  lastRenderKey = buildRenderKey(latestSettings);

  const { targetKeySet, targetNameSet, channelByKey, channelByName } = resolveTargetChannels(
    currentView,
    sf.folders,
  );
  const videos = buildMatchedVideos(currentView, targetKeySet, targetNameSet);

  page.innerHTML = '';

  // ヘッダー
  const header = document.createElement('header');
  header.className = 'ytc-sff-header';

  const breadcrumbWrap = document.createElement('div');
  breadcrumbWrap.className = 'ytc-sff-breadcrumbs';

  let currentFolder: SubscriptionFolder | null = null;
  if (currentView.kind === 'all') {
    breadcrumbWrap.appendChild(elSpan('ytc-sff-title', 'すべての登録チャンネル'));
  } else if (currentView.kind === 'unassigned') {
    breadcrumbWrap.appendChild(elSpan('ytc-sff-title', '未分類のチャンネル'));
  } else {
    const chain = getFolderBreadcrumbs(sf.folders, currentView.folderId);
    currentFolder = chain[chain.length - 1] ?? null;
    chain.forEach((f, idx) => {
      if (idx > 0) {
        breadcrumbWrap.appendChild(elSpan('ytc-sff-bc-sep', '/'));
      }
      if (idx < chain.length - 1) {
        const bcBtn = document.createElement('button');
        bcBtn.type = 'button';
        bcBtn.className = 'ytc-sff-bc-link';
        bcBtn.textContent = f.name;
        bcBtn.addEventListener('click', () => {
          openSubscriptionFolderFeedPage({ kind: 'folder', folderId: f.id });
        });
        breadcrumbWrap.appendChild(bcBtn);
      } else {
        breadcrumbWrap.appendChild(elSpan('ytc-sff-title', f.name));
      }
    });
  }

  breadcrumbWrap.appendChild(elSpan('ytc-sff-count-badge', `${videos.length} 本`));
  if (fetchingMoreFeed || loadingSupplemental) {
    breadcrumbWrap.appendChild(
      elSpan(
        'ytc-sff-fetching-badge',
        loadingSupplemental ? 'チャンネル別に追加取得中...' : 'さらに取得中...',
      ),
    );
  }

  const actions = document.createElement('div');
  actions.className = 'ytc-sff-actions';

  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'ytc-sff-btn';
  refreshBtn.disabled = loadingFeed || loadingSupplemental;
  refreshBtn.textContent = loadingFeed || loadingSupplemental ? '更新中...' : '更新';
  refreshBtn.addEventListener('click', () => {
    void loadFeedAndSupplement(true);
  });

  const manageBtn = document.createElement('button');
  manageBtn.type = 'button';
  manageBtn.className = 'ytc-sff-btn';
  manageBtn.textContent = 'チャンネル整理';
  manageBtn.addEventListener('click', () => {
    openSubscriptionFoldersPage();
  });

  actions.append(refreshBtn, manageBtn);
  header.append(breadcrumbWrap, actions);
  page.appendChild(header);

  // 子フォルダがある場合はチップで切り替え表示
  if (currentFolder) {
    const subFolders = sf.folders.filter((f) => (f.parentId ?? null) === currentFolder!.id);
    if (subFolders.length > 0) {
      const strip = document.createElement('div');
      strip.className = 'ytc-sff-subfolders-strip';
      for (const sub of subFolders) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'ytc-sf-subfolder-chip';
        const iconSpan = document.createElement('span');
        iconSpan.className = 'ytc-sf-tree-icon';
        iconSpan.innerHTML = FOLDER_ICON_SVG;
        const nameSpan = document.createElement('span');
        nameSpan.textContent = sub.name;
        const countSpan = document.createElement('span');
        countSpan.className = 'ytc-sf-tree-count';
        countSpan.textContent = String(countFolderTotalChannels(sf.folders, sub.id));
        chip.append(iconSpan, nameSpan, countSpan);
        chip.addEventListener('click', () => {
          openSubscriptionFolderFeedPage({ kind: 'folder', folderId: sub.id });
        });
        strip.appendChild(chip);
      }
      page.appendChild(strip);
    }
  }

  // エラー・読み込み中・空状態
  if (lastError && videos.length === 0) {
    const errEl = document.createElement('div');
    errEl.className = 'ytc-sff-status is-error';
    errEl.textContent = lastError;
    page.appendChild(errEl);
    return;
  }

  if ((loadingFeed || loadingSupplemental) && videos.length === 0) {
    const loadingEl = document.createElement('div');
    loadingEl.className = 'ytc-sff-status';
    loadingEl.textContent = '動画を読み込んでいます...';
    page.appendChild(loadingEl);
    return;
  }

  if (videos.length === 0) {
    const emptyEl = document.createElement('div');
    emptyEl.className = 'ytc-sff-status';
    emptyEl.textContent =
      currentView.kind === 'folder' && targetKeySet.size === 0
        ? 'このフォルダにはまだチャンネルが登録されていません。'
        : '表示できる動画が見つかりませんでした。';
    page.appendChild(emptyEl);
    return;
  }

  // ホーム風動画グリッド
  const grid = document.createElement('div');
  grid.className = 'ytc-sff-grid';
  const gridFrag = document.createDocumentFragment();

  for (const video of videos) {
    const card = document.createElement('article');
    card.className = 'ytc-sff-card';
    card.dataset.ytcVideoId = video.videoId;
    card.dataset.ytcVideoTitle = video.title;

    const thumbLink = document.createElement('a');
    thumbLink.className = 'ytc-sff-thumb';
    thumbLink.href = video.watchUrl;
    thumbLink.setAttribute('aria-label', video.title);

    const img = document.createElement('img');
    img.src = video.thumbnailUrl;
    img.alt = video.title;
    img.loading = 'lazy';
    thumbLink.appendChild(img);

    if (video.durationText) {
      const durBadge = document.createElement('span');
      durBadge.className = `ytc-sff-duration-badge${video.isLive ? ' is-live' : ''}`;
      durBadge.textContent = video.durationText;
      thumbLink.appendChild(durBadge);
    }

    // チャンネルアバター解決
    const videoKeys = getVideoLookupKeys(video);
    let matchedChannel: SubscribedChannelItem | undefined;
    for (const k of videoKeys) {
      const hit = channelByKey.get(k);
      if (hit) {
        matchedChannel = hit;
        break;
      }
    }
    if (!matchedChannel && video.channelName) {
      matchedChannel = channelByName.get(video.channelName.trim().toLowerCase());
    }

    const metaRow = document.createElement('div');
    metaRow.className = 'ytc-sff-meta-row';

    const avatarLink = document.createElement('a');
    avatarLink.className = 'ytc-sff-avatar-link';
    avatarLink.href = video.channelUrl || matchedChannel?.href || video.watchUrl;
    avatarLink.setAttribute('aria-label', video.channelName || matchedChannel?.title || '');

    if (matchedChannel?.avatarUrl) {
      const avatarImg = document.createElement('img');
      avatarImg.className = 'ytc-sff-avatar';
      avatarImg.src = matchedChannel.avatarUrl;
      avatarImg.alt = '';
      avatarImg.loading = 'lazy';
      avatarLink.appendChild(avatarImg);
    } else {
      const avatarFallback = document.createElement('span');
      avatarFallback.className = 'ytc-sff-avatar-fallback';
      avatarFallback.textContent = (video.channelName || matchedChannel?.title || '?')
        .slice(0, 1)
        .toUpperCase();
      avatarLink.appendChild(avatarFallback);
    }

    const metaText = document.createElement('div');
    metaText.className = 'ytc-sff-meta-text';

    const videoTitle = document.createElement('a');
    videoTitle.className = 'ytc-sff-video-title';
    videoTitle.href = video.watchUrl;
    videoTitle.title = video.title;
    videoTitle.textContent = video.title;

    const channelLink = document.createElement('a');
    channelLink.className = 'ytc-sff-channel';
    channelLink.href = video.channelUrl || matchedChannel?.href || video.watchUrl;
    channelLink.textContent = video.channelName || matchedChannel?.title || '';

    const subLine = document.createElement('div');
    subLine.className = 'ytc-sff-subline';
    const subParts = [video.viewsText, video.publishedText].filter(Boolean);
    subLine.textContent = subParts.join(' • ');

    metaText.append(videoTitle, channelLink, subLine);
    metaRow.append(avatarLink, metaText);
    card.append(thumbLink, metaRow);
    gridFrag.appendChild(card);
  }

  grid.appendChild(gridFrag);
  page.appendChild(grid);
  if (latestSettings.dummyThumbnails) {
    applyDummyThumbnails(true);
  }
  applyThumbnailEnhancements(latestSettings, undefined, page);
  rydScan();
}

/**
 * フィード取得完了後、不足している対象チャンネルの /videos を同時4並列で補完取得する
 */
async function runSupplementalChannelFetch(requestId: number): Promise<void> {
  if (!latestSettings) return;
  if (currentView.kind === 'all') return;

  const { targetKeySet, targetNameSet, channelByKey } = resolveTargetChannels(
    currentView,
    latestSettings.subscriptionFolders.folders,
  );
  if (targetKeySet.size === 0) return;

  const matchedNow = buildMatchedVideos(currentView, targetKeySet, targetNameSet);

  // 既にフィードからヒットしたチャンネルキーを把握する
  const hitKeys = new Set<string>();
  for (const v of matchedNow) {
    for (const k of getVideoLookupKeys(v)) hitKeys.add(k);
  }

  // 対象フォルダに属するユニークなチャンネルリスト（1チャンネル1回だけ）
  const uniqueTargets: Array<{ key: string; path: string; channelId?: string; name?: string }> = [];
  const seenPaths = new Set<string>();

  for (const key of targetKeySet) {
    if (supplementalVideosByKey.has(key)) continue;
    const ch = channelByKey.get(key);
    const channelPath = ch?.href || key;
    if (!channelPath || (!channelPath.startsWith('/channel/') && !channelPath.startsWith('/@'))) {
      continue;
    }
    const normPath = normalizeChannelKey(channelPath);
    if (seenPaths.has(normPath)) continue;
    if (hitKeys.has(key) || hitKeys.has(normPath)) continue;
    if (ch?.channelId && hitKeys.has(`/channel/${ch.channelId.toLowerCase()}`)) continue;
    seenPaths.add(normPath);

    uniqueTargets.push({
      key,
      path: channelPath,
      channelId: ch?.channelId ?? (key.startsWith('/channel/') ? key.slice('/channel/'.length) : undefined),
      name: ch?.title ?? PRESET_CHANNEL_NAMES[key],
    });
  }

  const shouldSupplement =
    matchedNow.length < SUPPLEMENT_TRIGGER_COUNT ||
    (targetKeySet.size <= SUPPLEMENT_SMALL_FOLDER_LIMIT && uniqueTargets.length > 0);
  if (!shouldSupplement || uniqueTargets.length === 0) return;

  const queue = uniqueTargets.slice(0, SUPPLEMENT_MAX_CHANNELS);
  loadingSupplemental = true;
  renderPage();

  try {
    let cursor = 0;
    const worker = async () => {
      while (cursor < queue.length && requestId === loadRequestId && pageOpen) {
        const idx = cursor++;
        const item = queue[idx];
        const videos = await fetchChannelRecentVideos(item.path, item.channelId, item.name);
        if (requestId !== loadRequestId || !pageOpen) return;
        supplementalVideosByKey.set(item.key, videos);
        if (videos.length > 0) {
          supplementalVersion++;
          scheduleRender(150);
        }
      }
    };

    const workerCount = Math.min(SUPPLEMENT_CONCURRENCY, queue.length);
    await Promise.all(Array.from({ length: workerCount }, () => worker()));
  } finally {
    if (requestId === loadRequestId) {
      loadingSupplemental = false;
      clearScheduledRender();
      if (pageOpen) {
        renderPage();
      }
    }
  }
}

/**
 * 登録チャンネル一覧と動画フィードを取得し、必要に応じてチャンネル別補完を行う
 */
async function loadFeedAndSupplement(force = false): Promise<void> {
  const requestId = ++loadRequestId;
  loadingFeed = true;
  fetchingMoreFeed = false;
  lastError = null;
  if (force) {
    supplementalVideosByKey.clear();
    supplementalVersion++;
  }
  renderPage();

  try {
    if (channelsCache.length === 0 || force) {
      const channels = await loadSubscribedChannels(force);
      if (requestId !== loadRequestId) return;
      if (channels.length > 0) {
        channelsCache = channels;
      }
    }

    await fetchSubscriptionFeedVideos(force, (partialVideos, done) => {
      if (requestId !== loadRequestId || !pageOpen) return;
      const wasEmpty = feedVideosCache.length === 0;
      feedVideosCache = partialVideos;
      fetchingMoreFeed = !done;
      if (wasEmpty || done) {
        renderPage();
      } else {
        scheduleRender(180);
      }
    });

    if (requestId !== loadRequestId || !pageOpen) return;
    loadingFeed = false;
    fetchingMoreFeed = false;
    renderPage();

    await runSupplementalChannelFetch(requestId);
  } catch (err) {
    if (requestId !== loadRequestId) return;
    lastError =
      err instanceof Error ? err.message : '動画一覧の取得に失敗しました。';
  } finally {
    if (requestId === loadRequestId) {
      loadingFeed = false;
      fetchingMoreFeed = false;
      if (pageOpen) {
        renderPage();
      }
    }
  }
}

/**
 * 現在表示中のフォルダ動画フィードのビューを返す（閉じている場合は null）
 */
export function getActiveSubscriptionFolderFeedView(): FolderFeedView | null {
  return pageOpen ? currentView : null;
}

/**
 * フォルダ別ホーム風動画一覧ページを開く
 */
export function openSubscriptionFolderFeedPage(
  view: FolderFeedView,
  options?: { fromHistory?: boolean },
): void {
  ensureSubscriptionsHubCss();
  dispatchTerminatePreview();
  closePlaylistDeck();
  closeSubscriptionFoldersPage();
  closeSettingsModal();

  if (!options?.fromHistory) {
    pushCustomViewHistory({ type: 'sub-folder-feed', view });
  }

  currentView = view;
  pageOpen = true;
  document.documentElement.dataset.ytcSubFolderFeedOpen = 'true';
  window.dispatchEvent(new CustomEvent('ytc-sub-view-changed'));

  const page = ensurePageContainer();
  if (page) {
    page.style.display = 'block';
  }
  window.scrollTo({ top: 0 });
  lastRenderKey = '';
  renderPage();
  void loadFeedAndSupplement(false);
}

/**
 * フォルダ別ホーム風動画一覧ページを閉じる
 */
export function closeSubscriptionFolderFeedPage(): void {
  if (!pageOpen && !document.documentElement.dataset.ytcSubFolderFeedOpen) return;
  dispatchTerminatePreview();
  clearScheduledRender();
  pageOpen = false;
  loadRequestId++;
  lastRenderKey = '';
  loadingFeed = false;
  fetchingMoreFeed = false;
  loadingSupplemental = false;
  delete document.documentElement.dataset.ytcSubFolderFeedOpen;
  window.dispatchEvent(new CustomEvent('ytc-sub-view-changed'));

  const page = document.getElementById(FOLDER_FEED_PAGE_ID);
  if (page) {
    page.style.display = 'none';
  }
}

/**
 * 設定を同期し、相互排他・遷移用イベントリスナーを登録する
 */
export function applySubscriptionFolderFeedPage(
  settings: ExtensionSettings,
  _onUpdateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  latestSettings = settings;

  if (!closeEventBound) {
    closeEventBound = true;
    window.addEventListener('ytc-close-folder-feed', () => {
      closeSubscriptionFolderFeedPage();
    });
  }

  if (!openEventsBound) {
    openEventsBound = true;
    window.addEventListener('ytc-open-folder-feed', (e) => {
      const detail = (e as CustomEvent<FolderFeedView>).detail;
      if (detail) {
        openSubscriptionFolderFeedPage(detail);
      } else {
        openSubscriptionFolderFeedPage({ kind: 'all' });
      }
    });
    window.addEventListener(CUSTOM_VIEW_RESTORE_EVENT, (e) => {
      const detail = (e as CustomEvent<CustomViewHistoryState | null>).detail;
      if (detail?.type === 'sub-folder-feed') {
        openSubscriptionFolderFeedPage(detail.view, { fromHistory: true });
      } else if (detail === null) {
        closeSubscriptionFolderFeedPage();
      }
    });
  }

  if (pageOpen) {
    const nextKey = buildRenderKey(settings);
    if (nextKey !== lastRenderKey) {
      renderPage();
    }
  }
}
