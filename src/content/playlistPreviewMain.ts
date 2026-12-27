import { initMusicPreviewMain } from './music/musicPreviewMain';
import { initPlayerMainBridge } from './player/playerMainBridge';

const PREVIEW_DELAY_MS = 350;

interface YtPlaylistRendererElement extends HTMLElement {
  data?: YtPlaylistVideoData;
  __data?: {
    data?: YtPlaylistVideoData;
  };
}

interface YtPlaylistVideoData {
  videoId?: string;
  navigationEndpoint?: Record<string, unknown>;
  inlinePlaybackEndpoint?: Record<string, unknown>;
  thumbnailOverlays?: unknown[];
  title?: {
    simpleText?: string;
    runs?: Array<{ text?: string }>;
    accessibility?: {
      accessibilityData?: {
        label?: string;
      };
    };
  };
}

interface VideoPreviewData {
  inlinePlaybackEndpoint: Record<string, unknown>;
  navigationEndpoint: Record<string, unknown>;
  thumbnailOverlays?: unknown[];
  accessibilityText: string;
}

let hoverTimer: number | null = null;
let activeRenderer: HTMLElement | null = null;
let rafScheduled = false;
const failedVideoIds = new Set<string>();

/**
 * YouTube 本体の yt-action カスタムイベントを発火する
 */
function dispatchYtAction(
  target: EventTarget,
  actionName: string,
  args: unknown,
  optionalAction: boolean,
): void {
  const event = new CustomEvent('yt-action', {
    bubbles: true,
    cancelable: false,
    composed: true,
    detail: {
      actionName,
      optionalAction,
      args,
      returnValue: [],
    },
  });
  target.dispatchEvent(event);
}

/**
 * ホバー遅延タイマーをキャンセルする
 */
function clearHoverTimer(): void {
  if (hoverTimer !== null) {
    window.clearTimeout(hoverTimer);
    hoverTimer = null;
  }
}

/**
 * サムネイルのリンクから動画ID・プレイリストID・インデックスを抽出する
 */
function parseThumbnailUrl(href: string): {
  videoId: string | null;
  playlistId: string | null;
  index: number | null;
  relativeUrl: string;
} {
  try {
    const url = new URL(href, location.origin);
    const videoId = url.searchParams.get('v');
    const playlistId = url.searchParams.get('list');
    const rawIndex = url.searchParams.get('index');
    const parsedIndex = rawIndex !== null ? Number(rawIndex) : NaN;
    return {
      videoId,
      playlistId,
      index: Number.isFinite(parsedIndex) ? parsedIndex : null,
      relativeUrl: `${url.pathname}${url.search}`,
    };
  } catch {
    return {
      videoId: null,
      playlistId: null,
      index: null,
      relativeUrl: href,
    };
  }
}

/**
 * ytd-playlist-video-renderer からネイティブプレビュー用のデータ構造を構築する
 */
