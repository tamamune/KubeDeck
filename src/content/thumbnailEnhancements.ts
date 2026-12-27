import { PRESET_CHANNEL_NAMES } from '../shared/presetFolderChannels';
import { ExtensionSettings, SubscriptionFolder } from '../shared/types';
import { extractVideoMeta, isMetaSubscribed } from './feedFilter';
import { fetchPlaylistVideos } from './playlistFetcher';
import { openSettingsModal } from './settingsModal';
import {
  getCachedSubscribedChannelLookup,
  getCachedSubscribedChannels,
  loadSubscribedChannels,
  SubscribedChannelItem,
} from './subscriptionsFetcher';

const QUICK_ADD_BTN_CLASS = 'ytc-quick-pl-btn';
const FOLDER_BADGE_CLASS = 'ytc-folder-badge';

const FOLDER_BADGE_SVG = `
  <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>
  </svg>
`;

const PLAYLIST_ADD_SVG = `
  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
    <path d="M14 10H2v2h12v-2zm0-4H2v2h12V6zm4 8v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zM2 16h8v-2H2v2z"/>
  </svg>
`;

const CHECK_SVG = `
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <polyline points="20 6 9 17 4 12"/>
  </svg>
`;

const CARD_SELECTORS = [
  'ytd-rich-item-renderer:not([is-slim-media])',
  'ytd-video-renderer',
  'ytd-compact-video-renderer',
  'ytd-grid-video-renderer',
  'ytd-playlist-video-renderer',
  'yt-lockup-view-model',
  '#ytc-sub-weekly-view .ytc-sw-card',
  '#ytc-sub-folder-feed-page .ytc-sff-card',
  '#ytc-custom-page .ytc-pl-card',
  'ytm-shorts-lockup-view-model-v2',
  'ytm-shorts-lockup-view-model',
  'ytd-reel-item-renderer',
  '.ytc-supplement-short',
].join(', ');

const SHORTS_CARD_SELECTOR =
  'ytm-shorts-lockup-view-model-v2, ytm-shorts-lockup-view-model, ytd-reel-item-renderer, .ytc-supplement-short';

const SHORTS_OEMBED_CONCURRENCY = 4;

interface ShortsAuthorInfo {
  channel: string;
  channelUrl: string;
}

const shortsAuthorCache = new Map<string, ShortsAuthorInfo | null>();
const shortsAuthorQueued = new Set<string>();
const shortsAuthorQueue: string[] = [];
let shortsAuthorActive = 0;
let shortsNotifyTimer: number | null = null;
let latestLookupLoadedCallback: (() => void) | undefined;

/**
 * ショート動画カードかどうかを判定する
 */
function isShortsCard(card: HTMLElement): boolean {
  return card.matches(SHORTS_CARD_SELECTOR);
}

/**
 * oEmbed からショート動画のチャンネル情報を非同期取得する（4並列・キャッシュ付き）
 */
function scheduleShortsAuthorNotify(): void {
  if (shortsNotifyTimer !== null) return;
  shortsNotifyTimer = window.setTimeout(() => {
    shortsNotifyTimer = null;
    latestLookupLoadedCallback?.();
  }, 150);
}

function drainShortsAuthorQueue(): void {
  while (shortsAuthorActive < SHORTS_OEMBED_CONCURRENCY && shortsAuthorQueue.length > 0) {
    const videoId = shortsAuthorQueue.shift();
    if (!videoId) continue;
    shortsAuthorActive++;

    const oembedUrl = `/oembed?url=${encodeURIComponent(`https://www.youtube.com/shorts/${videoId}`)}&format=json`;
    void fetch(oembedUrl, { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: unknown) => {
        const obj = data && typeof data === 'object' ? (data as Record<string, unknown>) : null;
        const channel = typeof obj?.author_name === 'string' ? obj.author_name.trim() : '';
        let channelUrl = '';
        if (typeof obj?.author_url === 'string' && obj.author_url) {
          try {
            channelUrl = new URL(obj.author_url).pathname;
          } catch {
            channelUrl = obj.author_url;
          }
        }
        shortsAuthorCache.set(videoId, channel || channelUrl ? { channel, channelUrl } : null);
        if (channel || channelUrl) {
          scheduleShortsAuthorNotify();
        }
      })
      .catch(() => {
        shortsAuthorCache.set(videoId, null);
      })
      .finally(() => {
        shortsAuthorActive--;
        drainShortsAuthorQueue();
      });
  }
}

