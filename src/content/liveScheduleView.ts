import { ExtensionSettings, SubscriptionFolder } from '../shared/types';
import { ensureSubscriptionsHubCss } from './lazyStyles';
import {
  fetchSubscriptionLiveAndUpcoming,
  SubscriptionVideoItem,
} from './subscriptionsFetcher';

export const LIVE_REMINDERS_STORAGE_KEY = 'ytc_live_reminders';

/** 開始5分前リマインダー保存データ */
export interface LiveReminderItem {
  videoId: string;
  title: string;
  channelName: string;
  thumbnailUrl: string;
  watchUrl: string;
  scheduledStartTimeMs: number;
}

const CHEVRON_DOWN_SVG = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
    <path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z"/>
  </svg>
`;

type ScheduleSectionKey = 'liveNow' | '今日' | '明日' | '今週・以降';

let cachedItems: SubscriptionVideoItem[] | null = null;
let loading = false;
let lastError: string | null = null;
let selectedFolderId = '';
let remindersMap: Record<string, LiveReminderItem> = {};
let remindersLoaded = false;
let messageListenerAttached = false;
let currentContainer: HTMLElement | null = null;
let latestSettingsRef: ExtensionSettings | null = null;
let onDataUpdatedCb: (() => void) | null = null;
const collapsedSections = new Set<ScheduleSectionKey>();

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

function normalizeKey(raw: string): string {
  return raw.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
}

async function loadReminders(): Promise<Record<string, LiveReminderItem>> {
  try {
    if (hasChromeStorage()) {
      const data = await chrome.storage.local.get(LIVE_REMINDERS_STORAGE_KEY);
      const raw = data[LIVE_REMINDERS_STORAGE_KEY];
      remindersMap = raw && typeof raw === 'object' ? (raw as Record<string, LiveReminderItem>) : {};
    } else {
      const json = localStorage.getItem(LIVE_REMINDERS_STORAGE_KEY);
      remindersMap = json ? (JSON.parse(json) as Record<string, LiveReminderItem>) : {};
    }
  } catch {
    remindersMap = {};
  }
  remindersLoaded = true;
  return remindersMap;
}

async function toggleReminder(video: SubscriptionVideoItem, enabled: boolean): Promise<void> {
  if (!enabled) {
    delete remindersMap[video.videoId];
    if (hasChromeStorage()) {
      await chrome.storage.local.set({ [LIVE_REMINDERS_STORAGE_KEY]: remindersMap });
    }
    try {
      await chrome.runtime.sendMessage({
        type: 'KUBEDECK_LIVE_REMINDER_REMOVE',
        videoId: video.videoId,
      });
    } catch {
      // 無視
    }
    if (currentContainer && latestSettingsRef) {
      renderLiveScheduleView(currentContainer, latestSettingsRef);
    }
    return;
  }

  const startMs = video.scheduledStartTimeMs;
  if (!startMs || !Number.isFinite(startMs)) return;

  const item: LiveReminderItem = {
    videoId: video.videoId,
    title: video.title,
    channelName: video.channelName,
    thumbnailUrl: video.thumbnailUrl,
    watchUrl: video.watchUrl || `/watch?v=${video.videoId}`,
    scheduledStartTimeMs: startMs,
  };
  remindersMap[video.videoId] = item;
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [LIVE_REMINDERS_STORAGE_KEY]: remindersMap });
  }
  try {
    await chrome.runtime.sendMessage({
      type: 'KUBEDECK_LIVE_REMINDER_SET',
      item,
    });
  } catch {
    // 無視
  }
  if (currentContainer && latestSettingsRef) {
    renderLiveScheduleView(currentContainer, latestSettingsRef);
  }
}

function findFolderForVideo(
  folders: SubscriptionFolder[],
  video: SubscriptionVideoItem,
): SubscriptionFolder | null {
  const candidates = [
    video.channelId ? normalizeKey(`/channel/${video.channelId}`) : '',
    video.channelId ? normalizeKey(video.channelId) : '',
    video.channelUrl ? normalizeKey(video.channelUrl) : '',
  ].filter(Boolean);
  if (candidates.length === 0) return null;

  for (const f of folders) {
    if (f.channelKeys.some((k) => candidates.includes(normalizeKey(k)))) {
      return f;
    }
  }
  return null;
}

function formatScheduledTime(ms?: number, fallback?: string): string {
  if (!ms) return fallback || '予定';
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
}

function getBucketLabel(ms?: number): '今日' | '明日' | '今週・以降' {
  if (!ms) return '今週・以降';
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTomorrow = startOfToday + 86400 * 1000;
  const startOfDayAfter = startOfTomorrow + 86400 * 1000;
  if (ms >= startOfToday && ms < startOfTomorrow) return '今日';
  if (ms >= startOfTomorrow && ms < startOfDayAfter) return '明日';
  return '今週・以降';
}

function ensureData(force = false): void {
  if (loading && !force) return;
  loading = true;
  lastError = null;
  void Promise.all([
    fetchSubscriptionLiveAndUpcoming(force),
    remindersLoaded && !force ? Promise.resolve(remindersMap) : loadReminders(),
  ])
    .then(([items]) => {
      cachedItems = items;
    })
    .catch((err) => {
      lastError = err instanceof Error ? err.message : 'ライブ番組表の取得に失敗しました。';
    })
    .finally(() => {
      loading = false;
      onDataUpdatedCb?.();
      if (currentContainer && latestSettingsRef) {
        renderLiveScheduleView(currentContainer, latestSettingsRef);
      }
    });
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * ライブ番組表の全セクションを一括で開閉する（過去7日間ビューのヘッダー操作と連動）
 */
export function setAllLiveScheduleCollapsed(collapsed: boolean): void {
  const allKeys: ScheduleSectionKey[] = ['liveNow', '今日', '明日', '今週・以降'];
  if (collapsed) {
    for (const k of allKeys) collapsedSections.add(k);
  } else {
    collapsedSections.clear();
  }
  if (currentContainer && latestSettingsRef) {
    renderLiveScheduleView(currentContainer, latestSettingsRef);
  }
}

/**
 * 現在のフィルタ条件に一致するライブ番組表の合計件数を返す（未取得時は null）
 */
export function getLiveScheduleTotalCount(settings?: ExtensionSettings): number | null {
  if (!cachedItems) return null;
  if (!selectedFolderId || !settings) return cachedItems.length;
  const folders = settings.subscriptionFolders.folders;
  return cachedItems.filter((item) => findFolderForVideo(folders, item)?.id === selectedFolderId).length;
}

/**
 * ライブ番組表を強制再取得する
 */
export function refreshLiveScheduleView(): void {
  ensureData(true);
}

/**
 * ライブ番組表のカード要素（過去7日間ビューと同じ .ytc-sw-card 構造）を構築する
 */
function buildScheduleCard(
  item: SubscriptionVideoItem,
  folders: SubscriptionFolder[],
): HTMLElement {
  const folder = findFolderForVideo(folders, item);
  const card = document.createElement('article');
  card.className = 'ytc-sw-card';
  card.dataset.ytcVideoId = item.videoId;
  card.dataset.ytcVideoTitle = item.title;

  const thumbLink = document.createElement('a');
  thumbLink.className = 'ytc-sw-thumb';
  thumbLink.href = item.watchUrl || `/watch?v=${item.videoId}`;
  thumbLink.setAttribute('aria-label', item.title);

  const img = document.createElement('img');
  img.src = item.thumbnailUrl;
  img.alt = item.title;
  img.loading = 'lazy';
  thumbLink.appendChild(img);

  // 左上バッジ：配信中は「配信中」、予定は開始時刻
  const dateBadge = el(
    'span',
    'ytc-sw-date-badge',
    item.isLive ? '配信中' : formatScheduledTime(item.scheduledStartTimeMs, item.publishedText),
  );
  thumbLink.appendChild(dateBadge);

  // 右下バッジ：LIVE / プレミア公開 / 配信予定
  const durBadge = document.createElement('span');
  if (item.isLive) {
    durBadge.className = 'ytc-sw-duration-badge is-live';
    durBadge.textContent = 'ライブ';
  } else if (item.isPremiere) {
    durBadge.className = 'ytc-sw-duration-badge is-premiere';
    durBadge.textContent = 'プレミア公開';
  } else {
    durBadge.className = 'ytc-sw-duration-badge';
    durBadge.textContent = '配信予定';
  }
  thumbLink.appendChild(durBadge);

  const meta = el('div', 'ytc-sw-meta');
  const titleLink = document.createElement('a');
  titleLink.className = 'ytc-sw-video-title';
  titleLink.href = item.watchUrl || `/watch?v=${item.videoId}`;
  titleLink.textContent = item.title;

  const channelEl = el('div', 'ytc-sw-channel', item.channelName);
  const statsParts: string[] = [];
  if (item.isLive) {
    if (item.viewsText) statsParts.push(item.viewsText);
    statsParts.push('ライブ配信中');
  } else {
    statsParts.push(formatScheduledTime(item.scheduledStartTimeMs, item.publishedText));
  }
  const statsEl = el('div', 'ytc-sw-stats', statsParts.join(' ・ '));

  meta.append(titleLink, channelEl, statsEl);

  // 所属フォルダバッジ＆配信予定枠の5分前通知ボタン
  if (folder || !item.isLive) {
    const footer = el('div', 'ytc-ls-card-footer');
    if (folder) {
      footer.appendChild(el('span', 'ytc-ls-folder-badge', folder.name));
    }
    if (!item.isLive && item.isUpcoming) {
      const isReminded = Boolean(remindersMap[item.videoId]);
      const remindBtn = el(
        'button',
        `ytc-ls-remind-btn${isReminded ? ' is-active' : ''}`,
        isReminded ? '5分前通知 ON' : '5分前通知',
      );
      remindBtn.type = 'button';
      remindBtn.disabled = !item.scheduledStartTimeMs;
      remindBtn.title = item.scheduledStartTimeMs
        ? '開始5分前に通知バナーを表示します'
        : '開始時刻が不明なため通知を登録できません';
      remindBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        void toggleReminder(item, !isReminded);
      });
      footer.appendChild(remindBtn);
    }
    meta.appendChild(footer);
  }

  card.append(thumbLink, meta);
  return card;
}

/**
 * 過去7日間ビューと同じ折りたたみセクション＋カードグリッドを描画する
 */
function buildScheduleSection(
  key: ScheduleSectionKey,
  label: string,
  items: SubscriptionVideoItem[],
  folders: SubscriptionFolder[],
): HTMLElement {
  const isCollapsed = collapsedSections.has(key);
  const section = document.createElement('section');
  section.className = `ytc-sw-date-section${isCollapsed ? ' is-collapsed' : ''}`;

  const dateHeader = document.createElement('button');
  dateHeader.type = 'button';
  dateHeader.className = 'ytc-sw-date-header';
  dateHeader.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');

  const chevron = el('span', 'ytc-sw-chevron');
  chevron.innerHTML = CHEVRON_DOWN_SVG;

  const dateTitle = el('h3', 'ytc-sw-date-title', label);
  const countBadge = el('span', 'ytc-sw-count-badge', `${items.length}件`);

  dateHeader.append(chevron, dateTitle, countBadge);
  dateHeader.addEventListener('click', () => {
    if (isCollapsed) collapsedSections.delete(key);
    else collapsedSections.add(key);
    if (currentContainer && latestSettingsRef) {
      renderLiveScheduleView(currentContainer, latestSettingsRef);
    }
  });
  section.appendChild(dateHeader);

  const grid = el('div', 'ytc-sw-grid');
  for (const item of items) {
    grid.appendChild(buildScheduleCard(item, folders));
  }
  section.appendChild(grid);

  return section;
}

/**
 * ライブ配信・プレミア公開の「番組表ビュー」を指定コンテナ内に描画する
 * （過去7日間ビューと同一の .ytc-sw-* グリッド・セクション構造に統一）
 */
export function renderLiveScheduleView(
  container: HTMLElement,
  settings: ExtensionSettings,
  onDataUpdated?: () => void,
): void {
  ensureSubscriptionsHubCss();
  currentContainer = container;
  latestSettingsRef = settings;
  if (onDataUpdated) {
    onDataUpdatedCb = onDataUpdated;
  }

  if (!cachedItems && !loading) {
    ensureData(false);
  }
  if (!remindersLoaded) {
    void loadReminders();
  }

  container.innerHTML = '';

  // フォルダフィルタチップバー
  const toolbar = el('div', 'ytc-ls-toolbar');
  const chips = el('div', 'ytc-ls-chips');
  const allChip = el('button', `ytc-ls-chip${!selectedFolderId ? ' is-active' : ''}`, 'すべて');
  allChip.type = 'button';
  allChip.addEventListener('click', () => {
    selectedFolderId = '';
    onDataUpdatedCb?.();
    renderLiveScheduleView(container, settings);
  });
  chips.appendChild(allChip);

  for (const folder of settings.subscriptionFolders.folders) {
    const active = selectedFolderId === folder.id;
    const chip = el('button', `ytc-ls-chip${active ? ' is-active' : ''}`, folder.name);
    chip.type = 'button';
    chip.addEventListener('click', () => {
      selectedFolderId = folder.id;
      onDataUpdatedCb?.();
      renderLiveScheduleView(container, settings);
    });
    chips.appendChild(chip);
  }

  const refreshBtn = el('button', 'ytc-sw-refresh-btn', loading ? '更新中...' : '番組表を更新');
  refreshBtn.type = 'button';
  refreshBtn.disabled = loading;
  refreshBtn.addEventListener('click', () => ensureData(true));
  toolbar.append(chips, refreshBtn);
  container.appendChild(toolbar);

  if (loading && !cachedItems) {
    container.appendChild(el('div', 'ytc-sw-status', 'ライブ配信・配信予定を読み込んでいます...'));
    return;
  }

  if (lastError && !cachedItems) {
    container.appendChild(el('div', 'ytc-sw-status is-error', lastError));
    return;
  }

  const folders = settings.subscriptionFolders.folders;
  const matched = (cachedItems ?? []).filter((item) => {
    if (!selectedFolderId) return true;
    return findFolderForVideo(folders, item)?.id === selectedFolderId;
  });

  const liveNow = matched.filter((x) => x.isLive);
  const upcoming = matched
    .filter((x) => !x.isLive && x.isUpcoming)
    .sort((a, b) => (a.scheduledStartTimeMs ?? Number.MAX_SAFE_INTEGER) - (b.scheduledStartTimeMs ?? Number.MAX_SAFE_INTEGER));

  if (liveNow.length === 0 && upcoming.length === 0) {
    container.appendChild(el('div', 'ytc-sw-status', '現在配信中・予定されているライブ配信はありません。'));
    return;
  }

  if (liveNow.length > 0) {
    container.appendChild(buildScheduleSection('liveNow', '現在配信中', liveNow, folders));
  }

  const buckets: Record<'今日' | '明日' | '今週・以降', SubscriptionVideoItem[]> = {
    今日: [],
    明日: [],
    '今週・以降': [],
  };
  for (const item of upcoming) {
    buckets[getBucketLabel(item.scheduledStartTimeMs)].push(item);
  }
  for (const label of ['今日', '明日', '今週・以降'] as const) {
    const list = buckets[label];
    if (list.length === 0) continue;
    container.appendChild(buildScheduleSection(label, `${label}（配信予定）`, list, folders));
  }
}

/**
 * 開始5分前通知アラームの受信バナー表示リスナーを初期化する（1回のみ登録）
 */
export function initLiveReminderListener(): void {
  if (messageListenerAttached) return;
  if (typeof chrome === 'undefined' || !chrome.runtime?.onMessage) return;
  messageListenerAttached = true;

  chrome.runtime.onMessage.addListener((message: unknown) => {
    if (!message || typeof message !== 'object') return;
    const msg = message as { type?: string; item?: LiveReminderItem };
    if (msg.type !== 'KUBEDECK_LIVE_REMINDER_FIRED' || !msg.item) return;

    const item = msg.item;
    const existing = document.querySelector(`.ytc-live-reminder-toast[data-vid="${item.videoId}"]`);
    existing?.remove();

    const toast = el('div', 'ytc-live-reminder-toast');
    toast.dataset.vid = item.videoId;

    const content = el('div', 'ytc-lr-content');
    content.append(
      el('div', 'ytc-lr-badge', 'まもなく開始（5分前）'),
      el('div', 'ytc-lr-title', item.title),
      el('div', 'ytc-lr-channel', item.channelName),
    );
    content.addEventListener('click', () => {
      toast.remove();
      location.href = item.watchUrl || `/watch?v=${encodeURIComponent(item.videoId)}`;
    });

    const closeBtn = el('button', 'ytc-lr-close', '×');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toast.remove();
    });

    toast.append(content, closeBtn);
    document.body.appendChild(toast);

    window.setTimeout(() => {
      toast.remove();
    }, 30_000);
  });
}
