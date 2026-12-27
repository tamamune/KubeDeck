import type {
  TrendingApiResult,
  TrendingRankingItem,
  TrendingScrapeResult,
  YtApiQuotaStatus,
} from '../background/trendingRankingService';
import type { ExtensionSettings, SmartFolderDefinition } from '../shared/types';
import { applyDummyThumbnails } from './dummyThumbnails';
import { applyThumbnailEnhancements } from './thumbnailEnhancements';

interface FolderViewState {
  dateKey: string;
  category: string;
  items: TrendingRankingItem[];
  categories: string[];
  quota: YtApiQuotaStatus | null;
  loading: boolean;
  error: string | null;
  loadedKey: string;
}

const SCRAPE_CATEGORY_LABELS: Record<string, string> = {
  Music: '音楽',
  Gaming: 'ゲーム',
  Entertainment: 'エンタメ',
  Sports: 'スポーツ',
  'News & Politics': 'ニュース',
  'Science & Technology': '科学技術',
  'Film & Animation': '映画・アニメ',
  'People & Blogs': 'ブログ',
  Comedy: 'コメディ',
  'Howto & Style': 'ハウツー',
  'Autos & Vehicles': '乗り物',
  'Pets & Animals': 'ペット',
  Education: '教育',
  'Travel & Events': '旅行',
  'Nonprofits & Activism': '社会・NPO',
};

const API_CATEGORY_OPTIONS: Array<{ id: string; label: string }> = [
  { id: 'all', label: 'すべて（総合）' },
  { id: '10', label: '音楽' },
  { id: '20', label: 'ゲーム' },
  { id: '24', label: 'エンタメ' },
  { id: '17', label: 'スポーツ' },
  { id: '25', label: 'ニュース' },
  { id: '28', label: '科学技術' },
  { id: '1', label: '映画・アニメ' },
  { id: '22', label: 'ブログ' },
  { id: '23', label: 'コメディ' },
  { id: '26', label: 'ハウツー' },
  { id: '2', label: '乗り物' },
  { id: '15', label: 'ペット' },
];

const stateByFolderId = new Map<string, FolderViewState>();
let lastContainer: HTMLElement | null = null;
let lastSettings: ExtensionSettings | null = null;
let lastFolder: SmartFolderDefinition | null = null;

/**
 * ローカル日付の YYYY-MM-DD を返す
 */
function getTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * YYYY-MM-DD を delta 日ずらして返す
 */
function shiftDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + deltaDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

function getOrCreateState(folder: SmartFolderDefinition): FolderViewState {
  let st = stateByFolderId.get(folder.id);
  if (!st) {
    st = {
      dateKey: getTodayKey(),
      category: folder.params.trendingCategory || 'all',
      items: [],
      categories: [],
      quota: null,
      loading: false,
      error: null,
      loadedKey: '',
    };
    stateByFolderId.set(folder.id, st);
  }
  return st;
}

function labelForScrapeCategory(cat: string): string {
  return SCRAPE_CATEGORY_LABELS[cat] || cat;
}

function redrawIfActive(): void {
  if (
    lastContainer &&
    lastSettings &&
    lastFolder &&
    document.documentElement.dataset.ytcSubWeeklyActive === 'true'
  ) {
    drawView(lastContainer, lastSettings, lastFolder);
  }
}

/**
 * Background から急上昇ランキングを取得する
 */
async function loadRanking(folder: SmartFolderDefinition, forceRefresh = false): Promise<void> {
  const st = getOrCreateState(folder);
  const isApi = folder.ruleType === 'trendingApi';
  const requestKey = isApi ? `api:${st.category}` : `scrape:${st.dateKey}`;

  if (!forceRefresh && st.loadedKey === requestKey && st.items.length > 0 && !st.error) {
    return;
  }

  st.loading = true;
  st.error = null;
  redrawIfActive();

  try {
    if (isApi) {
      const res = (await chrome.runtime.sendMessage({
        type: 'KUBEDECK_TRENDING_API_FETCH',
        categoryId: st.category,
        forceRefresh,
      })) as ({ ok?: boolean; error?: string } & Partial<TrendingApiResult>) | undefined;

      if (!res?.ok || !Array.isArray(res.items)) {
        throw new Error(res?.error || 'YouTube Data API 急上昇の取得に失敗しました。');
      }
      st.items = res.items;
      st.quota = res.quota ?? st.quota;
      st.loadedKey = requestKey;
    } else {
      const res = (await chrome.runtime.sendMessage({
        type: 'KUBEDECK_TRENDING_SCRAPE_FETCH',
        dateKey: st.dateKey,
        forceRefresh,
      })) as ({ ok?: boolean; error?: string } & Partial<TrendingScrapeResult>) | undefined;

      if (!res?.ok || !Array.isArray(res.items)) {
        throw new Error(res?.error || '急上昇ランキングの取得に失敗しました。');
      }
      st.items = res.items;
      st.categories = Array.isArray(res.categories) ? res.categories : [];
      st.loadedKey = requestKey;
      // 選択ジャンルがこの日のデータに存在しなければ「すべて」に戻す
      if (st.category !== 'all' && !st.categories.includes(st.category)) {
        st.category = 'all';
      }
    }
  } catch (err) {
    st.error = err instanceof Error ? err.message : '急上昇ランキングの取得に失敗しました。';
    st.items = [];
  } finally {
    st.loading = false;
    redrawIfActive();
  }
}

