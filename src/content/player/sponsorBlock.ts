import { PlayerSettings, SponsorBlockAction, SponsorBlockCategory } from '../../shared/types';
import {
  getMainVideo,
  getMoviePlayer,
  isAdCurrentlyPlaying,
  SponsorBlockSegment,
} from './types';

export const SPONSORBLOCK_CATEGORY_META: Record<
  SponsorBlockCategory,
  { label: string; color: string }
> = {
  sponsor: { label: 'スポンサー', color: '#00d400' },
  selfpromo: { label: '自己宣伝', color: '#ffff00' },
  interaction: { label: '登録・高評価の催促', color: '#cc00ff' },
  intro: { label: 'イントロ', color: '#00ffff' },
  outro: { label: 'アウトロ', color: '#0202ed' },
  preview: { label: '予告・振り返り', color: '#008fd6' },
  music_offtopic: { label: '音楽外区間', color: '#ff9900' },
  filler: { label: '雑談・脱線', color: '#7300ff' },
};

const ALL_CATEGORIES = Object.keys(SPONSORBLOCK_CATEGORY_META) as SponsorBlockCategory[];
const BAR_OVERLAY_CLASS = 'ytc-sb-bar-overlay';
const TOAST_CLASS = 'ytc-sb-toast';
const MANUAL_BTN_CLASS = 'ytc-sb-manual-btn';

const segmentCache = new Map<string, SponsorBlockSegment[]>();

let currentVideoId = '';
let lastFetchKey = '';
let settingsRef: PlayerSettings | null = null;
let segments: SponsorBlockSegment[] = [];
let skippedUuids = new Set<string>();
let activeMutedUuid: string | null = null;
let wasMutedBeforeSegment = false;
let boundVideo: HTMLVideoElement | null = null;
let toastEl: HTMLElement | null = null;
let toastTimer: number | null = null;
let manualBtnEl: HTMLButtonElement | null = null;
let activeManualSegment: SponsorBlockSegment | null = null;
let barOverlayEl: HTMLElement | null = null;
let monitorTimer: number | null = null;

function getCategoryAction(category: string): SponsorBlockAction {
  if (!settingsRef) return 'ignore';
  const cat = category as SponsorBlockCategory;
  return settingsRef.sponsorBlock.categories[cat] ?? 'ignore';
}

function getCategoryMeta(category: string): { label: string; color: string } {
  return (
    SPONSORBLOCK_CATEGORY_META[category as SponsorBlockCategory] ?? {
      label: category,
      color: '#00d400',
    }
  );
}

function renderProgressBarOverlay(): void {
  const progressList = document.querySelector<HTMLElement>('#movie_player .ytp-progress-list');
  if (!progressList) return;

  if (!settingsRef?.sponsorBlock.enabled || !settingsRef.sponsorBlock.showBarOverlay || segments.length === 0) {
    if (barOverlayEl) barOverlayEl.remove();
    barOverlayEl = null;
    return;
  }

  const video = getMainVideo();
  const duration = video?.duration ?? 0;
  if (!Number.isFinite(duration) || duration <= 0) return;

  if (!barOverlayEl || !barOverlayEl.isConnected || !progressList.contains(barOverlayEl)) {
    const existing = progressList.querySelector<HTMLElement>(`.${BAR_OVERLAY_CLASS}`);
    if (existing) {
      barOverlayEl = existing;
    } else {
      const container = document.createElement('div');
      container.className = BAR_OVERLAY_CLASS;
      progressList.appendChild(container);
      barOverlayEl = container;
    }
  }

  barOverlayEl.textContent = '';
  for (const seg of segments) {
    const action = getCategoryAction(seg.category);
    if (action === 'ignore') continue;
    const leftPct = Math.max(0, Math.min(100, (seg.start / duration) * 100));
    const widthPct = Math.max(0.2, Math.min(100 - leftPct, ((seg.end - seg.start) / duration) * 100));
    const piece = document.createElement('div');
    piece.className = 'ytc-sb-bar-segment';
    piece.style.left = `${leftPct}%`;
    piece.style.width = `${widthPct}%`;
    piece.style.backgroundColor = getCategoryMeta(seg.category).color;
    piece.title = getCategoryMeta(seg.category).label;
    barOverlayEl.appendChild(piece);
  }
}

