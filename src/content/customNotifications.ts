import { PRESET_CHANNEL_NAMES } from '../shared/presetFolderChannels';
import { CustomNotificationSettings, ExtensionSettings } from '../shared/types';
import { appendVideoToDigestQueue, showDigestToast } from './digestQueue';
import { querySelectorWithFallback } from './selectors';
import { openSettingsModal } from './settingsModal';
import {
  fetchSubscriptionRecentVideos,
  getCachedSubscribedChannels,
  SubscriptionVideoItem,
} from './subscriptionsFetcher';
import { attachQuickAddButton, isVideoInQuickAddPlaylist } from './thumbnailEnhancements';

const SECTION_ID = 'ytc-custom-notifications-section';
const BADGE_CLASS = 'ytc-notif-custom-badge';
const TAB_ATTR = 'data-ytc-notif-tab';
const TOAST_STACK_ID = 'ytc-notif-toast-stack';
const POPPED_IDS_STORAGE_KEY = 'ytc_notif_popped_ids';
const QUIET_QUEUE_STORAGE_KEY = 'ytc_notif_quiet_queue';
const LAST_DIGEST_DAY_STORAGE_KEY = 'ytc_notif_last_digest_day';
const DEFERRED_REMINDER_COUNT_KEY = 'ytc_reminder_deferred_count';
const CHECK_INTERVAL_MS = 5 * 60 * 1000;

function parseHhmmMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

/**
 * 現在時刻がおやすみ時間帯（日跨ぎ対応）に含まれるか判定する
 */
export function isInQuietHours(
  cn: Pick<CustomNotificationSettings, 'quietHoursEnabled' | 'quietHoursStart' | 'quietHoursEnd'>,
  now = new Date(),
): boolean {
  if (!cn.quietHoursEnabled) return false;
  const start = parseHhmmMinutes(cn.quietHoursStart);
  const end = parseHhmmMinutes(cn.quietHoursEnd);
  if (start === end) return false;
  const cur = now.getHours() * 60 + now.getMinutes();
  return start < end ? cur >= start && cur < end : cur >= start || cur < end;
}

