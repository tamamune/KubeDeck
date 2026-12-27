import type { TrendCategory, TrendEntry, TrendHours } from '../background/trendsService';

const MODAL_ID = 'ytc-trends-modal';
const SIDEBAR_BTN_CLASS = 'ytc-sidebar-trends-entry';
const MINI_SIDEBAR_BTN_CLASS = 'ytc-mini-sidebar-trends-entry';

const TRENDS_ICON_SVG =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><polyline points="22 7 13.5 15.5 8.5 10.5 2 17"/><polyline points="16 7 22 7 22 13"/></svg>';

const HOUR_OPTIONS: Array<{ hours: TrendHours; label: string }> = [
  { hours: 4, label: '4時間' },
  { hours: 24, label: '24時間' },
  { hours: 48, label: '48時間' },
  { hours: 168, label: '7日間' },
];

const CATEGORY_OPTIONS: Array<{ category: TrendCategory; label: string }> = [
  { category: 'all', label: 'すべて' },
  { category: 'entertainment', label: 'エンタメ' },
  { category: 'sports', label: 'スポーツ' },
  { category: 'tech', label: 'テック・ゲーム' },
  { category: 'business', label: 'ビジネス・経済' },
  { category: 'society', label: '社会・ニュース' },
  { category: 'lifestyle', label: '生活・グルメ' },
];

const CATEGORY_LABEL_MAP: Record<Exclude<TrendCategory, 'all'>, string> = {
  entertainment: 'エンタメ',
  sports: 'スポーツ',
  tech: 'テック・ゲーム',
  business: 'ビジネス・経済',
  society: '社会・ニュース',
  lifestyle: '生活・グルメ',
};

let modalOpen = false;
let selectedHours: TrendHours = 24;
let selectedCategory: TrendCategory = 'all';
let selectedIndex = 0;
let trendsItems: TrendEntry[] = [];
let loading = false;
let errorText: string | null = null;
let keydownBound = false;

/**
 * 選択中ジャンルに一致する急上昇ワードを返す
 */
function getFilteredItems(): TrendEntry[] {
  if (selectedCategory === 'all') return trendsItems;
  return trendsItems.filter((item) => item.category === selectedCategory);
}

/**
 * 公開時刻から相対時刻表記（例：2時間前）を生成する
 */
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

/**
 * URL からホスト名（ドメイン）だけを取り出す
 */
function extractHostname(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * サイドバーボタンのアクティブ表示を同期する
 */
function updateSidebarActive(): void {
  document
    .querySelectorAll(`.${SIDEBAR_BTN_CLASS}, .${MINI_SIDEBAR_BTN_CLASS}`)
    .forEach((btn) => btn.classList.toggle('ytc-sidebar-active', modalOpen));
}

/**
 * Background 経由で Google 急上昇ワードを取得する
 */
async function loadTrends(hours: TrendHours, forceRefresh = false): Promise<void> {
  loading = true;
  errorText = null;
  renderModalContent();

  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'KUBEDECK_TRENDS_FETCH',
      hours,
      forceRefresh,
    })) as { ok?: boolean; items?: TrendEntry[]; error?: string } | undefined;

    if (hours !== selectedHours) return;

    if (!res?.ok || !Array.isArray(res.items)) {
      throw new Error(res?.error || '急上昇ワードの取得に失敗しました。');
    }
    trendsItems = res.items;
    selectedIndex = 0;
  } catch (err) {
    if (hours !== selectedHours) return;
    errorText = err instanceof Error ? err.message : '急上昇ワードの取得に失敗しました。';
    trendsItems = [];
    selectedIndex = 0;
  } finally {
    if (hours === selectedHours) {
      loading = false;
      renderModalContent();
    }
  }
}

/**
 * モーダルを閉じる
 */
function closeTrendsModal(): void {
  modalOpen = false;
  const modal = document.getElementById(MODAL_ID);
  if (modal) modal.remove();
  updateSidebarActive();
}

/**
 * 右ペイン：選択中の急上昇ワードと3件のニュース詳細を描画する
 */
