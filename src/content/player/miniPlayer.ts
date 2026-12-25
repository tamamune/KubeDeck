import { MiniPlayerCorner, PlayerSettings } from '../../shared/types';
import { formatSecondsToTime, getMainVideo, getMoviePlayer } from './types';

const MINI_PLAYER_CLASS = 'ytc-mini-player';

let settingsRef: PlayerSettings | null = null;
let containerEl: HTMLElement | null = null;
let canvasEl: HTMLCanvasElement | null = null;
let ctx: CanvasRenderingContext2D | null = null;
let progressFillEl: HTMLElement | null = null;
let timeTextEl: HTMLElement | null = null;
let stateFlashEl: HTMLElement | null = null;
let stateFlashTimer: number | null = null;
let renderRafId: number | null = null;
let isVisible = false;
let closedManually = false;
let customCoords: { left: number; top: number } | null = null;
let isDragging = false;
let didDragMove = false;
let dragStartX = 0;
let dragStartY = 0;
let dragOrigLeft = 0;
let dragOrigTop = 0;
let isSeeking = false;
let scrollHandlerBound = false;
let currentVideoId = '';

function applyCornerPosition(el: HTMLElement, corner: MiniPlayerCorner): void {
  const margin = 20;
  el.style.left = 'auto';
  el.style.right = 'auto';
  el.style.top = 'auto';
  el.style.bottom = 'auto';

  switch (corner) {
    case 'top-left':
      el.style.left = `${margin}px`;
      el.style.top = `${margin + 56}px`;
      break;
    case 'top-right':
      el.style.right = `${margin}px`;
      el.style.top = `${margin + 56}px`;
      break;
    case 'bottom-left':
      el.style.left = `${margin}px`;
      el.style.bottom = `${margin}px`;
      break;
    case 'bottom-right':
    default:
      el.style.right = `${margin}px`;
      el.style.bottom = `${margin}px`;
      break;
  }
}

function flashPlayPauseIcon(paused: boolean): void {
  if (!stateFlashEl) return;
  if (stateFlashTimer !== null) {
    window.clearTimeout(stateFlashTimer);
  }
  stateFlashEl.textContent = paused ? '⏸' : '▶';
  stateFlashEl.classList.add('is-visible');
  stateFlashTimer = window.setTimeout(() => {
    stateFlashEl?.classList.remove('is-visible');
    stateFlashTimer = null;
  }, 550);
}

function seekFromPointerEvent(bar: HTMLElement, e: PointerEvent): void {
  const video = getMainVideo();
  if (!video || !Number.isFinite(video.duration) || video.duration <= 0) return;
  const rect = bar.getBoundingClientRect();
  if (rect.width <= 0) return;
  const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
  video.currentTime = ratio * video.duration;
}

