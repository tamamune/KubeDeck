import { ExtensionSettings } from '../../shared/types';

/**
 * 設定モーダル各タブ共通のコンテキスト
 */
export interface SettingsTabContext {
  settings: ExtensionSettings;
  updateSettings: (patch: Partial<ExtensionSettings>) => void;
  rerender: () => void;
}

/**
 * DOM 要素生成ヘルパー
 */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * カードコンテナを生成する
 */
export function createCard(title: string, desc?: string): HTMLElement {
  const card = el('section', 'ytc-modal-card');
  card.appendChild(el('h3', 'ytc-modal-card-title', title));
  if (desc) {
    card.appendChild(el('p', 'ytc-modal-card-desc', desc));
  }
  return card;
}

/**
 * 折りたたみ可能なカードコンテナ（<details>）を生成する
 */
export function createCollapsibleCard(
  title: string,
  desc?: string,
  defaultOpen = false,
): { details: HTMLDetailsElement; body: HTMLElement } {
  const details = document.createElement('details');
  details.className = 'ytc-modal-card ytc-modal-details-card';
  details.open = defaultOpen;

  const summary = document.createElement('summary');
  summary.className = 'ytc-modal-details-summary';
  summary.appendChild(el('h3', 'ytc-modal-card-title', title));
  summary.appendChild(el('span', 'ytc-modal-details-chevron', '▾'));
  details.appendChild(summary);

  const body = el('div', 'ytc-modal-details-body');
  if (desc) {
    body.appendChild(el('p', 'ytc-modal-card-desc', desc));
  }
  details.appendChild(body);
  return { details, body };
}

/**
 * チェックボックス型のトグル行を生成する
 */
export function createToggleRow(
  label: string,
  help: string,
  checked: boolean,
  onChange: (next: boolean) => void,
): HTMLLabelElement {
  const row = el('label', 'ytc-modal-toggle-row');
  const info = el('div', 'ytc-modal-setting-info');
  info.append(el('div', 'ytc-modal-setting-label', label));
  if (help) {
    info.append(el('div', 'ytc-modal-setting-help', help));
  }
  const check = document.createElement('input');
  check.type = 'checkbox';
  check.className = 'ytc-modal-checkbox';
  check.checked = checked;
  check.addEventListener('change', () => onChange(check.checked));
  row.append(info, check);
  return row;
}

/**
 * 数値ステッパー行を生成する
 */
export function createStepperRow(params: {
  label: string;
  help?: string;
  displayValue: string;
  isActive: boolean;
  onDec: () => void;
  onReset: () => void;
  onInc: () => void;
}): HTMLElement {
  const row = el('div', 'ytc-modal-setting-row');
  const info = el('div', 'ytc-modal-setting-info');
  info.append(el('div', 'ytc-modal-setting-label', params.label));
  if (params.help) {
    info.append(el('div', 'ytc-modal-setting-help', params.help));
  }

  const stepper = el('div', 'ytc-modal-stepper');
  const decBtn = el('button', 'ytc-modal-stepper-btn', '−');
  decBtn.type = 'button';
  decBtn.addEventListener('click', params.onDec);

  const valBtn = el(
    'button',
    `ytc-modal-stepper-val${params.isActive ? ' is-active' : ''}`,
    params.displayValue,
  );
  valBtn.type = 'button';
  valBtn.title = 'クリックで標準に戻す';
  valBtn.addEventListener('click', params.onReset);

  const incBtn = el('button', 'ytc-modal-stepper-btn', '＋');
  incBtn.type = 'button';
  incBtn.addEventListener('click', params.onInc);

  stepper.append(decBtn, valBtn, incBtn);
  row.append(info, stepper);
  return row;
}

/**
 * 次の列数を計算する（0=標準、範囲内で±1、範囲外なら0に戻す）
 */
export function stepColumnValue(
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
 * セレクトボックス行を生成する
 */
export function createSelectRow<T extends string>(params: {
  label: string;
  help?: string;
  value: T;
  options: ReadonlyArray<{ value: T; label: string }>;
  onChange: (next: T) => void;
}): HTMLElement {
  const row = el('div', 'ytc-modal-setting-row');
  const info = el('div', 'ytc-modal-setting-info');
  info.append(el('div', 'ytc-modal-setting-label', params.label));
  if (params.help) {
    info.append(el('div', 'ytc-modal-setting-help', params.help));
  }

  const select = document.createElement('select');
  select.className = 'ytc-modal-input';
  select.style.minWidth = '160px';
  for (const opt of params.options) {
    const o = document.createElement('option');
    o.value = opt.value;
    o.textContent = opt.label;
    o.selected = opt.value === params.value;
    select.appendChild(o);
  }
  select.addEventListener('change', () => params.onChange(select.value as T));
  row.append(info, select);
  return row;
}

/**
 * 日時フォーマットヘルパー
 */
export function formatDateTime(timestamp: number | null): string {
  if (!timestamp || timestamp <= 0) return 'まだありません';
  return new Date(timestamp).toLocaleString('ja-JP');
}