/**
 * ランキング動画カードを構築する（既存 .ytc-sw-card 共用 + 右上 #番号 バッジ）
 */
function createRankingCard(
  item: TrendingRankingItem,
  displayRank: number,
  showOverallNote: boolean,
): HTMLElement {
  const card = document.createElement('article');
  card.className = 'ytc-sw-card';
  card.dataset.ytcVideoId = item.videoId;
  card.dataset.ytcVideoTitle = item.title;
  card.dataset.ytcCheckSub = 'true';
  card.dataset.ytcChannelName = item.channelName || '';
  card.dataset.ytcChannelId = item.channelId || '';
  if (item.channelId) {
    card.dataset.ytcChannelUrl = `/channel/${item.channelId}`;
  }

  const watchHref = `/watch?v=${encodeURIComponent(item.videoId)}`;

  const thumbLink = document.createElement('a');
  thumbLink.className = 'ytc-sw-thumb';
  thumbLink.href = watchHref;
  thumbLink.setAttribute('aria-label', item.title);

  const img = document.createElement('img');
  img.src = item.thumbnailUrl;
  img.alt = item.title;
  img.loading = 'lazy';
  thumbLink.appendChild(img);

  // 右上：1番からナンバリング（左上RYD・左下クイック追加・右下再生時間と干渉しない位置）
  const rankBadge = document.createElement('span');
  rankBadge.className = `ytc-tr-rank-badge${displayRank <= 3 ? ` is-rank-${displayRank}` : ''}`;
  rankBadge.textContent = `#${displayRank}`;
  rankBadge.title = showOverallNote ? `ジャンル内 ${displayRank}位（総合 ${item.rank}位）` : `急上昇 ${displayRank}位`;
  thumbLink.appendChild(rankBadge);

  if (item.durationText) {
    const durBadge = document.createElement('span');
    durBadge.className = 'ytc-sw-duration-badge';
    durBadge.textContent = item.durationText;
    thumbLink.appendChild(durBadge);
  }

  const meta = document.createElement('div');
  meta.className = 'ytc-sw-meta';

  const titleLink = document.createElement('a');
  titleLink.className = 'ytc-sw-video-title';
  titleLink.href = watchHref;
  titleLink.title = item.title;
  titleLink.textContent = item.title;
  meta.appendChild(titleLink);

  const subRow = document.createElement('div');
  subRow.className = 'ytc-sw-sub-row';

  if (item.category) {
    const catTag = document.createElement('span');
    catTag.className = 'ytc-tr-cat-tag';
    catTag.textContent = labelForScrapeCategory(item.category);
    subRow.appendChild(catTag);
  }
  if (item.channelName) {
    const chSpan = document.createElement('span');
    chSpan.className = 'ytc-sw-channel-name';
    chSpan.textContent = item.channelName;
    subRow.appendChild(chSpan);
  }
  if (item.metaText) {
    const metaSpan = document.createElement('span');
    metaSpan.className = 'ytc-sw-meta-text';
    metaSpan.textContent = item.channelName ? ` ・ ${item.metaText}` : item.metaText;
    subRow.appendChild(metaSpan);
  }
  meta.appendChild(subRow);

  card.append(thumbLink, meta);
  return card;
}

/**
 * コンテナ内へ急上昇ランキングビューを描画する
 */
