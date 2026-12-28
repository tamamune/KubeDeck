import { useCallback, useEffect, useRef, useState } from 'react';
import type { MusicTrack } from '../../shared/musicPlayerTypes';

interface UseDesktopAudioPlayerOptions {
  currentTrack: MusicTrack | null;
  playbackRate: number;
  autoPlayOnTrackChange: boolean;
  onTrackEnded: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
}

interface PreviewStateDetail {
  isPlaying?: boolean;
  currentTime?: number;
  duration?: number;
  ended?: boolean;
  error?: string | null;
}

type EngineMode = 'embed' | 'fallback';

interface EmbedPlayerApi extends HTMLElement {
  playVideo?: () => void;
  pauseVideo?: () => void;
  seekTo?: (seconds: number, allowSeekAhead?: boolean) => void;
  setPlaybackRate?: (rate: number) => void;
  unMute?: () => void;
  setVolume?: (volume: number) => void;
  getPlayerState?: () => number;
}

const EMBED_HOST_ID = 'ytc-desktop-embed-host';
const PREVIEW_HOST_ID = 'ytc-music-preview-host';
const WATCHDOG_INTERVAL_MS = 500;
const WATCHDOG_MAX_CHECKS = 5;

const ALLOWED_ORIGINS = new Set([
  'https://www.youtube.com',
  'https://www.youtube-nocookie.com',
]);

/** 埋め込み再生制限エラーコード（これらのみ同一オリジン /watch へフォールバック） */
const EMBED_RESTRICTED_CODES = new Set([101, 150, 152, 153]);

/**
 * YouTube /embed iframe 用の永続隠しホスト要素をビューポート内に確保する
 * ※画面外配置だとブラウザに再生抑制されることがあるため、ビューポート右下に極小透過配置
 */
function ensureEmbedHost(): HTMLElement {
  let host = document.getElementById(EMBED_HOST_ID);
  if (!host) {
    host = document.createElement('div');
    host.id = EMBED_HOST_ID;
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = [
      'position: fixed',
      'bottom: 0',
      'right: 0',
      'width: 200px',
      'height: 112px',
      'opacity: 0.001',
      'pointer-events: none',
      'z-index: 0',
      'overflow: hidden',
    ].join('; ');
    document.body.appendChild(host);
  }
  return host;
}

/**
 * 同一オリジン /watch フォールバック用の隠しホスト要素をビューポート内に確保する
 */
function ensurePreviewHost(): HTMLElement {
  let host = document.getElementById(PREVIEW_HOST_ID);
  if (!host) {
    host = document.createElement('div');
    host.id = PREVIEW_HOST_ID;
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = [
      'position: fixed',
      'bottom: 0',
      'right: 0',
      'width: 200px',
      'height: 112px',
      'opacity: 0.001',
      'pointer-events: none',
      'z-index: 0',
      'overflow: hidden',
    ].join('; ');
    document.body.appendChild(host);
  }
  return host;
}

/**
 * デスクトップ版専用の音声再生フック
 * プライマリ: YouTube /embed/{videoId} iframe + postMessage API（モバイル版と同方式）
 * フォールバック: 埋め込み制限エラー（101/150/152/153）時のみ同一オリジン /watch iframe
 */