function requestShortsAuthor(videoId: string): ShortsAuthorInfo | null {
  if (shortsAuthorCache.has(videoId)) {
    return shortsAuthorCache.get(videoId) ?? null;
  }
  if (!shortsAuthorQueued.has(videoId)) {
    shortsAuthorQueued.add(videoId);
    shortsAuthorQueue.push(videoId);
    drainShortsAuthorQueue();
  }
  return null;
}

interface FolderBadgeInfo {
  name: string;
  fullPath: string;
}

interface FolderLookup {
  byKey: Map<string, FolderBadgeInfo>;
  byName: Map<string, FolderBadgeInfo>;
}

const addedVideoIds = new Set<string>();
const addedVideoSetIds = new Map<string, string>();
const recentLocalMutations = new Map<string, { added: boolean; at: number }>();
const LOCAL_MUTATION_GUARD_MS = 4000;
let lookupLoadingStarted = false;
let lastTargetPlaylistId = '';
let lastTargetPlaylistTitle = '';
let loadedPlaylistId = '';
let loadingPlaylistId = '';
let syncGeneration = 0;
let playlistSyncListenersBound = false;

let cachedFoldersRef: SubscriptionFolder[] | null = null;
let cachedSubChannelsLen = -1;
let cachedFolderLookup: FolderLookup | null = null;

/**
 * チャンネル href を比較用の正規化キーに変換する
 */
function normalizeChannelKey(href: string): string {
  return href.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
}

/**
 * フォルダ配列と登録チャンネル一覧から高速照合用マップを構築・キャッシュする
 */
function getFolderLookup(
  folders: SubscriptionFolder[],
  subscribedChannels: SubscribedChannelItem[] | null,
): FolderLookup {
  const subLen = subscribedChannels?.length ?? 0;
  if (
    cachedFolderLookup &&
    cachedFoldersRef === folders &&
    cachedSubChannelsLen === subLen
  ) {
    return cachedFolderLookup;
  }

  const byId = new Map(folders.map((f) => [f.id, f]));
  const buildFullPath = (folder: SubscriptionFolder): string => {
    const parts: string[] = [folder.name.trim()];
    const visited = new Set<string>([folder.id]);
    let cursor: string | null = folder.parentId ?? null;
    while (cursor && !visited.has(cursor)) {
      visited.add(cursor);
      const parent = byId.get(cursor);
      if (!parent) break;
      parts.unshift(parent.name.trim());
      cursor = parent.parentId ?? null;
    }
    return parts.join(' > ');
  };

  const byKey = new Map<string, FolderBadgeInfo>();
  const byName = new Map<string, FolderBadgeInfo>();

  for (const folder of folders) {
    if (folder.channelKeys.length === 0) continue;
    const info: FolderBadgeInfo = {
      name: folder.name,
      fullPath: buildFullPath(folder),
    };
    for (const rawKey of folder.channelKeys) {
      const key = normalizeChannelKey(rawKey);
      if (!key) continue;
      byKey.set(key, info);
      const presetName = PRESET_CHANNEL_NAMES[key];
      if (presetName) {
        byName.set(presetName.trim().toLowerCase(), info);
      }
    }
  }

  // 登録チャンネルキャッシュと照合し、/channel/<id> と /@handle の相互補完および最新チャンネル名を登録する
  if (subscribedChannels && subscribedChannels.length > 0) {
    for (const ch of subscribedChannels) {
      const idKey = ch.channelId ? `/channel/${ch.channelId.toLowerCase()}` : '';
      const hrefKey = ch.href ? normalizeChannelKey(ch.href) : '';
      const matched =
        (idKey ? byKey.get(idKey) : undefined) ?? (hrefKey ? byKey.get(hrefKey) : undefined);
      if (!matched) continue;
      if (idKey && !byKey.has(idKey)) byKey.set(idKey, matched);
      if (hrefKey && !byKey.has(hrefKey)) byKey.set(hrefKey, matched);
      if (ch.title) {
        const lowerTitle = ch.title.trim().toLowerCase();
        if (lowerTitle && !byName.has(lowerTitle)) {
          byName.set(lowerTitle, matched);
        }
      }
    }
  }

  cachedFoldersRef = folders;
  cachedSubChannelsLen = subLen;
  cachedFolderLookup = { byKey, byName };
  return cachedFolderLookup;
}

