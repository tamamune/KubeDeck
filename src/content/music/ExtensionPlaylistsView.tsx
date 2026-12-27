import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  ListPlus,
  Play,
  Plus,
  RefreshCw,
  Shuffle,
} from 'lucide-react';
import type {
  TrendingApiResult,
  TrendingRankingItem,
} from '../../background/trendingRankingService';
import type { MusicTrack } from '../../shared/musicPlayerTypes';
import {
  fetchPlaylistVideos,
  fetchUserPlaylists,
  type PlaylistSummary,
  type PlaylistVideoItem,
} from '../playlistFetcher';

interface ExtensionPlaylistsViewProps {
  mode: 'playlists' | 'library' | 'all';
  lastPlaylistId: string;
  hiddenPlaylistIds: string[];
  onToggleHidePlaylist: (playlistId: string) => void;
  onSelectPlaylistId: (playlistId: string) => void;
  onPlayPlaylist: (tracks: MusicTrack[], startIndex?: number, shuffleStart?: boolean) => void;
  onAddNext: (track: MusicTrack) => void;
  onAddToEnd: (track: MusicTrack) => void;
  onHideLibrary?: () => void;
  /** 急上昇音楽（YouTube Data API v3）セクションを一覧下部に表示するか */
  showTrendingMusicApi?: boolean;
  /** 前回選択した再生リストを自動で詳細表示するか（デフォルト true） */
  autoOpenLastPlaylist?: boolean;
}

const COLLAPSE_STORAGE_KEY = 'kd_music_sections_collapsed_v1';
type CollapsibleSectionKey = 'playlists' | 'library' | 'trending';
type CollapsedSectionsState = Record<CollapsibleSectionKey, boolean>;

const DEFAULT_COLLAPSED_SECTIONS: CollapsedSectionsState = {
  playlists: false,
  library: false,
  trending: false,
};

/**
 * 保存済みのセクション折りたたみ状態を読み込む
 */
function loadCollapsedSections(): CollapsedSectionsState {
  try {
    const raw = localStorage.getItem(COLLAPSE_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_COLLAPSED_SECTIONS };
    const parsed = JSON.parse(raw) as Partial<CollapsedSectionsState>;
    return {
      playlists: Boolean(parsed.playlists),
      library: Boolean(parsed.library),
      trending: Boolean(parsed.trending),
    };
  } catch {
    return { ...DEFAULT_COLLAPSED_SECTIONS };
  }
}

/**
 * KubeDeck 既存の PlaylistVideoItem をミュージックプレイヤー共通の MusicTrack へ変換する
 */
function toMusicTrack(item: PlaylistVideoItem): MusicTrack {
  return {
    videoId: item.videoId,
    title: item.title,
    channelTitle: item.channelName || '不明なチャンネル',
    thumbnailUrl:
      item.thumbnailUrl ||
      `https://i.ytimg.com/vi/${encodeURIComponent(item.videoId)}/hqdefault.jpg`,
    playlistId: item.playlistId,
    durationText: item.durationText || undefined,
  };
}

/**
 * 急上昇ランキング（YouTube Data API v3）アイテムを MusicTrack へ変換する
 */
function trendingItemToMusicTrack(item: TrendingRankingItem): MusicTrack {
  return {
    videoId: item.videoId,
    title: item.title,
    channelTitle: item.channelName || '不明なチャンネル',
    thumbnailUrl:
      item.thumbnailUrl ||
      `https://i.ytimg.com/vi/${encodeURIComponent(item.videoId)}/hqdefault.jpg`,
    durationText: item.durationText || undefined,
  };
}

/**
 * KubeDeck 本体のログイン済み YouTube セッションから再生リスト／ライブラリを取得・表示するビュー
 */
