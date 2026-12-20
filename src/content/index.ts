import { loadSettings, saveSettings, subscribeSettings } from '../shared/storage';
import { DEFAULT_SETTINGS, ExtensionSettings } from '../shared/types';
import { applyLayoutSettings, resetLayoutNavigationState } from './layout';
import { applyPlaylistDeck, closePlaylistDeck } from './playlistDeck';
import { applyTagBarSettings } from './tagBar';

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
  applyLayoutSettings(activeSettings);
  applyTagBarSettings(
    {
      gridColumns: activeSettings.gridColumns,
      shortsColumns: activeSettings.shortsColumns,
    },
    {
      onChangeGridColumns: (gridColumns) => updateSettings({ gridColumns }),
      onChangeShortsColumns: (shortsColumns) => updateSettings({ shortsColumns }),
    },
  );
  applyPlaylistDeck(activeSettings, updateSettings);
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
      '.ytc-chip-tools, .ytc-supplement-short, [data-ytc-moved-short="true"], .ytc-playlist-toolbar-host, #ytc-custom-page, .ytc-sidebar-playlists-entry, .ytc-mini-sidebar-playlists-entry, .ytc-pl-menu-popup, ytd-video-preview, ytd-video-preview-loader, #video-preview',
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
  });

  window.addEventListener('yt-navigate-finish', () => {
    closePlaylistDeck();
    resetLayoutNavigationState();
    scheduleApply();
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
