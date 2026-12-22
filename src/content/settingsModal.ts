import { PRESET_CHANNEL_NAMES } from '../shared/presetFolderChannels';
import {
  DRIVE_SYNC_FILE_NAME,
  DRIVE_SYNC_SCOPE,
  DriveSyncStatus,
  EXCLUDED_DATA_CATALOG,
  formatTimestampDiff,
  hasTimestampConflict,
  SYNCABLE_SETTINGS_CATALOG,
  SyncMessageRequest,
  SyncMessageResponse,
  SyncStatusSnapshot,
} from '../shared/syncTypes';
import {
  pruneUnusedTagVideos,
  subscribeDriveSyncState,
  trimTagEntries,
} from '../shared/storage';
import {
  CollectedTagEntry,
  CollectedTagVideo,
  DEFAULT_SETTINGS,
  ExtensionSettings,
  FloatCommentEndBehavior,
  FloatCommentPosition,
  MiniPlayerCorner,
  PlayerSettings,
  SponsorBlockAction,
  SponsorBlockCategory,
  TAG_COLLECTION_MAX_LIMITS,
  TagCollectionMaxLimit,
} from '../shared/types';
import { SPONSORBLOCK_CATEGORY_META } from './player/sponsorBlock';
import { fetchUserPlaylists, PlaylistSummary } from './playlistFetcher';
import { getCachedSubscribedChannels } from './subscriptionsFetcher';
import { getCurrentVideoTags } from './videoTagCollector';

const SETTINGS_MODAL_ID = 'ytc-settings-modal-backdrop';

export type SettingsTab = 'general' | 'player' | 'notifications' | 'drive' | 'tags' | 'test';
type TagSortBy = 'count' | 'recent' | 'name';

let modalBackdrop: HTMLElement | null = null;
let activeTab: SettingsTab = 'general';
let latestSettings: ExtensionSettings = { ...DEFAULT_SETTINGS };
let latestUpdateCallback: ((patch: Partial<ExtensionSettings>) => void) | null = null;

let syncSnapshot: SyncStatusSnapshot | null = null;
let clientIdDraft = '';
let clientIdDirty = false;
let busy = false;
let notice: { kind: 'success' | 'warning' | 'error'; text: string } | null = null;
let oauthCardExpanded = false;

let unsubDriveState: (() => void) | null = null;
let keydownHandler: ((e: KeyboardEvent) => void) | null = null;

let userPlaylistsCache: PlaylistSummary[] | null = null;
let userPlaylistsLoading = false;
let userPlaylistsError: string | null = null;

let tagSearchQuery = '';
let tagSortBy: TagSortBy = 'count';
let tagNotice: string | null = null;
let tagVisibleLimit = 100;
const expandedTagVideos = new Set<string>();

/**
 * 再生リスト一覧を取得して一般設定タブのドロップダウンへ反映する
 */
async function loadUserPlaylistsForModal(force = false): Promise<void> {
  if (userPlaylistsLoading) return;
  if (!force && userPlaylistsCache !== null) return;
  userPlaylistsLoading = true;
  userPlaylistsError = null;
  renderModalContent();

  try {
    userPlaylistsCache = await fetchUserPlaylists();
  } catch (err) {
    userPlaylistsError =
      err instanceof Error ? err.message : '再生リスト一覧の取得に失敗しました。';
  } finally {
    userPlaylistsLoading = false;
    renderModalContent();
  }
}

/**
 * 次の列数を計算する（0=標準、範囲内で±1、範囲外なら0に戻す）
 */
function stepColumnValue(
  current: number,
  delta: -1 | 1,
  min: number,
  max: number,
  defaultFromZeroPlus: number,
  defaultFromZeroMinus: number,
): number {
  if (current === 0) {
    return delta > 0 ? defaultFromZeroPlus : defaultFromZeroMinus;
  }
  const next = current + delta;
  if (next < min || next > max) {
    return 0;
  }
  return next;
}

/**
 * Background Service Worker へ同期メッセージを送信する
 */
function sendSyncMessage(request: SyncMessageRequest): Promise<SyncMessageResponse> {
  return new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      resolve({
        ok: false,
        error: '拡張機能バックグラウンドに接続できませんでした。',
      });
      return;
    }

    chrome.runtime.sendMessage(request, (response: SyncMessageResponse | undefined) => {
      if (chrome.runtime.lastError) {
        resolve({
          ok: false,
          error:
            chrome.runtime.lastError.message ?? '拡張機能バックグラウンドとの通信に失敗しました。',
        });
        return;
      }
      resolve(
        response ?? {
          ok: false,
          error: 'バックグラウンドからの応答が空でした。',
        },
      );
    });
  });
}

/**
 * 同期ステータスの日本語ラベルを返す
 */
function getStatusLabel(status: DriveSyncStatus): string {
  switch (status) {
    case 'synced':
      return '同期済み';
    case 'syncing':
      return '同期中...';
    case 'conflict':
      return '要確認（日時差あり）';
    case 'error':
      return 'エラー';
    case 'unconfigured':
      return 'OAuth 未設定';
    case 'idle':
    default:
      return '待機中';
  }
}

/**
 * タイムスタンプを日本語日時表記に変換する
 */
function formatDateTime(timestamp: number | null): string {
  if (!timestamp || timestamp <= 0) return 'まだありません';
  return new Date(timestamp).toLocaleString('ja-JP');
}

/**
 * 各設定キーの現在値をユーザー向け文字列へ変換する
 */
function formatSettingPreview(key: string, settings: ExtensionSettings): string {
  switch (key) {
    case 'gridColumns':
      return settings.gridColumns > 0 ? `${settings.gridColumns} 列` : '標準';
    case 'shortsColumns':
      return settings.shortsColumns > 0 ? `${settings.shortsColumns} 列` : '標準';
    case 'playlistOrder':
      return `${settings.playlistOrder.length} 件登録`;
    case 'collapsedPlaylists': {
      const entries = Object.entries(settings.collapsedPlaylists);
      const closedCount = entries.filter(([, closed]) => closed).length;
      return `${entries.length} 件記録（閉: ${closedCount}）`;
    }
    case 'dummyThumbnails':
      return settings.dummyThumbnails ? 'オン' : 'オフ';
    case 'feedFilter': {
      const f = settings.feedFilter;
      const ngCount = f.mutedKeywords.length + f.mutedChannels.length;
      const toggles =
        (f.liveFilter !== 'all' ? 1 : 0) +
        (f.subscriptionFilter !== 'all' ? 1 : 0) +
        (f.hideWatched ? 1 : 0) +
        (f.hideShortsShelf ? 1 : 0) +
        (f.hideMixes ? 1 : 0) +
        (f.hideMembersOnly ? 1 : 0);
      return `フィルタ: ${toggles}件 / NG: ${ngCount}件`;
    }
    case 'collapsedSubscriptionDates': {
      const entries = Object.entries(settings.collapsedSubscriptionDates);
      const closedCount = entries.filter(([, closed]) => closed).length;
      return `${entries.length} 日記録（閉: ${closedCount}）`;
    }
    case 'subscriptionFolders': {
      const sf = settings.subscriptionFolders;
      const assigned = sf.folders.reduce((sum, f) => sum + f.channelKeys.length, 0);
      return `${sf.folders.length} フォルダ（${assigned} 件分類）`;
    }
    case 'quickAddPlaylistId':
      if (!settings.quickAddPlaylistEnabled) return 'ボタン非表示';
      return settings.quickAddPlaylistTitle || settings.quickAddPlaylistId || '未選択';
    case 'showSubscriptionStatusLine':
      return settings.showSubscriptionStatusLine ? '表示' : '非表示';
    case 'tagCollection':
      return `${settings.tagCollection.tags.length} / ${settings.tagCollection.maxEntries} 件`;
    case 'customNotifications': {
      const cn = settings.customNotifications;
      if (!cn.enabled) return 'オフ';
      return `チャンネル ${cn.channelKeys.length} 件 / キーワード ${cn.keywords.length} 件`;
    }
    case 'hideCreateButton':
      return settings.hideCreateButton ? '非表示' : '表示';
    case 'player': {
      const p = settings.player;
      const onCount = [
        p.timestampsEnabled,
        p.floatComments.enabled,
        p.subtitleAuto.enabled,
        p.customEndscreen.enabled,
        p.sponsorBlock.enabled,
        p.miniPlayer.enabled,
        p.bedtimeReminder.enabled,
        p.breakReminder.enabled,
      ].filter(Boolean).length;
      return `${onCount} / 8 機能オン`;
    }
    default:
      return '-';
  }
}

/**
 * 同期操作リクエストを実行し、結果に応じてUIを更新する
 */
async function runSyncAction(
  request: SyncMessageRequest,
  fallbackSuccess?: string,
): Promise<void> {
  busy = true;
  notice = null;
  renderModalContent();

  try {
    const res = await sendSyncMessage(request);
    if (res.snapshot) {
      syncSnapshot = res.snapshot;
      if (!clientIdDirty) {
        clientIdDraft = res.snapshot.state.customClientId;
      }
      if (request.type === 'KUBEDECK_SYNC_UPDATE_CONFIG' && request.patch.customClientId !== undefined) {
        clientIdDirty = false;
        clientIdDraft = res.snapshot.state.customClientId;
      }
    }
    if (res.ok) {
      const text = res.message ?? fallbackSuccess;
      if (text) {
        notice = { kind: res.conflictDetected ? 'warning' : 'success', text };
      }
    } else {
      notice = {
        kind: 'error',
        text: res.error ?? '処理に失敗しました。',
      };
    }
  } finally {
    busy = false;
    renderModalContent();
  }
}

/**
 * 最新の Google Drive 同期スナップショットを取得する
 */
async function fetchSyncSnapshot(): Promise<void> {
  const res = await sendSyncMessage({ type: 'KUBEDECK_SYNC_GET_STATUS' });
  if (res.ok && res.snapshot) {
    syncSnapshot = res.snapshot;
    if (!clientIdDirty) {
      clientIdDraft = res.snapshot.state.customClientId;
    }
    renderModalContent();

    const hasOAuth =
      res.snapshot.hasManifestOAuth || res.snapshot.state.customClientId.trim().length > 0;
    if (hasOAuth) {
      // 表示時点の Google Drive 側タイムスタンプを非対話で取得して更新する
      const refreshed = await sendSyncMessage({
        type: 'KUBEDECK_SYNC_REFRESH_REMOTE',
        interactive: false,
      });
      if (refreshed.ok && refreshed.snapshot) {
        syncSnapshot = refreshed.snapshot;
        if (!clientIdDirty) {
          clientIdDraft = refreshed.snapshot.state.customClientId;
        }
        renderModalContent();
      }
    }
    return;
  } else if (res.error) {
    notice = { kind: 'error', text: res.error };
  }
  renderModalContent();
}

/**
 * 要素作成ヘルパー
 */
function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * 「一般設定」タブの内容を構築する
 */
