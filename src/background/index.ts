import { DEFAULT_SETTINGS } from '../shared/types';
import { PENDING_RELOAD_TAB_KEY, SETTINGS_STORAGE_KEY } from '../shared/storage';
import { SyncMessageRequest, SyncMessageResponse } from '../shared/syncTypes';
import {
  AiSuggestFolderInput,
  requestAiEndpointPermission,
  suggestChannelFolder,
  testAiConnection,
} from './aiSuggestService';
import {
  getSyncStatusSnapshot,
  initializeDriveSync,
  pullFromDrive,
  pushToDrive,
  refreshRemoteTimestamp,
  signOutDrive,
  syncNow,
  updateSyncConfig,
} from './driveSyncService';
import {
  translateTextToJapanese,
  TranslateTextRequest,
  TranslateTextResponse,
} from './translateService';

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

// Service Worker起動時に待機中のタブ再読み込み・既存YouTubeタブへのズーム適用・Drive同期初期化を実行
void reloadPendingTabIfNeeded();
void applyZoomToExistingYouTubeTabs();
initializeDriveSync();

/**
 * 同期関連メッセージを処理する
 */
async function handleSyncMessage(request: SyncMessageRequest): Promise<SyncMessageResponse> {
  switch (request.type) {
    case 'KUBEDECK_SYNC_GET_STATUS':
      return { ok: true, snapshot: await getSyncStatusSnapshot() };
    case 'KUBEDECK_SYNC_REFRESH_REMOTE':
      return refreshRemoteTimestamp(request.interactive ?? false);
    case 'KUBEDECK_SYNC_UPDATE_CONFIG':
      return updateSyncConfig(request.patch);
    case 'KUBEDECK_SYNC_NOW':
      return syncNow(request.interactive ?? true);
    case 'KUBEDECK_SYNC_PUSH':
      return pushToDrive(request.interactive ?? true);
    case 'KUBEDECK_SYNC_PULL':
      return pullFromDrive(request.interactive ?? true);
    case 'KUBEDECK_SYNC_SIGN_OUT':
      return signOutDrive();
    case 'KUBEDECK_OPEN_OPTIONS':
      await chrome.runtime.openOptionsPage();
      return { ok: true };
  }
}

/**
 * SHA-256 の先頭4文字（16進小文字）を返す（SponsorBlock プライバシー保護ハッシュ検索用）
 */
async function sha256Prefix4(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  const bytes = new Uint8Array(buf);
  return Array.from(bytes.slice(0, 2))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

interface SponsorBlockFetchRequest {
  type: 'KUBEDECK_SPONSORBLOCK_FETCH';
  videoId: string;
  categories: string[];
}

interface SponsorBlockApiSegment {
  segment: [number, number];
  UUID: string;
  category: string;
  actionType?: string;
}

/**
 * SponsorBlock API から指定動画のスキップセグメントを取得する
 */
async function fetchSponsorBlockSegments(
  videoId: string,
  categories: string[],
): Promise<
  | { ok: true; segments: Array<{ uuid: string; start: number; end: number; category: string }> }
  | { ok: false; error: string }
> {
  const trimmedId = videoId.trim();
  if (!trimmedId || categories.length === 0) {
    return { ok: true, segments: [] };
  }
  try {
    const prefix = await sha256Prefix4(trimmedId);
    const params = new URLSearchParams({
      categories: JSON.stringify(categories),
    });
    const res = await fetch(
      `https://sponsor.ajay.app/api/skipSegments/${prefix}?${params.toString()}`,
    );
    if (res.status === 404) {
      return { ok: true, segments: [] };
    }
    if (!res.ok) {
      return { ok: false, error: `SponsorBlock API エラー (HTTP ${res.status})` };
    }
    const data: unknown = await res.json();
    if (!Array.isArray(data)) {
      return { ok: true, segments: [] };
    }
    const match = data.find(
      (entry) =>
        entry &&
        typeof entry === 'object' &&
        (entry as { videoID?: unknown }).videoID === trimmedId,
    ) as { segments?: unknown } | undefined;
    if (!match || !Array.isArray(match.segments)) {
      return { ok: true, segments: [] };
    }
    const segments: Array<{ uuid: string; start: number; end: number; category: string }> = [];
    for (const raw of match.segments) {
      if (!raw || typeof raw !== 'object') continue;
      const seg = raw as Partial<SponsorBlockApiSegment>;
      if (
        !Array.isArray(seg.segment) ||
        seg.segment.length < 2 ||
        typeof seg.segment[0] !== 'number' ||
        typeof seg.segment[1] !== 'number' ||
        typeof seg.category !== 'string'
      ) {
        continue;
      }
      if (seg.actionType && seg.actionType !== 'skip' && seg.actionType !== 'mute') {
        continue;
      }
      const start = Math.max(0, seg.segment[0]);
      const end = Math.max(start, seg.segment[1]);
      if (end <= start) continue;
      segments.push({
        uuid: typeof seg.UUID === 'string' && seg.UUID ? seg.UUID : `${seg.category}-${start}-${end}`,
        start,
        end,
        category: seg.category,
      });
    }
    return { ok: true, segments };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'SponsorBlock データの取得に失敗しました。',
    };
  }
}