function ensureContainer(): HTMLElement {
  if (containerEl && containerEl.isConnected) return containerEl;

  const wrap = document.createElement('div');
  wrap.className = MINI_PLAYER_CLASS;
  wrap.style.display = 'none';

  const canvas = document.createElement('canvas');
  canvas.className = 'ytc-mp-canvas';
  canvasEl = canvas;
  ctx = canvas.getContext('2d');

  const flash = document.createElement('div');
  flash.className = 'ytc-mp-flash';
  stateFlashEl = flash;

  const controls = document.createElement('div');
  controls.className = 'ytc-mp-top-controls';

  const pipBtn = document.createElement('button');
  pipBtn.type = 'button';
  pipBtn.className = 'ytc-mp-icon-btn';
  pipBtn.textContent = 'PiP';
  pipBtn.title = '高機能ミニ窓（Document PiP）で開く';
  pipBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    window.dispatchEvent(new CustomEvent('ytc-open-document-pip'));
  });

  const topBtn = document.createElement('button');
  topBtn.type = 'button';
  topBtn.className = 'ytc-mp-icon-btn';
  topBtn.textContent = '↑';
  topBtn.title = 'プレイヤーへ戻る';
  topBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ytc-mp-icon-btn';
  closeBtn.textContent = '×';
  closeBtn.title = '閉じる';
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closedManually = true;
    setVisible(false);
  });
  controls.append(pipBtn, topBtn, closeBtn);

  const seekBar = document.createElement('div');
  seekBar.className = 'ytc-mp-seek-bar';
  const progressFill = document.createElement('div');
  progressFill.className = 'ytc-mp-seek-fill';
  progressFillEl = progressFill;
  const timeText = document.createElement('div');
  timeText.className = 'ytc-mp-time';
  timeTextEl = timeText;
  seekBar.append(progressFill, timeText);

  seekBar.addEventListener('pointerdown', (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    isSeeking = true;
    seekBar.setPointerCapture(e.pointerId);
    seekFromPointerEvent(seekBar, e);
  });
  seekBar.addEventListener('pointermove', (e: PointerEvent) => {
    if (!isSeeking) return;
    e.stopPropagation();
    seekFromPointerEvent(seekBar, e);
  });
  const endSeek = (e: PointerEvent): void => {
    if (!isSeeking) return;
    isSeeking = false;
    try {
      seekBar.releasePointerCapture(e.pointerId);
    } catch {
      // 無視
    }
  };
  seekBar.addEventListener('pointerup', endSeek);
  seekBar.addEventListener('pointercancel', endSeek);

  // ドラッグ移動＆クリックで再生/一時停止
  wrap.addEventListener('pointerdown', (e: PointerEvent) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (target?.closest('.ytc-mp-top-controls') || target?.closest('.ytc-mp-seek-bar')) {
      return;
    }
    const rect = wrap.getBoundingClientRect();
    isDragging = true;
    didDragMove = false;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragOrigLeft = rect.left;
    dragOrigTop = rect.top;
    wrap.setPointerCapture(e.pointerId);
  });

  wrap.addEventListener('pointermove', (e: PointerEvent) => {
    if (!isDragging) return;
    const dx = e.clientX - dragStartX;
    const dy = e.clientY - dragStartY;
    if (Math.hypot(dx, dy) > 5) {
      didDragMove = true;
    }
    if (!didDragMove) return;

    const maxLeft = Math.max(0, window.innerWidth - wrap.offsetWidth);
    const maxTop = Math.max(0, window.innerHeight - wrap.offsetHeight);
    const left = Math.min(maxLeft, Math.max(0, dragOrigLeft + dx));
    const top = Math.min(maxTop, Math.max(0, dragOrigTop + dy));
    wrap.style.left = `${left}px`;
    wrap.style.top = `${top}px`;
    wrap.style.right = 'auto';
    wrap.style.bottom = 'auto';
    customCoords = { left, top };
  });

  const endDrag = (e: PointerEvent): void => {
    if (!isDragging) return;
    isDragging = false;
    try {
      wrap.releasePointerCapture(e.pointerId);
    } catch {
      // 無視
    }
    if (!didDragMove) {
      const video = getMainVideo();
      if (video) {
        if (video.paused) {
          void video.play().catch(() => {});
          flashPlayPauseIcon(false);
        } else {
          video.pause();
          flashPlayPauseIcon(true);
        }
      }
    }
  };
  wrap.addEventListener('pointerup', endDrag);
  wrap.addEventListener('pointercancel', endDrag);

  wrap.append(canvas, flash, controls, seekBar);
  document.body.appendChild(wrap);
  containerEl = wrap;
  return wrap;
}

function drawFrame(): void {
  if (!isVisible || !canvasEl || !ctx) {
    renderRafId = null;
    return;
  }

  const video = getMainVideo();
  if (video && video.readyState >= 2 && video.videoWidth > 0 && video.videoHeight > 0) {
    const width = settingsRef?.miniPlayer.width ?? 384;
    const height = Math.round((width * video.videoHeight) / video.videoWidth);
    if (canvasEl.width !== width || canvasEl.height !== height) {
      canvasEl.width = width;
      canvasEl.height = height;
    }
    try {
      ctx.drawImage(video, 0, 0, width, height);
    } catch {
      // CORS 制約等で描画不可なフレームは無視
    }

    if (progressFillEl && timeTextEl && Number.isFinite(video.duration) && video.duration > 0) {
      const pct = Math.min(100, Math.max(0, (video.currentTime / video.duration) * 100));
      progressFillEl.style.width = `${pct}%`;
      timeTextEl.textContent = `${formatSecondsToTime(video.currentTime)} / ${formatSecondsToTime(video.duration)}`;
    }
  }

  renderRafId = requestAnimationFrame(drawFrame);
}

