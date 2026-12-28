import React, { useCallback, useEffect, useState } from 'react';
import {
  Disc3,
  Library,
  ListMusic,
  ListVideo,
  Pause,
  Play,
  Settings,
} from 'lucide-react';
import type { MusicTrack } from '../shared/musicPlayerTypes';
import { LibraryView } from './components/LibraryView';
import { PlayerView } from './components/PlayerView';
import { PlaylistsView } from './components/PlaylistsView';
import { QueueView } from './components/QueueView';
import { SettingsView } from './components/SettingsView';
import { useMobileResumeSync } from './hooks/useMobileResumeSync';
import { useMusicQueue } from './hooks/useMusicQueue';
import { useMusicSettings } from './hooks/useMusicSettings';
import { useYouTubePlayer } from './hooks/useYouTubePlayer';
import {
  pullHandoffFromDrive,
  type MobileHandoffData,
} from './services/driveSync';
import {
  clearAuthTokens,
  getValidAccessToken,
  handleOAuthCallbackIfPresent,
  loadAuthState,
  startGoogleLogin,
  type MusicAuthState,
} from './services/googleWebAuth';

type ActiveTab = 'player' | 'playlists' | 'queue' | 'library' | 'settings';

/**
 * KubeDeck Music（Android / PWA 対応ミュージックプレイヤー）ルートコンポーネント
 */
