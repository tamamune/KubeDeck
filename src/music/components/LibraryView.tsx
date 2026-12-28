import React from 'react';
import { EyeOff, Heart, Play } from 'lucide-react';
import type { MusicTrack } from '../../shared/musicPlayerTypes';
import type { MobileHandoffData } from '../services/driveSync';
import { HandoffSection } from './HandoffSection';

interface LibraryViewProps {
  favoriteTracks: MusicTrack[];
  isAuthenticated: boolean;
  handoff: MobileHandoffData | null;
  handoffLoading: boolean;
  handoffError: string | null;
  lastResumePushAt?: number | null;
  onRefreshHandoff: () => void;
  onPlayPlaylist: (tracks: MusicTrack[], startIndex?: number) => void;
  onToggleFavorite: (track: MusicTrack) => void;
  onHideLibrary: () => void;
}

/**
 * ライブラリ画面（設定で表示／非表示を切替可能）
 */
export const LibraryView: React.FC<LibraryViewProps> = ({
  favoriteTracks,
  isAuthenticated,
  handoff,
  handoffLoading,
  handoffError,
  lastResumePushAt,
  onRefreshHandoff,
  onPlayPlaylist,
  onToggleFavorite,
  onHideLibrary,
}) => {
  return (
    <section className="kd-page">
      <header className="kd-page-header">
        <h1>ライブラリ</h1>
        <button
          type="button"
          className="kd-text-btn"
          onClick={onHideLibrary}
          title="ライブラリを非表示にする"
        >
          <EyeOff size={15} /> 非表示
        </button>
      </header>

      <div className="kd-section-card">
        <div className="kd-section-head">
          <h2>お気に入りの曲 ({favoriteTracks.length})</h2>
          {favoriteTracks.length > 0 && (
            <button
              type="button"
              className="kd-secondary-btn"
              onClick={() => onPlayPlaylist(favoriteTracks, 0)}
            >
              <Play size={14} fill="currentColor" /> すべて再生
            </button>
          )}
        </div>

        {favoriteTracks.length === 0 ? (
          <p className="kd-muted-text">
            プレイヤー画面のハートボタンを押すと、ここにお気に入り曲として保存されます。
          </p>
        ) : (
          <ul className="kd-list">
            {favoriteTracks.map((track, idx) => (
              <li key={track.videoId} className="kd-list-item">
                <button
                  type="button"
                  className="kd-list-main"
                  onClick={() => onPlayPlaylist(favoriteTracks, idx)}
                >
                  <img src={track.thumbnailUrl} alt="" className="kd-list-thumb" />
                  <div className="kd-list-texts">
                    <span className="kd-list-title">{track.title}</span>
                    <span className="kd-list-sub">{track.channelTitle}</span>
                  </div>
                </button>
                <button
                  type="button"
                  className="kd-icon-btn is-favorite"
                  onClick={() => onToggleFavorite(track)}
                  aria-label="お気に入り解除"
                >
                  <Heart size={18} fill="currentColor" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <HandoffSection
        isAuthenticated={isAuthenticated}
        loading={handoffLoading}
        error={handoffError}
        handoff={handoff}
        lastPushedAt={lastResumePushAt}
        onRefresh={onRefreshHandoff}
        onPlayTracks={onPlayPlaylist}
      />
    </section>
  );
};
