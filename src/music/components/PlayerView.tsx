import React, { useState } from 'react';
import {
  Disc3,
  Film,
  Heart,
  ListMusic,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
} from 'lucide-react';
import type { MusicPlayerSettings, MusicTrack } from '../../shared/musicPlayerTypes';
import type { MusicDriveSyncStatus } from '../hooks/useMusicSettings';
import { CdDiscView } from './CdDiscView';
import { PlayerSettingsSheet } from './PlayerSettingsSheet';

interface PlayerViewProps {
  currentTrack: MusicTrack | null;
  queueLength: number;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  playerError: string | null;
  settings: MusicPlayerSettings;
  isFavorite: boolean;
  playerContainerRef: React.RefObject<HTMLDivElement | null>;
  syncStatus: MusicDriveSyncStatus;
  lastSyncedAt: number | null;
  onUpdateSettings: (patch: Partial<MusicPlayerSettings>) => void;
  onTogglePlay: () => void;
  onPrevTrack: () => void;
  onNextTrack: () => void;
  onSeekTo: (seconds: number) => void;
  onToggleFavorite: () => void;
  onOpenQueue: () => void;
  onSyncNow: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const total = Math.floor(sec);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * メイン再生プレイヤー画面
 */
export const PlayerView: React.FC<PlayerViewProps> = ({
  currentTrack,
  queueLength,
  isPlaying,
  currentTime,
  duration,
  playerError,
  settings,
  isFavorite,
  playerContainerRef,
  syncStatus,
  lastSyncedAt,
  onUpdateSettings,
  onTogglePlay,
  onPrevTrack,
  onNextTrack,
  onSeekTo,
  onToggleFavorite,
  onOpenQueue,
  onSyncNow,
}) => {
  const [sheetOpen, setSheetOpen] = useState(false);

  const cycleRepeat = () => {
    const order = ['off', 'all', 'one'] as const;
    const nextIdx = (order.indexOf(settings.repeatMode) + 1) % order.length;
    onUpdateSettings({ repeatMode: order[nextIdx] });
  };

  return (
    <section className="kd-player-view">
      {/* 上部バー：サムネ切替（CD画像 / 動画）＆プレイヤー設定ボタン */}
      <header className="kd-player-topbar">
        <div className="kd-segmented kd-segmented-compact">
          <button
            type="button"
            className={settings.thumbnailMode === 'cd' ? 'is-active' : ''}
            onClick={() => onUpdateSettings({ thumbnailMode: 'cd' })}
          >
            <Disc3 size={15} /> CD画像
          </button>
          <button
            type="button"
            className={settings.thumbnailMode === 'video' ? 'is-active' : ''}
            onClick={() => onUpdateSettings({ thumbnailMode: 'video' })}
          >
            <Film size={15} /> 動画
          </button>
        </div>
        <button
          type="button"
          className="kd-icon-btn"
          onClick={() => setSheetOpen(true)}
          aria-label="プレイヤー設定を開く"
          title="プレイヤー設定"
        >
          <SlidersHorizontal size={20} />
        </button>
      </header>

      {/* CDディスク / 動画ステージ */}
      <CdDiscView
        currentTrack={currentTrack}
        thumbnailMode={settings.thumbnailMode}
        isPlaying={isPlaying}
        cdSpinEnabled={settings.cdSpinEnabled}
        cdSpinSpeed={settings.cdSpinSpeed}
        swipeToChangeTrack={settings.swipeToChangeTrack}
        playerContainerRef={playerContainerRef}
        onPrevTrack={onPrevTrack}
        onNextTrack={onNextTrack}
        onTogglePlay={onTogglePlay}
      />

      {playerError && <div className="kd-error-banner">{playerError}</div>}

      {/* 曲情報＋お気に入り */}
      <div className="kd-track-info">
        <div className="kd-track-texts">
          <h1 className="kd-track-title">
            {currentTrack ? currentTrack.title : '再生リストから曲を選択してください'}
          </h1>
          <p className="kd-track-artist">
            {currentTrack ? currentTrack.channelTitle : 'KubeDeck Music'}
          </p>
        </div>
        {currentTrack && (
          <button
            type="button"
            className={`kd-icon-btn ${isFavorite ? 'is-favorite' : ''}`}
            onClick={onToggleFavorite}
            aria-label={isFavorite ? 'お気に入り解除' : 'お気に入り登録'}
          >
            <Heart size={22} fill={isFavorite ? 'currentColor' : 'none'} />
          </button>
        )}
      </div>

      {/* シークバー */}
      <div className="kd-seek-area">
        <input
          type="range"
          min={0}
          max={duration > 0 ? duration : 100}
          step={1}
          value={Math.min(currentTime, duration > 0 ? duration : 100)}
          disabled={!currentTrack || duration <= 0}
          onChange={(e) => onSeekTo(Number(e.target.value))}
          className="kd-seek-slider"
        />
        <div className="kd-seek-times">
          <span>{formatTime(currentTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      {/* メイン操作ボタン */}
      <div className="kd-controls">
        <button
          type="button"
          className={`kd-icon-btn ${settings.shuffle ? 'is-accent' : ''}`}
          onClick={() => onUpdateSettings({ shuffle: !settings.shuffle })}
          aria-label="シャッフル切替"
        >
          <Shuffle size={20} />
        </button>

        <button
          type="button"
          className="kd-icon-btn"
          onClick={onPrevTrack}
          disabled={queueLength === 0}
          aria-label="前の曲"
        >
          <SkipBack size={26} fill="currentColor" />
        </button>

        <button
          type="button"
          className="kd-play-btn"
          onClick={onTogglePlay}
          disabled={!currentTrack}
          aria-label={isPlaying ? '一時停止' : '再生'}
        >
          {isPlaying ? <Pause size={30} fill="currentColor" /> : <Play size={30} fill="currentColor" />}
        </button>

        <button
          type="button"
          className="kd-icon-btn"
          onClick={onNextTrack}
          disabled={queueLength === 0}
          aria-label="次の曲"
        >
          <SkipForward size={26} fill="currentColor" />
        </button>

        <button
          type="button"
          className={`kd-icon-btn ${settings.repeatMode !== 'off' ? 'is-accent' : ''}`}
          onClick={cycleRepeat}
          aria-label="リピート切替"
        >
          {settings.repeatMode === 'one' ? <Repeat1 size={20} /> : <Repeat size={20} />}
        </button>
      </div>

      {/* 下部クイック導線：再生キュー件数 & 設定概要 */}
      <div className="kd-player-footer">
        <button type="button" className="kd-chip-btn" onClick={onOpenQueue}>
          <ListMusic size={15} />
          <span>再生キュー ({queueLength})</span>
        </button>
        <button type="button" className="kd-chip-btn" onClick={() => setSheetOpen(true)}>
          <span>{settings.playbackRate}x</span>
          <span>・</span>
          <span>{settings.cdSpinEnabled ? 'CD回転ON' : 'CD回転OFF'}</span>
        </button>
      </div>

      <PlayerSettingsSheet
        open={sheetOpen}
        onClose={() => setSheetOpen(false)}
        settings={settings}
        onUpdateSettings={onUpdateSettings}
        syncStatus={syncStatus}
        lastSyncedAt={lastSyncedAt}
        onSyncNow={onSyncNow}
      />
    </section>
  );
};
