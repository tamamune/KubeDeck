import type { ExtensionSettings, SmartFolderDefinition } from '../shared/types';
import { applyDummyThumbnails } from './dummyThumbnails';
import { applyThumbnailEnhancements } from './thumbnailEnhancements';
import {
  getTaBadgeInfo,
  openTrendingMusicSettingsModal,
  refreshTaCache,
} from './musicTrendingAuto';
import {
  fetchPlaylistVideos,
  fetchUserPlaylists,
  type PlaylistVideoItem,
} from './playlistFetcher';

const CACHE_TTL_MS = 3 * 60 * 1000;

let cachedPlaylistId = '';
let cachedVideos: PlaylistVideoItem[] | null = null;
let cachedAt = 0;
let loading = false;
let errorText: string | null = null;
let lastContainer: HTMLElement | null = null;
let lastSettings: ExtensionSettings | null = null;
let lastFolder: SmartFolderDefinition | null = null;

/**
 * 急上昇ミュージックで使用している再生リストIDを解決する
 * 優先順: 1. tf-ta-set.pid / 2. タイトルが「音楽」「Music」に一致する再生リスト
 */
async function resolveTrendingMusicPlaylistId(): Promise<string> {
  const { set } = await refreshTaCache();
  if (set.pid && set.pid.trim()) {
    return set.pid.trim();
  }
  const playlists = await fetchUserPlaylists();
  const match = playlists.find((p) => {
    const t = p.title.trim().toLowerCase();
    return t === '音楽' || t === 'music';
  });
  return match?.id ?? '';
}

/**
 * 急上昇ミュージックの再生リスト動画を取得する
 */
async function loadTrendingMusicVideos(force = false): Promise<void> {
  if (loading) return;
  if (!force && cachedVideos && Date.now() - cachedAt < CACHE_TTL_MS) {
    return;
  }

  loading = true;
  errorText = null;
  if (lastContainer && lastSettings && lastFolder) {
    drawView(lastContainer, lastSettings, lastFolder);
  }

  try {
    const pid = await resolveTrendingMusicPlaylistId();
    cachedPlaylistId = pid;
    if (!pid) {
      cachedVideos = [];
      cachedAt = Date.now();
      return;
    }
    const items = await fetchPlaylistVideos(pid);
    cachedVideos = items;
    cachedAt = Date.now();
  } catch (err) {
    errorText =
      err instanceof Error ? err.message : '急上昇ミュージック再生リストの読み込みに失敗しました。';
  } finally {
    loading = false;
    if (
      lastContainer &&
      lastSettings &&
      lastFolder &&
      document.documentElement.dataset.ytcSubWeeklyActive === 'true'
    ) {
      drawView(lastContainer, lastSettings, lastFolder);
    }
  }
}

/**
 * 急上昇ミュージック用動画カードを 1 枚構築する（既存 .ytc-sw-card スタイルを共用）
 */
function createMusicCard(video: PlaylistVideoItem): HTMLElement {
  const card = document.createElement('article');
  card.className = 'ytc-sw-card';
  card.dataset.ytcVideoId = video.videoId;
  card.dataset.ytcVideoTitle = video.title;
  card.dataset.ytcCheckSub = 'true';
  card.dataset.ytcChannelName = video.channelName || '';
  card.dataset.ytcChannelId = video.channelId || '';
  card.dataset.ytcChannelUrl = video.channelUrl || (video.channelId ? `/channel/${video.channelId}` : '');

  const watchHref = video.watchUrl || `/watch?v=${encodeURIComponent(video.videoId)}${cachedPlaylistId ? `&list=${encodeURIComponent(cachedPlaylistId)}` : ''}`;

  const thumbLink = document.createElement('a');
  thumbLink.className = 'ytc-sw-thumb';
  thumbLink.href = watchHref;
  thumbLink.setAttribute('aria-label', video.title);

  const img = document.createElement('img');
  img.src = video.thumbnailUrl;
  img.alt = video.title;
  img.loading = 'lazy';
  thumbLink.appendChild(img);

  // 残り日数 / 取り置きバッジ（musicTrendingAuto の台帳と連携）
  const taBadge = getTaBadgeInfo(video.videoId);
  if (taBadge) {
    const badge = document.createElement('span');
    badge.className = `ytc-sw-date-badge${taBadge.isUrgent ? ' is-urgent' : ''}`;
    badge.textContent = taBadge.label;
    thumbLink.appendChild(badge);
  }

  if (video.durationText) {
    const durBadge = document.createElement('span');
    durBadge.className = 'ytc-sw-duration-badge';
    durBadge.textContent = video.durationText;
    thumbLink.appendChild(durBadge);
  }

  const meta = document.createElement('div');
  meta.className = 'ytc-sw-meta';

  const titleLink = document.createElement('a');
  titleLink.className = 'ytc-sw-video-title';
  titleLink.href = watchHref;
  titleLink.title = video.title;
  titleLink.textContent = video.title;
  meta.appendChild(titleLink);

  const subRow = document.createElement('div');
  subRow.className = 'ytc-sw-sub-row';
  const chText = document.createElement('span');
  chText.className = 'ytc-sw-channel-name';
  chText.textContent = video.channelName || '';
  subRow.appendChild(chText);
  if (video.metaText) {
    const metaSpan = document.createElement('span');
    metaSpan.className = 'ytc-sw-meta-text';
    metaSpan.textContent = video.metaText;
    subRow.appendChild(metaSpan);
  }
  meta.appendChild(subRow);

  card.append(thumbLink, meta);
  return card;
}

