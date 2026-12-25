import { ExtensionSettings } from '../../shared/types';
import { getActiveDigestQueueSync } from '../digestQueue';
import { resumeAudioEnhancer, updateAudioEnhancer } from './audioEnhancer';
import { setFloatCommentsRenderContainer } from './floatComments';
import { forceShowMiniPlayer } from './miniPlayer';
import { getActiveProfileContext } from './playerProfileManager';
import { formatSecondsToTime, getMainVideo, getMoviePlayer } from './types';

interface DocumentPipApi {
  requestWindow: (options?: { width?: number; height?: number }) => Promise<Window>;
  window?: Window | null;
}

const PLACEHOLDER_CLASS = 'ytc-dpip-placeholder';
const SPEED_CYCLE = [1.0, 1.25, 1.5, 2.0];

let activeVideoId = '';
let latestSettings: ExtensionSettings | null = null;
let latestUpdateCallback: ((patch: Partial<ExtensionSettings>) => void) | null = null;

let pipWindow: Window | null = null;
let movedPlayer: HTMLElement | null = null;
let originalParent: Node | null = null;
let originalNextSibling: Node | null = null;
let placeholderEl: HTMLElement | null = null;
let syncTimer: number | null = null;
let restoring = false;
let beforeUnloadAttached = false;
let openEventListenerAttached = false;

function handleOpenEvent(): void {
  openDocumentPip();
}

function getDocumentPipApi(): DocumentPipApi | null {
  const api = (window as unknown as { documentPictureInPicture?: DocumentPipApi })
    .documentPictureInPicture;
  if (!api || typeof api.requestWindow !== 'function') return null;
  return api;
}

/**
 * Document PiP ウィンドウ用の軽量スタイルシートを注入する
 */
function injectPipStyles(doc: Document): void {
  const style = doc.createElement('style');
  style.textContent = `
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: #000;
      color: #f8fafc;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    .ytc-dpip-root {
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100%;
    }
    .ytc-dpip-stage {
      position: relative;
      flex: 1 1 auto;
      min-height: 0;
      width: 100%;
      background: #000;
      overflow: hidden;
    }
    .ytc-dpip-stage #movie_player {
      position: relative !important;
      width: 100% !important;
      height: 100% !important;
    }
    .ytc-dpip-stage video.html5-main-video {
      width: 100% !important;
      height: 100% !important;
      left: 0 !important;
      top: 0 !important;
      object-fit: contain !important;
    }
    .ytc-dpip-fc-host {
      position: absolute;
      inset: 0;
      pointer-events: none;
      z-index: 20;
    }
    .ytc-float-comments {
      position: absolute;
      width: 34%;
      max-width: 240px;
      display: flex;
      flex-direction: column;
      pointer-events: none;
      z-index: 21;
      overflow: hidden;
      --ytc-fc-font-size: 13px;
    }
    .ytc-fc-list {
      flex: 1;
      overflow: hidden;
    }
    .ytc-fc-spacer { height: 100%; }
    .ytc-fc-items {
      display: flex;
      flex-direction: column;
      gap: 6px;
      pointer-events: auto;
    }
    .ytc-fc-row {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      padding: 4px 7px;
      border-radius: 6px;
      background: rgba(0, 0, 0, 0.45);
      color: #fff;
      font-size: var(--ytc-fc-font-size);
      line-height: 1.3;
    }
    .ytc-fc-avatar {
      width: 20px;
      height: 20px;
      border-radius: 999px;
      flex-shrink: 0;
    }
    .ytc-dpip-controls {
      flex-shrink: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 6px 10px 8px;
      background: #141824;
      border-top: 1px solid #2c3344;
    }
    .ytc-dpip-seek-row {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 11px;
      font-variant-numeric: tabular-nums;
      color: #cbd5e1;
    }
    .ytc-dpip-seek {
      flex: 1;
      accent-color: #ef4444;
      cursor: pointer;
    }
    .ytc-dpip-btn-bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 5px;
    }
    .ytc-dpip-ctrl-btn {
      appearance: none;
      border: 1px solid #3a4256;
      border-radius: 6px;
      background: #232938;
      color: #f1f5f9;
      font-size: 11px;
      font-weight: 600;
      padding: 3px 8px;
      cursor: pointer;
      white-space: nowrap;
    }
    .ytc-dpip-ctrl-btn:hover { background: #2e364a; }
    .ytc-dpip-ctrl-btn.is-active {
      border-color: #2563eb;
      background: rgba(37, 99, 235, 0.35);
      color: #93c5fd;
    }
    .ytc-dpip-ctrl-btn.is-return {
      margin-left: auto;
      border-color: rgba(239, 68, 68, 0.45);
      color: #fca5a5;
    }
    .ytc-dpip-queue-badge {
      font-size: 10.5px;
      color: #93c5fd;
      padding: 0 4px;
    }
  `;
  doc.head.appendChild(style);
}