const LIVE_REMINDERS_STORAGE_KEY = 'ytc_live_reminders';
const LIVE_REMINDER_ALARM_PREFIX = 'kubedeck_live_reminder_';

interface StoredLiveReminder {
  videoId: string;
  title: string;
  channelName: string;
  thumbnailUrl: string;
  watchUrl: string;
  scheduledStartTimeMs: number;
}

/**
 * ライブ開始5分前アラームを登録する
 */
async function setLiveReminderAlarm(item: StoredLiveReminder): Promise<{ ok: boolean }> {
  if (!item?.videoId || !Number.isFinite(item.scheduledStartTimeMs)) {
    return { ok: false };
  }
  const alarmName = `${LIVE_REMINDER_ALARM_PREFIX}${item.videoId}`;
  const triggerAt = Math.max(Date.now() + 1000, item.scheduledStartTimeMs - 5 * 60 * 1000);
  const data = await chrome.storage.local.get(LIVE_REMINDERS_STORAGE_KEY);
  const map =
    data[LIVE_REMINDERS_STORAGE_KEY] && typeof data[LIVE_REMINDERS_STORAGE_KEY] === 'object'
      ? ({ ...(data[LIVE_REMINDERS_STORAGE_KEY] as Record<string, StoredLiveReminder>) })
      : {};
  map[item.videoId] = item;
  await chrome.storage.local.set({ [LIVE_REMINDERS_STORAGE_KEY]: map });
  await chrome.alarms.create(alarmName, { when: triggerAt });
  return { ok: true };
}

/**
 * ライブ開始5分前アラームを解除する
 */
async function removeLiveReminderAlarm(videoId: string): Promise<{ ok: boolean }> {
  if (!videoId) return { ok: false };
  const alarmName = `${LIVE_REMINDER_ALARM_PREFIX}${videoId}`;
  await chrome.alarms.clear(alarmName);
  const data = await chrome.storage.local.get(LIVE_REMINDERS_STORAGE_KEY);
  if (data[LIVE_REMINDERS_STORAGE_KEY] && typeof data[LIVE_REMINDERS_STORAGE_KEY] === 'object') {
    const map = { ...(data[LIVE_REMINDERS_STORAGE_KEY] as Record<string, StoredLiveReminder>) };
    delete map[videoId];
    await chrome.storage.local.set({ [LIVE_REMINDERS_STORAGE_KEY]: map });
  }
  return { ok: true };
}