/**
 * カードからチャンネル名・URL・channelIdを抽出する（カスタムカードと標準カードの両対応）
 */
function extractCardChannelInfo(card: HTMLElement): {
  channel: string;
  channelUrl: string;
  channelId: string;
} {
  if (card.classList.contains('ytc-pl-card')) {
    const datasetName = card.dataset.ytcChannelName ?? '';
    const datasetUrl = card.dataset.ytcChannelUrl ?? '';
    const datasetId = card.dataset.ytcChannelId ?? '';
    const fallbackName = (
      card.querySelector<HTMLElement>('.ytc-pl-card-sub')?.textContent ?? ''
    ).trim();
    return {
      channel: datasetName || fallbackName,
      channelUrl: datasetUrl,
      channelId: datasetId,
    };
  }

  if (card.classList.contains('ytc-sw-card') || card.classList.contains('ytc-sff-card')) {
    const datasetName = card.dataset.ytcChannelName ?? '';
    const datasetUrl = card.dataset.ytcChannelUrl ?? '';
    const datasetId = card.dataset.ytcChannelId ?? '';
    if (datasetName || datasetUrl || datasetId) {
      return { channel: datasetName, channelUrl: datasetUrl, channelId: datasetId };
    }
    const chEl = card.querySelector<HTMLElement>(
      '.ytc-sw-channel, .ytc-sw-channel-name, .ytc-sff-channel',
    );
    const channel = (chEl?.textContent ?? '').trim();
    let channelUrl = '';
    if (chEl instanceof HTMLAnchorElement) {
      const rawHref = chEl.getAttribute('href') ?? '';
      if (rawHref.includes('/channel/') || rawHref.includes('/@')) {
        channelUrl = rawHref;
      }
    }
    return { channel, channelUrl, channelId: '' };
  }

  const meta = extractVideoMeta(card);
  if (isShortsCard(card) && !meta.channel && !meta.channelUrl) {
    const videoId = extractVideoIdFromCard(card);
    if (videoId) {
      const resolved = requestShortsAuthor(videoId);
      if (resolved) {
        return { channel: resolved.channel, channelUrl: resolved.channelUrl, channelId: '' };
      }
    }
  }
  return { channel: meta.channel, channelUrl: meta.channelUrl, channelId: '' };
}

/**
 * チャンネル情報から所属フォルダ情報を検索する
 */
function findFolderInfoForCard(
  channelInfo: { channel: string; channelUrl: string; channelId: string },
  folderLookup: FolderLookup,
): FolderBadgeInfo | null {
  if (channelInfo.channelId) {
    const hit = folderLookup.byKey.get(`/channel/${channelInfo.channelId.toLowerCase()}`);
    if (hit) return hit;
  }
  if (channelInfo.channelUrl) {
    const key = normalizeChannelKey(channelInfo.channelUrl);
    const hit = folderLookup.byKey.get(key);
    if (hit) return hit;
  }
  if (channelInfo.channel) {
    const hit = folderLookup.byName.get(channelInfo.channel.trim().toLowerCase());
    if (hit) return hit;
  }
  return null;
}

/**
 * カード要素からチャンネル名・メタ情報コンテナ要素を取得する
 */
