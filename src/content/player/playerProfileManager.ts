import {
  ExtensionSettings,
  PlayerAutoProfile,
} from '../../shared/types';
import { translateDescriptionToJapanese } from '../descriptionTranslator';
import { updateAudioEnhancer } from './audioEnhancer';
import {
  fetchVideoMetaFromMain,
  getCaptionStateFromMain,
  setPlaybackQualityInMain,
} from './playerBridge';
import { setSubtitleProfileOverride } from './subtitleAuto';
import { getMainVideo, isAdCurrentlyPlaying } from './types';

const DESC_TRANS_BOX_CLASS = 'ytc-desc-translation-box';

/** 現在適用中のプロファイル解決コンテキスト */
export interface ActiveProfileContext {
  videoId: string;
  channelId: string;
  channelTitle: string;
  channelKey: string;
  folderId: string;
  folderName: string;
  matchedProfile: PlayerAutoProfile | null;
  matchedSource: 'channel' | 'folder' | 'default';
  matchedLabel: string;
  currentQuality: string;
  availableQualities: string[];
}

let activeVideoId = '';
let metaFetchedForVideoId = '';
let qualityAppliedForVideoId = '';
let rateAppliedForVideoId = '';
let descTranslatedForVideoId = '';
let userRateOverrode = false;
let isApplyingProgrammaticRate = false;
let rateListenerVideo: HTMLVideoElement | null = null;
let onContextChangeCb: (() => void) | null = null;

let activeContext: ActiveProfileContext = {
  videoId: '',
  channelId: '',
  channelTitle: '',
  channelKey: '',
  folderId: '',
  folderName: '',
  matchedProfile: null,
  matchedSource: 'default',
  matchedLabel: '標準',
  currentQuality: '',
  availableQualities: [],
};

function normalizeChannelKey(raw: string): string {
  return raw.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
}

function readChannelFromDom(): { channelId: string; channelTitle: string; channelHref: string } {
  const link =
    document.querySelector<HTMLAnchorElement>('ytd-watch-metadata ytd-channel-name a[href]') ??
    document.querySelector<HTMLAnchorElement>('#owner ytd-channel-name a[href]');
  const channelTitle = link?.textContent?.trim() ?? '';
  const channelHref = link?.getAttribute('href') ?? '';
  const m = channelHref.match(/\/channel\/(UC[\w-]+)/i);
  const channelId = m ? m[1] : '';
  return { channelId, channelTitle, channelHref };
}

/**
 * チャンネルID・チャンネルキーから所属フォルダを検索する
 */
function findMatchingFolder(
  settings: ExtensionSettings,
  channelId: string,
  channelKey: string,
): { id: string; name: string } | null {
  const candidates = new Set<string>();
  if (channelId) {
    candidates.add(normalizeChannelKey(`/channel/${channelId}`));
    candidates.add(normalizeChannelKey(channelId));
  }
  if (channelKey) {
    candidates.add(normalizeChannelKey(channelKey));
  }
  if (candidates.size === 0) return null;

  for (const folder of settings.subscriptionFolders.folders) {
    if (folder.channelKeys.some((k) => candidates.has(normalizeChannelKey(k)))) {
      return { id: folder.id, name: folder.name };
    }
  }
  return null;
}

/**
 * 優先順位（1: チャンネル個別 → 2: 所属フォルダ → 3: グローバル標準）でプロファイルを解決する
 */
function resolveProfile(
  settings: ExtensionSettings,
  channelId: string,
  channelKey: string,
  folderId: string,
): { profile: PlayerAutoProfile | null; source: 'channel' | 'folder' | 'default' } {
  const profiles = settings.player.autoProfiles ?? [];

  if (channelId || channelKey) {
    const chProfile = profiles.find(
      (p) =>
        p.targetType === 'channel' &&
        ((channelId && p.targetId === channelId) ||
          (channelKey && normalizeChannelKey(p.targetId) === normalizeChannelKey(channelKey))),
    );
    if (chProfile) {
      return { profile: chProfile, source: 'channel' };
    }
  }

  if (folderId) {
    const folderProfile = profiles.find(
      (p) => p.targetType === 'folder' && p.targetId === folderId,
    );
    if (folderProfile) {
      return { profile: folderProfile, source: 'folder' };
    }
  }

  return { profile: null, source: 'default' };
}

function handleRateChange(): void {
  if (isApplyingProgrammaticRate) return;
  // ユーザー自身による再生速度変更を検知したら、その動画中は自動上書きしない
  userRateOverrode = true;
}

function ensureRateListener(video: HTMLVideoElement): void {
  if (rateListenerVideo === video) return;
  if (rateListenerVideo) {
    rateListenerVideo.removeEventListener('ratechange', handleRateChange);
  }
  rateListenerVideo = video;
  video.addEventListener('ratechange', handleRateChange);
}

