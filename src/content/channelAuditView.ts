import { loadWatchStats } from '../shared/storage';
import { ExtensionSettings, SubscriptionFolder, WatchStatsStore } from '../shared/types';
import { parseAgeSeconds } from './feedFilter';
import { ensureSubscriptionsHubCss } from './lazyStyles';
import {
  fetchChannelTabPreview,
  SubscribedChannelItem,
} from './subscriptionsFetcher';

const AUDIT_CACHE_KEY = 'ytc_channel_audit_cache';
const AUDIT_DISMISSED_KEY = 'ytc_channel_audit_dismissed';
const AUDIT_CACHE_VERSION = 2;
const CACHE_TTL_MS = 7 * 86400 * 1000;
const SCAN_CONCURRENCY = 2;
const SCAN_INTERVAL_MS = 400;
const UNSUB_MODAL_ID = 'ytc-audit-unsub-modal';

type AuditCategory = 'all' | 'inactive' | 'unwatched' | 'unassigned';
type AuditSourceKind = 'videos' | 'shorts' | 'streams';
type AuditSortBy =
  | 'lastUploadAsc'
  | 'lastUploadDesc'
  | 'lastWatchAsc'
  | 'lastWatchDesc'
  | 'frequencyAsc'
  | 'nameAsc';

interface CachedChannelAudit {
  cacheVersion?: number;
  lastUploadMs: number | null;
  lastUploadText: string;
  latestSource?: AuditSourceKind | null;
  breakdown?: {
    videos: string;
    shorts: string;
    streams: string;
  };
  recentVideoCount: number;
  scannedAt: number;
}

let auditCache: Record<string, CachedChannelAudit> = {};
let dismissedKeys = new Set<string>();
let watchStats: WatchStatsStore = { monthly: {}, hourlyWatchSec: {}, channelLastWatched: {} };
let dataLoaded = false;

let scanning = false;
let scanAbortRequested = false;
let scanProgress = { done: 0, total: 0 };

let category: AuditCategory = 'inactive';
let inactiveMonths = 6;
let unwatchedMonths = 3;
let sortBy: AuditSortBy = 'lastUploadAsc';
let searchQuery = '';
const selectedKeys = new Set<string>();

let currentContainer: HTMLElement | null = null;
let latestSettingsRef: ExtensionSettings | null = null;
let latestUpdateRef: ((patch: Partial<ExtensionSettings>) => void) | null = null;
let latestChannelsRef: SubscribedChannelItem[] = [];

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

function normalizeKey(raw: string): string {
  return raw.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
}

function getChannelKey(ch: SubscribedChannelItem): string {
  if (ch.channelId) return normalizeKey(`/channel/${ch.channelId}`);
  return normalizeKey(ch.href);
}

function getChannelUrl(ch: SubscribedChannelItem): string {
  if (ch.href.startsWith('http')) return ch.href;
  return `https://www.youtube.com${ch.href.startsWith('/') ? '' : '/'}${ch.href}`;
}

async function ensureAuditData(): Promise<void> {
  if (dataLoaded) return;
  try {
    watchStats = await loadWatchStats();
    if (hasChromeStorage()) {
      const data = await chrome.storage.local.get([AUDIT_CACHE_KEY, AUDIT_DISMISSED_KEY]);
      const rawCache = data[AUDIT_CACHE_KEY];
      auditCache =
        rawCache && typeof rawCache === 'object'
          ? (rawCache as Record<string, CachedChannelAudit>)
          : {};
      const rawDismissed = data[AUDIT_DISMISSED_KEY];
      dismissedKeys = new Set(Array.isArray(rawDismissed) ? rawDismissed : []);
    } else {
      const c = localStorage.getItem(AUDIT_CACHE_KEY);
      auditCache = c ? (JSON.parse(c) as Record<string, CachedChannelAudit>) : {};
      const d = localStorage.getItem(AUDIT_DISMISSED_KEY);
      dismissedKeys = new Set(d ? (JSON.parse(d) as string[]) : []);
    }
  } catch {
    auditCache = {};
    dismissedKeys = new Set();
  }
  dataLoaded = true;
}

