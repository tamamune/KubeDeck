import { ensureModalsCss } from './lazyStyles';
import type {
  RegionInterestEntry,
  TrendEntry,
  TrendNewsItem,
} from '../background/trendsService';
import {
  computeTrendHeat,
  DEFAULT_TRACKED_REGIONS,
  getTrendGeoLabel,
  summarizeCategoryShare,
  TREND_CATEGORY_LABEL_MAP,
  TREND_CATEGORY_OPTIONS,
  TREND_GEO_OPTIONS,
  type TrendCategory,
  type TrendGeo,
  type TrendGeoArea,
  type TrendHours,
} from '../shared/trendMeta';
import type { ExtensionSettings } from '../shared/types';

const MODAL_ID = 'ytc-trends-modal';
const SIDEBAR_BTN_CLASS = 'ytc-sidebar-trends-entry';
const MINI_SIDEBAR_BTN_CLASS = 'ytc-mini-sidebar-trends-entry';
const INITIAL_VISIBLE_COUNT = 100;
const VISIBLE_STEP = 100;
const AUTO_HYDRATE_CONCURRENCY = 2;
const AUTO_HYDRATE_DELAY_MS = 180;

const TRENDS_ICON_SVG =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>';

const SIDEBAR_ICON_SVG =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>';

const CALENDAR_ICON_SVG =
  '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>';

const CHEVRON_DOWN_SVG =
  '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';

const REFRESH_ICON_SVG =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>';

const SETTINGS_ICON_SVG =
  '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';

const SEARCH_ICON_SVG =
  '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>';

const CATEGORY_ICON_SVG =
  '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3l4.5 7.5h-9z"/><circle cx="7.5" cy="17.5" r="3"/><rect x="14" y="14.5" width="6" height="6" rx="1"/></svg>';

const HOUR_OPTIONS: ReadonlyArray<{ hours: TrendHours; label: string }> = [
  { hours: 4, label: '過去 4 時間' },
  { hours: 24, label: '過去 24 時間' },
  { hours: 48, label: '過去 48 時間' },
  { hours: 168, label: '過去 7 日間' },
];

const QUICK_CATEGORIES: ReadonlyArray<{ category: TrendCategory; label: string }> = [
  { category: 'all', label: 'すべて' },
  { category: 'entertainment', label: 'エンタメ' },
  { category: 'sports', label: 'スポーツ' },
  { category: 'games', label: 'ゲーム' },
  { category: 'tech', label: 'テクノロジー' },
  { category: 'business', label: 'ビジネス' },
];

const AREA_ORDER: ReadonlyArray<TrendGeoArea> = [
  '全国',
  '北海道・東北',
  '関東',
  '中部',
  '近畿',
  '中国・四国',
  '九州・沖縄',
];

let latestSettings: ExtensionSettings | null = null;
let latestUpdateSettings: ((patch: Partial<ExtensionSettings>) => void) | null = null;

let modalOpen = false;
let geoInitialized = false;
let settingsPanelOpen = false;
let draftDefaultGeo = 'JP';
let draftTrackedRegions: string[] = [...DEFAULT_TRACKED_REGIONS];

let selectedHours: TrendHours = 24;
let selectedGeo: TrendGeo = 'JP';
let selectedCategory: TrendCategory = 'all';
let visibleLimit = INITIAL_VISIBLE_COUNT;
let timeMenuOpen = false;
let categoryMenuOpen = false;
let expandedIndex: number | null = 0;
let spotIndex = 0;
let isPlaying = true;
let spotTimerId: number | null = null;

let trendsItems: TrendEntry[] = [];
let regionEntries: RegionInterestEntry[] = [];
let regionLoading = false;
let lastUpdatedAt: Date | null = null;
let loading = false;
let errorText: string | null = null;
let keydownBound = false;
let outsideClickBound = false;

let hydrationSeq = 0;
let hydrateObserver: IntersectionObserver | null = null;
let hydrateQueue: Array<{ item: TrendEntry; idx: number }> = [];
let hydrateActiveCount = 0;
const newsLoadingKeys = new Set<string>();
const newsFetchedKeys = new Set<string>();

function getTrackedRegions(): string[] {
  const fromSettings = latestSettings?.trends?.trackedRegions;
  if (Array.isArray(fromSettings) && fromSettings.length > 0) {
    return fromSettings;
  }
  return [...DEFAULT_TRACKED_REGIONS];
}

function itemKey(title: string): string {
  return title.toLowerCase().replace(/\s+/g, '');
}

function itemMatchesCategory(item: TrendEntry, cat: TrendCategory): boolean {
  if (cat === 'all') return true;
  if (Array.isArray(item.categories) && item.categories.length > 0) {
    return item.categories.includes(cat);
  }
  return item.category === cat;
}

function getFilteredItems(): TrendEntry[] {
  if (selectedCategory === 'all') return trendsItems;
  return trendsItems.filter((item) => itemMatchesCategory(item, selectedCategory));
}

function countByCategory(cat: TrendCategory): number {
  if (cat === 'all') return trendsItems.length;
  let count = 0;
  for (const item of trendsItems) {
    if (itemMatchesCategory(item, cat)) count += 1;
  }
  return count;
}

function formatRelativeTime(timestamp: number): string {
  if (!timestamp || !Number.isFinite(timestamp)) return '';
  const diffMin = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (diffMin < 1) return 'たった今';
  if (diffMin < 60) return `${diffMin}分前`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}時間前`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay}日前`;
}

