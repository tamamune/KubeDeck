import React from 'react';
import { ExternalLink, Play, RefreshCw } from 'lucide-react';
import type { MusicTrack } from '../../shared/musicPlayerTypes';
import type { MobileHandoffData } from '../services/driveSync';

interface HandoffSectionProps {
  isAuthenticated: boolean;
  loading: boolean;
  error: string | null;
  handoff: MobileHandoffData | null;
  lastPushedAt?: number | null;
  onRefresh: () => void;
  onPlayTracks: (tracks: MusicTrack[], startIndex?: number) => void;
}

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${m}:${String(r).padStart(2, '0')}`;
}

/**
 * PC・モバイル間の「途中から再生 / あとで見る（引き継ぎキュー）」表示セクション
 */
export const HandoffSection: React.FC<HandoffSectionProps> = ({
  isAuthenticated,
  loading,
  error,
  handoff,
  lastPushedAt,
  onRefresh,
  onPlayTracks,
}) => {
  const resumeList = handoff?.resumeWatchList ?? [];
  const queueList = handoff?.handoffQueue ?? [];

  const queueAsTracks: MusicTrack[] = queueList.map((item) => ({
    videoId: item.videoId,
    title: item.title || item.videoId,
    channelTitle: item.channelName || '',
    thumbnailUrl: item.thumbnailUrl || '',
    durationText: item.durationText,
  }));

  return (
    <div className="kd-section-card">
      <div className="kd-section-head">
        <h2>PC からの引き継ぎ</h2>
        {isAuthenticated && (
          <button
            type="button"
            className="kd-secondary-btn"
            onClick={onRefresh}
            disabled={loading}
          >
            <RefreshCw size={14} className={loading ? 'kd-spin' : ''} />{' '}
            {loading ? '取得中...' : '最新を取得'}
          </button>
        )}
      </div>

      {!isAuthenticated ? (
        <p className="kd-muted-text">
          設定タブから Google ログインすると、PC で視聴途中の動画（?t=再生位置）や消化キューをワンクリックで開けます。
        </p>
      ) : (
        <>
          {error && <p className="kd-muted-text" style={{ color: '#f87171' }}>{error}</p>}
          <p className="kd-muted-text">
            30秒以上再生した後に一時停止・曲切替・画面非表示を行うと、PC 側へ続き位置が自動送信されます。
            {lastPushedAt ? `（最終送信: ${new Date(lastPushedAt).toLocaleTimeString('ja-JP')}）` : ''}
          </p>

          <div className="kd-handoff-group">
            <h3 className="kd-handoff-subhead">途中から再生 ({resumeList.length})</h3>
            {resumeList.length === 0 ? (
              <p className="kd-muted-text">同期済みの途中再生動画はありません。</p>
            ) : (
              <ul className="kd-list">
                {resumeList.slice(0, 15).map((entry) => {
                  const posSec = Math.max(0, Math.floor(entry.currentTimeSec || 0));
                  const watchUrl = `https://m.youtube.com/watch?v=${encodeURIComponent(entry.videoId)}${posSec > 0 ? `&t=${posSec}s` : ''}`;
                  const track: MusicTrack = {
                    videoId: entry.videoId,
                    title: entry.title || entry.videoId,
                    channelTitle: entry.channelTitle || '',
                    thumbnailUrl: entry.thumbnailUrl || '',
                    durationText: entry.durationSec > 0 ? formatSeconds(entry.durationSec) : undefined,
                  };
                  return (
                    <li key={entry.videoId} className="kd-list-item">
                      <a
                        href={watchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="kd-list-main kd-handoff-link"
                      >
                        {entry.thumbnailUrl && (
                          <img src={entry.thumbnailUrl} alt="" className="kd-list-thumb" />
                        )}
                        <div className="kd-list-texts">
                          <span className="kd-list-title">{entry.title || entry.videoId}</span>
                          <span className="kd-list-sub">
                            {formatSeconds(posSec)}
                            {entry.durationSec > 0 ? ` / ${formatSeconds(entry.durationSec)}` : ''}
                            {entry.channelTitle ? ` • ${entry.channelTitle}` : ''}
                          </span>
                        </div>
                      </a>
                      <div className="kd-handoff-actions">
                        <button
                          type="button"
                          className="kd-icon-btn"
                          title="音楽プレイヤーで再生"
                          onClick={() => onPlayTracks([track], 0)}
                        >
                          <Play size={16} />
                        </button>
                        <a
                          href={watchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="kd-icon-btn"
                          title="続き位置から YouTube で開く"
                        >
                          <ExternalLink size={16} />
                        </a>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          <div className="kd-handoff-group">
            <div className="kd-section-head">
              <h3 className="kd-handoff-subhead">引き継ぎキュー ({queueList.length})</h3>
              {queueAsTracks.length > 0 && (
                <button
                  type="button"
                  className="kd-secondary-btn"
                  onClick={() => onPlayTracks(queueAsTracks, 0)}
                >
                  <Play size={14} fill="currentColor" /> すべて再生
                </button>
              )}
            </div>
            {queueList.length === 0 ? (
              <p className="kd-muted-text">同期済みの引き継ぎキューはありません。</p>
            ) : (
              <ul className="kd-list">
                {queueList.slice(0, 20).map((item, idx) => {
                  const watchUrl = `https://m.youtube.com/watch?v=${encodeURIComponent(item.videoId)}`;
                  return (
                    <li key={item.videoId} className="kd-list-item">
                      <button
                        type="button"
                        className="kd-list-main"
                        onClick={() => onPlayTracks(queueAsTracks, idx)}
                      >
                        {item.thumbnailUrl && (
                          <img src={item.thumbnailUrl} alt="" className="kd-list-thumb" />
                        )}
                        <div className="kd-list-texts">
                          <span className="kd-list-title">{item.title || item.videoId}</span>
                          <span className="kd-list-sub">
                            {[item.channelName, item.durationText, item.completed ? '完了' : '']
                              .filter(Boolean)
                              .join(' • ')}
                          </span>
                        </div>
                      </button>
                      <a
                        href={watchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="kd-icon-btn"
                        title="YouTube で開く"
                      >
                        <ExternalLink size={16} />
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </>
      )}
    </div>
  );
};