function clearToast(): void {
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }
  if (toastEl) {
    toastEl.remove();
    toastEl = null;
  }
}

function showSkipToast(seg: SponsorBlockSegment): void {
  if (!settingsRef?.sponsorBlock.showNotice) return;
  const player = getMoviePlayer();
  if (!player) return;

  clearToast();
  const toast = document.createElement('div');
  toast.className = TOAST_CLASS;
  toast.addEventListener('click', (e) => e.stopPropagation());

  const meta = getCategoryMeta(seg.category);
  const dot = document.createElement('span');
  dot.className = 'ytc-sb-dot';
  dot.style.backgroundColor = meta.color;

  const text = document.createElement('span');
  text.textContent = `${meta.label}をスキップしました`;

  const undoBtn = document.createElement('button');
  undoBtn.type = 'button';
  undoBtn.className = 'ytc-sb-undo-btn';
  undoBtn.textContent = '元に戻す';
  undoBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    skippedUuids.add(seg.uuid);
    const video = getMainVideo();
    if (video) {
      video.currentTime = seg.start;
    }
    clearToast();
  });

  toast.append(dot, text, undoBtn);
  player.appendChild(toast);
  toastEl = toast;

  toastTimer = window.setTimeout(() => {
    clearToast();
  }, 5000);
}

function hideManualButton(): void {
  activeManualSegment = null;
  if (manualBtnEl) {
    manualBtnEl.remove();
    manualBtnEl = null;
  }
}

function showManualButton(seg: SponsorBlockSegment): void {
  if (activeManualSegment?.uuid === seg.uuid && manualBtnEl?.isConnected) return;
  const player = getMoviePlayer();
  if (!player) return;

  hideManualButton();
  activeManualSegment = seg;
  const meta = getCategoryMeta(seg.category);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = MANUAL_BTN_CLASS;
  btn.textContent = `${meta.label}をスキップ`;
  btn.style.borderLeftColor = meta.color;
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const video = getMainVideo();
    if (video) {
      video.currentTime = seg.end;
    }
    skippedUuids.add(seg.uuid);
    hideManualButton();
  });

  player.appendChild(btn);
  manualBtnEl = btn;
}

function releaseMuteIfNeeded(video: HTMLVideoElement): void {
  if (activeMutedUuid !== null) {
    video.muted = wasMutedBeforeSegment;
    activeMutedUuid = null;
  }
}

function checkPlaybackSegments(): void {
  const video = getMainVideo();
  if (!video || !settingsRef?.sponsorBlock.enabled || isAdCurrentlyPlaying() || segments.length === 0) {
    hideManualButton();
    if (video) releaseMuteIfNeeded(video);
    return;
  }

  const now = video.currentTime;
  let insideManual: SponsorBlockSegment | null = null;
  let insideMute: SponsorBlockSegment | null = null;

  for (const seg of segments) {
    const action = getCategoryAction(seg.category);
    if (action === 'ignore') continue;
    const isInside = now >= seg.start && now < seg.end - 0.15;
    if (!isInside) continue;

    if (action === 'skip' && !skippedUuids.has(seg.uuid)) {
      skippedUuids.add(seg.uuid);
      video.currentTime = seg.end;
      showSkipToast(seg);
      return;
    }
    if (action === 'manual' && !skippedUuids.has(seg.uuid)) {
      insideManual = seg;
    }
    if (action === 'mute') {
      insideMute = seg;
    }
  }

  if (insideManual) {
    showManualButton(insideManual);
  } else {
    hideManualButton();
  }

  if (insideMute) {
    if (activeMutedUuid !== insideMute.uuid) {
      if (activeMutedUuid === null) {
        wasMutedBeforeSegment = video.muted;
      }
      activeMutedUuid = insideMute.uuid;
      video.muted = true;
    }
  } else {
    releaseMuteIfNeeded(video);
  }
}