function formatClock(date: Date): string {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

function formatDateTime(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}/${m}/${d} ${formatClock(date)}`;
}

function extractHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

function buildSparkPoints(score: number, seed: number): number[] {
  const peak = Math.max(25, Math.min(100, score));
  const weights = [0.12, 0.19, 0.28, 0.42, 0.58, 0.74, 0.89, 1.0];
  return weights.map((w, i) => {
    const ripple = ((seed * 17 + i * 13) % 7) - 3;
    return Math.max(4, Math.round(peak * w + ripple));
  });
}

function buildSparklineMarkup(points: number[], strokeColor: string): string {
  const width = 82;
  const height = 38;
  const max = Math.max(...points);
  const min = Math.min(...points);
  const range = max - min || 1;
  const coords = points.map((p, i) => {
    const x = (i / (points.length - 1)) * (width - 4) + 2;
    const y = height - 4 - ((p - min) / range) * (height - 8);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  const linePath = `M ${coords.join(' L ')}`;
  const areaPath = `${linePath} L ${(width - 2).toFixed(1)},${height} L 2,${height} Z`;
  return `
    <defs>
      <linearGradient id="ytcTwSpotGrad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="${strokeColor}" stop-opacity="0.32" />
        <stop offset="100%" stop-color="${strokeColor}" stop-opacity="0.0" />
      </linearGradient>
    </defs>
    <path d="${areaPath}" fill="url(#ytcTwSpotGrad)" />
    <path d="${linePath}" stroke="${strokeColor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
  `;
}

function createHeatBadge(approxTraffic: string, timestamp: number, compact = false): HTMLElement {
  const heat = computeTrendHeat(approxTraffic, timestamp);
  const badge = document.createElement('span');
  badge.className = `ytc-tw-heat-badge is-${heat.level}${compact ? ' is-compact' : ''}`;
  badge.title = `注目度スコア: ${heat.score} / 100（検索数・新着鮮度から算出）`;
  badge.textContent = `${heat.icon} ${compact ? heat.shortLabel : heat.label}`;
  return badge;
}

function updateSidebarActive(): void {
  document
    .querySelectorAll(`.${SIDEBAR_BTN_CLASS}, .${MINI_SIDEBAR_BTN_CLASS}`)
    .forEach((btn) => btn.classList.toggle('ytc-sidebar-active', modalOpen));
}

function stopSpotTimer(): void {
  if (spotTimerId !== null) {
    window.clearInterval(spotTimerId);
    spotTimerId = null;
  }
}

function startSpotTimer(): void {
  stopSpotTimer();
  spotTimerId = window.setInterval(() => {
    if (!modalOpen || !isPlaying || settingsPanelOpen) return;
    const filtered = getFilteredItems();
    if (filtered.length <= 1) return;
    spotIndex = (spotIndex + 1) % filtered.length;
    updateSpotlightOnly();
  }, 4500);
}

/**
 * 地域セレクトボックス（全国＋47都道府県を地方別 optgroup で構成）を生成する
 */
function buildGeoSelectElement(
  value: string,
  className: string,
  ariaLabel: string,
  onChange: (nextGeo: string) => void,
): HTMLSelectElement {
  const select = document.createElement('select');
  select.className = className;
  select.setAttribute('aria-label', ariaLabel);

  for (const area of AREA_ORDER) {
    const options = TREND_GEO_OPTIONS.filter((o) => o.area === area);
    if (options.length === 0) continue;
    if (area === '全国') {
      for (const opt of options) {
        const o = document.createElement('option');
        o.value = opt.geo;
        o.textContent = opt.label;
        o.selected = value === opt.geo;
        select.appendChild(o);
      }
      continue;
    }
    const group = document.createElement('optgroup');
    group.label = area;
    for (const opt of options) {
      const o = document.createElement('option');
      o.value = opt.geo;
      o.textContent = opt.label;
      o.selected = value === opt.geo;
      group.appendChild(o);
    }
    select.appendChild(group);
  }

  select.addEventListener('change', () => onChange(select.value));
  return select;
}

/**
 * スポットライト領域のみを差し替える
 */
function updateSpotlightOnly(): void {
  const modal = document.getElementById(MODAL_ID);
  if (!modal) return;
  const spotEl = modal.querySelector<HTMLElement>('.ytc-tw-spotlight');
  if (!spotEl) return;
  const filtered = getFilteredItems();
  if (filtered.length === 0) return;

  const safeIdx = spotIndex % filtered.length;
  const item = filtered[safeIdx];
  const heat = computeTrendHeat(item.approxTraffic, item.timestamp);
  const rel = formatRelativeTime(item.timestamp);

  const labelEl = spotEl.querySelector<HTMLElement>('.ytc-tw-spot-label');
  if (labelEl) {
    labelEl.textContent = rel ? `ライブ注目 #${safeIdx + 1} • ${rel}` : `ライブ注目 #${safeIdx + 1}`;
  }
  const kwEl = spotEl.querySelector<HTMLElement>('.ytc-tw-spot-keyword');
  if (kwEl) kwEl.textContent = item.title;
  const volEl = spotEl.querySelector<HTMLElement>('.ytc-tw-spot-vol');
  if (volEl) volEl.textContent = item.approxTraffic ? `${item.approxTraffic} 検索` : '急上昇中';
  const badgeEl = spotEl.querySelector<HTMLElement>('.ytc-tw-heat-badge');
  if (badgeEl) {
    badgeEl.className = `ytc-tw-heat-badge is-${heat.level} is-compact`;
    badgeEl.textContent = `${heat.icon} ${heat.shortLabel}`;
  }
  const chartEl = spotEl.querySelector<SVGSVGElement>('.ytc-tw-spot-chart');
  if (chartEl) {
    const stroke =
      heat.level === 'blazing'
        ? '#ef4444'
        : heat.level === 'hot'
          ? '#f97316'
          : heat.level === 'warm'
            ? '#eab308'
            : '#38bdf8';
    chartEl.innerHTML = buildSparklineMarkup(buildSparkPoints(heat.score, safeIdx + 1), stroke);
  }
  spotEl.dataset.heat = heat.level;
}

/**
 * 既存行 DOM のサムネイル・ソースバッジ・件数・展開中ニュースパネルだけをインプレース更新する
 */
function patchTrendRowDom(idx: number, item: TrendEntry): void {
  const modal = document.getElementById(MODAL_ID);
  if (!modal) return;
  const rowWrap = modal.querySelector<HTMLElement>(
    `.ytc-tw-trend-item[data-index="${idx}"]`,
  );
  if (!rowWrap) return;

  // サムネ＋ソースバッジ更新
  const thumbWrap = rowWrap.querySelector<HTMLElement>('.ytc-tw-row-thumb-wrap');
  const thumbSrc = item.picture || item.newsItems[0]?.picture || '';
  if (thumbWrap && thumbSrc) {
    thumbWrap.innerHTML = '';
    const img = document.createElement('img');
    img.className = 'ytc-tw-row-thumb';
    img.src = thumbSrc;
    img.alt = '';
    img.loading = 'lazy';
    thumbWrap.appendChild(img);
    const sourceLabel = item.pictureSource || item.newsItems[0]?.source || '';
    if (sourceLabel) {
      const badge = document.createElement('span');
      badge.className = 'ytc-tw-row-thumb-badge';
      badge.textContent = sourceLabel;
      thumbWrap.appendChild(badge);
    }
  }

  // ニュース件数更新
  const countEl = rowWrap.querySelector<HTMLElement>('.ytc-tw-news-count');
  if (countEl && item.newsItems.length > 0) {
    countEl.textContent = `ニュース ${item.newsItems.length}件`;
  }

  // 展開中なら詳細パネルも差し替える（スクロール位置不変）
  if (rowWrap.classList.contains('is-expanded')) {
    const oldDetail = rowWrap.querySelector('.ytc-tw-trend-detail');
    const nextDetail = buildTrendDetailElement(item);
    if (oldDetail) {
      oldDetail.replaceWith(nextDetail);
    } else {
      rowWrap.appendChild(nextDetail);
    }
  }
}

/**
 * 1件の急上昇ワードのニュース・サムネイルを Bing News RSS 経由で補完する
 */
async function hydrateTrendNews(item: TrendEntry, idx: number, seq: number): Promise<void> {
  const key = itemKey(item.title);
  if (item.newsItems.length > 0 && item.picture) return;
  if (newsLoadingKeys.has(key) || newsFetchedKeys.has(key)) return;

  newsLoadingKeys.add(key);
  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'KUBEDECK_TRENDS_NEWS_FETCH',
      query: item.title,
    })) as
      | {
          ok?: boolean;
          picture?: string;
          pictureSource?: string;
          newsItems?: TrendNewsItem[];
        }
      | undefined;

    if (seq !== hydrationSeq || !modalOpen) return;

    if (res?.ok && Array.isArray(res.newsItems) && res.newsItems.length > 0) {
      newsFetchedKeys.add(key);
      if (!item.picture && res.picture) item.picture = res.picture;
      if (!item.pictureSource && res.pictureSource) item.pictureSource = res.pictureSource;
      if (item.newsItems.length === 0) {
        item.newsItems = res.newsItems;
      }
    }
    const filtered = getFilteredItems();
    const currentIdx = filtered.indexOf(item);
    patchTrendRowDom(currentIdx >= 0 ? currentIdx : idx, item);
  } catch {
    // 空結果や失敗時は再試行可能にするため fetched 扱いしない
    const filtered = getFilteredItems();
    const currentIdx = filtered.indexOf(item);
    patchTrendRowDom(currentIdx >= 0 ? currentIdx : idx, item);
  } finally {
    newsLoadingKeys.delete(key);
  }
}

/**
 * ニュース補完パイプライン（Observer・キュー・世代番号）をリセットする
 */
function resetHydrationPipeline(): void {
  hydrationSeq += 1;
  hydrateObserver?.disconnect();
  hydrateObserver = null;
  hydrateQueue = [];
}

/**
 * キュー内の未取得項目を最大並列数で順次取得する
 */