function buildDetailPane(item: TrendEntry, rankNumber: number): HTMLElement {
  const pane = document.createElement('section');
  pane.className = 'ytc-trends-detail';

  // ヒーローヘッダーカード
  const hero = document.createElement('div');
  hero.className = 'ytc-trends-hero';

  if (item.picture) {
    const pic = document.createElement('img');
    pic.className = 'ytc-trends-hero-pic';
    pic.src = item.picture;
    pic.alt = '';
    hero.appendChild(pic);
  }

  const heroBody = document.createElement('div');
  heroBody.className = 'ytc-trends-hero-body';

  const kicker = document.createElement('div');
  kicker.className = 'ytc-trends-hero-kicker';
  const parts: string[] = [`第 ${rankNumber} 位`];
  const catLabel = CATEGORY_LABEL_MAP[item.category];
  if (catLabel) parts.push(catLabel);
  if (item.approxTraffic) parts.push(`検索数 ${item.approxTraffic}`);
  const rel = formatRelativeTime(item.timestamp);
  if (rel) parts.push(rel);
  if (item.pictureSource) parts.push(item.pictureSource);
  kicker.textContent = parts.join(' ・ ');

  const word = document.createElement('h3');
  word.className = 'ytc-trends-hero-word';
  word.textContent = item.title;

  const actions = document.createElement('div');
  actions.className = 'ytc-trend-links';

  const ytBtn = document.createElement('a');
  ytBtn.className = 'ytc-trend-action-link';
  ytBtn.href = `/results?search_query=${encodeURIComponent(item.title)}`;
  ytBtn.textContent = 'YouTube で検索';
  ytBtn.addEventListener('click', () => closeTrendsModal());

  const googleBtn = document.createElement('a');
  googleBtn.className = 'ytc-trend-action-link is-secondary';
  googleBtn.href = `https://www.google.com/search?q=${encodeURIComponent(item.title)}`;
  googleBtn.target = '_blank';
  googleBtn.rel = 'noopener noreferrer';
  googleBtn.textContent = 'Google 検索 ↗';

  actions.append(ytBtn, googleBtn);
  heroBody.append(kicker, word, actions);
  hero.appendChild(heroBody);
  pane.appendChild(hero);

  // ニュース詳細セクション（3件を見出し全文・大きめサムネ・スニペットで表示）
  const newsHeading = document.createElement('h4');
  newsHeading.className = 'ytc-trends-news-heading';
  newsHeading.textContent = `関連ニュース（${item.newsItems.length} 件）`;
  pane.appendChild(newsHeading);

  if (item.newsItems.length === 0) {
    const emptyNews = document.createElement('p');
    emptyNews.className = 'ytc-trends-empty-news';
    emptyNews.textContent = 'このキーワードに紐づくニュース詳細はありません。';
    pane.appendChild(emptyNews);
    return pane;
  }

  const newsList = document.createElement('div');
  newsList.className = 'ytc-trends-news-detail-list';

  for (const news of item.newsItems) {
    const card = document.createElement('a');
    card.className = 'ytc-trends-news-detail-card';
    card.href = news.url;
    card.target = '_blank';
    card.rel = 'noopener noreferrer';

    if (news.picture) {
      const thumbWrap = document.createElement('div');
      thumbWrap.className = 'ytc-trends-news-detail-thumb-wrap';
      const thumb = document.createElement('img');
      thumb.className = 'ytc-trends-news-detail-thumb';
      thumb.src = news.picture;
      thumb.alt = '';
      thumb.loading = 'lazy';
      thumbWrap.appendChild(thumb);
      card.appendChild(thumbWrap);
    }

    const body = document.createElement('div');
    body.className = 'ytc-trends-news-detail-body';

    const sourceBadge = document.createElement('span');
    sourceBadge.className = 'ytc-trends-news-badge';
    sourceBadge.textContent = news.source || extractHostname(news.url) || 'ニュース';

    const title = document.createElement('div');
    title.className = 'ytc-trends-news-detail-title';
    title.textContent = news.title;

    body.append(sourceBadge, title);

    if (news.snippet) {
      const snippet = document.createElement('p');
      snippet.className = 'ytc-trends-news-detail-snippet';
      snippet.textContent = news.snippet;
      body.appendChild(snippet);
    }

    const footer = document.createElement('span');
    footer.className = 'ytc-trends-news-detail-footer';
    const host = extractHostname(news.url);
    footer.textContent = host ? `${host} ・ 記事を読む ↗` : '記事を読む ↗';
    body.appendChild(footer);

    card.appendChild(body);
    newsList.appendChild(card);
  }

  pane.appendChild(newsList);
  return pane;
}

