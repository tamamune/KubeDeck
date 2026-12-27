import React, { useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Disc3 } from 'lucide-react';
import type { CdSpinSpeed, MusicTrack, ThumbnailMode } from '../../shared/musicPlayerTypes';

interface CdDiscViewProps {
  currentTrack: MusicTrack | null;
  thumbnailMode: ThumbnailMode;
  isPlaying: boolean;
  cdSpinEnabled: boolean;
  cdSpinSpeed: CdSpinSpeed;
  swipeToChangeTrack: boolean;
  playerContainerRef: React.RefObject<HTMLDivElement | null>;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onTogglePlay: () => void;
}

const SPIN_DURATION_MAP: Record<CdSpinSpeed, string> = {
  slow: '28s',
  normal: '18s',
  fast: '11s',
};

const SWIPE_THRESHOLD_PX = 65;

/**
 * CD ディスク表示と動画プレイヤー表示をシームレスに切り替えるビュー
 * ※YouTube IFrame はアンマウントせず背面維持するため、切替時も音声が途切れない
 */
export const CdDiscView: React.FC<CdDiscViewProps> = ({
  currentTrack,
  thumbnailMode,
  isPlaying,
  cdSpinEnabled,
  cdSpinSpeed,
  swipeToChangeTrack,
  playerContainerRef,
  onPrevTrack,
  onNextTrack,
  onTogglePlay,
}) => {
  const [dragX, setDragX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const pointerStartXRef = useRef<number | null>(null);
  const movedRef = useRef(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!swipeToChangeTrack || thumbnailMode !== 'cd' || !currentTrack) return;
    pointerStartXRef.current = e.clientX;
    movedRef.current = false;
    setIsDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointerStartXRef.current === null || !isDragging) return;
    const dx = e.clientX - pointerStartXRef.current;
    if (Math.abs(dx) > 8) {
      movedRef.current = true;
    }
    setDragX(Math.max(-140, Math.min(140, dx)));
  };

  const finishDrag = () => {
    if (pointerStartXRef.current === null) return;
    const finalDx = dragX;
    pointerStartXRef.current = null;
    setIsDragging(false);
    setDragX(0);

    if (finalDx <= -SWIPE_THRESHOLD_PX) {
      onNextTrack();
    } else if (finalDx >= SWIPE_THRESHOLD_PX) {
      onPrevTrack();
    } else if (!movedRef.current && currentTrack) {
      onTogglePlay();
    }
  };

  const isVideoMode = thumbnailMode === 'video';
  const showPrevHint = dragX > 28;
  const showNextHint = dragX < -28;

  return (
    <div className="kd-stage">
      {/* YouTube IFrame 共通マウント領域（常に存在させ、CD時は背面へ隠す） */}
      <div className={`kd-iframe-shell ${isVideoMode ? 'is-video' : 'is-hidden-audio'}`}>
        <div ref={playerContainerRef} className="kd-iframe-mount" />
      </div>

      {/* CD ディスク前面レイヤー */}
      {!isVideoMode && (
        <div
          className="kd-cd-stage"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishDrag}
          onPointerCancel={finishDrag}
        >
          {showPrevHint && (
            <div className="kd-swipe-badge is-left">
              <ChevronLeft size={20} />
              <span>前の曲</span>
            </div>
          )}
          {showNextHint && (
            <div className="kd-swipe-badge is-right">
              <span>次の曲</span>
              <ChevronRight size={20} />
            </div>
          )}

          <div
            className="kd-cd-swipe-wrapper"
            style={{
              transform: `translateX(${dragX}px) rotate(${dragX * 0.08}deg)`,
              transition: isDragging ? 'none' : 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)',
            }}
          >
            <div
              className="kd-cd-disc"
              style={{
                animationDuration: SPIN_DURATION_MAP[cdSpinSpeed],
                animationPlayState: isPlaying && cdSpinEnabled && currentTrack ? 'running' : 'paused',
              }}
            >
              {currentTrack?.thumbnailUrl ? (
                <img
                  src={currentTrack.thumbnailUrl}
                  alt={currentTrack.title}
                  className="kd-cd-artwork"
                  draggable={false}
                />
              ) : (
                <div className="kd-cd-placeholder">
                  <Disc3 size={72} strokeWidth={1.2} />
                </div>
              )}
              <div className="kd-cd-sheen" />
              <div className="kd-cd-ring" />
              <div className="kd-cd-spindle">
                <div className="kd-cd-hole" />
              </div>
            </div>
          </div>

          {currentTrack && swipeToChangeTrack && (
            <p className="kd-swipe-hint">← スワイプで曲切り替え →</p>
          )}
        </div>
      )}
    </div>
  );
};