function getTodayKey(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function readQuietQueue(): string[] {
  try {
    const raw = localStorage.getItem(QUIET_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function writeQuietQueue(ids: string[]): void {
  try {
    localStorage.setItem(QUIET_QUEUE_STORAGE_KEY, JSON.stringify(ids.slice(-MAX_POPPED_IDS)));
  } catch {
    // 無視
  }
}

function showDigestSummaryToast(
  items: MatchedNotificationItem[],
  deferredReminderCount: number,
): void {
  const stack = ensureToastStack();
  const toast = document.createElement('div');
  toast.className = 'ytc-notif-toast ytc-cn-digest-toast';

  const body = document.createElement('div');
  body.className = 'ytc-notif-toast-body';
  const badge = document.createElement('div');
  badge.className = 'ytc-notif-toast-label';
  badge.textContent = 'まとめ通知（ダイジェスト）';
  const msg = document.createElement('div');
  msg.className = 'ytc-notif-toast-title';
  const parts: string[] = [];
  if (items.length > 0) parts.push(`新着動画 ${items.length}件`);
  if (deferredReminderCount > 0) parts.push(`保留リマインダー ${deferredReminderCount}件`);
  msg.textContent = `${parts.join(' / ')} がたまっています。`;

  const actions = document.createElement('div');
  actions.className = 'ytc-cn-card-actions';
  if (items.length > 0) {
    const queueBtn = document.createElement('button');
    queueBtn.type = 'button';
    queueBtn.className = 'ytc-cn-action-btn';
    queueBtn.textContent = 'まとめて再生キューへ';
    queueBtn.addEventListener('click', () => {
      void Promise.all(
        items.slice(0, 20).map((it) =>
          appendVideoToDigestQueue({
            videoId: it.video.videoId,
            title: it.video.title,
            channelName: it.video.channelName,
            thumbnailUrl: it.video.thumbnailUrl,
            watchUrl: it.video.watchUrl,
            durationText: it.video.durationText ?? '',
            publishedText: it.video.publishedText ?? '',
          }),
        ),
      ).then(() => {
        showDigestToast(`${Math.min(items.length, 20)}件を再生キューに追加しました`);
        removeToastElement(toast);
      });
    });
    actions.appendChild(queueBtn);
  }
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ytc-cn-action-btn';
  closeBtn.textContent = '閉じる';
  closeBtn.addEventListener('click', () => removeToastElement(toast));
  actions.appendChild(closeBtn);

  body.append(badge, msg, actions);
  toast.appendChild(body);
  stack.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('is-visible'));
  window.setTimeout(() => removeToastElement(toast), 12000);
}

function maybeDispatchDigestNotification(
  settings: ExtensionSettings,
  matchedItems: MatchedNotificationItem[],
): void {
  const cn = settings.customNotifications;
  if (!cn.digestEnabled) return;
  const now = new Date();
  if (isInQuietHours(cn, now)) return;

  const today = getTodayKey(now);
  try {
    if (localStorage.getItem(LAST_DIGEST_DAY_STORAGE_KEY) === today) return;
  } catch {
    return;
  }

  const nowMin = now.getHours() * 60 + now.getMinutes();
  if (nowMin < parseHhmmMinutes(cn.digestTime)) return;

  const quietIds = new Set(readQuietQueue());
  const seenSet = new Set(cn.seenVideoIds);
  const targets = matchedItems.filter(
    (it) => quietIds.has(it.video.videoId) || !seenSet.has(it.video.videoId),
  );
  let deferredReminders = 0;
  try {
    deferredReminders = Number(localStorage.getItem(DEFERRED_REMINDER_COUNT_KEY) ?? '0') || 0;
  } catch {
    deferredReminders = 0;
  }

  if (targets.length === 0 && deferredReminders === 0) return;

  try {
    localStorage.setItem(LAST_DIGEST_DAY_STORAGE_KEY, today);
    localStorage.setItem(QUIET_QUEUE_STORAGE_KEY, '[]');
    localStorage.setItem(DEFERRED_REMINDER_COUNT_KEY, '0');
  } catch {
    // 無視
  }
  showDigestSummaryToast(targets, deferredReminders);
}
const MAX_DISPLAY_ITEMS = 30;
const MAX_SEEN_IDS = 200;
const MAX_POPPED_IDS = 200;
const TOAST_AUTO_HIDE_MS = 8000;
const MAX_CONCURRENT_TOASTS = 3;

type NotificationTab = 'kubedeck' | 'youtube';

interface MatchedNotificationItem {
  video: SubscriptionVideoItem;
  matchedChannel: boolean;
  matchedKeyword: string | null;
}

let latestSettings: ExtensionSettings | null = null;
let latestUpdateCallback: ((patch: Partial<ExtensionSettings>) => void) | null = null;

let cachedVideos: SubscriptionVideoItem[] = [];
let lastCheckedAt = 0;
let fetching = false;
let lastPanelRenderKey = '';
let activeNotifTab: NotificationTab = 'kubedeck';
let poppedVideoIds: Set<string> = new Set();
let poppedIdsInitialized = false;
let checkIntervalTimer: number | null = null;
let previewNotificationItems: MatchedNotificationItem[] = [];
const MAX_PREVIEW_ITEMS = 5;

function loadPoppedIds(): void {
  if (poppedIdsInitialized) return;
  try {
    const raw = localStorage.getItem(POPPED_IDS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        poppedVideoIds = new Set(parsed.filter((x): x is string => typeof x === 'string'));
        poppedIdsInitialized = true;
      }
    }
  } catch {
    // 無視
  }
}

function savePoppedIds(): void {
  try {
    const arr = Array.from(poppedVideoIds).slice(-MAX_POPPED_IDS);
    poppedVideoIds = new Set(arr);
    localStorage.setItem(POPPED_IDS_STORAGE_KEY, JSON.stringify(arr));
  } catch {
    // 無視
  }
}

function ensureToastStack(): HTMLElement {
  let stack = document.getElementById(TOAST_STACK_ID);
  if (!stack) {
    stack = document.createElement('div');
    stack.id = TOAST_STACK_ID;
    stack.setAttribute('aria-live', 'polite');
    document.body.appendChild(stack);
  }
  return stack;
}

function removeToastElement(toast: HTMLElement): void {
  if (toast.dataset.ytcClosing === 'true') return;
  toast.dataset.ytcClosing = 'true';
  toast.classList.remove('is-visible');
  window.setTimeout(() => {
    toast.remove();
  }, 220);
}

/**
 * 画面右下に新着通知ポップアップ（トースト）を表示する
 * （表示後は seenVideoIds に追加しないため、そのままヘッダーの新着通知タブに未読として残る）
 */
function showNotificationToast(item: MatchedNotificationItem): void {
  const stack = ensureToastStack();

  // 同時表示上限を超えたら古いものから閉じる
  const existing = Array.from(stack.querySelectorAll<HTMLElement>('.ytc-notif-toast'));
  while (existing.length >= MAX_CONCURRENT_TOASTS) {
    const oldest = existing.shift();
    if (oldest) removeToastElement(oldest);
  }

  const toast = document.createElement('div');
  toast.className = 'ytc-notif-toast';
  toast.setAttribute('role', 'status');

  const thumb = document.createElement('div');
  thumb.className = 'ytc-notif-toast-thumb';
  if (item.video.thumbnailUrl) {
    const img = document.createElement('img');
    img.src = item.video.thumbnailUrl;
    img.alt = '';
    thumb.appendChild(img);
  }
  if (item.video.isLive) {
    const liveBadge = document.createElement('span');
    liveBadge.className = 'ytc-notif-toast-live';
    liveBadge.textContent = 'LIVE';
    thumb.appendChild(liveBadge);
  }

  const body = document.createElement('div');
  body.className = 'ytc-notif-toast-body';

  const head = document.createElement('div');
  head.className = 'ytc-notif-toast-head';

  const badge = document.createElement('span');
  badge.className = 'ytc-notif-toast-badge';
  badge.textContent = item.matchedKeyword ? `新着: ${item.matchedKeyword}` : '新着通知';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ytc-notif-toast-close';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', '通知を閉じる');
  closeBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    removeToastElement(toast);
  });
  head.append(badge, closeBtn);

  const title = document.createElement('div');
  title.className = 'ytc-notif-toast-title';
  title.textContent = item.video.title;

  const meta = document.createElement('div');
  meta.className = 'ytc-notif-toast-meta';
  meta.textContent = [item.video.channelName, item.video.publishedText].filter(Boolean).join(' • ');

  body.append(head, title, meta);
  toast.append(thumb, body);

  toast.addEventListener('click', () => {
    removeToastElement(toast);
    if (item.video.watchUrl && item.video.watchUrl !== '#') {
      window.open(item.video.watchUrl, '_blank', 'noopener,noreferrer');
    }
  });

  // 自動消去タイマー（ホバー中は一時停止）
  let remainingMs = TOAST_AUTO_HIDE_MS;
  let timerStartedAt = Date.now();
  let hideTimer: number | null = window.setTimeout(() => removeToastElement(toast), remainingMs);

  toast.addEventListener('mouseenter', () => {
    if (hideTimer !== null) {
      window.clearTimeout(hideTimer);
      hideTimer = null;
      remainingMs = Math.max(1000, remainingMs - (Date.now() - timerStartedAt));
    }
  });
  toast.addEventListener('mouseleave', () => {
    if (toast.dataset.ytcClosing === 'true') return;
    timerStartedAt = Date.now();
    hideTimer = window.setTimeout(() => removeToastElement(toast), remainingMs);
  });

  stack.appendChild(toast);
  window.requestAnimationFrame(() => {
    toast.classList.add('is-visible');
  });
}