function drainHydrateQueue(seq: number): void {
  while (hydrateActiveCount < AUTO_HYDRATE_CONCURRENCY && hydrateQueue.length > 0) {
    if (seq !== hydrationSeq || !modalOpen) return;
    const next = hydrateQueue.shift();
    if (!next) return;
    hydrateActiveCount += 1;
    void hydrateTrendNews(next.item, next.idx, seq).finally(() => {
      window.setTimeout(() => {
        hydrateActiveCount = Math.max(0, hydrateActiveCount - 1);
        if (seq === hydrationSeq && modalOpen) {
          drainHydrateQueue(seq);
        }
      }, AUTO_HYDRATE_DELAY_MS);
    });
  }
}

/**
 * 未取得の急上昇ワードをニュース補完キューへ追加する
 */
function enqueueHydrate(item: TrendEntry, idx: number): void {
  const key = itemKey(item.title);
  if (item.picture && item.newsItems.length > 0) return;
  if (newsFetchedKeys.has(key) || newsLoadingKeys.has(key)) return;
  if (hydrateQueue.some((q) => itemKey(q.item.title) === key)) return;
  hydrateQueue.push({ item, idx });
  drainHydrateQueue(hydrationSeq);
}

/**
 * 一覧の可視領域（前後260pxバッファ含む）に入った行のニュース・サムネイルを自動取得する
 */
function setupVisibleHydrationObserver(listEl: HTMLElement, shownItems: TrendEntry[]): void {
  hydrateObserver?.disconnect();
  hydrateObserver = null;

  const seq = hydrationSeq;
  const observer = new IntersectionObserver(
    (entries) => {
      if (seq !== hydrationSeq || !modalOpen) {
        observer.disconnect();
        return;
      }
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target as HTMLElement;
        const idx = Number(el.dataset.index);
        observer.unobserve(el);
        const item = shownItems[idx];
        if (item) {
          enqueueHydrate(item, idx);
        }
      }
    },
    {
      root: listEl,
      rootMargin: '120px 0px',
      threshold: 0.01,
    },
  );

  hydrateObserver = observer;
  listEl.querySelectorAll<HTMLElement>('.ytc-tw-trend-item').forEach((el) => {
    const idx = Number(el.dataset.index);
    const item = shownItems[idx];
    if (!item) return;
    const key = itemKey(item.title);
    if ((!item.picture || item.newsItems.length === 0) && !newsFetchedKeys.has(key)) {
      observer.observe(el);
    }
  });
}

/**
 * Background 経由で地域別検索インタレストを取得する
 */
async function loadRegionalInterest(hours: TrendHours, forceRefresh = false): Promise<void> {
  regionLoading = true;
  renderRegionsOnly();

  try {
    const geos = getTrackedRegions();
    const res = (await chrome.runtime.sendMessage({
      type: 'KUBEDECK_TRENDS_REGIONS_FETCH',
      hours,
      forceRefresh,
      geos,
    })) as { ok?: boolean; regions?: RegionInterestEntry[] } | undefined;

    if (hours !== selectedHours) return;
    if (res?.ok && Array.isArray(res.regions)) {
      regionEntries = res.regions;
    }
  } catch {
    // 地域別データの取得失敗はメイン一覧の妨げにしない
  } finally {
    if (hours === selectedHours) {
      regionLoading = false;
      renderRegionsOnly();
    }
  }
}

/**
 * 地域別バー領域のみを差し替える
 */
function renderRegionsOnly(): void {
  const modal = document.getElementById(MODAL_ID);
  if (!modal) return;
  const container = modal.querySelector<HTMLElement>('.ytc-tw-region-bars');
  if (!container) return;

  container.innerHTML = '';
  if (regionLoading && regionEntries.length === 0) {
    const loadingEl = document.createElement('div');
    loadingEl.className = 'ytc-tw-region-empty';
    loadingEl.textContent = '地域データを取得中...';
    container.appendChild(loadingEl);
    return;
  }

  if (regionEntries.length === 0) {
    const emptyEl = document.createElement('div');
    emptyEl.className = 'ytc-tw-region-empty';
    emptyEl.textContent = '地域データを取得できませんでした';
    container.appendChild(emptyEl);
    return;
  }

  for (const r of regionEntries) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `ytc-tw-region-bar-row${selectedGeo === r.geo ? ' is-active' : ''}`;
    row.title = `${r.pref} の急上昇トレンドを表示`;
    row.innerHTML = `
      <span class="ytc-tw-pref-name">${r.pref}</span>
      <span class="ytc-tw-bar-track-wrap">
        <span class="ytc-tw-bar-track"><span class="ytc-tw-bar-fill is-region" style="width:${Math.max(4, r.score)}%;"></span></span>
        <span class="ytc-tw-bar-top-kw">${r.topKeywords ? `注目: ${r.topKeywords}` : 'データなし'}</span>
      </span>
      <span class="ytc-tw-bar-count">${r.score}</span>
    `;
    row.addEventListener('click', () => {
      if (selectedGeo === r.geo) return;
      selectedGeo = r.geo;
      void loadTrends(selectedHours, selectedGeo, false);
    });
    container.appendChild(row);
  }
}

/**
 * Background 経由で Google 急上昇ワードを取得する（本家 ds:0 全件＋RSS＋Bingニュース補完）
 */
async function loadTrends(
  hours: TrendHours,
  geo: TrendGeo = selectedGeo,
  forceRefresh = false,
): Promise<void> {
  loading = true;
  errorText = null;
  resetHydrationPipeline();
  renderModalContent(true);

  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'KUBEDECK_TRENDS_FETCH',
      hours,
      geo,
      forceRefresh,
    })) as { ok?: boolean; items?: TrendEntry[]; error?: string } | undefined;

    if (hours !== selectedHours || geo !== selectedGeo) return;

    if (!res?.ok || !Array.isArray(res.items)) {
      throw new Error(res?.error || '急上昇ワードの取得に失敗しました。');
    }
    trendsItems = res.items;
    lastUpdatedAt = new Date();
    visibleLimit = INITIAL_VISIBLE_COUNT;
    expandedIndex = trendsItems.length > 0 ? 0 : null;
    spotIndex = 0;
  } catch (err) {
    if (hours !== selectedHours || geo !== selectedGeo) return;
    errorText = err instanceof Error ? err.message : '急上昇ワードの取得に失敗しました。';
    trendsItems = [];
    expandedIndex = null;
    spotIndex = 0;
  } finally {
    if (hours === selectedHours && geo === selectedGeo) {
      loading = false;
      renderModalContent(true);
    }
  }
}

function closeTrendsModal(): void {
  modalOpen = false;
  settingsPanelOpen = false;
  timeMenuOpen = false;
  categoryMenuOpen = false;
  resetHydrationPipeline();
  stopSpotTimer();
  const modal = document.getElementById(MODAL_ID);
  if (modal) modal.remove();
  updateSidebarActive();
}

function buildTimeDropdown(): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'ytc-tw-time-dropdown';

  const currentOpt = HOUR_OPTIONS.find((opt) => opt.hours === selectedHours) ?? HOUR_OPTIONS[1];

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ytc-tw-time-btn';
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.setAttribute('aria-expanded', String(timeMenuOpen));
  btn.innerHTML = `${CALENDAR_ICON_SVG}<span>${currentOpt.label}</span>${CHEVRON_DOWN_SVG}`;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    categoryMenuOpen = false;
    timeMenuOpen = !timeMenuOpen;
    renderModalContent();
  });
  wrap.appendChild(btn);

  if (!timeMenuOpen) return wrap;

  const menu = document.createElement('div');
  menu.className = 'ytc-tw-time-menu';
  menu.setAttribute('role', 'listbox');

  const menuHeader = document.createElement('div');
  menuHeader.className = 'ytc-tw-time-menu-header';
  menuHeader.textContent = '急上昇の開始';
  menu.appendChild(menuHeader);

  for (const opt of HOUR_OPTIONS) {
    const isActive = selectedHours === opt.hours;
    const item = document.createElement('button');
    item.type = 'button';
    item.className = `ytc-tw-time-option${isActive ? ' is-active' : ''}`;
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', String(isActive));
    item.innerHTML = `<span class="ytc-tw-time-check">✓</span><span>${opt.label}</span>`;
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      timeMenuOpen = false;
      if (selectedHours === opt.hours && trendsItems.length > 0 && !errorText) {
        renderModalContent();
        return;
      }
      selectedHours = opt.hours;
      void loadTrends(opt.hours, selectedGeo, false);
      void loadRegionalInterest(opt.hours, false);
    });
    menu.appendChild(item);
  }

  wrap.appendChild(menu);
  return wrap;
}

