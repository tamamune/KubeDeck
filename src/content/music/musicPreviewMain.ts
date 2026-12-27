type PreviewMode = 'cd' | 'video';

interface LoadDetail {
  videoId?: string;
  title?: string;
  autoplay?: boolean;
  playbackRate?: number;
  thumbnailMode?: PreviewMode;
  forceSameOriginWatch?: boolean;
}

interface CmdDetail {
  func?: 'play' | 'pause' | 'seekTo' | 'setPlaybackRate' | 'setMode' | 'stop';
  value?: number | string;
}

interface YtInlinePlayerElement extends HTMLElement {
  playVideo?: () => void;
  pauseVideo?: () => void;
  seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
  setPlaybackRate?: (rate: number) => void;
  unMute?: () => void;
  setVolume?: (volume: number) => void;
  getCurrentTime?: () => number;
  getDuration?: () => number;
  getPlayerState?: () => number;
}

let activeVideoId = '';
let currentMode: PreviewMode = 'cd';
let currentRate = 1;
let isMusicActive = false;
let wantPlaying = false;
let lastAutoPlayAttemptAt = 0;
let lastEndedSentForVideo = '';
let syncTimerId: number | null = null;
let fallbackTimerId: number | null = null;
let watchIframeEl: HTMLIFrameElement | null = null;
let savedPreviewStyle = '';
let styledPreviewEl: HTMLElement | null = null;

/**
 * ミュージックプレイヤー用のプレビュー再生が起動中かを返す
 */
export function isMusicPreviewActive(): boolean {
  return isMusicActive;
}

/**
 * Content Script へ再生状態を通知する
 */
function emitState(detail: {
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  ended?: boolean;
  error?: string | null;
}): void {
  window.dispatchEvent(new CustomEvent('ytc-music-preview-state', { detail }));
}

function getHostEl(): HTMLElement | null {
  return document.getElementById('ytc-music-preview-host');
}

function getDesktopPreviewEl(): HTMLElement | null {
  return document.querySelector<HTMLElement>('ytd-video-preview');
}

function clearFallbackTimer(): void {
  if (fallbackTimerId !== null) {
    window.clearTimeout(fallbackTimerId);
    fallbackTimerId = null;
  }
}

/**
 * 同一オリジン iframe 内の <video> 要素を取得する
 */
function getWatchIframeVideoEl(): HTMLVideoElement | null {
  if (!watchIframeEl || !watchIframeEl.isConnected) return null;
  try {
    return watchIframeEl.contentDocument?.querySelector<HTMLVideoElement>('video') ?? null;
  } catch {
    return null;
  }
}

/**
 * 現在再生中の <video> 要素を取得する（同一オリジン iframe 優先、次点で ytd-video-preview）
 */
function getActiveVideoEl(): HTMLVideoElement | null {
  const iframeVideo = getWatchIframeVideoEl();
  if (iframeVideo) return iframeVideo;
  const preview = getDesktopPreviewEl();
  return preview?.querySelector<HTMLVideoElement>('video') ?? null;
}

function getActivePlayerApi(): YtInlinePlayerElement | null {
  if (watchIframeEl) {
    try {
      const el =
        watchIframeEl.contentDocument?.querySelector<YtInlinePlayerElement>('#movie_player');
      if (el) return el;
    } catch {
      // 無視
    }
  }
  const preview = getDesktopPreviewEl();
  return (
    preview?.querySelector<YtInlinePlayerElement>('#inline-preview-player, #movie_player') ?? null
  );
}

/**
 * 同一オリジン /watch iframe 内にプレイヤーのみ全画面表示するスタイルを注入する
 */
