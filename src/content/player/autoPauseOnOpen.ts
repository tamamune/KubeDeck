import { getMainVideo, getMoviePlayer } from './types';

const OWN_PLAYER_UI_SELECTOR =
  '.ytc-player-settings-popup, .ytc-ts-popup, .ytc-float-comments, .ytc-player-settings-btn, .ytc-ts-btn, .ytc-sub-lang-btn';

/** ページ初期ロード時に /watch ページで開かれたか */
const initialLoadPathIsWatch = location.pathname === '/watch';
let initialLoadCompleted = false;

let guardedVideoId = '';
let guardActive = false;
let userInteracted = false;
let videoListenersAttached: HTMLVideoElement | null = null;
let docListenersAttached = false;

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function handleVideoPlayEvent(): void {
  if (!guardActive || userInteracted) return;
  const video = getMainVideo();
  if (video && !video.paused && !video.ended) {
    video.pause();
  }
}

function detachVideoListeners(): void {
  if (!videoListenersAttached) return;
  videoListenersAttached.removeEventListener('play', handleVideoPlayEvent);
  videoListenersAttached.removeEventListener('playing', handleVideoPlayEvent);
  videoListenersAttached = null;
}

function attachVideoListeners(video: HTMLVideoElement): void {
  if (videoListenersAttached === video) return;
  detachVideoListeners();
  videoListenersAttached = video;
  video.addEventListener('play', handleVideoPlayEvent);
  video.addEventListener('playing', handleVideoPlayEvent);
}

function releaseGuard(): void {
  guardActive = false;
  userInteracted = true;
  detachVideoListeners();
  detachDocListeners();
}

function handleDocumentPointerDown(e: PointerEvent): void {
  if (!guardActive) return;
  const target = e.target as Element | null;
  if (!target) return;
  if (target.closest(OWN_PLAYER_UI_SELECTOR)) return;
  const player = getMoviePlayer();
  if (player && player.contains(target)) {
    releaseGuard();
  }
}

function handleDocumentKeyDown(e: KeyboardEvent): void {
  if (!guardActive) return;
  if (isEditableElement(e.target)) return;
  if (e.key === ' ' || e.key === 'k' || e.key === 'K' || e.key === 'MediaPlayPause') {
    releaseGuard();
  }
}

function attachDocListeners(): void {
  if (docListenersAttached) return;
  docListenersAttached = true;
  document.addEventListener('pointerdown', handleDocumentPointerDown, true);
  document.addEventListener('keydown', handleDocumentKeyDown, true);
}

function detachDocListeners(): void {
  if (!docListenersAttached) return;
  docListenersAttached = false;
  document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
  document.removeEventListener('keydown', handleDocumentKeyDown, true);
}

/**
 * 新規タブ／URL直開きで /watch ページを開いた際の自動再生抑止を制御する
 */
export function updateAutoPauseOnOpen(videoId: string, enabled: boolean): void {
  if (!enabled || !videoId || !initialLoadPathIsWatch || initialLoadCompleted) {
    if (guardActive) releaseGuard();
    return;
  }

  // 消化キューの連続自動再生（?ytc_queue=1）は対象外
  if (new URLSearchParams(location.search).get('ytc_queue') === '1') {
    if (guardActive) releaseGuard();
    return;
  }

  if (guardedVideoId && guardedVideoId !== videoId) {
    releaseGuard();
    initialLoadCompleted = true;
    return;
  }

  if (userInteracted) return;

  guardedVideoId = videoId;
  guardActive = true;
  attachDocListeners();

  const video = getMainVideo();
  if (!video) return;
  attachVideoListeners(video);

  if (!video.paused && !video.ended) {
    video.pause();
  }
}

/**
 * 同一タブ内の SPA 遷移開始時に初期ロードガードを終了する
 */
export function onAutoPauseNavigateStart(): void {
  initialLoadCompleted = true;
  if (guardActive) {
    releaseGuard();
  }
}