function setVisible(show: boolean): void {
  const el = ensureContainer();
  isVisible = show;
  if (show) {
    const width = settingsRef?.miniPlayer.width ?? 384;
    el.style.width = `${width}px`;
    if (customCoords) {
      el.style.left = `${customCoords.left}px`;
      el.style.top = `${customCoords.top}px`;
      el.style.right = 'auto';
      el.style.bottom = 'auto';
    } else {
      applyCornerPosition(el, settingsRef?.miniPlayer.corner ?? 'bottom-right');
    }
    el.style.display = 'flex';
    if (renderRafId === null) {
      renderRafId = requestAnimationFrame(drawFrame);
    }
  } else {
    el.style.display = 'none';
    if (renderRafId !== null) {
      cancelAnimationFrame(renderRafId);
      renderRafId = null;
    }
  }
}

const onScrollOrResize = (): void => {
  if (!settingsRef?.miniPlayer.enabled || !currentVideoId) {
    setVisible(false);
    return;
  }
  const player = getMoviePlayer();
  if (!player) {
    setVisible(false);
    return;
  }
  const rect = player.getBoundingClientRect();
  const isOutOfView = rect.bottom < 60;
  if (!isOutOfView) {
    closedManually = false;
    setVisible(false);
    return;
  }
  if (!closedManually) {
    setVisible(true);
  }
};

/**
 * スクロール追従ミニプレイヤーを更新する
 */
export function updateMiniPlayer(videoId: string, playerSettings: PlayerSettings): void {
  const prevCorner = settingsRef?.miniPlayer.corner;
  settingsRef = playerSettings;

  if (prevCorner && prevCorner !== playerSettings.miniPlayer.corner) {
    customCoords = null;
  }

  if (!videoId || !playerSettings.miniPlayer.enabled) {
    resetMiniPlayer();
    return;
  }

  if (videoId !== currentVideoId) {
    currentVideoId = videoId;
    closedManually = false;
  }

  if (!scrollHandlerBound) {
    scrollHandlerBound = true;
    window.addEventListener('scroll', onScrollOrResize, { passive: true });
    window.addEventListener('resize', onScrollOrResize, { passive: true });
  }

  if (isVisible && containerEl) {
    containerEl.style.width = `${playerSettings.miniPlayer.width}px`;
    if (!customCoords) {
      applyCornerPosition(containerEl, playerSettings.miniPlayer.corner);
    }
  }
  onScrollOrResize();
}

/**
 * ページ内ミニプレイヤーを強制的に表示する（Document PiP 非対応時のフォールバック用）
 */
export function forceShowMiniPlayer(): void {
  closedManually = false;
  ensureContainer();
  setVisible(true);
}

export function resetMiniPlayer(): void {
  currentVideoId = '';
  closedManually = false;
  isVisible = false;
  if (renderRafId !== null) {
    cancelAnimationFrame(renderRafId);
    renderRafId = null;
  }
  if (stateFlashTimer !== null) {
    window.clearTimeout(stateFlashTimer);
    stateFlashTimer = null;
  }
  if (scrollHandlerBound) {
    scrollHandlerBound = false;
    window.removeEventListener('scroll', onScrollOrResize);
    window.removeEventListener('resize', onScrollOrResize);
  }
  if (containerEl) {
    containerEl.remove();
    containerEl = null;
    canvasEl = null;
    ctx = null;
    progressFillEl = null;
    timeTextEl = null;
    stateFlashEl = null;
  }
}