/**
 * 新規検知した未読通知を右下にポップアップ表示する
 */
function dispatchPopupsForNewItems(
  settings: ExtensionSettings,
  items: MatchedNotificationItem[],
): void {
  loadPoppedIds();
  const seenSet = new Set(settings.customNotifications.seenVideoIds);
  const unreadUnpopped = items.filter(
    (item) =>
      item.video.videoId &&
      !seenSet.has(item.video.videoId) &&
      !poppedVideoIds.has(item.video.videoId),
  );
  if (unreadUnpopped.length === 0) return;

  // おやすみ時間帯中はポップアップを出さず保留キューへ蓄積
  if (isInQuietHours(settings.customNotifications)) {
    const queued = new Set(readQuietQueue());
    for (const item of unreadUnpopped) {
      queued.add(item.video.videoId);
      poppedVideoIds.add(item.video.videoId);
    }
    poppedIdsInitialized = true;
    writeQuietQueue(Array.from(queued));
    savePoppedIds();
    return;
  }

  if (!poppedIdsInitialized) {
    // 初回は大量表示を防ぎ、直近24時間以内の最新3件のみポップアップ表示する
    const recent = unreadUnpopped.filter((item) => item.video.ageSeconds <= 24 * 3600);
    const toShow = recent.slice(0, MAX_CONCURRENT_TOASTS);
    for (const item of unreadUnpopped) {
      poppedVideoIds.add(item.video.videoId);
    }
    poppedIdsInitialized = true;
    savePoppedIds();
    toShow.forEach((item, idx) => {
      window.setTimeout(() => showNotificationToast(item), idx * 280);
    });
    return;
  }

  const toShow = unreadUnpopped.slice(0, MAX_CONCURRENT_TOASTS);
  for (const item of unreadUnpopped) {
    poppedVideoIds.add(item.video.videoId);
  }
  savePoppedIds();
  toShow.forEach((item, idx) => {
    window.setTimeout(() => showNotificationToast(item), idx * 280);
  });
}

