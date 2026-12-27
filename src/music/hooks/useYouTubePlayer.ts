import { useCallback, useEffect, useRef, useState } from 'react';
import type { MusicTrack } from '../../shared/musicPlayerTypes';

// YouTube IFrame API の最小型定義
interface YTPlayerInstance {
  loadVideoById: (videoId: string) => void;
  cueVideoById: (videoId: string) => void;
  playVideo: () => void;
  pauseVideo: () => void;
  seekTo: (seconds: number, allowSeekAhead?: boolean) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  setPlaybackRate: (rate: number) => void;
  destroy: () => void;
}

interface YTNamespace {
  Player: new (
    element: HTMLElement | string,
    options: {
      width?: string | number;
      height?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: (event: { data: number }) => void;
      };
    },
  ) => YTPlayerInstance;
  PlayerState: {
    ENDED: number;
    PLAYING: number;
    PAUSED: number;
    BUFFERING: number;
    CUED: number;
  };
}

declare global {
  interface Window {
    YT?: YTNamespace;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let apiLoadPromise: Promise<YTNamespace> | null = null;

/**
 * YouTube IFrame Player API を動的に 1 回だけ読み込む
 */
function loadYouTubeIframeApi(): Promise<YTNamespace> {
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (apiLoadPromise) {
    return apiLoadPromise;
  }
  apiLoadPromise = new Promise<YTNamespace>((resolve, reject) => {
    const existingScript = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    const previousReady = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      previousReady?.();
      if (window.YT?.Player) {
        resolve(window.YT);
      } else {
        reject(new Error('YouTube IFrame API の初期化に失敗しました。'));
      }
    };
    if (!existingScript) {
      const script = document.createElement('script');
      script.src = 'https://www.youtube.com/iframe_api';
      script.async = true;
      script.onerror = () => reject(new Error('YouTube IFrame API の読み込みに失敗しました。'));
      document.head.appendChild(script);
    }
  });
  return apiLoadPromise;
}

interface UseYouTubePlayerOptions {
  currentTrack: MusicTrack | null;
  playbackRate: number;
  autoPlayOnTrackChange: boolean;
  onTrackEnded: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
}

/**
 * YouTube IFrame Player API と MediaSession を統合管理するフック
 */
export function useYouTubePlayer({
  currentTrack,
  playbackRate,
  autoPlayOnTrackChange,
  onTrackEnded,
  onPrevTrack,
  onNextTrack,
}: UseYouTubePlayerOptions) {
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<YTPlayerInstance | null>(null);
  const lastVideoIdRef = useRef<string>('');
  const isFirstLoadRef = useRef(true);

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

  // プレイヤー初期化（1度だけマウントし、CD/動画モード切替で破棄しない）
  useEffect(() => {
    let disposed = false;

    void loadYouTubeIframeApi()
      .then((YT) => {
        if (disposed || !playerContainerRef.current) return;
        const mountTarget = document.createElement('div');
        mountTarget.style.width = '100%';
        mountTarget.style.height = '100%';
        playerContainerRef.current.innerHTML = '';
        playerContainerRef.current.appendChild(mountTarget);

        playerRef.current = new YT.Player(mountTarget, {
          width: '100%',
          height: '100%',
          playerVars: {
            playsinline: 1,
            rel: 0,
            modestbranding: 1,
            enablejsapi: 1,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (!disposed) {
                setIsReady(true);
                setPlayerError(null);
              }
            },
            onStateChange: (event) => {
              if (disposed || !window.YT) return;
              const { PLAYING, PAUSED, ENDED, CUED } = window.YT.PlayerState;
              if (event.data === PLAYING) {
                setIsPlaying(true);
                setPlayerError(null);
              } else if (event.data === PAUSED || event.data === CUED) {
                setIsPlaying(false);
              } else if (event.data === ENDED) {
                setIsPlaying(false);
                onTrackEndedRef.current();
              }
            },
            onError: (event) => {
              if (disposed) return;
              setIsPlaying(false);
              if (event.data === 101 || event.data === 150) {
                setPlayerError('この動画は埋め込み再生が制限されています。');
              } else if (event.data === 100) {
                setPlayerError('動画が見つからないか非公開になっています。');
              } else {
                setPlayerError(`再生エラーが発生しました (コード: ${event.data})`);
              }
            },
          },
        });
      })
      .catch((err) => {
        if (!disposed) {
          setPlayerError(err instanceof Error ? err.message : 'プレイヤーの初期化に失敗しました。');
        }
      });

    return () => {
      disposed = true;
      playerRef.current?.destroy();
      playerRef.current = null;
    };
  }, []);

  // 曲が変わったら動画を読み込む
  useEffect(() => {
    const player = playerRef.current;
    if (!isReady || !player) return;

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

    if (isFirstLoadRef.current && !autoPlayOnTrackChange) {
      player.cueVideoById(nextId);
    } else {
      player.loadVideoById(nextId);
    }
    isFirstLoadRef.current = false;
  }, [autoPlayOnTrackChange, currentTrack?.videoId, isReady]);

  // 再生速度を反映
  useEffect(() => {
    if (!isReady || !playerRef.current) return;
    try {
      playerRef.current.setPlaybackRate(playbackRate);
    } catch {
      // 未対応動画やロード直後は無視
    }
  }, [isReady, playbackRate, currentTrack?.videoId]);

  // 再生時間ポーリング
  useEffect(() => {
    if (!isReady) return;
    const timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      try {
        const cur = player.getCurrentTime();
        const dur = player.getDuration();
        if (Number.isFinite(cur)) setCurrentTime(cur);
        if (Number.isFinite(dur) && dur > 0) setDuration(dur);
      } catch {
        // 読み取りエラーは無視
      }
    }, 500);
    return () => window.clearInterval(timer);
  }, [isReady]);

  const play = useCallback(() => {
    playerRef.current?.playVideo();
  }, []);

  const pause = useCallback(() => {
    playerRef.current?.pauseVideo();
  }, []);

  const togglePlay = useCallback(() => {
    if (!playerRef.current) return;
    if (isPlaying) {
      playerRef.current.pauseVideo();
    } else {
      playerRef.current.playVideo();
    }
  }, [isPlaying]);

  const seekTo = useCallback((seconds: number) => {
    const safeSec = Math.max(0, seconds);
    playerRef.current?.seekTo(safeSec, true);
    setCurrentTime(safeSec);
  }, []);

  const replayCurrent = useCallback(() => {
    if (!playerRef.current) return;
    playerRef.current.seekTo(0, true);
    playerRef.current.playVideo();
    setCurrentTime(0);
  }, []);

  // Android ロック画面・通知・イヤホン操作向けの MediaSession 連携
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
