import {
  DEFAULT_FEED_FILTER,
  FeedFilterSettings,
  HomeSortMode,
  LiveFilterMode,
  SmartFolderDefinition,
  SubscriptionFilterMode,
} from '../shared/types';
import { countActiveFilters, SORT_MODE_LABELS } from './feedFilter';

const TOOLS_BAR_CLASS = 'ytc-chip-tools';
const FILTER_POPOVER_ID = 'ytc-feed-filter-popover';
const FILTER_POPOVER_TITLE_ID = 'ytc-ff-title';
const FILTER_ANCHOR_CLASS = 'ytc-ff-anchor';
const SMART_POPOVER_ID = 'ytc-smart-folder-popover';
const SMART_ANCHOR_CLASS = 'ytc-sf-anchor';

/**
 * ブラウザが HTML Popover API をネイティブサポートしているか判定する
 */
function supportsNativePopover(el: HTMLElement): boolean {
  return typeof (el as HTMLElement & { showPopover?: () => void }).showPopover === 'function';
}

/**
 * ブラウザが CSS Anchor Positioning をネイティブサポートしているか判定する
 */
function supportsAnchorPositioning(): boolean {
  return (
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('anchor-name: --a') &&
    CSS.supports('position-area: bottom')
  );
}

/**
 * アクティブなフィルタ・列数カスタマイズ件数を合計する
 */
function getTotalActiveCount(state: TagBarState): number {
  return (
    countActiveFilters(state.feedFilter) +
    (state.gridColumns > 0 ? 1 : 0) +
    (state.shortsColumns > 0 ? 1 : 0)
  );
}

/**
 * ポップオーバーが開いているかどうかを判定する
 */
function isPopoverCurrentlyOpen(): boolean {
  if (!activePopover) return false;
  if (supportsNativePopover(activePopover)) {
    try {
      return activePopover.matches(':popover-open');
    } catch {
      return false;
    }
  }
  return activePopover.isConnected && !activePopover.hidden;
}

export interface TagBarState {
  gridColumns: number;
  shortsColumns: number;
  feedFilter: FeedFilterSettings;
  smartFolders: SmartFolderDefinition[];
}

export interface TagBarCallbacks {
  onChangeGridColumns: (nextColumns: number) => void;
  onChangeShortsColumns: (nextColumns: number) => void;
  onChangeFeedFilter: (patch: Partial<FeedFilterSettings>) => void;
  onSelectSmartFolder: (smartFolderId: string | null) => void;
  onOpenSmartFolderEditor: (initialId?: string) => void;
}

let latestState: TagBarState = {
  gridColumns: 0,
  shortsColumns: 0,
  feedFilter: { ...DEFAULT_FEED_FILTER },
  smartFolders: [],
};
let latestCallbacks: TagBarCallbacks | null = null;

let popoverEl: HTMLElement | null = null;
let activePopover: HTMLElement | null = null;
let activePopoverAnchor: HTMLElement | null = null;
let lastClosedAnchor: HTMLElement | null = null;
let lastClosedAt = 0;
let globalPopoverListenersAttached = false;

let smartPopoverEl: HTMLElement | null = null;
let activeSmartAnchor: HTMLElement | null = null;
let lastSmartClosedAnchor: HTMLElement | null = null;
let lastSmartClosedAt = 0;

/**
 * 次の列数を計算する（0=標準、範囲内で±1、範囲外なら0に戻す）
 */
function stepColumnValue(
  current: number,
  delta: -1 | 1,
  min: number,
  max: number,
  defaultFromZeroPlus: number,
  defaultFromZeroMinus: number,
): number {
  if (current === 0) {
    return delta > 0 ? defaultFromZeroPlus : defaultFromZeroMinus;
  }
  const next = current + delta;
  if (next < min || next > max) {
    return 0;
  }
  return next;
}

/**
 * ポップオーバーを閉じた後のアンカー状態リセット・フォーカス復帰を行う
 */
function handlePopoverClosed(restoreFocus: boolean): void {
  const prevAnchor = activePopoverAnchor;
  const shouldRestore =
    restoreFocus &&
    prevAnchor !== null &&
    popoverEl !== null &&
    popoverEl.contains(document.activeElement);

  if (prevAnchor) {
    prevAnchor.classList.remove('ytc-tool-active', FILTER_ANCHOR_CLASS);
    prevAnchor.setAttribute('aria-expanded', 'false');
    prevAnchor.removeAttribute('aria-controls');
    lastClosedAnchor = prevAnchor;
    lastClosedAt = performance.now();
  }

  activePopover = null;
  activePopoverAnchor = null;

  if (shouldRestore && prevAnchor?.isConnected) {
    prevAnchor.focus();
  }
}

/**
 * スマートフォルダポップオーバーを閉じる後のアンカー整理・フォーカス復帰
 */
function handleSmartPopoverClosed(restoreFocus: boolean): void {
  const prevAnchor = activeSmartAnchor;
  const shouldRestore =
    restoreFocus &&
    prevAnchor !== null &&
    smartPopoverEl !== null &&
    smartPopoverEl.contains(document.activeElement);

  if (prevAnchor) {
    prevAnchor.classList.remove('is-open', SMART_ANCHOR_CLASS);
    prevAnchor.setAttribute('aria-expanded', 'false');
    prevAnchor.removeAttribute('aria-controls');
    lastSmartClosedAnchor = prevAnchor;
    lastSmartClosedAt = performance.now();
  }

  activeSmartAnchor = null;

  if (shouldRestore && prevAnchor?.isConnected) {
    prevAnchor.focus();
  }
}

