import { loadSettings, saveSettings, subscribeSettings } from '../shared/storage';
import { DEFAULT_SETTINGS, ExtensionSettings } from '../shared/types';
import { applyAccountMyPageMenu, closeAccountMyPageMenu } from './accountMyPageMenu';
import { closeAiFolderSuggestModal } from './aiFolderSuggestModal';
import { applyCustomNotifications } from './customNotifications';
import { syncCustomViewWithHistory } from './customViewHistory';
import { applyDigestQueuePlaybackMonitor } from './digestQueue';
import { applyDummyThumbnails } from './dummyThumbnails';
import { applyFeedCardControls } from './feedCardControls';
import { applyLayoutSettings, resetLayoutNavigationState } from './layout';
import { initLiveReminderListener } from './liveScheduleView';
import {
  applyPlayerFeatures,
  onPlayerNavigateFinish,
  onPlayerNavigateStart,
} from './player';
import { applyChannelFolderButton } from './player/watchFolderButton';
import { applyGoogleTrendsMenu } from './googleTrendsView';
import { applyMobilePivotBar } from './mobilePivotBar';
import { applyMobileYouPageSettings } from './mobileYouPageSettings';
import { applyMusicDock } from './musicDock';
import { applyRandomTagSearch } from './randomTagSearch';
import { initRydBadges } from './rydBadge';
import { applyPlaylistDeck, closePlaylistDeck } from './playlistDeck';
import { closeRandomPlayModal } from './randomPlayModal';
import {
  closeSmartFolderEditorModal,
  ensureWatchStatsCacheForHome,
  getEffectiveSmartFolders,
  openSmartFolderEditorModal,
} from './smartFolders';
import { closeSettingsModal, syncSettingsModalState } from './settingsModal';
import { applyHeaderCustomizations, applySidebarCustomizations } from './sidebarCustomize';
import {
  applySubscriptionFolderFeedPage,
  closeSubscriptionFolderFeedPage,
} from './subscriptionFolderFeedPage';
import {
  applySubscriptionFoldersPage,
  closeSubscriptionFoldersPage,
} from './subscriptionFoldersPage';
import { applySubscriptionSidebarTree } from './subscriptionSidebarTree';
import {
  getCachedSubscribedChannelLookup,
  loadSubscribedChannels,
} from './subscriptionsFetcher';
import { applySubscriptionWeeklyView } from './subscriptionWeeklyView';
import { applyTagBarSettings, closeFeedFilterPopover } from './tagBar';
import { applyThumbnailEnhancements } from './thumbnailEnhancements';
import { collectVideoTagsOnWatchPage } from './videoTagCollector';

const OWN_MUTATION_SELECTOR =
  '#ytc-random-tag-search-bar, .ytc-chip-tools, .ytc-sub-hub-tabs, .ytc-supplement-short, [data-ytc-moved-short="true"], .ytc-playlist-toolbar-host, #ytc-custom-page, #ytc-sub-folders-page, #ytc-sub-folder-feed-page, #ytc-sidebar-subs-section, #ytc-sidebar-sub-folders, .ytc-sst-accordion-toggle, #ytc-custom-notifications-section, #ytc-notif-toast-stack, .ytc-notif-custom-badge, .ytc-sidebar-playlists-entry, .ytc-mini-sidebar-playlists-entry, .ytc-sidebar-music-entry, .ytc-mini-sidebar-music-entry, .ytc-sidebar-trends-entry, .ytc-mini-sidebar-trends-entry, .ytc-sidebar-settings-entry, .ytc-mini-sidebar-settings-entry, .ytc-pl-menu-popup, .ytc-account-mypage-btn, .ytc-account-other-btn, #ytc-account-mypage-popup, #ytc-settings-modal-backdrop, #ytc-random-play-backdrop, #ytc-audit-unsub-modal, #ytc-ai-suggest-modal, #ytc-smart-folder-modal, #ytc-smart-folder-popover, #ytc-feed-filter-popover, #ytc-sub-weekly-view, .ytc-quick-pl-btn, .ytc-folder-badge, .ytc-ryd-badge, .ytc-feed-card-actions, .ytc-spoiler-cover, .ytc-end-time-badge, .dl, .ytc-player-settings-btn, .ytc-player-settings-popup, .ytc-sub-lang-btn, .ytc-watch-folder-btn, #ytc-watch-folder-popover, .ytc-ts-btn, .ytc-ts-popup, .ytc-float-comments, .ytc-dpip-placeholder, .ytc-endscreen-overlay, .ytc-sb-bar-overlay, .ytc-sb-toast, .ytc-sb-manual-btn, .ytc-mini-player, .ytc-reminder-overlay, .ytc-live-reminder-toast, .ytc-digest-toast, .ytc-resume-toast, .ytc-desc-translation-box, #ytc-music-dock, #ytc-desktop-embed-host, #ytc-music-preview-host, #ytc-mobile-pivot-bar, #ytc-mobile-you-settings-btn, #ytc-pl-clear-modal, #ytc-trends-modal, #ytc-trending-music-modal, ytd-video-preview, ytd-video-preview-loader, #video-preview';