function buildVideoPreviewData(
  renderer: YtPlaylistRendererElement,
  thumbnail: HTMLElement,
): { videoId: string; videoPreviewData: VideoPreviewData } | null {
  const data = renderer.data ?? renderer.__data?.data;
  const anchor = thumbnail.querySelector<HTMLAnchorElement>('a#thumbnail');
  const parsed = anchor?.href ? parseThumbnailUrl(anchor.href) : null;
  const videoId = data?.videoId ?? parsed?.videoId ?? null;
  if (!videoId) return null;

  let navigationEndpoint = data?.navigationEndpoint;
  if (!navigationEndpoint) {
    const watchEndpoint: Record<string, unknown> = { videoId };
    if (parsed?.playlistId) {
      watchEndpoint.playlistId = parsed.playlistId;
    }
    if (parsed?.index !== null && parsed?.index !== undefined) {
      watchEndpoint.index = parsed.index;
    }
    navigationEndpoint = {
      commandMetadata: {
        webCommandMetadata: {
          url: parsed?.relativeUrl ?? `/watch?v=${encodeURIComponent(videoId)}`,
          webPageType: 'WEB_PAGE_TYPE_WATCH',
          rootVe: 3832,
        },
      },
      watchEndpoint,
    };
  }

  const inlinePlaybackEndpoint =
    data?.inlinePlaybackEndpoint ?? {
      commandMetadata: {
        webCommandMetadata: {
          url: `/watch?v=${encodeURIComponent(videoId)}&pp=YAHIAQGoAwGqBQY%3D`,
          webPageType: 'WEB_PAGE_TYPE_WATCH',
          rootVe: 3832,
        },
      },
      watchEndpoint: {
        videoId,
        playerParams: 'YAHIAQGoAwGqBQY%3D',
        playerExtraUrlParams: [{ key: 'inline', value: '1' }],
      },
    };

  const accessibilityText =
    data?.title?.accessibility?.accessibilityData?.label ??
    data?.title?.simpleText ??
    data?.title?.runs?.map((r) => r.text ?? '').join('') ??
    '';

  const thumbnailOverlays = Array.isArray(data?.thumbnailOverlays)
    ? data.thumbnailOverlays
    : undefined;

  return {
    videoId,
    videoPreviewData: {
      inlinePlaybackEndpoint,
      navigationEndpoint,
      thumbnailOverlays,
      accessibilityText,
    },
  };
}

/**
 * カスタム再生リストカード（.ytc-pl-card）からネイティブプレビュー用データを構築する
 */
function buildCustomCardPreviewData(
  card: HTMLElement,
): { videoId: string; videoPreviewData: VideoPreviewData } | null {
  const videoId = card.dataset.ytcVideoId ?? null;
  if (!videoId) return null;

  const playlistId = card.dataset.ytcPlaylistId;
  const rawIndex = card.dataset.ytcVideoIndex;
  const parsedIndex = rawIndex !== undefined ? Number(rawIndex) : NaN;
  const title = card.dataset.ytcVideoTitle ?? '';

  const anchor = card.querySelector<HTMLAnchorElement>('.ytc-pl-thumb, .ytc-sw-thumb, .ytc-sff-thumb');
  const relativeUrl = anchor?.href
    ? (() => {
        try {
          const url = new URL(anchor.href, location.origin);
          return `${url.pathname}${url.search}`;
        } catch {
          return `/watch?v=${encodeURIComponent(videoId)}`;
        }
      })()
    : `/watch?v=${encodeURIComponent(videoId)}`;

  const watchEndpoint: Record<string, unknown> = { videoId };
  if (playlistId) {
    watchEndpoint.playlistId = playlistId;
  }
  if (Number.isFinite(parsedIndex)) {
    watchEndpoint.index = parsedIndex;
  }

  return {
    videoId,
    videoPreviewData: {
      inlinePlaybackEndpoint: {
        commandMetadata: {
          webCommandMetadata: {
            url: `/watch?v=${encodeURIComponent(videoId)}&pp=YAHIAQGoAwGqBQY%3D`,
            webPageType: 'WEB_PAGE_TYPE_WATCH',
            rootVe: 3832,
          },
        },
        watchEndpoint: {
          videoId,
          playerParams: 'YAHIAQGoAwGqBQY%3D',
          playerExtraUrlParams: [{ key: 'inline', value: '1' }],
        },
      },
      navigationEndpoint: {
        commandMetadata: {
          webCommandMetadata: {
            url: relativeUrl,
            webPageType: 'WEB_PAGE_TYPE_WATCH',
            rootVe: 3832,
          },
        },
        watchEndpoint,
      },
      accessibilityText: title,
    },
  };
}

/**
 * YouTube ネイティブのインラインプレビューを起動する
 */
