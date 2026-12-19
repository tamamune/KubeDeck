import { DEFAULT_SETTINGS } from '../shared/types';
import { PENDING_RELOAD_TAB_KEY, SETTINGS_STORAGE_KEY } from '../shared/storage';

/** YouTubeタブのデフォルト表示倍率（80%） */
const DEFAULT_YOUTUBE_ZOOM = 0.8;

/** 初回ズーム適用済みのタブIDを記録し、ユーザーの手動倍率変更を邪魔しない */
const zoomedTabIds = new Set<number>();

/**
 * 対象タブがYouTubeで、まだ未適用かつ現在倍率が100%付近なら80%に設定する
 */
async function applyDefaultZoom(tabId: number, url?: string): Promise<void> {
  if (!url || !url.includes('youtube.com')) return;
  if (zoomedTabIds.has(tabId)) return;

  try {
    const currentZoom = await chrome.tabs.getZoom(tabId);
    if (Math.abs(currentZoom - 1.0) < 0.01) {
      await chrome.tabs.setZoom(tabId, DEFAULT_YOUTUBE_ZOOM);
    }
    zoomedTabIds.add(tabId);
  } catch {
    // タブが閉じられた等のエラーは無視する
  }
}

/**
 * 現在開いているすべてのYouTubeタブに80%ズームを適用する
 */
async function applyZoomToExistingYouTubeTabs(): Promise<void> {
  try {
    const tabs = await chrome.tabs.query({ url: '*://*.youtube.com/*' });
    for (const tab of tabs) {
      if (tab.id !== undefined) {
        await applyDefaultZoom(tab.id, tab.url);
      }
    }
  } catch {
    // クエリ失敗時は無視する
  }
}

/**
 * 拡張機能リロード直後に待機中のYouTubeタブを再読み込みする
 */
async function reloadPendingTabIfNeeded(): Promise<void> {
  try {
    const data = await chrome.storage.local.get(PENDING_RELOAD_TAB_KEY);
    const tabId = data[PENDING_RELOAD_TAB_KEY];
    if (typeof tabId === 'number') {
      await chrome.storage.local.remove(PENDING_RELOAD_TAB_KEY);
      await chrome.tabs.reload(tabId);
    }
  } catch {
    // タブが既に閉じられている場合などのエラーは無視する
  }
}

// Service Worker起動時に待機中のタブ再読み込みと既存YouTubeタブへのズーム適用を実行
void reloadPendingTabIfNeeded();
void applyZoomToExistingYouTubeTabs();

// 初回インストール時にデフォルト設定を保存し、既存YouTubeタブへ80%ズームを適用
chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
  if (!existing[SETTINGS_STORAGE_KEY]) {
    await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: DEFAULT_SETTINGS });
  }
  await applyZoomToExistingYouTubeTabs();
});

// タブ読み込み・完了時にデフォルト80%ズームを適用
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (
    (changeInfo.status === 'loading' || changeInfo.status === 'complete') &&
    tab.url?.includes('youtube.com')
  ) {
    void applyDefaultZoom(tabId, tab.url);
  }
});

// タブが閉じたら記録を掃除する
chrome.tabs.onRemoved.addListener((tabId) => {
  zoomedTabIds.delete(tabId);
});

// 拡張機能アイコンクリック時：YouTubeタブならIDを記録して拡張機能をリロードする
chrome.action.onClicked.addListener(async (tab) => {
  try {
    if (tab.id !== undefined && tab.url && tab.url.includes('youtube.com')) {
      await chrome.storage.local.set({ [PENDING_RELOAD_TAB_KEY]: tab.id });
    }
  } catch {
    // ストレージ保存失敗時も拡張機能のリロード自体は続行する
  }
  chrome.runtime.reload();
});
