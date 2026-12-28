import React, { useCallback, useRef, useState } from 'react';
import {
  Disc3,
  ExternalLink,
  Heart,
  ListMusic,
  ListVideo,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  X,
} from 'lucide-react';
import type { MusicPlayerSettings, MusicTrack } from '../../shared/musicPlayerTypes';
import { QueueView } from '../../music/components/QueueView';
import { useMusicQueue } from '../../music/hooks/useMusicQueue';
import { ExtensionPlaylistsView } from './ExtensionPlaylistsView';
import { useDesktopAudioPlayer } from './useDesktopAudioPlayer';

type MiniDrawer = 'none' | 'queue' | 'playlists';

interface DesktopMiniPlayerProps {
  settings: MusicPlayerSettings;
  onUpdateMusicSettings: (patch: Partial<MusicPlayerSettings>) => void;
  onCloseDock: () => void;
}

/**
 * 秒数を m:ss 形式に整形する
 */
function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

/**
 * デスクトップ版専用：画面下部にドックするツールバー型ミニプレイヤー（音楽再生専用）
 * ※動画視聴は通常の YouTube /watch ページで開く
 */
export const DesktopMiniPlayer: React.FC<DesktopMiniPlayerProps> = ({
  settings,
  onUpdateMusicSettings,
  onCloseDock,
}) => {
  const [drawer, setDrawer] = useState<MiniDrawer>('none');
  const [autoPlayArmed, setAutoPlayArmed] = useState(false);

  const {
    queue,
    currentIndex,
    currentTrack,
    playPlaylist,
    playTrackAt,
    nextTrack,
    prevTrack,
    addNext,
    addToEnd,
    removeAt,
    moveItem,
    clearQueue,
  } = useMusicQueue(settings.repeatMode, settings.shuffle);

  const replayCurrentRef = useRef<() => void>(() => undefined);

  const handleTrackEnded = useCallback(() => {
    const result = nextTrack(false);
    if (result === 'replay') {
      replayCurrentRef.current();
    }
  }, [nextTrack]);

  const player = useDesktopAudioPlayer({
    currentTrack,
    playbackRate: settings.playbackRate,
    autoPlayOnTrackChange: autoPlayArmed,
    onTrackEnded: handleTrackEnded,
    onPrevTrack: prevTrack,
    onNextTrack: () => {
      setAutoPlayArmed(true);
      void nextTrack(true);
    },
  });
  replayCurrentRef.current = player.replayCurrent;

  const isFavorite = currentTrack
    ? settings.favoriteTracks.some((t) => t.videoId === currentTrack.videoId)
    : false;

  const handleToggleFavorite = useCallback(() => {
    if (!currentTrack) return;
    const exists = settings.favoriteTracks.some((t) => t.videoId === currentTrack.videoId);
    const favoriteTracks = exists
      ? settings.favoriteTracks.filter((t) => t.videoId !== currentTrack.videoId)
      : [currentTrack, ...settings.favoriteTracks];
    onUpdateMusicSettings({ favoriteTracks });
  }, [currentTrack, onUpdateMusicSettings, settings.favoriteTracks]);

  const handleToggleHidePlaylist = useCallback(
    (playlistId: string) => {
      const exists = settings.hiddenPlaylistIds.includes(playlistId);
      const hiddenPlaylistIds = exists
        ? settings.hiddenPlaylistIds.filter((id) => id !== playlistId)
        : [...settings.hiddenPlaylistIds, playlistId];
      onUpdateMusicSettings({ hiddenPlaylistIds });
    },
    [onUpdateMusicSettings, settings.hiddenPlaylistIds],
  );

  const handlePlayPlaylist = useCallback(
    (tracks: MusicTrack[], startIndex = 0, shuffleStart = false) => {
      setAutoPlayArmed(true);
      const safeIndex = Math.min(Math.max(0, startIndex), Math.max(0, tracks.length - 1));
      const sameTrack = !shuffleStart && tracks[safeIndex]?.videoId === currentTrack?.videoId;
      playPlaylist(tracks, startIndex, shuffleStart);
      if (sameTrack) {
        player.play();
      }
      setDrawer('none');
    },
    [currentTrack?.videoId, playPlaylist, player],
  );

  const handlePlayTrackAt = useCallback(
    (index: number) => {
      setAutoPlayArmed(true);
      const sameTrack = queue[index]?.videoId === currentTrack?.videoId;
      playTrackAt(index);
      if (sameTrack) {
        player.play();
      }
    },
    [currentTrack?.videoId, playTrackAt, player, queue],
  );

  const handleOpenWatchPage = useCallback(() => {
    if (!currentTrack) return;
    const sec = Math.floor(player.currentTime);
    const tParam = sec > 2 ? `&t=${sec}s` : '';
    player.pause();
    window.location.href = `/watch?v=${encodeURIComponent(currentTrack.videoId)}${tParam}`;
  }, [currentTrack, player]);

  const handleCycleRepeat = useCallback(() => {
    const order: Array<MusicPlayerSettings['repeatMode']> = ['off', 'all', 'one'];
    const next = order[(order.indexOf(settings.repeatMode) + 1) % order.length];
    onUpdateMusicSettings({ repeatMode: next });
  }, [onUpdateMusicSettings, settings.repeatMode]);

  const handleClose = useCallback(() => {
    player.stop();
    setDrawer('none');
    onCloseDock();
  }, [onCloseDock, player]);

  const toggleDrawer = (target: MiniDrawer) => {
    setDrawer((prev) => (prev === target ? 'none' : target));
  };

  return (
    <div className="kd-dmini-root" data-theme={settings.theme === 'light' ? 'light' : 'dark'}>
      {drawer !== 'none' && (
        <div className="kd-dmini-drawer" role="dialog" aria-label={drawer === 'queue' ? '再生キュー' : '再生リスト'}>
          <div className="kd-dmini-drawer-header">
            <span className="kd-dmini-drawer-title">
              {drawer === 'queue' ? `再生キュー (${queue.length})` : '再生リスト・ライブラリ'}
            </span>
            <button
              type="button"
              className="kd-dmini-icon-btn"
              onClick={() => setDrawer('none')}
              aria-label="閉じる"
              title="閉じる"
            >
              <X size={16} />
            </button>
          </div>
          <div className="kd-dmini-drawer-body">
            {drawer === 'queue' && (
              <QueueView
                queue={queue}
                currentIndex={currentIndex}
                onPlayTrackAt={handlePlayTrackAt}
                onMoveItem={moveItem}
                onRemoveAt={removeAt}
                onClearQueue={clearQueue}
              />
            )}
            {drawer === 'playlists' && (
              <ExtensionPlaylistsView
                mode="all"
                lastPlaylistId={settings.lastPlaylistId}
                hiddenPlaylistIds={settings.hiddenPlaylistIds}
                onToggleHidePlaylist={handleToggleHidePlaylist}
                onSelectPlaylistId={(lastPlaylistId) => onUpdateMusicSettings({ lastPlaylistId })}
                onPlayPlaylist={handlePlayPlaylist}
                onAddNext={addNext}
                onAddToEnd={addToEnd}
                showTrendingMusicApi
                autoOpenLastPlaylist={false}
              />
            )}
          </div>
        </div>
      )}

      <div className="kd-dmini-bar">
        {/* 左：曲情報 */}
        <div className="kd-dmini-left">
          {currentTrack ? (
            <>
              <img
                src={currentTrack.thumbnailUrl}
                alt=""
                className={`kd-dmini-thumb ${player.isPlaying && settings.cdSpinEnabled ? 'is-spinning' : ''}`}
              />
              <div className="kd-dmini-meta">
                <span className="kd-dmini-title" title={currentTrack.title}>
                  {currentTrack.title}
                </span>
                {player.playerError ? (
                  <span className="kd-dmini-error" title={player.playerError}>
                    {player.playerError}
                  </span>
                ) : (
                  <span className="kd-dmini-artist" title={currentTrack.channelTitle}>
                    {currentTrack.channelTitle}
                  </span>
                )}
              </div>
              <button
                type="button"
                className={`kd-dmini-icon-btn ${isFavorite ? 'is-fav' : ''}`}
                onClick={handleToggleFavorite}
                aria-label={isFavorite ? 'お気に入り解除' : 'お気に入り登録'}
                title={isFavorite ? 'お気に入り解除' : 'お気に入り登録'}
              >
                <Heart size={16} fill={isFavorite ? 'currentColor' : 'none'} />
              </button>
            </>
          ) : (
            <div className="kd-dmini-empty">
              <Disc3 size={18} />
              <span>再生リストから曲を選んでください</span>
            </div>
          )}
        </div>

        {/* 中央：再生操作・シークバー */}
        <div className="kd-dmini-center">
          <div className="kd-dmini-controls">
            <button
              type="button"
              className={`kd-dmini-icon-btn ${settings.shuffle ? 'is-accent' : ''}`}
              onClick={() => onUpdateMusicSettings({ shuffle: !settings.shuffle })}
              aria-label="シャッフル"
              title={settings.shuffle ? 'シャッフル ON' : 'シャッフル OFF'}
            >
              <Shuffle size={15} />
            </button>
            <button
              type="button"
              className="kd-dmini-icon-btn"
              onClick={() => {
                setAutoPlayArmed(true);
                prevTrack();
              }}
              disabled={!currentTrack}
              aria-label="前の曲"
              title="前の曲"
            >
              <SkipBack size={16} />
            </button>
            <button
              type="button"
              className="kd-dmini-play-btn"
              onClick={() => {
                if (!player.isPlaying) setAutoPlayArmed(true);
                player.togglePlay();
              }}
              disabled={!currentTrack}
              aria-label={player.isPlaying ? '一時停止' : '再生'}
              title={player.isPlaying ? '一時停止' : '再生'}
            >
              {player.isPlaying ? (
                <Pause size={17} fill="currentColor" />
              ) : (
                <Play size={17} fill="currentColor" />
              )}
            </button>
            <button
              type="button"
              className="kd-dmini-icon-btn"
              onClick={() => {
                setAutoPlayArmed(true);
                void nextTrack(true);
              }}
              disabled={!currentTrack}
              aria-label="次の曲"
              title="次の曲"
            >
              <SkipForward size={16} />
            </button>
            <button
              type="button"
              className={`kd-dmini-icon-btn ${settings.repeatMode !== 'off' ? 'is-accent' : ''}`}
              onClick={handleCycleRepeat}
              aria-label="リピート"
              title={
                settings.repeatMode === 'one'
                  ? '1曲リピート'
                  : settings.repeatMode === 'all'
                    ? '全曲リピート'
                    : 'リピート OFF'
              }
            >
              {settings.repeatMode === 'one' ? <Repeat1 size={15} /> : <Repeat size={15} />}
            </button>
          </div>

          <div className="kd-dmini-seek-row">
            <span className="kd-dmini-time">{formatTime(player.currentTime)}</span>
            <input
              type="range"
              className="kd-dmini-seek"
              min={0}
              max={player.duration > 0 ? player.duration : 1}
              step={0.5}
              value={Math.min(player.currentTime, player.duration > 0 ? player.duration : 1)}
              disabled={!currentTrack || player.duration <= 0}
              onChange={(e) => player.seekTo(Number(e.target.value))}
              aria-label="再生位置"
            />
            <span className="kd-dmini-time">{formatTime(player.duration)}</span>
          </div>
        </div>

        {/* 右：動画で見る・キュー・リスト・閉じる */}
        <div className="kd-dmini-right">
          {currentTrack && (
            <button
              type="button"
              className="kd-dmini-watch-btn"
              onClick={handleOpenWatchPage}
              title="通常の YouTube 再生画面で動画を見る"
            >
              <ExternalLink size={14} />
              <span>動画で見る</span>
            </button>
          )}
          <button
            type="button"
            className={`kd-dmini-pill-btn ${drawer === 'queue' ? 'is-active' : ''}`}
            onClick={() => toggleDrawer('queue')}
            title="再生キューを開く"
          >
            <ListMusic size={15} />
            <span>{queue.length}</span>
          </button>
          <button
            type="button"
            className={`kd-dmini-pill-btn ${drawer === 'playlists' ? 'is-active' : ''}`}
            onClick={() => toggleDrawer('playlists')}
            title="再生リストを開く"
          >
            <ListVideo size={15} />
            <span>リスト</span>
          </button>
          <button
            type="button"
            className="kd-dmini-icon-btn"
            onClick={handleClose}
            aria-label="ミニプレイヤーを閉じる"
            title="閉じる"
          >
            <X size={17} />
          </button>
        </div>
      </div>
    </div>
  );
};