function openNativePreview(
  renderer: HTMLElement,
  thumbnail: HTMLElement,
  built: { videoId: string; videoPreviewData: VideoPreviewData } | null,
): void {
  if (document.documentElement.dataset.ytcDummyThumbnails === 'true') return;
  if (!built) return;
  const { videoId, videoPreviewData } = built;

  if (failedVideoIds.has(videoId)) return;

  activeRenderer = renderer;
  dispatchYtAction(
    renderer,
    'yt-open-video-preview-action',
    [
      {
        mediaRenderer: renderer,
        thumbnail,
        videoPreviewData,
        showPlayerControls: true,
        isAutoplay: false,
        roundedCornersSize: 2,
        onPlaybackResult: (result: number) => {
          if (result === 1) {
            failedVideoIds.add(videoId);
          }
        },
      },
    ],
    true,
  );
}

/**
 * 起動中のネイティブインラインプレビューを終了する
 */
function terminateNativePreview(target?: HTMLElement | null): void {
  clearHoverTimer();
  const host = target ?? activeRenderer ?? document.querySelector<HTMLElement>('ytd-app');
  activeRenderer = null;
  if (host) {
    dispatchYtAction(host, 'yt-terminate-video-preview-action', null, false);
  }
}

/**
 * カード要素へネイティブプレビューのホバーイベントをバインドする
 */
function bindCardEvents(
  card: HTMLElement,
  thumbnail: HTMLElement,
  getData: () => { videoId: string; videoPreviewData: VideoPreviewData } | null,
): void {
  card.dataset.ytcNativePreviewBound = 'true';

  thumbnail.addEventListener('mouseenter', (e) => {
    if ((e.target as Element | null)?.closest('.ytc-quick-pl-btn')) {
      clearHoverTimer();
      return;
    }
    clearHoverTimer();
    hoverTimer = window.setTimeout(() => {
      hoverTimer = null;
      if (!card.isConnected || !thumbnail.isConnected) return;
      if (thumbnail.querySelector('.ytc-quick-pl-btn:hover')) return;
      openNativePreview(card, thumbnail, getData());
    }, PREVIEW_DELAY_MS);
  });

  thumbnail.addEventListener('mousedown', () => {
    terminateNativePreview(card);
  });

  card.addEventListener('mouseleave', (e) => {
    if (
      e.relatedTarget instanceof Element &&
      e.relatedTarget.closest(
        '[data-ytd-video-preview-hit-box], ytd-video-preview, ytd-video-preview-loader, #video-preview',
      ) !== null
    ) {
      return;
    }
    terminateNativePreview(card);
  });
}

/**
 * 再生リスト内（標準ページ・カスタム再生リスト画面）の動画カードへネイティブプレビューをバインドする
 */
function bindPlaylistThumbnails(): void {
  const renderers = document.querySelectorAll<YtPlaylistRendererElement>(
    'ytd-browse[page-subtype="playlist"] ytd-playlist-video-renderer:not([data-ytc-native-preview-bound="true"])',
  );
  renderers.forEach((renderer) => {
    const thumbnail = renderer.querySelector<HTMLElement>('ytd-thumbnail');
    if (!thumbnail) return;
    bindCardEvents(renderer, thumbnail, () => buildVideoPreviewData(renderer, thumbnail));
  });

  const customCards = document.querySelectorAll<HTMLElement>(
    '#ytc-custom-page .ytc-pl-card:not([data-ytc-native-preview-bound="true"])',
  );
  customCards.forEach((card) => {
    const thumbnail = card.querySelector<HTMLElement>('.ytc-pl-thumb');
    if (!thumbnail) return;
    bindCardEvents(card, thumbnail, () => buildCustomCardPreviewData(card));
  });

  const subWeeklyCards = document.querySelectorAll<HTMLElement>(
    '#ytc-sub-weekly-view .ytc-sw-card:not([data-ytc-native-preview-bound="true"])',
  );
  subWeeklyCards.forEach((card) => {
    const thumbnail = card.querySelector<HTMLElement>('.ytc-sw-thumb');
    if (!thumbnail) return;
    bindCardEvents(card, thumbnail, () => buildCustomCardPreviewData(card));
  });

  const folderFeedCards = document.querySelectorAll<HTMLElement>(
    '#ytc-sub-folder-feed-page .ytc-sff-card:not([data-ytc-native-preview-bound="true"])',
  );
  folderFeedCards.forEach((card) => {
    const thumbnail = card.querySelector<HTMLElement>('.ytc-sff-thumb');
    if (!thumbnail) return;
    bindCardEvents(card, thumbnail, () => buildCustomCardPreviewData(card));
  });
}