function buildCategoryDropdown(): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'ytc-tw-cat-dropdown';

  const currentOpt =
    TREND_CATEGORY_OPTIONS.find((opt) => opt.category === selectedCategory) ??
    TREND_CATEGORY_OPTIONS[0];
  const currentCount = countByCategory(selectedCategory);

  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'ytc-tw-cat-trigger';
  trigger.classList.toggle('is-open', categoryMenuOpen);
  trigger.classList.toggle('is-filtered', selectedCategory !== 'all');
  trigger.setAttribute('aria-haspopup', 'listbox');
  trigger.setAttribute('aria-expanded', String(categoryMenuOpen));
  trigger.innerHTML = `<span class="ytc-tw-cat-trigger-icon">${CATEGORY_ICON_SVG}</span><span>${trendsItems.length > 0 ? `${currentOpt.label} (${currentCount})` : currentOpt.label}</span>${CHEVRON_DOWN_SVG}`;
  trigger.addEventListener('click', (e) => {
    e.stopPropagation();
    timeMenuOpen = false;
    categoryMenuOpen = !categoryMenuOpen;
    renderModalContent();
  });
  wrap.appendChild(trigger);

  if (!categoryMenuOpen) return wrap;

  const menu = document.createElement('div');
  menu.className = 'ytc-tw-cat-menu';
  menu.setAttribute('role', 'listbox');

  const menuTitle = document.createElement('div');
  menuTitle.className = 'ytc-tw-cat-menu-title';
  menuTitle.textContent = 'カテゴリ';
  menu.appendChild(menuTitle);

  TREND_CATEGORY_OPTIONS.forEach((opt, idx) => {
    const count = countByCategory(opt.category);
    const isActive = selectedCategory === opt.category;

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ytc-tw-cat-option';
    btn.classList.toggle('is-active', isActive);
    btn.classList.toggle('is-empty', trendsItems.length > 0 && count === 0 && !isActive);
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', String(isActive));

    const left = document.createElement('span');
    left.className = 'ytc-tw-cat-option-left';
    const check = document.createElement('span');
    check.className = 'ytc-tw-cat-check';
    check.textContent = isActive ? '✓' : '';
    const text = document.createElement('span');
    text.textContent = opt.label;
    left.append(check, text);

    const countEl = document.createElement('span');
    countEl.className = 'ytc-tw-cat-count';
    countEl.textContent = trendsItems.length > 0 ? String(count) : '-';

    btn.append(left, countEl);
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      selectedCategory = opt.category;
      visibleLimit = INITIAL_VISIBLE_COUNT;
      expandedIndex = 0;
      spotIndex = 0;
      categoryMenuOpen = false;
      resetHydrationPipeline();
      renderModalContent(true);
    });
    menu.appendChild(btn);

    if (idx === 0) {
      const divider = document.createElement('div');
      divider.className = 'ytc-tw-cat-divider';
      menu.appendChild(divider);
    }
  });

  wrap.appendChild(menu);
  return wrap;
}

/**
 * 展開詳細パネル（関連ニュース＋本家関連キーワード＋検索ボタン）を構築する
 */
function buildTrendDetailElement(item: TrendEntry): HTMLElement {
  const detail = document.createElement('div');
  detail.className = 'ytc-tw-trend-detail';

  const box = document.createElement('div');
  box.className = 'ytc-tw-detail-box';

  const detailHeader = document.createElement('div');
  detailHeader.className = 'ytc-tw-detail-header';
  const detailLabel = document.createElement('span');
  detailLabel.className = 'ytc-tw-detail-label';
  detailLabel.textContent =
    item.newsItems.length > 0
      ? `関連ニューストピック（${item.newsItems.length} 件）`
      : '関連ニューストピック';

  const actions = document.createElement('div');
  actions.className = 'ytc-tw-detail-actions';

  const ytBtn = document.createElement('a');
  ytBtn.className = 'ytc-tw-action-btn is-primary';
  ytBtn.href = `/results?search_query=${encodeURIComponent(item.title)}`;
  ytBtn.textContent = 'YouTube で検索';
  ytBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closeTrendsModal();
  });

  const gBtn = document.createElement('a');
  gBtn.className = 'ytc-tw-action-btn';
  gBtn.href = `https://www.google.com/search?q=${encodeURIComponent(item.title)}`;
  gBtn.target = '_blank';
  gBtn.rel = 'noopener noreferrer';
  gBtn.textContent = 'Google 検索 ↗';
  gBtn.addEventListener('click', (e) => e.stopPropagation());

  const nBtn = document.createElement('a');
  nBtn.className = 'ytc-tw-action-btn';
  nBtn.href = `https://news.google.com/search?q=${encodeURIComponent(item.title)}&hl=ja&gl=JP&ceid=JP:ja`;
  nBtn.target = '_blank';
  nBtn.rel = 'noopener noreferrer';
  nBtn.textContent = 'ニュース ↗';
  nBtn.addEventListener('click', (e) => e.stopPropagation());

  actions.append(ytBtn, gBtn, nBtn);
  detailHeader.append(detailLabel, actions);
  box.appendChild(detailHeader);

  const key = itemKey(item.title);
  if (item.newsItems.length > 0) {
    const newsList = document.createElement('div');
    newsList.className = 'ytc-tw-news-list';
    for (const news of item.newsItems) {
      const card = document.createElement('a');
      card.className = 'ytc-tw-news-card';
      card.href = news.url;
      card.target = '_blank';
      card.rel = 'noopener noreferrer';
      card.addEventListener('click', (e) => e.stopPropagation());

      if (news.picture) {
        const nThumb = document.createElement('img');
        nThumb.className = 'ytc-tw-news-thumb';
        nThumb.src = news.picture;
        nThumb.alt = '';
        nThumb.loading = 'lazy';
        card.appendChild(nThumb);
      }

      const nBody = document.createElement('div');
      nBody.className = 'ytc-tw-news-body';

      const nMeta = document.createElement('div');
      nMeta.className = 'ytc-tw-news-meta';
      const nSource = document.createElement('span');
      nSource.className = 'ytc-tw-news-source';
      nSource.textContent = news.source || extractHostname(news.url) || 'ニュース';
      const nHost = document.createElement('span');
      nHost.className = 'ytc-tw-news-host';
      nHost.textContent = `${extractHostname(news.url)} ↗`;
      nMeta.append(nSource, nHost);

      const nTitle = document.createElement('div');
      nTitle.className = 'ytc-tw-news-title';
      nTitle.textContent = news.title;

      nBody.append(nMeta, nTitle);
      if (news.snippet) {
        const nSnippet = document.createElement('p');
        nSnippet.className = 'ytc-tw-news-snippet';
        nSnippet.textContent = news.snippet;
        nBody.appendChild(nSnippet);
      }

      card.appendChild(nBody);
      newsList.appendChild(card);
    }
    box.appendChild(newsList);
  } else if (newsLoadingKeys.has(key) || !newsFetchedKeys.has(key)) {
    const loadingMsg = document.createElement('div');
    loadingMsg.className = 'ytc-tw-news-loading';
    loadingMsg.textContent = '関連ニュースとサムネイルを取得しています...';
    box.appendChild(loadingMsg);
  } else {
    const emptyNews = document.createElement('div');
    emptyNews.className = 'ytc-tw-empty-news';
    emptyNews.textContent = '一致する関連ニュース記事が見つかりませんでした。';
    box.appendChild(emptyNews);
  }

  if (item.relatedQueries.length > 0) {
    const relLabel = document.createElement('div');
    relLabel.className = 'ytc-tw-detail-label';
    relLabel.textContent = '関連急上昇キーワード';
    const tags = document.createElement('div');
    tags.className = 'ytc-tw-related-tags';
    for (const q of item.relatedQueries) {
      const a = document.createElement('a');
      a.className = 'ytc-tw-related-tag';
      a.href = `https://www.google.com/search?q=${encodeURIComponent(q)}`;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = q;
      a.addEventListener('click', (e) => e.stopPropagation());
      tags.appendChild(a);
    }
    box.append(relLabel, tags);
  }

  detail.appendChild(box);
  return detail;
}