function injectWatchIframeStyles(iframe: HTMLIFrameElement): void {
  try {
    const doc = iframe.contentDocument;
    if (!doc || !doc.head) return;
    if (doc.getElementById('ytc-watch-iframe-style')) return;

    const style = doc.createElement('style');
    style.id = 'ytc-watch-iframe-style';
    style.textContent = `
      html, body {
        margin: 0 !important;
        padding: 0 !important;
        overflow: hidden !important;
        background: #000 !important;
        width: 100vw !important;
        height: 100vh !important;
      }
      ytd-masthead, #masthead-container, #secondary, #below, #comments, #guide,
      ytm-mobile-topbar-renderer, ytm-pivot-bar-renderer,
      .watch-below-the-fold, ytm-item-section-renderer, ytm-single-column-watch-next-results-renderer > :not(.player-container) {
        display: none !important;
      }
      #movie_player, #player-container-id, .player-container {
        position: fixed !important;
        inset: 0 !important;
        width: 100vw !important;
        height: 100vh !important;
        max-width: none !important;
        max-height: none !important;
        margin: 0 !important;
        padding: 0 !important;
        z-index: 999999 !important;
        background: #000 !important;
      }
      .html5-video-player, .html5-video-container, video.html5-main-video {
        width: 100% !important;
        height: 100% !important;
      }
      video.html5-main-video {
        object-fit: contain !important;
      }
    `;
    doc.head.appendChild(style);
  } catch {
    // ロード途中等は次回ポーリングで再注入
  }
}

function restoreDesktopPreviewStyle(): void {
  if (styledPreviewEl) {
    styledPreviewEl.style.cssText = savedPreviewStyle;
    styledPreviewEl = null;
    savedPreviewStyle = '';
  }
}

function syncDesktopPreviewGeometry(): void {
  if (!isMusicActive || watchIframeEl || window.location.hostname === 'm.youtube.com') return;
  const preview = getDesktopPreviewEl();
  const host = getHostEl();
  const dock = document.getElementById('ytc-music-dock');
  if (!preview || !host) return;

  if (styledPreviewEl !== preview) {
    restoreDesktopPreviewStyle();
    styledPreviewEl = preview;
    savedPreviewStyle = preview.style.cssText;
  }

  const dockOpen = Boolean(dock?.classList.contains('is-open'));
  const rect = host.getBoundingClientRect();
  const visibleVideo = currentMode === 'video' && dockOpen && rect.width > 10 && rect.height > 10;

  if (visibleVideo) {
    preview.style.cssText = [
      'position: fixed !important',
      `top: ${Math.round(rect.top)}px !important`,
      `left: ${Math.round(rect.left)}px !important`,
      `width: ${Math.round(rect.width)}px !important`,
      `height: ${Math.round(rect.height)}px !important`,
      'z-index: 2147483002 !important',
      'opacity: 1 !important',
      'pointer-events: auto !important',
      'transform: none !important',
      'border-radius: 14px !important',
      'overflow: hidden !important',
    ].join('; ');
  } else {
    preview.style.cssText = [
      'position: fixed !important',
      'top: -10px !important',
      'left: -10px !important',
      'width: 240px !important',
      'height: 135px !important',
      'z-index: 0 !important',
      'opacity: 0.001 !important',
      'pointer-events: none !important',
    ].join('; ');
  }
}

/**
 * 250ms ごとに再生状態を Content Script へ通知する
 */
function startPolling(): void {
  if (syncTimerId !== null) return;
  syncTimerId = window.setInterval(() => {
    if (!isMusicActive) return;

    if (watchIframeEl) {
      injectWatchIframeStyles(watchIframeEl);
    } else {
      syncDesktopPreviewGeometry();
    }

    const api = getActivePlayerApi();
    try {
      api?.unMute?.();
      api?.setVolume?.(100);
    } catch {
      // 無視
    }

    const video = getActiveVideoEl();
    let currentTime = 0;
    let duration = 0;
    let isPlaying = false;
    let ended = false;

    if (video) {
      if (video.muted) video.muted = false;
      if (video.volume < 0.99) video.volume = 1;
      if (Math.abs(video.playbackRate - currentRate) > 0.01) {
        video.playbackRate = currentRate;
      }
      currentTime = Number.isFinite(video.currentTime) ? video.currentTime : 0;
      duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      isPlaying = !video.paused && !video.ended;
      ended = video.ended;
    } else if (api) {
      try {
        currentTime = api.getCurrentTime?.() ?? 0;
        duration = api.getDuration?.() ?? 0;
        const st = api.getPlayerState?.();
        isPlaying = st === 1;
        ended = st === 0;
      } catch {
        // 無視
      }
    }

    if (ended && activeVideoId && lastEndedSentForVideo !== activeVideoId) {
      wantPlaying = false;
      lastEndedSentForVideo = activeVideoId;
      emitState({ isPlaying: false, currentTime, duration, ended: true, error: null });
      return;
    }

    // 同一オリジン /watch フォールバック等で初期化が間に合わず停止したままの場合に自動再生を再試行する
    if (wantPlaying && !isPlaying && !ended) {
      const now = Date.now();
      if (now - lastAutoPlayAttemptAt >= 1000) {
        lastAutoPlayAttemptAt = now;
        try {
          api?.unMute?.();
          api?.playVideo?.();
        } catch {
          // 無視
        }
        if (video) {
          video.muted = false;
          void video.play().catch(() => undefined);
        }
      }
    }

    emitState({ isPlaying, currentTime, duration, error: null });
  }, 250);
}