/**
 * 設定のテストボタンから新着通知ポップアップを即時テスト表示し、
 * ベル通知（「新着通知」タブ）と未読バッジにも未読として反映する
 */
export function previewCustomNotificationPopup(settings: ExtensionSettings): void {
  latestSettings = settings;
  const matched = computeMatchedNotifications(settings);
  const base = matched.find((item) => !item.video.videoId.startsWith('test_notif_'));
  const testId = `test_notif_${Date.now()}`;
  const target: MatchedNotificationItem = base
    ? {
        ...base,
        video: {
          ...base.video,
          videoId: testId,
          publishedText: 'たった今（テスト）',
          ageSeconds: 0,
        },
        matchedKeyword: base.matchedKeyword ?? 'テスト',
      }
    : {
        video: {
          videoId: testId,
          title: '【テスト通知】新着動画ポップアップの表示確認です',
          channelName: 'KubeDeck テストチャンネル',
          channelUrl: '',
          channelId: '',
          watchUrl: '#',
          thumbnailUrl: '',
          publishedText: 'たった今',
          durationText: '12:34',
          viewsText: '',
          uploadDateKey: '',
          uploadDateLabel: '',
          ageSeconds: 0,
          isLive: false,
          isShort: false,
        },
        matchedChannel: true,
        matchedKeyword: 'テスト',
      };

  previewNotificationItems = [target, ...previewNotificationItems].slice(0, MAX_PREVIEW_ITEMS);
  showNotificationToast(target);
  renderNow();
}

/**
 * 通知コンテナに付与したタブ切り替え属性をすべて解除する
 */
function clearNotificationTabAttr(): void {
  document.querySelectorAll<HTMLElement>(`[${TAB_ATTR}]`).forEach((el) => {
    el.removeAttribute(TAB_ATTR);
  });
}

/**
 * チャンネルURL・IDを比較用の正規化キーに変換する
 */
function normalizeKey(value: string): string {
  return value.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
}

/**
 * 指定要素が画面上に表示されているか判定する
 */
