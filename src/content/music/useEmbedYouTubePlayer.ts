import { useCallback, useEffect, useRef, useState } from 'react';
import type { MusicTrack, ThumbnailMode } from '../../shared/musicPlayerTypes';

interface UseEmbedYouTubePlayerOptions {
  currentTrack: MusicTrack | null;
  playbackRate: number;
  thumbnailMode: ThumbnailMode;
  autoPlayOnTrackChange: boolean;
  onTrackEnded: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
}

const ALLOWED_ORIGINS = new Set([
  'https://www.youtube.com',
  'https://www.youtube-nocookie.com',
]);

/**
 * YouTube 単一 /embed/{videoId} iframe + postMessage 制御フック
 * ※CD画像 / 動画の切替でも iframe をアンマウントしないため音声再生が途切れない
 */
export function useEmbedYouTubePlayer({
  currentTrack,
  playbackRate,
  thumbnailMode: _thumbnailMode,
  autoPlayOnTrackChange,
  onTrackEnded,
  onPrevTrack,
  onNextTrack,
}: UseEmbedYouTubePlayerOptions) {
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);
  const lastVideoIdRef = useRef<string>('');
  const isFirstLoadRef = useRef(true);
  const isReadyRef = useRef(false);

  const [isReady, setIsReady] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playerError, setPlayerError] = useState<string | null>(null);

  const onTrackEndedRef = useRef(onTrackEnded);
  onTrackEndedRef.current = onTrackEnded;
  const onPrevTrackRef = useRef(onPrevTrack);
  onPrevTrackRef.current = onPrevTrack;
  const onNextTrackRef = useRef(onNextTrack);
  onNextTrackRef.current = onNextTrack;

  /**
   * 埋め込み iframe へ YouTube Player API コマンドを送信する
   */
  const sendCommand = useCallback((func: string, args: unknown[] = []) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(
        JSON.stringify({ event: 'command', func, args }),
        'https://www.youtube.com',
      );
    } catch {
      // 未準備時は無視
    }
  }, []);

  /**
   * listening 通知を送り、iframe からの状態イベントを受信開始する
   */
  const sendListening = useCallback(() => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(JSON.stringify({ event: 'listening' }), 'https://www.youtube.com');
    } catch {
      // 無視
    }
  }, []);

  // iframe からの onReady / onStateChange / infoDelivery / onError メッセージを購読
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (!ALLOWED_ORIGINS.has(event.origin)) return;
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
        isReadyRef.current = true;
        setIsReady(true);
        setPlayerError(null);
        return;
      }

      if (eventType === 'onError') {
        const code = Number(payload.info);
        setIsPlaying(false);
        if (code === 101 || code === 150 || code === 152) {
          setPlayerError(
            'この動画は埋め込み再生が制限されています（スキップするか YouTube で視聴してください）。',
          );
        } else if (code === 100) {
          setPlayerError('動画が見つからないか非公開になっています。');
        } else {
          setPlayerError(`再生エラーが発生しました (コード: ${code})`);
        }
        return;
      }

      if (eventType === 'onStateChange') {
        const state = Number(payload.info);
        if (state === 1) {
          setIsPlaying(true);
          setPlayerError(null);
        } else if (state === 2 || state === 5) {
          setIsPlaying(false);
        } else if (state === 0) {
          setIsPlaying(false);
          onTrackEndedRef.current();
        }
        return;
      }

      if (eventType === 'infoDelivery' && payload.info && typeof payload.info === 'object') {
        const info = payload.info as Record<string, unknown>;
        if (typeof info.playerState === 'number') {
          if (info.playerState === 1) {
            setIsPlaying(true);
            setPlayerError(null);
          } else if (info.playerState === 2 || info.playerState === 5) {
            setIsPlaying(false);
          } else if (info.playerState === 0) {
            setIsPlaying(false);
            onTrackEndedRef.current();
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
  }, []);

  // 曲が切り替わったら単一 iframe を作成または loadVideoById / cueVideoById で切替
  useEffect(() => {
    const container = playerContainerRef.current;
    if (!container) return;

    const nextId = currentTrack?.videoId || '';
    if (!nextId) {
      lastVideoIdRef.current = '';
      setIsPlaying(false);
      setCurrentTime(0);
      setDuration(0);
      return;
    }

    if (nextId === lastVideoIdRef.current) return;
    lastVideoIdRef.current = nextId;
    setPlayerError(null);
    setCurrentTime(0);
    setDuration(0);

    const shouldAutoPlay = !isFirstLoadRef.current || autoPlayOnTrackChange;
    isFirstLoadRef.current = false;

    if (!iframeRef.current) {
      const iframe = document.createElement('iframe');
      const params = new URLSearchParams({
        enablejsapi: '1',
        playsinline: '1',
        rel: '0',
        autoplay: shouldAutoPlay ? '1' : '0',
        origin: window.location.origin,
      });
      iframe.src = `https://www.youtube.com/embed/${encodeURIComponent(nextId)}?${params.toString()}`;
      iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
      iframe.allowFullscreen = true;
      iframe.style.width = '100%';
      iframe.style.height = '100%';
      iframe.style.border = '0';
      iframe.title = 'KubeDeck Music Player';
      iframe.addEventListener('load', () => {
        isReadyRef.current = true;
        setIsReady(true);
        sendListening();
        window.setTimeout(() => sendListening(), 400);
        window.setTimeout(() => sendCommand('setPlaybackRate', [playbackRate]), 500);
      });
      container.innerHTML = '';
      container.appendChild(iframe);
      iframeRef.current = iframe;
      return;
    }

    if (isReadyRef.current) {
      sendCommand(shouldAutoPlay ? 'loadVideoById' : 'cueVideoById', [nextId]);
    }
  }, [autoPlayOnTrackChange, currentTrack?.videoId, playbackRate, sendCommand, sendListening]);

  // 再生速度の反映
  useEffect(() => {
    if (!isReady) return;
    sendCommand('setPlaybackRate', [playbackRate]);
  }, [isReady, playbackRate, sendCommand]);

  const play = useCallback(() => {
    sendCommand('playVideo');
    setIsPlaying(true);
  }, [sendCommand]);

  const pause = useCallback(() => {
    sendCommand('pauseVideo');
    setIsPlaying(false);
  }, [sendCommand]);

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
      sendCommand('seekTo', [safe, true]);
      setCurrentTime(safe);
    },
    [sendCommand],
  );

  const replayCurrent = useCallback(() => {
    sendCommand('seekTo', [0, true]);
    sendCommand('playVideo');
    setCurrentTime(0);
    setIsPlaying(true);
  }, [sendCommand]);

  // Android 通知・ロック画面・イヤホン操作向け MediaSession 連携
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
    playerContainerRef,
    isReady,
    isPlaying,
    currentTime,
    duration,
    playerError,
    play,
    pause,
    togglePlay,
    seekTo,
    replayCurrent,
  };
}
