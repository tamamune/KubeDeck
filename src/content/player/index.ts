import { ExtensionSettings } from '../../shared/types';
import { resetAudioEnhancer } from './audioEnhancer';
import { resetCustomEndscreen, updateCustomEndscreen } from './customEndscreen';
import { resetDocumentPip, updateDocumentPip } from './documentPip';
import { resetFloatComments, updateFloatComments } from './floatComments';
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
  updateWatchReminders(settings.player);

  const videoId = getCurrentWatchVideoId();
  if (!videoId) {
    if (activeVideoId) {
      activeVideoId = '';
      resetTimestamps();
      resetFloatComments();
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
    }
    document.documentElement.dataset.ytcCustomEndscreen = 'false';
    return;
  }

  activeVideoId = videoId;
  updatePlayerProfileManager(videoId, settings, () => {
    refreshPlayerSettingsPanel();
  });
  updateTimestamps(videoId, settings.player);
  updateFloatComments(videoId, settings.player, updateSettings);
  updateSubtitleAuto(videoId, settings.player);
  updateCustomEndscreen(videoId, settings);
  updateSponsorBlock(videoId, settings.player);
  updateMiniPlayer(videoId, settings.player);
  updateDocumentPip(videoId, settings, updateSettings);
  updateWatchStatsTracker(videoId);
  updateResumeWatchManager(videoId, settings);
  updatePlayerSettingsPanel(videoId, settings, updateSettings);
}

/**
 * ページ遷移開始時のクリーンアップ
 */
export function onPlayerNavigateStart(): void {
  resetTimestamps();
  resetFloatComments();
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
}

/**
 * ページ遷移完了時のリセット（直後の applyAll で再初期化される）
 */
export function onPlayerNavigateFinish(): void {
  activeVideoId = '';
}
