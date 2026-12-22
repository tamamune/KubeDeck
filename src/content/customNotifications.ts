import { PRESET_CHANNEL_NAMES } from '../shared/presetFolderChannels';
import { ExtensionSettings } from '../shared/types';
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
const CHECK_INTERVAL_MS = 5 * 60 * 1000;
const MAX_DISPLAY_ITEMS = 30;
const MAX_SEEN_IDS = 200;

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
  const bellHost = document.querySelector<HTMLElement>('ytd-notification-topbar-button-renderer');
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
          if ((e.target as HTMLElement | null)?.closest('.ytc-quick-pl-btn')) {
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

  if (isEnabled) {
    const menu = findNotificationMenuRenderer();
    const panelJustOpened = Boolean(menu && isVisible(menu) && !document.getElementById(SECTION_ID));
    const isStale = Date.now() - lastCheckedAt > CHECK_INTERVAL_MS;
    if ((lastCheckedAt === 0 || isStale || panelJustOpened) && !fetching) {
      void checkRecentVideos(false);
    }
  }

  renderNow();
}