function isVisible(el: HTMLElement | null): boolean {
  if (!el || !el.isConnected) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/**
 * YouTube 右上の通知メニュー（ytd-multi-page-menu-renderer）を検出する
 * （アカウントメニューやその他メニューは除外）
 */
function findNotificationMenuRenderer(): HTMLElement | null {
  const menus = document.querySelectorAll<HTMLElement>('ytd-multi-page-menu-renderer');
  for (const menu of menus) {
    if (menu.querySelector('ytd-active-account-header-renderer')) continue;
    if (menu.querySelector('ytd-notification-renderer')) {
      return menu;
    }
    const headerTitle =
      menu.querySelector<HTMLElement>('ytd-simple-menu-header-renderer #title, #title')
        ?.textContent ?? '';
    if (/通知|Notifications?/i.test(headerTitle)) {
      return menu;
    }
  }
  return null;
}

/**
 * 設定とキャッシュ動画からマッチする通知リストを算出する
 */
function computeMatchedNotifications(settings: ExtensionSettings): MatchedNotificationItem[] {
  const cn = settings.customNotifications;
  if (!cn.enabled || (cn.channelKeys.length === 0 && cn.keywords.length === 0)) {
    return [];
  }

  const targetKeys = new Set(cn.channelKeys.map(normalizeKey));
  const targetNames = new Set<string>();

  for (const key of targetKeys) {
    const presetName = PRESET_CHANNEL_NAMES[key];
    if (presetName) {
      targetNames.add(presetName.trim().toLowerCase());
    }
  }

  const subChannels = getCachedSubscribedChannels() ?? [];
  for (const ch of subChannels) {
    const idKey = ch.channelId ? `/channel/${ch.channelId.toLowerCase()}` : '';
    const hrefKey = ch.href ? normalizeKey(ch.href) : '';
    const matched = (idKey && targetKeys.has(idKey)) || (hrefKey && targetKeys.has(hrefKey));
    if (matched) {
      if (idKey) targetKeys.add(idKey);
      if (hrefKey) targetKeys.add(hrefKey);
      if (ch.title) targetNames.add(ch.title.trim().toLowerCase());
    }
  }

  const lowerKeywords = cn.keywords
    .map((kw) => ({ raw: kw, lower: kw.trim().toLowerCase() }))
    .filter((item) => item.lower.length > 0);

  const results: MatchedNotificationItem[] = [];
  for (const video of cachedVideos) {
    const videoIdKey = video.channelId ? `/channel/${video.channelId.toLowerCase()}` : '';
    const videoUrlKey = video.channelUrl ? normalizeKey(video.channelUrl) : '';
    const videoNameLower = video.channelName ? video.channelName.trim().toLowerCase() : '';

    const matchedChannel =
      Boolean(videoIdKey && targetKeys.has(videoIdKey)) ||
      Boolean(videoUrlKey && targetKeys.has(videoUrlKey)) ||
      Boolean(videoNameLower && targetNames.has(videoNameLower));

    let matchedKeyword: string | null = null;
    if (lowerKeywords.length > 0 && video.title) {
      const lowerTitle = video.title.toLowerCase();
      const hit = lowerKeywords.find((k) => lowerTitle.includes(k.lower));
      if (hit) matchedKeyword = hit.raw;
    }

    if (matchedChannel || matchedKeyword) {
      results.push({ video, matchedChannel, matchedKeyword });
    }
  }

  results.sort((a, b) => a.video.ageSeconds - b.video.ageSeconds);
  if (previewNotificationItems.length > 0) {
    const seenSet = new Set(cn.seenVideoIds);
    const activePreviews = previewNotificationItems.filter(
      (item) => !seenSet.has(item.video.videoId),
    );
    return [...activePreviews, ...results];
  }
  return results;
}

/**
 * 既読動画IDを追記して保存する
 */
function markVideoSeen(videoId: string): void {
  if (!latestSettings || !latestUpdateCallback || !videoId) return;
  const cn = latestSettings.customNotifications;
  if (cn.seenVideoIds.includes(videoId)) return;
  const nextSeen = [...cn.seenVideoIds, videoId];
  const trimmed =
    nextSeen.length > MAX_SEEN_IDS ? nextSeen.slice(nextSeen.length - MAX_SEEN_IDS) : nextSeen;
  latestUpdateCallback({
    customNotifications: {
      ...cn,
      seenVideoIds: trimmed,
    },
  });
}

/**
 * 表示中のマッチ動画をすべて既読にする
 */
function markAllSeen(items: MatchedNotificationItem[]): void {
  if (!latestSettings || !latestUpdateCallback) return;
  const cn = latestSettings.customNotifications;
  const seenSet = new Set(cn.seenVideoIds);
  let changed = false;
  for (const item of items) {
    if (!seenSet.has(item.video.videoId)) {
      seenSet.add(item.video.videoId);
      changed = true;
    }
  }
  if (!changed) return;
  const arr = Array.from(seenSet);
  latestUpdateCallback({
    customNotifications: {
      ...cn,
      seenVideoIds: arr.length > MAX_SEEN_IDS ? arr.slice(arr.length - MAX_SEEN_IDS) : arr,
    },
  });
}

/**
 * ヘッダーの通知ベルアイコンに未読件数バッジを反映する
 */
function updateHeaderBadge(unreadCount: number): void {
  const bellHost = querySelectorWithFallback<HTMLElement>('notificationBell', document, {
    silent: true,
  });
  if (!bellHost) return;

  const existing = bellHost.querySelector<HTMLElement>(`.${BADGE_CLASS}`);
  if (unreadCount <= 0) {
    existing?.remove();
    return;
  }

  const label = unreadCount > 99 ? '99+' : String(unreadCount);
  if (existing) {
    if (existing.textContent !== label) {
      existing.textContent = label;
    }
    return;
  }

  const badge = document.createElement('span');
  badge.className = BADGE_CLASS;
  badge.textContent = label;
  badge.title = `KubeDeck カスタム通知: 未読 ${unreadCount} 件`;
  bellHost.appendChild(badge);
}

/**
 * 通知パネル先頭に KubeDeck カスタム通知セクションを描画する
 */
function renderNotificationPanelSection(
  menu: HTMLElement,
  settings: ExtensionSettings,
  items: MatchedNotificationItem[],
): void {
  const cn = settings.customNotifications;
  const isEnabled = cn.enabled && (cn.channelKeys.length > 0 || cn.keywords.length > 0);
  const existing = document.getElementById(SECTION_ID);

  if (!isEnabled) {
    existing?.remove();
    clearNotificationTabAttr();
    lastPanelRenderKey = '';
    return;
  }

  const mountTarget =
    menu.querySelector<HTMLElement>('#sections') ??
    menu.querySelector<HTMLElement>('#container') ??
    menu;

  if (mountTarget.getAttribute(TAB_ATTR) !== activeNotifTab) {
    mountTarget.setAttribute(TAB_ATTR, activeNotifTab);
  }

  const seenSet = new Set(cn.seenVideoIds);
  const unreadCount = items.filter((item) => !seenSet.has(item.video.videoId)).length;
  const renderKey = JSON.stringify({
    tab: activeNotifTab,
    fetching,
    total: items.length,
    unreadCount,
    quickAddEnabled: settings.quickAddPlaylistEnabled,
    quickAddPlaylistId: settings.quickAddPlaylistId,
    quickAddPlaylistTitle: settings.quickAddPlaylistTitle,
    ids: items.slice(0, MAX_DISPLAY_ITEMS).map((i) => ({
      id: i.video.videoId,
      ch: i.matchedChannel,
      kw: i.matchedKeyword,
      seen: seenSet.has(i.video.videoId),
      added: isVideoInQuickAddPlaylist(i.video.videoId),
    })),
  });

  if (existing && menu.contains(existing) && renderKey === lastPanelRenderKey) {
    return;
  }
  lastPanelRenderKey = renderKey;

  const section = existing ?? document.createElement('section');
  section.id = SECTION_ID;
  section.dataset.activeTab = activeNotifTab;
  section.innerHTML = '';

  const tabBar = document.createElement('div');
  tabBar.className = 'ytc-cn-tabs';
  tabBar.setAttribute('role', 'tablist');

  const createTabButton = (tab: NotificationTab, label: string, badgeCount?: number): HTMLButtonElement => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `ytc-cn-tab${activeNotifTab === tab ? ' is-active' : ''}`;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(activeNotifTab === tab));

    const labelSpan = document.createElement('span');
    labelSpan.textContent = label;
    btn.appendChild(labelSpan);

    if (badgeCount && badgeCount > 0) {
      const badge = document.createElement('span');
      badge.className = 'ytc-cn-tab-badge';
      badge.textContent = badgeCount > 99 ? '99+' : String(badgeCount);
      btn.appendChild(badge);
    }

    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (activeNotifTab === tab) return;
      activeNotifTab = tab;
      const scrollContainer = menu.querySelector<HTMLElement>('#container');
      if (scrollContainer) {
        scrollContainer.scrollTop = 0;
      }
      renderNow();
    });

    return btn;
  };

  tabBar.append(
    createTabButton('kubedeck', 'KubeDeck', unreadCount),
    createTabButton('youtube', 'YouTube'),
  );
  section.appendChild(tabBar);

  if (activeNotifTab === 'kubedeck') {
    const body = document.createElement('div');
    body.className = 'ytc-cn-body';

    const header = document.createElement('div');
    header.className = 'ytc-cn-header';

    const titleWrap = document.createElement('div');
    titleWrap.className = 'ytc-cn-title-wrap';
    const title = document.createElement('span');
    title.className = 'ytc-cn-title';
    title.textContent = 'KubeDeck 通知';
    const countBadge = document.createElement('span');
    countBadge.className = `ytc-cn-count${unreadCount > 0 ? ' has-unread' : ''}`;
    countBadge.textContent =
      unreadCount > 0 ? `未読 ${unreadCount} / ${items.length}` : `${items.length} 件`;
    titleWrap.append(title, countBadge);

    const actions = document.createElement('div');
    actions.className = 'ytc-cn-actions';

    const refreshBtn = document.createElement('button');
    refreshBtn.type = 'button';
    refreshBtn.className = 'ytc-cn-btn';
    refreshBtn.disabled = fetching;
    refreshBtn.textContent = fetching ? '確認中...' : '更新';
    refreshBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      void checkRecentVideos(true);
    });

    const markReadBtn = document.createElement('button');
    markReadBtn.type = 'button';
    markReadBtn.className = 'ytc-cn-btn';
    markReadBtn.disabled = unreadCount === 0;
    markReadBtn.textContent = 'すべて既読';
    markReadBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      markAllSeen(items);
    });

    const settingsBtn = document.createElement('button');
    settingsBtn.type = 'button';
    settingsBtn.className = 'ytc-cn-btn';
    settingsBtn.textContent = '設定';
    settingsBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      openSettingsModal('notifications');
    });

    actions.append(refreshBtn, markReadBtn, settingsBtn);
    header.append(titleWrap, actions);
    body.appendChild(header);

    const list = document.createElement('div');
    list.className = 'ytc-cn-list';

    if (fetching && items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'ytc-cn-empty';
      empty.textContent = '新着動画を確認しています...';
      list.appendChild(empty);
    } else if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'ytc-cn-empty';
      empty.textContent = '該当する新着通知はありません。';
      list.appendChild(empty);
    } else {
      for (const item of items.slice(0, MAX_DISPLAY_ITEMS)) {
        const isUnread = !seenSet.has(item.video.videoId);
        const row = document.createElement('a');
        row.className = `ytc-cn-item${isUnread ? ' is-unread' : ''}`;
        row.href = item.video.watchUrl;
        row.addEventListener('click', (e) => {
          if (
            (e.target as HTMLElement | null)?.closest('.ytc-quick-pl-btn, .ytc-cn-action-btn')
          ) {
            return;
          }
          markVideoSeen(item.video.videoId);
        });

        const dot = document.createElement('span');
        dot.className = 'ytc-cn-unread-dot';

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'ytc-cn-thumb-wrap';

        const thumb = document.createElement('img');
        thumb.className = 'ytc-cn-thumb';
        thumb.src = item.video.thumbnailUrl;
        thumb.alt = '';
        thumb.loading = 'lazy';
        thumbWrap.appendChild(thumb);

        const textWrap = document.createElement('div');
        textWrap.className = 'ytc-cn-item-text';

        const videoTitle = document.createElement('div');
        videoTitle.className = 'ytc-cn-item-title';
        videoTitle.textContent = item.video.title;
        videoTitle.title = item.video.title;

        const meta = document.createElement('div');
        meta.className = 'ytc-cn-item-meta';
        meta.textContent = [item.video.channelName, item.video.publishedText]
          .filter(Boolean)
          .join(' • ');

        const tagsRow = document.createElement('div');
        tagsRow.className = 'ytc-cn-reason-row';
        if (item.matchedChannel) {
          const pill = document.createElement('span');
          pill.className = 'ytc-cn-pill is-channel';
          pill.textContent = '通知チャンネル';
          tagsRow.appendChild(pill);
        }
        if (item.matchedKeyword) {
          const pill = document.createElement('span');
          pill.className = 'ytc-cn-pill is-keyword';
          pill.textContent = `キーワード: ${item.matchedKeyword}`;
          tagsRow.appendChild(pill);
        }

        textWrap.append(videoTitle, meta, tagsRow);
        if (item.video.videoId && !item.video.videoId.startsWith('test_notif_')) {
          const cardActions = document.createElement('div');
          cardActions.className = 'ytc-cn-card-actions';

          const wlBtn = document.createElement('button');
          wlBtn.type = 'button';
          wlBtn.className = 'ytc-cn-action-btn';
          wlBtn.textContent = '+ 後で見る';
          wlBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (wlBtn.disabled) return;
            wlBtn.disabled = true;
            wlBtn.textContent = '追加中...';
            chrome.runtime.sendMessage(
              { type: 'KUBEDECK_ADD_TO_WATCH_LATER', videoId: item.video.videoId },
              (res: { ok?: boolean } | undefined) => {
                if (!chrome.runtime.lastError && res?.ok) {
                  wlBtn.textContent = '✓ 追加済み';
                  wlBtn.classList.add('is-done');
                } else {
                  wlBtn.disabled = false;
                  wlBtn.textContent = '+ 後で見る';
                  showDigestToast('「後で見る」への追加に失敗しました');
                }
              },
            );
          });

          const qBtn = document.createElement('button');
          qBtn.type = 'button';
          qBtn.className = 'ytc-cn-action-btn';
          qBtn.textContent = '+ キュー';
          qBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            void appendVideoToDigestQueue({
              videoId: item.video.videoId,
              title: item.video.title,
              channelName: item.video.channelName,
              thumbnailUrl: item.video.thumbnailUrl,
              watchUrl: item.video.watchUrl,
              durationText: item.video.durationText ?? '',
              publishedText: item.video.publishedText ?? '',
            }).then(() => {
              qBtn.textContent = '✓ 追加済み';
              qBtn.classList.add('is-done');
              showDigestToast('再生キューに追加しました');
            });
          });

          cardActions.append(wlBtn, qBtn);
          textWrap.appendChild(cardActions);
        }
        row.append(dot, thumbWrap, textWrap);
        if (settings.quickAddPlaylistEnabled && item.video.videoId) {
          attachQuickAddButton(row, item.video.videoId, settings, () => {
            renderNow();
          });
        }
        list.appendChild(row);
      }
    }

    body.appendChild(list);
    section.appendChild(body);
  }

  if (section.parentElement !== mountTarget || mountTarget.firstChild !== section) {
    mountTarget.insertBefore(section, mountTarget.firstChild);
  }
}

