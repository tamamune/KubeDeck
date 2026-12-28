import {
  DEFAULT_KEYBOARD_SHORTCUTS,
  ShortcutActionId,
  ShortcutBinding,
} from '../../shared/types';
import {
  detectShortcutConflict,
  formatShortcutBinding,
  SHORTCUT_ACTION_META,
} from '../player/keyboardShortcuts';
import { createCollapsibleCard, createToggleRow, el, SettingsTabContext } from './helpers';

let capturingActionId: ShortcutActionId | null = null;
let captureHandler: ((e: KeyboardEvent) => void) | null = null;

function stopCapture(): void {
  if (captureHandler) {
    document.removeEventListener('keydown', captureHandler, true);
    captureHandler = null;
  }
  capturingActionId = null;
}

/**
 * 設定モーダル「プレイヤー」タブ内に表示するキーボードショートカット統合管理セクション
 */
export function buildShortcutsSection(ctx: SettingsTabContext): HTMLElement {
  const { settings, updateSettings, rerender } = ctx;
  const sc = settings.shortcuts;

  const { details, body } = createCollapsibleCard(
    'キーボードショートカット（統合管理）',
    '視聴ページ上の各機能ショートカットを一元管理します。YouTube 標準キーとの競合も自動警告します。',
    false,
  );

  body.appendChild(
    createToggleRow(
      '統合ショートカットを有効にする',
      'OFF にするとキーボード監視リスナーを完全に停止します。',
      sc.enabled,
      (enabled) => updateSettings({ shortcuts: { ...sc, enabled } }),
    ),
  );

  const list = el('div', 'ytc-hc-list');
  for (const meta of SHORTCUT_ACTION_META) {
    const binding = sc.bindings[meta.id];
    const conflict = detectShortcutConflict(meta.id, binding, sc.bindings);
    const isCapturing = capturingActionId === meta.id;

    const row = el('div', `ytc-sc-row${isCapturing ? ' is-capturing' : ''}`);
    const info = el('div', 'ytc-hc-row-main');
    const titleLine = el('div', 'ytc-sc-title-line');
    titleLine.appendChild(el('span', 'ytc-hc-row-title', meta.label));
    if (conflict) {
      titleLine.appendChild(
        el('span', 'ytc-hc-badge is-warn', conflict.kind === 'youtube' ? 'YouTube競合' : '重複'),
      );
    }
    info.append(
      titleLine,
      el('span', 'ytc-hc-row-sub', conflict ? conflict.message : meta.desc),
    );

    const controls = el('div', 'ytc-sc-controls');
    const keyPill = el(
      'span',
      `ytc-sc-key-pill${!binding.key ? ' is-empty' : ''}`,
      isCapturing ? 'キーを入力...' : formatShortcutBinding(binding),
    );

    const editBtn = el('button', 'ytc-modal-btn', isCapturing ? 'キャンセル' : '変更');
    editBtn.type = 'button';
    editBtn.addEventListener('click', () => {
      if (isCapturing) {
        stopCapture();
        rerender();
        return;
      }
      stopCapture();
      capturingActionId = meta.id;
      captureHandler = (e: KeyboardEvent) => {
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') {
          stopCapture();
          rerender();
          return;
        }
        // 修飾キー単体押下中は確定しない
        if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) {
          return;
        }
        const nextBinding: ShortcutBinding = {
          key: e.key === ' ' ? ' ' : e.key.length === 1 ? e.key.toLowerCase() : e.key,
          altKey: e.altKey,
          ctrlKey: e.ctrlKey,
          shiftKey: e.shiftKey,
        };
        stopCapture();
        updateSettings({
          shortcuts: {
            ...sc,
            bindings: {
              ...sc.bindings,
              [meta.id]: nextBinding,
            },
          },
        });
      };
      document.addEventListener('keydown', captureHandler, true);
      rerender();
    });

    const clearBtn = el('button', 'ytc-modal-btn', '解除');
    clearBtn.type = 'button';
    clearBtn.disabled = !binding.key;
    clearBtn.addEventListener('click', () => {
      stopCapture();
      updateSettings({
        shortcuts: {
          ...sc,
          bindings: {
            ...sc.bindings,
            [meta.id]: { key: '', altKey: false, ctrlKey: false, shiftKey: false },
          },
        },
      });
    });

    controls.append(keyPill, editBtn, clearBtn);
    row.append(info, controls);
    list.appendChild(row);
  }
  body.appendChild(list);

  const actions = el('div', 'ytc-hc-actions');
  const resetBtn = el('button', 'ytc-modal-btn', '初期設定に戻す');
  resetBtn.type = 'button';
  resetBtn.addEventListener('click', () => {
    stopCapture();
    const d = DEFAULT_KEYBOARD_SHORTCUTS.bindings;
    updateSettings({
      shortcuts: {
        enabled: DEFAULT_KEYBOARD_SHORTCUTS.enabled,
        bindings: {
          speedUp: { ...d.speedUp },
          speedDown: { ...d.speedDown },
          speedReset: { ...d.speedReset },
          toggleDocumentPip: { ...d.toggleDocumentPip },
          toggleFloatComments: { ...d.toggleFloatComments },
          toggleMiniPlayer: { ...d.toggleMiniPlayer },
        },
      },
    });
  });
  actions.appendChild(resetBtn);
  body.appendChild(actions);

  return details;
}