/**
 * 既存 DOM 上でアコーディオンの開閉のみを切り替える（スクロール位置不変）
 */
function toggleItemInPlace(idx: number, item: TrendEntry): void {
  const modal = document.getElementById(MODAL_ID);
  if (!modal) return;
  const listEl = modal.querySelector<HTMLElement>('.ytc-tw-ranking-list');
  if (!listEl) return;

  const prevIdx = expandedIndex;
  const nextIdx = prevIdx === idx ? null : idx;

  if (prevIdx !== null) {
    const prevEl = listEl.querySelector<HTMLElement>(`.ytc-tw-trend-item[data-index="${prevIdx}"]`);
    if (prevEl) {
      prevEl.classList.remove('is-expanded');
      prevEl.querySelector('.ytc-tw-trend-row')?.setAttribute('aria-expanded', 'false');
      prevEl.querySelector('.ytc-tw-trend-detail')?.remove();
    }
  }

  if (nextIdx !== null) {
    const nextEl = listEl.querySelector<HTMLElement>(`.ytc-tw-trend-item[data-index="${nextIdx}"]`);
    if (nextEl) {
      nextEl.classList.add('is-expanded');
      nextEl.querySelector('.ytc-tw-trend-row')?.setAttribute('aria-expanded', 'true');
      nextEl.appendChild(buildTrendDetailElement(item));
      if (item.newsItems.length === 0) {
        void hydrateTrendNews(item, nextIdx, hydrationSeq);
      }
    }
  }

  expandedIndex = nextIdx;
  spotIndex = idx;
  updateSpotlightOnly();
}

function buildTrendItem(item: TrendEntry, idx: number): HTMLElement {
  const rank = idx + 1;
  const isExpanded = expandedIndex === idx;
  const heat = computeTrendHeat(item.approxTraffic, item.timestamp);
  const rel = formatRelativeTime(item.timestamp);

  const wrapper = document.createElement('div');
  wrapper.className = `ytc-tw-trend-item${isExpanded ? ' is-expanded' : ''}`;
  wrapper.dataset.heat = heat.level;
  wrapper.dataset.index = String(idx);

  const row = document.createElement('div');
  row.className = 'ytc-tw-trend-row';
  row.setAttribute('role', 'button');
  row.setAttribute('tabindex', '0');
  row.setAttribute('aria-expanded', String(isExpanded));

  const onToggle = () => toggleItemInPlace(idx, item);
  row.addEventListener('click', onToggle);
  row.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onToggle();
    }
  });

  const rankEl = document.createElement('div');
  rankEl.className = `ytc-tw-rank-num${rank <= 3 ? ' is-top3' : ''}`;
  rankEl.textContent = String(rank);

  const thumbWrap = document.createElement('div');
  thumbWrap.className = 'ytc-tw-row-thumb-wrap';
  const thumbSrc = item.picture || item.newsItems[0]?.picture || '';
  if (thumbSrc) {
    const thumb = document.createElement('img');
    thumb.className = 'ytc-tw-row-thumb';
    thumb.src = thumbSrc;
    thumb.alt = '';
    thumb.loading = 'lazy';
    thumbWrap.appendChild(thumb);
  } else {
    const placeholder = document.createElement('div');
    placeholder.className = 'ytc-tw-row-thumb-placeholder';
    placeholder.textContent = heat.icon;
    thumbWrap.appendChild(placeholder);
  }
  const sourceLabel = item.pictureSource || item.newsItems[0]?.source || '';
  if (sourceLabel) {
    const badge = document.createElement('span');
    badge.className = 'ytc-tw-row-thumb-badge';
    badge.textContent = sourceLabel;
    thumbWrap.appendChild(badge);
  }

  const kwInfo = document.createElement('div');
  kwInfo.className = 'ytc-tw-kw-info';

  const kwTitle = document.createElement('div');
  kwTitle.className = 'ytc-tw-kw-title';
  kwTitle.textContent = item.title;

  const kwSub = document.createElement('div');
  kwSub.className = 'ytc-tw-kw-sub';
  const catTag = document.createElement('span');
  catTag.className = 'ytc-tw-cat-tag';
  catTag.textContent = TREND_CATEGORY_LABEL_MAP[item.category] ?? 'その他';
  kwSub.append(catTag, createHeatBadge(item.approxTraffic, item.timestamp, true));
  const newsCount = document.createElement('span');
  newsCount.className = 'ytc-tw-news-count';
  if (item.newsItems.length > 0) {
    newsCount.textContent = `ニュース ${item.newsItems.length}件`;
  } else if (item.relatedQueries.length > 0) {
    newsCount.textContent = `関連 ${item.relatedQueries.length}件`;
  }
  kwSub.appendChild(newsCount);
  kwInfo.append(kwTitle, kwSub);

  const volCol = document.createElement('div');
  volCol.className = 'ytc-tw-vol-col';
  const volNum = document.createElement('span');
  volNum.className = 'ytc-tw-vol-num';
  volNum.textContent = item.approxTraffic || '-';
  const volScore = document.createElement('span');
  volScore.className = 'ytc-tw-vol-score';
  volScore.textContent =
    item.growthPercent !== null && item.growthPercent > 0
      ? `↑ ${item.growthPercent.toLocaleString('ja-JP')}%`
      : `注目度 ${heat.score}`;
  volCol.append(volNum, volScore);

  const occurCol = document.createElement('div');
  occurCol.className = 'ytc-tw-occur-col';
  const occurRel = document.createElement('span');
  occurRel.className = 'ytc-tw-occur-rel';
  occurRel.textContent = rel || '新着';
  const statusPill = document.createElement('span');
  statusPill.className = `ytc-tw-status-pill is-${heat.level}`;
  statusPill.textContent = heat.score >= 60 ? '↗ 急上昇' : '↗ 有効';
  occurCol.append(occurRel, statusPill);

  row.append(rankEl, thumbWrap, kwInfo, volCol, occurCol);
  wrapper.appendChild(row);

  if (isExpanded) {
    wrapper.appendChild(buildTrendDetailElement(item));
  }

  return wrapper;
}

/**
 * 地域設定パネル（デフォルト地域＋地域別表示都道府県・最大6件）を構築する
 */
