import { openSettingsModal } from './settingsModal';

const SETTINGS_BTN_ID = 'ytc-mobile-you-settings-btn';
const NAME_HOST_CLASS = 'ytc-mobile-you-name-host';

const NAME_SELECTORS = [
  'yt-page-header-view-model .yt-page-header-view-model__page-header-title',
  'yt-page-header-view-model .page-header-view-model-wiz__page-header-title',
  'yt-page-header-view-model h1',
  'ytm-page-header-renderer h1',
  'ytm-profile-card-renderer .profile-card-title',
  'ytm-browse .page-header-view-model-wiz__page-header-headline-info h1',
  'ytm-browse .yt-page-header-view-model__page-header-headline-info h1',
  'ytm-browse h1',
];

const GEAR_ICON_SVG =
  '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>';

/**
 * 現在のページがモバイル版マイページ（/feed/you または /feed/library）かを判定する
 */
function isMobileYouPage(): boolean {
  if (window.location.hostname !== 'm.youtube.com') return false;
  const path = window.location.pathname;
  return (
    path === '/feed/you' ||
    path.startsWith('/feed/you/') ||
    path === '/feed/library' ||
    path.startsWith('/feed/library/')
  );
}

/**
 * 可視かつテキストを持つユーザー名要素を優先順に検索する
 */
function findUserNameElement(): HTMLElement | null {
  for (const selector of NAME_SELECTORS) {
    const candidates = Array.from(document.querySelectorAll<HTMLElement>(selector));
    for (const el of candidates) {
      if (!el.isConnected) continue;
      if (el.offsetParent === null && window.getComputedStyle(el).position !== 'fixed') {
        continue;
      }
      const text = (el.textContent || '').trim();
      if (text.length > 0) {
        return el;
      }
    }
  }
  return null;
}

/**
 * KubeDeck 設定ボタンを生成する
 */
function createSettingsButton(): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.id = SETTINGS_BTN_ID;
  btn.type = 'button';
  btn.setAttribute('aria-label', 'KubeDeck 設定を開く');
  btn.title = 'KubeDeck 設定';

  const iconWrap = document.createElement('span');
  iconWrap.className = 'ytc-mobile-you-settings-icon';
  iconWrap.innerHTML = GEAR_ICON_SVG;

  const label = document.createElement('span');
  label.textContent = 'KubeDeck設定';

  btn.append(iconWrap, label);
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openSettingsModal('general');
  });
  return btn;
}

/**
 * モバイル版マイページのユーザー名横に KubeDeck 設定ボタンを配置する
 */
export function applyMobileYouPageSettings(): void {
  const existing = document.getElementById(SETTINGS_BTN_ID);
  if (!isMobileYouPage()) {
    if (existing) existing.remove();
    return;
  }

  const nameEl = findUserNameElement();
  if (!nameEl) return;

  if (existing && nameEl.contains(existing)) {
    return;
  }
  if (existing) {
    existing.remove();
  }

  nameEl.classList.add(NAME_HOST_CLASS);
  nameEl.appendChild(createSettingsButton());
}
