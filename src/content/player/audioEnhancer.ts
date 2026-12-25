import { AudioEnhancerSettings } from '../../shared/types';
import { getMainVideo } from './types';

interface AudioPipeline {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
  compressor: DynamicsCompressorNode;
  gain: GainNode;
}

/** 二重接続（InvalidStateError）を防止するための WeakMap */
const pipelines = new WeakMap<HTMLVideoElement, AudioPipeline>();
/** play イベントの重複登録を防ぐ WeakSet */
const listenerAttachedVideos = new WeakSet<HTMLVideoElement>();

let currentSettings: AudioEnhancerSettings | null = null;
let currentChannelId = '';
let currentProfileOffsetDb: number | undefined = undefined;

function getEffectiveOffsetDb(
  settings: AudioEnhancerSettings,
  channelId: string,
  profileOffsetDb?: number,
): number {
  if (channelId && typeof settings.channelGainOffsets[channelId] === 'number') {
    return settings.channelGainOffsets[channelId];
  }
  if (typeof profileOffsetDb === 'number' && Number.isFinite(profileOffsetDb)) {
    return profileOffsetDb;
  }
  return 0;
}

function resumeContextIfSuspended(video: HTMLVideoElement): void {
  const pipe = pipelines.get(video);
  if (pipe && pipe.ctx.state === 'suspended') {
    void pipe.ctx.resume().catch(() => {});
  }
}

function ensurePlayListener(video: HTMLVideoElement): void {
  if (listenerAttachedVideos.has(video)) return;
  listenerAttachedVideos.add(video);
  video.addEventListener('play', () => {
    resumeContextIfSuspended(video);
  });
}

function getOrCreatePipeline(video: HTMLVideoElement): AudioPipeline | null {
  const existing = pipelines.get(video);
  if (existing) return existing;

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  try {
    const ctx = new AudioCtx();
    const source = ctx.createMediaElementSource(video);
    const compressor = ctx.createDynamicsCompressor();
    const gain = ctx.createGain();

    source.connect(compressor);
    compressor.connect(gain);
    gain.connect(ctx.destination);

    const pipe: AudioPipeline = { ctx, source, compressor, gain };
    pipelines.set(video, pipe);
    return pipe;
  } catch {
    return null;
  }
}

function applyAudioParameters(
  video: HTMLVideoElement,
  settings: AudioEnhancerSettings,
  channelId: string,
  profileOffsetDb?: number,
): void {
  const offsetDb = getEffectiveOffsetDb(settings, channelId, profileOffsetDb);
  const needsProcessing = settings.enabled || offsetDb !== 0;

  // 無効かつオフセット 0dB の場合は AudioContext を初期化しない
  if (!needsProcessing) {
    const existing = pipelines.get(video);
    if (existing) {
      const now = existing.ctx.currentTime;
      existing.compressor.threshold.setValueAtTime(0, now);
      existing.compressor.knee.setValueAtTime(0, now);
      existing.compressor.ratio.setValueAtTime(1, now);
      existing.gain.gain.setValueAtTime(1, now);
    }
    return;
  }

  ensurePlayListener(video);
  const pipe = getOrCreatePipeline(video);
  if (!pipe) return;

  if (!video.paused && pipe.ctx.state === 'suspended') {
    void pipe.ctx.resume().catch(() => {});
  }

  const now = pipe.ctx.currentTime;
  if (settings.enabled && settings.nightMode) {
    // ナイトモード：強めのコンプレッサーで音量差を均す
    pipe.compressor.threshold.setValueAtTime(-34, now);
    pipe.compressor.knee.setValueAtTime(30, now);
    pipe.compressor.ratio.setValueAtTime(10, now);
    pipe.compressor.attack.setValueAtTime(0.003, now);
    pipe.compressor.release.setValueAtTime(0.25, now);
  } else if (settings.enabled && settings.normalizeEnabled) {
    // 通常ノーマライズ
    pipe.compressor.threshold.setValueAtTime(-24, now);
    pipe.compressor.knee.setValueAtTime(20, now);
    pipe.compressor.ratio.setValueAtTime(4, now);
    pipe.compressor.attack.setValueAtTime(0.005, now);
    pipe.compressor.release.setValueAtTime(0.2, now);
  } else {
    // コンプレッサー無効（パススルー）
    pipe.compressor.threshold.setValueAtTime(0, now);
    pipe.compressor.knee.setValueAtTime(0, now);
    pipe.compressor.ratio.setValueAtTime(1, now);
    pipe.compressor.attack.setValueAtTime(0.003, now);
    pipe.compressor.release.setValueAtTime(0.25, now);
  }

  const boost = settings.enabled ? settings.boostPercent : 100;
  const linearGain = (boost / 100) * Math.pow(10, offsetDb / 20);
  pipe.gain.gain.setValueAtTime(linearGain, now);
}

/**
 * 現在のオーディオ拡張設定を動画要素へ反映する
 */
export function updateAudioEnhancer(
  videoId: string,
  settings: AudioEnhancerSettings,
  channelId: string,
  profileOffsetDb?: number,
): void {
  currentSettings = settings;
  currentChannelId = channelId;
  currentProfileOffsetDb = profileOffsetDb;

  if (!videoId) return;
  const video = getMainVideo();
  if (!video) return;

  applyAudioParameters(video, settings, channelId, profileOffsetDb);
}

/**
 * ユーザー操作時に呼び出して suspended 状態の AudioContext を再開する
 */
export function resumeAudioEnhancer(): void {
  const video = getMainVideo();
  if (video) {
    resumeContextIfSuspended(video);
  }
}

/**
 * 現在の動画・チャンネルに対する実効音量オフセット（dB）を返す
 */
export function getEffectiveChannelGainOffsetDb(): number {
  if (!currentSettings) return 0;
  return getEffectiveOffsetDb(currentSettings, currentChannelId, currentProfileOffsetDb);
}

/**
 * ページ遷移時の状態リセット（AudioContext 自体は WeakMap で安全に保持する）
 */
export function resetAudioEnhancer(): void {
  currentChannelId = '';
  currentProfileOffsetDb = undefined;
}