async function saveAuditCache(): Promise<void> {
  try {
    if (hasChromeStorage()) {
      await chrome.storage.local.set({ [AUDIT_CACHE_KEY]: auditCache });
    } else {
      localStorage.setItem(AUDIT_CACHE_KEY, JSON.stringify(auditCache));
    }
  } catch {
    // 無視
  }
}

async function saveDismissedKeys(): Promise<void> {
  const arr = Array.from(dismissedKeys);
  try {
    if (hasChromeStorage()) {
      await chrome.storage.local.set({ [AUDIT_DISMISSED_KEY]: arr });
    } else {
      localStorage.setItem(AUDIT_DISMISSED_KEY, JSON.stringify(arr));
    }
  } catch {
    // 無視
  }
}

function getLastWatchedMs(ch: SubscribedChannelItem): number | null {
  const map = watchStats.channelLastWatched;
  if (ch.channelId && map[ch.channelId]) return map[ch.channelId];
  const key = getChannelKey(ch);
  if (map[key]) return map[key];
  return null;
}

function getAssignedFolders(folders: SubscriptionFolder[], ch: SubscribedChannelItem): SubscriptionFolder[] {
  const candidates = new Set<string>();
  candidates.add(normalizeKey(ch.href));
  if (ch.channelId) {
    candidates.add(normalizeKey(`/channel/${ch.channelId}`));
    candidates.add(normalizeKey(ch.channelId));
  }
  return folders.filter((f) => f.channelKeys.some((k) => candidates.has(normalizeKey(k))));
}

