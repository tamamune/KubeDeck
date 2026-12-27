import React, { useCallback, useEffect, useState } from 'react';
import {
  Disc3,
  Library,
  ListMusic,
  ListVideo,
  Pause,
  Play,
  X,
} from 'lucide-react';
import type { MusicPlayerSettings, MusicTrack } from '../../shared/musicPlayerTypes';
import { PlayerView } from '../../music/components/PlayerView';
import { QueueView } from '../../music/components/QueueView';
import { useMusicQueue } from '../../music/hooks/useMusicQueue';
import { syncYouTubeThemeDataset } from '../mobilePivotBar';
import { ExtensionPlaylistsView } from './ExtensionPlaylistsView';
import { useEmbedYouTubePlayer } from './useEmbedYouTubePlayer';

type DockTab = 'player' | 'playlists' | 'queue' | 'library';

interface MusicDockAppProps {
  settings: MusicPlayerSettings;
  onUpdateMusicSettings: (patch: Partial<MusicPlayerSettings>) => void;
  onCloseDock: () => void;
}

/**
 * YouTube ホーム画面の右側に統合表示する KubeDeck ミュージックプレイヤー
 * ※設定は KubeDeck 本体の ExtensionSettings.musicPlayer に直結し、Google Drive へ自動同期される
 */