export const ExtensionPlaylistsView: React.FC<ExtensionPlaylistsViewProps> = ({
  mode,
  lastPlaylistId,
  hiddenPlaylistIds,
  onToggleHidePlaylist,
  onSelectPlaylistId,
  onPlayPlaylist,
  onAddNext,
  onAddToEnd,
  onHideLibrary,
  showTrendingMusicApi = false,
  autoOpenLastPlaylist = true,
}) => {
  const [allPlaylists, setAllPlaylists] = useState<PlaylistSummary[]>([]);
  const [selected, setSelected] = useState<PlaylistSummary | null>(null);
  const [tracks, setTracks] = useState<MusicTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showHidden, setShowHidden] = useState(false);

  const [trendingItems, setTrendingItems] = useState<TrendingRankingItem[]>([]);
  const [trendingLoading, setTrendingLoading] = useState(false);
  const [trendingError, setTrendingError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<CollapsedSectionsState>(() => loadCollapsedSections());

  const toggleSection = useCallback((key: CollapsibleSectionKey) => {
    setCollapsed((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(COLLAPSE_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // 容量制限等は無視
      }
      return next;
    });
  }, []);

  const hiddenSet = new Set(hiddenPlaylistIds);
  const regularPlaylists = allPlaylists.filter((pl) => !pl.isSavedLibrary);
  const libraryPlaylists = allPlaylists.filter((pl) => Boolean(pl.isSavedLibrary));

  const visibleRegular = showHidden
    ? regularPlaylists
    : regularPlaylists.filter((pl) => !hiddenSet.has(pl.id));
  const visibleLibrary = showHidden
    ? libraryPlaylists
    : libraryPlaylists.filter((pl) => !hiddenSet.has(pl.id));

  const modePlaylists =
    mode === 'all' ? allPlaylists : mode === 'library' ? libraryPlaylists : regularPlaylists;
  const hiddenCount = modePlaylists.filter((pl) => hiddenSet.has(pl.id)).length;
  const playlists = showHidden
    ? modePlaylists
    : modePlaylists.filter((pl) => !hiddenSet.has(pl.id));
  const sectionTitle =
    mode === 'all' ? '再生リスト' : mode === 'library' ? 'ライブラリ' : '再生リスト';

  const loadPlaylists = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchUserPlaylists();
      setAllPlaylists(list);
      const filtered =
        mode === 'all'
          ? list
          : list.filter((pl) => (mode === 'library' ? Boolean(pl.isSavedLibrary) : !pl.isSavedLibrary));
      if (autoOpenLastPlaylist && lastPlaylistId && !selected) {
        const hit = filtered.find((p) => p.id === lastPlaylistId);
        if (hit) setSelected(hit);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'YouTube の再生リストを取得できませんでした。ログイン状態を確認してください。',
      );
    } finally {
      setLoading(false);
    }
  }, [autoOpenLastPlaylist, lastPlaylistId, mode, selected]);

  const loadTracks = useCallback(async (pl: PlaylistSummary) => {
    setLoading(true);
    setError(null);
    try {
      const videos = await fetchPlaylistVideos(pl.id);
      setTracks(videos.map(toMusicTrack));
    } catch (err) {
      setError(err instanceof Error ? err.message : '再生リスト内の曲を取得できませんでした。');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadTrendingMusic = useCallback(async (forceRefresh = false) => {
    setTrendingLoading(true);
    setTrendingError(null);
    try {
      const res = (await chrome.runtime.sendMessage({
        type: 'KUBEDECK_TRENDING_API_FETCH',
        categoryId: '10',
        forceRefresh,
      })) as ({ ok?: boolean; error?: string } & Partial<TrendingApiResult>) | undefined;
      if (!res?.ok) {
        throw new Error(res?.error || '急上昇音楽（API）の取得に失敗しました。');
      }
      setTrendingItems(Array.isArray(res.items) ? res.items : []);
    } catch (err) {
      setTrendingError(
        err instanceof Error ? err.message : '急上昇音楽（API）の取得に失敗しました。',
      );
    } finally {
      setTrendingLoading(false);
    }
  }, []);

  useEffect(() => {
    if (allPlaylists.length === 0) {
      void loadPlaylists();
    }
  }, [allPlaylists.length, loadPlaylists]);

  useEffect(() => {
    if (showTrendingMusicApi && trendingItems.length === 0 && !trendingError) {
      void loadTrendingMusic(false);
    }
  }, [loadTrendingMusic, showTrendingMusicApi, trendingError, trendingItems.length]);

  useEffect(() => {
    setSelected(null);
    setTracks([]);
  }, [mode]);

  useEffect(() => {
    if (selected) {
      void loadTracks(selected);
    }
  }, [loadTracks, selected]);

  const renderPlaylistList = (items: PlaylistSummary[], fallbackSub: string) => (
    <ul className="kd-list">
      {items.map((pl) => {
        const isHidden = hiddenSet.has(pl.id);
        return (
          <li
            key={pl.id}
            className={`kd-list-item ${isHidden ? 'is-hidden-playlist' : ''}`}
          >
            <button
              type="button"
              className="kd-list-main"
              onClick={() => {
                onSelectPlaylistId(pl.id);
                setSelected(pl);
              }}
            >
              {pl.thumbnailUrl && <img src={pl.thumbnailUrl} alt="" className="kd-list-thumb" />}
              <div className="kd-list-texts">
                <span className="kd-list-title">{pl.title}</span>
                <span className="kd-list-sub">
                  {isHidden ? '非表示中・' : ''}
                  {pl.countText || fallbackSub}
                </span>
              </div>
            </button>
            <div className="kd-list-actions">
              <button
                type="button"
                className="kd-icon-btn"
                onClick={() => onToggleHidePlaylist(pl.id)}
                title={isHidden ? 'この再生リストを再表示する' : 'この再生リストを非表示にする'}
                aria-label={isHidden ? 'この再生リストを再表示する' : 'この再生リストを非表示にする'}
              >
                {isHidden ? <Eye size={17} /> : <EyeOff size={17} />}
              </button>
            </div>
          </li>
        );
      })}
    </ul>
  );

  if (selected) {
    return (
      <section className="kd-page">
        <header className="kd-page-header">
          <button
            type="button"
            className="kd-icon-btn"
            onClick={() => {
              setSelected(null);
              setTracks([]);
            }}
            aria-label="戻る"
          >
            <ChevronLeft size={20} />
          </button>
          <h1 className="kd-ellipsis">{selected.title}</h1>
          <button
            type="button"
            className="kd-icon-btn"
            onClick={() => void loadTracks(selected)}
            disabled={loading}
            aria-label="更新"
          >
            <RefreshCw size={17} className={loading ? 'is-spin' : ''} />
          </button>
        </header>

        <div className="kd-playlist-actions">
          <button
            type="button"
            className="kd-primary-btn"
            disabled={tracks.length === 0}
            onClick={() => onPlayPlaylist(tracks, 0, false)}
          >
            <Play size={15} fill="currentColor" /> すべて再生
          </button>
          <button
            type="button"
            className="kd-secondary-btn"
            disabled={tracks.length === 0}
            onClick={() => onPlayPlaylist(tracks, 0, true)}
          >
            <Shuffle size={15} /> シャッフル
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
                  <span className="kd-list-sub">
                    {track.channelTitle}
                    {track.durationText ? `・${track.durationText}` : ''}
                  </span>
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
                  <ListPlus size={17} />
                </button>
                <button
                  type="button"
                  className="kd-icon-btn"
                  onClick={() => onAddToEnd(track)}
                  title="キュー末尾に追加"
                  aria-label="キュー末尾に追加"
                >
                  <Plus size={17} />
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    );
  }

  const trendingTracks = trendingItems.map(trendingItemToMusicTrack);

  return (
    <section className="kd-page">
      <header className="kd-page-header">
        <h1>{sectionTitle}</h1>
        {hiddenCount > 0 && (
          <button
            type="button"
            className="kd-text-btn"
            onClick={() => setShowHidden((prev) => !prev)}
            title={showHidden ? '非表示リストを隠す' : '非表示リストを表示'}
          >
            {showHidden ? <EyeOff size={15} /> : <Eye size={15} />}
            {showHidden ? '非表示を隠す' : `非表示 (${hiddenCount})`}
          </button>
        )}
        {mode === 'library' && onHideLibrary && (
          <button
            type="button"
            className="kd-text-btn"
            onClick={onHideLibrary}
            title="ライブラリタブ自体を非表示にする"
          >
            <EyeOff size={15} /> タブ隠す
          </button>
        )}
        <button
          type="button"
          className="kd-icon-btn"
          onClick={() => void loadPlaylists()}
          disabled={loading}
          aria-label={`${sectionTitle}を更新`}
        >
          <RefreshCw size={17} className={loading ? 'is-spin' : ''} />
        </button>
      </header>

      {error && <div className="kd-error-banner">{error}</div>}
      {loading && playlists.length === 0 && (
        <p className="kd-muted-text">{sectionTitle}を取得しています...</p>
      )}

      {mode === 'all' ? (
        <>
          <div className="kd-subsection kd-subsection-first">
            <div className="kd-subsection-header">
              <button
                type="button"
                className="kd-subsection-toggle"
                aria-expanded={!collapsed.playlists}
                onClick={() => toggleSection('playlists')}
              >
                {collapsed.playlists ? (
                  <ChevronRight size={15} className="kd-subsection-chevron" />
                ) : (
                  <ChevronDown size={15} className="kd-subsection-chevron" />
                )}
                <span>再生リスト ({visibleRegular.length})</span>
              </button>
            </div>
            {!collapsed.playlists && (
              <>
                {!loading && visibleRegular.length === 0 && !error && (
                  <div className="kd-empty-card">
                    <p>表示できる再生リストはありません。</p>
                    <button
                      type="button"
                      className="kd-secondary-btn"
                      onClick={() => void loadPlaylists()}
                    >
                      再読み込み
                    </button>
                  </div>
                )}
                {visibleRegular.length > 0 && renderPlaylistList(visibleRegular, '再生リスト')}
              </>
            )}
          </div>

          <div className="kd-subsection">
            <div className="kd-subsection-header">
              <button
                type="button"
                className="kd-subsection-toggle"
                aria-expanded={!collapsed.library}
                onClick={() => toggleSection('library')}
              >
                {collapsed.library ? (
                  <ChevronRight size={15} className="kd-subsection-chevron" />
                ) : (
                  <ChevronDown size={15} className="kd-subsection-chevron" />
                )}
                <span>ライブラリ ({visibleLibrary.length})</span>
              </button>
            </div>
            {!collapsed.library &&
              (visibleLibrary.length > 0 ? (
                renderPlaylistList(visibleLibrary, 'ライブラリ')
              ) : (
                !loading && (
                  <p className="kd-muted-text kd-subsection-empty">
                    表示できるライブラリ再生リストはありません。
                  </p>
                )
              ))}
          </div>
        </>
      ) : (
        <>
          {!loading && playlists.length === 0 && !error && (
            <div className="kd-empty-card">
              <p>
                {mode === 'library'
                  ? '表示できるライブラリ再生リストはありません。'
                  : '表示できる再生リストはありません。'}
              </p>
              <button
                type="button"
                className="kd-secondary-btn"
                onClick={() => void loadPlaylists()}
              >
                再読み込み
              </button>
            </div>
          )}
          {renderPlaylistList(playlists, sectionTitle)}
        </>
      )}

      {showTrendingMusicApi && (
        <div className="kd-subsection kd-trending-section">
          <div className="kd-subsection-header">
            <button
              type="button"
              className="kd-subsection-toggle"
              aria-expanded={!collapsed.trending}
              onClick={() => toggleSection('trending')}
            >
              {collapsed.trending ? (
                <ChevronRight size={15} className="kd-subsection-chevron" />
              ) : (
                <ChevronDown size={15} className="kd-subsection-chevron" />
              )}
              <span>
                急上昇音楽 (API){trendingTracks.length > 0 ? ` (${trendingTracks.length})` : ''}
              </span>
            </button>
            <button
              type="button"
              className="kd-icon-btn"
              onClick={() => void loadTrendingMusic(true)}
              disabled={trendingLoading}
              aria-label="急上昇音楽 (API) を更新"
              title="更新"
            >
              <RefreshCw size={15} className={trendingLoading ? 'is-spin' : ''} />
            </button>
          </div>

          {!collapsed.trending && (
            <>
              <div className="kd-playlist-actions kd-trending-actions">
                <button
                  type="button"
                  className="kd-primary-btn"
                  disabled={trendingTracks.length === 0}
                  onClick={() => onPlayPlaylist(trendingTracks, 0, false)}
                >
                  <Play size={14} fill="currentColor" /> すべて再生
                </button>
                <button
                  type="button"
                  className="kd-secondary-btn"
                  disabled={trendingTracks.length === 0}
                  onClick={() => onPlayPlaylist(trendingTracks, 0, true)}
                >
                  <Shuffle size={14} /> シャッフル
                </button>
              </div>

              {trendingError && <div className="kd-error-banner">{trendingError}</div>}
              {trendingLoading && trendingTracks.length === 0 && (
                <p className="kd-muted-text kd-subsection-empty">急上昇音楽を取得しています...</p>
              )}
              {!trendingLoading && trendingTracks.length === 0 && !trendingError && (
                <p className="kd-muted-text kd-subsection-empty">
                  表示できる急上昇音楽はありません。
                </p>
              )}

              {trendingTracks.length > 0 && (
                <ul className="kd-list">
                  {trendingTracks.map((track, idx) => (
                    <li key={`trd-${track.videoId}-${idx}`} className="kd-list-item">
                      <button
                        type="button"
                        className="kd-list-main"
                        onClick={() => onPlayPlaylist(trendingTracks, idx, false)}
                      >
                        <span className="kd-rank-badge">#{idx + 1}</span>
                        <img src={track.thumbnailUrl} alt="" className="kd-list-thumb" />
                        <div className="kd-list-texts">
                          <span className="kd-list-title">{track.title}</span>
                          <span className="kd-list-sub">
                            {track.channelTitle}
                            {track.durationText ? `・${track.durationText}` : ''}
                          </span>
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
                          <ListPlus size={17} />
                        </button>
                        <button
                          type="button"
                          className="kd-icon-btn"
                          onClick={() => onAddToEnd(track)}
                          title="キュー末尾に追加"
                          aria-label="キュー末尾に追加"
                        >
                          <Plus size={17} />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
};