const APPLY_MIN_INTERVAL_MS = 100;
const RESIZE_DEBOUNCE_MS = 120;

let activeSettings: ExtensionSettings = { ...DEFAULT_SETTINGS };
let rafScheduled = false;
let applyTimer: number | null = null;
let resizeTimer: number | null = null;
let lastApplyAt = 0;
let pendingSelfSaves = 0;

/**
 * 列数設定を更新して即時反映・保存する
 */
function updateSettings(patch: Partial<ExtensionSettings>): void {
  activeSettings = {
    ...activeSettings,
    ...patch,
  };
  applyAll();
  pendingSelfSaves++;
  void saveSettings(activeSettings);
}

/**
 * 現在の設定をYouTube画面に適用する
 */
function applyAll(): void {
  const subFoldersOpen = document.documentElement.dataset.ytcSubFoldersOpen === 'true';
  const subFolderFeedOpen = document.documentElement.dataset.ytcSubFolderFeedOpen === 'true';

  if (
    activeSettings.feedFilter.subscriptionFilter !== 'all' &&
    !getCachedSubscribedChannelLookup()
  ) {
    void loadSubscribedChannels().then(() => scheduleApply());
  }

  const effectiveSmartFolders = getEffectiveSmartFolders(activeSettings);
  const activeSmartFolder = activeSettings.feedFilter.activeSmartFolderId
    ? effectiveSmartFolders.find(
        (f) => f.id === activeSettings.feedFilter.activeSmartFolderId && f.enabled,
      ) ?? null
    : null;
  if (activeSmartFolder?.ruleType === 'topWatchedChannels') {
    ensureWatchStatsCacheForHome(() => scheduleApply());
  }

  if (!subFoldersOpen && !subFolderFeedOpen) {
    applyLayoutSettings(activeSettings);
    applyFeedCardControls(activeSettings, updateSettings);
    applySubscriptionWeeklyView(activeSettings, updateSettings);
    applyTagBarSettings(
      {
        gridColumns: activeSettings.gridColumns,
        shortsColumns: activeSettings.shortsColumns,
        feedFilter: activeSettings.feedFilter,
        smartFolders: effectiveSmartFolders,
      },
      {
        onChangeGridColumns: (gridColumns) => updateSettings({ gridColumns }),
        onChangeShortsColumns: (shortsColumns) => updateSettings({ shortsColumns }),
        onChangeFeedFilter: (patch) =>
          updateSettings({
            feedFilter: {
              ...activeSettings.feedFilter,
              ...patch,
            },
          }),
        onSelectSmartFolder: (smartFolderId) =>
          updateSettings({
            feedFilter: {
              ...activeSettings.feedFilter,
              activeSmartFolderId: smartFolderId,
            },
          }),
        onOpenSmartFolderEditor: (initialId) =>
          openSmartFolderEditorModal(activeSettings, updateSettings, initialId),
      },
    );
  }
  applyPlaylistDeck(activeSettings, updateSettings);
  applySubscriptionFoldersPage(activeSettings, updateSettings);
  applySubscriptionFolderFeedPage(activeSettings, updateSettings);
  syncSettingsModalState(activeSettings, updateSettings);
  applySidebarCustomizations();
  applySubscriptionSidebarTree(activeSettings, updateSettings);
  applyHeaderCustomizations(activeSettings.hideCreateButton);
  applyAccountMyPageMenu();
  applyCustomNotifications(activeSettings, updateSettings);
  const isMobileHost = location.hostname === 'm.youtube.com';
  const isWatchPage = location.pathname === '/watch';
  const hasThumbnailEnhancement =
    activeSettings.quickAddPlaylistEnabled ||
    activeSettings.showSubscriptionStatusLine ||
    activeSettings.subscriptionFolders.folders.length > 0;

  if (!subFoldersOpen) {
    if (activeSettings.dummyThumbnails || document.documentElement.dataset.ytcDummyThumbnails === 'true') {
      applyDummyThumbnails(activeSettings.dummyThumbnails);
    }
    if (hasThumbnailEnhancement) {
      if (subFolderFeedOpen) {
        const feedPage = document.getElementById('ytc-sub-folder-feed-page');
        if (feedPage) {
          applyThumbnailEnhancements(activeSettings, scheduleApply, feedPage);
        }
      } else {
        applyThumbnailEnhancements(activeSettings, scheduleApply);
      }
    }
  }
  if (isWatchPage && activeSettings.tagCollection.autoCollect) {
    collectVideoTagsOnWatchPage(activeSettings, updateSettings);
  }
  applyPlayerFeatures(activeSettings, updateSettings);
  if (!subFoldersOpen && !subFolderFeedOpen) {
    applyChannelFolderButton(activeSettings, updateSettings);
  }
  applyDigestQueuePlaybackMonitor();
  initLiveReminderListener();
  applyMusicDock(activeSettings, updateSettings);
  if (!isMobileHost) {
    applyGoogleTrendsMenu(activeSettings, updateSettings);
  } else {
    applyMobilePivotBar(activeSettings, updateSettings);
    applyMobileYouPageSettings();
  }
  applyRandomTagSearch(activeSettings);
  lastApplyAt = performance.now();
}