/**
 * プレイヤー DOM を元のタブの位置へ確実に復帰させる（二重実行防止付き）
 */
function restorePlayerFromPip(): void {
  if (restoring) return;
  restoring = true;

  try {
    if (syncTimer !== null) {
      window.clearInterval(syncTimer);
      syncTimer = null;
    }

    // フローティングコメントを元プレイヤーへ戻す
    setFloatCommentsRenderContainer(null);

    if (movedPlayer && originalParent) {
      try {
        if (movedPlayer.ownerDocument !== document) {
          document.adoptNode(movedPlayer);
        }
        if (placeholderEl && placeholderEl.parentNode === originalParent) {
          originalParent.replaceChild(movedPlayer, placeholderEl);
        } else if (originalNextSibling && originalNextSibling.parentNode === originalParent) {
          originalParent.insertBefore(movedPlayer, originalNextSibling);
        } else {
          originalParent.appendChild(movedPlayer);
        }
      } catch {
        // 最後のフォールバック
        placeholderEl?.remove();
      }
    }

    placeholderEl?.remove();
    placeholderEl = null;
    movedPlayer = null;
    originalParent = null;
    originalNextSibling = null;

    if (pipWindow && !pipWindow.closed) {
      const win = pipWindow;
      pipWindow = null;
      try {
        win.close();
      } catch {
        // 無視
      }
    } else {
      pipWindow = null;
    }

    // YouTube レイアウトを再計算
    window.dispatchEvent(new Event('resize'));
  } finally {
    restoring = false;
  }
}

function handleBeforeUnload(): void {
  if (pipWindow || movedPlayer) {
    restorePlayerFromPip();
  }
}

function ensureBeforeUnloadListener(): void {
  if (beforeUnloadAttached) return;
  beforeUnloadAttached = true;
  window.addEventListener('beforeunload', handleBeforeUnload);
}

function createPlaceholder(): HTMLElement {
  const box = document.createElement('div');
  box.className = PLACEHOLDER_CLASS;
  const msg = document.createElement('div');
  msg.className = 'ytc-dpip-placeholder-text';
  msg.textContent = 'ミニ窓（Document PiP）で再生中';
  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'ytc-dpip-placeholder-btn';
  backBtn.textContent = '元のタブに戻す';
  backBtn.addEventListener('click', () => restorePlayerFromPip());
  box.append(msg, backBtn);
  return box;
}

/**
 * ユーザークリックイベント内で同期的に Document PiP を起動する
 * （非対応または設定OFF時はページ内ミニプレイヤーへフォールバック）
 */