/**
 * 登録チャンネルの過去7日間動画を取得し、通知表示を更新する
 */
async function checkRecentVideos(force = false): Promise<void> {
  if (fetching || !latestSettings) return;
  const cn = latestSettings.customNotifications;
  if (!cn.enabled || (cn.channelKeys.length === 0 && cn.keywords.length === 0)) return;

  fetching = true;
  renderNow();

  try {
    const videos = await fetchSubscriptionRecentVideos(force);
    cachedVideos = videos;
    lastCheckedAt = Date.now();
    if (latestSettings) {
      const matched = computeMatchedNotifications(latestSettings);
      dispatchPopupsForNewItems(latestSettings, matched);
      maybeDispatchDigestNotification(latestSettings, matched);
    }
  } catch {
    // 取得失敗時は次回インターバルまたは手動更新で再試行する
  } finally {
    fetching = false;
    renderNow();
  }
}

/**
 * 現在のキャッシュと設定でヘッダーバッジと通知パネルを即時更新する
 */
function renderNow(): void {
  if (!latestSettings) return;
  const cn = latestSettings.customNotifications;
  const isEnabled = cn.enabled && (cn.channelKeys.length > 0 || cn.keywords.length > 0);
  const items = isEnabled ? computeMatchedNotifications(latestSettings) : [];
  const seenSet = new Set(cn.seenVideoIds);
  const unreadCount = isEnabled
    ? items.filter((item) => !seenSet.has(item.video.videoId)).length
    : 0;

  updateHeaderBadge(unreadCount);

  const menu = findNotificationMenuRenderer();
  if (menu && isVisible(menu)) {
    renderNotificationPanelSection(menu, latestSettings, items);
  } else {
    // 通知パネルが閉じられたら次回オープン時のデフォルトを KubeDeck タブに戻す
    activeNotifTab = 'kubedeck';
  }
}

