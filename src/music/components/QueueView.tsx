import React from 'react';
import { ArrowDown, ArrowUp, ListMusic, Trash2, X } from 'lucide-react';
import type { MusicTrack } from '../../shared/musicPlayerTypes';

interface QueueViewProps {
  queue: MusicTrack[];
  currentIndex: number;
  onPlayTrackAt: (index: number) => void;
  onMoveItem: (fromIndex: number, toIndex: number) => void;
  onRemoveAt: (index: number) => void;
  onClearQueue: () => void;
}

/**
 * 現在の再生キュー管理画面
 */
export const QueueView: React.FC<QueueViewProps> = ({
  queue,
  currentIndex,
  onPlayTrackAt,
  onMoveItem,
  onRemoveAt,
  onClearQueue,
}) => {
  return (
    <section className="kd-page">
      <header className="kd-page-header">
        <h1>再生キュー ({queue.length})</h1>
        {queue.length > 0 && (
          <button
            type="button"
            className="kd-text-btn"
            onClick={onClearQueue}
            aria-label="キューをクリア"
          >
            <Trash2 size={15} /> 全消去
          </button>
        )}
      </header>

      {queue.length === 0 ? (
        <div className="kd-empty-card">
          <ListMusic size={40} />
          <h2>再生キューは空です</h2>
          <p>再生リストやライブラリから曲を選ぶと、ここに再生キューが作成されます。</p>
        </div>
      ) : (
        <ul className="kd-list">
          {queue.map((track, idx) => {
            const isCurrent = idx === currentIndex;
            return (
              <li
                key={`${track.videoId}-${idx}`}
                className={`kd-list-item ${isCurrent ? 'is-current' : ''}`}
              >
                <button
                  type="button"
                  className="kd-list-main"
                  onClick={() => onPlayTrackAt(idx)}
                >
                  <img src={track.thumbnailUrl} alt="" className="kd-list-thumb" />
                  <div className="kd-list-texts">
                    <span className="kd-list-title">
                      {isCurrent ? '♪ ' : ''}
                      {track.title}
                    </span>
                    <span className="kd-list-sub">{track.channelTitle}</span>
                  </div>
                </button>
                <div className="kd-list-actions">
                  <button
                    type="button"
                    className="kd-icon-btn"
                    disabled={idx === 0}
                    onClick={() => onMoveItem(idx, idx - 1)}
                    aria-label="上へ移動"
                  >
                    <ArrowUp size={16} />
                  </button>
                  <button
                    type="button"
                    className="kd-icon-btn"
                    disabled={idx === queue.length - 1}
                    onClick={() => onMoveItem(idx, idx + 1)}
                    aria-label="下へ移動"
                  >
                    <ArrowDown size={16} />
                  </button>
                  <button
                    type="button"
                    className="kd-icon-btn"
                    onClick={() => onRemoveAt(idx)}
                    aria-label="キューから削除"
                  >
                    <X size={16} />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};