function buildGeneralTab(): HTMLElement {
  const container = el('div', 'ytc-modal-section-stack');

  // 列数設定カード
  const layoutCard = el('section', 'ytc-modal-card');
  layoutCard.appendChild(el('h3', 'ytc-modal-card-title', 'グリッド表示設定'));
  layoutCard.appendChild(
    el(
      'p',
      'ytc-modal-card-desc',
      'YouTube ホーム画面・検索結果・再生リスト等に表示するサムネイルの列数を調整します。「標準」をクリックするか範囲外へ動かすと YouTube デフォルトに戻ります。',
    ),
  );

  // 通常動画列数
  const gridRow = el('div', 'ytc-modal-setting-row');
  const gridInfo = el('div', 'ytc-modal-setting-info');
  gridInfo.append(
    el('div', 'ytc-modal-setting-label', '通常動画の列数'),
    el('div', 'ytc-modal-setting-help', '1行あたりに表示する通常動画数（2〜8列 / 標準）'),
  );
  const gridStepper = el('div', 'ytc-modal-stepper');
  const gridDec = el('button', 'ytc-modal-step-btn', '−');
  gridDec.type = 'button';
  gridDec.setAttribute('aria-label', '通常動画の列数を減らす');
  gridDec.addEventListener('click', () => {
    latestUpdateCallback?.({
      gridColumns: stepColumnValue(latestSettings.gridColumns, -1, 2, 8, 4, 3),
    });
  });
  const gridVal = el(
    'button',
    `ytc-modal-step-val${latestSettings.gridColumns > 0 ? ' is-active' : ''}`,
    latestSettings.gridColumns > 0 ? `${latestSettings.gridColumns}列` : '標準',
  );
  gridVal.type = 'button';
  gridVal.title = 'クリックで標準に戻す';
  gridVal.addEventListener('click', () => {
    latestUpdateCallback?.({ gridColumns: 0 });
  });
  const gridInc = el('button', 'ytc-modal-step-btn', '＋');
  gridInc.type = 'button';
  gridInc.setAttribute('aria-label', '通常動画の列数を増やす');
  gridInc.addEventListener('click', () => {
    latestUpdateCallback?.({
      gridColumns: stepColumnValue(latestSettings.gridColumns, 1, 2, 8, 4, 3),
    });
  });
  gridStepper.append(gridDec, gridVal, gridInc);
  gridRow.append(gridInfo, gridStepper);

  // ショート動画列数
  const shortsRow = el('div', 'ytc-modal-setting-row');
  const shortsInfo = el('div', 'ytc-modal-setting-info');
  shortsInfo.append(
    el('div', 'ytc-modal-setting-label', 'ショート動画の列数'),
    el('div', 'ytc-modal-setting-help', '1行あたりに表示するショート動画数（2〜10列 / 標準）'),
  );
  const shortsStepper = el('div', 'ytc-modal-stepper');
  const shortsDec = el('button', 'ytc-modal-step-btn', '−');
  shortsDec.type = 'button';
  shortsDec.setAttribute('aria-label', 'ショート動画の列数を減らす');
  shortsDec.addEventListener('click', () => {
    latestUpdateCallback?.({
      shortsColumns: stepColumnValue(latestSettings.shortsColumns, -1, 2, 10, 6, 5),
    });
  });
  const shortsVal = el(
    'button',
    `ytc-modal-step-val${latestSettings.shortsColumns > 0 ? ' is-active' : ''}`,
    latestSettings.shortsColumns > 0 ? `${latestSettings.shortsColumns}列` : '標準',
  );
  shortsVal.type = 'button';
  shortsVal.title = 'クリックで標準に戻す';
  shortsVal.addEventListener('click', () => {
    latestUpdateCallback?.({ shortsColumns: 0 });
  });
  const shortsInc = el('button', 'ytc-modal-step-btn', '＋');
  shortsInc.type = 'button';
  shortsInc.setAttribute('aria-label', 'ショート動画の列数を増やす');
  shortsInc.addEventListener('click', () => {
    latestUpdateCallback?.({
      shortsColumns: stepColumnValue(latestSettings.shortsColumns, 1, 2, 10, 6, 5),
    });
  });
  shortsStepper.append(shortsDec, shortsVal, shortsInc);
  shortsRow.append(shortsInfo, shortsStepper);

  layoutCard.append(gridRow, shortsRow);
  container.appendChild(layoutCard);

  // 再生リスト表示設定カード
  const plCard = el('section', 'ytc-modal-card');
  plCard.appendChild(el('h3', 'ytc-modal-card-title', '再生リスト表示設定'));
  plCard.appendChild(
    el(
      'p',
      'ytc-modal-card-desc',
      '「再生リスト」デッキ内で保存された並び順と蛇腹の開閉状態を管理します。',
    ),
  );

  const orderRow = el('div', 'ytc-modal-setting-row');
  const orderInfo = el('div', 'ytc-modal-setting-info');
  orderInfo.append(
    el('div', 'ytc-modal-setting-label', '再生リストの表示順'),
    el('div', 'ytc-modal-setting-help', `現在の登録件数: ${latestSettings.playlistOrder.length} 件`),
  );
  const resetOrderBtn = el('button', 'ytc-modal-btn', '並び順をリセット');
  resetOrderBtn.type = 'button';
  resetOrderBtn.disabled = latestSettings.playlistOrder.length === 0;
  resetOrderBtn.addEventListener('click', () => {
    latestUpdateCallback?.({ playlistOrder: [] });
  });
  orderRow.append(orderInfo, resetOrderBtn);

  const collapsedEntries = Object.entries(latestSettings.collapsedPlaylists);
  const closedCount = collapsedEntries.filter(([, closed]) => closed).length;
  const collapseRow = el('div', 'ytc-modal-setting-row');
  const collapseInfo = el('div', 'ytc-modal-setting-info');
  collapseInfo.append(
    el('div', 'ytc-modal-setting-label', '再生リストの開閉状態'),
    el(
      'div',
      'ytc-modal-setting-help',
      `現在の記録件数: ${collapsedEntries.length} 件（閉じているリスト: ${closedCount} 件）`,
    ),
  );
  const resetCollapseBtn = el('button', 'ytc-modal-btn', '開閉状態をリセット');
  resetCollapseBtn.type = 'button';
  resetCollapseBtn.disabled = collapsedEntries.length === 0;
  resetCollapseBtn.addEventListener('click', () => {
    latestUpdateCallback?.({ collapsedPlaylists: {} });
  });
  collapseRow.append(collapseInfo, resetCollapseBtn);

  plCard.append(orderRow, collapseRow);
  container.appendChild(plCard);

  // サムネイル機能カード（「後で見る」ボタン・登録／未登録ライン）
  const thumbCard = el('section', 'ytc-modal-card');
  thumbCard.appendChild(el('h3', 'ytc-modal-card-title', 'サムネイル機能'));
  thumbCard.appendChild(
    el(
      'p',
      'ytc-modal-card-desc',
      'サムネイル左下の「後で見る」ボタンと、外側の登録／未登録ライン（緑・オレンジ）を切り替えます。',
    ),
  );

  // 「後で見る」ボタン ON/OFF
  const quickEnableRow = el('label', 'ytc-modal-toggle-row');
  const quickEnableInfo = el('div', 'ytc-modal-setting-info');
  quickEnableInfo.append(
    el('div', 'ytc-modal-setting-label', '左下に「後で見る」ボタンを表示'),
    el(
      'div',
      'ytc-modal-setting-help',
      'クリック1回で下の指定再生リストへ動画を「後で見る」として追加します。',
    ),
  );
  const quickEnableCheck = document.createElement('input');
  quickEnableCheck.type = 'checkbox';
  quickEnableCheck.className = 'ytc-modal-checkbox';
  quickEnableCheck.checked = latestSettings.quickAddPlaylistEnabled;
  quickEnableCheck.addEventListener('change', () => {
    latestUpdateCallback?.({ quickAddPlaylistEnabled: quickEnableCheck.checked });
  });
  quickEnableRow.append(quickEnableInfo, quickEnableCheck);
  thumbCard.appendChild(quickEnableRow);

  // 「後で見る」の再生リスト選択
  const targetRow = el('div', 'ytc-modal-setting-row');
  const targetInfo = el('div', 'ytc-modal-setting-info');
  targetInfo.append(
    el('div', 'ytc-modal-setting-label', '後で見る'),
    el(
      'div',
      'ytc-modal-setting-help',
      userPlaylistsError
        ? userPlaylistsError
        : latestSettings.quickAddPlaylistTitle
          ? `現在: ${latestSettings.quickAddPlaylistTitle}`
          : '未選択（ボタンをクリックするとこの画面が開きます）',
    ),
  );

  const selectWrap = el('div', 'ytc-modal-input-row');
  const plSelect = document.createElement('select');
  plSelect.className = 'ytc-modal-input';
  plSelect.style.minWidth = '180px';
  plSelect.disabled = userPlaylistsLoading;

  const emptyOpt = document.createElement('option');
  emptyOpt.value = '';
  emptyOpt.textContent = userPlaylistsLoading ? '読み込み中...' : '再生リストを選択...';
  plSelect.appendChild(emptyOpt);

  if (userPlaylistsCache) {
    for (const pl of userPlaylistsCache) {
      const opt = document.createElement('option');
      opt.value = pl.id;
      opt.textContent = pl.title;
      if (pl.id === latestSettings.quickAddPlaylistId) {
        opt.selected = true;
      }
      plSelect.appendChild(opt);
    }
  } else if (latestSettings.quickAddPlaylistId) {
    const savedOpt = document.createElement('option');
    savedOpt.value = latestSettings.quickAddPlaylistId;
    savedOpt.textContent =
      latestSettings.quickAddPlaylistTitle || latestSettings.quickAddPlaylistId;
    savedOpt.selected = true;
    plSelect.appendChild(savedOpt);
  }

  plSelect.addEventListener('change', () => {
    const id = plSelect.value;
    const matched = userPlaylistsCache?.find((p) => p.id === id);
    latestUpdateCallback?.({
      quickAddPlaylistId: id,
      quickAddPlaylistTitle: matched?.title ?? '',
    });
  });

  const reloadPlBtn = el('button', 'ytc-modal-btn', userPlaylistsLoading ? '...' : '再読込');
  reloadPlBtn.type = 'button';
  reloadPlBtn.disabled = userPlaylistsLoading;
  reloadPlBtn.addEventListener('click', () => {
    void loadUserPlaylistsForModal(true);
  });

  selectWrap.append(plSelect, reloadPlBtn);
  targetRow.append(targetInfo, selectWrap);
  thumbCard.appendChild(targetRow);

  // 右〜下 L字ライン ON/OFF
  const lineRow = el('label', 'ytc-modal-toggle-row');
  const lineInfo = el('div', 'ytc-modal-setting-info');
  lineInfo.append(
    el('div', 'ytc-modal-setting-label', 'サムネイル外側に登録／未登録ラインを表示'),
    el(
      'div',
      'ytc-modal-setting-help',
      '右側〜下側に 緑（登録チャンネル） / オレンジ（未登録チャンネル）のラインを表示します。',
    ),
  );
  const lineCheck = document.createElement('input');
  lineCheck.type = 'checkbox';
  lineCheck.className = 'ytc-modal-checkbox';
  lineCheck.checked = latestSettings.showSubscriptionStatusLine;
  lineCheck.addEventListener('change', () => {
    latestUpdateCallback?.({ showSubscriptionStatusLine: lineCheck.checked });
  });
  lineRow.append(lineInfo, lineCheck);
  thumbCard.appendChild(lineRow);

  // ヘッダー「＋ 作成」ボタン非表示
  const hideCreateRow = el('label', 'ytc-modal-toggle-row');
  const hideCreateInfo = el('div', 'ytc-modal-setting-info');
  hideCreateInfo.append(
    el('div', 'ytc-modal-setting-label', 'ヘッダーの「＋ 作成」ボタンを非表示にする'),
    el(
      'div',
      'ytc-modal-setting-help',
      'オンにすると、YouTube 画面右上の「＋ 作成」ボタンを隠します。',
    ),
  );
  const hideCreateCheck = document.createElement('input');
  hideCreateCheck.type = 'checkbox';
  hideCreateCheck.className = 'ytc-modal-checkbox';
  hideCreateCheck.checked = latestSettings.hideCreateButton;
  hideCreateCheck.addEventListener('change', () => {
    latestUpdateCallback?.({ hideCreateButton: hideCreateCheck.checked });
  });
  hideCreateRow.append(hideCreateInfo, hideCreateCheck);
  thumbCard.appendChild(hideCreateRow);

  container.appendChild(thumbCard);

  // 補足ポリシー
  const note = el(
    'div',
    'ytc-modal-policy-note',
    '変更した設定は YouTube 画面に即時反映されます。Google Drive 同期が有効な場合、すべての設定が自動でクラウドへ共有されます。',
  );
  container.appendChild(note);

  return container;
}

