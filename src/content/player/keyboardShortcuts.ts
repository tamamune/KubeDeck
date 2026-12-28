import {
  ExtensionSettings,
  ShortcutActionId,
  ShortcutBinding,
} from '../../shared/types';
import { closeDocumentPip, openDocumentPip } from './documentPip';
import { forceShowMiniPlayer } from './miniPlayer';
import { getCurrentWatchVideoId, getMainVideo } from './types';

/** アクションごとの表示メタ情報 */
export const SHORTCUT_ACTION_META: ReadonlyArray<{
  id: ShortcutActionId;
  label: string;
  desc: string;
}> = [
  { id: 'speedUp', label: '再生速度 +0.25x', desc: '現在の再生速度を 0.25 刻みで上げます（最大 4.0x）。' },
  { id: 'speedDown', label: '再生速度 -0.25x', desc: '現在の再生速度を 0.25 刻みで下げます（最小 0.25x）。' },
  { id: 'speedReset', label: '再生速度リセット', desc: '再生速度を標準の 1.0x に戻します。' },
  { id: 'toggleDocumentPip', label: 'Document PiP 切替', desc: '高機能ミニ窓（Document Picture-in-Picture）を開閉します。' },
  { id: 'toggleFloatComments', label: 'フロートコメント切替', desc: '動画上の透明フロートコメント表示を ON/OFF します。' },
  { id: 'toggleMiniPlayer', label: 'ミニプレイヤー切替', desc: 'スクロール追従 Canvas ミニプレイヤーを ON/OFF します。' },
];

/** YouTube 標準ショートカットキー（修飾キーなし） */
const YT_SINGLE_KEYS = new Set([
  ' ',
  'k',
  'j',
  'l',
  'f',
  'm',
  'c',
  't',
  'i',
  ',',
  '.',
  '/',
  '0',
  '1',
  '2',
  '3',
  '4',
  '5',
  '6',
  '7',
  '8',
  '9',
  'arrowleft',
  'arrowright',
  'arrowup',
  'arrowdown',
]);

/** YouTube 標準ショートカットキー（Shift のみ） */
const YT_SHIFT_KEYS = new Set(['<', '>', 'n', 'p', '?']);

let latestSettings: ExtensionSettings | null = null;
let latestUpdateCallback: ((patch: Partial<ExtensionSettings>) => void) | null = null;
let listenerAttached = false;
let toastEl: HTMLElement | null = null;
let toastTimer: number | null = null;

/**
 * ショートカット定義を表示用文字列へ整形する
 */
export function formatShortcutBinding(binding: ShortcutBinding): string {
  if (!binding.key) return '未割り当て';
  const parts: string[] = [];
  if (binding.ctrlKey) parts.push('Ctrl');
  if (binding.altKey) parts.push('Alt');
  if (binding.shiftKey) parts.push('Shift');
  const keyLabel = binding.key === ' ' ? 'Space' : binding.key.length === 1 ? binding.key.toUpperCase() : binding.key;
  parts.push(keyLabel);
  return parts.join(' + ');
}

function normalizeKey(key: string): string {
  return key.length === 1 ? key.toLowerCase() : key.toLowerCase();
}

/**
 * YouTube 標準ショートカットおよび他アクションとの競合を検出する
 */
export function detectShortcutConflict(
  actionId: ShortcutActionId,
  binding: ShortcutBinding,
  allBindings: Record<ShortcutActionId, ShortcutBinding>,
): { kind: 'youtube' | 'duplicate'; message: string } | null {
  if (!binding.key) return null;
  const k = normalizeKey(binding.key);

  // 内部アクション同士の重複チェック
  for (const meta of SHORTCUT_ACTION_META) {
    if (meta.id === actionId) continue;
    const other = allBindings[meta.id];
    if (!other?.key) continue;
    if (
      normalizeKey(other.key) === k &&
      other.altKey === binding.altKey &&
      other.ctrlKey === binding.ctrlKey &&
      other.shiftKey === binding.shiftKey
    ) {
      return {
        kind: 'duplicate',
        message: `「${meta.label}」と重複しています`,
      };
    }
  }

  // YouTube 標準ショートカットとの競合チェック
  if (!binding.altKey && !binding.ctrlKey && !binding.shiftKey && YT_SINGLE_KEYS.has(k)) {
    return {
      kind: 'youtube',
      message: `YouTube 標準キー（${formatShortcutBinding(binding)}）と競合`,
    };
  }
  if (!binding.altKey && !binding.ctrlKey && binding.shiftKey && YT_SHIFT_KEYS.has(k)) {
    return {
      kind: 'youtube',
      message: `YouTube 標準キー（${formatShortcutBinding(binding)}）と競合`,
    };
  }
  return null;
}