/**
 * requestAnimationFrame で間引きながら未バインドのサムネイルを走査する
 */
function scheduleBind(): void {
  if (rafScheduled) return;
  rafScheduled = true;
  requestAnimationFrame(() => {
    rafScheduled = false;
    bindPlaylistThumbnails();
  });
}

/**
 * YouTube 本体の yt-service-request を発火して API 操作を実行する
 */
async function dispatchServiceRequest(endpoint: Record<string, unknown>): Promise<void> {
  const target = document.querySelector<HTMLElement>('ytd-app') ?? document.body;
  if (!target) return;

  const detail = {
    actionName: 'yt-service-request',
    optionalAction: false,
    args: [target, endpoint],
    returnValue: [] as Array<{ ajaxPromise?: Promise<unknown> }>,
  };

  target.dispatchEvent(
    new CustomEvent('yt-action', {
      bubbles: true,
      cancelable: false,
      composed: true,
      detail,
    }),
  );

  const ajaxPromise = detail.returnValue[0]?.ajaxPromise;
  if (ajaxPromise) {
    await ajaxPromise;
  }
}

let mutateNotifyTimer: number | null = null;

/**
 * 再生リスト変更完了通知をデバウンスして ISOLATED ワールドへ送る
 */
function notifyPlaylistMutated(detail?: { playlistId?: string; videoId?: string }): void {
  if (mutateNotifyTimer !== null) {
    window.clearTimeout(mutateNotifyTimer);
  }
  mutateNotifyTimer = window.setTimeout(() => {
    mutateNotifyTimer = null;
    window.dispatchEvent(new CustomEvent('ytc-playlist-mutated', { detail }));
  }, 800);
}

/**
 * 再生リスト操作（保存先ポップアップ起動・削除・変更完了検知）のブリッジを登録する
 */