/**
 * 「Google Drive 同期」タブの内容を構築する
 */
function buildDriveTab(): HTMLElement {
  const container = el('div', 'ytc-modal-section-stack');

  if (!syncSnapshot) {
    const loadingCard = el('section', 'ytc-modal-card');
    loadingCard.appendChild(el('p', 'ytc-modal-card-desc', 'Google Drive 同期情報を読み込み中...'));
    container.appendChild(loadingCard);
    return container;
  }

  const { state, settings, redirectUri, hasManifestOAuth } = syncSnapshot;
  const hasOAuthConfigured = hasManifestOAuth || state.customClientId.trim().length > 0;

  if (notice) {
    const banner = el('div', `ytc-modal-banner is-${notice.kind}`, notice.text);
    banner.setAttribute('role', 'status');
    container.appendChild(banner);
  } else if (state.lastError) {
    const errBanner = el('div', 'ytc-modal-banner is-error', `直近のエラー: ${state.lastError}`);
    errBanner.setAttribute('role', 'alert');
    container.appendChild(errBanner);
  }

  // ステータスと操作カード
  const statusCard = el('section', 'ytc-modal-card');
  const statusHeader = el('div', 'ytc-modal-card-header-row');
  statusHeader.appendChild(el('h3', 'ytc-modal-card-title', '同期ステータスと操作'));
  statusHeader.appendChild(
    el('span', `ytc-modal-badge status-${state.status}`, getStatusLabel(state.status)),
  );
  statusCard.appendChild(statusHeader);

  const conflict = hasTimestampConflict(state.localUpdatedAt, state.remoteUpdatedAt);
  const hasBothTimestamps =
    state.localUpdatedAt > 0 && state.remoteUpdatedAt !== null && state.remoteUpdatedAt > 0;
  const isRemoteNewer =
    hasBothTimestamps && (state.remoteUpdatedAt as number) > state.localUpdatedAt;
  const isLocalNewer =
    hasBothTimestamps && state.localUpdatedAt > (state.remoteUpdatedAt as number);

  // Google Drive とローカルのタイムスタンプ比較および1時間以上誤差時の操作を1つのパネルに統合
  const timestampPanel = el(
    'div',
    conflict ? 'ytc-modal-timestamp-panel is-conflict' : 'ytc-modal-timestamp-panel',
  );

  if (conflict && state.remoteUpdatedAt !== null) {
    const diffText = formatTimestampDiff(Math.abs(state.remoteUpdatedAt - state.localUpdatedAt));
    const newerText =
      state.remoteUpdatedAt > state.localUpdatedAt
        ? 'Google Drive 側のデータの方が新しいです。どちらのデータを採用するか選択してください。'
        : 'ローカル側のデータの方が新しいです。どちらのデータを採用するか選択してください。';

    const conflictHeader = el('div', 'ytc-modal-conflict-header');
    conflictHeader.setAttribute('role', 'alert');
    conflictHeader.appendChild(
      el(
        'div',
        'ytc-modal-conflict-title',
        `タイムスタンプに1時間以上の差があります（差: 約 ${diffText}）`,
      ),
    );
    conflictHeader.appendChild(el('div', 'ytc-modal-conflict-desc', newerText));
    timestampPanel.appendChild(conflictHeader);
  }

  const timestampColumns = el('div', 'ytc-modal-timestamp-columns');

  const createTimestampColumn = (options: {
    label: string;
    value: string;
    isNewer: boolean;
    buttonLabel?: string;
    isPrimaryButton?: boolean;
    onAction?: () => void;
  }) => {
    const col = el(
      'div',
      options.isNewer ? 'ytc-modal-timestamp-col is-newer' : 'ytc-modal-timestamp-col',
    );
    const head = el('div', 'ytc-modal-timestamp-col-head');
    head.appendChild(el('span', 'ytc-modal-timestamp-label', options.label));
    if (options.isNewer) {
      head.appendChild(el('span', 'ytc-modal-newer-badge', '新しい'));
    }
    col.appendChild(head);
    col.appendChild(el('div', 'ytc-modal-timestamp-value', options.value));

    if (conflict && options.buttonLabel && options.onAction) {
      const btn = el(
        'button',
        options.isPrimaryButton
          ? 'ytc-modal-btn is-primary ytc-modal-timestamp-btn'
          : 'ytc-modal-btn ytc-modal-timestamp-btn',
        options.buttonLabel,
      );
      btn.type = 'button';
      btn.disabled = busy || !hasOAuthConfigured;
      btn.addEventListener('click', options.onAction);
      col.appendChild(btn);
    }

    return col;
  };

  timestampColumns.append(
    createTimestampColumn({
      label: 'Google Drive 最終更新',
      value: formatDateTime(state.remoteUpdatedAt),
      isNewer: isRemoteNewer,
      buttonLabel: 'Google Drive からダウンロード',
      isPrimaryButton: isRemoteNewer,
      onAction: () => {
        void runSyncAction({ type: 'KUBEDECK_SYNC_PULL', interactive: true });
      },
    }),
    createTimestampColumn({
      label: 'ローカル最終更新',
      value: formatDateTime(state.localUpdatedAt),
      isNewer: isLocalNewer,
      buttonLabel: 'ローカルからアップロード',
      isPrimaryButton: isLocalNewer,
      onAction: () => {
        void runSyncAction({ type: 'KUBEDECK_SYNC_PUSH', interactive: true });
      },
    }),
  );

  timestampPanel.appendChild(timestampColumns);
  statusCard.appendChild(timestampPanel);

  const metaGrid = el('div', 'ytc-modal-meta-grid');
  const addMeta = (label: string, value: string, isCode = false) => {
    const item = el('div', 'ytc-modal-meta-item');
    item.appendChild(el('span', 'ytc-modal-meta-label', label));
    if (isCode) {
      const val = el('span', 'ytc-modal-meta-value');
      val.append('アプリ専用領域 / ');
      const code = el('code', 'ytc-modal-code', value);
      val.appendChild(code);
      item.appendChild(val);
    } else {
      item.appendChild(el('span', 'ytc-modal-meta-value', value));
    }
    metaGrid.appendChild(item);
  };
  addMeta('最終同期日時', formatDateTime(state.lastSyncedAt));
  addMeta('Drive 上の保存先', DRIVE_SYNC_FILE_NAME, true);
  statusCard.appendChild(metaGrid);

  // トグル：同期有効
  const enableRow = el('label', 'ytc-modal-toggle-row');
  const enableInfo = el('div', 'ytc-modal-setting-info');
  enableInfo.append(
    el('div', 'ytc-modal-setting-label', 'Google Drive 同期を有効にする'),
    el(
      'div',
      'ytc-modal-setting-help',
      '同じ Google アカウントを使う別端末・別プロファイルと KubeDeck 設定を共有します。',
    ),
  );
  const enableCheck = document.createElement('input');
  enableCheck.type = 'checkbox';
  enableCheck.className = 'ytc-modal-checkbox';
  enableCheck.checked = state.enabled;
  enableCheck.disabled = busy;
  enableCheck.addEventListener('change', () => {
    void runSyncAction({
      type: 'KUBEDECK_SYNC_UPDATE_CONFIG',
      patch: { enabled: enableCheck.checked },
    });
  });
  enableRow.append(enableInfo, enableCheck);
  statusCard.appendChild(enableRow);

  // トグル：自動同期
  const autoRow = el('label', 'ytc-modal-toggle-row');
  const autoInfo = el('div', 'ytc-modal-setting-info');
  autoInfo.append(
    el('div', 'ytc-modal-setting-label', '設定変更時に自動同期する'),
    el(
      'div',
      'ytc-modal-setting-help',
      '列数や再生リストの並び順・開閉状態を変更すると、3秒後に自動で Google Drive へ保存します。',
    ),
  );
  const autoCheck = document.createElement('input');
  autoCheck.type = 'checkbox';
  autoCheck.className = 'ytc-modal-checkbox';
  autoCheck.checked = state.autoSync;
  autoCheck.disabled = busy || !state.enabled;
  autoCheck.addEventListener('change', () => {
    void runSyncAction({
      type: 'KUBEDECK_SYNC_UPDATE_CONFIG',
      patch: { autoSync: autoCheck.checked },
    });
  });
  autoRow.append(autoInfo, autoCheck);
  statusCard.appendChild(autoRow);

  // アクションボタン群
  const btnRow = el('div', 'ytc-modal-btn-row');
  const syncNowBtn = el('button', 'ytc-modal-btn is-primary', '今すぐ同期');
  syncNowBtn.type = 'button';
  syncNowBtn.disabled = busy || !hasOAuthConfigured;
  syncNowBtn.addEventListener('click', () => {
    void runSyncAction({ type: 'KUBEDECK_SYNC_NOW', interactive: true });
  });

  const pushBtn = el('button', 'ytc-modal-btn', 'ローカル設定を Drive に保存');
  pushBtn.type = 'button';
  pushBtn.disabled = busy || !hasOAuthConfigured;
  pushBtn.addEventListener('click', () => {
    void runSyncAction({ type: 'KUBEDECK_SYNC_PUSH', interactive: true });
  });

  const pullBtn = el('button', 'ytc-modal-btn', 'Drive から設定を復元');
  pullBtn.type = 'button';
  pullBtn.disabled = busy || !hasOAuthConfigured;
  pullBtn.addEventListener('click', () => {
    void runSyncAction({ type: 'KUBEDECK_SYNC_PULL', interactive: true });
  });

  const signOutBtn = el('button', 'ytc-modal-btn is-danger', '連携解除');
  signOutBtn.type = 'button';
  signOutBtn.disabled = busy;
  signOutBtn.addEventListener('click', () => {
    void runSyncAction({ type: 'KUBEDECK_SYNC_SIGN_OUT' });
  });

  btnRow.append(syncNowBtn, pushBtn, pullBtn, signOutBtn);
  statusCard.appendChild(btnRow);
  container.appendChild(statusCard);

  // 共有される設定カード
  const syncListCard = el('section', 'ytc-modal-card');
  syncListCard.appendChild(el('h3', 'ytc-modal-card-title', 'Google Drive で共有する設定'));
  const syncUl = el('ul', 'ytc-modal-catalog-list');
  for (const item of SYNCABLE_SETTINGS_CATALOG) {
    const li = el('li', 'ytc-modal-catalog-item');
    const head = el('div', 'ytc-modal-catalog-head');
    head.append(
      el('span', 'ytc-modal-catalog-title', item.label),
      el('span', 'ytc-modal-catalog-val', formatSettingPreview(item.key, settings)),
    );
    li.append(head, el('p', 'ytc-modal-catalog-desc', item.description));
    syncUl.appendChild(li);
  }
  syncListCard.appendChild(syncUl);
  container.appendChild(syncListCard);

  // 共有されないデータカード
  const excludeCard = el('section', 'ytc-modal-card');
  excludeCard.appendChild(el('h3', 'ytc-modal-card-title', 'Google Drive で共有しないデータ'));
  const excludeUl = el('ul', 'ytc-modal-catalog-list');
  for (const item of EXCLUDED_DATA_CATALOG) {
    const li = el('li', 'ytc-modal-catalog-item');
    const head = el('div', 'ytc-modal-catalog-head');
    head.appendChild(el('span', 'ytc-modal-catalog-title', item.label));
    li.append(head, el('p', 'ytc-modal-catalog-desc', item.description));
    excludeUl.appendChild(li);
  }
  excludeCard.appendChild(excludeUl);
  container.appendChild(excludeCard);

  // OAuth 2.0 接続設定カード（普段使わないためデフォルト折りたたみ・最下部に配置）
  const oauthCard = document.createElement('details');
  oauthCard.className = 'ytc-modal-card ytc-modal-card-collapsible';
  oauthCard.open = oauthCardExpanded;
  oauthCard.addEventListener('toggle', () => {
    oauthCardExpanded = oauthCard.open;
  });

  const oauthSummary = document.createElement('summary');
  oauthSummary.className = 'ytc-modal-card-summary';
  const oauthChevron = el('span', 'ytc-modal-card-chevron', '▾');
  oauthChevron.setAttribute('aria-hidden', 'true');
  oauthSummary.append(el('h3', 'ytc-modal-card-title', 'OAuth 2.0 接続設定'), oauthChevron);
  oauthCard.appendChild(oauthSummary);

  const oauthBody = el('div', 'ytc-modal-card-collapsible-body');

  if (hasManifestOAuth) {
    const p = el('p', 'ytc-modal-card-desc');
    p.append(
      el('code', 'ytc-modal-code', 'manifest.json'),
      ' の ',
      el('code', 'ytc-modal-code', 'oauth2.client_id'),
      ' が設定されているため、Chrome 拡張機能の標準認証を使用します。',
    );
    oauthBody.appendChild(p);
  } else {
    const desc = el('p', 'ytc-modal-card-desc');
    desc.append(
      'Google Drive のアプリ専用領域（',
      el('code', 'ytc-modal-code', DRIVE_SYNC_SCOPE),
      '）のみにアクセスします。マイドライブ内の通常ファイルには一切アクセスしません。',
    );
    oauthBody.appendChild(desc);

    const clientField = el('div', 'ytc-modal-field');
    clientField.appendChild(
      el('label', 'ytc-modal-field-label', 'OAuth 2.0 クライアント ID（ウェブアプリケーション）'),
    );
    const clientInputRow = el('div', 'ytc-modal-input-row');
    const clientInput = document.createElement('input');
    clientInput.type = 'text';
    clientInput.className = 'ytc-modal-input';
    clientInput.id = 'ytc-modal-client-id-input';
    clientInput.placeholder = '1234567890-xxxx.apps.googleusercontent.com';
    clientInput.value = clientIdDraft;
    clientInput.disabled = busy;
    clientInput.addEventListener('input', () => {
      clientIdDraft = clientInput.value;
      clientIdDirty = true;
    });
    const saveClientBtn = el('button', 'ytc-modal-btn is-primary', '保存');
    saveClientBtn.type = 'button';
    saveClientBtn.disabled = busy;
    saveClientBtn.addEventListener('click', () => {
      void runSyncAction(
        {
          type: 'KUBEDECK_SYNC_UPDATE_CONFIG',
          patch: { customClientId: clientIdDraft },
        },
        'クライアント ID を保存しました。',
      );
    });
    clientInputRow.append(clientInput, saveClientBtn);
    clientField.appendChild(clientInputRow);
    oauthBody.appendChild(clientField);

    const redirectField = el('div', 'ytc-modal-field');
    redirectField.appendChild(el('span', 'ytc-modal-field-label', '承認済みリダイレクト URI'));
    const redirectRow = el('div', 'ytc-modal-input-row');
    const redirectInput = document.createElement('input');
    redirectInput.type = 'text';
    redirectInput.className = 'ytc-modal-input';
    redirectInput.value = redirectUri;
    redirectInput.readOnly = true;
    const copyBtn = el('button', 'ytc-modal-btn', 'コピー');
    copyBtn.type = 'button';
    copyBtn.addEventListener('click', () => {
      void navigator.clipboard
        .writeText(redirectUri)
        .then(() => {
          notice = { kind: 'success', text: 'リダイレクト URI をコピーしました。' };
          renderModalContent();
        })
        .catch(() => {
          notice = { kind: 'error', text: 'コピーに失敗しました。手動で選択してコピーしてください。' };
          renderModalContent();
        });
    });
    redirectRow.append(redirectInput, copyBtn);
    redirectField.appendChild(redirectRow);
    oauthBody.appendChild(redirectField);
  }
  oauthCard.appendChild(oauthBody);
  container.appendChild(oauthCard);

  return container;
}

