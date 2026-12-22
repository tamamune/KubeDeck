import { fetchPlaylistVideos, PlaylistVideoItem } from '../playlistFetcher';
import { ExtensionSettings } from '../../shared/types';
import { getMainVideo, getMoviePlayer, isAdCurrentlyPlaying } from './types';

interface EndscreenCardItem {
  videoId: string;
  title: string;
  thumbnailUrl: string;
  watchUrl: string;
  badgeText?: string;
}

const OVERLAY_CLASS = 'ytc-endscreen-overlay';
const playlistCache = new Map<string, PlaylistVideoItem[]>();

let currentVideoId = '';
let settingsRef: ExtensionSettings | null = null;
let overlayEl: HTMLElement | null = null;
let dismissedForVideo = false;
let boundVideo: HTMLVideoElement | null = null;
let cachedCardsVideoId = '';
let cachedCards: EndscreenCardItem[] = [];
let loadingCards = false;

/**
 * Fisher-Yates シャッフル
 */
function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * 指定フォルダ（再生リスト）の動画をキャッシュ付きで取得する
 */
async function getFolderVideos(playlistId: string): Promise<PlaylistVideoItem[]> {
  if (!playlistId) return [];
  const cached = playlistCache.get(playlistId);
  if (cached) return cached;
  try {
    const videos = await fetchPlaylistVideos(playlistId);
    playlistCache.set(playlistId, videos);
    return videos;
  } catch {
    return [];
  }
}

/**
 * 現在の再生リストパネル DOM から次の動画を取得する
 */