function getMetadataHost(card: HTMLElement): HTMLElement | null {
  if (card.classList.contains('ytc-sw-card')) {
    return card.querySelector<HTMLElement>('.ytc-sw-meta');
  }
  if (card.classList.contains('ytc-sff-card')) {
    return card.querySelector<HTMLElement>('.ytc-sff-meta-text');
  }
  if (card.classList.contains('ytc-pl-card')) {
    return card.querySelector<HTMLElement>('.ytc-pl-meta-text');
  }
  if (isShortsCard(card)) {
    return (
      card.querySelector<HTMLElement>('.ytc-supplement-short-text') ??
      card.querySelector<HTMLElement>('.shortsLockupViewModelHostOutsideMetadata') ??
      card.querySelector<HTMLElement>('.shortsLockupViewModelHostMetadata') ??
      card
    );
  }
  return (
    card.querySelector<HTMLElement>('yt-content-metadata-view-model') ??
    card.querySelector<HTMLElement>('.yt-lockup-metadata-view-model__text-container') ??
    card.querySelector<HTMLElement>('ytd-video-meta-block #metadata') ??
    card.querySelector<HTMLElement>('ytd-video-meta-block') ??
    card.querySelector<HTMLElement>('#meta')
  );
}

/**
 * チャンネル名・メタ情報末尾のフォルダ名バッジを作成・更新・削除する
 */
function syncFolderBadge(
  metaHost: HTMLElement,
  folderInfo: FolderBadgeInfo | null,
): void {
  const existing = metaHost.querySelector<HTMLElement>(`:scope > .${FOLDER_BADGE_CLASS}`);
  if (!folderInfo) {
    existing?.remove();
    return;
  }

  let badge = existing;
  if (!badge) {
    badge = document.createElement('span');
    badge.className = FOLDER_BADGE_CLASS;

    const iconSpan = document.createElement('span');
    iconSpan.className = 'ytc-folder-badge-icon';
    iconSpan.innerHTML = FOLDER_BADGE_SVG;

    const textSpan = document.createElement('span');
    textSpan.className = 'ytc-folder-badge-text';

    badge.append(iconSpan, textSpan);
    metaHost.appendChild(badge);
  }

  if (badge.dataset.ytcFolderName !== folderInfo.name) {
    badge.dataset.ytcFolderName = folderInfo.name;
    const textSpan = badge.querySelector<HTMLElement>('.ytc-folder-badge-text');
    if (textSpan) {
      textSpan.textContent = folderInfo.name;
    }
  }
  if (badge.title !== folderInfo.fullPath) {
    badge.title = folderInfo.fullPath;
  }
}

/**
 * 対象再生リスト変更時にキャッシュ状態を初期化する
 */
function resetTargetPlaylistState(playlistId: string, playlistTitle: string): void {
  if (playlistId !== lastTargetPlaylistId) {
    lastTargetPlaylistId = playlistId;
    loadedPlaylistId = '';
    loadingPlaylistId = '';
    addedVideoIds.clear();
    addedVideoSetIds.clear();
    recentLocalMutations.clear();
    syncGeneration++;
  }
  lastTargetPlaylistTitle = playlistTitle;
}

/**
 * ページ上のすべてのクイック登録ボタンの表示状態を最新化する
 */
function refreshAllQuickAddButtons(): void {
  document.querySelectorAll<HTMLButtonElement>(`.${QUICK_ADD_BTN_CLASS}`).forEach((el) => {
    const vId = el.dataset.ytcVideoId ?? '';
    if (!vId) return;
    syncQuickAddButtonVisual(
      el,
      addedVideoIds.has(vId),
      lastTargetPlaylistId,
      lastTargetPlaylistTitle,
    );
  });
}

/**
 * 登録先再生リストの既存動画IDを取得し、登録済みチェックマークを同期する
 */