/**
 * 統合タグ一覧をタグ名・使用動画タイトルで検索し、ソート（ピン留め優先）して返す
 */
function filterAndSortTags(
  entries: CollectedTagEntry[],
  videos: Record<string, CollectedTagVideo>,
): CollectedTagEntry[] {
  const q = tagSearchQuery.trim().toLowerCase();
  const filtered = q
    ? entries.filter((item) => {
        if (item.tag.toLowerCase().includes(q)) return true;
        return item.videoIds.some((vid) => {
          const title = videos[vid]?.title ?? '';
          return title.toLowerCase().includes(q);
        });
      })
    : [...entries];

  filtered.sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) {
      return a.pinned ? -1 : 1;
    }
    if (tagSortBy === 'recent') {
      return b.lastSeenAt - a.lastSeenAt;
    }
    if (tagSortBy === 'name') {
      return a.tag.localeCompare(b.tag, 'ja');
    }
    return b.count !== a.count ? b.count - a.count : b.lastSeenAt - a.lastSeenAt;
  });
  return filtered;
}

/**
 * テキストをクリップボードへコピーして通知を更新する
 */
function copyTagsToClipboard(text: string, label: string): void {
  if (!text) return;
  void navigator.clipboard
    .writeText(text)
    .then(() => {
      tagNotice = `${label}をコピーしました。`;
      renderModalContent();
    })
    .catch(() => {
      tagNotice = 'コピーに失敗しました。';
      renderModalContent();
    });
}

/**
 * 統合タグ一覧カードを構築する（使用動画リンク付き・全コピー／全削除／手動追加なし）
 */
