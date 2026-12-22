import { loadSettings, saveSettings, subscribeSettings } from '../shared/storage';
import { DEFAULT_SETTINGS, ExtensionSettings } from '../shared/types';
import { applyAccountMyPageMenu, closeAccountMyPageMenu } from './accountMyPageMenu';
import { applyCustomNotifications } from './customNotifications';
import { applyDummyThumbnails } from './dummyThumbnails';
import { applyLayoutSettings, resetLayoutNavigationState } from './layout';
import { applyPlaylistDeck, closePlaylistDeck } from './playlistDeck';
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
import {
  applySubscriptionHoverMenu,
  closeSubscriptionHoverMenu,
} from './subscriptionHoverMenu';
import { applySubscriptionSidebarTree } from './subscriptionSidebarTree';
import {
  getCachedSubscribedChannelLookup,
  loadSubscribedChannels,
} from './subscriptionsFetcher';
import { applySubscriptionWeeklyView, isSubscriptionWeeklyRefreshing, refreshSubscriptionWeeklyView } from './subscriptionWeeklyView';
import { applyTagBarSettings, closeFeedFilterPopover } from './tagBar';
import { applyThumbnailEnhancements } from './thumbnailEnhancements';
import { collectVideoTagsOnWatchPage } from './videoTagCollector';

let activeSettings: ExtensionSettings = { ...DEFAULT_SETTINGS };
let rafScheduled = false;

/**
 * 列数設定を更新して即時反映・保存する
 */
function updateSettings(patch: Partial<ExtensionSettings>): void {
  activeSettings = {
    ...activeSettings,
    ...patch,
  };
  applyAll();
  void saveSettings(activeSettings);
}

/**
 * 現在の設定をYouTube画面に適用する
 */
function applyAll(): void {
  if (
    activeSettings.feedFilter.subscriptionFilter !== 'all' &&
    !getCachedSubscribedChannelLookup()
  ) {
    void loadSubscribedChannels().then(() => scheduleApply());
  }

  applyLayoutSettings(activeSettings);
  applySubscriptionWeeklyView(activeSettings, updateSettings);
  applyTagBarSettings(
    {
      gridColumns: activeSettings.gridColumns,
      shortsColumns: activeSettings.shortsColumns,
      feedFilter: activeSettings.feedFilter,
      refreshing:
        document.documentElement.dataset.ytcSubWeeklyActive === 'true' &&
        isSubscriptionWeeklyRefreshing(),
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
      onRefresh: () => {
        if (document.documentElement.dataset.ytcSubWeeklyActive === 'true') {
          refreshSubscriptionWeeklyView();
          scheduleApply();
        } else {
          location.reload();
        }
      },
    },
  );
  applyPlaylistDeck(activeSettings, updateSettings);
  applySubscriptionFoldersPage(activeSettings, updateSettings);
  applySubscriptionFolderFeedPage(activeSettings, updateSettings);
  syncSettingsModalState(activeSettings, updateSettings);
  applySidebarCustomizations();
  applySubscriptionSidebarTree(activeSettings, updateSettings);
  applySubscriptionHoverMenu(activeSettings, updateSettings);
  applyHeaderCustomizations(activeSettings.hideCreateButton);
  applyAccountMyPageMenu();
  applyCustomNotifications(activeSettings, updateSettings);
  applyDummyThumbnails(activeSettings.dummyThumbnails);
  applyThumbnailEnhancements(activeSettings, scheduleApply);
  collectVideoTagsOnWatchPage(activeSettings, updateSettings);
}

/**
 * requestAnimationFrame で連続発火を間引きながら再適用する
 */
function scheduleApply(): void {
  if (rafScheduled) return;
  rafScheduled = true;
  requestAnimationFrame(() => {
    rafScheduled = false;
    applyAll();
  });
}

/**
 * 拡張機能が追加・変更したDOM要素かどうかを判定し無限ループを防ぐ
 */
function isOwnMutation(mutation: MutationRecord): boolean {
  const target = mutation.target as HTMLElement | null;
  if (!target) return false;
  if (
    target.closest?.(
      '.ytc-chip-tools, .ytc-supplement-short, [data-ytc-moved-short="true"], .ytc-playlist-toolbar-host, #ytc-custom-page, #ytc-sub-folders-page, #ytc-sub-folder-feed-page, #ytc-sub-hover-menu, #ytc-sidebar-subs-section, #ytc-sidebar-sub-folders, .ytc-sst-accordion-toggle, #ytc-custom-notifications-section, .ytc-notif-custom-badge, .ytc-sidebar-playlists-entry, .ytc-mini-sidebar-playlists-entry, .ytc-sidebar-settings-entry, .ytc-mini-sidebar-settings-entry, .ytc-pl-menu-popup, .ytc-account-mypage-btn, .ytc-account-subs-btn, .ytc-account-other-btn, #ytc-account-mypage-popup, #ytc-settings-modal-backdrop, #ytc-feed-filter-popover, #ytc-sub-weekly-view, .ytc-quick-pl-btn, .ytc-folder-badge, ytd-video-preview, ytd-video-preview-loader, #video-preview',
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Content Script のエントリーポイント
 */
async function bootstrap(): Promise<void> {
  activeSettings = await loadSettings();
  applyAll();

  subscribeSettings((next) => {
    activeSettings = next;
    applyAll();
  });

  window.addEventListener('yt-navigate-start', () => {
    closePlaylistDeck();
    closeSubscriptionFoldersPage();
    closeSubscriptionFolderFeedPage();
    closeSubscriptionHoverMenu();
    closeAccountMyPageMenu();
    closeSettingsModal();
    closeFeedFilterPopover();
  });

  window.addEventListener('yt-navigate-finish', () => {
    closePlaylistDeck();
    closeSubscriptionFoldersPage();
    closeSubscriptionFolderFeedPage();
    closeSubscriptionHoverMenu();
    closeAccountMyPageMenu();
    closeFeedFilterPopover();
    resetLayoutNavigationState();
    scheduleApply();
  });

  window.addEventListener('resize', scheduleApply);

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