function applyPlaybackRate(rate: number): void {
  if (userRateOverrode || isAdCurrentlyPlaying()) return;
  const video = getMainVideo();
  if (!video) return;
  ensureRateListener(video);
  const clamped = Math.min(4, Math.max(0.25, rate));
  if (Math.abs(video.playbackRate - clamped) < 0.01) return;

  isApplyingProgrammaticRate = true;
  try {
    video.playbackRate = clamped;
  } finally {
    window.setTimeout(() => {
      isApplyingProgrammaticRate = false;
    }, 100);
  }
}

function removeDescriptionTranslationBox(): void {
  document.querySelectorAll(`.${DESC_TRANS_BOX_CLASS}`).forEach((el) => el.remove());
}

function applyDescriptionTranslation(videoId: string, shortDescription: string): void {
  if (descTranslatedForVideoId === videoId) return;
  const text = shortDescription.trim();
  if (!text) return;

  const descRoot =
    document.querySelector<HTMLElement>('ytd-watch-metadata #description-inline-expander') ??
    document.querySelector<HTMLElement>('ytd-watch-metadata #description');
  if (!descRoot) return;

  descTranslatedForVideoId = videoId;
  void translateDescriptionToJapanese(text).then((res) => {
    if (activeVideoId !== videoId || !res.isTranslated) return;
    removeDescriptionTranslationBox();
    const targetRoot =
      document.querySelector<HTMLElement>('ytd-watch-metadata #description-inline-expander') ??
      document.querySelector<HTMLElement>('ytd-watch-metadata #description');
    if (!targetRoot) return;

    const box = document.createElement('div');
    box.className = DESC_TRANS_BOX_CLASS;
    const head = document.createElement('div');
    head.className = 'ytc-desc-translation-head';
    head.textContent = '概要欄の自動翻訳（日本語）';
    const body = document.createElement('div');
    body.className = 'ytc-desc-translation-body';
    body.textContent = res.translatedText;
    box.append(head, body);
    targetRoot.prepend(box);
  });
}

function applyProfileToVideo(
  videoId: string,
  settings: ExtensionSettings,
  shortDescription = '',
): void {
  const { matchedProfile, channelId } = activeContext;

  // 1. 再生速度
  if (
    matchedProfile?.playbackRate !== undefined &&
    rateAppliedForVideoId !== videoId &&
    !userRateOverrode
  ) {
    applyPlaybackRate(matchedProfile.playbackRate);
    rateAppliedForVideoId = videoId;
  }

  // 2. 画質固定
  if (
    matchedProfile?.preferredQuality &&
    matchedProfile.preferredQuality !== 'auto' &&
    qualityAppliedForVideoId !== videoId
  ) {
    qualityAppliedForVideoId = videoId;
    void setPlaybackQualityInMain(matchedProfile.preferredQuality).then((res) => {
      if (res?.appliedQuality && activeVideoId === videoId) {
        activeContext.currentQuality = res.appliedQuality;
        onContextChangeCb?.();
      }
    });
  }

  // 3. 字幕モード＆言語（subtitleAuto.ts と競合しないように上書き指定）
  if (matchedProfile?.subtitleMode && matchedProfile.subtitleMode !== 'inherit') {
    setSubtitleProfileOverride({
      mode: matchedProfile.subtitleMode,
      lang: matchedProfile.subtitleLang,
    });
  } else {
    setSubtitleProfileOverride(null);
  }

  // 4. 概要欄自動翻訳
  if (matchedProfile?.autoTranslateDescription) {
    applyDescriptionTranslation(videoId, shortDescription);
  }

  // 5. オーディオ拡張（チャンネル個別補正がなければプロファイル補正を使用）
  updateAudioEnhancer(
    videoId,
    settings.player.audioEnhancer,
    channelId,
    matchedProfile?.audioGainOffsetDb,
  );
}

/**
 * プレイヤー自動プロファイルマネージャを更新する
 */