const onTimeUpdate = (): void => {
  checkPlaybackSegments();
};

const onLoadedMeta = (): void => {
  renderProgressBarOverlay();
};

function bindVideo(): void {
  const video = getMainVideo();
  if (video === boundVideo) return;
  if (boundVideo) {
    boundVideo.removeEventListener('timeupdate', onTimeUpdate);
    boundVideo.removeEventListener('loadedmetadata', onLoadedMeta);
    boundVideo.removeEventListener('durationchange', onLoadedMeta);
  }
  boundVideo = video;
  if (video) {
    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('loadedmetadata', onLoadedMeta);
    video.addEventListener('durationchange', onLoadedMeta);
  }
}

async function fetchSegments(videoId: string, activeCategories: SponsorBlockCategory[]): Promise<void> {
  const cacheKey = `${videoId}:${activeCategories.slice().sort().join(',')}`;
  const cached = segmentCache.get(cacheKey);
  if (cached) {
    if (currentVideoId === videoId) {
      segments = cached;
      renderProgressBarOverlay();
    }
    return;
  }

  if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) return;

  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'KUBEDECK_SPONSORBLOCK_FETCH',
      videoId,
      categories: activeCategories,
    })) as { ok: boolean; segments?: SponsorBlockSegment[] } | undefined;

    if (!res?.ok || !Array.isArray(res.segments)) return;
    segmentCache.set(cacheKey, res.segments);
    if (currentVideoId === videoId) {
      segments = res.segments;
      renderProgressBarOverlay();
      checkPlaybackSegments();
    }
  } catch {
    // 通信失敗時は何もしない
  }
}

/**
 * SponsorBlock を更新する
 */
export function updateSponsorBlock(videoId: string, playerSettings: PlayerSettings): void {
  settingsRef = playerSettings;
  if (!videoId || !playerSettings.sponsorBlock.enabled) {
    resetSponsorBlock();
    return;
  }

  if (videoId !== currentVideoId) {
    currentVideoId = videoId;
    lastFetchKey = '';
    segments = [];
    skippedUuids.clear();
    clearToast();
    hideManualButton();
    if (boundVideo) releaseMuteIfNeeded(boundVideo);
  }

  bindVideo();

  if (monitorTimer === null) {
    monitorTimer = window.setInterval(checkPlaybackSegments, 250);
  }

  const activeCategories = ALL_CATEGORIES.filter(
    (cat) => playerSettings.sponsorBlock.categories[cat] !== 'ignore',
  );
  if (activeCategories.length === 0) {
    segments = [];
    renderProgressBarOverlay();
    return;
  }

  const fetchKey = `${videoId}:${activeCategories.slice().sort().join(',')}`;
  if (lastFetchKey !== fetchKey) {
    lastFetchKey = fetchKey;
    void fetchSegments(videoId, activeCategories);
  } else {
    renderProgressBarOverlay();
  }
}

export function resetSponsorBlock(): void {
  if (monitorTimer !== null) {
    window.clearInterval(monitorTimer);
    monitorTimer = null;
  }
  if (boundVideo) {
    releaseMuteIfNeeded(boundVideo);
    boundVideo.removeEventListener('timeupdate', onTimeUpdate);
    boundVideo.removeEventListener('loadedmetadata', onLoadedMeta);
    boundVideo.removeEventListener('durationchange', onLoadedMeta);
    boundVideo = null;
  }
  currentVideoId = '';
  lastFetchKey = '';
  segments = [];
  skippedUuids.clear();
  clearToast();
  hideManualButton();
  if (barOverlayEl) {
    barOverlayEl.remove();
    barOverlayEl = null;
  }
}
