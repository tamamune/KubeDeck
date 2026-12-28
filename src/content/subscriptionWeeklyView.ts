import { loadResumeWatchList } from '../shared/storage';
import { ExtensionSettings, SmartFolderDefinition } from '../shared/types';
import { applyDummyThumbnails } from './dummyThumbnails';
import { ensureSubscriptionsHubCss } from './lazyStyles';
import {
  buildHomeSmartFolderContext,
  ensureWatchStatsCacheForHome,
  getEffectiveSmartFolders,
  matchesHomeSmartFolder,
  parseDurationSeconds,
  WEEKLY_SUBS_SMART_FOLDER_ID,
} from './smartFolders';
import {
  fetchSubscriptionRecentVideos,
  SubscriptionVideoItem,
} from './subscriptionsFetcher';
import {
  isTrendingMusicHomeRefreshing,
  refreshTrendingMusicHomeView,
  renderTrendingMusicHomeView,
} from './trendingMusicHomeView';
import {
  isTrendingRankingRefreshing,
  refreshTrendingRankingHomeView,
  renderTrendingRankingHomeView,
} from './trendingRankingHomeView';

const WEEKLY_VIEW_ID = 'ytc-sub-weekly-view';
const INITIAL_VISIBLE_DATES = 2;
const LOAD_MORE_DATES_STEP = 2;

let cachedVideos: SubscriptionVideoItem[] | null = null;
let loading = false;
let fetchingMore = false;
let lastError: string | null = null;
let lastRenderKey = '';
let lastFilterKey = '';
let visibleDateCount = INITIAL_VISIBLE_DATES;
let loadMoreObserver: IntersectionObserver | null = null;
let latestSettings: ExtensionSettings | null = null;
let latestUpdateCallback: ((patch: Partial<ExtensionSettings>) => void) | null = null;
const resumeProgressMap = new Map<string, number>();
let resumeProgressLoaded = false;
let resumeProgressLoading = false;
let resumeProgressSig = '';

/**
 * ローカル保存された視聴中リストから動画ごとの進捗率（0〜100）を読み込む
 */
function ensureResumeProgressLoaded(settings: ExtensionSettings): void {
  if (resumeProgressLoaded || resumeProgressLoading) return;
  resumeProgressLoading = true;
  const maxEntries = settings.player?.resumeWatch?.maxEntries ?? 50;
  void loadResumeWatchList(maxEntries)
    .then((entries) => {
      resumeProgressMap.clear();
      const parts: string[] = [];
      for (const entry of entries) {
        if (!entry.videoId || entry.durationSec <= 0 || entry.currentTimeSec <= 0) continue;
        const pct = Math.min(
          100,
          Math.max(0, Math.round((entry.currentTimeSec / entry.durationSec) * 100)),
        );
        if (pct > 0) {
          resumeProgressMap.set(entry.videoId, pct);
          parts.push(`${entry.videoId}:${pct}`);
        }
      }
      const nextSig = parts.join(',');
      const changed = nextSig !== resumeProgressSig;
      resumeProgressSig = nextSig;
      resumeProgressLoaded = true;
      if (changed) {
        lastRenderKey = '';
        const currentContainer = document.getElementById(WEEKLY_VIEW_ID);
        if (currentContainer && document.documentElement.dataset.ytcSubWeeklyActive === 'true') {
          const s = latestSettings ?? settings;
          const sf = s.feedFilter.activeSmartFolderId
            ? getEffectiveSmartFolders(s).find(
                (f) => f.id === s.feedFilter.activeSmartFolderId && f.enabled,
              ) ?? null
            : null;
          if (sf) renderWeeklyView(currentContainer, s, sf);
        }
      }
    })
    .finally(() => {
      resumeProgressLoading = false;
    });
}

/**
 * 動画の視聴進捗率（0〜100）を返す。ローカルの視聴中リストを優先し、YouTube取得値へフォールバックする
 */
function getVideoWatchPercent(video: SubscriptionVideoItem): number {
  const localPct = resumeProgressMap.get(video.videoId);
  const raw =
    typeof localPct === 'number' && localPct > 0
      ? localPct
      : typeof video.watchedPercent === 'number' && Number.isFinite(video.watchedPercent)
        ? video.watchedPercent
        : 0;
  if (raw <= 0) return 0;
  return Math.min(100, Math.round(raw));
}