/**
 * スマートフォルダドロップダウンを閉じる
 */
export function closeSmartFolderPopover(): void {
  if (!smartPopoverEl) return;

  if (supportsNativePopover(smartPopoverEl)) {
    try {
      if (smartPopoverEl.matches(':popover-open')) {
        smartPopoverEl.hidePopover();
        return;
      }
    } catch {
      // 非オープン状態の例外は無視
    }
  } else if (smartPopoverEl.isConnected) {
    smartPopoverEl.remove();
  }

  if (activeSmartAnchor) {
    handleSmartPopoverClosed(true);
  }
}

/**
 * スマートフォルダドロップダウンが現在開いているか判定する
 */
function isSmartPopoverOpen(): boolean {
  if (!smartPopoverEl) return false;
  if (supportsNativePopover(smartPopoverEl)) {
    try {
      return smartPopoverEl.matches(':popover-open');
    } catch {
      return false;
    }
  }
  return smartPopoverEl.isConnected && !smartPopoverEl.hidden;
}

/**
 * スマートフォルダドロップダウンをボタン直下（左端揃え）に配置する（フォールバック用）
 */
function positionSmartPopover(popover: HTMLElement, anchor: HTMLElement): void {
  const anchorRect = anchor.getBoundingClientRect();
  const popRect = popover.getBoundingClientRect();
  const margin = 12;

  let left = anchorRect.left;
  left = Math.max(margin, Math.min(left, window.innerWidth - popRect.width - margin));

  let top = anchorRect.bottom + 6;
  const maxTop = window.innerHeight - popRect.height - margin;
  if (top > maxTop) {
    top = Math.max(margin, anchorRect.top - popRect.height - 6);
  }

  popover.style.left = `${Math.round(left)}px`;
  popover.style.top = `${Math.round(top)}px`;
}

/**
 * シングルトンのスマートフォルダポップオーバー要素を取得・初期化する
 */
function getOrCreateSmartPopover(): HTMLElement {
  if (smartPopoverEl) return smartPopoverEl;

  const popover = document.createElement('div');
  popover.id = SMART_POPOVER_ID;
  popover.setAttribute('role', 'menu');
  popover.setAttribute('aria-label', 'スマートフォルダ');

  if (supportsNativePopover(popover)) {
    popover.setAttribute('popover', 'auto');
    popover.addEventListener('toggle', (e) => {
      const state = (e as Event & { newState?: string }).newState;
      if (state === 'closed') {
        handleSmartPopoverClosed(true);
      } else if (state === 'open' && activeSmartAnchor) {
        activeSmartAnchor.setAttribute('aria-expanded', 'true');
        activeSmartAnchor.classList.add('is-open');
      }
    });
  }

  smartPopoverEl = popover;
  return popover;
}

/**
 * スマートフォルダドロップダウン内部の項目一覧を描画する
 */
function renderSmartPopoverContent(popover: HTMLElement): void {
  popover.innerHTML = '';

  const list = document.createElement('div');
  list.className = 'ytc-smart-menu-list';

  const activeId = latestState.feedFilter.activeSmartFolderId;
  const enabledFolders = latestState.smartFolders.filter((f) => f.enabled);

  if (enabledFolders.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'ytc-smart-menu-empty';
    empty.textContent = '有効なスマートフォルダなし（設定の一般設定から追加）';
    list.appendChild(empty);
  } else {
    for (const folder of enabledFolders) {
      const isActive = activeId === folder.id;
      const item = document.createElement('button');
      item.type = 'button';
      item.className = `ytc-smart-menu-item${isActive ? ' is-active' : ''}`;
      item.setAttribute('role', 'menuitemradio');
      item.setAttribute('aria-checked', String(isActive));

      const check = document.createElement('span');
      check.className = 'ytc-smart-menu-check';
      check.textContent = isActive ? '✓' : '';

      const icon = document.createElement('span');
      icon.className = 'ytc-smart-menu-icon';
      icon.textContent = folder.icon;

      const label = document.createElement('span');
      label.className = 'ytc-smart-menu-label';
      label.textContent = folder.name;

      item.append(check, icon, label);
      item.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        latestCallbacks?.onSelectSmartFolder(isActive ? null : folder.id);
        closeSmartFolderPopover();
      });
      list.appendChild(item);
    }
  }

  popover.appendChild(list);
}

/**
 * スマートフォルダドロップダウンを開く
 */
