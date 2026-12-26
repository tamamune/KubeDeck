import {
  getCachedDescriptionTranslation,
  shouldTranslateToJapanese,
  translateDescriptionToJapanese,
} from '../descriptionTranslator';
import { ExtensionSettings, PlayerSettings } from '../../shared/types';
import { fetchCommentsFromMain } from './playerBridge';
import { getMainVideo, getMoviePlayer, isAdCurrentlyPlaying, PlayerCommentItem } from './types';

interface FloatCommentItem {
  key: string;
  avatarUrl: string;
  authorRaw: string;
  authorUrl: string;
  text: string;
}

const OVERLAY_CLASS = 'ytc-float-comments';
const handleNameCache = new Map<string, string>();
const handleInFlight = new Set<string>();
const MAX_CONCURRENT_HANDLE_FETCH = 3;
let activeHandleFetches = 0;

let currentVideoId = '';
let settingsRef: PlayerSettings | null = null;
let updateSettingsRef: ((patch: Partial<ExtensionSettings>) => void) | null = null;
let overlayEl: HTMLElement | null = null;
let listEl: HTMLElement | null = null;
let itemsEl: HTMLElement | null = null;
let customRenderContainer: HTMLElement | null = null;

/**
 * コメント描画先コンテナを動的に差し替える（Document PiP 起動／終了時に使用）
 * null を渡すと元の通常プレイヤー（#movie_player）へ戻す
 */
export function setFloatCommentsRenderContainer(container: HTMLElement | null): void {
  customRenderContainer = container;
  const host = container ?? getMoviePlayer();
  if (!host || !overlayEl) return;
  try {
    if (!host.contains(overlayEl)) {
      const node =
        overlayEl.ownerDocument !== host.ownerDocument
          ? host.ownerDocument.adoptNode(overlayEl)
          : overlayEl;
      host.appendChild(node);
    }
    applyOverlayStyle();
  } catch {
    // ウィンドウ破棄中などは無視
  }
}
let commentItems: FloatCommentItem[] = [];
let apiCommentItems: FloatCommentItem[] = [];
let fetchedApiVideoId = '';
let apiFetchInFlightVideoId = '';
let apiRetriedVideoId = '';
let apiRetryTimer: number | null = null;
let renderedKeys = new Set<string>();
let isHovered = false;
let isDragging = false;
let hiddenByEnd = false;
let scrollRafId: number | null = null;
let lastFrameTime = 0;
let scrollFloatPos = 0;
let dragOffsetX = 0;
let dragOffsetY = 0;

/**
 * @ハンドル のチャンネル表示名を軽量フェッチで解決する
 */