export const App: React.FC = () => {
  const [auth, setAuth] = useState<MusicAuthState>(() => loadAuthState());
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ActiveTab>('player');
  const [autoPlayArmed, setAutoPlayArmed] = useState(false);
  const [handoff, setHandoff] = useState<MobileHandoffData | null>(null);
  const [handoffLoading, setHandoffLoading] = useState(false);
  const [handoffError, setHandoffError] = useState<string | null>(null);

  const isAuthenticated = Boolean(auth.accessToken || auth.refreshToken);

  const refreshHandoff = useCallback(async () => {
    if (!isAuthenticated) return;
    setHandoffLoading(true);
    setHandoffError(null);
    try {
      const token = await getValidAccessToken();
      if (!token) {
        setHandoffError('認証トークンの取得に失敗しました。再ログインしてください。');
        return;
      }
      const data = await pullHandoffFromDrive(token);
      setHandoff(data);
    } catch (err) {
      setHandoffError(err instanceof Error ? err.message : '引き継ぎデータの取得に失敗しました。');
    } finally {
      setHandoffLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (activeTab === 'library' && isAuthenticated && !handoff && !handoffLoading) {
      void refreshHandoff();
    }
  }, [activeTab, isAuthenticated, handoff, handoffLoading, refreshHandoff]);

  const {
    settings,
    updateSettings,
    toggleFavorite,
    isFavorite,
    autoSync,
    setAutoSync,
    syncStatus,
    lastSyncedAt,
    syncError,
    pullFromDrive,
    pushToDrive,
  } = useMusicSettings(isAuthenticated);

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

  const player = useYouTubePlayer({
    currentTrack,
    playbackRate: settings.playbackRate,
    autoPlayOnTrackChange: autoPlayArmed,
    onTrackEnded: handleTrackEnded,
    onPrevTrack: prevTrack,
    onNextTrack: () => {
      void nextTrack(true);
    },
  });

  // モバイル側で再生した続き位置を Google Drive 経由で PC 側へ逆同期
  const { lastResumePushAt } = useMobileResumeSync({
    isAuthenticated,
    currentTrack,
    isPlaying: player.isPlaying,
    currentTime: player.currentTime,
    duration: player.duration,
    onSynced: (resumeWatchList, updatedAt) => {
      setHandoff((prev) => (prev ? { ...prev, resumeWatchList, updatedAt } : prev));
    },
  });

  // OAuth コールバック処理
  useEffect(() => {
    void handleOAuthCallbackIfPresent().then((res) => {
      if (res.handled) {
        setAuth(res.auth);
        setAuthError(res.error);
        if (!res.error && (res.auth.accessToken || res.auth.refreshToken)) {
          setActiveTab('playlists');
        }
      }
    });
  }, []);

  // テーマ反映
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'system') {
      const prefersLight = window.matchMedia('(prefers-color-scheme: light)').matches;
      root.dataset.theme = prefersLight ? 'light' : 'dark';
    } else {
      root.dataset.theme = settings.theme;
    }
  }, [settings.theme]);

  // ライブラリを非表示にしたとき、ライブラリタブを開いていたらプレイヤーへ戻す
  useEffect(() => {
    if (!settings.showLibrary && activeTab === 'library') {
      setActiveTab('player');
    }
  }, [activeTab, settings.showLibrary]);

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

  const handleStartLogin = useCallback(async (clientId: string, clientSecret: string) => {
    setAuthError(null);
    await startGoogleLogin(clientId, clientSecret);
  }, []);

  const handleLogout = useCallback(() => {
    const next = clearAuthTokens();
    setAuth(next);
    setAuthError(null);
  }, []);

  const handleSyncNow = useCallback(() => {
    void pushToDrive();
  }, [pushToDrive]);

  const showMiniBar = activeTab !== 'player' && currentTrack !== null;

  return (
    <div className="kd-app">
      {/* PlayerView は YouTube IFrame を常時保持するため CSS で表示切替のみ行う */}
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
            isFavorite={currentTrack ? isFavorite(currentTrack.videoId) : false}
            playerContainerRef={player.playerContainerRef}
            syncStatus={syncStatus}
            lastSyncedAt={lastSyncedAt}
            onUpdateSettings={updateSettings}
            onTogglePlay={player.togglePlay}
            onPrevTrack={prevTrack}
            onNextTrack={() => {
              setAutoPlayArmed(true);
              void nextTrack(true);
            }}
            onSeekTo={player.seekTo}
            onToggleFavorite={() => {
              if (currentTrack) toggleFavorite(currentTrack);
            }}
            onOpenQueue={() => setActiveTab('queue')}
            onSyncNow={handleSyncNow}
          />
        </div>

        {activeTab === 'playlists' && (
          <PlaylistsView
            isAuthenticated={isAuthenticated}
            lastPlaylistId={settings.lastPlaylistId}
            onSelectPlaylistId={(playlistId) => updateSettings({ lastPlaylistId: playlistId })}
            onPlayPlaylist={handlePlayPlaylist}
            onAddNext={addNext}
            onAddToEnd={addToEnd}
            onOpenSettings={() => setActiveTab('settings')}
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
          <LibraryView
            favoriteTracks={settings.favoriteTracks}
            isAuthenticated={isAuthenticated}
            handoff={handoff}
            handoffLoading={handoffLoading}
            handoffError={handoffError}
            lastResumePushAt={lastResumePushAt}
            onRefreshHandoff={() => void refreshHandoff()}
            onPlayPlaylist={(tracks, startIndex) => handlePlayPlaylist(tracks, startIndex, false)}
            onToggleFavorite={toggleFavorite}
            onHideLibrary={() => updateSettings({ showLibrary: false })}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            auth={auth}
            authError={authError}
            settings={settings}
            autoSync={autoSync}
            syncStatus={syncStatus}
            lastSyncedAt={lastSyncedAt}
            syncError={syncError}
            onUpdateSettings={updateSettings}
            onStartLogin={handleStartLogin}
            onLogout={handleLogout}
            onSetAutoSync={setAutoSync}
            onPullDrive={pullFromDrive}
            onPushDrive={pushToDrive}
          />
        )}
      </main>

      {/* プレイヤー以外のタブで表示されるミニプレイヤーバー */}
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
            {player.isPlaying ? <Pause size={20} fill="currentColor" /> : <Play size={20} fill="currentColor" />}
          </button>
        </div>
      )}

      {/* 下部固定ナビゲーション */}
      <nav className="kd-bottom-nav" aria-label="メインナビゲーション">
        <button
          type="button"
          className={activeTab === 'player' ? 'is-active' : ''}
          onClick={() => setActiveTab('player')}
        >
          <Disc3 size={20} />
          <span>再生</span>
        </button>
        <button
          type="button"
          className={activeTab === 'queue' ? 'is-active' : ''}
          onClick={() => setActiveTab('queue')}
        >
          <ListMusic size={20} />
          <span>キュー</span>
        </button>
        <button
          type="button"
          className={activeTab === 'playlists' ? 'is-active' : ''}
          onClick={() => setActiveTab('playlists')}
        >
          <ListVideo size={20} />
          <span>リスト</span>
        </button>
        {settings.showLibrary && (
          <button
            type="button"
            className={activeTab === 'library' ? 'is-active' : ''}
            onClick={() => setActiveTab('library')}
          >
            <Library size={20} />
            <span>ライブラリ</span>
          </button>
        )}
        <button
          type="button"
          className={activeTab === 'settings' ? 'is-active' : ''}
          onClick={() => setActiveTab('settings')}
        >
          <Settings size={20} />
          <span>設定</span>
        </button>
      </nav>
    </div>
  );
};
