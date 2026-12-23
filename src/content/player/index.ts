import { ExtensionSettings } from '../../shared/types';
import { resetCustomEndscreen, updateCustomEndscreen } from './customEndscreen';
import { resetFloatComments, updateFloatComments } from './floatComments';
import { resetMiniPlayer, updateMiniPlayer } from './miniPlayer';
import {
  resetPlayerSettingsPanel,
  updatePlayerSettingsPanel,
} from './playerSettingsPanel';
import { resetSponsorBlock, updateSponsorBlock } from './sponsorBlock';
import { resetSubtitleAuto, updateSubtitleAuto } from './subtitleAuto';
import { resetTimestamps, updateTimestamps } from './timestamps';
import { getCurrentWatchVideoId } from './types';
import { updateWatchReminders } from './watchReminders';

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
      resetPlayerSettingsPanel();
    }
    document.documentElement.dataset.ytcCustomEndscreen = 'false';
    return;
  }

  activeVideoId = videoId;
  updateTimestamps(videoId, settings.player);
  updateFloatComments(videoId, settings.player, updateSettings);
  updateSubtitleAuto(videoId, settings.player);
  updateCustomEndscreen(videoId, settings);
  updateSponsorBlock(videoId, settings.player);
  updateMiniPlayer(videoId, settings.player);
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
  resetPlayerSettingsPanel();
}

/**
 * ページ遷移完了時のリセット（直後の applyAll で再初期化される）
 */
export function onPlayerNavigateFinish(): void {
  activeVideoId = '';
}
