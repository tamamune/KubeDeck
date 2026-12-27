import React, { useState } from 'react';
import {
  Check,
  Cloud,
  CloudDownload,
  CloudUpload,
  Copy,
  Disc3,
  Film,
  LogIn,
  LogOut,
  RefreshCw,
} from 'lucide-react';
import type {
  CdSpinSpeed,
  MusicPlayerSettings,
  MusicTheme,
  RepeatMode,
} from '../../shared/musicPlayerTypes';
import type { MusicDriveSyncStatus } from '../hooks/useMusicSettings';
import {
  getWebRedirectUri,
  type MusicAuthState,
} from '../services/googleWebAuth';

interface SettingsViewProps {
  auth: MusicAuthState;
  authError: string | null;
  settings: MusicPlayerSettings;
  autoSync: boolean;
  syncStatus: MusicDriveSyncStatus;
  lastSyncedAt: number | null;
  syncError: string | null;
  onUpdateSettings: (patch: Partial<MusicPlayerSettings>) => void;
  onStartLogin: (clientId: string, clientSecret: string) => Promise<void>;
  onLogout: () => void;
  onSetAutoSync: (next: boolean) => void;
  onPullDrive: () => Promise<boolean>;
  onPushDrive: () => Promise<boolean>;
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

const THEME_OPTIONS: Array<{ value: MusicTheme; label: string }> = [
  { value: 'dark', label: 'ダーク' },
  { value: 'light', label: 'ライト' },
  { value: 'system', label: 'システム' },
];

/**
 * 設定画面（Google ログイン、KubeDeck 統合同期、プレイヤー設定）
 */
export const SettingsView: React.FC<SettingsViewProps> = ({
  auth,
  authError,
  settings,
  autoSync,
  syncStatus,
  lastSyncedAt,
  syncError,
  onUpdateSettings,
  onStartLogin,
  onLogout,
  onSetAutoSync,
  onPullDrive,
  onPushDrive,
}) => {
  const [clientId, setClientId] = useState(auth.clientId);
  const [clientSecret, setClientSecret] = useState(auth.clientSecret);
  const [copied, setCopied] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const isAuthenticated = Boolean(auth.accessToken || auth.refreshToken);
  const redirectUri = getWebRedirectUri();

  const handleCopyRedirect = async () => {
    try {
      await navigator.clipboard.writeText(redirectUri);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // クリップボード非対応時は無視
    }
  };

  const handleLogin = async () => {
    setLocalError(null);
    try {
      await onStartLogin(clientId, clientSecret);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'ログイン処理を開始できませんでした。');
    }
  };

  return (
    <section className="kd-page">
      <header className="kd-page-header">
        <h1>設定</h1>
      </header>

      {/* Google アカウント連携 */}
      <div className="kd-section-card">
        <h2>Google アカウント連携</h2>
        <p className="kd-muted-text">
          YouTube 再生リストの取得と Google Drive（<code>kubedeck-settings.json</code>）への設定保存に使用します。
        </p>

        {isAuthenticated ? (
          <div className="kd-auth-connected">
            <div>
              <strong>ログイン中</strong>
              <span>{auth.userEmail || 'Google アカウント接続済み'}</span>
            </div>
            <button type="button" className="kd-secondary-btn" onClick={onLogout}>
              <LogOut size={15} /> ログアウト
            </button>
          </div>
        ) : (
          <div className="kd-form-stack">
            <label className="kd-input-group">
              <span>OAuth 2.0 クライアント ID</span>
              <input
                type="text"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="xxxxx.apps.googleusercontent.com"
              />
            </label>
            <label className="kd-input-group">
              <span>クライアント シークレット（任意・自動更新用）</span>
              <input
                type="password"
                value={clientSecret}
                onChange={(e) => setClientSecret(e.target.value)}
                placeholder="未入力でも Implicit Flow でログイン可能"
              />
            </label>
            <div className="kd-redirect-box">
              <span className="kd-setting-label">承認済みリダイレクト URI</span>
              <div className="kd-redirect-row">
                <code>{redirectUri}</code>
                <button type="button" className="kd-icon-btn" onClick={() => void handleCopyRedirect()}>
                  {copied ? <Check size={16} /> : <Copy size={16} />}
                </button>
              </div>
            </div>
            <button type="button" className="kd-primary-btn" onClick={() => void handleLogin()}>
              <LogIn size={16} /> Google でログイン
            </button>
          </div>
        )}

        {(localError || authError) && <div className="kd-error-banner">{localError || authError}</div>}
      </div>

      {/* Google Drive 統合同期 */}
      <div className="kd-section-card">
        <div className="kd-section-head">
          <h2>
            <Cloud size={18} /> Google Drive 同期
          </h2>
          <span className="kd-status-pill">
            {syncStatus === 'syncing'
              ? '同期中'
              : syncStatus === 'synced'
                ? '同期済み'
                : syncStatus === 'error'
                  ? 'エラー'
                  : isAuthenticated
                    ? '待機中'
                    : '未接続'}
          </span>
        </div>
        <p className="kd-muted-text">
          KubeDeck 本体と同じ <code>appDataFolder/kubedeck-settings.json</code> 内の{' '}
          <code>musicPlayer</code> に統合保存します（既存設定は上書きしません）。
        </p>

        <label className="kd-toggle-row">
          <span>設定変更時に自動同期する</span>
          <input
            type="checkbox"
            checked={autoSync}
            onChange={(e) => onSetAutoSync(e.target.checked)}
          />
        </label>

        {lastSyncedAt && (
          <p className="kd-muted-text">
            最終同期: {new Date(lastSyncedAt).toLocaleString('ja-JP')}
          </p>
        )}

        <div className="kd-btn-row">
          <button
            type="button"
            className="kd-secondary-btn"
            disabled={!isAuthenticated || syncStatus === 'syncing'}
            onClick={() => void onPullDrive()}
          >
            <CloudDownload size={15} /> Drive から復元
          </button>
          <button
            type="button"
            className="kd-secondary-btn"
            disabled={!isAuthenticated || syncStatus === 'syncing'}
            onClick={() => void onPushDrive()}
          >
            {syncStatus === 'syncing' ? (
              <RefreshCw size={15} className="is-spin" />
            ) : (
              <CloudUpload size={15} />
            )}{' '}
            Drive へ保存
          </button>
        </div>

        {syncError && <div className="kd-error-banner">{syncError}</div>}
      </div>

      {/* プレイヤー設定 */}
      <div className="kd-section-card">
        <h2>プレイヤー設定</h2>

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

        <label className="kd-toggle-row">
          <span>CD スワイプで曲を切り替える</span>
          <input
            type="checkbox"
            checked={settings.swipeToChangeTrack}
            onChange={(e) => onUpdateSettings({ swipeToChangeTrack: e.target.checked })}
          />
        </label>

        <label className="kd-toggle-row">
          <span>ライブラリタブを表示する</span>
          <input
            type="checkbox"
            checked={settings.showLibrary}
            onChange={(e) => onUpdateSettings({ showLibrary: e.target.checked })}
          />
        </label>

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
      </div>
    </section>
  );
};