function bindPlaylistActionBridge(): void {
  window.addEventListener('ytc-add-to-playlist', (e) => {
    const customEvent = e as CustomEvent<{
      playlistId?: string;
      videoId?: string;
    }>;
    const { playlistId, videoId } = customEvent.detail ?? {};
    if (!playlistId || !videoId) return;

    void dispatchServiceRequest({
      commandMetadata: {
        webCommandMetadata: {
          sendPost: true,
          apiUrl: '/youtubei/v1/browse/edit_playlist',
        },
      },
      playlistEditEndpoint: {
        playlistId,
        actions: [{ action: 'ACTION_ADD_VIDEO', addedVideoId: videoId }],
      },
    })
      .then(() => {
        notifyPlaylistMutated({ playlistId, videoId });
      })
      .catch(() => {
        notifyPlaylistMutated({ playlistId, videoId });
      });
  });

  window.addEventListener('ytc-remove-from-playlist', (e) => {
    const customEvent = e as CustomEvent<{
      playlistId?: string;
      videoId?: string;
      setVideoId?: string;
    }>;
    const { playlistId, videoId, setVideoId } = customEvent.detail ?? {};
    if (!playlistId || !videoId) return;

    const action = setVideoId
      ? { action: 'ACTION_REMOVE_VIDEO', setVideoId }
      : { action: 'ACTION_REMOVE_VIDEO_BY_VIDEO_ID', removedVideoId: videoId };

    void dispatchServiceRequest({
      commandMetadata: {
        webCommandMetadata: {
          sendPost: true,
          apiUrl: '/youtubei/v1/browse/edit_playlist',
        },
      },
      playlistEditEndpoint: {
        playlistId,
        actions: [action],
      },
    })
      .then(() => {
        notifyPlaylistMutated({ playlistId, videoId });
      })
      .catch(() => {
        notifyPlaylistMutated({ playlistId, videoId });
      });
  });

  window.addEventListener('ytc-move-in-playlist', (e) => {
    const customEvent = e as CustomEvent<{
      playlistId?: string;
      videoId?: string;
      setVideoId?: string;
      predecessorSetVideoId?: string;
    }>;
    const { playlistId, videoId, setVideoId, predecessorSetVideoId } = customEvent.detail ?? {};
    if (!playlistId || !setVideoId) return;

    const action: Record<string, string> = {
      action: 'ACTION_MOVE_VIDEO_AFTER',
      setVideoId,
    };
    if (predecessorSetVideoId) {
      action.movedSetVideoIdPredecessor = predecessorSetVideoId;
    }

    void dispatchServiceRequest({
      commandMetadata: {
        webCommandMetadata: {
          sendPost: true,
          apiUrl: '/youtubei/v1/browse/edit_playlist',
        },
      },
      playlistEditEndpoint: {
        playlistId,
        actions: [action],
      },
    })
      .then(() => {
        notifyPlaylistMutated({ playlistId, videoId });
      })
      .catch(() => {
        notifyPlaylistMutated({ playlistId, videoId });
      });
  });

  window.addEventListener('ytc-clear-playlist-batch', (e) => {
    const customEvent = e as CustomEvent<{
      requestId?: string;
      playlistId?: string;
      items?: Array<{ videoId?: string; setVideoId?: string }>;
    }>;
    const { requestId, playlistId, items } = customEvent.detail ?? {};
    if (!requestId || !playlistId || !Array.isArray(items) || items.length === 0) {
      if (requestId) {
        window.dispatchEvent(
          new CustomEvent('ytc-clear-playlist-batch-result', {
            detail: { requestId, ok: false },
          }),
        );
      }
      return;
    }

    const actions = items
      .map((item) => {
        if (item.setVideoId) {
          return { action: 'ACTION_REMOVE_VIDEO', setVideoId: item.setVideoId };
        }
        if (item.videoId) {
          return { action: 'ACTION_REMOVE_VIDEO_BY_VIDEO_ID', removedVideoId: item.videoId };
        }
        return null;
      })
      .filter((a): a is NonNullable<typeof a> => a !== null);

    if (actions.length === 0) {
      window.dispatchEvent(
        new CustomEvent('ytc-clear-playlist-batch-result', {
          detail: { requestId, ok: false },
        }),
      );
      return;
    }

    void dispatchServiceRequest({
      commandMetadata: {
        webCommandMetadata: {
          sendPost: true,
          apiUrl: '/youtubei/v1/browse/edit_playlist',
        },
      },
      playlistEditEndpoint: {
        playlistId,
        actions,
      },
    })
      .then(() => {
        notifyPlaylistMutated({ playlistId });
        window.dispatchEvent(
          new CustomEvent('ytc-clear-playlist-batch-result', {
            detail: { requestId, ok: true },
          }),
        );
      })
      .catch(() => {
        window.dispatchEvent(
          new CustomEvent('ytc-clear-playlist-batch-result', {
            detail: { requestId, ok: false },
          }),
        );
      });
  });

  window.addEventListener('ytc-add-playlist-batch', (e) => {
    const customEvent = e as CustomEvent<{
      requestId?: string;
      playlistId?: string;
      videoIds?: string[];
    }>;
    const { requestId, playlistId, videoIds } = customEvent.detail ?? {};
    if (!requestId || !playlistId || !Array.isArray(videoIds) || videoIds.length === 0) {
      if (requestId) {
        window.dispatchEvent(
          new CustomEvent('ytc-add-playlist-batch-result', {
            detail: { requestId, ok: false },
          }),
        );
      }
      return;
    }

    const actions = videoIds
      .filter((id): id is string => typeof id === 'string' && id.trim().length > 0)
      .map((addedVideoId) => ({ action: 'ACTION_ADD_VIDEO', addedVideoId }));

    if (actions.length === 0) {
      window.dispatchEvent(
        new CustomEvent('ytc-add-playlist-batch-result', {
          detail: { requestId, ok: false },
        }),
      );
      return;
    }

    void dispatchServiceRequest({
      commandMetadata: {
        webCommandMetadata: {
          sendPost: true,
          apiUrl: '/youtubei/v1/browse/edit_playlist',
        },
      },
      playlistEditEndpoint: {
        playlistId,
        actions,
      },
    })
      .then(() => {
        notifyPlaylistMutated({ playlistId });
        window.dispatchEvent(
          new CustomEvent('ytc-add-playlist-batch-result', {
            detail: { requestId, ok: true },
          }),
        );
      })
      .catch(() => {
        window.dispatchEvent(
          new CustomEvent('ytc-add-playlist-batch-result', {
            detail: { requestId, ok: false },
          }),
        );
      });
  });

  window.addEventListener('yt-service-request-completed', () => {
    notifyPlaylistMutated();
  });
}

