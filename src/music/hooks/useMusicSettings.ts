import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_MUSIC_PLAYER_SETTINGS,
  mergeMusicPlayerSettings,
  type MusicPlayerSettings,
  type MusicTrack,
} from '../../shared/musicPlayerTypes';
import { pullMusicSettingsFromDrive, pushMusicSettingsToDrive } from '../services/driveSync';
import { getValidAccessToken } from '../services/googleWebAuth';

const SETTINGS_CACHE_KEY = 'kd_music_settings_v1';
const AUTO_SYNC_KEY = 'kd_music_auto_sync_v1';
const LAST_SYNC_KEY = 'kd_music_last_synced_at_v1';

/** Google Drive 同期ステータス */
export type MusicDriveSyncStatus = 'unconfigured' | 'idle' | 'syncing' | 'synced' | 'error';

/**
 * localStorage から設定を読み込む
 */
function loadLocalSettings(): MusicPlayerSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_CACHE_KEY);
    if (!raw) return { ...DEFAULT_MUSIC_PLAYER_SETTINGS, favoriteTracks: [] };
    return mergeMusicPlayerSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_MUSIC_PLAYER_SETTINGS, favoriteTracks: [] };
  }
}

/**
 * localStorage から自動同期フラグを読み込む
 */
function loadAutoSyncFlag(): boolean {
  try {
    const raw = localStorage.getItem(AUTO_SYNC_KEY);
    return raw === null ? true : raw === '1';
  } catch {
    return true;
  }
}

/**
 * localStorage から最終同期日時を読み込む
 */
function loadLastSyncedAt(): number | null {
  try {
    const raw = localStorage.getItem(LAST_SYNC_KEY);
    const num = raw ? Number(raw) : NaN;
    return Number.isFinite(num) && num > 0 ? num : null;
  } catch {
    return null;
  }
}

/**
 * ミュージックプレイヤー設定と Google Drive 統合同期を管理するフック
 */
export function useMusicSettings(isAuthenticated: boolean) {
  const [settings, setSettings] = useState<MusicPlayerSettings>(() => loadLocalSettings());
  const [autoSync, setAutoSyncState] = useState<boolean>(() => loadAutoSyncFlag());
  const [syncStatus, setSyncStatus] = useState<MusicDriveSyncStatus>(
    isAuthenticated ? 'idle' : 'unconfigured',
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(() => loadLastSyncedAt());
  const [syncError, setSyncError] = useState<string | null>(null);

  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const debounceTimerRef = useRef<number | null>(null);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      if (debounceTimerRef.current !== null) {
        window.clearTimeout(debounceTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      setSyncStatus('unconfigured');
    } else if (syncStatus === 'unconfigured') {
      setSyncStatus('idle');
    }
  }, [isAuthenticated, syncStatus]);

  /**
   * Google Drive へ現在の設定をアップロードする
   */
  const pushToDrive = useCallback(async (targetSettings?: MusicPlayerSettings) => {
    const token = await getValidAccessToken();
    if (!token) {
      setSyncStatus('unconfigured');
      setSyncError('Google アカウントにログインしてください。');
      return false;
    }

    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const payload = targetSettings ?? settingsRef.current;
      const result = await pushMusicSettingsToDrive(token, payload);
      localStorage.setItem(LAST_SYNC_KEY, String(result.updatedAt));
      if (isMountedRef.current) {
        setLastSyncedAt(result.updatedAt);
        setSyncStatus('synced');
      }
      return true;
    } catch (err) {
      if (isMountedRef.current) {
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : 'Google Drive への保存に失敗しました。');
      }
      return false;
    }
  }, []);

  /**
   * Google Drive から設定を取得してローカルに反映する
   */
  const pullFromDrive = useCallback(async () => {
    const token = await getValidAccessToken();
    if (!token) {
      setSyncStatus('unconfigured');
      setSyncError('Google アカウントにログインしてください。');
      return false;
    }

    setSyncStatus('syncing');
    setSyncError(null);
    try {
      const pulled = await pullMusicSettingsFromDrive(token);
      if (pulled) {
        localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(pulled.settings));
        localStorage.setItem(LAST_SYNC_KEY, String(pulled.updatedAt));
        if (isMountedRef.current) {
          setSettings(pulled.settings);
          setLastSyncedAt(pulled.updatedAt);
          setSyncStatus('synced');
        }
      } else {
        // Drive にまだファイルがない場合は現在のローカル設定を保存する
        return await pushToDrive(settingsRef.current);
      }
      return true;
    } catch (err) {
      if (isMountedRef.current) {
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : 'Google Drive からの復元に失敗しました。');
      }
      return false;
    }
  }, [pushToDrive]);

  /**
   * 自動同期トグルを切り替える
   */
  const setAutoSync = useCallback((next: boolean) => {
    setAutoSyncState(next);
    localStorage.setItem(AUTO_SYNC_KEY, next ? '1' : '0');
  }, []);

  /**
   * 設定を更新し、localStorage 保存＋必要に応じて Drive 自動同期する
   */
  const updateSettings = useCallback(
    (patch: Partial<MusicPlayerSettings> | ((prev: MusicPlayerSettings) => MusicPlayerSettings)) => {
      setSettings((prev) => {
        const nextRaw = typeof patch === 'function' ? patch(prev) : { ...prev, ...patch };
        const next = mergeMusicPlayerSettings(nextRaw);
        localStorage.setItem(SETTINGS_CACHE_KEY, JSON.stringify(next));

        if (isAuthenticated && autoSync) {
          if (debounceTimerRef.current !== null) {
            window.clearTimeout(debounceTimerRef.current);
          }
          debounceTimerRef.current = window.setTimeout(() => {
            void pushToDrive(next);
          }, 1500);
        }

        return next;
      });
    },
    [autoSync, isAuthenticated, pushToDrive],
  );

  /**
   * お気に入り曲の登録／解除を切り替える
   */
  const toggleFavorite = useCallback(
    (track: MusicTrack) => {
      updateSettings((prev) => {
        const exists = prev.favoriteTracks.some((t) => t.videoId === track.videoId);
        const favoriteTracks = exists
          ? prev.favoriteTracks.filter((t) => t.videoId !== track.videoId)
          : [track, ...prev.favoriteTracks];
        return { ...prev, favoriteTracks };
      });
    },
    [updateSettings],
  );

  /**
   * 指定の曲が気に入りに含まれているかを返す
   */
  const isFavorite = useCallback(
    (videoId: string) => settings.favoriteTracks.some((t) => t.videoId === videoId),
    [settings.favoriteTracks],
  );

  return {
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
  };
}