function openSmartFolderPopover(anchor: HTMLElement): void {
  closeFeedFilterPopover();
  const popover = getOrCreateSmartPopover();

  if (activeSmartAnchor && activeSmartAnchor !== anchor) {
    activeSmartAnchor.classList.remove('is-open', SMART_ANCHOR_CLASS);
    activeSmartAnchor.setAttribute('aria-expanded', 'false');
    activeSmartAnchor.removeAttribute('aria-controls');
  }

  if (!popover.isConnected) {
    document.body.appendChild(popover);
  }
  renderSmartPopoverContent(popover);

  activeSmartAnchor = anchor;
  anchor.classList.add('is-open', SMART_ANCHOR_CLASS);
  anchor.setAttribute('aria-expanded', 'true');
  anchor.setAttribute('aria-controls', SMART_POPOVER_ID);

  if (supportsNativePopover(popover)) {
    try {
      if (!popover.matches(':popover-open')) {
        popover.showPopover();
      }
    } catch {
      popover.showPopover();
    }
  }

  if (!supportsAnchorPositioning()) {
    positionSmartPopover(popover, anchor);
  }
}

/**
 * フィルタ＆NGミュート用ポップオーバーを閉じる（あわせてスマートフォルダメニューも閉じる）
 */
export function closeFeedFilterPopover(): void {
  closeSmartFolderPopover();
  if (!popoverEl) return;

  if (supportsNativePopover(popoverEl)) {
    try {
      if (popoverEl.matches(':popover-open')) {
        popoverEl.hidePopover();
        return;
      }
    } catch {
      // 非オープン状態などでの例外は無視して後処理へ進む
    }
  } else if (popoverEl.isConnected) {
    popoverEl.remove();
  }

  if (activePopover || activePopoverAnchor) {
    handlePopoverClosed(true);
  }
}

/**
 * ポップオーバーをボタン直下に配置する（CSS Anchor Positioning 非対応環境向けフォールバック）
 */
function positionPopover(popover: HTMLElement, anchor: HTMLElement): void {
  const anchorRect = anchor.getBoundingClientRect();
  const popRect = popover.getBoundingClientRect();
  const margin = 12;

  let left = anchorRect.right - popRect.width;
  left = Math.max(margin, Math.min(left, window.innerWidth - popRect.width - margin));

  let top = anchorRect.bottom + 8;
  const maxTop = window.innerHeight - popRect.height - margin;
  if (top > maxTop) {
    top = Math.max(margin, maxTop);
  }

  popover.style.left = `${Math.round(left)}px`;
  popover.style.top = `${Math.round(top)}px`;
}

/**
 * シングルトンポップオーバー要素を取得・初期化する
 */
function getOrCreatePopover(): HTMLElement {
  if (popoverEl) return popoverEl;

  const popover = document.createElement('div');
  popover.id = FILTER_POPOVER_ID;
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-modal', 'false');
  popover.setAttribute('aria-labelledby', FILTER_POPOVER_TITLE_ID);

  if (supportsNativePopover(popover)) {
    popover.setAttribute('popover', 'auto');
    popover.addEventListener('toggle', (e) => {
      const state = (e as Event & { newState?: string }).newState;
      if (state === 'closed') {
        handlePopoverClosed(true);
      } else if (state === 'open' && activePopoverAnchor) {
        activePopoverAnchor.setAttribute('aria-expanded', 'true');
        activePopoverAnchor.classList.add('ytc-tool-active');
      }
    });
  }

  popoverEl = popover;
  return popover;
}

/**
 * 非対応環境向けに外クリック・Escape・リサイズ監視リスナーを1回だけ登録する
 */
function ensureGlobalPopoverListeners(popover: HTMLElement): void {
  if (globalPopoverListenersAttached) return;

  const needDismissFallback = !supportsNativePopover(popover);
  const needPositionFallback = !supportsAnchorPositioning();
  if (!needDismissFallback && !needPositionFallback) return;

  globalPopoverListenersAttached = true;

  if (needDismissFallback) {
    document.addEventListener(
      'mousedown',
      (e) => {
        if (!activePopover) return;
        const target = e.target as Node | null;
        if (!target) return;
        if (activePopover.contains(target) || activePopoverAnchor?.contains(target)) {
          return;
        }
        closeFeedFilterPopover();
      },
      true,
    );

    document.addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape' && activePopover) {
          closeFeedFilterPopover();
        }
      },
      true,
    );
  }

  if (needPositionFallback) {
    window.addEventListener('resize', () => {
      if (activePopover && activePopoverAnchor && isPopoverCurrentlyOpen()) {
        positionPopover(activePopover, activePopoverAnchor);
      }
    });
  }
}

/**
 * NGリスト（キーワード／チャンネル）編集セクションを構築する
 */
function buildMuteSection(
  title: string,
  placeholder: string,
  items: string[],
  onChange: (nextItems: string[]) => void,
): HTMLElement {
  const section = document.createElement('div');
  section.className = 'ytc-ff-section';

  const label = document.createElement('div');
  label.className = 'ytc-ff-section-title';
  label.textContent = title;
  section.appendChild(label);

  const inputRow = document.createElement('div');
  inputRow.className = 'ytc-ff-input-row';

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'ytc-ff-input';
  input.placeholder = placeholder;

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'ytc-ff-add-btn';
  addBtn.textContent = '追加';

  const submit = () => {
    const val = input.value.trim();
    if (!val) return;
    if (!items.some((existing) => existing.toLowerCase() === val.toLowerCase())) {
      onChange([...items, val]);
    }
    input.value = '';
  };

  addBtn.addEventListener('click', submit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
  });

  inputRow.append(input, addBtn);
  section.appendChild(inputRow);

  const chipList = document.createElement('div');
  chipList.className = 'ytc-ff-chip-list';
  if (items.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'ytc-ff-empty';
    empty.textContent = '登録なし';
    chipList.appendChild(empty);
  } else {
    items.forEach((word) => {
      const chip = document.createElement('span');
      chip.className = 'ytc-ff-chip';
      const txt = document.createElement('span');
      txt.textContent = word;
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'ytc-ff-chip-remove';
      removeBtn.textContent = '×';
      removeBtn.setAttribute('aria-label', `${word} を削除`);
      removeBtn.addEventListener('click', () => {
        onChange(items.filter((x) => x !== word));
      });
      chip.append(txt, removeBtn);
      chipList.appendChild(chip);
    });
  }
  section.appendChild(chipList);

  return section;
}