export function openDocumentPip(): void {
  if (!latestSettings) return;
  const cfg = latestSettings.player.documentPip;
  const api = getDocumentPipApi();

  if (!cfg.enabled || !api) {
    forceShowMiniPlayer();
    return;
  }

  if (pipWindow && !pipWindow.closed) {
    pipWindow.focus();
    return;
  }

  const player = getMoviePlayer();
  if (!player || !player.parentNode) {
    forceShowMiniPlayer();
    return;
  }

  ensureBeforeUnloadListener();

  // ユーザークリックの同期コンテキストで requestWindow を呼び出す
  const reqPromise = api.requestWindow({
    width: cfg.defaultWidth || 480,
    height: cfg.defaultHeight || 320,
  });

  void reqPromise
    .then((win) => {
      if (!player.parentNode || !latestSettings) {
        win.close();
        return;
      }

      pipWindow = win;
      movedPlayer = player;
      originalParent = player.parentNode;
      originalNextSibling = player.nextSibling;

      // 元タブ側へプレースホルダーを配置
      placeholderEl = createPlaceholder();
      originalParent.insertBefore(placeholderEl, player);

      const doc = win.document;
      injectPipStyles(doc);

      const root = doc.createElement('div');
      root.className = 'ytc-dpip-root';

      const stage = doc.createElement('div');
      stage.className = 'ytc-dpip-stage';

      const fcHost = doc.createElement('div');
      fcHost.className = 'ytc-dpip-fc-host';

      doc.adoptNode(player);
      stage.append(player, fcHost);
      root.appendChild(stage);

      // フローティングコメントをミニ窓内へ接続
      if (latestSettings.player.documentPip.showFloatCommentsInPip) {
        setFloatCommentsRenderContainer(fcHost);
      }

      // 操作バー構築
      let playPauseBtn: HTMLButtonElement | null = null;
      let seekInput: HTMLInputElement | null = null;
      let timeLabel: HTMLSpanElement | null = null;
      let speedBtn: HTMLButtonElement | null = null;
      let nightBtn: HTMLButtonElement | null = null;
      let fcBtn: HTMLButtonElement | null = null;

      if (latestSettings.player.documentPip.showControlsBar) {
        const controls = doc.createElement('div');
        controls.className = 'ytc-dpip-controls';

        // シーク行
        const seekRow = doc.createElement('div');
        seekRow.className = 'ytc-dpip-seek-row';
        seekInput = doc.createElement('input');
        seekInput.type = 'range';
        seekInput.className = 'ytc-dpip-seek';
        seekInput.min = '0';
        seekInput.max = '100';
        seekInput.step = '0.1';
        seekInput.value = '0';
        seekInput.addEventListener('input', () => {
          const v = getMainVideo();
          if (v && Number.isFinite(v.duration) && v.duration > 0) {
            v.currentTime = (Number(seekInput!.value) / 100) * v.duration;
          }
        });
        timeLabel = doc.createElement('span');
        timeLabel.textContent = '0:00 / 0:00';
        seekRow.append(seekInput, timeLabel);

        // ボタン行
        const btnBar = doc.createElement('div');
        btnBar.className = 'ytc-dpip-btn-bar';

        playPauseBtn = doc.createElement('button');
        playPauseBtn.type = 'button';
        playPauseBtn.className = 'ytc-dpip-ctrl-btn';
        playPauseBtn.textContent = '⏸';
        playPauseBtn.addEventListener('click', () => {
          const v = getMainVideo();
          if (!v) return;
          if (v.paused) {
            void v.play().catch(() => {});
          } else {
            v.pause();
          }
        });

        speedBtn = doc.createElement('button');
        speedBtn.type = 'button';
        speedBtn.className = 'ytc-dpip-ctrl-btn';
        speedBtn.textContent = '1.0x';
        speedBtn.title = 'クリックで速度切替 / ホイールで微調整';
        speedBtn.addEventListener('click', () => {
          const v = getMainVideo();
          if (!v) return;
          const curIdx = SPEED_CYCLE.findIndex((s) => Math.abs(v.playbackRate - s) < 0.05);
          const nextRate = SPEED_CYCLE[(curIdx + 1) % SPEED_CYCLE.length];
          v.playbackRate = nextRate;
          speedBtn!.textContent = `${nextRate.toFixed(nextRate % 1 === 0 ? 1 : 2).replace(/0$/, '')}x`;
        });
        speedBtn.addEventListener(
          'wheel',
          (e) => {
            e.preventDefault();
            const v = getMainVideo();
            if (!v) return;
            const delta = e.deltaY < 0 ? 0.1 : -0.1;
            const nextRate = Math.min(3, Math.max(0.25, Math.round((v.playbackRate + delta) * 10) / 10));
            v.playbackRate = nextRate;
            speedBtn!.textContent = `${nextRate.toFixed(1)}x`;
          },
          { passive: false },
        );

        btnBar.append(playPauseBtn, speedBtn);

        // キュー連携（digestQueue アクティブ時）
        const queue = getActiveDigestQueueSync();
        if (queue && queue.items.length > 0) {
          const curIdx = queue.items.findIndex((i) => i.videoId === activeVideoId);
          const remaining = queue.items.filter((i) => !i.completed).length;

          const prevBtn = doc.createElement('button');
          prevBtn.type = 'button';
          prevBtn.className = 'ytc-dpip-ctrl-btn';
          prevBtn.textContent = '◀ 前へ';
          prevBtn.disabled = curIdx <= 0;
          prevBtn.addEventListener('click', () => {
            const target = queue.items[curIdx - 1];
            if (target) {
              restorePlayerFromPip();
              location.href = `/watch?v=${encodeURIComponent(target.videoId)}&ytc_queue=1`;
            }
          });

          const nextBtn = doc.createElement('button');
          nextBtn.type = 'button';
          nextBtn.className = 'ytc-dpip-ctrl-btn';
          nextBtn.textContent = '次へ ▶';
          nextBtn.disabled = curIdx < 0 || curIdx >= queue.items.length - 1;
          nextBtn.addEventListener('click', () => {
            const target = queue.items[curIdx + 1];
            if (target) {
              restorePlayerFromPip();
              location.href = `/watch?v=${encodeURIComponent(target.videoId)}&ytc_queue=1`;
            }
          });

          const qBadge = doc.createElement('span');
          qBadge.className = 'ytc-dpip-queue-badge';
          qBadge.textContent = `残${remaining}`;

          btnBar.append(prevBtn, nextBtn, qBadge);
        }

        // ナイトモードトグル
        nightBtn = doc.createElement('button');
        nightBtn.type = 'button';
        nightBtn.className = `ytc-dpip-ctrl-btn${latestSettings.player.audioEnhancer.nightMode ? ' is-active' : ''}`;
        nightBtn.textContent = 'ナイト';
        nightBtn.addEventListener('click', () => {
          if (!latestSettings || !latestUpdateCallback) return;
          resumeAudioEnhancer();
          const ae = latestSettings.player.audioEnhancer;
          const nextNight = !ae.nightMode;
          const nextAe = { ...ae, enabled: true, nightMode: nextNight };
          latestUpdateCallback({
            player: { ...latestSettings.player, audioEnhancer: nextAe },
          });
          const prof = getActiveProfileContext();
          updateAudioEnhancer(activeVideoId, nextAe, prof.channelId, prof.matchedProfile?.audioGainOffsetDb);
          nightBtn!.classList.toggle('is-active', nextNight);
        });

        // フローティングコメントトグル
        let commentsVisibleInPip = latestSettings.player.documentPip.showFloatCommentsInPip;
        fcBtn = doc.createElement('button');
        fcBtn.type = 'button';
        fcBtn.className = `ytc-dpip-ctrl-btn${commentsVisibleInPip ? ' is-active' : ''}`;
        fcBtn.textContent = 'コメント';
        fcBtn.addEventListener('click', () => {
          commentsVisibleInPip = !commentsVisibleInPip;
          fcBtn!.classList.toggle('is-active', commentsVisibleInPip);
          fcHost.style.display = commentsVisibleInPip ? '' : 'none';
          if (commentsVisibleInPip) {
            setFloatCommentsRenderContainer(fcHost);
          }
        });

        // 元タブへ戻すボタン
        const returnBtn = doc.createElement('button');
        returnBtn.type = 'button';
        returnBtn.className = 'ytc-dpip-ctrl-btn is-return';
        returnBtn.textContent = '元に戻す';
        returnBtn.addEventListener('click', () => restorePlayerFromPip());

        btnBar.append(nightBtn, fcBtn, returnBtn);
        controls.append(seekRow, btnBar);
        root.appendChild(controls);
      }

      doc.body.appendChild(root);

      // 再生状態の定期同期（500ms）
      syncTimer = window.setInterval(() => {
        const v = getMainVideo();
        if (!v) return;
        if (playPauseBtn) playPauseBtn.textContent = v.paused ? '▶' : '⏸';
        if (speedBtn) speedBtn.textContent = `${v.playbackRate.toFixed(1)}x`;
        if (Number.isFinite(v.duration) && v.duration > 0) {
          if (seekInput) seekInput.value = String((v.currentTime / v.duration) * 100);
          if (timeLabel) {
            timeLabel.textContent = `${formatSecondsToTime(v.currentTime)} / ${formatSecondsToTime(v.duration)}`;
          }
        }
      }, 500);

      win.addEventListener('pagehide', () => {
        restorePlayerFromPip();
      });
    })
    .catch(() => {
      // 権限エラーやユーザーキャンセル時はフォールバックせず元のままにする
    });
}

/**
 * Document PiP を閉じて元タブへ復帰する
 */
export function closeDocumentPip(): void {
  restorePlayerFromPip();
}

/**
 * Document PiP モジュールを更新する（起動ボタンはクイック設定メニュー内へ集約）
 */
export function updateDocumentPip(
  videoId: string,
  settings: ExtensionSettings,
  updateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  activeVideoId = videoId;
  latestSettings = settings;
  latestUpdateCallback = updateSettings;

  if (!videoId) {
    resetDocumentPip();
    return;
  }

  if (!openEventListenerAttached) {
    openEventListenerAttached = true;
    window.addEventListener('ytc-open-document-pip', handleOpenEvent);
  }
}

/**
 * ページ遷移開始時のクリーンアップ（必ず元のタブへ復帰させる）
 */
export function resetDocumentPip(): void {
  if (pipWindow || movedPlayer) {
    restorePlayerFromPip();
  }
  activeVideoId = '';
}