function syncTargetPlaylistMembership(
  playlistId: string,
  onLoaded?: () => void,
  force = false,
): void {
  if (!playlistId) return;
  if (!force && loadedPlaylistId === playlistId) return;
  if (loadingPlaylistId === playlistId) return;

  const gen = ++syncGeneration;
  loadingPlaylistId = playlistId;
  void fetchPlaylistVideos(playlistId)
    .then((videos) => {
      if (lastTargetPlaylistId !== playlistId || gen !== syncGeneration) return;
      loadedPlaylistId = playlistId;

      const nextIds = new Set<string>();
      const nextSetIds = new Map<string, string>();
      for (const v of videos) {
        if (!v.videoId) continue;
        nextIds.add(v.videoId);
        if (v.setVideoId) {
          nextSetIds.set(v.videoId, v.setVideoId);
        }
      }

      // 直近のローカル操作がサーバー反映遅延で巻き戻らないよう保護する
      const now = Date.now();
      for (const [vId, mutation] of recentLocalMutations.entries()) {
        if (now - mutation.at > LOCAL_MUTATION_GUARD_MS) {
          recentLocalMutations.delete(vId);
          continue;
        }
        const serverHas = nextIds.has(vId);
        if (serverHas === mutation.added) {
          recentLocalMutations.delete(vId);
          continue;
        }
        if (mutation.added) {
          nextIds.add(vId);
        } else {
          nextIds.delete(vId);
          nextSetIds.delete(vId);
        }
      }

      addedVideoIds.clear();
      nextIds.forEach((id) => addedVideoIds.add(id));
      addedVideoSetIds.clear();
      nextSetIds.forEach((setId, vId) => addedVideoSetIds.set(vId, setId));

      refreshAllQuickAddButtons();
      onLoaded?.();
    })
    .catch(() => {
      // 取得失敗時は手動トグルのみ動作させる
    })
    .finally(() => {
      if (loadingPlaylistId === playlistId) {
        loadingPlaylistId = '';
      }
    });
}

/**
 * setVideoId を解決したうえで再生リスト削除イベントを発火する
 */
function dispatchRemoveWithSetVideoId(playlistId: string, videoId: string): void {
  const knownSetVideoId = addedVideoSetIds.get(videoId);
  addedVideoSetIds.delete(videoId);
  if (knownSetVideoId) {
    window.dispatchEvent(
      new CustomEvent('ytc-remove-from-playlist', {
        detail: { playlistId, videoId, setVideoId: knownSetVideoId },
      }),
    );
    return;
  }

  void fetchPlaylistVideos(playlistId)
    .then((videos) => {
      const matched = videos.find((v) => v.videoId === videoId);
      window.dispatchEvent(
        new CustomEvent('ytc-remove-from-playlist', {
          detail: matched?.setVideoId
            ? { playlistId, videoId, setVideoId: matched.setVideoId }
            : { playlistId, videoId },
        }),
      );
    })
    .catch(() => {
      window.dispatchEvent(
        new CustomEvent('ytc-remove-from-playlist', {
          detail: { playlistId, videoId },
        }),
      );
    });
}

/**
 * 他UI（再生リストデッキ・YouTube標準メニュー等）からの変更を同期するリスナーを登録する
 */
function bindPlaylistSyncListeners(): void {
  if (playlistSyncListenersBound) return;
  playlistSyncListenersBound = true;

  window.addEventListener('ytc-add-to-playlist', (e) => {
    const detail = (e as CustomEvent<{ playlistId?: string; videoId?: string }>).detail;
    if (!detail?.playlistId || !detail.videoId) return;
    if (detail.playlistId !== lastTargetPlaylistId) return;

    addedVideoIds.add(detail.videoId);
    recentLocalMutations.set(detail.videoId, { added: true, at: Date.now() });
    syncAllQuickAddButtonsForVideo(
      detail.videoId,
      true,
      lastTargetPlaylistId,
      lastTargetPlaylistTitle,
    );
  });

  window.addEventListener('ytc-remove-from-playlist', (e) => {
    const detail = (e as CustomEvent<{ playlistId?: string; videoId?: string }>).detail;
    if (!detail?.playlistId || !detail.videoId) return;
    if (detail.playlistId !== lastTargetPlaylistId) return;

    addedVideoIds.delete(detail.videoId);
    addedVideoSetIds.delete(detail.videoId);
    recentLocalMutations.set(detail.videoId, { added: false, at: Date.now() });
    syncAllQuickAddButtonsForVideo(
      detail.videoId,
      false,
      lastTargetPlaylistId,
      lastTargetPlaylistTitle,
    );
  });

  window.addEventListener('ytc-playlist-mutated', (e) => {
    const detail = (e as CustomEvent<{ playlistId?: string } | undefined>).detail;
    if (!lastTargetPlaylistId) return;
    if (detail?.playlistId && detail.playlistId !== lastTargetPlaylistId) return;

    syncTargetPlaylistMembership(lastTargetPlaylistId, latestLookupLoadedCallback, true);
  });
}

