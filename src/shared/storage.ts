import { DEFAULT_SETTINGS, ExtensionSettings } from './types';

/** ストレージ保存キー */
export const SETTINGS_STORAGE_KEY = 'ytc_settings';

/** 拡張機能リロード後に再読み込みするタブIDの保存キー */
export const PENDING_RELOAD_TAB_KEY = 'ytc_pending_reload_tab_id';

/**
 * chrome.storage.local が利用可能かどうかを判定する
 */
function hasChromeStorage(): boolean {
  return typeof chrome !== 'undefined' && Boolean(chrome.storage?.local);
}

/**
 * 保存された設定値を正規化する（旧バージョンのネスト形式も安全に吸収）
 */
export function mergeSettings(raw: unknown): ExtensionSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SETTINGS };
  }

  const obj = raw as Record<string, unknown>;
  const legacyLayout =
    obj.layout && typeof obj.layout === 'object'
      ? (obj.layout as Record<string, unknown>)
      : undefined;

  const gridColumns =
    typeof obj.gridColumns === 'number'
      ? obj.gridColumns
      : typeof legacyLayout?.gridColumns === 'number'
        ? legacyLayout.gridColumns
        : DEFAULT_SETTINGS.gridColumns;

  const shortsColumns =
    typeof obj.shortsColumns === 'number'
      ? obj.shortsColumns
      : typeof legacyLayout?.shortsColumns === 'number'
        ? legacyLayout.shortsColumns
        : DEFAULT_SETTINGS.shortsColumns;

  const playlistOrder = Array.isArray(obj.playlistOrder)
    ? obj.playlistOrder.filter((id): id is string => typeof id === 'string' && id.length > 0)
    : [...DEFAULT_SETTINGS.playlistOrder];

  const collapsedPlaylists: Record<string, boolean> = {};
  if (obj.collapsedPlaylists && typeof obj.collapsedPlaylists === 'object' && !Array.isArray(obj.collapsedPlaylists)) {
    for (const [key, value] of Object.entries(obj.collapsedPlaylists as Record<string, unknown>)) {
      if (typeof value === 'boolean') {
        collapsedPlaylists[key] = value;
      }
    }
  }

  return {
    gridColumns,
    shortsColumns,
    playlistOrder,
    collapsedPlaylists,
  };
}

/**
 * 設定を読み込む
 */
export async function loadSettings(): Promise<ExtensionSettings> {
  if (hasChromeStorage()) {
    const result = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
    return mergeSettings(result[SETTINGS_STORAGE_KEY]);
  }

  try {
    const json = localStorage.getItem(SETTINGS_STORAGE_KEY);
    return mergeSettings(json ? JSON.parse(json) : undefined);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/**
 * 設定を保存する
 */
export async function saveSettings(settings: ExtensionSettings): Promise<void> {
  const normalized = mergeSettings(settings);
  if (hasChromeStorage()) {
    await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: normalized });
    return;
  }

  localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
  window.dispatchEvent(new CustomEvent('ytc-settings-updated', { detail: normalized }));
}

/**
 * 設定の変更を購読し、解除関数を返す
 */
export function subscribeSettings(callback: (settings: ExtensionSettings) => void): () => void {
  if (hasChromeStorage()) {
    const listener = (
      changes: { [key: string]: chrome.storage.StorageChange },
      areaName: string,
    ) => {
      if (areaName === 'local' && changes[SETTINGS_STORAGE_KEY]) {
        callback(mergeSettings(changes[SETTINGS_STORAGE_KEY].newValue));
      }
    };
    chrome.storage.onChanged.addListener(listener);
    return () => chrome.storage.onChanged.removeListener(listener);
  }

  const handler = (event: Event) => {
    const customEvent = event as CustomEvent<ExtensionSettings>;
    callback(mergeSettings(customEvent.detail));
  };
  window.addEventListener('ytc-settings-updated', handler);
  return () => window.removeEventListener('ytc-settings-updated', handler);
}
