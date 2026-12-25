import {
  DigestQueuePreset,
  ExtensionSettings,
  SubscriptionFolder,
} from '../shared/types';
import { getCurrentWatchVideoId, getMainVideo } from './player/types';
import { fetchSubscriptionFeedVideos, SubscriptionVideoItem } from './subscriptionsFetcher';

export const ACTIVE_DIGEST_QUEUE_KEY = 'ytc_active_digest_queue';

/** 消化キュー内の1動画 */
export interface DigestQueueVideoItem {
  videoId: string;
  title: string;
  channelName: string;
  thumbnailUrl: string;
  watchUrl: string;
  durationText: string;
  publishedText: string;
  completed: boolean;
}

/** アクティブな消化キュー（仮プレイリスト） */
export interface ActiveDigestQueue {
  presetId: string;
  title: string;
  items: DigestQueueVideoItem[];
  activeIndex: number;
  updatedAt: number;
}

let cachedQueue: ActiveDigestQueue | null = null;
let loadedOnce = false;
let endedListenerVideo: HTMLVideoElement | null = null;
const queueListeners = new Set<(queue: ActiveDigestQueue | null) => void>();

function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

function normalizeKey(raw: string): string {
  return raw.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
}

function notifyListeners(): void {
  for (const cb of queueListeners) {
    cb(cachedQueue);
  }
}

/**
 * 画面右上に簡易トースト通知を表示する
 */
export function showDigestToast(message: string, durationMs = 3200): void {
  const existing = document.querySelector('.ytc-digest-toast');
  existing?.remove();

  const toast = document.createElement('div');
  toast.className = 'ytc-digest-toast';
  toast.textContent = message;
  document.body.appendChild(toast);

  window.setTimeout(() => {
    toast.remove();
  }, durationMs);
}

/**
 * 消化キューをストレージから読み込む
 */
export async function loadActiveDigestQueue(): Promise<ActiveDigestQueue | null> {
  try {
    if (hasChromeStorage()) {
      const data = await chrome.storage.local.get(ACTIVE_DIGEST_QUEUE_KEY);
      const raw = data[ACTIVE_DIGEST_QUEUE_KEY] as ActiveDigestQueue | undefined;
      cachedQueue = raw && Array.isArray(raw.items) && raw.items.length > 0 ? raw : null;
    } else {
      const json = localStorage.getItem(ACTIVE_DIGEST_QUEUE_KEY);
      const raw = json ? (JSON.parse(json) as ActiveDigestQueue) : null;
      cachedQueue = raw && Array.isArray(raw.items) && raw.items.length > 0 ? raw : null;
    }
  } catch {
    cachedQueue = null;
  }
  loadedOnce = true;
  notifyListeners();
  return cachedQueue;
}

/**
 * キャッシュ済みの消化キューを同期的に取得する
 */
export function getActiveDigestQueueSync(): ActiveDigestQueue | null {
  if (!loadedOnce) {
    void loadActiveDigestQueue();
  }
  return cachedQueue;
}

/**
 * 消化キュー変更を購読する
 */
export function subscribeActiveDigestQueue(
  cb: (queue: ActiveDigestQueue | null) => void,
): () => void {
  queueListeners.add(cb);
  return () => {
    queueListeners.delete(cb);
  };
}

/**
 * 消化キューを保存する
 */
async function saveActiveDigestQueue(queue: ActiveDigestQueue | null): Promise<void> {
  cachedQueue = queue && queue.items.length > 0 ? queue : null;
  loadedOnce = true;
  try {
    if (hasChromeStorage()) {
      if (cachedQueue) {
        await chrome.storage.local.set({ [ACTIVE_DIGEST_QUEUE_KEY]: cachedQueue });
      } else {
        await chrome.storage.local.remove(ACTIVE_DIGEST_QUEUE_KEY);
      }
    } else if (cachedQueue) {
      localStorage.setItem(ACTIVE_DIGEST_QUEUE_KEY, JSON.stringify(cachedQueue));
    } else {
      localStorage.removeItem(ACTIVE_DIGEST_QUEUE_KEY);
    }
  } catch {
    // 無視
  }
  notifyListeners();
}

/**
 * 消化キューをクリアする
 */
export async function clearActiveDigestQueue(): Promise<void> {
  await saveActiveDigestQueue(null);
}

/**
 * 指定動画を消化キューから削除する
 */