function buildSettingsPanel(): HTMLElement {
  const overlay = document.createElement('div');
  overlay.className = 'ytc-tw-settings-overlay';
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      settingsPanelOpen = false;
      renderModalContent();
    }
  });

  const panel = document.createElement('div');
  panel.className = 'ytc-tw-settings-panel';

  const head = document.createElement('div');
  head.className = 'ytc-tw-settings-head';
  const title = document.createElement('h3');
  title.className = 'ytc-tw-settings-title';
  title.textContent = 'Google 急上昇・地域設定';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ytc-tw-icon-btn';
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', () => {
    settingsPanelOpen = false;
    renderModalContent();
  });
  head.append(title, closeBtn);

  const body = document.createElement('div');
  body.className = 'ytc-tw-settings-body';

  // デフォルト表示地域
  const defField = document.createElement('div');
  defField.className = 'ytc-tw-settings-field';
  const defLabel = document.createElement('label');
  defLabel.className = 'ytc-tw-settings-label';
  defLabel.textContent = 'モーダルを開いた時のデフォルト表示地域';
  const defSelect = buildGeoSelectElement(
    draftDefaultGeo,
    'ytc-tw-region-select ytc-tw-settings-select',
    'デフォルト表示地域',
    (val) => {
      draftDefaultGeo = val;
    },
  );
  defField.append(defLabel, defSelect);
  body.appendChild(defField);

  // 地域別インタレストに表示する都道府県（最大6件）
  const trackField = document.createElement('div');
  trackField.className = 'ytc-tw-settings-field';
  const trackLabel = document.createElement('div');
  trackLabel.className = 'ytc-tw-settings-label';
  trackLabel.textContent = `右カラム「地域別 検索インタレスト」に表示する都道府県（最大6件・選択中: ${draftTrackedRegions.length}件）`;
  trackField.appendChild(trackLabel);

  const areasWrap = document.createElement('div');
  areasWrap.className = 'ytc-tw-pref-areas';

  for (const area of AREA_ORDER) {
    if (area === '全国') continue;
    const prefs = TREND_GEO_OPTIONS.filter((o) => o.area === area);
    const areaBox = document.createElement('div');
    areaBox.className = 'ytc-tw-pref-area';
    const areaTitle = document.createElement('div');
    areaTitle.className = 'ytc-tw-pref-area-title';
    areaTitle.textContent = area;
    const grid = document.createElement('div');
    grid.className = 'ytc-tw-pref-grid';

    for (const p of prefs) {
      const checked = draftTrackedRegions.includes(p.geo);
      const disabled = !checked && draftTrackedRegions.length >= 6;
      const lbl = document.createElement('label');
      lbl.className = `ytc-tw-pref-chip${checked ? ' is-checked' : ''}${disabled ? ' is-disabled' : ''}`;
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = checked;
      cb.disabled = disabled;
      cb.addEventListener('change', () => {
        if (cb.checked) {
          if (draftTrackedRegions.length < 6 && !draftTrackedRegions.includes(p.geo)) {
            draftTrackedRegions = [...draftTrackedRegions, p.geo];
          }
        } else {
          draftTrackedRegions = draftTrackedRegions.filter((g) => g !== p.geo);
        }
        renderModalContent();
      });
      const txt = document.createElement('span');
      txt.textContent = p.shortLabel;
      lbl.append(cb, txt);
      grid.appendChild(lbl);
    }

    areaBox.append(areaTitle, grid);
    areasWrap.appendChild(areaBox);
  }
  trackField.appendChild(areasWrap);
  body.appendChild(trackField);

  // フッター
  const foot = document.createElement('div');
  foot.className = 'ytc-tw-settings-foot';

  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'ytc-tw-cycle-btn';
  resetBtn.textContent = '既定に戻す';
  resetBtn.addEventListener('click', () => {
    draftDefaultGeo = 'JP';
    draftTrackedRegions = [...DEFAULT_TRACKED_REGIONS];
    renderModalContent();
  });

  const rightBtns = document.createElement('div');
  rightBtns.className = 'ytc-tw-settings-foot-right';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'ytc-tw-cycle-btn';
  cancelBtn.textContent = 'キャンセル';
  cancelBtn.addEventListener('click', () => {
    settingsPanelOpen = false;
    renderModalContent();
  });

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'ytc-tw-action-btn is-primary ytc-tw-save-btn';
  saveBtn.textContent = '保存して適用';
  saveBtn.addEventListener('click', () => {
    const nextTracked =
      draftTrackedRegions.length > 0 ? [...draftTrackedRegions] : [...DEFAULT_TRACKED_REGIONS];
    latestUpdateSettings?.({
      trends: {
        defaultGeo: draftDefaultGeo,
        trackedRegions: nextTracked,
      },
    });
    if (latestSettings) {
      latestSettings = {
        ...latestSettings,
        trends: {
          defaultGeo: draftDefaultGeo,
          trackedRegions: nextTracked,
        },
      };
    }
    const geoChanged = selectedGeo !== draftDefaultGeo;
    selectedGeo = draftDefaultGeo;
    settingsPanelOpen = false;
    regionEntries = [];
    void loadRegionalInterest(selectedHours, true);
    if (geoChanged) {
      void loadTrends(selectedHours, selectedGeo, false);
    } else {
      renderModalContent();
    }
  });

  rightBtns.append(cancelBtn, saveBtn);
  foot.append(resetBtn, rightBtns);

  panel.append(head, body, foot);
  overlay.appendChild(panel);
  return overlay;
}

function buildSideColumn(filteredItems: TrendEntry[]): HTMLElement {
  const side = document.createElement('aside');
  side.className = 'ytc-tw-side-col';

  if (filteredItems.length > 0) {
    const safeIdx = spotIndex % filteredItems.length;
    const item = filteredItems[safeIdx];
    const heat = computeTrendHeat(item.approxTraffic, item.timestamp);
    const rel = formatRelativeTime(item.timestamp);

    const spot = document.createElement('div');
    spot.className = 'ytc-tw-spotlight';
    spot.dataset.heat = heat.level;
    spot.title = 'クリックして左リストで展開';
    spot.addEventListener('click', () => {
      if (safeIdx >= visibleLimit) {
        visibleLimit = safeIdx + 10;
        expandedIndex = safeIdx;
        renderModalContent();
      } else if (expandedIndex !== safeIdx) {
        toggleItemInPlace(safeIdx, item);
      }
      const target = document.querySelector<HTMLElement>(
        `.ytc-tw-trend-item[data-index="${safeIdx}"]`,
      );
      target?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    });

    const left = document.createElement('div');
    left.className = 'ytc-tw-spot-left';

    const eyebrow = document.createElement('div');
    eyebrow.className = 'ytc-tw-spot-eyebrow';
    const spotLabel = document.createElement('span');
    spotLabel.className = 'ytc-tw-spot-label';
    spotLabel.textContent = rel ? `ライブ注目 #${safeIdx + 1} • ${rel}` : `ライブ注目 #${safeIdx + 1}`;
    eyebrow.appendChild(spotLabel);

    const kw = document.createElement('div');
    kw.className = 'ytc-tw-spot-keyword';
    kw.textContent = item.title;

    const meta = document.createElement('div');
    meta.className = 'ytc-tw-spot-meta';
    const vol = document.createElement('span');
    vol.className = 'ytc-tw-spot-vol';
    vol.textContent = item.approxTraffic ? `${item.approxTraffic} 検索` : '急上昇中';
    meta.append(vol, createHeatBadge(item.approxTraffic, item.timestamp, true));

    left.append(eyebrow, kw, meta);

    const chart = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    chart.setAttribute('class', 'ytc-tw-spot-chart');
    chart.setAttribute('viewBox', '0 0 82 38');
    chart.setAttribute('fill', 'none');
    const stroke =
      heat.level === 'blazing'
        ? '#ef4444'
        : heat.level === 'hot'
          ? '#f97316'
          : heat.level === 'warm'
            ? '#eab308'
            : '#38bdf8';
    chart.innerHTML = buildSparklineMarkup(buildSparkPoints(heat.score, safeIdx + 1), stroke);

    spot.append(left, chart);
    side.appendChild(spot);
  }

  // カテゴリ別 構成比
  const share = summarizeCategoryShare(trendsItems);
  const currentHoursLabel =
    HOUR_OPTIONS.find((opt) => opt.hours === selectedHours)?.label ?? '過去 24 時間';

  const catSection = document.createElement('div');
  catSection.className = 'ytc-tw-analysis-section';
  catSection.innerHTML = `<div class="ytc-tw-section-heading"><h3 class="ytc-tw-section-title">カテゴリ別 構成比</h3><span class="ytc-tw-section-note">${currentHoursLabel}</span></div>`;

  const stacked = document.createElement('div');
  stacked.className = 'ytc-tw-cat-stacked-bar';
  for (const s of share) {
    const seg = document.createElement('div');
    seg.className = 'ytc-tw-cat-seg';
    seg.style.width = `${Math.max(2, s.percent)}%`;
    seg.style.background = s.color;
    seg.title = `${s.label}: ${s.count}件 (${s.percent}%)`;
    stacked.appendChild(seg);
  }
  catSection.appendChild(stacked);

  const legend = document.createElement('div');
  legend.className = 'ytc-tw-cat-legend';
  for (const s of share) {
    const item = document.createElement('div');
    item.className = 'ytc-tw-legend-item';
    item.innerHTML = `<span class="ytc-tw-legend-left"><span class="ytc-tw-legend-dot" style="background:${s.color};"></span><span class="ytc-tw-legend-name">${s.label}</span></span><span class="ytc-tw-legend-val">${s.percent}%</span>`;
    legend.appendChild(item);
  }
  catSection.appendChild(legend);
  side.appendChild(catSection);

  // 地域別 検索インタレスト
  const regionSection = document.createElement('div');
  regionSection.className = 'ytc-tw-analysis-section';
  const regionHeading = document.createElement('div');
  regionHeading.className = 'ytc-tw-section-heading';
  const regionTitle = document.createElement('h3');
  regionTitle.className = 'ytc-tw-section-title';
  regionTitle.textContent = '地域別 検索インタレスト';
  const regionNote = document.createElement('span');
  regionNote.className = 'ytc-tw-section-note';
  regionNote.textContent = '指数 0–100';
  regionHeading.append(regionTitle, regionNote);
  regionSection.appendChild(regionHeading);

  const regionBars = document.createElement('div');
  regionBars.className = 'ytc-tw-region-bars';
  regionSection.appendChild(regionBars);
  side.appendChild(regionSection);

  return side;
}