function buildUnifiedTagListCard(): HTMLElement {
  const tc = latestSettings.tagCollection;
  const rawList = tc.tags;
  const list = filterAndSortTags(rawList, tc.videos);

  const card = el('section', 'ytc-modal-card');
  const head = el('div', 'ytc-modal-card-header-row');
  const titleWrap = el('div', 'ytc-modal-tag-title-wrap');
  titleWrap.append(
    el('h3', 'ytc-modal-card-title', '収集済みタグ（ハッシュタグ・バックタグ）'),
    el('span', 'ytc-modal-catalog-val', `${rawList.length} / ${tc.maxEntries} 件`),
  );
  head.appendChild(titleWrap);
  card.appendChild(head);

  const listWrap = el('div', 'ytc-modal-tag-list');
  if (list.length === 0) {
    listWrap.appendChild(
      el(
        'span',
        'ytc-modal-card-desc',
        tagSearchQuery.trim()
          ? '一致するタグ・動画は見つかりませんでした。'
          : 'まだ収集されたタグがありません。動画を再生すると自動で追加されます。',
      ),
    );
  } else {
    const visibleItems = list.slice(0, tagVisibleLimit);
    for (const entry of visibleItems) {
      const row = el('div', `ytc-modal-tag-row${entry.pinned ? ' is-pinned' : ''}`);

      const rowHead = el('div', 'ytc-modal-tag-row-head');
      const mainGroup = el('div', 'ytc-modal-tag-row-main');

      const pinBtn = el('button', 'ytc-modal-tag-chip-btn', entry.pinned ? '★' : '☆');
      pinBtn.type = 'button';
      pinBtn.title = entry.pinned ? 'ピン留め解除' : 'ピン留め（上限超過時も削除対象外）';
      pinBtn.addEventListener('click', () => {
        const nextList = rawList.map((e) =>
          e.tag === entry.tag ? { ...e, pinned: !e.pinned } : e,
        );
        latestUpdateCallback?.({
          tagCollection: {
            ...tc,
            tags: nextList,
          },
        });
      });

      const labelBtn = el('button', 'ytc-modal-tag-chip-label', entry.tag);
      labelBtn.type = 'button';
      labelBtn.title = `クリックしてコピー（出現 ${entry.count} 回）`;
      labelBtn.addEventListener('click', () => {
        copyTagsToClipboard(entry.tag, `「${entry.tag}」`);
      });

      const countSpan = el('span', 'ytc-modal-tag-chip-count', `${entry.count}回`);
      mainGroup.append(pinBtn, labelBtn, countSpan);

      const actionGroup = el('div', 'ytc-modal-tag-row-actions');
      const searchLink = document.createElement('a');
      searchLink.className = 'ytc-modal-tag-chip-btn';
      searchLink.textContent = '⌕';
      searchLink.title = 'YouTube で検索';
      searchLink.href = `/results?search_query=${encodeURIComponent(entry.tag)}`;
      searchLink.addEventListener('click', () => closeSettingsModal());

      const delBtn = el('button', 'ytc-modal-tag-chip-btn is-danger', '×');
      delBtn.type = 'button';
      delBtn.title = 'このタグを削除';
      delBtn.addEventListener('click', () => {
        const nextTags = rawList.filter((e) => e.tag !== entry.tag);
        const nextVideos = pruneUnusedTagVideos(nextTags, tc.videos);
        expandedTagVideos.delete(entry.tag.toLowerCase());
        latestUpdateCallback?.({
          tagCollection: {
            ...tc,
            tags: nextTags,
            videos: nextVideos,
          },
        });
      });
      actionGroup.append(searchLink, delBtn);

      rowHead.append(mainGroup, actionGroup);
      row.appendChild(rowHead);

      // 使用動画リンク一覧
      const videosWrap = el('div', 'ytc-modal-tag-videos');
      const videoIds = Array.isArray(entry.videoIds) ? entry.videoIds : [];
      if (videoIds.length === 0) {
        videosWrap.appendChild(el('span', 'ytc-modal-tag-video-empty', '使用動画の記録なし'));
      } else {
        const expandKey = entry.tag.toLowerCase();
        const isExpanded = expandedTagVideos.has(expandKey);
        const shownIds = isExpanded ? videoIds : videoIds.slice(0, 3);

        for (const vid of shownIds) {
          const title = tc.videos[vid]?.title || vid;
          const link = document.createElement('a');
          link.className = 'ytc-modal-tag-video-link';
          link.href = `/watch?v=${encodeURIComponent(vid)}`;
          link.textContent = title;
          link.title = title;
          link.addEventListener('click', () => closeSettingsModal());
          videosWrap.appendChild(link);
        }

        if (videoIds.length > 3) {
          const moreBtn = el(
            'button',
            'ytc-modal-tag-video-more',
            isExpanded ? '折りたたむ' : `他 ${videoIds.length - 3} 件の動画を表示`,
          );
          moreBtn.type = 'button';
          moreBtn.addEventListener('click', () => {
            if (expandedTagVideos.has(expandKey)) {
              expandedTagVideos.delete(expandKey);
            } else {
              expandedTagVideos.add(expandKey);
            }
            renderModalContent();
          });
          videosWrap.appendChild(moreBtn);
        }
      }

      row.appendChild(videosWrap);
      listWrap.appendChild(row);
    }

    if (list.length > tagVisibleLimit) {
      const remain = list.length - tagVisibleLimit;
      const loadMoreBtn = el(
        'button',
        'ytc-modal-btn ytc-modal-tag-load-more',
        `さらに表示（残り ${remain} 件）`,
      );
      loadMoreBtn.type = 'button';
      loadMoreBtn.addEventListener('click', () => {
        tagVisibleLimit += 100;
        renderModalContent();
      });
      listWrap.appendChild(loadMoreBtn);
    }
  }

  card.appendChild(listWrap);
  return card;
}

/**
 * 「タグ管理」タブの内容を構築する
 */
function buildTagsTab(): HTMLElement {
  const container = el('div', 'ytc-modal-section-stack');
  const tc = latestSettings.tagCollection;

  if (tagNotice) {
    const banner = el('div', 'ytc-modal-banner is-success', tagNotice);
    container.appendChild(banner);
  }

  // 自動取得・保存上限・検索・並び替えバー
  const controlCard = el('section', 'ytc-modal-card');
  const autoRow = el('label', 'ytc-modal-toggle-row');
  autoRow.style.borderTop = 'none';
  autoRow.style.paddingTop = '0';
  const autoInfo = el('div', 'ytc-modal-setting-info');
  autoInfo.append(
    el('div', 'ytc-modal-setting-label', '動画再生時にタグを自動取得する'),
    el(
      'div',
      'ytc-modal-setting-help',
      '動画ページを開くと、概要欄のハッシュタグと裏側のバックタグをまとめて自動蓄積し、使用動画と紐づけます（Google Drive 同期対象）。',
    ),
  );
  const autoCheck = document.createElement('input');
  autoCheck.type = 'checkbox';
  autoCheck.className = 'ytc-modal-checkbox';
  autoCheck.checked = tc.autoCollect;
  autoCheck.addEventListener('change', () => {
    latestUpdateCallback?.({
      tagCollection: {
        ...tc,
        autoCollect: autoCheck.checked,
      },
    });
  });
  autoRow.append(autoInfo, autoCheck);
  controlCard.appendChild(autoRow);

  // 保存上限セレクト（1,000〜5,000件）
  const limitRow = el('div', 'ytc-modal-toggle-row');
  const limitInfo = el('div', 'ytc-modal-setting-info');
  limitInfo.append(
    el('div', 'ytc-modal-setting-label', 'タグの保存上限（超過時は古いものから削除）'),
    el(
      'div',
      'ytc-modal-setting-help',
      'ピン留め済みのタグを優先して保持し、上限を超えた場合は最終取得日時が古いタグから自動削除します。',
    ),
  );
  const limitSelect = document.createElement('select');
  limitSelect.className = 'ytc-modal-input';
  limitSelect.style.flex = '0 0 130px';
  for (const limit of TAG_COLLECTION_MAX_LIMITS) {
    const opt = document.createElement('option');
    opt.value = String(limit);
    opt.textContent = `${limit.toLocaleString()} 件`;
    if (limit === tc.maxEntries) opt.selected = true;
    limitSelect.appendChild(opt);
  }
  limitSelect.addEventListener('change', () => {
    const nextMax = Number(limitSelect.value) as TagCollectionMaxLimit;
    const nextTags = trimTagEntries(tc.tags, nextMax);
    const nextVideos = pruneUnusedTagVideos(nextTags, tc.videos);
    latestUpdateCallback?.({
      tagCollection: {
        ...tc,
        maxEntries: nextMax,
        tags: nextTags,
        videos: nextVideos,
      },
    });
  });
  limitRow.append(limitInfo, limitSelect);
  controlCard.appendChild(limitRow);

  const filterRow = el('div', 'ytc-modal-input-row');
  filterRow.style.marginTop = '10px';
  const searchInput = document.createElement('input');
  searchInput.id = 'ytc-modal-tag-search-input';
  searchInput.type = 'search';
  searchInput.className = 'ytc-modal-input';
  searchInput.placeholder = 'タグ・動画タイトルを検索...';
  searchInput.value = tagSearchQuery;
  searchInput.addEventListener('input', () => {
    tagSearchQuery = searchInput.value;
    tagVisibleLimit = 100;
    renderModalContent();
  });

  const sortSelect = document.createElement('select');
  sortSelect.className = 'ytc-modal-input';
  sortSelect.style.flex = '0 0 150px';
  const sorts: ReadonlyArray<{ value: TagSortBy; label: string }> = [
    { value: 'count', label: '出現回数順' },
    { value: 'recent', label: '新着順' },
    { value: 'name', label: '名前順' },
  ];
  for (const s of sorts) {
    const opt = document.createElement('option');
    opt.value = s.value;
    opt.textContent = s.label;
    if (s.value === tagSortBy) opt.selected = true;
    sortSelect.appendChild(opt);
  }
  sortSelect.addEventListener('change', () => {
    tagSortBy = sortSelect.value as TagSortBy;
    tagVisibleLimit = 100;
    renderModalContent();
  });

  filterRow.append(searchInput, sortSelect);
  controlCard.appendChild(filterRow);
  container.appendChild(controlCard);

  // 現在再生中の動画から取得したタグ（統合表示・一括コピーなし）
  const current = getCurrentVideoTags();
  if (current) {
    const currentCard = el('section', 'ytc-modal-card');
    currentCard.appendChild(el('h3', 'ytc-modal-card-title', '現在再生中の動画'));
    currentCard.appendChild(el('p', 'ytc-modal-card-desc', current.title || current.videoId));

    const group = el('div', 'ytc-modal-current-tag-group');
    const gHead = el('div', 'ytc-modal-card-header-row');
    gHead.appendChild(el('span', 'ytc-modal-field-label', `取得タグ (${current.tags.length})`));
    group.appendChild(gHead);
    const wrap = el('div', 'ytc-modal-tag-grid');
    if (current.tags.length === 0) {
      wrap.appendChild(el('span', 'ytc-modal-card-desc', 'なし'));
    } else {
      for (const t of current.tags) {
        const chip = el('button', 'ytc-modal-tag-chip is-readonly', t);
        chip.type = 'button';
        chip.title = 'クリックでコピー';
        chip.addEventListener('click', () => copyTagsToClipboard(t, `「${t}」`));
        wrap.appendChild(chip);
      }
    }
    group.appendChild(wrap);
    currentCard.appendChild(group);
    container.appendChild(currentCard);
  }

  // ハッシュタグ・バックタグ統合管理カード（使用動画一覧付き）
  container.appendChild(buildUnifiedTagListCard());

  return container;
}

/**
 * 「テスト」タブの内容を構築する
 */
function buildTestTab(): HTMLElement {
  const container = el('div', 'ytc-modal-section-stack');

  const testCard = el('section', 'ytc-modal-card');
  testCard.appendChild(el('h3', 'ytc-modal-card-title', 'テスト機能'));
  testCard.appendChild(
    el(
      'p',
      'ytc-modal-card-desc',
      'レイアウトや表示確認を行うためのテスト用切り替え機能です。設定状態は他の KubeDeck 設定と同様に保存・同期されます。',
    ),
  );

  const dummyRow = el('div', 'ytc-modal-setting-row');
  const dummyInfo = el('div', 'ytc-modal-setting-info');
  dummyInfo.append(
    el('div', 'ytc-modal-setting-label', 'サムネイルをダミーデータにする'),
    el(
      'div',
      'ytc-modal-setting-help',
      'オンにすると、YouTube 画面および再生リストデッキ上の動画・ショート動画のサムネイルをダミー画像に置き換えます。',
    ),
  );

  const isEnabled = latestSettings.dummyThumbnails;
  const toggleBtn = el(
    'button',
    `ytc-modal-btn${isEnabled ? ' is-primary' : ''}`,
    isEnabled ? 'ON（ダミー表示中）' : 'OFF（元のサムネ）',
  );
  toggleBtn.type = 'button';
  toggleBtn.setAttribute('aria-pressed', isEnabled ? 'true' : 'false');
  toggleBtn.addEventListener('click', () => {
    latestUpdateCallback?.({ dummyThumbnails: !latestSettings.dummyThumbnails });
  });

  dummyRow.append(dummyInfo, toggleBtn);
  testCard.appendChild(dummyRow);
  container.appendChild(testCard);

  return container;
}

/**
 * 「通知設定」タブの内容を構築する
 */