/**
 * キーボード操作対応のセグメントコントロール（radiogroup）を構築する
 */
function buildSegmentedControl<T extends string>(
  groupKey: string,
  ariaLabel: string,
  options: ReadonlyArray<{ value: T; label: string }>,
  currentValue: T,
  onSelect: (value: T) => void,
): HTMLElement {
  const group = document.createElement('div');
  group.className = 'ytc-ff-seg-group';
  group.setAttribute('role', 'radiogroup');
  group.setAttribute('aria-label', ariaLabel);

  options.forEach((opt, idx) => {
    const isActive = currentValue === opt.value;
    const segBtn = document.createElement('button');
    segBtn.type = 'button';
    segBtn.className = `ytc-ff-seg-btn${isActive ? ' is-active' : ''}`;
    segBtn.textContent = opt.label;
    segBtn.setAttribute('role', 'radio');
    segBtn.setAttribute('aria-checked', String(isActive));
    segBtn.tabIndex = isActive ? 0 : -1;
    segBtn.dataset.ytcFfFocus = `seg:${groupKey}:${opt.value}`;

    segBtn.addEventListener('click', () => {
      onSelect(opt.value);
    });

    segBtn.addEventListener('keydown', (e) => {
      let nextIdx = -1;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        nextIdx = (idx + 1) % options.length;
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        nextIdx = (idx - 1 + options.length) % options.length;
      }
      if (nextIdx < 0) return;

      e.preventDefault();
      const nextOpt = options[nextIdx];
      onSelect(nextOpt.value);
      const targetKey = `seg:${groupKey}:${nextOpt.value}`;
      popoverEl?.querySelector<HTMLElement>(`[data-ytc-ff-focus="${targetKey}"]`)?.focus();
    });

    group.appendChild(segBtn);
  });

  return group;
}

/**
 * ポップオーバー内部を描画する
 */
