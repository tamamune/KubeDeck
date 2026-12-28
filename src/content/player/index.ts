import { ExtensionSettings } from '../../shared/types';
import { resetAudioEnhancer } from './audioEnhancer';
import { onAutoPauseNavigateStart, updateAutoPauseOnOpen } from './autoPauseOnOpen';
import { resetCustomEndscreen, updateCustomEndscreen } from './customEndscreen';
import { resetDocumentPip, updateDocumentPip } from './documentPip';
import { resetEndTimeDisplay, updateEndTimeDisplay } from './endTimeDisplay';
import { resetFloatComments, updateFloatComments } from './floatComments';
import {
  resetKeyboardShortcuts,
  updateKeyboardShortcuts,
} from './keyboardShortcuts';
import { resetMiniPlayer, updateMiniPlayer } from './miniPlayer';
import {
  resetPlayerProfileManager,
  updatePlayerProfileManager,
} from './playerProfileManager';
import {
  resetPlayerSettingsPanel,
  refreshPlayerSettingsPanel,
  updatePlayerSettingsPanel,
} from './playerSettingsPanel';
import {
  resetResumeWatchManager,
  updateResumeWatchManager,
} from './resumeWatchManager';
import { resetSponsorBlock, updateSponsorBlock } from './sponsorBlock';
import { resetSubtitleAuto, updateSubtitleAuto } from './subtitleAuto';
import { resetTimestamps, updateTimestamps } from './timestamps';
import { getCurrentWatchVideoId } from './types';
import {
  refreshWatchFolderButton,
  resetWatchFolderButton,
  updateWatchFolderButton,
} from './watchFolderButton';
import { updateWatchReminders } from './watchReminders';
import {
  resetWatchStatsTracker,
  updateWatchStatsTracker,
} from './watchStatsTracker';

let activeVideoId = '';

/**
 * 視聴ページの全プレイヤー拡張機能を適用・更新する
 */
export function applyPlayerFeatures(
  settings: ExtensionSettings,
  updateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  updateWatchReminders(settings.player, settings.customNotifications);

  const videoId = getCurrentWatchVideoId();
  if (!videoId) {
    if (activeVideoId) {
      activeVideoId = '';
      resetTimestamps();
      resetFloatComments();
      resetEndTimeDisplay();
      resetKeyboardShortcuts();
      resetSubtitleAuto();
      resetCustomEndscreen();
      resetSponsorBlock();
      resetMiniPlayer();
      resetDocumentPip();
      resetPlayerProfileManager();
      resetAudioEnhancer();
      resetWatchStatsTracker();
      resetResumeWatchManager();
      resetPlayerSettingsPanel();
      resetWatchFolderButton();
    }
    document.documentElement.dataset.ytcCustomEndscreen = 'false';
    return;
  }

  activeVideoId = videoId;
  updatePlayerProfileManager(videoId, settings, () => {
    refreshPlayerSettingsPanel();
    refreshWatchFolderButton();
  });
  updateTimestamps(videoId, settings.player);
  updateFloatComments(videoId, settings.player, updateSettings);
  updateSubtitleAuto(videoId, settings.player, () => {
    refreshPlayerSettingsPanel();
  });
  updateCustomEndscreen(videoId, settings);
  updateSponsorBlock(videoId, settings.player);
  updateMiniPlayer(videoId, settings.player);
  updateDocumentPip(videoId, settings, updateSettings);
  updateEndTimeDisplay(videoId, settings.player);
  updateKeyboardShortcuts(settings, updateSettings);
  updateWatchStatsTracker(videoId);
  updateResumeWatchManager(videoId, settings);
  updateAutoPauseOnOpen(videoId, settings.pauseVideoOnTabOpen);
  updatePlayerSettingsPanel(videoId, settings, updateSettings);
  updateWatchFolderButton(videoId, settings, updateSettings);
}

/**
 * ページ遷移開始時のクリーンアップ
 */
export function onPlayerNavigateStart(): void {
  onAutoPauseNavigateStart();
  resetTimestamps();
  resetFloatComments();
  resetEndTimeDisplay();
  resetKeyboardShortcuts();
  resetSubtitleAuto();
  resetCustomEndscreen();
  resetSponsorBlock();
  resetMiniPlayer();
  resetDocumentPip();
  resetPlayerProfileManager();
  resetAudioEnhancer();
  resetWatchStatsTracker();
  resetResumeWatchManager();
  resetPlayerSettingsPanel();
  resetWatchFolderButton();
}

/**
 * ページ遷移完了時のリセット（直後の applyAll で再初期化される）
 */
export function onPlayerNavigateFinish(): void {
  activeVideoId = '';
}