/**
 * 自動追加表示用の IntersectionObserver を解除する
 */
function disconnectLoadMoreObserver(): void {
  if (loadMoreObserver) {
    loadMoreObserver.disconnect();
    loadMoreObserver = null;
  }
}

const CHEVRON_DOWN_SVG = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
    <path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z"/>
  </svg>
`;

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
 * 登録チャンネル動画にスマートフォルダ条件＋フィルタ（ライブ・NGキーワード・NGチャンネル）を適用する
 */
function filterSubscriptionVideos(
  videos: SubscriptionVideoItem[],
  settings: ExtensionSettings,
  activeSmartFolder: SmartFolderDefinition | null,
): SubscriptionVideoItem[] {
  const filter = settings.feedFilter;
  const smartCtx =
    activeSmartFolder && activeSmartFolder.id !== WEEKLY_SUBS_SMART_FOLDER_ID
      ? buildHomeSmartFolderContext(activeSmartFolder, settings)
      : null;
  const sfOverrideLive = Boolean(activeSmartFolder?.params.excludeLive);

  return videos.filter((v) => {
    if (smartCtx) {
      const matched = matchesHomeSmartFolder(
        {
          videoId: v.videoId,
          title: v.title,
          channel: v.channelName,
          channelUrl: v.channelUrl || (v.channelId ? `/channel/${v.channelId}` : ''),
          ageSeconds: v.ageSeconds,
          durationSeconds: parseDurationSeconds(v.durationText),
          isLive: v.isLive,
          isWatched: typeof v.watchedPercent === 'number' && v.watchedPercent >= 20,
          isShort: v.isShort,
        },
        smartCtx,
      );
      if (!matched) return false;
    }

    if (!sfOverrideLive) {
      if (filter.liveFilter === 'only' && !v.isLive) return false;
      if (filter.liveFilter === 'exclude' && v.isLive) return false;
    }

    if (filter.mutedKeywords.length > 0 && v.title) {
      const lowerTitle = v.title.toLowerCase();
      if (filter.mutedKeywords.some((kw) => kw && lowerTitle.includes(kw.toLowerCase()))) {
        return false;
      }
    }

    if (filter.mutedChannels.length > 0 && v.channelName) {
      const lowerChannel = v.channelName.toLowerCase();
      if (filter.mutedChannels.some((ch) => ch && lowerChannel.includes(ch.toLowerCase()))) {
        return false;
      }
    }

    return true;
  });
}

/**
 * 動画一覧を日付（YYYY/MM/DD）ごとにグルーピングして新しい日付順に返す
 */
function groupVideosByDate(
  videos: SubscriptionVideoItem[],
): Array<{ key: string; label: string; items: SubscriptionVideoItem[] }> {
  const map = new Map<string, { key: string; label: string; items: SubscriptionVideoItem[] }>();
  for (const video of videos) {
    let group = map.get(video.uploadDateKey);
    if (!group) {
      group = { key: video.uploadDateKey, label: video.uploadDateLabel, items: [] };
      map.set(video.uploadDateKey, group);
    }
    group.items.push(video);
  }
  const groups = Array.from(map.values());
  groups.sort((a, b) => b.key.localeCompare(a.key));
  for (const g of groups) {
    g.items.sort((a, b) => a.ageSeconds - b.ageSeconds);
  }
  return groups;
}

/**
 * 動画1件分のカード要素を生成する
 */
function createVideoCard(video: SubscriptionVideoItem): HTMLElement {
  const card = document.createElement('article');
  card.className = 'ytc-sw-card';
  card.dataset.ytcVideoId = video.videoId;
  card.dataset.ytcVideoTitle = video.title;

  const thumbLink = document.createElement('a');
  thumbLink.className = 'ytc-sw-thumb';
  thumbLink.href = video.watchUrl;
  thumbLink.setAttribute('aria-label', video.title);

  const img = document.createElement('img');
  img.src = video.thumbnailUrl;
  img.alt = video.title;
  img.loading = 'lazy';
  thumbLink.appendChild(img);

  // サムネイル左上にアップロード年月日を表示
  const dateBadge = document.createElement('span');
  dateBadge.className = 'ytc-sw-date-badge';
  dateBadge.textContent = video.uploadDateKey;
  thumbLink.appendChild(dateBadge);

  if (video.durationText) {
    const durBadge = document.createElement('span');
    durBadge.className = `ytc-sw-duration-badge${video.isLive ? ' is-live' : ''}`;
    durBadge.textContent = video.durationText;
    thumbLink.appendChild(durBadge);
  }

  const watchedPct = getVideoWatchPercent(video);
  if (watchedPct > 0) {
    thumbLink.classList.add('has-progress');
    const progressTrack = document.createElement('div');
    progressTrack.className = 'ytc-sw-progress-track';
    progressTrack.title = `視聴進捗 ${watchedPct}%`;
    const progressFill = document.createElement('div');
    progressFill.className = 'ytc-sw-progress-fill';
    progressFill.style.width = `${watchedPct}%`;
    progressTrack.appendChild(progressFill);
    thumbLink.appendChild(progressTrack);
  }

  const meta = document.createElement('div');
  meta.className = 'ytc-sw-meta';

  const videoTitle = document.createElement('a');
  videoTitle.className = 'ytc-sw-video-title';
  videoTitle.href = video.watchUrl;
  videoTitle.title = video.title;
  videoTitle.textContent = video.title;

  const channelLink = document.createElement('a');
  channelLink.className = 'ytc-sw-channel';
  channelLink.href = video.channelUrl || video.watchUrl;
  channelLink.textContent = video.channelName;

  const subLine = document.createElement('div');
  subLine.className = 'ytc-sw-subline';
  const parts = [video.viewsText, video.publishedText].filter(Boolean);
  subLine.textContent = parts.join(' • ');

  meta.append(videoTitle, channelLink, subLine);
  card.append(thumbLink, meta);
  return card;
}

/**
 * 過去7日間タイムラインのDOMを描画する
 */
function renderWeeklyView(
  container: HTMLElement,
  settings: ExtensionSettings,
  activeSmartFolder: SmartFolderDefinition | null,
): void {
  disconnectLoadMoreObserver();
  container.innerHTML = '';

  const shouldGroupByDate = activeSmartFolder?.params.groupByDate !== false;

  const header = document.createElement('div');
  header.className = 'ytc-sw-header';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'ytc-sw-title-wrap';
  const title = document.createElement('h2');
  title.className = 'ytc-sw-title';
  title.textContent =
    activeSmartFolder && activeSmartFolder.id !== WEEKLY_SUBS_SMART_FOLDER_ID
      ? `${activeSmartFolder.icon} ${activeSmartFolder.name}`
      : '登録チャンネル（過去7日間）';
  titleWrap.appendChild(title);

  const filtered = cachedVideos
    ? filterSubscriptionVideos(cachedVideos, settings, activeSmartFolder)
    : [];
  if (cachedVideos) {
    const totalBadge = document.createElement('span');
    totalBadge.className = 'ytc-sw-count-badge';
    totalBadge.textContent = `合計 ${filtered.length}件`;
    titleWrap.appendChild(totalBadge);
  }
  if (fetchingMore) {
    const fetchingBadge = document.createElement('span');
    fetchingBadge.className = 'ytc-sw-fetching-badge';
    fetchingBadge.textContent = '古い日付を取得中...';
    titleWrap.appendChild(fetchingBadge);
  }

  const actions = document.createElement('div');
  actions.className = 'ytc-sw-actions';

  const groups = shouldGroupByDate ? groupVideosByDate(filtered) : [];

  if (shouldGroupByDate) {
    const expandAllBtn = document.createElement('button');
    expandAllBtn.type = 'button';
    expandAllBtn.className = 'ytc-sw-refresh-btn';
    expandAllBtn.textContent = 'すべて開く';
    expandAllBtn.disabled = groups.length === 0;
    expandAllBtn.addEventListener('click', () => {
      const nextMap: Record<string, boolean> = { ...settings.collapsedSubscriptionDates };
      for (const g of groups) {
        nextMap[g.key] = false;
      }
      latestUpdateCallback?.({ collapsedSubscriptionDates: nextMap });
    });

    const collapseAllBtn = document.createElement('button');
    collapseAllBtn.type = 'button';
    collapseAllBtn.className = 'ytc-sw-refresh-btn';
    collapseAllBtn.textContent = 'すべて閉じる';
    collapseAllBtn.disabled = groups.length === 0;
    collapseAllBtn.addEventListener('click', () => {
      dispatchTerminatePreview();
      const nextMap: Record<string, boolean> = { ...settings.collapsedSubscriptionDates };
      for (const g of groups) {
        nextMap[g.key] = true;
      }
      latestUpdateCallback?.({ collapsedSubscriptionDates: nextMap });
    });

    actions.append(expandAllBtn, collapseAllBtn);
  }
  header.append(titleWrap, actions);
  container.appendChild(header);

  if (loading && !cachedVideos) {
    const status = document.createElement('div');
    status.className = 'ytc-sw-status';
    status.textContent = '登録チャンネルの過去7日間の新着動画を読み込んでいます...';
    container.appendChild(status);
    return;
  }

  if (lastError && !cachedVideos) {
    const errorBox = document.createElement('div');
    errorBox.className = 'ytc-sw-status is-error';
    errorBox.textContent = lastError;
    container.appendChild(errorBox);
    return;
  }

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'ytc-sw-status';
    empty.textContent = '過去7日間に該当する動画はありませんでした。';
    container.appendChild(empty);
    return;
  }

  if (!shouldGroupByDate) {
    const grid = document.createElement('div');
    grid.className = 'ytc-sw-grid';
    const sorted = [...filtered].sort((a, b) => a.ageSeconds - b.ageSeconds);
    for (const video of sorted) {
      grid.appendChild(createVideoCard(video));
    }
    container.appendChild(grid);
    // ダミーサムネイル設定と連動
    applyDummyThumbnails(settings.dummyThumbnails);
    return;
  }

  const collapsedMap = settings.collapsedSubscriptionDates;
  const visibleGroups = groups.slice(0, visibleDateCount);
  for (const group of visibleGroups) {
    const isCollapsed = collapsedMap[group.key] === true;
    const section = document.createElement('section');
    section.className = `ytc-sw-date-section${isCollapsed ? ' is-collapsed' : ''}`;

    const dateHeader = document.createElement('button');
    dateHeader.type = 'button';
    dateHeader.className = 'ytc-sw-date-header';
    dateHeader.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');

    const chevron = document.createElement('span');
    chevron.className = 'ytc-sw-chevron';
    chevron.innerHTML = CHEVRON_DOWN_SVG;

    const dateTitle = document.createElement('h3');
    dateTitle.className = 'ytc-sw-date-title';
    dateTitle.textContent = group.label;

    const countBadge = document.createElement('span');
    countBadge.className = 'ytc-sw-count-badge';
    countBadge.textContent = `${group.items.length}件`;

    dateHeader.append(chevron, dateTitle, countBadge);
    dateHeader.addEventListener('click', () => {
      if (!isCollapsed) {
        dispatchTerminatePreview();
      }
      latestUpdateCallback?.({
        collapsedSubscriptionDates: {
          ...settings.collapsedSubscriptionDates,
          [group.key]: !isCollapsed,
        },
      });
    });
    section.appendChild(dateHeader);

    const grid = document.createElement('div');
    grid.className = 'ytc-sw-grid';

    for (const video of group.items) {
      grid.appendChild(createVideoCard(video));
    }

    section.appendChild(grid);
    container.appendChild(section);
  }

  // まだ表示していない古い日付がある場合は分割読み込みボタン＋スクロール自動追加を表示
  const remainingDates = groups.length - visibleGroups.length;
  if (remainingDates > 0) {
    const moreWrap = document.createElement('div');
    moreWrap.className = 'ytc-sw-load-more-wrap';

    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'ytc-sw-load-more-btn';
    moreBtn.textContent = `さらに前の日付を表示（残り ${remainingDates}日分）`;
    const expandMore = () => {
      visibleDateCount += LOAD_MORE_DATES_STEP;
      const currentSettings = latestSettings ?? settings;
      renderWeeklyView(container, currentSettings, activeSmartFolder);
    };
    moreBtn.addEventListener('click', expandMore);

    moreWrap.appendChild(moreBtn);
    container.appendChild(moreWrap);

    loadMoreObserver = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          disconnectLoadMoreObserver();
          expandMore();
        }
      },
      { rootMargin: '250px' },
    );
    loadMoreObserver.observe(moreBtn);
  }

  // ダミーサムネイル設定と連動
  applyDummyThumbnails(settings.dummyThumbnails);
}

/**
 * 動画をストリーミング取得し、新しい日付から順次表示する
 */
async function loadAndRender(settings: ExtensionSettings, force = false): Promise<void> {
  if (loading) return;
  loading = true;
  fetchingMore = false;
  lastError = null;
  if (force) {
    visibleDateCount = INITIAL_VISIBLE_DATES;
  }

  const getActiveSf = (s: ExtensionSettings): SmartFolderDefinition | null =>
    s.feedFilter.activeSmartFolderId
      ? getEffectiveSmartFolders(s).find(
          (f) => f.id === s.feedFilter.activeSmartFolderId && f.enabled,
        ) ?? null
      : null;

  const container = document.getElementById(WEEKLY_VIEW_ID);
  if (container && !cachedVideos) {
    renderWeeklyView(container, settings, getActiveSf(settings));
  }

  try {
    await fetchSubscriptionRecentVideos(force, (partialVideos, done) => {
      cachedVideos = partialVideos;
      fetchingMore = !done;
      const currentContainer = document.getElementById(WEEKLY_VIEW_ID);
      if (currentContainer && document.documentElement.dataset.ytcSubWeeklyActive === 'true') {
        const s = latestSettings ?? settings;
        renderWeeklyView(currentContainer, s, getActiveSf(s));
      }
    });
  } catch (err) {
    lastError =
      err instanceof Error ? err.message : '登録チャンネル新着動画の読み込みに失敗しました。';
  } finally {
    loading = false;
    fetchingMore = false;
    const latestContainer = document.getElementById(WEEKLY_VIEW_ID);
    if (latestContainer && document.documentElement.dataset.ytcSubWeeklyActive === 'true') {
      const s = latestSettings ?? settings;
      renderWeeklyView(latestContainer, s, getActiveSf(s));
    }
  }
}

/**
 * 登録チャンネル過去7日間ビューが現在更新中かどうかを返す
 */
export function isSubscriptionWeeklyRefreshing(): boolean {
  const activeId = latestSettings?.feedFilter.activeSmartFolderId;
  if (activeId && latestSettings) {
    const sf = getEffectiveSmartFolders(latestSettings).find((f) => f.id === activeId);
    if (sf?.ruleType === 'trendingMusicPlaylist') {
      return isTrendingMusicHomeRefreshing();
    }
    if (sf?.ruleType === 'trendingScrape' || sf?.ruleType === 'trendingApi') {
      return isTrendingRankingRefreshing();
    }
  }
  return loading;
}

/**
 * 登録チャンネル過去7日間ビューを最新データで再取得する
 */
export function refreshSubscriptionWeeklyView(): void {
  if (!latestSettings) return;
  const activeSf = latestSettings.feedFilter.activeSmartFolderId
    ? getEffectiveSmartFolders(latestSettings).find(
        (f) => f.id === latestSettings?.feedFilter.activeSmartFolderId && f.enabled,
      ) ?? null
    : null;
  if (activeSf?.ruleType === 'trendingMusicPlaylist') {
    refreshTrendingMusicHomeView();
    return;
  }
  if (activeSf?.ruleType === 'trendingScrape' || activeSf?.ruleType === 'trendingApi') {
    refreshTrendingRankingHomeView();
    return;
  }
  if (loading) return;
  resumeProgressLoaded = false;
  ensureResumeProgressLoaded(latestSettings);
  dispatchTerminatePreview();
  void loadAndRender(latestSettings, true);
}

/**
 * ホーム画面でスマートフォルダ選択時に日付別新着一覧（過去7日間レイアウト）を表示する
 */
export function applySubscriptionWeeklyView(
  settings: ExtensionSettings,
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  latestSettings = settings;
  latestUpdateCallback = onUpdateSettings;
  const root = document.documentElement;
  const isHome = location.pathname === '/' || location.pathname === '/feed/home';
  const activeSmartFolder = settings.feedFilter.activeSmartFolderId
    ? getEffectiveSmartFolders(settings).find(
        (f) => f.id === settings.feedFilter.activeSmartFolderId && f.enabled,
      ) ?? null
    : null;
  const shouldShow = isHome && activeSmartFolder !== null;

  if (!shouldShow) {
    disconnectLoadMoreObserver();
    if (root.dataset.ytcSubWeeklyActive === 'true') {
      dispatchTerminatePreview();
    }
    delete root.dataset.ytcSubWeeklyActive;
    const existing = document.getElementById(WEEKLY_VIEW_ID);
    if (existing) {
      existing.style.display = 'none';
    }
    return;
  }

  ensureSubscriptionsHubCss();

  if (activeSmartFolder.ruleType === 'topWatchedChannels') {
    ensureWatchStatsCacheForHome(() => {
      lastRenderKey = '';
      const currentContainer = document.getElementById(WEEKLY_VIEW_ID);
      if (currentContainer && document.documentElement.dataset.ytcSubWeeklyActive === 'true') {
        const s = latestSettings ?? settings;
        const sf = s.feedFilter.activeSmartFolderId
          ? getEffectiveSmartFolders(s).find(
              (f) => f.id === s.feedFilter.activeSmartFolderId && f.enabled,
            ) ?? null
          : null;
        if (sf) renderWeeklyView(currentContainer, s, sf);
      }
    });
  }

  ensureResumeProgressLoaded(settings);

  const richGrid = document.querySelector<HTMLElement>(
    'ytd-browse[page-subtype="home"] ytd-rich-grid-renderer',
  );
  if (!richGrid) return;

  root.dataset.ytcSubWeeklyActive = 'true';

  let container = document.getElementById(WEEKLY_VIEW_ID);
  if (!container) {
    container = document.createElement('div');
    container.id = WEEKLY_VIEW_ID;
    const contents = richGrid.querySelector<HTMLElement>(':scope > #contents');
    if (contents) {
      richGrid.insertBefore(container, contents);
    } else {
      richGrid.appendChild(container);
    }
  }
  container.style.display = 'block';

  const filterKey = JSON.stringify({
    smartFolderId: activeSmartFolder.id,
    smartFolderParams: activeSmartFolder.params,
    live: settings.feedFilter.liveFilter,
    kw: settings.feedFilter.mutedKeywords,
    ch: settings.feedFilter.mutedChannels,
  });
  if (filterKey !== lastFilterKey) {
    lastFilterKey = filterKey;
    visibleDateCount = INITIAL_VISIBLE_DATES;
  }

  // 「急上昇ミュージック」スマートフォルダ選択時は専用ビューへ分岐
  if (activeSmartFolder.ruleType === 'trendingMusicPlaylist') {
    disconnectLoadMoreObserver();
    if (lastRenderKey !== `trending:${filterKey}` || container.childElementCount === 0) {
      lastRenderKey = `trending:${filterKey}`;
      renderTrendingMusicHomeView(container, settings, activeSmartFolder);
    }
    return;
  }

  // 「急上昇ランキング（スクレイピング / YouTube Data API）」スマートフォルダ選択時は専用ビューへ分岐
  if (
    activeSmartFolder.ruleType === 'trendingScrape' ||
    activeSmartFolder.ruleType === 'trendingApi'
  ) {
    disconnectLoadMoreObserver();
    if (lastRenderKey !== `trendingRank:${filterKey}` || container.childElementCount === 0) {
      lastRenderKey = `trendingRank:${filterKey}`;
      renderTrendingRankingHomeView(container, settings, activeSmartFolder);
    }
    return;
  }

  const renderKey = JSON.stringify({
    filterKey,
    dummy: settings.dummyThumbnails,
    collapsed: settings.collapsedSubscriptionDates,
    resumeProgressSig,
    visibleDateCount,
    count: cachedVideos?.length ?? -1,
    loading,
    fetchingMore,
  });

  if (renderKey !== lastRenderKey || container.childElementCount === 0) {
    lastRenderKey = renderKey;
    renderWeeklyView(container, settings, activeSmartFolder);
  }

  if (!cachedVideos && !loading && !lastError) {
    void loadAndRender(settings, false);
  }
}