/**
 * MAIN ワールドでの初期化
 */
function bootstrap(): void {
  bindPlaylistThumbnails();
  bindPlaylistActionBridge();

  // バインド漏れ時でもホバーした瞬間に確実にバインド＆プレビュー開始できるよう委譲監視
  document.addEventListener(
    'mouseover',
    (e) => {
      const target = e.target as Element | null;
      if (!target) return;
      if (target.closest('.ytc-quick-pl-btn')) {
        clearHoverTimer();
        return;
      }

      const customCard = target.closest<HTMLElement>(
        '#ytc-custom-page .ytc-pl-card, #ytc-sub-weekly-view .ytc-sw-card, #ytc-sub-folder-feed-page .ytc-sff-card',
      );
      if (customCard && customCard.dataset.ytcNativePreviewBound !== 'true') {
        const thumb = customCard.querySelector<HTMLElement>('.ytc-pl-thumb, .ytc-sw-thumb, .ytc-sff-thumb');
        if (thumb && thumb.contains(target)) {
          bindCardEvents(customCard, thumb, () => buildCustomCardPreviewData(customCard));
          clearHoverTimer();
          hoverTimer = window.setTimeout(() => {
            hoverTimer = null;
            if (!customCard.isConnected || !thumb.isConnected) return;
            openNativePreview(customCard, thumb, buildCustomCardPreviewData(customCard));
          }, PREVIEW_DELAY_MS);
        }
        return;
      }

      const nativeRenderer = target.closest<YtPlaylistRendererElement>(
        'ytd-browse[page-subtype="playlist"] ytd-playlist-video-renderer',
      );
      if (nativeRenderer && nativeRenderer.dataset.ytcNativePreviewBound !== 'true') {
        const thumb = nativeRenderer.querySelector<HTMLElement>('ytd-thumbnail');
        if (thumb && thumb.contains(target)) {
          bindCardEvents(nativeRenderer, thumb, () => buildVideoPreviewData(nativeRenderer, thumb));
          clearHoverTimer();
          hoverTimer = window.setTimeout(() => {
            hoverTimer = null;
            if (!nativeRenderer.isConnected || !thumb.isConnected) return;
            openNativePreview(nativeRenderer, thumb, buildVideoPreviewData(nativeRenderer, thumb));
          }, PREVIEW_DELAY_MS);
        }
      }
    },
    true,
  );

  window.addEventListener('yt-navigate-start', () => {
    terminateNativePreview();
  });

  window.addEventListener('yt-navigate-finish', () => {
    terminateNativePreview();
    scheduleBind();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      terminateNativePreview();
    }
  });

  const observer = new MutationObserver(() => {
    scheduleBind();
  });

  initPlayerMainBridge();
  initMusicPreviewMain();

  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true });
      }
      scheduleBind();
    });
  }
}

bootstrap();