/**
 * カード要素から videoId を抽出する
 */
function extractVideoIdFromCard(card: HTMLElement): string | null {
  if (card.dataset.ytcVideoId) {
    return card.dataset.ytcVideoId;
  }
  const shortLink = card.querySelector<HTMLAnchorElement>('a[href*="/shorts/"]');
  if (shortLink) {
    const match = (shortLink.getAttribute('href') ?? '').match(/\/shorts\/([A-Za-z0-9_-]{11})/);
    if (match) {
      return match[1];
    }
  }
  const link = card.querySelector<HTMLAnchorElement>('a[href*="/watch"]');
  if (!link) return null;
  try {
    const url = new URL(link.getAttribute('href') ?? '', location.origin);
    return url.searchParams.get('v');
  } catch {
    return null;
  }
}

/**
 * カード要素からサムネイル外枠要素を取得する
 */
function getThumbnailHost(card: HTMLElement): HTMLElement | null {
  if (card.classList.contains('ytc-sw-card')) {
    return card.querySelector<HTMLElement>('.ytc-sw-thumb');
  }
  if (card.classList.contains('ytc-sff-card')) {
    return card.querySelector<HTMLElement>('.ytc-sff-thumb');
  }
  if (card.classList.contains('ytc-pl-card')) {
    return card.querySelector<HTMLElement>('.ytc-pl-thumb');
  }
  if (isShortsCard(card)) {
    return (
      card.querySelector<HTMLElement>('.ytc-supplement-short-thumb') ??
      card.querySelector<HTMLElement>('.shortsLockupViewModelHostThumbnailContainer') ??
      card.querySelector<HTMLElement>('.shortsLockupViewModelHostThumbnailParentContainer') ??
      card.querySelector<HTMLElement>('yt-thumbnail-view-model') ??
      card.querySelector<HTMLElement>('ytd-thumbnail') ??
      card.querySelector<HTMLElement>('a[href*="/shorts/"]')
    );
  }
  return (
    card.querySelector<HTMLElement>('ytd-thumbnail') ??
    card.querySelector<HTMLElement>('yt-thumbnail-view-model') ??
    card.querySelector<HTMLElement>('a.yt-lockup-view-model__content-image') ??
    card.querySelector<HTMLElement>('a.yt-lockup-view-model-wiz__content-image')
  );
}

/**
 * 再生中のネイティブインラインプレビューを停止する
 */