function showShortcutToast(text: string): void {
  if (toastTimer !== null) {
    window.clearTimeout(toastTimer);
    toastTimer = null;
  }
  if (!toastEl || !toastEl.isConnected) {
    toastEl = document.createElement('div');
    toastEl.className = 'ytc-digest-toast';
    toastEl.style.pointerEvents = 'none';
    document.body.appendChild(toastEl);
  }
  toastEl.textContent = text;
  toastEl.classList.add('is-visible');
  toastTimer = window.setTimeout(() => {
    toastEl?.classList.remove('is-visible');
    toastTimer = null;
  }, 1600);
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest('[contenteditable="true"]'));
}

function executeAction(actionId: ShortcutActionId): void {
  if (!latestSettings || !latestUpdateCallback) return;

  switch (actionId) {
    case 'speedUp':
    case 'speedDown':
    case 'speedReset': {
      const video = getMainVideo();
      if (!video) return;
      const next =
        actionId === 'speedReset'
          ? 1.0
          : actionId === 'speedUp'
            ? Math.min(4.0, Math.round((video.playbackRate + 0.25) * 100) / 100)
            : Math.max(0.25, Math.round((video.playbackRate - 0.25) * 100) / 100);
      video.playbackRate = next;
      showShortcutToast(`再生速度: ${next.toFixed(2).replace(/\.00$/, '.0')}x`);
      return;
    }
    case 'toggleDocumentPip': {
      const pipWin = (window as unknown as { documentPictureInPicture?: { window: Window | null } })
        .documentPictureInPicture?.window;
      if (pipWin) {
        closeDocumentPip();
        showShortcutToast('Document PiP を閉じました');
      } else {
        openDocumentPip();
      }
      return;
    }
    case 'toggleFloatComments': {
      const next = !latestSettings.player.floatComments.enabled;
      latestUpdateCallback({
        player: {
          ...latestSettings.player,
          floatComments: { ...latestSettings.player.floatComments, enabled: next },
        },
      });
      showShortcutToast(`フロートコメント: ${next ? 'ON' : 'OFF'}`);
      return;
    }
    case 'toggleMiniPlayer': {
      const next = !latestSettings.player.miniPlayer.enabled;
      latestUpdateCallback({
        player: {
          ...latestSettings.player,
          miniPlayer: { ...latestSettings.player.miniPlayer, enabled: next },
        },
      });
      if (next) forceShowMiniPlayer();
      showShortcutToast(`ミニプレイヤー: ${next ? 'ON' : 'OFF'}`);
      return;
    }
  }
}

function handleKeydown(e: KeyboardEvent): void {
  if (!latestSettings?.shortcuts.enabled) return;
  if (!getCurrentWatchVideoId()) return;
  if (e.repeat || e.metaKey) return;
  if (document.getElementById('ytc-settings-modal-backdrop')) return;
  if (isEditableElement(e.target)) return;

  const pressedKey = normalizeKey(e.key);
  const bindings = latestSettings.shortcuts.bindings;

  for (const meta of SHORTCUT_ACTION_META) {
    const b = bindings[meta.id];
    if (!b?.key) continue;
    if (
      normalizeKey(b.key) === pressedKey &&
      b.altKey === e.altKey &&
      b.ctrlKey === e.ctrlKey &&
      b.shiftKey === e.shiftKey
    ) {
      e.preventDefault();
      e.stopPropagation();
      executeAction(meta.id);
      return;
    }
  }
}

/**
 * 統合キーボードショートカットリスナーを更新する
 * OFF の場合はイベントリスナーを完全に解除する
 */
export function updateKeyboardShortcuts(
  settings: ExtensionSettings,
  updateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  latestSettings = settings;
  latestUpdateCallback = updateSettings;

  if (!settings.shortcuts.enabled) {
    resetKeyboardShortcuts();
    return;
  }

  if (!listenerAttached) {
    listenerAttached = true;
    window.addEventListener('keydown', handleKeydown, true);
  }
}

/**
 * 統合キーボードショートカットリスナーを解除する
 */
export function resetKeyboardShortcuts(): void {
  if (listenerAttached) {
    listenerAttached = false;
    window.removeEventListener('keydown', handleKeydown, true);
  }
}