function renderModalContent(resetScroll = false): void {
  const modal = document.getElementById(MODAL_ID);
  if (!modal) return;
  const dialog = modal.querySelector<HTMLElement>('.ytc-tw-dialog');
  if (!dialog) return;

  const prevListScroll = resetScroll
    ? 0
    : (dialog.querySelector<HTMLElement>('.ytc-tw-ranking-list')?.scrollTop ?? 0);
  const prevSideScroll = resetScroll
    ? 0
    : (dialog.querySelector<HTMLElement>('.ytc-tw-side-col')?.scrollTop ?? 0);

  dialog.innerHTML = '';

  // --- Header ---
  const header = document.createElement('header');
  header.className = 'ytc-tw-header';

  const brand = document.createElement('div');
  brand.className = 'ytc-tw-brand-group';
  const iconBox = document.createElement('div');
  iconBox.className = 'ytc-tw-trend-icon';
  iconBox.innerHTML = TRENDS_ICON_SVG;

  const titleWrap = document.createElement('div');
  titleWrap.className = 'ytc-tw-title-wrap';
  const titleRow = document.createElement('div');
  titleRow.className = 'ytc-tw-title-row';
  const h2 = document.createElement('h2');
  h2.className = 'ytc-tw-title';
  h2.textContent = 'Google 急上昇トレンド';
  const liveBadge = document.createElement('span');
  liveBadge.className = `ytc-tw-live-badge${isPlaying ? '' : ' is-paused'}`;
  liveBadge.innerHTML = '<span class="ytc-tw-live-dot"></span>LIVE';
  titleRow.append(h2, liveBadge);

  const subtitle = document.createElement('span');
  subtitle.className = 'ytc-tw-subtitle';
  const geoShort = getTrendGeoLabel(selectedGeo, true);
  subtitle.textContent = lastUpdatedAt
    ? `${geoShort} • 更新 ${formatClock(lastUpdatedAt)}`
    : `${geoShort} • 読み込み中...`;
  titleWrap.append(titleRow, subtitle);
  brand.append(iconBox, titleWrap);

  const controls = document.createElement('div');
  controls.className = 'ytc-tw-header-controls';

  const regionSelect = buildGeoSelectElement(
    selectedGeo,
    'ytc-tw-region-select',
    '地域を選択',
    (nextGeo) => {
      selectedGeo = nextGeo;
      void loadTrends(selectedHours, selectedGeo, false);
    },
  );

  const settingsBtn = document.createElement('button');
  settingsBtn.type = 'button';
  settingsBtn.className = `ytc-tw-icon-btn${settingsPanelOpen ? ' is-active' : ''}`;
  settingsBtn.title = '地域設定';
  settingsBtn.setAttribute('aria-label', '地域設定');
  settingsBtn.innerHTML = SETTINGS_ICON_SVG;
  settingsBtn.addEventListener('click', () => {
    draftDefaultGeo = latestSettings?.trends?.defaultGeo ?? 'JP';
    draftTrackedRegions = [...getTrackedRegions()];
    settingsPanelOpen = !settingsPanelOpen;
    renderModalContent();
  });

  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = `ytc-tw-icon-btn${loading ? ' is-spinning' : ''}`;
  refreshBtn.title = '最新データに更新';
  refreshBtn.setAttribute('aria-label', '最新データに更新');
  refreshBtn.disabled = loading;
  refreshBtn.innerHTML = REFRESH_ICON_SVG;
  refreshBtn.addEventListener('click', () => {
    newsFetchedKeys.clear();
    void loadTrends(selectedHours, selectedGeo, true);
    void loadRegionalInterest(selectedHours, true);
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ytc-tw-icon-btn';
  closeBtn.title = '閉じる';
  closeBtn.setAttribute('aria-label', '閉じる');
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', closeTrendsModal);

  controls.append(buildTimeDropdown(), regionSelect, settingsBtn, refreshBtn, closeBtn);
  header.append(brand, controls);
  dialog.appendChild(header);

  // --- Category Filter Bar ---
  const filterBar = document.createElement('div');
  filterBar.className = 'ytc-tw-filter-bar';

  const filterLeft = document.createElement('div');
  filterLeft.className = 'ytc-tw-filter-left';
  filterLeft.appendChild(buildCategoryDropdown());

  const chips = document.createElement('div');
  chips.className = 'ytc-tw-filter-chips';
  for (const qc of QUICK_CATEGORIES) {
    const chip = document.createElement('button');
    chip.type = 'button';
    chip.className = `ytc-tw-chip${selectedCategory === qc.category ? ' is-active' : ''}`;
    chip.textContent = qc.label;
    chip.addEventListener('click', () => {
      if (selectedCategory === qc.category) return;
      selectedCategory = qc.category;
      visibleLimit = INITIAL_VISIBLE_COUNT;
      expandedIndex = 0;
      spotIndex = 0;
      categoryMenuOpen = false;
      resetHydrationPipeline();
      renderModalContent(true);
    });
    chips.appendChild(chip);
  }
  filterLeft.appendChild(chips);

  const hint = document.createElement('span');
  hint.className = 'ytc-tw-filter-hint';
  hint.textContent = '行をクリックで関連ニュースを表示';

  filterBar.append(filterLeft, hint);
  dialog.appendChild(filterBar);

  // --- Body ---
  if (loading && trendsItems.length === 0) {
    const st = document.createElement('div');
    st.className = 'ytc-tw-status';
    st.textContent = '急上昇ワードを読み込んでいます...';
    dialog.appendChild(st);
  } else if (errorText) {
    const errBox = document.createElement('div');
    errBox.className = 'ytc-tw-status is-error';
    const msg = document.createElement('span');
    msg.textContent = errorText;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'ytc-tw-retry-btn';
    retry.textContent = '再試行';
    retry.addEventListener('click', () => void loadTrends(selectedHours, selectedGeo, true));
    errBox.append(msg, retry);
    dialog.appendChild(errBox);
  } else {
    const filteredItems = getFilteredItems();

    if (trendsItems.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'ytc-tw-status';
      empty.textContent = '表示できる急上昇ワードがありません。';
      dialog.appendChild(empty);
    } else if (filteredItems.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'ytc-tw-status';
      empty.textContent = 'このカテゴリの急上昇ワードはありません。';
      dialog.appendChild(empty);
    } else {
      const body = document.createElement('div');
      body.className = 'ytc-tw-body';

      const rankingCol = document.createElement('div');
      rankingCol.className = 'ytc-tw-ranking-col';

      const tableHead = document.createElement('div');
      tableHead.className = 'ytc-tw-table-header';
      const updatedLabel = lastUpdatedAt ? formatDateTime(lastUpdatedAt) : '';
      tableHead.innerHTML = `
        <span>#</span>
        <span class="ytc-tw-header-trend-col">${SEARCH_ICON_SVG}トレンド ${updatedLabel ? `<span class="ytc-tw-header-trend-time">• ${updatedLabel}</span>` : ''}</span>
        <span>検索ボリューム</span>
        <span>発生日時</span>
      `;
      rankingCol.appendChild(tableHead);

      const list = document.createElement('div');
      list.className = 'ytc-tw-ranking-list';
      const shown = filteredItems.slice(0, visibleLimit);
      shown.forEach((item, idx) => {
        list.appendChild(buildTrendItem(item, idx));
      });

      const remaining = filteredItems.length - shown.length;
      if (remaining > 0) {
        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'ytc-tw-load-more-btn';
        moreBtn.textContent = `さらに表示（残り ${remaining} 件）`;
        moreBtn.addEventListener('click', () => {
          visibleLimit += VISIBLE_STEP;
          renderModalContent(false);
        });
        list.appendChild(moreBtn);
      }

      rankingCol.appendChild(list);

      body.append(rankingCol, buildSideColumn(filteredItems));
      dialog.appendChild(body);
    }
  }

  // --- Footer ---
  const footer = document.createElement('footer');
  footer.className = 'ytc-tw-footer';
  const footerLeft = document.createElement('div');
  footerLeft.className = 'ytc-tw-footer-left';
  footerLeft.textContent = `Google 急上昇データ • 全 ${trendsItems.length} 件 • キャッシュ 3分`;

  const cycleBtn = document.createElement('button');
  cycleBtn.type = 'button';
  cycleBtn.className = 'ytc-tw-cycle-btn';
  cycleBtn.title = 'ライブ切替の一時停止/再開';
  cycleBtn.textContent = isPlaying ? '⏸ ライブ表示中' : '▶ 一時停止中';
  cycleBtn.addEventListener('click', () => {
    isPlaying = !isPlaying;
    renderModalContent(false);
  });

  footer.append(footerLeft, cycleBtn);
  dialog.appendChild(footer);

  if (settingsPanelOpen) {
    dialog.appendChild(buildSettingsPanel());
  }

  renderRegionsOnly();

  const newList = dialog.querySelector<HTMLElement>('.ytc-tw-ranking-list');
  if (newList && prevListScroll > 0) {
    newList.scrollTop = prevListScroll;
  }
  const newSide = dialog.querySelector<HTMLElement>('.ytc-tw-side-col');
  if (newSide && prevSideScroll > 0) {
    newSide.scrollTop = prevSideScroll;
  }

  if (newList && !loading && !errorText) {
    const shownForObserver = getFilteredItems().slice(0, visibleLimit);
    if (shownForObserver.length > 0) {
      setupVisibleHydrationObserver(newList, shownForObserver);
    }
  }
}

function toggleTrendsModal(): void {
  if (modalOpen) {
    closeTrendsModal();
    return;
  }
  ensureModalsCss();

  if (!geoInitialized) {
    selectedGeo = latestSettings?.trends?.defaultGeo ?? 'JP';
    geoInitialized = true;
  }

  modalOpen = true;
  settingsPanelOpen = false;
  timeMenuOpen = false;
  categoryMenuOpen = false;

  let modal = document.getElementById(MODAL_ID);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = MODAL_ID;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    const dialog = document.createElement('div');
    dialog.className = 'ytc-tw-dialog';
    modal.appendChild(dialog);
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeTrendsModal();
    });
    document.body.appendChild(modal);
  }

  if (!keydownBound) {
    keydownBound = true;
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modalOpen) {
        if (settingsPanelOpen) {
          settingsPanelOpen = false;
          renderModalContent(false);
        } else if (timeMenuOpen || categoryMenuOpen) {
          timeMenuOpen = false;
          categoryMenuOpen = false;
          renderModalContent(false);
        } else {
          closeTrendsModal();
        }
      }
    });
  }

  if (!outsideClickBound) {
    outsideClickBound = true;
    document.addEventListener('click', (e) => {
      if (!modalOpen || (!timeMenuOpen && !categoryMenuOpen)) return;
      const target = e.target as HTMLElement | null;
      if (
        !target?.closest('.ytc-tw-time-dropdown') &&
        !target?.closest('.ytc-tw-cat-dropdown')
      ) {
        timeMenuOpen = false;
        categoryMenuOpen = false;
        renderModalContent(false);
      }
    });
  }

  updateSidebarActive();
  renderModalContent(true);
  startSpotTimer();
  void loadTrends(selectedHours, selectedGeo, false);
  void loadRegionalInterest(selectedHours, false);
}