function buildNotificationsTab(): HTMLElement {
  const container = el('div', 'ytc-modal-tab-panel');
  const cn = latestSettings.customNotifications;

  // 1. 基本設定カード
  const generalCard = el('section', 'ytc-modal-card');
  const generalHead = el('div', 'ytc-modal-card-head');
  generalHead.appendChild(el('h3', 'ytc-modal-card-title', 'カスタム通知の基本設定'));
  const resetSeenBtn = el('button', 'ytc-modal-btn', 'すべて未読に戻す');
  resetSeenBtn.type = 'button';
  resetSeenBtn.disabled = cn.seenVideoIds.length === 0;
  resetSeenBtn.addEventListener('click', () => {
    latestUpdateCallback?.({
      customNotifications: {
        ...cn,
        seenVideoIds: [],
      },
    });
  });
  generalHead.appendChild(resetSeenBtn);
  generalCard.appendChild(generalHead);

  const enableRow = el('label', 'ytc-modal-switch-row');
  const enableText = el('div', 'ytc-modal-switch-text');
  enableText.append(
    el('span', 'ytc-modal-switch-title', 'カスタム通知を有効にする'),
    el(
      'span',
      'ytc-modal-switch-desc',
      '登録チャンネルで通知ONにしたチャンネルや、指定キーワードをタイトルに含む新着動画を通知パネルに表示します。',
    ),
  );
  const enableCheck = document.createElement('input');
  enableCheck.type = 'checkbox';
  enableCheck.checked = cn.enabled;
  enableCheck.addEventListener('change', () => {
    latestUpdateCallback?.({
      customNotifications: {
        ...cn,
        enabled: enableCheck.checked,
      },
    });
  });
  enableRow.append(enableText, enableCheck);
  generalCard.appendChild(enableRow);
  container.appendChild(generalCard);

  // 2. タイトルキーワード通知カード
  const kwCard = el('section', 'ytc-modal-card');
  kwCard.appendChild(el('h3', 'ytc-modal-card-title', 'タイトルキーワード通知'));
  kwCard.appendChild(
    el(
      'p',
      'ytc-modal-card-desc',
      '登録チャンネルの新着動画タイトルに指定したキーワードが含まれていれば、チャンネルの通知設定に関わらず必ず通知に表示します。',
    ),
  );

  const inputRow = el('div', 'ytc-modal-input-row');
  const kwInput = document.createElement('input');
  kwInput.id = 'ytc-modal-notif-kw-input';
  kwInput.type = 'text';
  kwInput.className = 'ytc-modal-input';
  kwInput.placeholder = '例: 雑談, 新曲, 生配信, セール...';

  const addKwBtn = el('button', 'ytc-modal-btn is-primary', '追加');
  addKwBtn.type = 'button';

  const addKeyword = () => {
    const raw = kwInput.value.trim();
    if (!raw) return;
    if (cn.keywords.some((k) => k.toLowerCase() === raw.toLowerCase())) {
      kwInput.value = '';
      return;
    }
    kwInput.value = '';
    latestUpdateCallback?.({
      customNotifications: {
        ...cn,
        keywords: [...cn.keywords, raw],
      },
    });
  };
  addKwBtn.addEventListener('click', addKeyword);
  kwInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      addKeyword();
    }
  });
  inputRow.append(kwInput, addKwBtn);
  kwCard.appendChild(inputRow);

  const kwGrid = el('div', 'ytc-modal-tag-grid');
  if (cn.keywords.length === 0) {
    kwGrid.appendChild(el('div', 'ytc-modal-empty', 'キーワードはまだ登録されていません。'));
  } else {
    for (const kw of cn.keywords) {
      const chip = el('span', 'ytc-modal-tag-chip');
      chip.appendChild(el('span', 'ytc-modal-tag-chip-label', kw));
      const delBtn = el('button', 'ytc-modal-tag-chip-btn is-danger', '×');
      delBtn.type = 'button';
      delBtn.title = 'キーワードを削除';
      delBtn.addEventListener('click', () => {
        latestUpdateCallback?.({
          customNotifications: {
            ...cn,
            keywords: cn.keywords.filter((item) => item !== kw),
          },
        });
      });
      chip.appendChild(delBtn);
      kwGrid.appendChild(chip);
    }
  }
  kwCard.appendChild(kwGrid);
  container.appendChild(kwCard);

  // 3. 通知ONの登録チャンネルカード
  const chCard = el('section', 'ytc-modal-card');
  const chHead = el('div', 'ytc-modal-card-head');
  chHead.appendChild(
    el('h3', 'ytc-modal-card-title', `通知ONの登録チャンネル（${cn.channelKeys.length} 件）`),
  );
  const openManageBtn = el('button', 'ytc-modal-btn', '登録チャンネル管理を開く');
  openManageBtn.type = 'button';
  openManageBtn.addEventListener('click', () => {
    closeSettingsModal();
    window.dispatchEvent(new CustomEvent('ytc-open-subscription-folders-manage'));
  });
  chHead.appendChild(openManageBtn);
  chCard.appendChild(chHead);

  chCard.appendChild(
    el(
      'p',
      'ytc-modal-card-desc',
      '登録チャンネル管理画面の各チャンネル右にあるベルアイコンから通知のON/OFFを切り替えられます。',
    ),
  );

  const subChannels = getCachedSubscribedChannels() ?? [];
  const nameByKey = new Map<string, string>();
  for (const ch of subChannels) {
    if (ch.channelId) nameByKey.set(`/channel/${ch.channelId.toLowerCase()}`, ch.title);
    if (ch.href) {
      nameByKey.set(ch.href.split('?')[0].replace(/\/$/, '').trim().toLowerCase(), ch.title);
    }
  }

  const chGrid = el('div', 'ytc-modal-tag-grid');
  if (cn.channelKeys.length === 0) {
    chGrid.appendChild(
      el('div', 'ytc-modal-empty', '通知ONに設定されたチャンネルはまだありません。'),
    );
  } else {
    for (const key of cn.channelKeys) {
      const displayName = nameByKey.get(key) ?? PRESET_CHANNEL_NAMES[key] ?? key;
      const chip = el('span', 'ytc-modal-tag-chip');
      const label = el('span', 'ytc-modal-tag-chip-label', displayName);
      label.title = key;
      const delBtn = el('button', 'ytc-modal-tag-chip-btn is-danger', '×');
      delBtn.type = 'button';
      delBtn.title = '通知を解除';
      delBtn.addEventListener('click', () => {
        latestUpdateCallback?.({
          customNotifications: {
            ...cn,
            channelKeys: cn.channelKeys.filter((item) => item !== key),
          },
        });
      });
      chip.append(label, delBtn);
      chGrid.appendChild(chip);
    }
  }
  chCard.appendChild(chGrid);
  container.appendChild(chCard);

  return container;
}

/**
 * プレイヤー設定を部分更新する
 */
function updatePlayerSettings(patch: Partial<PlayerSettings>): void {
  if (!latestUpdateCallback) return;
  latestUpdateCallback({
    player: {
      ...latestSettings.player,
      ...patch,
    },
  });
}

/**
 * プレイヤータブ用のON/OFFトグル行を作成する
 */
function createPlayerToggleRow(
  label: string,
  desc: string,
  checked: boolean,
  onChange: (next: boolean) => void,
): HTMLElement {
  const row = el('div', 'ytc-player-setting-row');
  const meta = el('div', 'ytc-player-setting-meta');
  meta.append(el('div', 'ytc-player-setting-label', label), el('div', 'ytc-player-setting-desc', desc));

  const toggle = el('label', 'ytc-player-switch');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = checked;
  input.addEventListener('change', () => onChange(input.checked));
  const slider = el('span', 'ytc-player-switch-slider');
  toggle.append(input, slider);

  row.append(meta, toggle);
  return row;
}

/**
 * 「プレイヤー」タブの内容を構築する
 */