/**
 * モーダル内部のコンテンツを描画する（左ランキング一覧 / 右ニュース詳細2ペイン構成）
 */
function renderModalContent(): void {
  const modal = document.getElementById(MODAL_ID);
  if (!modal) return;
  const dialog = modal.querySelector<HTMLElement>('.ytc-trends-dialog');
  if (!dialog) return;

  dialog.innerHTML = '';

  // ヘッダー
  const header = document.createElement('div');
  header.className = 'ytc-trends-header';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'ytc-trends-title-wrap';
  titleWrap.innerHTML = `<span class="ytc-trends-title-icon">${TRENDS_ICON_SVG}</span>`;
  const heading = document.createElement('h2');
  heading.textContent = 'Google 急上昇ワード（日本）';
  titleWrap.appendChild(heading);

  const headerActions = document.createElement('div');
  headerActions.className = 'ytc-trends-header-actions';

  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'ytc-trends-icon-btn';
  refreshBtn.title = '最新に更新';
  refreshBtn.textContent = '↻';
  refreshBtn.disabled = loading;
  refreshBtn.addEventListener('click', () => {
    void loadTrends(selectedHours, true);
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ytc-trends-icon-btn';
  closeBtn.title = '閉じる';
  closeBtn.textContent = '✕';
  closeBtn.addEventListener('click', closeTrendsModal);

  headerActions.append(refreshBtn, closeBtn);
  header.append(titleWrap, headerActions);

  // 時間範囲切替バー
  const rangeBar = document.createElement('div');
  rangeBar.className = 'ytc-trends-range-bar';
  const rangeLabel = document.createElement('span');
  rangeLabel.className = 'ytc-trends-range-label';
  rangeLabel.textContent = '対象期間:';
  rangeBar.appendChild(rangeLabel);

  for (const opt of HOUR_OPTIONS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ytc-trends-range-btn';
    btn.classList.toggle('is-active', selectedHours === opt.hours);
    btn.textContent = opt.label;
    btn.addEventListener('click', () => {
      if (selectedHours === opt.hours && trendsItems.length > 0 && !errorText) return;
      selectedHours = opt.hours;
      void loadTrends(opt.hours, false);
    });
    rangeBar.appendChild(btn);
  }

  dialog.append(header, rangeBar);

  // ジャンル切替バー
  const catBar = document.createElement('div');
  catBar.className = 'ytc-trends-range-bar ytc-trends-cat-bar';
  const catLabel = document.createElement('span');
  catLabel.className = 'ytc-trends-range-label';
  catLabel.textContent = 'ジャンル:';
  catBar.appendChild(catLabel);

  for (const opt of CATEGORY_OPTIONS) {
    const count =
      opt.category === 'all'
        ? trendsItems.length
        : trendsItems.filter((item) => item.category === opt.category).length;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ytc-trends-range-btn ytc-trends-cat-btn';
    btn.classList.toggle('is-active', selectedCategory === opt.category);
    btn.textContent = trendsItems.length > 0 ? `${opt.label} ${count}` : opt.label;
    btn.addEventListener('click', () => {
      if (selectedCategory === opt.category) return;
      selectedCategory = opt.category;
      selectedIndex = 0;
      renderModalContent();
    });
    catBar.appendChild(btn);
  }
  dialog.appendChild(catBar);

  if (loading && trendsItems.length === 0) {
    const st = document.createElement('div');
    st.className = 'ytc-trends-status';
    st.textContent = '急上昇ワードを読み込んでいます...';
    dialog.appendChild(st);
    return;
  }

  if (errorText) {
    const errBox = document.createElement('div');
    errBox.className = 'ytc-trends-status is-error';
    const msg = document.createElement('span');
    msg.textContent = errorText;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'ytc-trends-retry-btn';
    retry.textContent = '再試行';
    retry.addEventListener('click', () => void loadTrends(selectedHours, true));
    errBox.append(msg, retry);
    dialog.appendChild(errBox);
    return;
  }

  const filteredItems = getFilteredItems();

  if (trendsItems.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'ytc-trends-status';
    empty.textContent = '表示できる急上昇ワードがありません。';
    dialog.appendChild(empty);
    return;
  }

  if (filteredItems.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'ytc-trends-status';
    empty.textContent = 'このジャンルの急上昇ワードはありません。';
    dialog.appendChild(empty);
    return;
  }

  // 2ペイン本体（左：ランキング一覧 / 右：選択中キーワード＋ニュース詳細）
  const split = document.createElement('div');
  split.className = 'ytc-trends-split';

  const master = document.createElement('aside');
  master.className = 'ytc-trends-master';

  filteredItems.forEach((item, idx) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'ytc-trends-master-item';
    if (idx === selectedIndex) {
      row.classList.add('is-active');
    }
    row.addEventListener('click', () => {
      selectedIndex = idx;
      renderModalContent();
    });

    const rank = document.createElement('span');
    rank.className = 'ytc-trend-rank';
    rank.textContent = String(idx + 1);
    row.appendChild(rank);

    if (item.picture) {
      const pic = document.createElement('img');
      pic.className = 'ytc-trends-master-pic';
      pic.src = item.picture;
      pic.alt = '';
      pic.loading = 'lazy';
      row.appendChild(pic);
    }

    const texts = document.createElement('div');
    texts.className = 'ytc-trends-master-texts';

    const word = document.createElement('span');
    word.className = 'ytc-trends-master-word';
    word.textContent = item.title;

    const meta = document.createElement('span');
    meta.className = 'ytc-trends-master-meta';
    const metaParts: string[] = [];
    if (item.approxTraffic) metaParts.push(item.approxTraffic);
    const rel = formatRelativeTime(item.timestamp);
    if (rel) metaParts.push(rel);
    meta.textContent = metaParts.join(' ・ ');

    texts.append(word, meta);
    row.appendChild(texts);
    master.appendChild(row);
  });

  const safeIdx = Math.min(Math.max(0, selectedIndex), filteredItems.length - 1);
  const detail = buildDetailPane(filteredItems[safeIdx], safeIdx + 1);

  split.append(master, detail);
  dialog.appendChild(split);
}

/**
 * 急上昇ワードメニューモーダルを開く／閉じる
 */
function toggleTrendsModal(): void {
  if (modalOpen) {
    closeTrendsModal();
    return;
  }

  modalOpen = true;
  let modal = document.getElementById(MODAL_ID);
  if (!modal) {
    modal = document.createElement('div');
    modal.id = MODAL_ID;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    const dialog = document.createElement('div');
    dialog.className = 'ytc-trends-dialog';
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
        closeTrendsModal();
      }
    });
  }

  updateSidebarActive();
  renderModalContent();
  void loadTrends(selectedHours, false);
}

/**
 * www.youtube.com 左サイドバー（ツールバー）に「急上昇」ボタンを追加する
 */
export function applyGoogleTrendsMenu(): void {
  if (window.location.hostname === 'm.youtube.com') return;

  const guideItems = document.querySelector<HTMLElement>('ytd-guide-section-renderer #items');
  if (guideItems && !guideItems.querySelector(`.${SIDEBAR_BTN_CLASS}`)) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = SIDEBAR_BTN_CLASS;
    btn.title = 'Google 急上昇ワード';
    btn.innerHTML = `<span class="ytc-sidebar-icon">${TRENDS_ICON_SVG}</span><span class="ytc-sidebar-label">急上昇</span>`;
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
    miniBtn.innerHTML = `<span class="ytc-sidebar-icon">${TRENDS_ICON_SVG}</span><span class="ytc-mini-sidebar-label">急上昇</span>`;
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