/**
 * requestAnimationFrame と最小間隔スロットリングで連続発火を間引きながら再適用する
 */
function scheduleApply(): void {
  if (rafScheduled || applyTimer !== null) return;
  const elapsed = performance.now() - lastApplyAt;
  const remaining = APPLY_MIN_INTERVAL_MS - elapsed;
  if (remaining > 0) {
    applyTimer = window.setTimeout(() => {
      applyTimer = null;
      scheduleApply();
    }, remaining);
    return;
  }
  rafScheduled = true;
  requestAnimationFrame(() => {
    rafScheduled = false;
    applyAll();
  });
}

/**
 * 追加・削除されたノードが拡張機能自身のDOM要素かどうかを判定する
 */
function isOwnNode(node: Node): boolean {
  if (node.nodeType !== Node.ELEMENT_NODE) return false;
  const el = node as HTMLElement;
  return el.matches(OWN_MUTATION_SELECTOR) || Boolean(el.closest?.(OWN_MUTATION_SELECTOR));
}

/**
 * 拡張機能が追加・変更したDOM要素かどうかを判定し無限ループを防ぐ
 */
function isOwnMutation(mutation: MutationRecord): boolean {
  const target = mutation.target as HTMLElement | null;
  if (!target) return false;
  if (target.closest?.(OWN_MUTATION_SELECTOR)) {
    return true;
  }
  if (
    mutation.type === 'childList' &&
    mutation.addedNodes.length + mutation.removedNodes.length > 0
  ) {
    let allOwn = true;
    for (let i = 0; i < mutation.addedNodes.length; i++) {
      if (!isOwnNode(mutation.addedNodes[i])) {
        allOwn = false;
        break;
      }
    }
    if (allOwn) {
      for (let i = 0; i < mutation.removedNodes.length; i++) {
        if (!isOwnNode(mutation.removedNodes[i])) {
          allOwn = false;
          break;
        }
      }
    }
    if (allOwn) return true;
  }
  return false;
}