function drawView(
  container: HTMLElement,
  settings: ExtensionSettings,
  folder: SmartFolderDefinition,
): void {
  const st = getOrCreateState(folder);
  const isApi = folder.ruleType === 'trendingApi';
  const todayKey = getTodayKey();
  const visibleItems = st.items;

  container.innerHTML = '';

  // ヘッダー（左：タイトル・件数 / 右：日付ナビ or API利用枠＋更新）
  const header = document.createElement('div');
  header.className = 'ytc-sw-header';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'ytc-sw-title-wrap';
  const title = document.createElement('h2');
  title.className = 'ytc-sw-title';
  title.textContent = `${folder.icon || (isApi ? '📊' : '🔥')} ${folder.name}`;
  titleWrap.appendChild(title);

  if (visibleItems.length > 0) {
    const count = document.createElement('span');
    count.className = 'ytc-sw-count';
    count.textContent = `${visibleItems.length} 件`;
    titleWrap.appendChild(count);
  }

  const actions = document.createElement('div');
  actions.className = 'ytc-sw-actions ytc-tr-header-actions';

  if (isApi) {
    if (st.quota) {
      const quotaBadge = document.createElement('span');
      quotaBadge.className = 'ytc-tr-quota-badge';
      quotaBadge.textContent = `API枠: 残り ${st.quota.remaining.toLocaleString()} / ${st.quota.limit.toLocaleString()}（使用 ${st.quota.used.toLocaleString()}）`;
      quotaBadge.title = `太平洋時間 ${st.quota.day} の推定使用量`;
      actions.appendChild(quotaBadge);
    }
  } else {
    const dateNav = document.createElement('div');
    dateNav.className = 'ytc-tr-date-nav';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'ytc-sw-btn';
    prevBtn.textContent = '◀';
    prevBtn.title = '前日へ';
    prevBtn.disabled = st.loading;
    prevBtn.addEventListener('click', () => {
      st.dateKey = shiftDateKey(st.dateKey, -1);
      void loadRanking(folder, false);
    });

    const dateInput = document.createElement('input');
    dateInput.type = 'date';
    dateInput.className = 'ytc-tr-date-input';
    dateInput.value = st.dateKey;
    dateInput.max = todayKey;
    dateInput.disabled = st.loading;
    dateInput.addEventListener('change', () => {
      if (!dateInput.value) return;
      st.dateKey = dateInput.value > todayKey ? todayKey : dateInput.value;
      void loadRanking(folder, false);
    });

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'ytc-sw-btn';
    nextBtn.textContent = '▶';
    nextBtn.title = '翌日へ';
    nextBtn.disabled = st.loading || st.dateKey >= todayKey;
    nextBtn.addEventListener('click', () => {
      const next = shiftDateKey(st.dateKey, 1);
      st.dateKey = next > todayKey ? todayKey : next;
      void loadRanking(folder, false);
    });

    dateNav.append(prevBtn, dateInput, nextBtn);
    if (st.dateKey !== todayKey) {
      const todayBtn = document.createElement('button');
      todayBtn.type = 'button';
      todayBtn.className = 'ytc-sw-btn';
      todayBtn.textContent = '今日';
      todayBtn.disabled = st.loading;
      todayBtn.addEventListener('click', () => {
        st.dateKey = todayKey;
        void loadRanking(folder, false);
      });
      dateNav.appendChild(todayBtn);
    }
    actions.appendChild(dateNav);
  }

  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'ytc-sw-btn';
  refreshBtn.textContent = st.loading ? '更新中...' : '↻ 更新';
  refreshBtn.disabled = st.loading;
  refreshBtn.addEventListener('click', () => {
    void loadRanking(folder, true);
  });
  actions.appendChild(refreshBtn);

  header.append(titleWrap, actions);
  container.appendChild(header);

  // ジャンル切替バー（YouTube Data API 版のみ表示）
  if (isApi) {
    const catBar = document.createElement('div');
    catBar.className = 'ytc-tr-cat-bar';

    for (const opt of API_CATEGORY_OPTIONS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ytc-tr-cat-btn${st.category === opt.id ? ' is-active' : ''}`;
      btn.textContent = opt.label;
      btn.disabled = st.loading;
      btn.addEventListener('click', () => {
        if (st.category === opt.id) return;
        st.category = opt.id;
        void loadRanking(folder, false);
      });
      catBar.appendChild(btn);
    }
    container.appendChild(catBar);
  }

  // 本体
  if (st.loading && visibleItems.length === 0) {
    const loadingEl = document.createElement('div');
    loadingEl.className = 'ytc-sw-status';
    loadingEl.textContent = '急上昇ランキングを読み込んでいます...';
    container.appendChild(loadingEl);
    return;
  }

  if (st.error) {
    const errEl = document.createElement('div');
    errEl.className = 'ytc-sw-status is-error';
    errEl.textContent = st.error;
    container.appendChild(errEl);
    return;
  }

  if (visibleItems.length === 0) {
    const emptyEl = document.createElement('div');
    emptyEl.className = 'ytc-sw-status';
    emptyEl.textContent = isApi
      ? '該当する急上昇動画がありません。'
      : `${st.dateKey} の急上昇データは取得できませんでした。別の日付をお試しください。`;
    container.appendChild(emptyEl);
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'ytc-sw-grid';
  visibleItems.forEach((item, idx) => {
    grid.appendChild(createRankingCard(item, idx + 1, false));
  });
  container.appendChild(grid);

  applyThumbnailEnhancements(settings);

  if (settings.dummyThumbnails) {
    applyDummyThumbnails(true);
  }
}

export function refreshTrendingRankingHomeView(): void {
  if (lastFolder) {
    void loadRanking(lastFolder, true);
  }
}

export function isTrendingRankingRefreshing(): boolean {
  if (!lastFolder) return false;
  return stateByFolderId.get(lastFolder.id)?.loading ?? false;
}

/**
 * ホーム画面上のコンテナへ急上昇ランキング（youtube-trending.info / YouTube Data API）を描画する
 */
export function renderTrendingRankingHomeView(
  container: HTMLElement,
  settings: ExtensionSettings,
  folder: SmartFolderDefinition,
): void {
  lastContainer = container;
  lastSettings = settings;
  lastFolder = folder;

  const st = getOrCreateState(folder);
  const requestKey =
    folder.ruleType === 'trendingApi' ? `api:${st.category}` : `scrape:${st.dateKey}`;

  drawView(container, settings, folder);

  if (st.loadedKey !== requestKey && !st.loading && !st.error) {
    void loadRanking(folder, false);
  }
}