function terminatePreview(): void {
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
 * ボタンの表示状態（SVG / class / title）を変化時のみ更新する
 */
function syncQuickAddButtonVisual(
  btn: HTMLButtonElement,
  isAdded: boolean,
  playlistId: string,
  playlistTitle: string,
): void {
  const nextState = isAdded ? 'added' : 'idle';
  if (btn.dataset.ytcBtnState !== nextState) {
    btn.dataset.ytcBtnState = nextState;
    btn.classList.toggle('is-added', isAdded);
    btn.innerHTML = isAdded ? CHECK_SVG : PLAYLIST_ADD_SVG;
  }

  const nextTitle = isAdded
    ? `${playlistTitle || '選択中の再生リスト'} 後で見るに追加済み（クリックで解除）`
    : playlistId
      ? `${playlistTitle || playlistId} 後で見るに追加`
      : 'クリックして「後で見る」の再生リストを設定';
  if (btn.title !== nextTitle) {
    btn.title = nextTitle;
  }
}

/**
 * 同一動画IDを持つすべてのクイック登録ボタンの表示状態を同期する
 */
function syncAllQuickAddButtonsForVideo(
  videoId: string,
  isAdded: boolean,
  playlistId: string,
  playlistTitle: string,
): void {
  document.querySelectorAll<HTMLButtonElement>(`.${QUICK_ADD_BTN_CLASS}`).forEach((el) => {
    if (el.dataset.ytcVideoId === videoId) {
      syncQuickAddButtonVisual(el, isAdded, playlistId, playlistTitle);
    }
  });
}

/**
 * 指定動画が現在の「後で見る」対象再生リストに追加済みか判定する
 */
export function isVideoInQuickAddPlaylist(videoId: string): boolean {
  return addedVideoIds.has(videoId);
}

/**
 * 任意のサムネイルコンテナにホームと同じ「後で見る」ボタンを付与・同期する
 */
export function attachQuickAddButton(
  thumbHost: HTMLElement,
  videoId: string,
  settings: ExtensionSettings,
  onLoaded?: () => void,
): void {
  bindPlaylistSyncListeners();
  resetTargetPlaylistState(settings.quickAddPlaylistId, settings.quickAddPlaylistTitle);
  if (settings.quickAddPlaylistEnabled && settings.quickAddPlaylistId) {
    syncTargetPlaylistMembership(settings.quickAddPlaylistId, onLoaded);
  }
  ensureQuickAddButton(thumbHost, videoId, settings);
}

/**
 * 左下の直接登録ボタンを確保・更新する
 */
function ensureQuickAddButton(
  thumbHost: HTMLElement,
  videoId: string,
  settings: ExtensionSettings,
): void {
  let btn = thumbHost.querySelector<HTMLButtonElement>(`:scope > .${QUICK_ADD_BTN_CLASS}`);
  if (!btn) {
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = QUICK_ADD_BTN_CLASS;
    btn.dataset.ytcVideoId = videoId;

    const swallowEvent = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
    };
    btn.addEventListener('pointerdown', swallowEvent);
    btn.addEventListener('mousedown', swallowEvent);
    btn.addEventListener('mouseenter', (e) => {
      e.stopPropagation();
      terminatePreview();
    });
    btn.addEventListener('mouseover', (e) => {
      e.stopPropagation();
      terminatePreview();
    });

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();

      const targetId = btn?.dataset.ytcTargetPlaylistId ?? '';
      const targetTitle = btn?.dataset.ytcTargetPlaylistTitle ?? '';
      const vId = btn?.dataset.ytcVideoId ?? '';
      if (!targetId) {
        openSettingsModal('general');
        return;
      }
      if (!vId || !btn) return;

      if (addedVideoIds.has(vId)) {
        recentLocalMutations.set(vId, { added: false, at: Date.now() });
        addedVideoIds.delete(vId);
        syncAllQuickAddButtonsForVideo(vId, false, targetId, targetTitle);
        dispatchRemoveWithSetVideoId(targetId, vId);
      } else {
        recentLocalMutations.set(vId, { added: true, at: Date.now() });
        addedVideoIds.add(vId);
        syncAllQuickAddButtonsForVideo(vId, true, targetId, targetTitle);
        window.dispatchEvent(
          new CustomEvent('ytc-add-to-playlist', {
            detail: { playlistId: targetId, videoId: vId },
          }),
        );
      }
    });
    thumbHost.appendChild(btn);
  }

  btn.dataset.ytcVideoId = videoId;
  btn.dataset.ytcTargetPlaylistId = settings.quickAddPlaylistId;
  btn.dataset.ytcTargetPlaylistTitle = settings.quickAddPlaylistTitle;

  syncQuickAddButtonVisual(
    btn,
    addedVideoIds.has(videoId),
    settings.quickAddPlaylistId,
    settings.quickAddPlaylistTitle,
  );
}

/**
 * サムネイル拡張機能（左下直接登録ボタン・右〜下 L 字登録ステータスライン）を適用する
 */