/**
 * www.youtube.com 左サイドバー（ツールバー）に「急上昇」ボタンを追加する
 */
export function applyGoogleTrendsMenu(
  settings?: ExtensionSettings,
  updateSettings?: (patch: Partial<ExtensionSettings>) => void,
): void {
  if (settings) latestSettings = settings;
  if (updateSettings) latestUpdateSettings = updateSettings;

  if (window.location.hostname === 'm.youtube.com') return;

  const guideItems = document.querySelector<HTMLElement>('ytd-guide-section-renderer #items');
  if (guideItems && !guideItems.querySelector(`.${SIDEBAR_BTN_CLASS}`)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = SIDEBAR_BTN_CLASS;
    btn.title = 'Google 急上昇ワード';
    btn.innerHTML = `<span class="ytc-sidebar-icon">${SIDEBAR_ICON_SVG}</span><span class="ytc-sidebar-label">急上昇</span>`;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleTrendsModal();
    });
    const settingsBtn = guideItems.querySelector<HTMLElement>('.ytc-sidebar-settings-entry');
    if (settingsBtn) {
      settingsBtn.insertAdjacentElement('beforebegin', btn);
    } else {
      guideItems.appendChild(btn);
    }
  }

  const miniItems = document.querySelector<HTMLElement>('ytd-mini-guide-renderer #items');
  if (miniItems && !miniItems.querySelector(`.${MINI_SIDEBAR_BTN_CLASS}`)) {
    const miniBtn = document.createElement('button');
    miniBtn.type = 'button';
    miniBtn.className = MINI_SIDEBAR_BTN_CLASS;
    miniBtn.title = 'Google 急上昇ワード';
    miniBtn.innerHTML = `<span class="ytc-sidebar-icon">${SIDEBAR_ICON_SVG}</span><span class="ytc-mini-sidebar-label">急上昇</span>`;
    miniBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleTrendsModal();
    });
    const miniSettingsBtn = miniItems.querySelector<HTMLElement>('.ytc-mini-sidebar-settings-entry');
    if (miniSettingsBtn) {
      miniSettingsBtn.insertAdjacentElement('beforebegin', miniBtn);
    } else {
      miniItems.appendChild(miniBtn);
    }
  }

  updateSidebarActive();
}
