import { DEFAULT_SETTINGS, StorageGcRetentionDays } from '../shared/types';
import { PENDING_RELOAD_TAB_KEY, SETTINGS_STORAGE_KEY } from '../shared/storage';
import { SyncMessageRequest, SyncMessageResponse } from '../shared/syncTypes';
import {
  AiSuggestFolderInput,
  requestAiEndpointPermission,
  suggestChannelFolder,
  testAiConnection,
} from './aiSuggestService';
import {
  checkAndSyncIfStale,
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
  exportLocalBackup,
  getRollbackSnapshotMeta,
  importLocalBackup,
  rollbackFromSnapshot,
} from './backupService';
import { getAuthHealthInfo } from './googleAuthClient';
import { YTA } from './ytapi';
import {
  ensureStorageGcAlarm,
  getStorageHealthReport,
  runStorageGc,
  runStorageGcIfDue,
  STORAGE_GC_ALARM_NAME,
} from './storageGcService';
import { TA_ALARM_NAME } from '../shared/taTypes';
import {
  checkAndRunTaIfDue,
  ensureTaAlarm,
  scheduleTaStartupCheck,
  taClearPlaylist,
  taDeleteVideo,
  taRun,
  taToggleKeep,
} from './taService';
import {
  fetchTrendingApiRanking,
  fetchTrendingScrapeRanking,
  getYtApiQuota,
} from './trendingRankingService';
import { fetchGoogleTrends, fetchRegionalInterest, fetchTrendNews } from './trendsService';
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

// Service Worker起動時に待機中のタブ再読み込み・既存YouTubeタブへのズーム適用・Drive同期初期化・GC確認を実行
void reloadPendingTabIfNeeded();
void applyZoomToExistingYouTubeTabs();
initializeDriveSync();
void runStorageGcIfDue();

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