/**
 * カスタム通知機能を適用・定期チェックする
 */
export function applyCustomNotifications(
  settings: ExtensionSettings,
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  latestSettings = settings;
  latestUpdateCallback = onUpdateSettings;

  const cn = settings.customNotifications;
  const isEnabled = cn.enabled && (cn.channelKeys.length > 0 || cn.keywords.length > 0);

  if (!isEnabled) {
    if (checkIntervalTimer !== null) {
      window.clearInterval(checkIntervalTimer);
      checkIntervalTimer = null;
    }
    // OFF 時で未読バッジも残っていなければ DOM 探索をスキップして即リターン
    if (document.querySelector(`.${BADGE_CLASS}`)) {
      updateHeaderBadge(0);
    }
    return;
  }

  if (checkIntervalTimer === null) {
    checkIntervalTimer = window.setInterval(() => {
      if (latestSettings?.customNotifications.enabled && !fetching) {
        void checkRecentVideos(false);
      }
    }, CHECK_INTERVAL_MS);
  }
  const menu = findNotificationMenuRenderer();
  const panelJustOpened = Boolean(menu && isVisible(menu) && !document.getElementById(SECTION_ID));
  const isStale = Date.now() - lastCheckedAt > CHECK_INTERVAL_MS;
  if ((lastCheckedAt === 0 || isStale || panelJustOpened) && !fetching) {
    void checkRecentVideos(false);
  } else if (cn.digestEnabled) {
    maybeDispatchDigestNotification(settings, computeMatchedNotifications(settings));
  }

  renderNow();
}