function resolveHandleDisplayName(handle: string, authorUrl: string, onResolved: (name: string) => void): void {
  const key = handle.toLowerCase();
  const cached = handleNameCache.get(key);
  if (cached) {
    onResolved(cached);
    return;
  }
  if (handleInFlight.has(key) || activeHandleFetches >= MAX_CONCURRENT_HANDLE_FETCH) {
    return;
  }
  const path = authorUrl || `/${handle}`;
  if (!path.startsWith('/')) return;

  handleInFlight.add(key);
  activeHandleFetches++;

  void fetch(path, { credentials: 'include' })
    .then((res) => (res.ok ? res.text() : ''))
    .then((html) => {
      if (!html) return;
      const ogMatch = html.match(/<meta\s+property=["']og:title["']\s+content=["']([^"']+)["']/i);
      const name = ogMatch?.[1]?.trim() || '';
      if (name) {
        const decoded = name
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/&#39;/g, "'");
        handleNameCache.set(key, decoded);
        onResolved(decoded);
      }
    })
    .catch(() => {
      // 解決失敗時は元の @ハンドル のまま表示する
    })
    .finally(() => {
      handleInFlight.delete(key);
      activeHandleFetches = Math.max(0, activeHandleFetches - 1);
    });
}

function buildCommentKey(authorRaw: string, text: string): string {
  return `${authorRaw}::${text.slice(0, 80)}`;
}

/**
 * API 取得コメントと DOM 収集コメントを重複排除して統合する
 */
function mergeComments(
  apiItems: FloatCommentItem[],
  domItems: FloatCommentItem[],
): FloatCommentItem[] {
  const merged: FloatCommentItem[] = [];
  const seen = new Set<string>();
  for (const item of [...apiItems, ...domItems]) {
    if (!item.text || seen.has(item.key)) continue;
    seen.add(item.key);
    merged.push(item);
  }
  return merged;
}

function toFloatCommentItem(item: PlayerCommentItem): FloatCommentItem {
  return {
    key: buildCommentKey(item.authorRaw, item.text),
    avatarUrl: item.avatarUrl,
    authorRaw: item.authorRaw,
    authorUrl: item.authorUrl,
    text: item.text,
  };
}

/**
 * コメント欄 DOM から表示対象コメントを収集する
 */
function collectCommentsFromDom(): FloatCommentItem[] {
  const threads = document.querySelectorAll<HTMLElement>(
    'ytd-comments#comments ytd-comment-thread-renderer, ytd-comment-thread-renderer',
  );
  const items: FloatCommentItem[] = [];
  const seen = new Set<string>();

  threads.forEach((thread) => {
    const node = thread.querySelector<HTMLElement>('ytd-comment-view-model, #comment') ?? thread;
    const textEl =
      node.querySelector<HTMLElement>('#content-text') ??
      node.querySelector<HTMLElement>('yt-attributed-string#content-text, #content yt-attributed-string');
    const text = (textEl?.innerText || textEl?.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) return;

    const authorLink = node.querySelector<HTMLAnchorElement>('#author-text, a.yt-simple-endpoint[href^="/@"]');
    const authorRaw = (authorLink?.textContent || '').trim() || '匿名';
    const authorUrl = authorLink?.getAttribute('href') || '';
    const img = node.querySelector<HTMLImageElement>('#author-thumbnail img');
    const avatarUrl = img?.getAttribute('src') || img?.currentSrc || '';

    const key = buildCommentKey(authorRaw, text);
    if (seen.has(key)) return;
    seen.add(key);

    items.push({
      key,
      avatarUrl,
      authorRaw,
      authorUrl,
      text,
    });
  });

  return items;
}

/**
 * オーバーレイ位置・文字サイズ・表示状態を反映する
 */
function applyOverlayStyle(): void {
  if (!overlayEl || !settingsRef) return;
  const fc = settingsRef.floatComments;

  overlayEl.style.setProperty('--ytc-fc-font-size', `${fc.fontSize}px`);
  overlayEl.dataset.position = fc.position;

  if (fc.position === 'manual') {
    overlayEl.style.left = `${fc.manualX}%`;
    overlayEl.style.top = `${fc.manualY}%`;
    overlayEl.style.right = 'auto';
    overlayEl.style.bottom = 'auto';
    overlayEl.style.height = '100%';
  } else if (fc.position === 'right') {
    overlayEl.style.left = 'auto';
    overlayEl.style.right = '12px';
    overlayEl.style.top = '0';
    overlayEl.style.bottom = '0';
    overlayEl.style.height = 'auto';
  } else {
    overlayEl.style.left = '12px';
    overlayEl.style.right = 'auto';
    overlayEl.style.top = '0';
    overlayEl.style.bottom = '0';
    overlayEl.style.height = 'auto';
  }

  const shouldShow = fc.enabled && !hiddenByEnd && commentItems.length > 0;
  overlayEl.style.display = shouldShow ? 'flex' : 'none';
}

/**
 * ドラッグ配置のポインターイベントをバインドする
 */
function bindDragEvents(el: HTMLElement): void {
  el.addEventListener('pointerdown', (e: PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('.ytc-fc-translate-badge')) return;
    const player = getMoviePlayer();
    if (!player) return;

    const elRect = el.getBoundingClientRect();
    isDragging = true;
    dragOffsetX = e.clientX - elRect.left;
    dragOffsetY = e.clientY - elRect.top;
    el.setPointerCapture(e.pointerId);
    el.classList.add('is-dragging');
  });

  el.addEventListener('pointermove', (e: PointerEvent) => {
    if (!isDragging) return;
    const player = getMoviePlayer();
    if (!player) return;
    const pRect = player.getBoundingClientRect();
    if (pRect.width <= 0 || pRect.height <= 0) return;

    const rawX = ((e.clientX - pRect.left - dragOffsetX) / pRect.width) * 100;
    const rawY = ((e.clientY - pRect.top - dragOffsetY) / pRect.height) * 100;
    const clampedX = Math.min(90, Math.max(0, Math.round(rawX * 10) / 10));
    const clampedY = Math.min(80, Math.max(0, Math.round(rawY * 10) / 10));

    el.style.left = `${clampedX}%`;
    el.style.top = `${clampedY}%`;
    el.style.right = 'auto';
    el.dataset.position = 'manual';
  });

  const finishDrag = (e: PointerEvent): void => {
    if (!isDragging) return;
    isDragging = false;
    el.classList.remove('is-dragging');
    try {
      el.releasePointerCapture(e.pointerId);
    } catch {
      // 無視
    }
    const player = getMoviePlayer();
    if (!player || !settingsRef || !updateSettingsRef) return;
    const pRect = player.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    if (pRect.width <= 0 || pRect.height <= 0) return;

    const manualX = Math.min(90, Math.max(0, Math.round(((eRect.left - pRect.left) / pRect.width) * 1000) / 10));
    const manualY = Math.min(80, Math.max(0, Math.round(((eRect.top - pRect.top) / pRect.height) * 1000) / 10));
    updateSettingsRef({
      player: {
        ...settingsRef,
        floatComments: {
          ...settingsRef.floatComments,
          position: 'manual',
          manualX,
          manualY,
        },
      },
    });
  };

  el.addEventListener('pointerup', finishDrag);
  el.addEventListener('pointercancel', finishDrag);
}

/**
 * オーバーレイ DOM を確保する
 */
function ensureOverlay(): HTMLElement | null {
  const host = customRenderContainer ?? getMoviePlayer();
  if (!host) return null;

  if (overlayEl && overlayEl.isConnected && host.contains(overlayEl)) {
    return overlayEl;
  }

  const wrapper = document.createElement('div');
  wrapper.className = OVERLAY_CLASS;
  bindDragEvents(wrapper);

  const list = document.createElement('div');
  list.className = 'ytc-fc-list';

  // 再生直後は画面内を空にし、コメントを下端から登場させる上スペーサー
  const topSpacer = document.createElement('div');
  topSpacer.className = 'ytc-fc-spacer';

  // コメント本体ラッパー（ここだけホバー・ホイール・ドラッグ・クリックを受信）
  const items = document.createElement('div');
  items.className = 'ytc-fc-items';
  items.addEventListener('mouseenter', () => {
    isHovered = true;
  });
  items.addEventListener('mouseleave', () => {
    isHovered = false;
  });
  items.addEventListener(
    'wheel',
    (e: WheelEvent) => {
      if (!listEl) return;
      e.preventDefault();
      e.stopPropagation();
      const maxScroll = Math.max(0, listEl.scrollHeight - listEl.clientHeight);
      const nextTop = Math.min(maxScroll, Math.max(0, listEl.scrollTop + e.deltaY));
      listEl.scrollTop = nextTop;
      scrollFloatPos = nextTop;
    },
    { passive: false },
  );
  items.addEventListener('click', (e) => {
    e.stopPropagation();
  });

  // 最後のコメントが上端まで抜け切れる下スペーサー
  const bottomSpacer = document.createElement('div');
  bottomSpacer.className = 'ytc-fc-spacer';

  list.append(topSpacer, items, bottomSpacer);
  wrapper.appendChild(list);

  host.appendChild(wrapper);
  overlayEl = wrapper;
  listEl = list;
  itemsEl = items;
  renderedKeys.clear();
  scrollFloatPos = 0;
  return wrapper;
}

/**
 * 1コメント行の DOM を生成する
 */
function createCommentRow(item: FloatCommentItem): HTMLElement {
  const row = document.createElement('div');
  row.className = 'ytc-fc-row';

  const avatar = document.createElement('img');
  avatar.className = 'ytc-fc-avatar';
  avatar.alt = '';
  avatar.loading = 'lazy';
  if (item.avatarUrl) {
    avatar.src = item.avatarUrl;
  }

  const authorSpan = document.createElement('span');
  authorSpan.className = 'ytc-fc-author';
  const cachedHandle = item.authorRaw.startsWith('@')
    ? handleNameCache.get(item.authorRaw.toLowerCase())
    : undefined;
  authorSpan.textContent = cachedHandle ?? item.authorRaw;
  if (item.authorRaw.startsWith('@') && !cachedHandle) {
    resolveHandleDisplayName(item.authorRaw, item.authorUrl, (resolved) => {
      if (authorSpan.isConnected) {
        authorSpan.textContent = resolved;
        authorSpan.title = item.authorRaw;
      }
    });
  }

  const textSpan = document.createElement('div');
  textSpan.className = 'ytc-fc-text';
  textSpan.textContent = item.text;

  const badge = document.createElement('span');
  badge.className = 'ytc-fc-translate-badge';
  badge.style.display = 'none';
  badge.textContent = '🌐';
  badge.title = '翻訳済（クリックで原文／翻訳切替）';

  let showingTranslated = false;
  let translatedText = '';

  const applyTranslation = (tr: string): void => {
    translatedText = tr;
    showingTranslated = true;
    textSpan.textContent = tr;
    badge.style.display = 'inline-flex';
  };

  badge.addEventListener('click', (e) => {
    e.stopPropagation();
    if (!translatedText) return;
    showingTranslated = !showingTranslated;
    textSpan.textContent = showingTranslated ? translatedText : item.text;
    badge.classList.toggle('is-original', !showingTranslated);
  });

  const cachedTr = getCachedDescriptionTranslation(item.text);
  if (cachedTr?.isTranslated) {
    applyTranslation(cachedTr.translatedText);
  } else if (!cachedTr && shouldTranslateToJapanese(item.text)) {
    void translateDescriptionToJapanese(item.text).then((res) => {
      if (res.isTranslated && textSpan.isConnected) {
        applyTranslation(res.translatedText);
      }
    });
  }

  const head = document.createElement('div');
  head.className = 'ytc-fc-row-head';
  head.append(avatar, authorSpan, badge);

  row.append(head, textSpan);
  return row;
}

/**
 * 未描画のコメントを追加描画する
 */
function syncCommentRows(): void {
  if (!itemsEl) return;
  for (const item of commentItems) {
    if (renderedKeys.has(item.key)) continue;
    renderedKeys.add(item.key);
    itemsEl.appendChild(createCommentRow(item));
  }
}

/**
 * 自動スクロールループ
 */
function startScrollLoop(): void {
  if (scrollRafId !== null) return;
  lastFrameTime = performance.now();

  const step = (now: number): void => {
    scrollRafId = requestAnimationFrame(step);
    const dt = Math.min(0.1, Math.max(0, (now - lastFrameTime) / 1000));
    lastFrameTime = now;

    if (!settingsRef || !settingsRef.floatComments.enabled || hiddenByEnd) return;
    if (!listEl || !overlayEl || overlayEl.style.display === 'none') return;
    if (isHovered && itemsEl && !itemsEl.matches(':hover')) {
      isHovered = false;
    }
    if (isHovered || isDragging || isAdCurrentlyPlaying()) return;

    const video = getMainVideo();
    if (!video || video.paused || video.ended) return;

    const speed = settingsRef.floatComments.scrollSpeed;
    if (speed <= 0) return;

    const maxScroll = listEl.scrollHeight - listEl.clientHeight;
    if (maxScroll <= 0) return;

    // 1倍速 = 毎秒 28px
    scrollFloatPos += dt * speed * 28;
    if (scrollFloatPos >= maxScroll) {
      if (settingsRef.floatComments.endBehavior === 'loop') {
        scrollFloatPos = 0;
      } else {
        hiddenByEnd = true;
        overlayEl.style.display = 'none';
        return;
      }
    }
    listEl.scrollTop = scrollFloatPos;
  };

  scrollRafId = requestAnimationFrame(step);
}

function stopScrollLoop(): void {
  if (scrollRafId !== null) {
    cancelAnimationFrame(scrollRafId);
    scrollRafId = null;
  }
}

function clearApiRetryTimer(): void {
  if (apiRetryTimer !== null) {
    window.clearTimeout(apiRetryTimer);
    apiRetryTimer = null;
  }
}

/**
 * MAIN ワールド経由で対象動画のコメントを非同期取得する
 */
function requestApiComments(videoId: string): void {
  if (!videoId || fetchedApiVideoId === videoId || apiFetchInFlightVideoId === videoId) {
    return;
  }
  apiFetchInFlightVideoId = videoId;

  void fetchCommentsFromMain(videoId).then((rawItems) => {
    if (apiFetchInFlightVideoId === videoId) {
      apiFetchInFlightVideoId = '';
    }
    if (currentVideoId !== videoId) return;

    fetchedApiVideoId = videoId;
    if (rawItems.length > 0) {
      apiCommentItems = rawItems.map(toFloatCommentItem);
      const domItems = collectCommentsFromDom();
      commentItems = mergeComments(apiCommentItems, domItems);
      syncCommentRows();
      applyOverlayStyle();
      startScrollLoop();
      return;
    }

    // 初回取得も DOM も 0 件だった場合、1回だけ 2 秒後にリトライする
    const domItems = collectCommentsFromDom();
    if (domItems.length === 0 && apiRetriedVideoId !== videoId) {
      apiRetriedVideoId = videoId;
      clearApiRetryTimer();
      apiRetryTimer = window.setTimeout(() => {
        apiRetryTimer = null;
        if (currentVideoId !== videoId || !settingsRef?.floatComments.enabled) return;
        fetchedApiVideoId = '';
        requestApiComments(videoId);
      }, 600);
    }
  });
}

/**
 * 透明フロートコメントを更新する
 */
export function updateFloatComments(
  videoId: string,
  playerSettings: PlayerSettings,
  updateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  settingsRef = playerSettings;
  updateSettingsRef = updateSettings;

  if (!videoId) {
    resetFloatComments();
    return;
  }

  if (videoId !== currentVideoId) {
    clearApiRetryTimer();
    currentVideoId = videoId;
    commentItems = [];
    apiCommentItems = [];
    fetchedApiVideoId = '';
    apiFetchInFlightVideoId = '';
    apiRetriedVideoId = '';
    renderedKeys.clear();
    hiddenByEnd = false;
    scrollFloatPos = 0;
    if (itemsEl) itemsEl.textContent = '';
    if (listEl) listEl.scrollTop = 0;
  }

  const el = ensureOverlay();
  if (!el) return;

  if (!playerSettings.floatComments.enabled) {
    el.style.display = 'none';
    stopScrollLoop();
    return;
  }

  const domItems = collectCommentsFromDom();
  commentItems = mergeComments(apiCommentItems, domItems);
  syncCommentRows();
  applyOverlayStyle();
  startScrollLoop();
  requestApiComments(videoId);
}

/**
 * クイック設定スライダー操作時に文字サイズ・スクロール速度を即時反映する
 */
export function applyFloatCommentsLiveConfig(
  patch: Partial<Pick<PlayerSettings['floatComments'], 'fontSize' | 'scrollSpeed'>>,
): void {
  if (!settingsRef) return;
  settingsRef = {
    ...settingsRef,
    floatComments: {
      ...settingsRef.floatComments,
      ...patch,
    },
  };
  if (patch.fontSize !== undefined) {
    applyOverlayStyle();
  }
  if (patch.scrollSpeed !== undefined && patch.scrollSpeed > 0 && overlayEl) {
    if (itemsEl && !itemsEl.matches(':hover')) {
      isHovered = false;
    }
    startScrollLoop();
  }
}

export function resetFloatComments(): void {
  stopScrollLoop();
  clearApiRetryTimer();
  currentVideoId = '';
  commentItems = [];
  apiCommentItems = [];
  fetchedApiVideoId = '';
  apiFetchInFlightVideoId = '';
  apiRetriedVideoId = '';
  renderedKeys.clear();
  hiddenByEnd = false;
  scrollFloatPos = 0;
  isHovered = false;
  isDragging = false;
  if (overlayEl) {
    overlayEl.remove();
    overlayEl = null;
    listEl = null;
    itemsEl = null;
  }
}