function renderPopoverContent(popover: HTMLElement): void {
  const filter = latestState.feedFilter;
  const activeCount = getTotalActiveCount(latestState);

  // 再描画前のフォーカス対象キーを退避
  const prevFocused = document.activeElement as HTMLElement | null;
  const prevFocusKey =
    prevFocused && popover.contains(prevFocused) ? prevFocused.dataset.ytcFfFocus : undefined;

  popover.innerHTML = '';

  const header = document.createElement('div');
  header.className = 'ytc-ff-header';

  const headingGroup = document.createElement('div');
  headingGroup.className = 'ytc-ff-title-group';
  const heading = document.createElement('span');
  heading.id = FILTER_POPOVER_TITLE_ID;
  heading.className = 'ytc-ff-title';
  heading.textContent = 'フィルタ・NGミュート';
  headingGroup.appendChild(heading);

  if (activeCount > 0) {
    const badge = document.createElement('span');
    badge.className = 'ytc-ff-badge';
    badge.textContent = `${activeCount}件適用`;
    badge.setAttribute('aria-label', `${activeCount}件のフィルタが適用中`);
    headingGroup.appendChild(badge);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ytc-ff-close';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', '閉じる');
  closeBtn.dataset.ytcFfFocus = 'close';
  closeBtn.addEventListener('click', () => closeFeedFilterPopover());
  header.append(headingGroup, closeBtn);
  popover.appendChild(header);

  const body = document.createElement('div');
  body.className = 'ytc-ff-body';

  const activeSmartFolder = filter.activeSmartFolderId
    ? latestState.smartFolders.find((f) => f.id === filter.activeSmartFolderId && f.enabled) ?? null
    : null;
  const sfOverrideLive = Boolean(activeSmartFolder?.params.excludeLive);
  const sfOverrideWatched = Boolean(activeSmartFolder?.params.unwatchedOnly);
  const sfOverrideShorts = Boolean(activeSmartFolder?.params.excludeShorts);

  // スマートフォルダ適用中バナー
  if (activeSmartFolder) {
    const banner = document.createElement('div');
    banner.className = 'ytc-ff-smart-banner';

    const info = document.createElement('span');
    info.className = 'ytc-ff-smart-banner-text';
    info.textContent = `${activeSmartFolder.icon} ${activeSmartFolder.name} を適用中`;

    const actions = document.createElement('div');
    actions.className = 'ytc-ff-smart-banner-actions';

    const editBtn = document.createElement('button');
    editBtn.type = 'button';
    editBtn.className = 'ytc-ff-smart-banner-btn';
    editBtn.textContent = '編集';
    editBtn.addEventListener('click', () => {
      closeFeedFilterPopover();
      latestCallbacks?.onOpenSmartFolderEditor(activeSmartFolder.id);
    });

    const clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'ytc-ff-smart-banner-btn is-clear';
    clearBtn.textContent = '解除';
    clearBtn.addEventListener('click', () => {
      latestCallbacks?.onSelectSmartFolder(null);
    });

    actions.append(editBtn, clearBtn);
    banner.append(info, actions);
    body.appendChild(banner);
  }

  // グリッド列数（ポップオーバー内へ収納）
  const colsSection = document.createElement('div');
  colsSection.className = 'ytc-ff-section';
  const colsTitle = document.createElement('div');
  colsTitle.className = 'ytc-ff-section-title';
  colsTitle.textContent = 'グリッド列数';

  const colsRow = document.createElement('div');
  colsRow.className = 'ytc-ff-cols-row';

  const makeStepper = (
    key: string,
    labelText: string,
    currentVal: number,
    onDec: () => void,
    onReset: () => void,
    onInc: () => void,
  ): HTMLElement => {
    const group = document.createElement('div');
    group.className = 'ytc-ff-col-stepper';
    const lbl = document.createElement('span');
    lbl.className = 'ytc-tool-label';
    lbl.textContent = labelText;

    const controls = document.createElement('div');
    controls.className = 'ytc-ff-stepper-controls';

    const decBtn = document.createElement('button');
    decBtn.type = 'button';
    decBtn.className = 'ytc-tool-btn';
    decBtn.textContent = '−';
    decBtn.setAttribute('aria-label', `${labelText}の列数を減らす`);
    decBtn.dataset.ytcFfFocus = `col:${key}:dec`;
    decBtn.addEventListener('click', onDec);

    const valBtn = document.createElement('button');
    valBtn.type = 'button';
    valBtn.className = `ytc-tool-val${currentVal > 0 ? ' ytc-tool-active' : ''}`;
    valBtn.textContent = currentVal > 0 ? `${currentVal}列` : '標準';
    valBtn.title = 'クリックで標準に戻す';
    valBtn.setAttribute('aria-label', `${labelText}の列数を標準に戻す（現在: ${valBtn.textContent}）`);
    valBtn.dataset.ytcFfFocus = `col:${key}:val`;
    valBtn.addEventListener('click', onReset);

    const incBtn = document.createElement('button');
    incBtn.type = 'button';
    incBtn.className = 'ytc-tool-btn';
    incBtn.textContent = '＋';
    incBtn.setAttribute('aria-label', `${labelText}の列数を増やす`);
    incBtn.dataset.ytcFfFocus = `col:${key}:inc`;
    incBtn.addEventListener('click', onInc);

    controls.append(decBtn, valBtn, incBtn);
    group.append(lbl, controls);
    return group;
  };

  colsRow.append(
    makeStepper(
      'grid',
      '動画',
      latestState.gridColumns,
      () =>
        latestCallbacks?.onChangeGridColumns(
          stepColumnValue(latestState.gridColumns, -1, 2, 8, 4, 3),
        ),
      () => latestCallbacks?.onChangeGridColumns(0),
      () =>
        latestCallbacks?.onChangeGridColumns(
          stepColumnValue(latestState.gridColumns, 1, 2, 8, 4, 3),
        ),
    ),
    makeStepper(
      'shorts',
      'ショート',
      latestState.shortsColumns,
      () =>
        latestCallbacks?.onChangeShortsColumns(
          stepColumnValue(latestState.shortsColumns, -1, 2, 10, 6, 5),
        ),
      () => latestCallbacks?.onChangeShortsColumns(0),
      () =>
        latestCallbacks?.onChangeShortsColumns(
          stepColumnValue(latestState.shortsColumns, 1, 2, 10, 6, 5),
        ),
    ),
  );
  colsSection.append(colsTitle, colsRow);
  body.appendChild(colsSection);

  // 表示対象フィルタ（3択）
  const subSection = document.createElement('div');
  subSection.className = 'ytc-ff-section';
  const subTitle = document.createElement('div');
  subTitle.className = 'ytc-ff-section-title';
  subTitle.textContent = '表示対象';
  const subOptions: ReadonlyArray<{ value: SubscriptionFilterMode; label: string }> = [
    { value: 'all', label: 'すべて' },
    { value: 'subscribed', label: '登録のみ' },
    { value: 'unsubscribed', label: '未登録のみ' },
  ];
  const subSegGroup = buildSegmentedControl(
    'subscription',
    '表示対象',
    subOptions,
    filter.subscriptionFilter,
    (value) => latestCallbacks?.onChangeFeedFilter({ subscriptionFilter: value }),
  );
  const subHelp = document.createElement('div');
  subHelp.className = 'ytc-ff-help';
  subHelp.textContent = '過去7日間のリストは左の「スマートフォルダ」ボタンから開けます。';
  subSection.append(subTitle, subSegGroup, subHelp);
  body.appendChild(subSection);

  // ライブ配信フィルタ（3択）＋先頭固定
  const liveSection = document.createElement('div');
  liveSection.className = `ytc-ff-section${sfOverrideLive ? ' is-overridden' : ''}`;
  const liveTitle = document.createElement('div');
  liveTitle.className = 'ytc-ff-section-title';
  liveTitle.textContent = 'ライブ配信';
  if (sfOverrideLive) {
    const tag = document.createElement('span');
    tag.className = 'ytc-ff-override-tag';
    tag.textContent = 'SF優先（除外）';
    liveTitle.appendChild(tag);
  }
  const liveOptions: ReadonlyArray<{ value: LiveFilterMode; label: string }> = [
    { value: 'all', label: 'すべて' },
    { value: 'only', label: 'ライブのみ' },
    { value: 'exclude', label: '除外' },
  ];
  const segGroup = buildSegmentedControl(
    'live',
    'ライブ配信',
    liveOptions,
    sfOverrideLive ? 'exclude' : filter.liveFilter,
    (value) => latestCallbacks?.onChangeFeedFilter({ liveFilter: value }),
  );
  if (sfOverrideLive) {
    segGroup.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
      b.disabled = true;
    });
  }
  const pinRow = document.createElement('label');
  pinRow.className = `ytc-ff-toggle-row ytc-ff-pin-row${filter.pinLiveFirst && !sfOverrideLive ? ' is-checked' : ''}${sfOverrideLive ? ' is-overridden' : ''}`;
  const pinCb = document.createElement('input');
  pinCb.type = 'checkbox';
  pinCb.checked = filter.pinLiveFirst;
  pinCb.disabled = sfOverrideLive;
  pinCb.dataset.ytcFfFocus = 'toggle:pinLiveFirst';
  pinCb.addEventListener('change', () => {
    latestCallbacks?.onChangeFeedFilter({ pinLiveFirst: pinCb.checked });
  });
  const pinText = document.createElement('span');
  pinText.textContent = '並び替え時にライブを先頭固定';
  pinRow.append(pinCb, pinText);

  liveSection.append(liveTitle, segGroup, pinRow);
  body.appendChild(liveSection);

  // 非表示にする項目（2カラムグリッド・トグルカード風）
  const toggleSection = document.createElement('div');
  toggleSection.className = 'ytc-ff-section';
  const hideTitle = document.createElement('div');
  hideTitle.className = 'ytc-ff-section-title';
  hideTitle.textContent = '非表示にする項目';
  const toggleGrid = document.createElement('div');
  toggleGrid.className = 'ytc-ff-toggle-grid';
  const toggles: ReadonlyArray<{
    key: keyof Pick<
      FeedFilterSettings,
      'hideWatched' | 'hideShortsShelf' | 'hideMixes' | 'hideMembersOnly'
    >;
    label: string;
    overridden?: boolean;
  }> = [
    { key: 'hideWatched', label: '視聴済み', overridden: sfOverrideWatched },
    { key: 'hideShortsShelf', label: 'ショート棚', overridden: sfOverrideShorts },
    { key: 'hideMixes', label: 'ミックス' },
    { key: 'hideMembersOnly', label: 'メンバー限定' },
  ];

  for (const t of toggles) {
    const isChecked = t.overridden ? true : filter[t.key];
    const row = document.createElement('label');
    row.className = `ytc-ff-toggle-card${isChecked ? ' is-checked' : ''}${t.overridden ? ' is-overridden' : ''}`;
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = isChecked;
    cb.disabled = Boolean(t.overridden);
    cb.dataset.ytcFfFocus = `toggle:${t.key}`;
    cb.addEventListener('change', () => {
      latestCallbacks?.onChangeFeedFilter({ [t.key]: cb.checked });
    });
    const text = document.createElement('span');
    text.textContent = t.label;
    row.append(cb, text);
    if (t.overridden) {
      const ov = document.createElement('span');
      ov.className = 'ytc-ff-override-tag is-inline';
      ov.textContent = 'SF優先';
      row.appendChild(ov);
    }
    toggleGrid.appendChild(row);
  }
  toggleSection.append(hideTitle, toggleGrid);
  body.appendChild(toggleSection);

  // タイトル NG
  body.appendChild(
    buildMuteSection(
      'タイトル NG',
      '例: 切り抜き',
      filter.mutedKeywords,
      (mutedKeywords) => latestCallbacks?.onChangeFeedFilter({ mutedKeywords }),
    ),
  );

  // チャンネル NG
  body.appendChild(
    buildMuteSection(
      'チャンネル NG',
      '例: チャンネル名',
      filter.mutedChannels,
      (mutedChannels) => latestCallbacks?.onChangeFeedFilter({ mutedChannels }),
    ),
  );

  popover.appendChild(body);

  const footer = document.createElement('div');
  footer.className = 'ytc-ff-footer';
  const note = document.createElement('span');
  note.className = 'ytc-ff-note';
  note.textContent = 'Google Drive 同期対象';
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'ytc-ff-reset-btn';
  resetBtn.textContent = 'すべてリセット';
  resetBtn.dataset.ytcFfFocus = 'reset';
  resetBtn.addEventListener('click', () => {
    latestCallbacks?.onChangeGridColumns(0);
    latestCallbacks?.onChangeShortsColumns(0);
    latestCallbacks?.onChangeFeedFilter({
      ...DEFAULT_FEED_FILTER,
      mutedKeywords: [],
      mutedChannels: [],
    });
  });
  footer.append(note, resetBtn);
  popover.appendChild(footer);

  if (prevFocusKey) {
    popover.querySelector<HTMLElement>(`[data-ytc-ff-focus="${prevFocusKey}"]`)?.focus();
  }
}

