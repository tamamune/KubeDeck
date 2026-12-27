import React from 'react';
import { Cloud, Disc3, Film, RefreshCw, X } from 'lucide-react';
import type {
  CdSpinSpeed,
  MusicPlayerSettings,
  MusicTheme,
  RepeatMode,
} from '../../shared/musicPlayerTypes';
import type { MusicDriveSyncStatus } from '../hooks/useMusicSettings';

interface PlayerSettingsSheetProps {
  open: boolean;
  onClose: () => void;
  settings: MusicPlayerSettings;
  onUpdateSettings: (patch: Partial<MusicPlayerSettings>) => void;
  syncStatus: MusicDriveSyncStatus;
  lastSyncedAt: number | null;
  onSyncNow: () => void;
}

const SPEED_OPTIONS: Array<{ value: CdSpinSpeed; label: string }> = [
  { value: 'slow', label: 'ゆっくり' },
  { value: 'normal', label: '標準' },
  { value: 'fast', label: '速め' },
];

const REPEAT_OPTIONS: Array<{ value: RepeatMode; label: string }> = [
  { value: 'off', label: 'オフ' },
  { value: 'all', label: '全曲' },
  { value: 'one', label: '1曲' },
];

const RATE_OPTIONS = [0.75, 1, 1.25, 1.5];

const THEME_OPTIONS: Array<{ value: MusicTheme; label: string }> = [
  { value: 'dark', label: 'ダーク' },
  { value: 'light', label: 'ライト' },
  { value: 'system', label: '自動' },
];

function formatSyncStatus(status: MusicDriveSyncStatus, lastSyncedAt: number | null): string {
  if (status === 'unconfigured') return '未ログイン';
  if (status === 'syncing') return '同期中...';
  if (status === 'error') return '同期エラー';
  if (lastSyncedAt) {
    const dt = new Date(lastSyncedAt);
    return `最終同期 ${dt.getHours().toString().padStart(2, '0')}:${dt.getMinutes().toString().padStart(2, '0')}`;
  }
  return '同期待機中';
}

/**
 * プレイヤー画面上からワンタップで開けるボトムシート型設定パネル
 */
export const PlayerSettingsSheet: React.FC<PlayerSettingsSheetProps> = ({
  open,
  onClose,
  settings,
  onUpdateSettings,
  syncStatus,
  lastSyncedAt,
  onSyncNow,
}) => {
  if (!open) return null;

  return (
    <div className="kd-sheet-backdrop" onClick={onClose}>
      <div className="kd-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="kd-sheet-handle" />
        <div className="kd-sheet-header">
          <h2>プレイヤー設定</h2>
          <button type="button" className="kd-icon-btn" onClick={onClose} aria-label="閉じる">
            <X size={20} />
          </button>
        </div>

        <div className="kd-sheet-body">
          {/* サムネイル表示 */}
          <div className="kd-setting-group">
            <span className="kd-setting-label">サムネイル表示</span>
            <div className="kd-segmented">
              <button
                type="button"
                className={settings.thumbnailMode === 'cd' ? 'is-active' : ''}
                onClick={() => onUpdateSettings({ thumbnailMode: 'cd' })}
              >
                <Disc3 size={16} /> CD画像
              </button>
              <button
                type="button"
                className={settings.thumbnailMode === 'video' ? 'is-active' : ''}
                onClick={() => onUpdateSettings({ thumbnailMode: 'video' })}
              >
                <Film size={16} /> 動画
              </button>
            </div>
          </div>

          {/* CD回転 */}
          <label className="kd-toggle-row">
            <span>再生中に CD を回転する</span>
            <input
              type="checkbox"
              checked={settings.cdSpinEnabled}
              onChange={(e) => onUpdateSettings({ cdSpinEnabled: e.target.checked })}
            />
          </label>

          <div className="kd-setting-group">
            <span className="kd-setting-label">CD 回転速度</span>
            <div className="kd-segmented">
              {SPEED_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={settings.cdSpinSpeed === opt.value ? 'is-active' : ''}
                  onClick={() => onUpdateSettings({ cdSpinSpeed: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* スワイプ曲切り替え */}
          <label className="kd-toggle-row">
            <span>CD スワイプで曲を切り替える</span>
            <input
              type="checkbox"
              checked={settings.swipeToChangeTrack}
              onChange={(e) => onUpdateSettings({ swipeToChangeTrack: e.target.checked })}
            />
          </label>

          {/* ライブラリ表示 */}
          <label className="kd-toggle-row">
            <span>ライブラリタブを表示する</span>
            <input
              type="checkbox"
              checked={settings.showLibrary}
              onChange={(e) => onUpdateSettings({ showLibrary: e.target.checked })}
            />
          </label>

          {/* 再生速度 */}
          <div className="kd-setting-group">
            <span className="kd-setting-label">再生速度</span>
            <div className="kd-segmented">
              {RATE_OPTIONS.map((rate) => (
                <button
                  key={rate}
                  type="button"
                  className={settings.playbackRate === rate ? 'is-active' : ''}
                  onClick={() => onUpdateSettings({ playbackRate: rate })}
                >
                  {rate}x
                </button>
              ))}
            </div>
          </div>

          {/* リピート */}
          <div className="kd-setting-group">
            <span className="kd-setting-label">リピートモード</span>
            <div className="kd-segmented">
              {REPEAT_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={settings.repeatMode === opt.value ? 'is-active' : ''}
                  onClick={() => onUpdateSettings({ repeatMode: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* テーマ */}
          <div className="kd-setting-group">
            <span className="kd-setting-label">テーマ</span>
            <div className="kd-segmented">
              {THEME_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={settings.theme === opt.value ? 'is-active' : ''}
                  onClick={() => onUpdateSettings({ theme: opt.value })}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Google Drive 同期ステータス */}
          <div className="kd-sync-inline-card">
            <div className="kd-sync-inline-info">
              <Cloud size={18} />
              <div>
                <strong>Google Drive 同期</strong>
                <span>{formatSyncStatus(syncStatus, lastSyncedAt)}</span>
              </div>
            </div>
            <button
              type="button"
              className="kd-secondary-btn"
              onClick={onSyncNow}
              disabled={syncStatus === 'syncing' || syncStatus === 'unconfigured'}
            >
              <RefreshCw size={15} className={syncStatus === 'syncing' ? 'is-spin' : ''} />
              今すぐ同期
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