/**
 * コンテナ内へ急上昇ミュージックビューを描画する
 */
function drawView(
  container: HTMLElement,
  settings: ExtensionSettings,
  folder: SmartFolderDefinition,
): void {
  container.innerHTML = '';

  const header = document.createElement('div');
  header.className = 'ytc-sw-header';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'ytc-sw-title-wrap';

  const title = document.createElement('h2');
  title.className = 'ytc-sw-title';
  title.textContent = `${folder.icon || '♪'} ${folder.name}`;
  titleWrap.appendChild(title);

  if (cachedVideos) {
    const badge = document.createElement('span');
    badge.className = 'ytc-sw-count';
    badge.textContent = `${cachedVideos.length} 曲`;
    titleWrap.appendChild(badge);
  }

  const actions = document.createElement('div');
  actions.className = 'ytc-sw-actions';

  if (cachedPlaylistId) {
    const openPlLink = document.createElement('a');
    openPlLink.className = 'ytc-sw-btn';
    openPlLink.href = `/playlist?list=${encodeURIComponent(cachedPlaylistId)}`;
    openPlLink.textContent = '再生リストを開く';
    actions.appendChild(openPlLink);
  }

  const settingsBtn = document.createElement('button');
  settingsBtn.type = 'button';
  settingsBtn.className = 'ytc-sw-btn';
  settingsBtn.textContent = '⚙ 同期設定';
  settingsBtn.addEventListener('click', () => {
    void openTrendingMusicSettingsModal(cachedPlaylistId, () => {
      void loadTrendingMusicVideos(true);
    });
  });

  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'ytc-sw-btn';
  refreshBtn.textContent = loading ? '更新中...' : '↻ 更新';
  refreshBtn.disabled = loading;
  refreshBtn.addEventListener('click', () => {
    void loadTrendingMusicVideos(true);
  });

  actions.append(settingsBtn, refreshBtn);
  header.append(titleWrap, actions);
  container.appendChild(header);

  if (loading && !cachedVideos) {
    const st = document.createElement('div');
    st.className = 'ytc-sw-status';
    st.textContent = '急上昇ミュージック再生リストを読み込んでいます...';
    container.appendChild(st);
    return;
  }

  if (errorText) {
    const err = document.createElement('div');
    err.className = 'ytc-sw-status is-error';
    err.textContent = errorText;
    container.appendChild(err);
    return;
  }

  if (!cachedPlaylistId) {
    const empty = document.createElement('div');
    empty.className = 'ytc-sw-status';
    empty.textContent =
      '急上昇ミュージック同期の対象再生リストが未設定です。「⚙ 同期設定」から再生リストを指定してください。';
    container.appendChild(empty);
    return;
  }

  if (!cachedVideos || cachedVideos.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'ytc-sw-status';
    empty.textContent = '再生リストに動画がありません。「⚙ 同期設定」から今すぐ同期できます。';
    container.appendChild(empty);
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'ytc-sw-grid';
  for (const video of cachedVideos) {
    grid.appendChild(createMusicCard(video));
  }
  container.appendChild(grid);

  applyThumbnailEnhancements(settings);

  if (settings.dummyThumbnails) {
    applyDummyThumbnails(true);
  }
}

/**
 * 急上昇ミュージックホームビューを再取得する
 */
export function refreshTrendingMusicHomeView(): void {
  void loadTrendingMusicVideos(true);
}

/**
 * 急上昇ミュージックホームビューが更新中かを返す
 */
export function isTrendingMusicHomeRefreshing(): boolean {
  return loading;
}

/**
 * ホーム画面上のコンテナへ「急上昇ミュージック」スマートフォルダを描画する
 */
export function renderTrendingMusicHomeView(
  container: HTMLElement,
  settings: ExtensionSettings,
  folder: SmartFolderDefinition,
): void {
  lastContainer = container;
  lastSettings = settings;
  lastFolder = folder;

  drawView(container, settings, folder);

  if ((!cachedVideos || Date.now() - cachedAt >= CACHE_TTL_MS) && !loading && !errorText) {
    void loadTrendingMusicVideos(false);
  }
}