/**
 * フィルタポップオーバーを開く
 */
function openFeedFilterPopover(anchor: HTMLElement): void {
  const popover = getOrCreatePopover();
  ensureGlobalPopoverListeners(popover);

  // 既存のアンカーが別ボタンならクラスを整理
  if (activePopoverAnchor && activePopoverAnchor !== anchor) {
    activePopoverAnchor.classList.remove('ytc-tool-active', FILTER_ANCHOR_CLASS);
    activePopoverAnchor.setAttribute('aria-expanded', 'false');
    activePopoverAnchor.removeAttribute('aria-controls');
  }

  // 再接続とアンカー紐づけ
  if (!popover.isConnected) {
    document.body.appendChild(popover);
  }
  renderPopoverContent(popover);

  activePopover = popover;
  activePopoverAnchor = anchor;
  anchor.classList.add('ytc-tool-active', FILTER_ANCHOR_CLASS);
  anchor.setAttribute('aria-expanded', 'true');
  anchor.setAttribute('aria-controls', FILTER_POPOVER_ID);

  if (supportsNativePopover(popover)) {
    try {
      if (!popover.matches(':popover-open')) {
        popover.showPopover();
      }
    } catch {
      popover.showPopover();
    }
  }

  if (!supportsAnchorPositioning()) {
    positionPopover(popover, anchor);
  }
}