export function useDesktopAudioPlayer({
  currentTrack,
  playbackRate,
  autoPlayOnTrackChange,
  onTrackEnded,
  onPrevTrack,
  onNextTrack,
}: UseDesktopAudioPlayerOptions) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playerError, setPlayerError] = useState<string | null>(null);

  const embedIframeRef = useRef<HTMLIFrameElement | null>(null);
  const isEmbedReadyRef = useRef(false);
  const engineModeRef = useRef<EngineMode>('embed');
  const lastVideoIdRef = useRef<string>('');
  const currentTrackRef = useRef<MusicTrack | null>(currentTrack);
  currentTrackRef.current = currentTrack;
  const playbackRateRef = useRef(playbackRate);
  playbackRateRef.current = playbackRate;
  const isFirstLoadRef = useRef(true);
  const endedGuardRef = useRef<string>('');
  const isPlayingRef = useRef(false);
  isPlayingRef.current = isPlaying;
  const embedPlaybackConfirmedRef = useRef(false);
  const wantAutoPlayRef = useRef(false);
  const fallbackWatchdogRef = useRef<number | null>(null);

  const onTrackEndedRef = useRef(onTrackEnded);
  onTrackEndedRef.current = onTrackEnded;
  const onPrevTrackRef = useRef(onPrevTrack);
  onPrevTrackRef.current = onPrevTrack;
  const onNextTrackRef = useRef(onNextTrack);
  onNextTrackRef.current = onNextTrack;

  /**
   * 同一オリジン /embed iframe の document を安全に取得する
   */
  const getEmbedDoc = useCallback((): Document | null => {
    try {
      return embedIframeRef.current?.contentDocument ?? null;
    } catch {
      return null;
    }
  }, []);

  /**
   * 同一オリジン /embed iframe 内の <video> 要素を取得する
   */
  const getEmbedVideo = useCallback((): HTMLVideoElement | null => {
    try {
      return getEmbedDoc()?.querySelector<HTMLVideoElement>('video') ?? null;
    } catch {
      return null;
    }
  }, [getEmbedDoc]);

  /**
   * 同一オリジン /embed iframe 内の #movie_player API 要素を取得する
   */
  const getEmbedPlayerApi = useCallback((): EmbedPlayerApi | null => {
    try {
      return getEmbedDoc()?.querySelector<EmbedPlayerApi>('#movie_player') ?? null;
    } catch {
      return null;
    }
  }, [getEmbedDoc]);

  /**
   * 同一オリジン /embed iframe 内に埋め込み制限等のエラー UI が表示されているか判定する
   */
  const hasEmbedErrorUi = useCallback((): boolean => {
    try {
      const doc = getEmbedDoc();
      if (!doc) return false;
      const errEl = doc.querySelector<HTMLElement>('.ytp-error');
      if (errEl && errEl.offsetParent !== null) return true;
      const reasonEl = doc.querySelector<HTMLElement>('.ytp-error-content-wrap-reason');
      if (reasonEl && (reasonEl.textContent?.trim().length ?? 0) > 0) return true;
      return false;
    } catch {
      return false;
    }
  }, [getEmbedDoc]);

  /**
   * 再生開始ウォッチドッグタイマーを停止する
   */
  const clearEmbedWatchdog = useCallback(() => {
    if (fallbackWatchdogRef.current !== null) {
      window.clearInterval(fallbackWatchdogRef.current);
      fallbackWatchdogRef.current = null;
    }
  }, []);

  /**
   * 埋め込み iframe へ YouTube Player API コマンドを送信する
   */
  const sendEmbedCommand = useCallback((func: string, args: unknown[] = []) => {
    const win = embedIframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(
        JSON.stringify({ event: 'command', func, args, id: 1, channel: 'widget' }),
        'https://www.youtube.com',
      );
    } catch {
      // 未準備時は無視
    }
  }, []);

  /**
   * listening 通知を送り、埋め込み iframe からのイベント受信を開始する
   */
  const sendEmbedListening = useCallback(() => {
    const win = embedIframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(
        JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
        'https://www.youtube.com',
      );
    } catch {
      // 無視
    }
  }, []);

  /**
   * MAIN ワールドのフォールバック再生（musicPreviewMain.ts）へコマンドを送信する
   */
  const dispatchFallbackCmd = useCallback(
    (
      func: 'play' | 'pause' | 'seekTo' | 'setPlaybackRate' | 'setMode' | 'stop',
      value?: number | string,
    ) => {
      window.dispatchEvent(new CustomEvent('ytc-music-preview-cmd', { detail: { func, value } }));
    },
    [],
  );

  /**
   * 曲終了を重複なく1回だけ通知する
   */
  const notifyTrackEnded = useCallback(() => {
    const vid = lastVideoIdRef.current;
    if (!vid || endedGuardRef.current === vid) return;
    endedGuardRef.current = vid;
    setIsPlaying(false);
    onTrackEndedRef.current();
  }, []);

  /**
   * 埋め込み制限エラー時に同一オリジン /watch フォールバックへ切り替える
   */
  const switchToFallback = useCallback(
    (videoId: string) => {
      if (engineModeRef.current === 'fallback') return;
      clearEmbedWatchdog();
      embedPlaybackConfirmedRef.current = false;
      engineModeRef.current = 'fallback';
      sendEmbedCommand('pauseVideo');
      try {
        getEmbedPlayerApi()?.pauseVideo?.();
        getEmbedVideo()?.pause();
      } catch {
        // 無視
      }
      if (embedIframeRef.current) {
        embedIframeRef.current.remove();
        embedIframeRef.current = null;
      }
      isEmbedReadyRef.current = false;
      setPlayerError(null);
      ensurePreviewHost();
      window.dispatchEvent(
        new CustomEvent('ytc-music-preview-load', {
          detail: {
            videoId,
            title: currentTrackRef.current?.title || '',
            autoplay: wantAutoPlayRef.current,
            playbackRate: playbackRateRef.current,
            thumbnailMode: 'cd',
            forceSameOriginWatch: true,
          },
        }),
      );
    },
    [clearEmbedWatchdog, getEmbedPlayerApi, getEmbedVideo, sendEmbedCommand],
  );

  /**
   * /embed 再生開始を監視し、エラー表示またはタイムアウト時は同一オリジン /watch へ自動切替する
   */
  const startEmbedWatchdog = useCallback(
    (videoId: string) => {
      clearEmbedWatchdog();
      if (!videoId || engineModeRef.current !== 'embed') return;

      let checks = 0;
      fallbackWatchdogRef.current = window.setInterval(() => {
        if (
          engineModeRef.current !== 'embed' ||
          lastVideoIdRef.current !== videoId ||
          embedPlaybackConfirmedRef.current
        ) {
          clearEmbedWatchdog();
          return;
        }

        if (hasEmbedErrorUi()) {
          clearEmbedWatchdog();
          switchToFallback(videoId);
          return;
        }

        const video = getEmbedVideo();
        if (video && !video.paused && !video.ended && video.readyState >= 2) {
          embedPlaybackConfirmedRef.current = true;
          setIsPlaying(true);
          setPlayerError(null);
          clearEmbedWatchdog();
          return;
        }

        checks += 1;
        if (checks >= WATCHDOG_MAX_CHECKS) {
          clearEmbedWatchdog();
          switchToFallback(videoId);
        }
      }, WATCHDOG_INTERVAL_MS);
    },
    [clearEmbedWatchdog, getEmbedVideo, hasEmbedErrorUi, switchToFallback],
  );

  // YouTube /embed iframe からの postMessage イベントを購読
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!ALLOWED_ORIGINS.has(event.origin)) return;
      if (engineModeRef.current !== 'embed') return;

      let payload: Record<string, unknown> | null = null;
      if (typeof event.data === 'string') {
        try {
          payload = JSON.parse(event.data) as Record<string, unknown>;
        } catch {
          return;
        }
      } else if (event.data && typeof event.data === 'object') {
        payload = event.data as Record<string, unknown>;
      }
      if (!payload) return;

      const eventType = payload.event;
      if (eventType === 'onReady') {
        isEmbedReadyRef.current = true;
        setPlayerError(null);
        sendEmbedCommand('setPlaybackRate', [playbackRateRef.current]);
        return;
      }

      if (eventType === 'onError') {
        const code = Number(payload.info);
        const vid = lastVideoIdRef.current;
        if (EMBED_RESTRICTED_CODES.has(code) && vid) {
          if (wantAutoPlayRef.current) {
            switchToFallback(vid);
          }
          return;
        }
        setIsPlaying(false);
        if (code === 100) {
          setPlayerError('動画が見つからないか非公開になっています。');
        } else {
          setPlayerError(`再生エラーが発生しました (コード: ${code})`);
        }
        return;
      }

      if (eventType === 'onStateChange') {
        const state = Number(payload.info);
        if (state === 1) {
          embedPlaybackConfirmedRef.current = true;
          clearEmbedWatchdog();
          setIsPlaying(true);
          setPlayerError(null);
        } else if (state === 2 || state === 5) {
          setIsPlaying(false);
        } else if (state === 0) {
          embedPlaybackConfirmedRef.current = false;
          clearEmbedWatchdog();
          notifyTrackEnded();
        }
        return;
      }

      if (eventType === 'infoDelivery' && payload.info && typeof payload.info === 'object') {
        const info = payload.info as Record<string, unknown>;
        if (typeof info.playerState === 'number') {
          if (info.playerState === 1) {
            embedPlaybackConfirmedRef.current = true;
            clearEmbedWatchdog();
            setIsPlaying(true);
            setPlayerError(null);
          } else if (info.playerState === 2 || info.playerState === 5) {
            setIsPlaying(false);
          } else if (info.playerState === 0) {
            embedPlaybackConfirmedRef.current = false;
            clearEmbedWatchdog();
            notifyTrackEnded();
          }
        }
        if (typeof info.currentTime === 'number' && Number.isFinite(info.currentTime)) {
          setCurrentTime(info.currentTime);
        }
        if (
          typeof info.duration === 'number' &&
          Number.isFinite(info.duration) &&
          info.duration > 0
        ) {
          setDuration(info.duration);
        }
      }
    };

    window.addEventListener('message', handleMessage);
    return () => window.removeEventListener('message', handleMessage);
  }, [clearEmbedWatchdog, notifyTrackEnded, sendEmbedCommand, switchToFallback]);

  // embed モードで postMessage の infoDelivery が届かない場合も同一オリジン <video> から状態を補完する
  useEffect(() => {
    const timerId = window.setInterval(() => {
      if (engineModeRef.current !== 'embed' || !embedIframeRef.current || !lastVideoIdRef.current) {
        return;
      }
      if (hasEmbedErrorUi()) {
        if (wantAutoPlayRef.current) {
          switchToFallback(lastVideoIdRef.current);
        }
        return;
      }
      const video = getEmbedVideo();
      if (!video) return;
      if (Number.isFinite(video.currentTime)) {
        setCurrentTime(video.currentTime);
      }
      if (Number.isFinite(video.duration) && video.duration > 0) {
        setDuration(video.duration);
      }
      if (video.ended) {
        embedPlaybackConfirmedRef.current = false;
        clearEmbedWatchdog();
        notifyTrackEnded();
      } else if (!video.paused && video.readyState >= 2) {
        embedPlaybackConfirmedRef.current = true;
        clearEmbedWatchdog();
        setIsPlaying(true);
        setPlayerError(null);
      } else if (video.paused && isPlayingRef.current && !wantAutoPlayRef.current) {
        setIsPlaying(false);
      }
    }, 500);
    return () => window.clearInterval(timerId);
  }, [clearEmbedWatchdog, getEmbedVideo, hasEmbedErrorUi, notifyTrackEnded, switchToFallback]);

  // MAIN ワールド（フォールバック再生）からの再生状態イベントを購読
  useEffect(() => {
    const handleState = (e: Event) => {
      if (engineModeRef.current !== 'fallback') return;
      const detail = (e as CustomEvent<PreviewStateDetail>).detail;
      if (!detail) return;
      if (typeof detail.isPlaying === 'boolean') {
        setIsPlaying(detail.isPlaying);
      }
      if (typeof detail.currentTime === 'number' && Number.isFinite(detail.currentTime)) {
        setCurrentTime(detail.currentTime);
      }
      if (
        typeof detail.duration === 'number' &&
        Number.isFinite(detail.duration) &&
        detail.duration > 0
      ) {
        setDuration(detail.duration);
      }
      if (detail.error !== undefined) {
        setPlayerError(detail.error);
      }
      if (detail.ended) {
        notifyTrackEnded();
      }
    };

    window.addEventListener('ytc-music-preview-state', handleState);
    return () => {
      window.removeEventListener('ytc-music-preview-state', handleState);
    };
  }, [notifyTrackEnded]);

  /**
   * 隠し /embed iframe を生成してホストへマウントする
   */
  const mountEmbedIframe = useCallback(
    (videoId: string, autoplay: boolean) => {
      const params = new URLSearchParams({
        enablejsapi: '1',
        playsinline: '1',
        rel: '0',
        autoplay: autoplay ? '1' : '0',
        origin: window.location.origin,
      });
      const embedUrl = `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;

      const host = ensureEmbedHost();
      isEmbedReadyRef.current = false;
      const iframe = document.createElement('iframe');
      iframe.src = embedUrl;
      iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
      iframe.allowFullscreen = false;
      iframe.style.width = '100%';
      iframe.style.height = '100%';
      iframe.style.border = '0';
      iframe.title = 'KubeDeck Desktop Music Player';
      iframe.addEventListener('load', () => {
        isEmbedReadyRef.current = true;
        sendEmbedListening();
        window.setTimeout(() => sendEmbedListening(), 300);
        window.setTimeout(() => {
          sendEmbedListening();
          sendEmbedCommand('setPlaybackRate', [playbackRateRef.current]);
          if (!wantAutoPlayRef.current && engineModeRef.current === 'embed') {
            sendEmbedCommand('pauseVideo');
            try {
              getEmbedPlayerApi()?.pauseVideo?.();
              getEmbedVideo()?.pause();
            } catch {
              // 無視
            }
            return;
          }
          if (wantAutoPlayRef.current && engineModeRef.current === 'embed') {
            if (hasEmbedErrorUi()) {
              switchToFallback(lastVideoIdRef.current);
              return;
            }
            sendEmbedCommand('unMute');
            sendEmbedCommand('playVideo');
            try {
              const api = getEmbedPlayerApi();
              api?.unMute?.();
              api?.setVolume?.(100);
              api?.playVideo?.();
              const video = getEmbedVideo();
              if (video) {
                video.muted = false;
                void video.play().catch(() => undefined);
              }
            } catch {
              // 無視
            }
          }
        }, 800);
      });
      host.replaceChildren();
      host.appendChild(iframe);
      embedIframeRef.current = iframe;
      if (autoplay) {
        startEmbedWatchdog(videoId);
      }
    },
    [
      getEmbedPlayerApi,
      getEmbedVideo,
      hasEmbedErrorUi,
      sendEmbedCommand,
      sendEmbedListening,
      startEmbedWatchdog,
      switchToFallback,
    ],
  );

  // 曲が切り替わったらフォールバックを停止し、プライマリ（/embed iframe）で再生を開始する
  useEffect(() => {
    const nextId = currentTrack?.videoId || '';
    if (!nextId) {
      clearEmbedWatchdog();
      embedPlaybackConfirmedRef.current = false;
      wantAutoPlayRef.current = false;
      if (lastVideoIdRef.current) {
        sendEmbedCommand('stopVideo');
        dispatchFallbackCmd('stop');
      }
      lastVideoIdRef.current = '';
      endedGuardRef.current = '';
      engineModeRef.current = 'embed';
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      setPlayerError(null);
      return;
    }

    if (nextId === lastVideoIdRef.current) return;
    clearEmbedWatchdog();
    embedPlaybackConfirmedRef.current = false;
    lastVideoIdRef.current = nextId;
    endedGuardRef.current = '';

    // 曲切替時はフォールバックを止めて常に embed から再試行する
    if (engineModeRef.current === 'fallback') {
      dispatchFallbackCmd('stop');
      engineModeRef.current = 'embed';
    }

    setIsPlaying(false);
    setPlayerError(null);
    setCurrentTime(0);
    setDuration(0);

    const shouldAutoPlay = autoPlayOnTrackChange;
    isFirstLoadRef.current = false;
    wantAutoPlayRef.current = shouldAutoPlay;

    const buildEmbedUrl = (videoId: string, autoplay: boolean) => {
      const params = new URLSearchParams({
        enablejsapi: '1',
        playsinline: '1',
        rel: '0',
        autoplay: autoplay ? '1' : '0',
        origin: window.location.origin,
      });
      return `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?${params.toString()}`;
    };

    // リロード直後の初回待機状態では隠し iframe を生成せず、手動再生まで待機する
    if (!shouldAutoPlay && (!embedIframeRef.current || !embedIframeRef.current.isConnected)) {
      isEmbedReadyRef.current = false;
      return;
    }

    if (!embedIframeRef.current || !embedIframeRef.current.isConnected) {
      mountEmbedIframe(nextId, shouldAutoPlay);
      return;
    }

    if (isEmbedReadyRef.current) {
      sendEmbedCommand(shouldAutoPlay ? 'loadVideoById' : 'cueVideoById', [nextId]);
      sendEmbedCommand('setPlaybackRate', [playbackRateRef.current]);
      if (shouldAutoPlay) {
        startEmbedWatchdog(nextId);
      }
    } else {
      // 未準備状態で曲切替が発生した場合は src を差し替えて取りこぼしを防ぐ
      embedIframeRef.current.src = buildEmbedUrl(nextId, shouldAutoPlay);
      if (shouldAutoPlay) {
        startEmbedWatchdog(nextId);
      }
    }
  }, [
    autoPlayOnTrackChange,
    clearEmbedWatchdog,
    currentTrack?.videoId,
    dispatchFallbackCmd,
    mountEmbedIframe,
    sendEmbedCommand,
    startEmbedWatchdog,
  ]);

  // 再生速度の反映
  useEffect(() => {
    if (!lastVideoIdRef.current) return;
    if (engineModeRef.current === 'fallback') {
      dispatchFallbackCmd('setPlaybackRate', playbackRate);
    } else if (isEmbedReadyRef.current) {
      sendEmbedCommand('setPlaybackRate', [playbackRate]);
      try {
        getEmbedPlayerApi()?.setPlaybackRate?.(playbackRate);
        const video = getEmbedVideo();
        if (video) video.playbackRate = playbackRate;
      } catch {
        // 無視
      }
    }
  }, [dispatchFallbackCmd, getEmbedPlayerApi, getEmbedVideo, playbackRate, sendEmbedCommand]);

  // アンマウント時に再生を停止する
  useEffect(() => {
    return () => {
      clearEmbedWatchdog();
      sendEmbedCommand('stopVideo');
      dispatchFallbackCmd('stop');
    };
  }, [clearEmbedWatchdog, dispatchFallbackCmd, sendEmbedCommand]);

  const play = useCallback(() => {
    wantAutoPlayRef.current = true;
    const vid = lastVideoIdRef.current;
    if (engineModeRef.current === 'fallback') {
      dispatchFallbackCmd('play');
      return;
    }

    // 初回待機状態で iframe 未生成の場合は、ここで初めてマウントして再生を開始する
    if (vid && (!embedIframeRef.current || !embedIframeRef.current.isConnected)) {
      embedPlaybackConfirmedRef.current = false;
      mountEmbedIframe(vid, true);
      return;
    }

    if (vid && hasEmbedErrorUi()) {
      switchToFallback(vid);
      return;
    }

    sendEmbedCommand('unMute');
    sendEmbedCommand('playVideo');
    let alreadyPlaying = false;
    try {
      const api = getEmbedPlayerApi();
      api?.unMute?.();
      api?.setVolume?.(100);
      api?.playVideo?.();
      const video = getEmbedVideo();
      if (video) {
        if (!video.paused && !video.ended && video.readyState >= 2) {
          alreadyPlaying = true;
        }
        video.muted = false;
        void video.play().catch(() => undefined);
      }
    } catch {
      // 無視
    }
    if (alreadyPlaying) {
      embedPlaybackConfirmedRef.current = true;
      setIsPlaying(true);
    } else {
      embedPlaybackConfirmedRef.current = false;
      if (vid) {
        startEmbedWatchdog(vid);
      }
    }
  }, [
    dispatchFallbackCmd,
    getEmbedPlayerApi,
    getEmbedVideo,
    hasEmbedErrorUi,
    mountEmbedIframe,
    sendEmbedCommand,
    startEmbedWatchdog,
    switchToFallback,
  ]);

  const pause = useCallback(() => {
    wantAutoPlayRef.current = false;
    clearEmbedWatchdog();
    if (engineModeRef.current === 'fallback') {
      dispatchFallbackCmd('pause');
    } else {
      sendEmbedCommand('pauseVideo');
      try {
        getEmbedPlayerApi()?.pauseVideo?.();
        getEmbedVideo()?.pause();
      } catch {
        // 無視
      }
    }
    setIsPlaying(false);
  }, [clearEmbedWatchdog, dispatchFallbackCmd, getEmbedPlayerApi, getEmbedVideo, sendEmbedCommand]);

  const stop = useCallback(() => {
    wantAutoPlayRef.current = false;
    embedPlaybackConfirmedRef.current = false;
    clearEmbedWatchdog();
    sendEmbedCommand('stopVideo');
    dispatchFallbackCmd('stop');
    if (embedIframeRef.current) {
      embedIframeRef.current.remove();
      embedIframeRef.current = null;
    }
    isEmbedReadyRef.current = false;
    lastVideoIdRef.current = '';
    endedGuardRef.current = '';
    engineModeRef.current = 'embed';
    setIsPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setPlayerError(null);
  }, [clearEmbedWatchdog, dispatchFallbackCmd, sendEmbedCommand]);

  const togglePlay = useCallback(() => {
    if (isPlaying) {
      pause();
    } else {
      play();
    }
  }, [isPlaying, pause, play]);

  const seekTo = useCallback(
    (seconds: number) => {
      const safe = Math.max(0, seconds);
      if (engineModeRef.current === 'fallback') {
        dispatchFallbackCmd('seekTo', safe);
      } else {
        sendEmbedCommand('seekTo', [safe, true]);
        try {
          const api = getEmbedPlayerApi();
          if (api?.seekTo) {
            api.seekTo(safe, true);
          } else {
            const video = getEmbedVideo();
            if (video) video.currentTime = safe;
          }
        } catch {
          // 無視
        }
      }
      setCurrentTime(safe);
    },
    [dispatchFallbackCmd, getEmbedPlayerApi, getEmbedVideo, sendEmbedCommand],
  );

  const replayCurrent = useCallback(() => {
    endedGuardRef.current = '';
    wantAutoPlayRef.current = true;
    if (engineModeRef.current === 'fallback') {
      dispatchFallbackCmd('seekTo', 0);
      dispatchFallbackCmd('play');
    } else {
      sendEmbedCommand('seekTo', [0, true]);
      sendEmbedCommand('unMute');
      sendEmbedCommand('playVideo');
      try {
        const api = getEmbedPlayerApi();
        api?.seekTo?.(0, true);
        api?.unMute?.();
        api?.playVideo?.();
        const video = getEmbedVideo();
        if (video) {
          video.currentTime = 0;
          video.muted = false;
          void video.play().catch(() => undefined);
        }
      } catch {
        // 無視
      }
      if (lastVideoIdRef.current) {
        startEmbedWatchdog(lastVideoIdRef.current);
      }
    }
    setCurrentTime(0);
    setIsPlaying(true);
  }, [dispatchFallbackCmd, getEmbedPlayerApi, getEmbedVideo, sendEmbedCommand, startEmbedWatchdog]);

  // キーボード・メディアキー連携
  useEffect(() => {
    if (!('mediaSession' in navigator) || !currentTrack) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: currentTrack.title,
        artist: currentTrack.channelTitle,
        album: 'KubeDeck Music',
        artwork: currentTrack.thumbnailUrl
          ? [{ src: currentTrack.thumbnailUrl, sizes: '512x512', type: 'image/jpeg' }]
          : [],
      });
      navigator.mediaSession.setActionHandler('play', () => play());
      navigator.mediaSession.setActionHandler('pause', () => pause());
      navigator.mediaSession.setActionHandler('previoustrack', () => onPrevTrackRef.current());
      navigator.mediaSession.setActionHandler('nexttrack', () => onNextTrackRef.current());
    } catch {
      // 非対応環境は無視
    }
  }, [currentTrack, pause, play]);

  return {
    isPlaying,
    currentTime,
    duration,
    playerError,
    play,
    pause,
    stop,
    togglePlay,
    seekTo,
    replayCurrent,
  };
}