export async function removeDigestQueueItem(videoId: string): Promise<void> {
  const queue = await loadActiveDigestQueue();
  if (!queue) return;
  const nextItems = queue.items.filter((item) => item.videoId !== videoId);
  if (nextItems.length === 0) {
    await saveActiveDigestQueue(null);
    return;
  }
  await saveActiveDigestQueue({
    ...queue,
    items: nextItems,
    activeIndex: Math.min(queue.activeIndex, nextItems.length - 1),
    updatedAt: Date.now(),
  });
}

/**
 * 指定動画を視聴完了としてマークする
 */
export async function markDigestQueueVideoCompleted(videoId: string): Promise<void> {
  const queue = cachedQueue ?? (await loadActiveDigestQueue());
  if (!queue) return;
  let changed = false;
  const nextItems = queue.items.map((item) => {
    if (item.videoId === videoId && !item.completed) {
      changed = true;
      return { ...item, completed: true };
    }
    return item;
  });
  if (!changed) return;
  await saveActiveDigestQueue({
    ...queue,
    items: nextItems,
    updatedAt: Date.now(),
  });
}

/**
 * 消化キューの末尾に1本追加する（おまかせ再生等から利用）
 */
export async function appendVideoToDigestQueue(item: {
  videoId: string;
  title: string;
  channelName: string;
  thumbnailUrl: string;
  watchUrl: string;
  durationText: string;
  publishedText: string;
}): Promise<void> {
  const queue = cachedQueue ?? (await loadActiveDigestQueue());
  const nextItem: DigestQueueVideoItem = {
    ...item,
    completed: false,
  };
  if (!queue) {
    await saveActiveDigestQueue({
      presetId: 'manual',
      title: '一時再生キュー',
      items: [nextItem],
      activeIndex: 0,
      updatedAt: Date.now(),
    });
    showDigestToast(`「${item.title}」をDeckキューに追加しました`);
    return;
  }
  if (queue.items.some((x) => x.videoId === item.videoId)) {
    showDigestToast('この動画はすでにDeckキューに含まれています');
    return;
  }
  await saveActiveDigestQueue({
    ...queue,
    items: [...queue.items, nextItem],
    updatedAt: Date.now(),
  });
  showDigestToast(`「${item.title}」をDeckキューに追加しました`);
}

/**
 * 指定フォルダ（および子孫フォルダ）のチャンネルキー集合とフォルダ順マップを構築する
 */
function buildFolderChannelSets(
  allFolders: SubscriptionFolder[],
  folderIds: string[],
): { channelKeys: Set<string>; folderOrderIndex: Map<string, number> } {
  const channelKeys = new Set<string>();
  const folderOrderIndex = new Map<string, number>();

  if (folderIds.length === 0) {
    return { channelKeys, folderOrderIndex };
  }

  const byParent = new Map<string | null, SubscriptionFolder[]>();
  for (const f of allFolders) {
    const p = f.parentId ?? null;
    const arr = byParent.get(p) ?? [];
    arr.push(f);
    byParent.set(p, arr);
  }

  const collectRecursive = (folderId: string, orderIdx: number) => {
    const folder = allFolders.find((f) => f.id === folderId);
    if (!folder) return;
    for (const rawKey of folder.channelKeys) {
      const k = normalizeKey(rawKey);
      channelKeys.add(k);
      if (!folderOrderIndex.has(k)) {
        folderOrderIndex.set(k, orderIdx);
      }
    }
    const children = byParent.get(folderId) ?? [];
    for (const child of children) {
      collectRecursive(child.id, orderIdx);
    }
  };

  folderIds.forEach((fid, idx) => collectRecursive(fid, idx));
  return { channelKeys, folderOrderIndex };
}

/**
 * 配列をフィッシャー–イェーツ法でシャッフルする
 */
function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

/**
 * 動画アイテムが対象フォルダ集合に所属するかどうか判定する
 */
function matchesFolderSet(
  video: SubscriptionVideoItem,
  folderChannelKeys: Set<string>,
): { matched: boolean; matchedKey: string } {
  if (folderChannelKeys.size === 0) return { matched: true, matchedKey: '' };
  const candidates = [
    video.channelId ? normalizeKey(`/channel/${video.channelId}`) : '',
    video.channelId ? normalizeKey(video.channelId) : '',
    video.channelUrl ? normalizeKey(video.channelUrl) : '',
  ].filter(Boolean);
  for (const c of candidates) {
    if (folderChannelKeys.has(c)) {
      return { matched: true, matchedKey: c };
    }
  }
  return { matched: false, matchedKey: '' };
}