export function applyThumbnailEnhancements(
  settings: ExtensionSettings,
  onLookupLoaded?: () => void,
  root: ParentNode = document,
): void {
  if (onLookupLoaded) {
    latestLookupLoadedCallback = onLookupLoaded;
  }
  const isFullDocument = root === document;
  bindPlaylistSyncListeners();
  // 登録先再生リストが切り替わったら追加済みマークをリセットする
  resetTargetPlaylistState(settings.quickAddPlaylistId, settings.quickAddPlaylistTitle);

  if (settings.quickAddPlaylistEnabled && settings.quickAddPlaylistId) {
    syncTargetPlaylistMembership(settings.quickAddPlaylistId, onLookupLoaded);
  }

  // クイック登録ボタン OFF 時はすべて削除
  if (isFullDocument && !settings.quickAddPlaylistEnabled) {
    document.querySelectorAll(`.${QUICK_ADD_BTN_CLASS}`).forEach((el) => el.remove());
  }

  // L 字ライン OFF 時は属性をすべて除去
  if (isFullDocument && !settings.showSubscriptionStatusLine) {
    document
      .querySelectorAll<HTMLElement>('[data-ytc-sub-line]')
      .forEach((el) => delete el.dataset.ytcSubLine);
  }

  const folders = settings.subscriptionFolders.folders;
  const hasAnyFolderChannels = folders.some((f) => f.channelKeys.length > 0);

  if (isFullDocument && !hasAnyFolderChannels) {
    document.querySelectorAll(`.${FOLDER_BADGE_CLASS}`).forEach((el) => el.remove());
  }

  if (
    !settings.quickAddPlaylistEnabled &&
    !settings.showSubscriptionStatusLine &&
    !hasAnyFolderChannels
  ) {
    return;
  }

  const lookup = getCachedSubscribedChannelLookup();
  if ((settings.showSubscriptionStatusLine || hasAnyFolderChannels) && !lookup && !lookupLoadingStarted) {
    lookupLoadingStarted = true;
    void loadSubscribedChannels()
      .then(() => {
        onLookupLoaded?.();
      })
      .catch(() => {
        lookupLoadingStarted = false;
      });
  }

  const folderLookup = hasAnyFolderChannels
    ? getFolderLookup(folders, getCachedSubscribedChannels())
    : null;

  const cards = root.querySelectorAll<HTMLElement>(CARD_SELECTORS);
  cards.forEach((card) => {
    // 入れ子になったショートカード（v2 内の lockup 等）の二重処理を防止する
    if (isShortsCard(card) && card.parentElement?.closest(SHORTS_CARD_SELECTOR)) {
      return;
    }
    // 親カード内の yt-lockup-view-model の二重処理を防止する
    if (
      card.matches('yt-lockup-view-model') &&
      card.parentElement?.closest(
        'ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-playlist-video-renderer',
      )
    ) {
      return;
    }

    const channelInfo =
      folderLookup || settings.showSubscriptionStatusLine ? extractCardChannelInfo(card) : null;

    // 0. フォルダ名バッジ（チャンネル名・メタ情報の末尾に表示）
    if (folderLookup && channelInfo) {
      const metaHost = getMetadataHost(card);
      if (metaHost) {
        const folderInfo = findFolderInfoForCard(channelInfo, folderLookup);
        syncFolderBadge(metaHost, folderInfo);
      }
    }

    const thumbHost = getThumbnailHost(card);
    if (!thumbHost) return;

    // 1. サムネイル左下の直接登録ボタン（ホーム・再生リストデッキ・標準再生リスト等すべて）
    if (settings.quickAddPlaylistEnabled) {
      const videoId = extractVideoIdFromCard(card);
      if (videoId) {
        ensureQuickAddButton(thumbHost, videoId, settings);
      }
    }

    // 2. サムネイル外側の右〜下 L 字ステータスライン
    if (settings.showSubscriptionStatusLine) {
      if (
        (card.classList.contains('ytc-sw-card') || card.classList.contains('ytc-sff-card')) &&
        card.dataset.ytcCheckSub !== 'true'
      ) {
        if (thumbHost.dataset.ytcSubLine !== 'subscribed') {
          thumbHost.dataset.ytcSubLine = 'subscribed';
        }
      } else if (lookup && (lookup.hrefs.size > 0 || lookup.names.size > 0) && channelInfo) {
        const isSub =
          (channelInfo.channelId &&
            lookup.hrefs.has(`/channel/${channelInfo.channelId.toLowerCase()}`)) ||
          (channelInfo.channelUrl &&
            lookup.hrefs.has(normalizeChannelKey(channelInfo.channelUrl))) ||
          isMetaSubscribed(
            {
              channel: channelInfo.channel,
              channelUrl: channelInfo.channelUrl,
            },
            lookup,
          );
        if (channelInfo.channel || channelInfo.channelUrl || channelInfo.channelId) {
          const nextState = isSub ? 'subscribed' : 'unsubscribed';
          if (thumbHost.dataset.ytcSubLine !== nextState) {
            thumbHost.dataset.ytcSubLine = nextState;
          }
        }
      }
    }
  });
}