/**
 * 同一オリジン /watch?v=... を iframe で読み込む（X-Frame-Options: SAMEORIGIN のため埋め込み禁止エラーを回避）
 */
function loadSameOriginWatchPlayer(videoId: string, autoplay: boolean): void {
  const host = getHostEl();
  if (!host) return;

  restoreDesktopPreviewStyle();
  const app = document.querySelector<HTMLElement>('ytd-app');
  app?.dispatchEvent(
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

  const targetUrl = `${window.location.origin}/watch?v=${encodeURIComponent(videoId)}${autoplay ? '&autoplay=1' : ''}`;

  // 前回曲の DOM や ended 状態の残留・load 未発火を防ぐため常に新規 iframe を作成する
  if (watchIframeEl) {
    watchIframeEl.remove();
    watchIframeEl = null;
  }
  host.replaceChildren();
  const iframe = document.createElement('iframe');
  iframe.src = targetUrl;
  iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
  iframe.allowFullscreen = true;
  iframe.style.width = '100%';
  iframe.style.height = '100%';
  iframe.style.border = '0';
  iframe.style.background = '#000';
  iframe.title = 'KubeDeck Music Player';
  iframe.addEventListener('load', () => {
    injectWatchIframeStyles(iframe);
    if (autoplay) {
      window.setTimeout(() => {
        const api = getActivePlayerApi();
        try {
          api?.unMute?.();
          api?.setVolume?.(100);
          api?.playVideo?.();
        } catch {
          // 無視
        }
        const v = getWatchIframeVideoEl();
        if (v && v.paused) {
          v.muted = false;
          void v.play().catch(() => undefined);
        }
      }, 500);
    }
  });
  host.appendChild(iframe);
  watchIframeEl = iframe;

  startPolling();
}

/**
 * デスクトップ版：ytd-app に対して yt-open-video-preview-action を発火し、
 * 1.8 秒以内に再生開始しなければ同一オリジン /watch iframe へフォールバックする
 */
function loadDesktopNativePreview(videoId: string, title: string, autoplay: boolean): void {
  const host = getHostEl();
  const app = document.querySelector<HTMLElement>('ytd-app');
  if (!host) return;

  if (!app) {
    loadSameOriginWatchPlayer(videoId, autoplay);
    return;
  }

  if (watchIframeEl) {
    watchIframeEl.remove();
    watchIframeEl = null;
  }

  const videoPreviewData = {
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
          url: `/watch?v=${encodeURIComponent(videoId)}`,
          webPageType: 'WEB_PAGE_TYPE_WATCH',
          rootVe: 3832,
        },
      },
      watchEndpoint: { videoId },
    },
    accessibilityText: title,
  };

  app.dispatchEvent(
    new CustomEvent('yt-action', {
      bubbles: true,
      cancelable: false,
      composed: true,
      detail: {
        actionName: 'yt-open-video-preview-action',
        optionalAction: true,
        args: [
          {
            mediaRenderer: host,
            thumbnail: host,
            videoPreviewData,
            showPlayerControls: true,
            isAutoplay: autoplay,
            roundedCornersSize: 2,
            onPlaybackResult: (result: number) => {
              if (result === 1 && activeVideoId === videoId) {
                clearFallbackTimer();
                loadSameOriginWatchPlayer(videoId, autoplay);
              }
            },
          },
        ],
        returnValue: [],
      },
    }),
  );

  startPolling();
  window.setTimeout(syncDesktopPreviewGeometry, 200);

  clearFallbackTimer();
  fallbackTimerId = window.setTimeout(() => {
    fallbackTimerId = null;
    if (!isMusicActive || activeVideoId !== videoId || watchIframeEl) return;
    const previewVideo = getDesktopPreviewEl()?.querySelector<HTMLVideoElement>('video');
    if (!previewVideo || previewVideo.readyState === 0) {
      loadSameOriginWatchPlayer(videoId, autoplay);
    }
  }, 1800);
}