/**
 * ホーム画面ツールバー左側に単一の「スマートフォルダ」ドロップダウンボタンを描画する
 */
function renderSmartBar(smartBar: HTMLElement, state: TagBarState): void {
  const enabledFolders = state.smartFolders.filter((f) => f.enabled);
  const activeFolder = state.feedFilter.activeSmartFolderId
    ? enabledFolders.find((f) => f.id === state.feedFilter.activeSmartFolderId) ?? null
    : null;

  let triggerBtn = smartBar.querySelector<HTMLButtonElement>(':scope > .ytc-smart-trigger');
  if (!triggerBtn) {
    triggerBtn = document.createElement('button');
    triggerBtn.type = 'button';
    triggerBtn.className = 'ytc-smart-trigger';
    triggerBtn.setAttribute('aria-haspopup', 'menu');
    triggerBtn.setAttribute('aria-expanded', 'false');

    const labelSpan = document.createElement('span');
    labelSpan.className = 'ytc-smart-trigger-label';
    const caretSpan = document.createElement('span');
    caretSpan.className = 'ytc-smart-trigger-caret';
    caretSpan.setAttribute('aria-hidden', 'true');
    caretSpan.textContent = '▾';
    triggerBtn.append(labelSpan, caretSpan);

    triggerBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!triggerBtn) return;

      if (activeSmartAnchor === triggerBtn && isSmartPopoverOpen()) {
        closeSmartFolderPopover();
      } else if (
        lastSmartClosedAnchor === triggerBtn &&
        performance.now() - lastSmartClosedAt < 250
      ) {
        lastSmartClosedAnchor = null;
      } else {
        openSmartFolderPopover(triggerBtn);
      }
    });

    smartBar.innerHTML = '';
    smartBar.appendChild(triggerBtn);
  }

  let clearBtn = smartBar.querySelector<HTMLButtonElement>(':scope > .ytc-smart-clear-btn');
  if (!clearBtn) {
    clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'ytc-smart-clear-btn';
    clearBtn.textContent = 'すべて解除';
    clearBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      latestCallbacks?.onSelectSmartFolder(null);
      closeSmartFolderPopover();
    });
    smartBar.appendChild(clearBtn);
  }

  clearBtn.disabled = !activeFolder;
  clearBtn.classList.toggle('is-active', Boolean(activeFolder));
  clearBtn.title = activeFolder
    ? 'スマートフォルダの絞り込みを解除してすべて表示'
    : 'スマートフォルダは未適用です';

  const labelEl = triggerBtn.querySelector<HTMLElement>('.ytc-smart-trigger-label');
  if (labelEl) {
    labelEl.textContent = activeFolder
      ? `${activeFolder.icon} ${activeFolder.name}`
      : 'スマートフォルダ';
  }
  triggerBtn.classList.toggle('is-active', Boolean(activeFolder));
  triggerBtn.title = activeFolder
    ? `適用中: ${activeFolder.name}（クリックして切替）`
    : 'スマートフォルダでホーム動画を絞り込む';

  // メニューが開いている場合は最新状態に同期する
  if (smartPopoverEl && activeSmartAnchor === triggerBtn && isSmartPopoverOpen()) {
    renderSmartPopoverContent(smartPopoverEl);
  }
}

/**
 * タグバー下の統合ツールエリア（ホーム時は左にスマートフォルダ、右に並び替え・表示/フィルタ）を挿入・更新する
 */