// ライブ開始5分前アラーム発火時の通知配信
chrome.alarms.onAlarm.addListener((alarm) => {
  if (!alarm.name.startsWith(LIVE_REMINDER_ALARM_PREFIX)) return;
  const videoId = alarm.name.slice(LIVE_REMINDER_ALARM_PREFIX.length);
  if (!videoId) return;

  void (async () => {
    const data = await chrome.storage.local.get(LIVE_REMINDERS_STORAGE_KEY);
    const map =
      data[LIVE_REMINDERS_STORAGE_KEY] && typeof data[LIVE_REMINDERS_STORAGE_KEY] === 'object'
        ? (data[LIVE_REMINDERS_STORAGE_KEY] as Record<string, StoredLiveReminder>)
        : {};
    const item = map[videoId];
    if (!item) return;

    // 発火済み項目を掃除
    const nextMap = { ...map };
    delete nextMap[videoId];
    await chrome.storage.local.set({ [LIVE_REMINDERS_STORAGE_KEY]: nextMap });

    // 開いている YouTube タブへ通知バナー表示メッセージを配信
    try {
      const tabs = await chrome.tabs.query({ url: '*://*.youtube.com/*' });
      for (const tab of tabs) {
        if (tab.id !== undefined) {
          void chrome.tabs.sendMessage(tab.id, {
            type: 'KUBEDECK_LIVE_REMINDER_FIRED',
            item,
          }).catch(() => {});
        }
      }
    } catch {
      // 無視
    }
  })();
});

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  if (!message || typeof message !== 'object' || !('type' in message)) {
    return false;
  }
  const type = (message as { type?: unknown }).type;
  if (typeof type !== 'string' || !type.startsWith('KUBEDECK_')) {
    return false;
  }

  // 翻訳リクエストは同期メッセージ処理と独立して処理する
  if (type === 'KUBEDECK_TRANSLATE_TEXT') {
    const req = message as TranslateTextRequest;
    void translateTextToJapanese(typeof req.text === 'string' ? req.text : '')
      .then((response) => sendResponse(response))
      .catch((err: unknown) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : '翻訳メッセージの処理に失敗しました。',
        } satisfies TranslateTextResponse);
      });
    return true;
  }

  // SponsorBlock セグメント取得リクエスト
  if (type === 'KUBEDECK_SPONSORBLOCK_FETCH') {
    const req = message as SponsorBlockFetchRequest;
    const videoId = typeof req.videoId === 'string' ? req.videoId : '';
    const categories = Array.isArray(req.categories)
      ? req.categories.filter((c): c is string => typeof c === 'string')
      : [];
    void fetchSponsorBlockSegments(videoId, categories).then((response) => sendResponse(response));
    return true;
  }

  // AI 連携：エンドポイントのホスト権限確認・要求
  if (type === 'KUBEDECK_AI_REQUEST_PERMISSION') {
    const req = message as { endpointUrl?: string };
    void requestAiEndpointPermission(typeof req.endpointUrl === 'string' ? req.endpointUrl : '')
      .then((res) => sendResponse(res))
      .catch(() => sendResponse({ ok: false, granted: false }));
    return true;
  }

  // AI 連携：接続テスト
  if (type === 'KUBEDECK_AI_TEST_CONNECTION') {
    const req = message as { settings?: Parameters<typeof testAiConnection>[0] };
    void testAiConnection(req.settings)
      .then((res) => sendResponse(res))
      .catch(() => sendResponse({ ok: false, error: '接続テストの処理に失敗しました。' }));
    return true;
  }

  // AI 連携：チャンネルのフォルダ提案推論
  if (type === 'KUBEDECK_AI_SUGGEST_FOLDER') {
    const req = message as { input?: AiSuggestFolderInput };
    if (!req.input) {
      sendResponse({ ok: false, error: '推論入力が不足しています。' });
      return false;
    }
    void suggestChannelFolder(req.input)
      .then((res) => sendResponse(res))
      .catch(() => sendResponse({ ok: false, error: 'AI 推論処理に失敗しました。' }));
    return true;
  }

  // ライブ開始5分前通知アラームの登録
  if (type === 'KUBEDECK_LIVE_REMINDER_SET') {
    const req = message as { item?: StoredLiveReminder };
    if (!req.item) {
      sendResponse({ ok: false });
      return false;
    }
    void setLiveReminderAlarm(req.item)
      .then((res) => sendResponse(res))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  // ライブ開始5分前通知アラームの解除
  if (type === 'KUBEDECK_LIVE_REMINDER_REMOVE') {
    const req = message as { videoId?: string };
    void removeLiveReminderAlarm(typeof req.videoId === 'string' ? req.videoId : '')
      .then((res) => sendResponse(res))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  // 就寝時間リマインダー用：現在のタブを閉じる
  if (type === 'KUBEDECK_CLOSE_CURRENT_TAB') {
    const tabId = sender.tab?.id;
    if (typeof tabId === 'number') {
      void chrome.tabs
        .remove(tabId)
        .then(() => sendResponse({ ok: true }))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }
    sendResponse({ ok: false });
    return false;
  }

  void handleSyncMessage(message as SyncMessageRequest)
    .then((response) => sendResponse(response))
    .catch((err: unknown) => {
      sendResponse({
        ok: false,
        error: err instanceof Error ? err.message : '同期メッセージの処理に失敗しました。',
      } satisfies SyncMessageResponse);
    });

  return true;
});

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