/**
 * Background へ Drive 更新の軽量チェック（クールダウン付き自動 Pull）を依頼する
 */
function requestDriveStaleCheck(minIntervalMs: number): void {
  try {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;
    chrome.runtime.sendMessage(
      { type: 'KUBEDECK_SYNC_CHECK_STALE', minIntervalMs },
      () => {
        // 応答エラー・拡張機能再読み込み直後などは無視
        void chrome.runtime.lastError;
      },
    );
  } catch {
    // 無視
  }
}

/**
 * Content Script のエントリーポイント
 */
async function bootstrap(): Promise<void> {
  activeSettings = await loadSettings();
  applyAll();
  initRydBadges();

  if (location.pathname === '/watch') {
    requestDriveStaleCheck(2 * 60 * 1000);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      requestDriveStaleCheck(5 * 60 * 1000);
    }
  });

  subscribeSettings((next) => {
    if (pendingSelfSaves > 0) {
      pendingSelfSaves--;
      if (JSON.stringify(next) === JSON.stringify(activeSettings)) {
        return;
      }
    }
    activeSettings = next;
    applyAll();
  });

  window.addEventListener('ytc-sub-view-changed', () => {
    if (
      document.documentElement.dataset.ytcSubFoldersOpen !== 'true' &&
      document.documentElement.dataset.ytcSubFolderFeedOpen !== 'true'
    ) {
      scheduleApply();
    }
  });

  window.addEventListener('popstate', () => {
    syncCustomViewWithHistory();
  });

  window.addEventListener('yt-navigate-start', () => {
    closePlaylistDeck();
    closeSubscriptionFoldersPage();
    closeSubscriptionFolderFeedPage();
    closeAccountMyPageMenu();
    closeSettingsModal();
    closeRandomPlayModal();
    closeAiFolderSuggestModal();
    closeSmartFolderEditorModal();
    closeFeedFilterPopover();
    onPlayerNavigateStart();
  });

  window.addEventListener('yt-navigate-finish', () => {
    closePlaylistDeck();
    closeSubscriptionFoldersPage();
    closeSubscriptionFolderFeedPage();
    closeAccountMyPageMenu();
    closeFeedFilterPopover();
    closeRandomPlayModal();
    resetLayoutNavigationState();
    onPlayerNavigateFinish();
    syncCustomViewWithHistory();
    if (location.pathname === '/watch') {
      requestDriveStaleCheck(2 * 60 * 1000);
    }
    scheduleApply();
  });

  window.addEventListener('resize', () => {
    if (resizeTimer !== null) {
      window.clearTimeout(resizeTimer);
    }
    resizeTimer = window.setTimeout(() => {
      resizeTimer = null;
      scheduleApply();
    }, RESIZE_DEBOUNCE_MS);
  });

  const observer = new MutationObserver((mutations) => {
    const hasRelevantChange = mutations.some((m) => !isOwnMutation(m));
    if (hasRelevantChange) {
      scheduleApply();
    }
  });

  if (document.body) {
    observer.observe(document.body, { childList: true, subtree: true });
  } else {
    document.addEventListener('DOMContentLoaded', () => {
      if (document.body) {
        observer.observe(document.body, { childList: true, subtree: true });
      }
      scheduleApply();
    });
  }
}

void bootstrap();