/**
 * ミュージックプレイヤー用プレビュー制御を初期化する（MAIN ワールド）
 */
export function initMusicPreviewMain(): void {
  window.addEventListener('ytc-music-preview-load', (e) => {
    const detail = (e as CustomEvent<LoadDetail>).detail;
    const videoId = detail?.videoId?.trim() || '';
    if (!videoId) return;

    activeVideoId = videoId;
    lastEndedSentForVideo = '';
    currentMode = detail.thumbnailMode === 'video' ? 'video' : 'cd';
    currentRate = typeof detail.playbackRate === 'number' ? detail.playbackRate : 1;
    isMusicActive = true;
    wantPlaying = Boolean(detail.autoplay);
    lastAutoPlayAttemptAt = 0;
    clearFallbackTimer();

    if (window.location.hostname === 'm.youtube.com' || detail.forceSameOriginWatch) {
      loadSameOriginWatchPlayer(videoId, Boolean(detail.autoplay));
    } else {
      loadDesktopNativePreview(videoId, detail.title || '', Boolean(detail.autoplay));
    }
  });

  window.addEventListener('ytc-music-preview-cmd', (e) => {
    const detail = (e as CustomEvent<CmdDetail>).detail;
    const func = detail?.func;
    if (!func) return;

    const video = getActiveVideoEl();
    const api = getActivePlayerApi();

    if (func === 'setMode') {
      currentMode = detail.value === 'video' ? 'video' : 'cd';
      syncDesktopPreviewGeometry();
      return;
    }

    if (func === 'play') {
      wantPlaying = true;
      lastAutoPlayAttemptAt = Date.now();
      if (api?.playVideo) api.playVideo();
      if (video) {
        video.muted = false;
        void video.play().catch(() => undefined);
      }
      return;
    }

    if (func === 'pause') {
      wantPlaying = false;
      if (api?.pauseVideo) api.pauseVideo();
      if (video) video.pause();
      return;
    }

    if (func === 'seekTo' && typeof detail.value === 'number') {
      const sec = Math.max(0, detail.value);
      if (api?.seekTo) api.seekTo(sec, true);
      if (video) video.currentTime = sec;
      return;
    }

    if (func === 'setPlaybackRate' && typeof detail.value === 'number') {
      currentRate = detail.value;
      if (api?.setPlaybackRate) api.setPlaybackRate(currentRate);
      if (video) video.playbackRate = currentRate;
      return;
    }

    if (func === 'stop') {
      isMusicActive = false;
      wantPlaying = false;
      lastAutoPlayAttemptAt = 0;
      activeVideoId = '';
      clearFallbackTimer();
      if (syncTimerId !== null) {
        window.clearInterval(syncTimerId);
        syncTimerId = null;
      }
      if (watchIframeEl) {
        watchIframeEl.remove();
        watchIframeEl = null;
      }
      restoreDesktopPreviewStyle();
      const app = document.querySelector<HTMLElement>('ytd-app');
      app?.dispatchEvent(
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
  });

  window.addEventListener('resize', () => {
    if (isMusicActive) syncDesktopPreviewGeometry();
  });
}