function buildPlayerTab(): HTMLElement {
  const container = el('div', 'ytc-modal-stack');
  const p = latestSettings.player;

  // 1. タイムスタンプ＆チャプター
  const tsCard = el('section', 'ytc-modal-card');
  tsCard.appendChild(el('h3', 'ytc-modal-card-title', 'タイムスタンプ＆チャプター'));
  tsCard.appendChild(
    createPlayerToggleRow(
      'ツールバーまとめ表示',
      'コメント欄のタイムスタンプと動画チャプターをツールバーに件数表示し、一覧ポップアップからジャンプ可能にします（外国語は自動翻訳）。',
      p.timestampsEnabled,
      (next) => updatePlayerSettings({ timestampsEnabled: next }),
    ),
  );
  container.appendChild(tsCard);

  // 2. 透明フロートコメント
  const fcCard = el('section', 'ytc-modal-card');
  fcCard.appendChild(el('h3', 'ytc-modal-card-title', '透明フロートコメント'));
  fcCard.appendChild(
    createPlayerToggleRow(
      '透明フロートコメントを表示',
      '動画再生中にコメントを下から上へ自動スクロール表示します（ホバー・広告・一時停止中は停止、ドラッグで自由配置）。',
      p.floatComments.enabled,
      (next) => updatePlayerSettings({ floatComments: { ...p.floatComments, enabled: next } }),
    ),
  );

  const fcControls = el('div', 'ytc-player-grid');

  // 配置
  const posWrap = el('label', 'ytc-player-field');
  posWrap.appendChild(el('span', 'ytc-player-field-label', '配置'));
  const posSelect = document.createElement('select');
  posSelect.className = 'ytc-modal-select';
  for (const opt of [
    { value: 'left', label: '左' },
    { value: 'right', label: '右' },
    { value: 'manual', label: '手動（ドラッグ位置）' },
  ] as const) {
    const o = document.createElement('option');
    o.value = opt.value;
    o.textContent = opt.label;
    o.selected = p.floatComments.position === opt.value;
    posSelect.appendChild(o);
  }
  posSelect.addEventListener('change', () => {
    updatePlayerSettings({
      floatComments: { ...p.floatComments, position: posSelect.value as FloatCommentPosition },
    });
  });
  posWrap.appendChild(posSelect);
  fcControls.appendChild(posWrap);

  // 終了時の挙動
  const endWrap = el('label', 'ytc-player-field');
  endWrap.appendChild(el('span', 'ytc-player-field-label', '終了時の挙動'));
  const endSelect = document.createElement('select');
  endSelect.className = 'ytc-modal-select';
  for (const opt of [
    { value: 'loop', label: 'ループ' },
    { value: 'hide', label: '消す' },
  ] as const) {
    const o = document.createElement('option');
    o.value = opt.value;
    o.textContent = opt.label;
    o.selected = p.floatComments.endBehavior === opt.value;
    endSelect.appendChild(o);
  }
  endSelect.addEventListener('change', () => {
    updatePlayerSettings({
      floatComments: { ...p.floatComments, endBehavior: endSelect.value as FloatCommentEndBehavior },
    });
  });
  endWrap.appendChild(endSelect);
  fcControls.appendChild(endWrap);

  // 文字サイズ
  const fontWrap = el('label', 'ytc-player-field');
  const fontLabel = el('span', 'ytc-player-field-label', `文字サイズ: ${p.floatComments.fontSize}px`);
  const fontRange = document.createElement('input');
  fontRange.type = 'range';
  fontRange.min = '10';
  fontRange.max = '24';
  fontRange.step = '1';
  fontRange.value = String(p.floatComments.fontSize);
  fontRange.addEventListener('input', () => {
    fontLabel.textContent = `文字サイズ: ${fontRange.value}px`;
  });
  fontRange.addEventListener('change', () => {
    updatePlayerSettings({
      floatComments: { ...p.floatComments, fontSize: Number(fontRange.value) },
    });
  });
  fontWrap.append(fontLabel, fontRange);
  fcControls.appendChild(fontWrap);

  // スクロール速度
  const speedWrap = el('label', 'ytc-player-field');
  const formatSpeed = (v: number) => (v === 0 ? '停止' : `${v.toFixed(1)}倍`);
  const speedLabel = el('span', 'ytc-player-field-label', `スクロール速度: ${formatSpeed(p.floatComments.scrollSpeed)}`);
  const speedRange = document.createElement('input');
  speedRange.type = 'range';
  speedRange.min = '0';
  speedRange.max = '3';
  speedRange.step = '0.2';
  speedRange.value = String(p.floatComments.scrollSpeed);
  speedRange.addEventListener('input', () => {
    speedLabel.textContent = `スクロール速度: ${formatSpeed(Number(speedRange.value))}`;
  });
  speedRange.addEventListener('change', () => {
    updatePlayerSettings({
      floatComments: { ...p.floatComments, scrollSpeed: Number(speedRange.value) },
    });
  });
  speedWrap.append(speedLabel, speedRange);
  fcControls.appendChild(speedWrap);

  fcCard.appendChild(fcControls);
  container.appendChild(fcCard);

  // 3. 言語判定＆字幕自動操作
  const subCard = el('section', 'ytc-modal-card');
  subCard.appendChild(el('h3', 'ytc-modal-card-title', '言語判定＆字幕自動操作（日 / 外）'));
  subCard.appendChild(
    createPlayerToggleRow(
      '自動で字幕を切り替え',
      '音声トラック・コメント・タイトルから判定し、日本語動画は字幕OFF、外国語動画は字幕ON＋日本語（自動翻訳含む）を自動選択します。',
      p.subtitleAuto.enabled,
      (next) => updatePlayerSettings({ subtitleAuto: { enabled: next } }),
    ),
  );
  container.appendChild(subCard);

  // 4. カスタムおすすめ動画
  const esCard = el('section', 'ytc-modal-card');
  esCard.appendChild(el('h3', 'ytc-modal-card-title', 'カスタムおすすめ動画（4枚横並び）'));
  esCard.appendChild(
    createPlayerToggleRow(
      'YouTube標準のおすすめを置き換える',
      '1枚目は再生リストの次動画（無ければフォルダからランダム）、2〜4枚目は指定フォルダから重複なしでランダム表示します。',
      p.customEndscreen.enabled,
      (next) => updatePlayerSettings({ customEndscreen: { ...p.customEndscreen, enabled: next } }),
    ),
  );

  const esControls = el('div', 'ytc-player-grid');
  const secWrap = el('label', 'ytc-player-field');
  const secLabel = el('span', 'ytc-player-field-label', `表示タイミング: 終了 ${p.customEndscreen.showBeforeEndSeconds} 秒前`);
  const secRange = document.createElement('input');
  secRange.type = 'range';
  secRange.min = '5';
  secRange.max = '60';
  secRange.step = '1';
  secRange.value = String(p.customEndscreen.showBeforeEndSeconds);
  secRange.addEventListener('input', () => {
    secLabel.textContent = `表示タイミング: 終了 ${secRange.value} 秒前`;
  });
  secRange.addEventListener('change', () => {
    updatePlayerSettings({
      customEndscreen: { ...p.customEndscreen, showBeforeEndSeconds: Number(secRange.value) },
    });
  });
  secWrap.append(secLabel, secRange);
  esControls.appendChild(secWrap);

  const plWrap = el('label', 'ytc-player-field');
  plWrap.appendChild(el('span', 'ytc-player-field-label', 'ランダム選出元フォルダ（再生リスト）'));
  const plSelect = document.createElement('select');
  plSelect.className = 'ytc-modal-select';
  const defaultOpt = document.createElement('option');
  defaultOpt.value = '';
  defaultOpt.textContent = latestSettings.quickAddPlaylistTitle
    ? `後で見る設定と同じ（${latestSettings.quickAddPlaylistTitle}）`
    : '後で見る設定と同じ（未設定時は WL）';
  defaultOpt.selected = !p.customEndscreen.folderPlaylistId;
  plSelect.appendChild(defaultOpt);

  if (userPlaylistsCache) {
    for (const pl of userPlaylistsCache) {
      const o = document.createElement('option');
      o.value = pl.id;
      o.textContent = `${pl.title}${pl.countText ? ` (${pl.countText})` : ''}`;
      o.selected = p.customEndscreen.folderPlaylistId === pl.id;
      plSelect.appendChild(o);
    }
  } else if (p.customEndscreen.folderPlaylistId) {
    const o = document.createElement('option');
    o.value = p.customEndscreen.folderPlaylistId;
    o.textContent = p.customEndscreen.folderPlaylistTitle || p.customEndscreen.folderPlaylistId;
    o.selected = true;
    plSelect.appendChild(o);
  }
  plSelect.addEventListener('change', () => {
    const found = userPlaylistsCache?.find((x) => x.id === plSelect.value);
    updatePlayerSettings({
      customEndscreen: {
        ...p.customEndscreen,
        folderPlaylistId: plSelect.value,
        folderPlaylistTitle: found?.title ?? '',
      },
    });
  });
  plWrap.appendChild(plSelect);
  esControls.appendChild(plWrap);

  esCard.appendChild(esControls);
  container.appendChild(esCard);

  // 5. SponsorBlock
  const sbCard = el('section', 'ytc-modal-card');
  sbCard.appendChild(el('h3', 'ytc-modal-card-title', 'SponsorBlock'));
  sbCard.appendChild(
    createPlayerToggleRow(
      'SponsorBlock を有効にする',
      'スポンサー・自己宣伝・イントロ等をコミュニティデータに基づいてスキップ／ミュートします。',
      p.sponsorBlock.enabled,
      (next) => updatePlayerSettings({ sponsorBlock: { ...p.sponsorBlock, enabled: next } }),
    ),
  );
  sbCard.appendChild(
    createPlayerToggleRow(
      'スキップ通知トーストを表示',
      '自動スキップ時に「元に戻す」ボタン付き通知を表示します。',
      p.sponsorBlock.showNotice,
      (next) => updatePlayerSettings({ sponsorBlock: { ...p.sponsorBlock, showNotice: next } }),
    ),
  );
  sbCard.appendChild(
    createPlayerToggleRow(
      'シークバー上に色バーを表示',
      '対象区間を再生プログレスバー上に色分け表示します。',
      p.sponsorBlock.showBarOverlay,
      (next) => updatePlayerSettings({ sponsorBlock: { ...p.sponsorBlock, showBarOverlay: next } }),
    ),
  );

  const sbGrid = el('div', 'ytc-player-grid');
  const sbKeys = Object.keys(SPONSORBLOCK_CATEGORY_META) as SponsorBlockCategory[];
  for (const cat of sbKeys) {
    const meta = SPONSORBLOCK_CATEGORY_META[cat];
    const field = el('label', 'ytc-player-field');
    const lbl = el('span', 'ytc-player-field-label ytc-sb-field-label');
    const dot = el('span', 'ytc-sb-dot');
    dot.style.backgroundColor = meta.color;
    lbl.append(dot, document.createTextNode(meta.label));

    const select = document.createElement('select');
    select.className = 'ytc-modal-select';
    for (const opt of [
      { value: 'skip', label: '自動スキップ' },
      { value: 'manual', label: '手動ボタン' },
      { value: 'mute', label: 'ミュート' },
      { value: 'ignore', label: '無視' },
    ] as const) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      o.selected = p.sponsorBlock.categories[cat] === opt.value;
      select.appendChild(o);
    }
    select.addEventListener('change', () => {
      updatePlayerSettings({
        sponsorBlock: {
          ...p.sponsorBlock,
          categories: {
            ...p.sponsorBlock.categories,
            [cat]: select.value as SponsorBlockAction,
          },
        },
      });
    });

    field.append(lbl, select);
    sbGrid.appendChild(field);
  }
  sbCard.appendChild(sbGrid);
  container.appendChild(sbCard);

  // 6. スクロール追従ミニプレイヤー
  const mpCard = el('section', 'ytc-modal-card');
  mpCard.appendChild(el('h3', 'ytc-modal-card-title', 'スクロール追従ミニプレイヤー（カスタムPiP）'));
  mpCard.appendChild(
    createPlayerToggleRow(
      'ミニプレイヤーを自動表示',
      '視聴ページを下にスクロールすると Canvas 描画のミニプレイヤーを表示します。',
      p.miniPlayer.enabled,
      (next) => updatePlayerSettings({ miniPlayer: { ...p.miniPlayer, enabled: next } }),
    ),
  );
  const mpControls = el('div', 'ytc-player-grid');
  const cornerWrap = el('label', 'ytc-player-field');
  cornerWrap.appendChild(el('span', 'ytc-player-field-label', '初期配置隅'));
  const cornerSelect = document.createElement('select');
  cornerSelect.className = 'ytc-modal-select';
  for (const opt of [
    { value: 'bottom-right', label: '右下' },
    { value: 'bottom-left', label: '左下' },
    { value: 'top-right', label: '右上' },
    { value: 'top-left', label: '左上' },
  ] as const) {
    const o = document.createElement('option');
    o.value = opt.value;
    o.textContent = opt.label;
    o.selected = p.miniPlayer.corner === opt.value;
    cornerSelect.appendChild(o);
  }
  cornerSelect.addEventListener('change', () => {
    updatePlayerSettings({
      miniPlayer: { ...p.miniPlayer, corner: cornerSelect.value as MiniPlayerCorner },
    });
  });
  cornerWrap.appendChild(cornerSelect);
  mpControls.appendChild(cornerWrap);

  const widthWrap = el('label', 'ytc-player-field');
  const widthLabel = el('span', 'ytc-player-field-label', `横幅: ${p.miniPlayer.width}px`);
  const widthRange = document.createElement('input');
  widthRange.type = 'range';
  widthRange.min = '280';
  widthRange.max = '560';
  widthRange.step = '16';
  widthRange.value = String(p.miniPlayer.width);
  widthRange.addEventListener('input', () => {
    widthLabel.textContent = `横幅: ${widthRange.value}px`;
  });
  widthRange.addEventListener('change', () => {
    updatePlayerSettings({
      miniPlayer: { ...p.miniPlayer, width: Number(widthRange.value) },
    });
  });
  widthWrap.append(widthLabel, widthRange);
  mpControls.appendChild(widthWrap);
  mpCard.appendChild(mpControls);
  container.appendChild(mpCard);

  // 7. 視聴管理・リマインダー
  const rmCard = el('section', 'ytc-modal-card');
  rmCard.appendChild(el('h3', 'ytc-modal-card-title', '視聴管理・リマインダー'));
  rmCard.appendChild(
    createPlayerToggleRow(
      '就寝時間リマインダー',
      '指定時間帯に動画を一時停止し、タブを閉じる／延長／夜更かし選択のオーバーレイを表示します。',
      p.bedtimeReminder.enabled,
      (next) => updatePlayerSettings({ bedtimeReminder: { ...p.bedtimeReminder, enabled: next } }),
    ),
  );
  const bedControls = el('div', 'ytc-player-grid');
  const startWrap = el('label', 'ytc-player-field');
  startWrap.appendChild(el('span', 'ytc-player-field-label', '開始時刻'));
  const startInput = document.createElement('input');
  startInput.type = 'time';
  startInput.className = 'ytc-modal-input';
  startInput.value = p.bedtimeReminder.startTime;
  startInput.addEventListener('change', () => {
    if (startInput.value) {
      updatePlayerSettings({ bedtimeReminder: { ...p.bedtimeReminder, startTime: startInput.value } });
    }
  });
  startWrap.appendChild(startInput);
  bedControls.appendChild(startWrap);

  const endTimeWrap = el('label', 'ytc-player-field');
  endTimeWrap.appendChild(el('span', 'ytc-player-field-label', '終了時刻'));
  const endInput = document.createElement('input');
  endInput.type = 'time';
  endInput.className = 'ytc-modal-input';
  endInput.value = p.bedtimeReminder.endTime;
  endInput.addEventListener('change', () => {
    if (endInput.value) {
      updatePlayerSettings({ bedtimeReminder: { ...p.bedtimeReminder, endTime: endInput.value } });
    }
  });
  endTimeWrap.appendChild(endInput);
  bedControls.appendChild(endTimeWrap);
  rmCard.appendChild(bedControls);

  rmCard.appendChild(
    createPlayerToggleRow(
      '休憩リマインダー',
      '設定した連続再生時間に達すると動画を一時停止して休憩を促します。',
      p.breakReminder.enabled,
      (next) => updatePlayerSettings({ breakReminder: { ...p.breakReminder, enabled: next } }),
    ),
  );
  const breakControls = el('div', 'ytc-player-grid');
  const intervalWrap = el('label', 'ytc-player-field');
  intervalWrap.appendChild(el('span', 'ytc-player-field-label', '連続再生時間（分）'));
  const intervalInput = document.createElement('input');
  intervalInput.type = 'number';
  intervalInput.min = '5';
  intervalInput.max = '240';
  intervalInput.step = '5';
  intervalInput.className = 'ytc-modal-input';
  intervalInput.value = String(p.breakReminder.intervalMinutes);
  intervalInput.addEventListener('change', () => {
    const val = Math.min(240, Math.max(5, Math.round(Number(intervalInput.value) || 60)));
    updatePlayerSettings({ breakReminder: { ...p.breakReminder, intervalMinutes: val } });
  });
  intervalWrap.appendChild(intervalInput);
  breakControls.appendChild(intervalWrap);
  rmCard.appendChild(breakControls);

  container.appendChild(rmCard);
  return container;
}

