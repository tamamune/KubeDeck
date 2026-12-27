import { createRoot, type Root } from 'react-dom/client';
import type { MusicPlayerSettings } from '../shared/musicPlayerTypes';
import type { ExtensionSettings } from '../shared/types';
import { DesktopMiniPlayer } from './music/DesktopMiniPlayer';
import { MusicDockApp } from './music/MusicDockApp';

const DOCK_ID = 'ytc-music-dock';
const SIDEBAR_MUSIC_BTN_CLASS = 'ytc-sidebar-music-entry';
const MINI_SIDEBAR_MUSIC_BTN_CLASS = 'ytc-mini-sidebar-music-entry';

const MUSIC_ICON_SVG =
  '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3a9 9 0 0 1 6.3 2.6"/></svg>';

let dockRoot: Root | null = null;
let dockEl: HTMLElement | null = null;
let latestSettings: ExtensionSettings | null = null;
let latestUpdateSettings: ((patch: Partial<ExtensionSettings>) => void) | null = null;

/**
 * YouTube のホーム画面かどうかを判定する（PC / モバイル共通）
 */
function isHomePage(): boolean {
  const path = window.location.pathname;
  return path === '/' || path === '';
}

/**
 * サイドバーやボタンからの開閉トグル処理
 */
function toggleMusicDock(): void {
  if (!latestSettings || !latestUpdateSettings) return;
  latestUpdateSettings({
    musicPlayer: {
      ...latestSettings.musicPlayer,
      dockOpen: !latestSettings.musicPlayer.dockOpen,
    },
  });
}

/**
 * www.youtube.com 左サイドバー（展開・ミニ）の「設定」の上に「ミュージック」ボタンを挿入する
 */
function ensureDesktopSidebarMusicButtons(dockOpen: boolean): void {
  // 展開サイドバー
  const guideItems = document.querySelector<HTMLElement>('ytd-guide-section-renderer #items');
  if (guideItems) {
    let musicBtn = guideItems.querySelector<HTMLButtonElement>(`.${SIDEBAR_MUSIC_BTN_CLASS}`);
    if (!musicBtn) {
      musicBtn = document.createElement('button');
      musicBtn.type = 'button';
      musicBtn.className = SIDEBAR_MUSIC_BTN_CLASS;
      musicBtn.title = 'ミュージックプレイヤー';
      musicBtn.innerHTML = `<span class="ytc-sidebar-icon">${MUSIC_ICON_SVG}</span><span class="ytc-sidebar-label">ミュージック</span>`;
      musicBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleMusicDock();
      });
      const settingsBtn = guideItems.querySelector<HTMLElement>('.ytc-sidebar-settings-entry');
      if (settingsBtn) {
        settingsBtn.insertAdjacentElement('beforebegin', musicBtn);
      } else {
        guideItems.appendChild(musicBtn);
      }
    }
    musicBtn.classList.toggle('ytc-sidebar-active', dockOpen);
  }

  // ミニサイドバー
  const miniItems = document.querySelector<HTMLElement>('ytd-mini-guide-renderer #items');
  if (miniItems) {
    let miniMusicBtn = miniItems.querySelector<HTMLButtonElement>(`.${MINI_SIDEBAR_MUSIC_BTN_CLASS}`);
    if (!miniMusicBtn) {
      miniMusicBtn = document.createElement('button');
      miniMusicBtn.type = 'button';
      miniMusicBtn.className = MINI_SIDEBAR_MUSIC_BTN_CLASS;
      miniMusicBtn.title = 'ミュージックプレイヤー';
      miniMusicBtn.innerHTML = `<span class="ytc-sidebar-icon">${MUSIC_ICON_SVG}</span><span class="ytc-mini-sidebar-label">ミュージック</span>`;
      miniMusicBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleMusicDock();
      });
      const miniSettingsBtn = miniItems.querySelector<HTMLElement>('.ytc-mini-sidebar-settings-entry');
      if (miniSettingsBtn) {
        miniSettingsBtn.insertAdjacentElement('beforebegin', miniMusicBtn);
      } else {
        miniItems.appendChild(miniMusicBtn);
      }
    }
    miniMusicBtn.classList.toggle('ytc-sidebar-active', dockOpen);
  }
}

/**
 * ドックの DOM を 1 度だけ生成する（旧音符フロートボタンが残っていれば除去）
 */
function ensureDockElements(): void {
  const legacyToggle = document.getElementById('ytc-music-dock-toggle');
  if (legacyToggle) {
    legacyToggle.remove();
  }

  if (!dockEl || !document.body.contains(dockEl)) {
    dockEl = document.createElement('aside');
    dockEl.id = DOCK_ID;
    dockEl.setAttribute('aria-label', 'KubeDeck ミュージックプレイヤー');
    document.body.appendChild(dockEl);
    dockRoot = createRoot(dockEl);
  }
}

/**
 * YouTube 画面へミュージックプレイヤードックを適用する
 * - www.youtube.com：左側サイドバー「設定」の上に「ミュージック」ボタンを追加し、右側ドックで表示
 * - m.youtube.com：下部バーの「ミュージック」から全画面表示
 */
export function applyMusicDock(
  settings: ExtensionSettings,
  updateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  latestSettings = settings;
  latestUpdateSettings = updateSettings;

  const home = isHomePage();
  const isMobileHost = window.location.hostname === 'm.youtube.com';
  const isOpen = settings.musicPlayer.dockOpen;

  document.documentElement.dataset.ytcMusicDockOpen =
    isOpen && !isMobileHost && home ? 'true' : 'false';
  document.documentElement.dataset.ytcMusicMiniOpen =
    isOpen && !isMobileHost ? 'true' : 'false';
  document.documentElement.dataset.ytcMusicMobile = isMobileHost ? 'true' : 'false';

  if (!isMobileHost) {
    ensureDesktopSidebarMusicButtons(isOpen);
  }

  const handleClose = () => {
    updateSettings({
      musicPlayer: {
        ...settings.musicPlayer,
        dockOpen: false,
      },
    });
  };

  const handleUpdateMusicSettings = (patch: Partial<MusicPlayerSettings>) => {
    updateSettings({
      musicPlayer: {
        ...settings.musicPlayer,
        ...patch,
      },
    });
  };

  ensureDockElements();

  if (dockEl) {
    dockEl.classList.toggle('is-open', isOpen);
    dockEl.classList.toggle('is-mobile-full', isMobileHost);
    dockEl.classList.toggle('is-desktop-mini', !isMobileHost);
  }

  // m.youtube.com 全画面表示時は背面ページのスクロールを抑止する
  document.body.style.overflow = isOpen && isMobileHost ? 'hidden' : '';

  if (dockRoot) {
    dockRoot.render(
      isMobileHost ? (
        <MusicDockApp
          settings={settings.musicPlayer}
          onUpdateMusicSettings={handleUpdateMusicSettings}
          onCloseDock={handleClose}
        />
      ) : (
        <DesktopMiniPlayer
          settings={settings.musicPlayer}
          onUpdateMusicSettings={handleUpdateMusicSettings}
          onCloseDock={handleClose}
        />
      ),
    );
  }
}