function getNextVideoFromPlaylistDom(currentId: string): EndscreenCardItem | null {
  const items = Array.from(
    document.querySelectorAll<HTMLElement>('ytd-playlist-panel-renderer ytd-playlist-panel-video-renderer'),
  );
  if (items.length === 0) return null;

  let currentIdx = items.findIndex((el) => el.hasAttribute('selected'));
  if (currentIdx === -1 && currentId) {
    currentIdx = items.findIndex((el) => {
      const a = el.querySelector<HTMLAnchorElement>('a#wc-endpoint');
      return Boolean(a?.href.includes(`v=${currentId}`));
    });
  }
  if (currentIdx === -1 || currentIdx + 1 >= items.length) return null;

  const nextEl = items[currentIdx + 1];
  const anchor = nextEl.querySelector<HTMLAnchorElement>('a#wc-endpoint');
  if (!anchor?.href) return null;
  const parsed = new URL(anchor.href, location.origin);
  const videoId = parsed.searchParams.get('v') ?? '';
  if (!videoId) return null;

  const title = (nextEl.querySelector<HTMLElement>('#video-title')?.textContent ?? '').trim() || videoId;
  const img = nextEl.querySelector<HTMLImageElement>('img');
  const thumbnailUrl =
    img?.src || `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;

  return {
    videoId,
    title,
    thumbnailUrl,
    watchUrl: `${parsed.pathname}${parsed.search}`,
    badgeText: '再生リストの次',
  };
}

/**
 * 4枚横並びのおすすめ動画カード（1枚目=再生リスト次 or フォルダランダム、2〜4枚目=フォルダランダム重複なし）を選出する
 */
async function buildEndscreenCards(videoId: string): Promise<EndscreenCardItem[]> {
  if (!settingsRef) return [];
  const folderId =
    settingsRef.player.customEndscreen.folderPlaylistId ||
    settingsRef.quickAddPlaylistId ||
    'WL';
  const currentListId = new URLSearchParams(location.search).get('list') ?? '';

  const [folderVideos, currentListVideos] = await Promise.all([
    getFolderVideos(folderId),
    currentListId && currentListId !== folderId ? getFolderVideos(currentListId) : Promise.resolve([]),
  ]);

  const cards: EndscreenCardItem[] = [];
  const usedIds = new Set<string>([videoId]);

  // 1枚目：再生リストが組まれていれば次の動画
  if (currentListId) {
    let nextCard = getNextVideoFromPlaylistDom(videoId);
    if (!nextCard) {
      const source = currentListId === folderId ? folderVideos : currentListVideos;
      const idx = source.findIndex((v) => v.videoId === videoId);
      if (idx !== -1 && idx + 1 < source.length) {
        const next = source[idx + 1];
        nextCard = {
          videoId: next.videoId,
          title: next.title,
          thumbnailUrl: next.thumbnailUrl,
          watchUrl: next.watchUrl,
          badgeText: '再生リストの次',
        };
      }
    }
    if (nextCard && !usedIds.has(nextCard.videoId)) {
      cards.push(nextCard);
      usedIds.add(nextCard.videoId);
    }
  }

  // 残り（1枚目未設定なら4本、設定済みなら3本）をフォルダから重複なしでランダム選出
  const candidates = shuffle(folderVideos.filter((v) => !usedIds.has(v.videoId)));
  for (const item of candidates) {
    if (cards.length >= 4) break;
    usedIds.add(item.videoId);
    cards.push({
      videoId: item.videoId,
      title: item.title,
      thumbnailUrl: item.thumbnailUrl,
      watchUrl: `/watch?v=${encodeURIComponent(item.videoId)}`,
    });
  }

  return cards;
}

function hideOverlay(): void {
  if (overlayEl) {
    overlayEl.style.display = 'none';
  }
}

function showOverlay(): void {
  const player = getMoviePlayer();
  if (!player || !currentVideoId || dismissedForVideo || isAdCurrentlyPlaying()) return;
  if (!settingsRef?.player.customEndscreen.enabled) return;

  if (!overlayEl || !overlayEl.isConnected || !player.contains(overlayEl)) {
    const wrapper = document.createElement('div');
    wrapper.className = OVERLAY_CLASS;
    wrapper.addEventListener('click', (e) => e.stopPropagation());
    player.appendChild(wrapper);
    overlayEl = wrapper;
  }

  if (cachedCardsVideoId !== currentVideoId) {
    if (loadingCards) return;
    loadingCards = true;
    void buildEndscreenCards(currentVideoId).then((cards) => {
      loadingCards = false;
      cachedCardsVideoId = currentVideoId;
      cachedCards = cards;
      if (!dismissedForVideo && shouldShowNow()) {
        renderCards();
      }
    });
    return;
  }

  renderCards();
}

function renderCards(): void {
  if (!overlayEl) return;
  if (cachedCards.length === 0) {
    overlayEl.style.display = 'none';
    return;
  }

  overlayEl.textContent = '';

  const header = document.createElement('div');
  header.className = 'ytc-es-header';
  const title = document.createElement('span');
  title.className = 'ytc-es-heading';
  title.textContent = '次のおすすめ動画';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ytc-es-close';
  closeBtn.textContent = '×';
  closeBtn.title = '閉じる';
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    dismissedForVideo = true;
    hideOverlay();
  });
  header.append(title, closeBtn);

  const grid = document.createElement('div');
  grid.className = 'ytc-es-grid';

  for (const card of cachedCards) {
    const link = document.createElement('a');
    link.className = 'ytc-es-card';
    link.href = card.watchUrl;

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'ytc-es-thumb-wrap';
    const img = document.createElement('img');
    img.className = 'ytc-es-thumb';
    img.src = card.thumbnailUrl;
    img.alt = card.title;
    thumbWrap.appendChild(img);

    if (card.badgeText) {
      const badge = document.createElement('span');
      badge.className = 'ytc-es-badge';
      badge.textContent = card.badgeText;
      thumbWrap.appendChild(badge);
    }

    const cardTitle = document.createElement('div');
    cardTitle.className = 'ytc-es-title';
    cardTitle.textContent = card.title;

    link.append(thumbWrap, cardTitle);
    grid.appendChild(link);
  }

  overlayEl.append(header, grid);
  overlayEl.style.display = 'flex';
}

function shouldShowNow(): boolean {
  const video = getMainVideo();
  if (!video || !settingsRef?.player.customEndscreen.enabled) return false;
  if (video.ended) return true;
  if (!Number.isFinite(video.duration) || video.duration <= 0) return false;
  const remaining = video.duration - video.currentTime;
  return remaining <= settingsRef.player.customEndscreen.showBeforeEndSeconds;
}

const onVideoTimeChange = (): void => {
  if (!settingsRef?.player.customEndscreen.enabled || !currentVideoId || dismissedForVideo) {
    hideOverlay();
    return;
  }
  if (shouldShowNow()) {
    showOverlay();
  } else {
    hideOverlay();
  }
};

function bindVideoListeners(): void {
  const video = getMainVideo();
  if (video === boundVideo) return;
  if (boundVideo) {
    boundVideo.removeEventListener('timeupdate', onVideoTimeChange);
    boundVideo.removeEventListener('ended', onVideoTimeChange);
    boundVideo.removeEventListener('seeked', onVideoTimeChange);
  }
  boundVideo = video;
  if (video) {
    video.addEventListener('timeupdate', onVideoTimeChange);
    video.addEventListener('ended', onVideoTimeChange);
    video.addEventListener('seeked', onVideoTimeChange);
  }
}

/**
 * カスタムおすすめ動画機能を更新する
 */
export function updateCustomEndscreen(videoId: string, settings: ExtensionSettings): void {
  settingsRef = settings;
  const isEnabled = settings.player.customEndscreen.enabled;
  document.documentElement.dataset.ytcCustomEndscreen = isEnabled ? 'true' : 'false';

  if (!videoId || !isEnabled) {
    hideOverlay();
    return;
  }

  if (videoId !== currentVideoId) {
    currentVideoId = videoId;
    dismissedForVideo = false;
    cachedCardsVideoId = '';
    cachedCards = [];
    hideOverlay();
  }

  bindVideoListeners();
  onVideoTimeChange();
}

export function resetCustomEndscreen(): void {
  currentVideoId = '';
  dismissedForVideo = false;
  cachedCardsVideoId = '';
  cachedCards = [];
  if (boundVideo) {
    boundVideo.removeEventListener('timeupdate', onVideoTimeChange);
    boundVideo.removeEventListener('ended', onVideoTimeChange);
    boundVideo.removeEventListener('seeked', onVideoTimeChange);
    boundVideo = null;
  }
  if (overlayEl) {
    overlayEl.remove();
    overlayEl = null;
  }
}