export const MusicDockApp: React.FC<MusicDockAppProps> = ({
  settings,
  onUpdateMusicSettings,
  onCloseDock,
}) => {
  const [activeTab, setActiveTab] = useState<DockTab>('player');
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

  const handleTrackEnded = useCallback(() => {
    const result = nextTrack(false);
    if (result === 'replay') {
      player.replayCurrent();
    }
  }, [nextTrack]);

  const player = useEmbedYouTubePlayer({
    currentTrack,
    playbackRate: settings.playbackRate,
    thumbnailMode: settings.thumbnailMode,
    autoPlayOnTrackChange: autoPlayArmed,
    onTrackEnded: handleTrackEnded,
    onPrevTrack: prevTrack,
    onNextTrack: () => {
      setAutoPlayArmed(true);
      void nextTrack(true);
    },
  });

  // ライブラリが非表示にされたらプレイヤーへ戻す
  useEffect(() => {
    if (!settings.showLibrary && activeTab === 'library') {
      setActiveTab('player');
    }
  }, [activeTab, settings.showLibrary]);

  const isFavorite = currentTrack
    ? settings.favoriteTracks.some((t) => t.videoId === currentTrack.videoId)
    : false;

  const handleToggleFavorite = useCallback(
    (track: MusicTrack) => {
      const exists = settings.favoriteTracks.some((t) => t.videoId === track.videoId);
      const favoriteTracks = exists
        ? settings.favoriteTracks.filter((t) => t.videoId !== track.videoId)
        : [track, ...settings.favoriteTracks];
      onUpdateMusicSettings({ favoriteTracks });
    },
    [onUpdateMusicSettings, settings.favoriteTracks],
  );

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
      playPlaylist(tracks, startIndex, shuffleStart);
      setActiveTab('player');
    },
    [playPlaylist],
  );

  const handlePlayTrackAt = useCallback(
    (index: number) => {
      setAutoPlayArmed(true);
      playTrackAt(index);
      setActiveTab('player');
    },
    [playTrackAt],
  );

  const showMiniBar = activeTab !== 'player' && currentTrack !== null;

  const isDark = syncYouTubeThemeDataset();

  return (
    <div className="kd-dock-shell" data-theme={isDark ? 'dark' : 'light'}>
      <header className="kd-dock-header">
        <div className="kd-dock-brand">
          <Disc3 size={17} />
          <span>KubeDeck Music</span>
        </div>
        <button
          type="button"
          className="kd-icon-btn"
          onClick={onCloseDock}
          aria-label="ミュージックパネルを閉じる"
          title="閉じる"
        >
          <X size={18} />
        </button>
      </header>

      <main className="kd-main">
        <div className={`kd-tab-panel ${activeTab === 'player' ? 'is-visible' : 'is-hidden'}`}>
          <PlayerView
            currentTrack={currentTrack}
            queueLength={queue.length}
            isPlaying={player.isPlaying}
            currentTime={player.currentTime}
            duration={player.duration}
            playerError={player.playerError}
            settings={settings}
            isFavorite={isFavorite}
            playerContainerRef={player.playerContainerRef}
            syncStatus="idle"
            lastSyncedAt={null}
            onUpdateSettings={onUpdateMusicSettings}
            onTogglePlay={player.togglePlay}
            onPrevTrack={prevTrack}
            onNextTrack={() => {
              setAutoPlayArmed(true);
              void nextTrack(true);
            }}
            onSeekTo={player.seekTo}
            onToggleFavorite={() => {
              if (currentTrack) handleToggleFavorite(currentTrack);
            }}
            onOpenQueue={() => setActiveTab('queue')}
            onSyncNow={() => onUpdateMusicSettings({})}
          />
        </div>

        {activeTab === 'playlists' && (
          <ExtensionPlaylistsView
            mode="playlists"
            lastPlaylistId={settings.lastPlaylistId}
            hiddenPlaylistIds={settings.hiddenPlaylistIds}
            onToggleHidePlaylist={handleToggleHidePlaylist}
            onSelectPlaylistId={(lastPlaylistId) => onUpdateMusicSettings({ lastPlaylistId })}
            onPlayPlaylist={handlePlayPlaylist}
            onAddNext={addNext}
            onAddToEnd={addToEnd}
          />
        )}

        {activeTab === 'queue' && (
          <QueueView
            queue={queue}
            currentIndex={currentIndex}
            onPlayTrackAt={handlePlayTrackAt}
            onMoveItem={moveItem}
            onRemoveAt={removeAt}
            onClearQueue={clearQueue}
          />
        )}

        {activeTab === 'library' && settings.showLibrary && (
          <ExtensionPlaylistsView
            mode="library"
            lastPlaylistId={settings.lastPlaylistId}
            hiddenPlaylistIds={settings.hiddenPlaylistIds}
            onToggleHidePlaylist={handleToggleHidePlaylist}
            onSelectPlaylistId={(lastPlaylistId) => onUpdateMusicSettings({ lastPlaylistId })}
            onPlayPlaylist={handlePlayPlaylist}
            onAddNext={addNext}
            onAddToEnd={addToEnd}
            onHideLibrary={() => onUpdateMusicSettings({ showLibrary: false })}
          />
        )}
      </main>

      {showMiniBar && currentTrack && (
        <div className="kd-mini-bar" onClick={() => setActiveTab('player')}>
          <img
            src={currentTrack.thumbnailUrl}
            alt=""
            className={`kd-mini-disc ${player.isPlaying && settings.cdSpinEnabled ? 'is-spinning' : ''}`}
          />
          <div className="kd-mini-texts">
            <span className="kd-list-title">{currentTrack.title}</span>
            <span className="kd-list-sub">{currentTrack.channelTitle}</span>
          </div>
          <button
            type="button"
            className="kd-icon-btn"
            onClick={(e) => {
              e.stopPropagation();
              player.togglePlay();
            }}
            aria-label={player.isPlaying ? '一時停止' : '再生'}
          >
            {player.isPlaying ? <Pause size={18} fill="currentColor" /> : <Play size={18} fill="currentColor" />}
          </button>
        </div>
      )}

      <nav className="kd-bottom-nav" aria-label="ミュージックナビゲーション">
        <button
          type="button"
          className={activeTab === 'player' ? 'is-active' : ''}
          onClick={() => setActiveTab('player')}
        >
          <Disc3 size={18} />
          <span>再生</span>
        </button>
        <button
          type="button"
          className={activeTab === 'queue' ? 'is-active' : ''}
          onClick={() => setActiveTab('queue')}
        >
          <ListMusic size={18} />
          <span>キュー</span>
        </button>
        <button
          type="button"
          className={activeTab === 'playlists' ? 'is-active' : ''}
          onClick={() => setActiveTab('playlists')}
        >
          <ListVideo size={18} />
          <span>リスト</span>
        </button>
        {settings.showLibrary && (
          <button
            type="button"
            className={activeTab === 'library' ? 'is-active' : ''}
            onClick={() => setActiveTab('library')}
          >
            <Library size={18} />
            <span>ライブラリ</span>
          </button>
        )}
      </nav>
    </div>
  );
};