export function updatePlayerProfileManager(
  videoId: string,
  settings: ExtensionSettings,
  onContextChange?: () => void,
): void {
  if (onContextChange) {
    onContextChangeCb = onContextChange;
  }
  if (!videoId) {
    resetPlayerProfileManager();
    return;
  }

  if (videoId !== activeVideoId) {
    activeVideoId = videoId;
    metaFetchedForVideoId = '';
    qualityAppliedForVideoId = '';
    rateAppliedForVideoId = '';
    descTranslatedForVideoId = '';
    userRateOverrode = false;
    removeDescriptionTranslationBox();
    activeContext = {
      videoId,
      channelId: '',
      channelTitle: '',
      channelKey: '',
      folderId: '',
      folderName: '',
      matchedProfile: null,
      matchedSource: 'default',
      matchedLabel: '標準',
      currentQuality: '',
      availableQualities: [],
    };
  }

  const domCh = readChannelFromDom();
  const channelId = activeContext.channelId || domCh.channelId;
  const channelTitle = activeContext.channelTitle || domCh.channelTitle;
  const channelKey = activeContext.channelKey || normalizeChannelKey(domCh.channelHref || (channelId ? `/channel/${channelId}` : ''));
  const folder = findMatchingFolder(settings, channelId, channelKey);
  const { profile, source } = resolveProfile(settings, channelId, channelKey, folder?.id ?? '');

  activeContext = {
    ...activeContext,
    videoId,
    channelId,
    channelTitle,
    channelKey,
    folderId: folder?.id ?? '',
    folderName: folder?.name ?? '',
    matchedProfile: profile,
    matchedSource: source,
    matchedLabel:
      source === 'channel'
        ? `チャンネル: ${channelTitle || channelId}`
        : source === 'folder'
          ? `フォルダ: ${folder?.name ?? folder?.id}`
          : '標準',
  };

  applyProfileToVideo(videoId, settings);

  if (metaFetchedForVideoId !== videoId) {
    metaFetchedForVideoId = videoId;
    void fetchVideoMetaFromMain().then((meta) => {
      if (!meta || activeVideoId !== videoId) return;
      const nextDom = readChannelFromDom();
      const resolvedChId = meta.channelId || nextDom.channelId || activeContext.channelId;
      const resolvedChTitle = meta.channelTitle || nextDom.channelTitle || activeContext.channelTitle;
      const resolvedChKey = normalizeChannelKey(
        nextDom.channelHref || (resolvedChId ? `/channel/${resolvedChId}` : activeContext.channelKey),
      );
      const nextFolder = findMatchingFolder(settings, resolvedChId, resolvedChKey);
      const nextResolved = resolveProfile(settings, resolvedChId, resolvedChKey, nextFolder?.id ?? '');

      activeContext = {
        videoId,
        channelId: resolvedChId,
        channelTitle: resolvedChTitle,
        channelKey: resolvedChKey,
        folderId: nextFolder?.id ?? '',
        folderName: nextFolder?.name ?? '',
        matchedProfile: nextResolved.profile,
        matchedSource: nextResolved.source,
        matchedLabel:
          nextResolved.source === 'channel'
            ? `チャンネル: ${resolvedChTitle || resolvedChId}`
            : nextResolved.source === 'folder'
              ? `フォルダ: ${nextFolder?.name ?? nextFolder?.id}`
              : '標準',
        currentQuality: meta.currentQuality,
        availableQualities: meta.availableQualities,
      };

      applyProfileToVideo(videoId, settings, meta.shortDescription);
      onContextChangeCb?.();
    });
  }
}

/**
 * 現在適用中のプロファイルコンテキストを取得する
 */
export function getActiveProfileContext(): ActiveProfileContext {
  return activeContext;
}

/**
 * 現在の再生状態・プレイヤー設定からプロファイルデータを生成する
 */
export async function buildProfileFromCurrentState(
  targetType: 'channel' | 'folder',
  targetId: string,
  settings: ExtensionSettings,
): Promise<PlayerAutoProfile> {
  const video = getMainVideo();
  const cap = await getCaptionStateFromMain();
  const playbackRate = video ? Math.round(video.playbackRate * 100) / 100 : 1;
  const currentQuality = activeContext.currentQuality || undefined;
  const chOffset =
    activeContext.channelId &&
    typeof settings.player.audioEnhancer.channelGainOffsets[activeContext.channelId] === 'number'
      ? settings.player.audioEnhancer.channelGainOffsets[activeContext.channelId]
      : undefined;

  let subtitleMode: PlayerAutoProfile['subtitleMode'] = 'inherit';
  let subtitleLang: string | undefined;
  if (cap) {
    if (!cap.isOn) {
      subtitleMode = 'off';
    } else if (cap.isAutoTranslated) {
      subtitleMode = 'autoTranslate';
      subtitleLang = cap.languageCode || 'ja';
    } else {
      subtitleMode = 'on';
      subtitleLang = cap.languageCode || 'ja';
    }
  }

  return {
    id: `${targetType}:${targetId}`,
    targetType,
    targetId,
    playbackRate,
    preferredQuality: currentQuality && currentQuality !== 'auto' ? currentQuality : undefined,
    subtitleMode,
    subtitleLang,
    autoTranslateDescription: activeContext.matchedProfile?.autoTranslateDescription ?? false,
    audioGainOffsetDb: chOffset,
  };
}

/**
 * プレイヤー自動プロファイルマネージャをリセットする
 */
export function resetPlayerProfileManager(): void {
  activeVideoId = '';
  metaFetchedForVideoId = '';
  qualityAppliedForVideoId = '';
  rateAppliedForVideoId = '';
  descTranslatedForVideoId = '';
  userRateOverrode = false;
  removeDescriptionTranslationBox();
  setSubtitleProfileOverride(null);
  if (rateListenerVideo) {
    rateListenerVideo.removeEventListener('ratechange', handleRateChange);
    rateListenerVideo = null;
  }
  activeContext = {
    videoId: '',
    channelId: '',
    channelTitle: '',
    channelKey: '',
    folderId: '',
    folderName: '',
    matchedProfile: null,
    matchedSource: 'default',
    matchedLabel: '標準',
    currentQuality: '',
    availableQualities: [],
  };
}