/**
 * モーダル内部（タブ・本文）を再描画する
 */
function renderModalContent(): void {
  if (!modalBackdrop) return;
  const body = modalBackdrop.querySelector<HTMLElement>('.ytc-modal-body');
  if (!body) return;

  // タブのアクティブ状態を更新
  modalBackdrop.querySelectorAll<HTMLButtonElement>('[data-ytc-settings-tab]').forEach((btn) => {
    const isActive = btn.dataset.ytcSettingsTab === activeTab;
    btn.classList.toggle('is-active', isActive);
    btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
  });

  // 入力欄にフォーカス中の場合は、入力内容が消えないよう再描画をスキップする
  const activeEl = document.activeElement as HTMLElement | null;
  const isEditingClientId =
    activeTab === 'drive' && activeEl?.id === 'ytc-modal-client-id-input';
  const isEditingTagInput =
    activeTab === 'tags' && activeEl?.id === 'ytc-modal-tag-search-input';
  const isEditingNotifKw =
    activeTab === 'notifications' && activeEl?.id === 'ytc-modal-notif-kw-input';
  if (isEditingClientId || isEditingTagInput || isEditingNotifKw) {
    return;
  }

  const prevScrollTop = body.scrollTop;
  body.innerHTML = '';
  if (activeTab === 'general') {
    body.appendChild(buildGeneralTab());
  } else if (activeTab === 'player') {
    body.appendChild(buildPlayerTab());
  } else if (activeTab === 'notifications') {
    body.appendChild(buildNotificationsTab());
  } else if (activeTab === 'drive') {
    body.appendChild(buildDriveTab());
  } else if (activeTab === 'tags') {
    body.appendChild(buildTagsTab());
  } else {
    body.appendChild(buildTestTab());
  }
  body.scrollTop = prevScrollTop;
}

/**
 * 設定モーダルを閉じる
 */
export function closeSettingsModal(): void {
  if (modalBackdrop) {
    modalBackdrop.remove();
    modalBackdrop = null;
  }
  if (unsubDriveState) {
    unsubDriveState();
    unsubDriveState = null;
  }
  if (keydownHandler) {
    document.removeEventListener('keydown', keydownHandler, true);
    keydownHandler = null;
  }
  notice = null;
  oauthCardExpanded = false;
}

/**
 * 設定モーダルを画面中央に開く
 */
export function openSettingsModal(initialTab: SettingsTab = 'general'): void {
  activeTab = initialTab;
  notice = null;

  if (modalBackdrop && modalBackdrop.isConnected) {
    renderModalContent();
    if (activeTab === 'drive') {
      void fetchSyncSnapshot();
    }
    return;
  }

  const backdrop = document.createElement('div');
  backdrop.id = SETTINGS_MODAL_ID;
  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      closeSettingsModal();
    }
  });

  const dialog = el('div', 'ytc-modal-dialog');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', 'KubeDeck 設定');

  // ヘッダー
  const header = el('div', 'ytc-modal-header');
  const titleWrap = el('div');
  titleWrap.append(
    el('h2', 'ytc-modal-title', 'KubeDeck 設定'),
    el('p', 'ytc-modal-subtitle', '表示設定の調整と Google Drive 同期の管理'),
  );
  const closeBtn = el('button', 'ytc-modal-close-btn', '×');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', '設定を閉じる');
  closeBtn.addEventListener('click', () => closeSettingsModal());
  header.append(titleWrap, closeBtn);

  // タブバー
  const tabBar = el('div', 'ytc-modal-tabs');
  tabBar.setAttribute('role', 'tablist');

  const generalTabBtn = el('button', 'ytc-modal-tab-btn', '一般設定');
  generalTabBtn.type = 'button';
  generalTabBtn.dataset.ytcSettingsTab = 'general';
  generalTabBtn.setAttribute('role', 'tab');
  generalTabBtn.addEventListener('click', () => {
    activeTab = 'general';
    notice = null;
    renderModalContent();
  });

  const playerTabBtn = el('button', 'ytc-modal-tab-btn', 'プレイヤー');
  playerTabBtn.type = 'button';
  playerTabBtn.dataset.ytcSettingsTab = 'player';
  playerTabBtn.setAttribute('role', 'tab');
  playerTabBtn.addEventListener('click', () => {
    activeTab = 'player';
    notice = null;
    tagNotice = null;
    renderModalContent();
    void loadUserPlaylistsForModal(false);
  });

  const notifTabBtn = el('button', 'ytc-modal-tab-btn', '通知設定');
  notifTabBtn.type = 'button';
  notifTabBtn.dataset.ytcSettingsTab = 'notifications';
  notifTabBtn.setAttribute('role', 'tab');
  notifTabBtn.addEventListener('click', () => {
    activeTab = 'notifications';
    notice = null;
    tagNotice = null;
    renderModalContent();
  });

  const driveTabBtn = el('button', 'ytc-modal-tab-btn', 'Google Drive 同期');
  driveTabBtn.type = 'button';
  driveTabBtn.dataset.ytcSettingsTab = 'drive';
  driveTabBtn.setAttribute('role', 'tab');
  driveTabBtn.addEventListener('click', () => {
    activeTab = 'drive';
    notice = null;
    renderModalContent();
    void fetchSyncSnapshot();
  });

  const tagsTabBtn = el('button', 'ytc-modal-tab-btn', 'タグ管理');
  tagsTabBtn.type = 'button';
  tagsTabBtn.dataset.ytcSettingsTab = 'tags';
  tagsTabBtn.setAttribute('role', 'tab');
  tagsTabBtn.addEventListener('click', () => {
    activeTab = 'tags';
    notice = null;
    tagNotice = null;
    renderModalContent();
  });

  const testTabBtn = el('button', 'ytc-modal-tab-btn', 'テスト');
  testTabBtn.type = 'button';
  testTabBtn.dataset.ytcSettingsTab = 'test';
  testTabBtn.setAttribute('role', 'tab');
  testTabBtn.addEventListener('click', () => {
    activeTab = 'test';
    notice = null;
    tagNotice = null;
    renderModalContent();
  });

  tabBar.append(generalTabBtn, playerTabBtn, notifTabBtn, driveTabBtn, tagsTabBtn, testTabBtn);

  // 本文
  const body = el('div', 'ytc-modal-body');

  dialog.append(header, tabBar, body);
  backdrop.appendChild(dialog);
  document.body.appendChild(backdrop);
  modalBackdrop = backdrop;

  keydownHandler = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeSettingsModal();
    }
  };
  document.addEventListener('keydown', keydownHandler, true);

  unsubDriveState = subscribeDriveSyncState((nextState) => {
    if (syncSnapshot) {
      syncSnapshot = { ...syncSnapshot, state: nextState };
      if (!clientIdDirty) {
        clientIdDraft = nextState.customClientId;
      }
      if (activeTab === 'drive') {
        renderModalContent();
      }
    }
  });

  renderModalContent();
  void fetchSyncSnapshot();
  if (activeTab === 'general') {
    void loadUserPlaylistsForModal(false);
  }
}

/**
 * 最新のローカル設定・更新コールバックをモーダルに同期する
 */
export function syncSettingsModalState(
  settings: ExtensionSettings,
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  latestSettings = settings;
  latestUpdateCallback = onUpdateSettings;

  if (syncSnapshot) {
    syncSnapshot = { ...syncSnapshot, settings };
  }

  if (modalBackdrop && modalBackdrop.isConnected) {
    renderModalContent();
  }
}