function ensureToolsBar(
  wrapper: HTMLElement,
  state: TagBarState,
  showSmartFolders: boolean,
): void {
  let tools = wrapper.querySelector<HTMLElement>(`:scope > .${TOOLS_BAR_CLASS}`);
  if (!tools) {
    tools = document.createElement('div');
    tools.className = TOOLS_BAR_CLASS;

    const sortOptionsHtml = SORT_MODE_LABELS.map(
      (opt) => `<option value="${opt.value}">${opt.label}</option>`,
    ).join('');

    tools.innerHTML = `
      <div class="ytc-smart-bar" aria-label="スマートフォルダ"></div>
      <div class="ytc-tools-right">
        <div class="ytc-tool-group" title="読み込み済み動画を並び替えます">
          <span class="ytc-tool-label">並び替え</span>
          <select class="ytc-tool-select" data-ytc-tool-sort aria-label="動画の並び替え">
            ${sortOptionsHtml}
          </select>
        </div>
        <div class="ytc-tool-group">
          <button type="button" class="ytc-tool-filter-btn" data-ytc-tool="filter-toggle" aria-haspopup="dialog" aria-expanded="false">表示・フィルタ</button>
        </div>
        <div class="ytc-tool-group">
          <button type="button" class="ytc-tool-reload-btn" data-ytc-tool="page-reload" title="ページを再読み込み" aria-label="ページを再読み込み">↻ 更新</button>
        </div>
      </div>
    `;

    const sortSelect = tools.querySelector<HTMLSelectElement>('[data-ytc-tool-sort]');
    sortSelect?.addEventListener('change', (e) => {
      e.stopPropagation();
      const value = sortSelect.value as HomeSortMode;
      latestCallbacks?.onChangeFeedFilter({ sortMode: value });
    });

    tools.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-ytc-tool]');
      if (!btn) return;
      e.preventDefault();
      e.stopPropagation();

      if (btn.dataset.ytcTool === 'page-reload') {
        window.location.reload();
        return;
      }

      if (!latestCallbacks) return;

      if (btn.dataset.ytcTool === 'filter-toggle') {
        if (activePopover && activePopoverAnchor === btn && isPopoverCurrentlyOpen()) {
          closeFeedFilterPopover();
        } else if (lastClosedAnchor === btn && performance.now() - lastClosedAt < 250) {
          // Light dismiss 直後のクリックで二重オープンしないよう抑止する
          lastClosedAnchor = null;
        } else {
          openFeedFilterPopover(btn);
        }
      }
    });

    wrapper.appendChild(tools);
  }

  const smartBar = tools.querySelector<HTMLElement>('.ytc-smart-bar');
  if (smartBar) {
    if (showSmartFolders) {
      smartBar.hidden = false;
      renderSmartBar(smartBar, state);
    } else {
      smartBar.hidden = true;
    }
  }
  tools.classList.toggle('ytc-has-smart-bar', showSmartFolders);

  const sortSelect = tools.querySelector<HTMLSelectElement>('[data-ytc-tool-sort]');
  if (sortSelect && sortSelect.value !== state.feedFilter.sortMode) {
    sortSelect.value = state.feedFilter.sortMode;
  }

  const activeCount = getTotalActiveCount(state);
  const filterBtn = tools.querySelector<HTMLButtonElement>('[data-ytc-tool="filter-toggle"]');
  if (filterBtn) {
    filterBtn.textContent = activeCount > 0 ? `表示・フィルタ (${activeCount})` : '表示・フィルタ';
    filterBtn.classList.toggle(
      'ytc-tool-active',
      activeCount > 0 || (activePopover !== null && activePopoverAnchor === filterBtn),
    );
  }
}

/**
 * タグバー下の並び替え・表示/フィルタ・スマートフォルダ統合ツールバーを適用する
 */
export function applyTagBarSettings(
  state: TagBarState,
  callbacks: TagBarCallbacks,
): void {
  latestState = state;
  latestCallbacks = callbacks;

  document
    .querySelectorAll<HTMLElement>('ytd-feed-filter-chip-bar-renderer')
    .forEach((bar) => {
      const wrapper = bar.querySelector<HTMLElement>('#chips-wrapper') ?? bar;
      ensureToolsBar(wrapper, state, true);
    });

  document
    .querySelectorAll<HTMLElement>('ytd-search-header-renderer')
    .forEach((header) => {
      ensureToolsBar(header, state, false);
    });

  document
    .querySelectorAll<HTMLElement>('ytd-browse[page-subtype="playlist"] ytd-playlist-video-list-renderer')
    .forEach((listRenderer) => {
      const parent = listRenderer.parentElement;
      if (!parent) return;

      let host = parent.querySelector<HTMLElement>(':scope > .ytc-playlist-toolbar-host');
      if (!host) {
        host = document.createElement('div');
        host.className = 'ytc-playlist-toolbar-host';
        parent.insertBefore(host, listRenderer);
      }
      ensureToolsBar(host, state, false);
    });

  // ポップオーバー表示中は、入力フォーカス中でなければ最新状態で内容を更新する
  if (activePopover && activePopoverAnchor && isPopoverCurrentlyOpen()) {
    const activeEl = document.activeElement;
    if (!activeEl || !activePopover.contains(activeEl) || activeEl.tagName !== 'INPUT') {
      renderPopoverContent(activePopover);
      if (!supportsAnchorPositioning()) {
        positionPopover(activePopover, activePopoverAnchor);
      }
    }
  }
}