/**
 * プリセットを実行して一時キューを生成し、1本目の再生を開始する
 */
export async function runDigestQueuePreset(
  preset: DigestQueuePreset,
  settings: ExtensionSettings,
): Promise<boolean> {
  showDigestToast(`「${preset.name}」のキューを作成しています...`, 4000);
  try {
    const videos = await fetchSubscriptionFeedVideos(false);
    const { channelKeys, folderOrderIndex } = buildFolderChannelSets(
      settings.subscriptionFolders.folders,
      preset.folderIds,
    );
    const maxAgeSec = preset.publishedWithinHours * 3600;

    let matched = videos
      .map((video) => {
        const res = matchesFolderSet(video, channelKeys);
        return { video, ...res };
      })
      .filter(({ video, matched: isMatch }) => {
        if (!isMatch) return false;
        if (video.isLive || video.isUpcoming) return false;
        if (preset.excludeShorts && video.isShort) return false;
        if (video.ageSeconds > maxAgeSec) return false;
        if (preset.unwatchedOnly && typeof video.watchedPercent === 'number' && video.watchedPercent >= 20) {
          return false;
        }
        return true;
      });

    if (matched.length === 0) {
      showDigestToast(`「${preset.name}」に該当する動画がありませんでした`);
      return false;
    }

    if (preset.sortOrder === 'newest') {
      matched.sort((a, b) => a.video.ageSeconds - b.video.ageSeconds);
    } else if (preset.sortOrder === 'oldest') {
      matched.sort((a, b) => b.video.ageSeconds - a.video.ageSeconds);
    } else if (preset.sortOrder === 'folderOrder') {
      matched.sort((a, b) => {
        const ia = folderOrderIndex.get(a.matchedKey) ?? 9999;
        const ib = folderOrderIndex.get(b.matchedKey) ?? 9999;
        if (ia !== ib) return ia - ib;
        return a.video.ageSeconds - b.video.ageSeconds;
      });
    } else {
      matched = shuffleArray(matched);
    }

    const picked = matched.slice(0, preset.maxItems).map((m) => ({
      videoId: m.video.videoId,
      title: m.video.title,
      channelName: m.video.channelName,
      thumbnailUrl: m.video.thumbnailUrl,
      watchUrl: m.video.watchUrl,
      durationText: m.video.durationText,
      publishedText: m.video.publishedText,
      completed: false,
    }));

    const queue: ActiveDigestQueue = {
      presetId: preset.id,
      title: preset.name,
      items: picked,
      activeIndex: 0,
      updatedAt: Date.now(),
    };
    await saveActiveDigestQueue(queue);

    const first = picked[0];
    location.href = `/watch?v=${encodeURIComponent(first.videoId)}&ytc_queue=1`;
    return true;
  } catch (err) {
    showDigestToast(err instanceof Error ? err.message : 'キューの作成に失敗しました');
    return false;
  }
}

function handleVideoEnded(): void {
  const videoId = getCurrentWatchVideoId();
  if (!videoId || !cachedQueue) return;

  const idx = cachedQueue.items.findIndex((item) => item.videoId === videoId);
  if (idx < 0) return;

  void markDigestQueueVideoCompleted(videoId).then(async () => {
    const latest = cachedQueue;
    if (!latest) return;
    const nextItem = latest.items.find((item, i) => i > idx && !item.completed);
    if (!nextItem) {
      showDigestToast(`「${latest.title}」の消化キューをすべて視聴しました`);
      return;
    }
    const nextIdx = latest.items.indexOf(nextItem);
    await saveActiveDigestQueue({
      ...latest,
      activeIndex: nextIdx,
      updatedAt: Date.now(),
    });
    showDigestToast(`次の動画へ移動します: ${nextItem.title}`, 2000);
    location.href = `/watch?v=${encodeURIComponent(nextItem.videoId)}&ytc_queue=1`;
  });
}

/**
 * 視聴ページ上で一時キュー再生中の自動遷移＆完了チェックを監視する
 */
export function applyDigestQueuePlaybackMonitor(): void {
  const videoId = getCurrentWatchVideoId();
  if (!videoId) return;

  if (!loadedOnce) {
    void loadActiveDigestQueue();
  }

  const video = getMainVideo();
  if (!video) return;

  if (endedListenerVideo !== video) {
    if (endedListenerVideo) {
      endedListenerVideo.removeEventListener('ended', handleVideoEnded);
    }
    endedListenerVideo = video;
    video.addEventListener('ended', handleVideoEnded);
  }
}