function formatDateOrLabel(ms: number | null, fallback = '未スキャン'): string {
  if (!ms) return fallback;
  const d = new Date(ms);
  return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function rerender(): void {
  if (currentContainer && latestSettingsRef && latestUpdateRef) {
    renderChannelAuditView(
      currentContainer,
      latestChannelsRef,
      latestSettingsRef,
      latestUpdateRef,
    );
  }
}

/**
 * タイムスタンプから相対時間テキスト（例: "3時間前", "2週間前", "1年前"）を生成する
 */
function formatRelativeFromMs(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'たった今';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}分前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}時間前`;
  const days = Math.floor(diffSec / 86400);
  if (days < 7) return `${days}日前`;
  if (days < 30) return `${Math.floor(days / 7)}週間前`;
  if (days < 365) return `${Math.floor(days / 30)}ヶ月前`;
  return `${Math.floor(days / 365)}年前`;
}

/**
 * ショート動画ページ（watch HTML）から publishDate / uploadDate を取得する
 */
async function fetchShortPublishDateMs(videoId: string): Promise<number | null> {
  if (!videoId) return null;
  try {
    const res = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(videoId)}`, {
      credentials: 'include',
    });
    if (!res.ok) return null;
    const html = await res.text();
    const match = html.match(/"(?:publishDate|uploadDate)"\s*:\s*"(\d{4}-\d{2}-\d{2}(?:T[\d:+-]+)?)"/);
    if (!match) return null;
    const parsed = Date.parse(match[1]);
    return Number.isFinite(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * 1チャンネルの「動画・ショート・配信」3タブをスキャンして最新更新情報を算出する
 */
async function scanSingleChannel(ch: SubscribedChannelItem): Promise<CachedChannelAudit> {
  const now = Date.now();
  const [videosRes, shortsRes, streamsRes] = await Promise.all([
    fetchChannelTabPreview(ch.href, 'videos', ch.title),
    fetchChannelTabPreview(ch.href, 'shorts', ch.title),
    fetchChannelTabPreview(ch.href, 'streams', ch.title),
  ]);

  const candidates: Array<{ source: AuditSourceKind; ms: number; text: string }> = [];

  const evaluateStandardTab = (
    source: 'videos' | 'streams',
    items: typeof videosRes.items,
  ): string => {
    if (items.length === 0) return '-';
    let bestMs: number | null = null;
    let bestText = '';
    for (const item of items) {
      const pub = item.publishedText || '';
      if (/人が視聴中|ライブ配信中|\bLIVE\b|\bwatching\b/i.test(pub) || item.durationText === 'LIVE') {
        bestMs = now;
        bestText = 'ライブ中';
        break;
      }
      const ageSec = parseAgeSeconds(pub);
      if (ageSec !== null) {
        const ms = now - ageSec * 1000;
        if (bestMs === null || ms > bestMs) {
          bestMs = ms;
          bestText = formatRelativeFromMs(ms);
        }
      }
    }
    if (bestMs !== null) {
      candidates.push({ source, ms: bestMs, text: bestText });
      return bestText;
    }
    return 'あり';
  };

  const videosText = evaluateStandardTab('videos', videosRes.items);
  const streamsText = evaluateStandardTab('streams', streamsRes.items);

  let shortsText = '-';
  if (shortsRes.items.length > 0) {
    const firstShort = shortsRes.items[0];
    const parsedAge = parseAgeSeconds(firstShort.publishedText || '');
    if (parsedAge !== null) {
      const ms = now - parsedAge * 1000;
      shortsText = formatRelativeFromMs(ms);
      candidates.push({ source: 'shorts', ms, text: shortsText });
    } else {
      const pubMs = await fetchShortPublishDateMs(firstShort.videoId);
      if (pubMs !== null) {
        shortsText = formatRelativeFromMs(pubMs);
        candidates.push({ source: 'shorts', ms: pubMs, text: shortsText });
      } else {
        shortsText = 'あり';
      }
    }
  }

  const totalRecent =
    videosRes.items.length + shortsRes.items.length + streamsRes.items.length;

  if (candidates.length > 0) {
    candidates.sort((a, b) => b.ms - a.ms);
    const newest = candidates[0];
    return {
      cacheVersion: AUDIT_CACHE_VERSION,
      lastUploadMs: newest.ms,
      lastUploadText: newest.text,
      latestSource: newest.source,
      breakdown: {
        videos: videosText,
        shorts: shortsText,
        streams: streamsText,
      },
      recentVideoCount: totalRecent,
      scannedAt: now,
    };
  }

  return {
    cacheVersion: AUDIT_CACHE_VERSION,
    lastUploadMs: null,
    lastUploadText: totalRecent > 0 ? '日時不明' : '更新なし',
    latestSource: null,
    breakdown: {
      videos: videosText,
      shorts: shortsText,
      streams: streamsText,
    },
    recentVideoCount: totalRecent,
    scannedAt: now,
  };
}

/**
 * 並列数2・間隔400msのスロットリングで動画・ショート・配信の最終更新日をスキャンする
 */
async function startScan(forceRescan = false): Promise<void> {
  if (scanning || latestChannelsRef.length === 0) return;
  await ensureAuditData();

  const now = Date.now();
  const targets = latestChannelsRef.filter((ch) => {
    if (forceRescan) return true;
    const key = getChannelKey(ch);
    const cached = auditCache[key];
    return (
      !cached ||
      cached.cacheVersion !== AUDIT_CACHE_VERSION ||
      now - cached.scannedAt > CACHE_TTL_MS
    );
  });

  if (targets.length === 0) {
    rerender();
    return;
  }

  scanning = true;
  scanAbortRequested = false;
  scanProgress = { done: 0, total: targets.length };
  rerender();

  let cursor = 0;
  const worker = async () => {
    while (cursor < targets.length && !scanAbortRequested) {
      const ch = targets[cursor++];
      const key = getChannelKey(ch);
      try {
        auditCache[key] = await scanSingleChannel(ch);
      } catch {
        auditCache[key] = {
          cacheVersion: AUDIT_CACHE_VERSION,
          lastUploadMs: null,
          lastUploadText: '取得失敗',
          latestSource: null,
          breakdown: { videos: '-', shorts: '-', streams: '-' },
          recentVideoCount: 0,
          scannedAt: Date.now(),
        };
      }
      scanProgress.done++;
      if (scanProgress.done % 4 === 0 || scanProgress.done === scanProgress.total) {
        await saveAuditCache();
        rerender();
      }
      await sleep(SCAN_INTERVAL_MS);
    }
  };

  const workers = Array.from({ length: Math.min(SCAN_CONCURRENCY, targets.length) }, () => worker());
  await Promise.all(workers);
  await saveAuditCache();
  scanning = false;
  rerender();
}

/**
 * 選択したチャンネルの「アーカイブ」フォルダへの一括移動
 */
function moveSelectedToArchive(): void {
  if (!latestSettingsRef || !latestUpdateRef || selectedKeys.size === 0) return;
  const sf = latestSettingsRef.subscriptionFolders;
  const existing = sf.folders.find((f) => f.name === 'アーカイブ');
  const archiveId = existing?.id ?? `folder_archive_${Date.now()}`;
  const selectedArr = Array.from(selectedKeys);

  let nextFolders: SubscriptionFolder[];
  if (existing) {
    nextFolders = sf.folders.map((f) => {
      if (f.id === archiveId) {
        const merged = Array.from(new Set([...f.channelKeys, ...selectedArr]));
        return { ...f, channelKeys: merged };
      }
      return {
        ...f,
        channelKeys: f.channelKeys.filter((k) => !selectedKeys.has(normalizeKey(k))),
      };
    });
  } else {
    const cleaned = sf.folders.map((f) => ({
      ...f,
      channelKeys: f.channelKeys.filter((k) => !selectedKeys.has(normalizeKey(k))),
    }));
    nextFolders = [
      ...cleaned,
      {
        id: archiveId,
        name: 'アーカイブ',
        parentId: null,
        channelKeys: selectedArr,
        collapsed: false,
      },
    ];
  }

  selectedKeys.clear();
  latestUpdateRef({
    subscriptionFolders: {
      ...sf,
      folders: nextFolders,
    },
  });
  rerender();
}

/**
 * 選択チャンネルのカスタム通知を一括 OFF にする
 */
function disableNotificationsForSelected(): void {
  if (!latestSettingsRef || !latestUpdateRef || selectedKeys.size === 0) return;
  const cn = latestSettingsRef.customNotifications;
  const nextKeys = cn.channelKeys.filter((k) => !selectedKeys.has(normalizeKey(k)));
  latestUpdateRef({
    customNotifications: {
      ...cn,
      channelKeys: nextKeys,
    },
  });
  selectedKeys.clear();
  rerender();
}

/**
 * 登録解除補助モーダルを表示（誤操作防止のため自動解除は行わず確認リンクを提示）
 */
function openUnsubscribeHelperModal(items: SubscribedChannelItem[]): void {
  document.getElementById(UNSUB_MODAL_ID)?.remove();

  const backdrop = document.createElement('div');
  backdrop.id = UNSUB_MODAL_ID;
  backdrop.className = 'ytc-audit-modal-backdrop';
  backdrop.addEventListener('click', () => backdrop.remove());

  const dialog = document.createElement('div');
  dialog.className = 'ytc-audit-modal-dialog';
  dialog.addEventListener('click', (e) => e.stopPropagation());

  const title = document.createElement('h3');
  title.className = 'ytc-audit-modal-title';
  title.textContent = `登録解除の確認リンク（${items.length} 件）`;

  const desc = document.createElement('p');
  desc.className = 'ytc-audit-modal-desc';
  desc.textContent =
    '誤操作防止のため自動解除は行いません。下のリンクから各チャンネルまたは YouTube 登録管理ページを開いて確認してください。';

  const manageLink = document.createElement('a');
  manageLink.className = 'ytc-sf-btn is-primary';
  manageLink.href = 'https://www.youtube.com/feed/channels';
  manageLink.target = '_blank';
  manageLink.rel = 'noopener noreferrer';
  manageLink.textContent = 'YouTube 登録管理ページを開く';

  const list = document.createElement('div');
  list.className = 'ytc-audit-modal-list';
  for (const ch of items) {
    const a = document.createElement('a');
    a.className = 'ytc-audit-modal-link';
    a.href = getChannelUrl(ch);
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = `${ch.title}（${ch.href}）`;
    list.appendChild(a);
  }

  const foot = document.createElement('div');
  foot.className = 'ytc-audit-modal-foot';

  const dismissBtn = document.createElement('button');
  dismissBtn.type = 'button';
  dismissBtn.className = 'ytc-sf-btn';
  dismissBtn.textContent = '確認済みとして非表示';
  dismissBtn.addEventListener('click', () => {
    for (const ch of items) {
      dismissedKeys.add(getChannelKey(ch));
    }
    selectedKeys.clear();
    void saveDismissedKeys().then(() => {
      backdrop.remove();
      rerender();
    });
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ytc-sf-btn';
  closeBtn.textContent = '閉じる';
  closeBtn.addEventListener('click', () => backdrop.remove());

  foot.append(dismissBtn, closeBtn);
  dialog.append(title, desc, manageLink, list, foot);
  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);
}

/**
 * チャンネル棚卸し（断捨離・休止検知）アシスタントを描画する
 */
export function renderChannelAuditView(
  container: HTMLElement,
  channels: SubscribedChannelItem[],
  settings: ExtensionSettings,
  updateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  ensureSubscriptionsHubCss();
  currentContainer = container;
  latestChannelsRef = channels;
  latestSettingsRef = settings;
  latestUpdateRef = updateSettings;

  if (!dataLoaded) {
    void ensureAuditData().then(() => rerender());
    container.innerHTML = '<div class="ytc-audit-empty">棚卸しデータを読み込んでいます...</div>';
    return;
  }

  container.innerHTML = '';
  const root = document.createElement('div');
  root.className = 'ytc-audit-root';

  // ツールバー（2段構成カード）
  const toolbar = document.createElement('div');
  toolbar.className = 'ytc-audit-toolbar';

  const scanBar = document.createElement('div');
  scanBar.className = 'ytc-audit-bar';

  const scanBtn = document.createElement('button');
  scanBtn.type = 'button';
  scanBtn.className = 'ytc-sf-btn is-primary';
  scanBtn.disabled = scanning || channels.length === 0;
  scanBtn.textContent = scanning ? 'スキャン中...' : '動画・ショート・配信をスキャン';
  scanBtn.addEventListener('click', () => void startScan(false));

  const rescanBtn = document.createElement('button');
  rescanBtn.type = 'button';
  rescanBtn.className = 'ytc-sf-btn';
  rescanBtn.disabled = scanning || channels.length === 0;
  rescanBtn.textContent = '再スキャン';
  rescanBtn.title = 'キャッシュを無視して動画・ショート・配信を再取得';
  rescanBtn.addEventListener('click', () => void startScan(true));

  const abortBtn = document.createElement('button');
  abortBtn.type = 'button';
  abortBtn.className = 'ytc-sf-btn';
  abortBtn.style.display = scanning ? '' : 'none';
  abortBtn.textContent = '中断';
  abortBtn.addEventListener('click', () => {
    scanAbortRequested = true;
  });

  const resetDismissBtn = document.createElement('button');
  resetDismissBtn.type = 'button';
  resetDismissBtn.className = 'ytc-sf-btn';
  resetDismissBtn.disabled = dismissedKeys.size === 0;
  resetDismissBtn.textContent = `非表示リセット（${dismissedKeys.size}）`;
  resetDismissBtn.addEventListener('click', () => {
    dismissedKeys.clear();
    void saveDismissedKeys().then(() => rerender());
  });

  scanBar.append(scanBtn, rescanBtn, abortBtn);

  // カテゴリ・フィルタ・ソート
  const filterRow = document.createElement('div');
  filterRow.className = 'ytc-audit-filter-row';

  for (const c of [
    { id: 'inactive', label: '休止チャンネル' },
    { id: 'unwatched', label: '長期未視聴' },
    { id: 'unassigned', label: '未分類' },
    { id: 'all', label: 'すべて' },
  ] as const) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ytc-ls-chip${category === c.id ? ' is-active' : ''}`;
    btn.textContent = c.label;
    btn.addEventListener('click', () => {
      category = c.id;
      rerender();
    });
    filterRow.appendChild(btn);
  }

  if (category === 'inactive') {
    const sel = document.createElement('select');
    sel.className = 'ytc-audit-select';
    for (const m of [6, 12, 24]) {
      const o = document.createElement('option');
      o.value = String(m);
      o.textContent = m >= 12 ? `${m / 12}年以上更新なし` : `${m}ヶ月以上更新なし`;
      o.selected = inactiveMonths === m;
      sel.appendChild(o);
    }
    sel.addEventListener('change', () => {
      inactiveMonths = Number(sel.value);
      rerender();
    });
    filterRow.appendChild(sel);
  }

  if (category === 'unwatched') {
    const sel = document.createElement('select');
    sel.className = 'ytc-audit-select';
    for (const m of [3, 6, 12]) {
      const o = document.createElement('option');
      o.value = String(m);
      o.textContent = `直近${m}ヶ月再生なし`;
      o.selected = unwatchedMonths === m;
      sel.appendChild(o);
    }
    sel.addEventListener('change', () => {
      unwatchedMonths = Number(sel.value);
      rerender();
    });
    filterRow.appendChild(sel);
  }

  const sortSel = document.createElement('select');
  sortSel.className = 'ytc-audit-select';
  for (const s of [
    { value: 'lastUploadAsc', label: '最終更新（古い順）' },
    { value: 'lastUploadDesc', label: '最終更新（新しい順）' },
    { value: 'lastWatchAsc', label: '最終視聴（古い順）' },
    { value: 'lastWatchDesc', label: '最終視聴（新しい順）' },
    { value: 'frequencyAsc', label: '直近件数（少ない順）' },
    { value: 'nameAsc', label: 'チャンネル名順' },
  ] as const) {
    const o = document.createElement('option');
    o.value = s.value;
    o.textContent = s.label;
    o.selected = sortBy === s.value;
    sortSel.appendChild(o);
  }
  sortSel.addEventListener('change', () => {
    sortBy = sortSel.value as AuditSortBy;
    rerender();
  });

  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'ytc-audit-search';
  searchInput.placeholder = 'チャンネル名で絞り込み...';
  searchInput.value = searchQuery;
  searchInput.addEventListener('input', () => {
    searchQuery = searchInput.value;
    rerender();
  });

  filterRow.append(sortSel, searchInput);
  toolbar.append(scanBar, filterRow);

  if (scanning && scanProgress.total > 0) {
    const pct = Math.round((scanProgress.done / scanProgress.total) * 100);
    const progWrap = document.createElement('div');
    progWrap.className = 'ytc-audit-progress-wrap';
    progWrap.innerHTML = `<div class="ytc-audit-progress-bar" style="width:${pct}%"></div>`;
    const progText = document.createElement('span');
    progText.className = 'ytc-audit-progress-text';
    progText.textContent = `スキャン進捗: ${scanProgress.done} / ${scanProgress.total}（${pct}%）`;
    const progRow = document.createElement('div');
    progRow.className = 'ytc-audit-progress-row';
    progRow.append(progWrap, progText);
    toolbar.appendChild(progRow);
  }

  root.appendChild(toolbar);

  // 絞り込みとソート
  const now = Date.now();
  const inactiveThreshold = now - inactiveMonths * 30 * 86400 * 1000;
  const unwatchedThreshold = now - unwatchedMonths * 30 * 86400 * 1000;
  const q = searchQuery.trim().toLowerCase();
  const folders = settings.subscriptionFolders.folders;
  const notifSet = new Set(settings.customNotifications.channelKeys.map(normalizeKey));

  const filtered = channels.filter((ch) => {
    const key = getChannelKey(ch);
    if (dismissedKeys.has(key)) return false;
    if (q && !ch.title.toLowerCase().includes(q)) return false;

    const cached = auditCache[key];
    const lastWatch = getLastWatchedMs(ch);
    const assigned = getAssignedFolders(folders, ch);

    if (category === 'inactive') {
      return Boolean(cached && (cached.lastUploadMs === null || cached.lastUploadMs < inactiveThreshold));
    }
    if (category === 'unwatched') {
      return lastWatch === null || lastWatch < unwatchedThreshold;
    }
    if (category === 'unassigned') {
      return assigned.length === 0;
    }
    return true;
  });

  filtered.sort((a, b) => {
    const ca = auditCache[getChannelKey(a)];
    const cb = auditCache[getChannelKey(b)];
    const wa = getLastWatchedMs(a) ?? 0;
    const wb = getLastWatchedMs(b) ?? 0;
    switch (sortBy) {
      case 'lastUploadAsc':
        return (ca?.lastUploadMs ?? Number.MAX_SAFE_INTEGER) - (cb?.lastUploadMs ?? Number.MAX_SAFE_INTEGER);
      case 'lastUploadDesc':
        return (cb?.lastUploadMs ?? 0) - (ca?.lastUploadMs ?? 0);
      case 'lastWatchAsc':
        return wa - wb;
      case 'lastWatchDesc':
        return wb - wa;
      case 'frequencyAsc':
        return (ca?.recentVideoCount ?? 999) - (cb?.recentVideoCount ?? 999);
      default:
        return a.title.localeCompare(b.title, 'ja');
    }
  });

  // 一括アクションバー
  const actionBar = document.createElement('div');
  actionBar.className = 'ytc-audit-action-bar';

  const selectAllBtn = document.createElement('button');
  selectAllBtn.type = 'button';
  selectAllBtn.className = 'ytc-sf-btn';
  const allSelected = filtered.length > 0 && filtered.every((ch) => selectedKeys.has(getChannelKey(ch)));
  selectAllBtn.textContent = allSelected ? '選択を解除' : `表示中を全選択（${filtered.length}）`;
  selectAllBtn.addEventListener('click', () => {
    if (allSelected) {
      for (const ch of filtered) selectedKeys.delete(getChannelKey(ch));
    } else {
      for (const ch of filtered) selectedKeys.add(getChannelKey(ch));
    }
    rerender();
  });

  const archiveBtn = document.createElement('button');
  archiveBtn.type = 'button';
  archiveBtn.className = 'ytc-sf-btn';
  archiveBtn.disabled = selectedKeys.size === 0;
  archiveBtn.textContent = `アーカイブへ移動（${selectedKeys.size}）`;
  archiveBtn.addEventListener('click', moveSelectedToArchive);

  const notifOffBtn = document.createElement('button');
  notifOffBtn.type = 'button';
  notifOffBtn.className = 'ytc-sf-btn';
  notifOffBtn.disabled = selectedKeys.size === 0;
  notifOffBtn.textContent = 'カスタム通知を一括OFF';
  notifOffBtn.addEventListener('click', disableNotificationsForSelected);

  const unsubBtn = document.createElement('button');
  unsubBtn.type = 'button';
  unsubBtn.className = 'ytc-sf-btn';
  unsubBtn.disabled = selectedKeys.size === 0;
  unsubBtn.textContent = '登録解除リンクを確認';
  unsubBtn.addEventListener('click', () => {
    const items = channels.filter((ch) => selectedKeys.has(getChannelKey(ch)));
    if (items.length > 0) openUnsubscribeHelperModal(items);
  });

  const countSummary = document.createElement('span');
  countSummary.className = 'ytc-audit-count-summary';
  countSummary.textContent = `表示中: ${filtered.length} 件`;

  actionBar.append(
    countSummary,
    selectAllBtn,
    archiveBtn,
    notifOffBtn,
    unsubBtn,
    resetDismissBtn,
  );
  root.appendChild(actionBar);

  // 一覧テーブル（固定幅カラムヘッダー付き）
  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'ytc-audit-empty';
    empty.textContent =
      category === 'inactive' && Object.keys(auditCache).length === 0
        ? 'まず「動画・ショート・配信をスキャン」を実行してください。'
        : '条件に一致するチャンネルはありません。';
    root.appendChild(empty);
  } else {
    const table = document.createElement('div');
    table.className = 'ytc-audit-table';

    const head = document.createElement('div');
    head.className = 'ytc-audit-table-head';
    head.innerHTML =
      '<span></span>' +
      '<span>チャンネル</span>' +
      '<span>最終更新</span>' +
      '<span class="ytc-audit-col-breakdown">動画 / ショート / 配信</span>' +
      '<span>最終視聴</span>' +
      '<span class="ytc-audit-col-right">フォルダ / 通知</span>';
    table.appendChild(head);

    const list = document.createElement('div');
    list.className = 'ytc-audit-list';

    const sourceLabel = (src: AuditSourceKind): string =>
      src === 'videos' ? '動画' : src === 'shorts' ? 'ショート' : '配信';

    for (const ch of filtered) {
      const key = getChannelKey(ch);
      const cached = auditCache[key];
      const lastWatch = getLastWatchedMs(ch);
      const assigned = getAssignedFolders(folders, ch);
      const isNotifOn = notifSet.has(key);
      const isSelected = selectedKeys.has(key);

      const row = document.createElement('label');
      row.className = `ytc-audit-row${isSelected ? ' is-selected' : ''}`;

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = isSelected;
      cb.addEventListener('change', () => {
        if (cb.checked) selectedKeys.add(key);
        else selectedKeys.delete(key);
        rerender();
      });

      // チャンネル列（アバター＋リンク）
      const chCell = document.createElement('span');
      chCell.className = 'ytc-audit-ch-cell';
      if (ch.avatarUrl) {
        const avatar = document.createElement('img');
        avatar.className = 'ytc-audit-avatar';
        avatar.src = ch.avatarUrl;
        avatar.alt = '';
        avatar.loading = 'lazy';
        chCell.appendChild(avatar);
      }
      const titleLink = document.createElement('a');
      titleLink.className = 'ytc-audit-ch-name';
      titleLink.href = getChannelUrl(ch);
      titleLink.target = '_blank';
      titleLink.rel = 'noopener noreferrer';
      titleLink.textContent = ch.title;
      titleLink.title = ch.title;
      titleLink.addEventListener('click', (e) => e.stopPropagation());
      chCell.appendChild(titleLink);

      // 最終更新列（最新種別ピル＋日時）
      const latestCell = document.createElement('span');
      latestCell.className = 'ytc-audit-latest-cell';
      if (cached) {
        if (cached.latestSource) {
          const pill = document.createElement('span');
          pill.className = `ytc-audit-src-pill is-${cached.latestSource}`;
          pill.textContent = sourceLabel(cached.latestSource);
          latestCell.appendChild(pill);
        }
        const dateTxt = document.createElement('span');
        dateTxt.className = 'ytc-audit-meta';
        dateTxt.textContent = cached.lastUploadText || formatDateOrLabel(cached.lastUploadMs);
        latestCell.appendChild(dateTxt);
      } else {
        const unscan = document.createElement('span');
        unscan.className = 'ytc-audit-meta is-muted';
        unscan.textContent = '未スキャン';
        latestCell.appendChild(unscan);
      }

      // 動画 / ショート / 配信 内訳列
      const breakdownCell = document.createElement('span');
      breakdownCell.className = 'ytc-audit-breakdown ytc-audit-col-breakdown';
      const bd = cached?.breakdown;
      const makeMini = (prefix: string, val: string) => {
        const el = document.createElement('span');
        const empty = !val || val === '-';
        el.className = `ytc-audit-mini${empty ? ' is-empty' : ''}`;
        el.textContent = `${prefix} ${val || '-'}`;
        el.title = `${prefix === '動' ? '動画' : prefix === '短' ? 'ショート' : '配信'}: ${val || 'なし'}`;
        return el;
      };
      breakdownCell.append(
        makeMini('動', bd?.videos ?? '-'),
        makeMini('短', bd?.shorts ?? '-'),
        makeMini('配', bd?.streams ?? '-'),
      );

      // 最終視聴列
      const watchMeta = document.createElement('span');
      watchMeta.className = `ytc-audit-meta${lastWatch === null ? ' is-unrecorded' : ''}`;
      watchMeta.textContent = lastWatch === null ? '記録なし' : formatDateOrLabel(lastWatch);

      // フォルダ / 通知列
      const badges = document.createElement('span');
      badges.className = 'ytc-audit-badges';
      if (assigned.length > 0) {
        const folderText = assigned.map((f) => f.name).join(', ');
        const b = document.createElement('span');
        b.className = 'ytc-audit-badge';
        b.textContent = folderText;
        b.title = folderText;
        badges.appendChild(b);
      } else {
        const b = document.createElement('span');
        b.className = 'ytc-audit-badge is-warn';
        b.textContent = '未分類';
        badges.appendChild(b);
      }
      if (isNotifOn) {
        const nb = document.createElement('span');
        nb.className = 'ytc-audit-badge is-notif';
        nb.textContent = '通知';
        badges.appendChild(nb);
      }

      row.append(cb, chCell, latestCell, breakdownCell, watchMeta, badges);
      list.appendChild(row);
    }

    table.appendChild(list);
    root.appendChild(table);
  }

  container.appendChild(root);
}
