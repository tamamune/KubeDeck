import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ListPlus,
  LogIn,
  Play,
  Plus,
  RefreshCw,
  Shuffle,
} from 'lucide-react';
import type { MusicPlaylist, MusicTrack } from '../../shared/musicPlayerTypes';
import { getValidAccessToken } from '../services/googleWebAuth';
import { fetchMyPlaylists, fetchPlaylistTracks } from '../services/youtubeApi';

interface PlaylistsViewProps {
  isAuthenticated: boolean;
  lastPlaylistId: string;
  onSelectPlaylistId: (playlistId: string) => void;
  onPlayPlaylist: (tracks: MusicTrack[], startIndex?: number, shuffleStart?: boolean) => void;
  onAddNext: (track: MusicTrack) => void;
  onAddToEnd: (track: MusicTrack) => void;
  onOpenSettings: () => void;
}

/**
 * YouTube 再生リスト一覧および再生リスト詳細ビュー
 */
export const PlaylistsView: React.FC<PlaylistsViewProps> = ({
  isAuthenticated,
  lastPlaylistId,
  onSelectPlaylistId,
  onPlayPlaylist,
  onAddNext,
  onAddToEnd,
  onOpenSettings,
}) => {
  const [playlists, setPlaylists] = useState<MusicPlaylist[]>([]);
  const [selectedPlaylist, setSelectedPlaylist] = useState<MusicPlaylist | null>(null);
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPlaylists = useCallback(async () => {
    const token = await getValidAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const list = await fetchMyPlaylists(token);
      setPlaylists(list);
      if (lastPlaylistId && !selectedPlaylist) {
        const hit = list.find((p) => p.id === lastPlaylistId);
        if (hit) {
          setSelectedPlaylist(hit);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : '再生リストの取得に失敗しました。');
    } finally {
      setLoading(false);
    }
  }, [lastPlaylistId, selectedPlaylist]);

  const loadTracks = useCallback(async (playlist: MusicPlaylist) => {
    const token = await getValidAccessToken();
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const items = await fetchPlaylistTracks(token, playlist.id);
      setTracks(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : '楽曲一覧の取得に失敗しました。');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated && playlists.length === 0) {
      void loadPlaylists();
    }
  }, [isAuthenticated, loadPlaylists, playlists.length]);

  useEffect(() => {
    if (isAuthenticated && selectedPlaylist) {
      void loadTracks(selectedPlaylist);
    }
  }, [isAuthenticated, loadTracks, selectedPlaylist]);

  if (!isAuthenticated) {
    return (
      <section className="kd-page">
        <header className="kd-page-header">
          <h1>再生リスト</h1>
        </header>
        <div className="kd-empty-card">
          <LogIn size={40} />
          <h2>Google ログインが必要です</h2>
          <p>
            YouTube Data API で自分の再生リストを取得し、Google Drive（kubedeck-settings.json）に設定を統合保存します。
          </p>
          <button type="button" className="kd-primary-btn" onClick={onOpenSettings}>
            設定でログインする
          </button>
        </div>
      </section>
    );
  }

  if (selectedPlaylist) {
    return (
      <section className="kd-page">
        <header className="kd-page-header">
          <button
            type="button"
            className="kd-icon-btn"
            onClick={() => {
              setSelectedPlaylist(null);
              setTracks([]);
            }}
            aria-label="戻る"
          >
            <ChevronLeft size={22} />
          </button>
          <h1 className="kd-ellipsis">{selectedPlaylist.title}</h1>
          <button
            type="button"
            className="kd-icon-btn"
            onClick={() => void loadTracks(selectedPlaylist)}
            disabled={loading}
            aria-label="更新"
          >
            <RefreshCw size={18} className={loading ? 'is-spin' : ''} />
          </button>
        </header>

        <div className="kd-playlist-actions">
          <button
            type="button"
            className="kd-primary-btn"
            disabled={tracks.length === 0}
            onClick={() => onPlayPlaylist(tracks, 0, false)}
          >
            <Play size={16} fill="currentColor" /> すべて再生
          </button>
          <button
            type="button"
            className="kd-secondary-btn"
            disabled={tracks.length === 0}
            onClick={() => onPlayPlaylist(tracks, 0, true)}
          >
            <Shuffle size={16} /> シャッフル
          </button>
        </div>

        {error && <div className="kd-error-banner">{error}</div>}
        {loading && tracks.length === 0 && <p className="kd-muted-text">曲を読み込んでいます...</p>}

        <ul className="kd-list">
          {tracks.map((track, idx) => (
            <li key={`${track.videoId}-${idx}`} className="kd-list-item">
              <button
                type="button"
                className="kd-list-main"
                onClick={() => onPlayPlaylist(tracks, idx, false)}
              >
                <img src={track.thumbnailUrl} alt="" className="kd-list-thumb" />
                <div className="kd-list-texts">
                  <span className="kd-list-title">{track.title}</span>
                  <span className="kd-list-sub">{track.channelTitle}</span>
                </div>
              </button>
              <div className="kd-list-actions">
                <button
                  type="button"
                  className="kd-icon-btn"
                  onClick={() => onAddNext(track)}
                  title="次に再生"
                  aria-label="次に再生"
                >
                  <ListPlus size={18} />
                </button>
                <button
                  type="button"
                  className="kd-icon-btn"
                  onClick={() => onAddToEnd(track)}
                  title="キュー末尾に追加"
                  aria-label="キュー末尾に追加"
                >
                  <Plus size={18} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  return (
    <section className="kd-page">
      <header className="kd-page-header">
        <h1>再生リスト</h1>
        <button
          type="button"
          className="kd-icon-btn"
          onClick={() => void loadPlaylists()}
          disabled={loading}
          aria-label="再生リストを更新"
        >
          <RefreshCw size={18} className={loading ? 'is-spin' : ''} />
        </button>
      </header>

      {error && <div className="kd-error-banner">{error}</div>}
      {loading && playlists.length === 0 && <p className="kd-muted-text">再生リストを取得しています...</p>}

      {!loading && playlists.length === 0 && !error && (
        <div className="kd-empty-card">
          <p>再生リストが見つかりませんでした。</p>
          <button type="button" className="kd-secondary-btn" onClick={() => void loadPlaylists()}>
            再読み込み
          </button>
        </div>
      )}

      <div className="kd-playlist-grid">
        {playlists.map((pl) => (
          <button
            key={pl.id}
            type="button"
            className="kd-playlist-card"
            onClick={() => {
              onSelectPlaylistId(pl.id);
              setSelectedPlaylist(pl);
            }}
          >
            {pl.thumbnailUrl ? (
              <img src={pl.thumbnailUrl} alt="" className="kd-playlist-thumb" />
            ) : (
              <div className="kd-playlist-thumb is-empty" />
            )}
            <div className="kd-playlist-meta">
              <span className="kd-playlist-title">{pl.title}</span>
              <span className="kd-playlist-count">{pl.itemCount} 曲</span>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
};
