import modalsCss from './styles/06-modals.css?raw';
import subscriptionsHubCss from './styles/04-subscriptions-hub.css?raw';

/** 遅延注入対象 CSS のキー */
export type LazyStyleKey = 'modals' | 'subscriptions-hub';

interface LazyStyleEntry {
  styleId: string;
  label: string;
  cssText: string;
}

const LAZY_STYLES: Record<LazyStyleKey, LazyStyleEntry> = {
  modals: {
    styleId: 'ytc-lazy-style-modals',
    label: 'モーダル・設定・統計 (06-modals.css)',
    cssText: modalsCss,
  },
  'subscriptions-hub': {
    styleId: 'ytc-lazy-style-subscriptions-hub',
    label: '登録チャンネル画面 (04-subscriptions-hub.css)',
    cssText: subscriptionsHubCss,
  },
};

const injectedKeys = new Set<LazyStyleKey>();

/**
 * 指定キーの遅延 CSS を初回要求時にのみ document.head へ注入する
 */
export function ensureLazyStyle(key: LazyStyleKey): void {
  if (injectedKeys.has(key)) return;
  const entry = LAZY_STYLES[key];
  if (!entry) return;

  if (document.getElementById(entry.styleId)) {
    injectedKeys.add(key);
    return;
  }

  const head = document.head ?? document.documentElement;
  if (!head) return;

  const styleEl = document.createElement('style');
  styleEl.id = entry.styleId;
  styleEl.dataset.ytcLazyStyle = key;
  styleEl.textContent = entry.cssText;
  head.appendChild(styleEl);
  injectedKeys.add(key);
}

/**
 * モーダル・設定・統計系 CSS（06-modals.css）を遅延注入する
 */
export function ensureModalsCss(): void {
  ensureLazyStyle('modals');
}

/**
 * 登録チャンネル専用画面 CSS（04-subscriptions-hub.css）を遅延注入する
 */
export function ensureSubscriptionsHubCss(): void {
  ensureLazyStyle('subscriptions-hub');
}

/**
 * 現在の遅延 CSS 注入状態（診断レポート用）を返す
 */
export function getLazyStyleStatus(): Array<{
  key: LazyStyleKey;
  label: string;
  injected: boolean;
  bytes: number;
}> {
  return (Object.keys(LAZY_STYLES) as LazyStyleKey[]).map((key) => {
    const entry = LAZY_STYLES[key];
    return {
      key,
      label: entry.label,
      injected: injectedKeys.has(key) || Boolean(document.getElementById(entry.styleId)),
      bytes: entry.cssText.length,
    };
  });
}