// ライブ開始5分前アラーム／音楽自動登録アラーム／ストレージGCアラーム発火時の処理
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === TA_ALARM_NAME) {
    void checkAndRunTaIfDue();
    return;
  }
  if (alarm.name === STORAGE_GC_ALARM_NAME) {
    void runStorageGc();
    return;
  }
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
  if (!message || typeof message !== 'object') {
    return false;
  }

  // 音楽自動登録メッセージ API（仕様書 §7: { tf: "ta-run" | "ta-del" | "ta-keep" }）
  if ('tf' in message) {
    const tfMsg = message as { tf?: unknown; id?: unknown; on?: unknown };
    if (tfMsg.tf === 'ta-run') {
      void taRun(true)
        .then((res) => sendResponse(res))
        .catch((err: unknown) => {
          sendResponse({
            ok: false,
            msg: err instanceof Error ? err.message : '同期エラーが発生しました。',
            added: 0,
            expired: 0,
          });
        });
      return true;
    }
    if (tfMsg.tf === 'ta-del') {
      const id = typeof tfMsg.id === 'string' ? tfMsg.id : '';
      void taDeleteVideo(id)
        .then((res) => sendResponse(res))
        .catch((err: unknown) => {
          sendResponse({
            ok: false,
            msg: err instanceof Error ? err.message : '削除エラーが発生しました。',
          });
        });
      return true;
    }
    if (tfMsg.tf === 'ta-keep') {
      const id = typeof tfMsg.id === 'string' ? tfMsg.id : '';
      const on = Boolean(tfMsg.on);
      void taToggleKeep(id, on)
        .then((res) => sendResponse(res))
        .catch(() => sendResponse({ ok: false }));
      return true;
    }
    if (tfMsg.tf === 'ta-clear') {
      const msg = tfMsg as { pid?: unknown; keepPinned?: unknown };
      const pid = typeof msg.pid === 'string' ? msg.pid : '';
      const keepPinned = msg.keepPinned !== false;
      void taClearPlaylist(pid, keepPinned)
        .then((res) => sendResponse(res))
        .catch((err: unknown) => {
          sendResponse({
            ok: false,
            removed: 0,
            remaining: 0,
            msg: err instanceof Error ? err.message : '全削除エラーが発生しました。',
          });
        });
      return true;
    }
  }

  if (!('type' in message)) {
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

  // Google 急上昇ワード（日本・都道府県別）取得リクエスト
  if (type === 'KUBEDECK_TRENDS_FETCH') {
    const req = message as { hours?: number; forceRefresh?: boolean; geo?: string };
    const hours = typeof req.hours === 'number' ? req.hours : 24;
    const forceRefresh = Boolean(req.forceRefresh);
    const geo = typeof req.geo === 'string' ? req.geo : 'JP';
    void fetchGoogleTrends(hours, forceRefresh, geo)
      .then((items) => sendResponse({ ok: true, items }))
      .catch((err: unknown) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'Google 急上昇ワードの取得に失敗しました。',
        });
      });
    return true;
  }

  // Google 急上昇 地域別検索インタレスト取得リクエスト
  if (type === 'KUBEDECK_TRENDS_REGIONS_FETCH') {
    const req = message as { hours?: number; forceRefresh?: boolean; geos?: string[] };
    const hours = typeof req.hours === 'number' ? req.hours : 24;
    const forceRefresh = Boolean(req.forceRefresh);
    const geos = Array.isArray(req.geos) ? req.geos : undefined;
    void fetchRegionalInterest(hours, forceRefresh, geos)
      .then((regions) => sendResponse({ ok: true, regions }))
      .catch((err: unknown) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : '地域別データの取得に失敗しました。',
        });
      });
    return true;
  }

  // Google 急上昇 キーワード別ニュース・サムネイル補完リクエスト
  if (type === 'KUBEDECK_TRENDS_NEWS_FETCH') {
    const req = message as { query?: string };
    const query = typeof req.query === 'string' ? req.query : '';
    void fetchTrendNews(query)
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((err: unknown) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'ニュースの取得に失敗しました。',
        });
      });
    return true;
  }

  // Return YouTube Dislike 低評価率取得リクエスト
  if (type === 'KUBEDECK_RYD_FETCH') {
    const req = message as { videoId?: string };
    const videoId = typeof req.videoId === 'string' ? req.videoId.trim() : '';
    if (!videoId) {
      sendResponse({ ok: true, rate: -1 });
      return false;
    }
    void fetch(
      `https://returnyoutubedislikeapi.com/votes?videoId=${encodeURIComponent(videoId)}`,
      { method: 'GET', cache: 'no-store' },
    )
      .then(async (res) => {
        if (!res.ok) return -1;
        const j = (await res.json()) as { likes?: unknown; dislikes?: unknown };
        const likes = Number(j?.likes) || 0;
        const dislikes = Number(j?.dislikes) || 0;
        if (likes + dislikes > 0) {
          return Math.round((dislikes / (likes + dislikes)) * 1000) / 10;
        }
        return -1;
      })
      .then((rate) => sendResponse({ ok: true, rate }))
      .catch(() => sendResponse({ ok: true, rate: -1 }));
    return true;
  }

  // 急上昇ランキング（youtube-trending.info 全カテゴリ・過去日対応）
  if (type === 'KUBEDECK_TRENDING_SCRAPE_FETCH') {
    const req = message as { dateKey?: string; forceRefresh?: boolean };
    void fetchTrendingScrapeRanking(
      typeof req.dateKey === 'string' ? req.dateKey : '',
      Boolean(req.forceRefresh),
    )
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((err: unknown) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : '急上昇ランキングの取得に失敗しました。',
        });
      });
    return true;
  }

  // 急上昇ランキング（YouTube Data API v3 総合/ジャンル別）
  if (type === 'KUBEDECK_TRENDING_API_FETCH') {
    const req = message as { categoryId?: string; forceRefresh?: boolean };
    void fetchTrendingApiRanking(
      typeof req.categoryId === 'string' ? req.categoryId : 'all',
      Boolean(req.forceRefresh),
    )
      .then((result) => sendResponse({ ok: true, ...result }))
      .catch((err: unknown) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'YouTube Data API 急上昇の取得に失敗しました。',
        });
      });
    return true;
  }

  // 本日の YouTube Data API v3 クォータ利用状況取得
  if (type === 'KUBEDECK_YT_API_QUOTA_GET') {
    void getYtApiQuota()
      .then((quota) => sendResponse({ ok: true, quota }))
      .catch(() => sendResponse({ ok: false }));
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

  // ヘルスチェック：ストレージ使用量・同期状態・トークンメタ情報取得
  if (type === 'KUBEDECK_HEALTH_GET_REPORT') {
    void (async () => {
      try {
        const [storage, syncSnapshot] = await Promise.all([
          getStorageHealthReport(),
          getSyncStatusSnapshot(),
        ]);
        const auth = await getAuthHealthInfo(syncSnapshot.state.customClientId);
        sendResponse({
          ok: true,
          storage,
          auth,
          sync: {
            status: syncSnapshot.state.status,
            lastSyncedAt: syncSnapshot.state.lastSyncedAt,
            localUpdatedAt: syncSnapshot.state.localUpdatedAt,
            remoteUpdatedAt: syncSnapshot.state.remoteUpdatedAt,
            lastError: syncSnapshot.state.lastError,
            hasManifestOAuth: syncSnapshot.hasManifestOAuth,
            hasCustomClientId: syncSnapshot.state.customClientId.trim().length > 0,
            autoSyncEnabled: syncSnapshot.state.autoSync,
          },
        });
      } catch (err) {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'ヘルスチェック情報の取得に失敗しました。',
        });
      }
    })();
    return true;
  }

  // ストレージ自動クリーンアップ（GC）手動実行
  if (type === 'KUBEDECK_STORAGE_GC_RUN') {
    const req = message as { retentionDays?: StorageGcRetentionDays };
    void runStorageGc(req.retentionDays)
      .then((result) => sendResponse({ ok: true, result }))
      .catch((err: unknown) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'ストレージクリーンアップに失敗しました。',
        });
      });
    return true;
  }

  // クールダウン・modifiedTime 軽量チェック付き自動 Pull
  if (type === 'KUBEDECK_SYNC_CHECK_STALE') {
    const req = message as { minIntervalMs?: number };
    const minIntervalMs =
      typeof req.minIntervalMs === 'number' && Number.isFinite(req.minIntervalMs)
        ? Math.max(10_000, req.minIntervalMs)
        : 5 * 60 * 1000;
    void checkAndSyncIfStale(minIntervalMs)
      .then((res) => sendResponse({ ok: true, ...res }))
      .catch(() => sendResponse({ ok: false, checked: false, synced: false }));
    return true;
  }

  // バックアップ：ローカル JSON エクスポート
  if (type === 'KUBEDECK_BACKUP_EXPORT') {
    void exportLocalBackup()
      .then((envelope) => sendResponse({ ok: true, envelope }))
      .catch((err: unknown) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'バックアップのエクスポートに失敗しました。',
        });
      });
    return true;
  }

  // バックアップ：ローカル JSON インポート（直前世代を自動退避）
  if (type === 'KUBEDECK_BACKUP_IMPORT') {
    const req = message as { payload?: unknown };
    void importLocalBackup(req.payload)
      .then((res) => sendResponse(res))
      .catch((err: unknown) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'バックアップのインポートに失敗しました。',
        });
      });
    return true;
  }

  // バックアップ：ロールバック用スナップショットのメタ情報取得
  if (type === 'KUBEDECK_BACKUP_GET_SNAPSHOT') {
    void getRollbackSnapshotMeta()
      .then((meta) => sendResponse({ ok: true, meta }))
      .catch(() => sendResponse({ ok: false, meta: null }));
    return true;
  }

  // バックアップ：直前世代スナップショットからロールバック
  if (type === 'KUBEDECK_BACKUP_ROLLBACK') {
    void rollbackFromSnapshot()
      .then((res) => sendResponse(res))
      .catch((err: unknown) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : 'ロールバックに失敗しました。',
        });
      });
    return true;
  }

  // 通知カード用：「後で見る（WL）」へのワンクリック追加
  if (type === 'KUBEDECK_ADD_TO_WATCH_LATER') {
    const req = message as { videoId?: string };
    const videoId = typeof req.videoId === 'string' ? req.videoId.trim() : '';
    if (!videoId) {
      sendResponse({ ok: false, error: '動画IDが指定されていません。' });
      return false;
    }
    void YTA.addVideo('WL', videoId)
      .then(() => sendResponse({ ok: true }))
      .catch((err: unknown) => {
        sendResponse({
          ok: false,
          error: err instanceof Error ? err.message : '「後で見る」への追加に失敗しました。',
        });
      });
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
ensureTaAlarm();
ensureStorageGcAlarm();

chrome.runtime.onStartup.addListener(() => {
  ensureTaAlarm();
  ensureStorageGcAlarm();
  scheduleTaStartupCheck();
  void runStorageGcIfDue();
});

chrome.runtime.onInstalled.addListener(async () => {
  const existing = await chrome.storage.local.get(SETTINGS_STORAGE_KEY);
  if (!existing[SETTINGS_STORAGE_KEY]) {
    await chrome.storage.local.set({ [SETTINGS_STORAGE_KEY]: DEFAULT_SETTINGS });
  }
  ensureTaAlarm();
  ensureStorageGcAlarm();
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
