import type { ExtensionSettings } from '../shared/types';
import { openSettingsModal } from './settingsModal';

const PIVOT_BAR_ID = 'ytc-mobile-pivot-bar';

type PivotTabKey = 'home' | 'shorts' | 'playlists' | 'music' | 'you' | 'settings';

interface PivotTabDef {
  key: PivotTabKey;
  label: string;
  href?: string;
  iconSvg: string;
}

/** 下段に常時表示するメインタブ */
const MAIN_TABS: PivotTabDef[] = [
  {
    key: 'home',
    label: 'ホーム',
    href: '/',
    iconSvg:
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/><path d="M9.5 20v-6h5v6"/></svg>',
  },
  {
    key: 'shorts',
    label: 'ショート',
    href: '/shorts',
    iconSvg:
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="7" y="3" width="10" height="18" rx="3"/><polygon points="10.5,9.5 15,12 10.5,14.5" fill="currentColor" stroke="none"/></svg>',
  },
  {
    key: 'playlists',
    label: '再生リスト',
    href: '/feed/playlists',
    iconSvg:
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="6" x2="16" y2="6"/><line x1="4" y1="11" x2="16" y2="11"/><line x1="4" y1="16" x2="12" y2="16"/><polygon points="16,14 21,17 16,20" fill="currentColor" stroke="none"/></svg>',
  },
  {
    key: 'music',
    label: 'ミュージック',
    iconSvg:
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2.5"/><path d="M12 3a9 9 0 0 1 6.3 2.6"/></svg>',
  },
];

/** 開いた状態の上段に表示するサブメニュー */
const DRAWER_TABS: PivotTabDef[] = [
  {
    key: 'you',
    label: 'マイページ',
    href: '/feed/you',
    iconSvg:
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/></svg>',
  },
  {
    key: 'settings',
    label: 'KubeDeckの設定',
    iconSvg:
      '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>',
  },
];

const TOGGLE_PLUS_SVG =
  '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';

let latestSettings: ExtensionSettings | null = null;
let latestUpdateSettings: ((patch: Partial<ExtensionSettings>) => void) | null = null;
let themeObserverBound = false;
let outsideClickBound = false;
let menuExpanded = false;

/**
 * RGB / RGBA / #rgb / #rrggbb 文字列から相対輝度 (0〜255) を計算する（透明色は null）
 */
function parseBgLuminance(raw: string): number | null {
  const color = raw.trim();
  if (!color) return null;

  // #rgb / #rrggbb
  const hex = color.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const h = hex[1];
    const r = h.length === 3 ? parseInt(h[0] + h[0], 16) : parseInt(h.slice(0, 2), 16);
    const g = h.length === 3 ? parseInt(h[1] + h[1], 16) : parseInt(h.slice(2, 4), 16);
    const b = h.length === 3 ? parseInt(h[2] + h[2], 16) : parseInt(h.slice(4, 6), 16);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  // rgb(...) / rgba(...)
  const m = color.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*([\d.]+))?\s*\)/i);
  if (!m) return null;
  const r = Number(m[1]);
  const g = Number(m[2]);
  const b = Number(m[3]);
  const a = m[4] !== undefined ? Number(m[4]) : 1;
  if (!Number.isFinite(a) || a < 0.2) return null;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * YouTube 本体のダークモード設定を実DOM・meta・CSS変数・背景色・文字色・PREF cookie から判定する
 */
export function isYouTubeDarkMode(): boolean {
  // 1. デスクトップ/モバイルの明示的な dark 属性・クラス
  if (
    document.documentElement.hasAttribute('dark') ||
    document.documentElement.classList.contains('dark') ||
    document.body?.classList.contains('dark')
  ) {
    return true;
  }

  // 2. YouTube のベース背景 CSS 変数（html / body / ytm-app の順に確認）
  const varTargets: Array<HTMLElement | null> = [
    document.documentElement,
    document.body,
    document.querySelector<HTMLElement>('ytm-app'),
  ];
  for (const target of varTargets) {
    if (!target) continue;
    const baseBgVar = getComputedStyle(target).getPropertyValue('--yt-spec-base-background');
    const baseVarLum = parseBgLuminance(baseBgVar);
    if (baseVarLum !== null) {
      return baseVarLum < 128;
    }
  }

  // 3. 実可視要素の背景色（display: none の ytm-pivot-bar-renderer は除外）
  const probeSelectors = [
    'header.mobile-topbar-header',
    '#app',
    'ytm-app',
    'ytm-browse',
    'body',
    'html',
  ];
  for (const selector of probeSelectors) {
    const el = selector === 'html' ? document.documentElement : document.querySelector<HTMLElement>(selector);
    if (!el) continue;
    const lum = parseBgLuminance(window.getComputedStyle(el).backgroundColor);
    if (lum !== null) {
      return lum < 128;
    }
  }

  // 4. 可視本文の文字色が明るければダークテーマと判定
  const textTargets: Array<HTMLElement | null> = [
    document.querySelector<HTMLElement>('ytm-browse'),
    document.querySelector<HTMLElement>('ytm-app'),
    document.body,
  ];
  for (const textProbe of textTargets) {
    if (!textProbe) continue;
    const fgLum = parseBgLuminance(window.getComputedStyle(textProbe).color);
    if (fgLum !== null && fgLum > 150) {
      return true;
    }
  }

  // 5. YouTube の PREF cookie にあるダークモードフラグ (f6 の 0x400: dark / 0x800: light)
  const prefMatch = document.cookie.match(/(?:^|;\s*)PREF=([^;]+)/);
  if (prefMatch) {
    const params = new URLSearchParams(decodeURIComponent(prefMatch[1]));
    const f6 = params.get('f6');
    if (f6) {
      const f6Num = parseInt(f6, 16);
      if (Number.isFinite(f6Num)) {
        if ((f6Num & 0x400) !== 0) return true;
        if ((f6Num & 0x800) !== 0) return false;
      }
    }
  }

  // 6. OS カラースキーム
  return Boolean(window.matchMedia?.('(prefers-color-scheme: dark)').matches);
}

/**
 * html[data-ytc-yt-theme] に現在の YouTube テーマ（dark / light）を同期する
 */
export function syncYouTubeThemeDataset(): boolean {
  const isDark = isYouTubeDarkMode();
  const next = isDark ? 'dark' : 'light';
  if (document.documentElement.dataset.ytcYtTheme !== next) {
    document.documentElement.dataset.ytcYtTheme = next;
  }
  return isDark;
}

/**
 * YouTube 側でのテーマ切替（meta[name="theme-color"] や html/body 属性変更）を監視して即時反映する
 */
function ensureThemeObserver(): void {
  if (themeObserverBound) return;
  themeObserverBound = true;

  const observer = new MutationObserver(() => {
    syncYouTubeThemeDataset();
  });

  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['dark', 'class', 'style'],
  });
  if (document.body) {
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['class', 'style'],
    });
  }
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    observer.observe(metaTheme, {
      attributes: true,
      attributeFilter: ['content'],
    });
  }
}

/**
 * 現在の URL とミュージックプレイヤー状態からアクティブなタブキーを返す
 */
function resolveActiveTab(dockOpen: boolean): PivotTabKey {
  if (dockOpen) return 'music';
  const path = window.location.pathname;
  if (path.startsWith('/shorts')) return 'shorts';
  if (path.startsWith('/feed/playlists') || path.startsWith('/playlist')) return 'playlists';
  if (path.startsWith('/feed/you') || path.startsWith('/feed/library')) return 'you';
  return 'home';
}

/**
 * 展開パネルの開閉状態を DOM に同期する
 */
function setMenuExpanded(bar: HTMLElement | null, expanded: boolean): void {
  menuExpanded = expanded;
  if (!bar) return;

  bar.classList.toggle('is-expanded', menuExpanded);

  const drawer = bar.querySelector<HTMLElement>('.ytc-mpb-drawer');
  if (drawer) {
    drawer.setAttribute('aria-hidden', String(!menuExpanded));
  }

  const toggleBtn = bar.querySelector<HTMLButtonElement>('.ytc-mpb-toggle-btn');
  if (toggleBtn) {
    const labelText = menuExpanded ? '閉じる' : 'メニュー';
    toggleBtn.setAttribute('aria-expanded', String(menuExpanded));
    toggleBtn.setAttribute('aria-label', labelText);
    const labelEl = toggleBtn.querySelector<HTMLElement>('.ytc-mpb-label');
    if (labelEl) labelEl.textContent = labelText;
  }
}

/**
 * タブボタン要素を生成する
 */
function createTabButton(tab: PivotTabDef, bar: HTMLElement): HTMLButtonElement {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'ytc-mpb-btn';
  btn.dataset.tabKey = tab.key;
  btn.setAttribute('aria-label', tab.label);
  btn.innerHTML = `<span class="ytc-mpb-icon">${tab.iconSvg}</span><span class="ytc-mpb-label">${tab.label}</span>`;
  btn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    setMenuExpanded(bar, false);
    handleTabClick(tab);
  });
  return btn;
}

/**
 * タブクリック時の遷移・開閉処理
 */
function handleTabClick(tab: PivotTabDef): void {
  if (tab.key === 'settings') {
    openSettingsModal('general');
    return;
  }

  const settings = latestSettings;
  const updateSettings = latestUpdateSettings;
  if (!settings || !updateSettings) return;

  if (tab.key === 'music') {
    updateSettings({
      musicPlayer: {
        ...settings.musicPlayer,
        dockOpen: true,
      },
    });
    return;
  }

  if (settings.musicPlayer.dockOpen) {
    updateSettings({
      musicPlayer: {
        ...settings.musicPlayer,
        dockOpen: false,
      },
    });
  }

  if (tab.href && window.location.pathname !== tab.href) {
    window.location.href = tab.href;
  }
}

/**
 * バー外タップで展開パネルを自動的に閉じるリスナーを登録する
 */
function ensureOutsideClickListener(): void {
  if (outsideClickBound) return;
  outsideClickBound = true;

  document.addEventListener('click', (e) => {
    if (!menuExpanded) return;
    const bar = document.getElementById(PIVOT_BAR_ID);
    if (!bar) {
      menuExpanded = false;
      return;
    }
    const target = e.target as Node | null;
    if (target && !bar.contains(target)) {
      setMenuExpanded(bar, false);
    }
  });
}

/**
 * m.youtube.com 専用カスタム下部バーを適用する
 * 閉じた状態：ホーム / ショート / 再生リスト / ミュージック / メニュー開閉ボタン
 * 開いた状態（上段）：マイページ / KubeDeckの設定
 */
export function applyMobilePivotBar(
  settings: ExtensionSettings,
  updateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  const isMobileHost = window.location.hostname === 'm.youtube.com';
  if (!isMobileHost) {
    menuExpanded = false;
    delete document.documentElement.dataset.ytcMobilePivotBar;
    const existing = document.getElementById(PIVOT_BAR_ID);
    if (existing) existing.remove();
    return;
  }

  latestSettings = settings;
  latestUpdateSettings = updateSettings;
  document.documentElement.dataset.ytcMobilePivotBar = 'true';
  syncYouTubeThemeDataset();
  ensureThemeObserver();
  ensureOutsideClickListener();

  let bar = document.getElementById(PIVOT_BAR_ID);
  if (!bar) {
    bar = document.createElement('nav');
    bar.id = PIVOT_BAR_ID;
    bar.setAttribute('aria-label', 'KubeDeck モバイルナビゲーション');

    // 上段：開閉式サブメニュー（マイページ / KubeDeckの設定）
    const drawer = document.createElement('div');
    drawer.className = 'ytc-mpb-drawer';
    drawer.setAttribute('aria-hidden', 'true');

    const drawerClip = document.createElement('div');
    drawerClip.className = 'ytc-mpb-drawer-clip';

    const drawerInner = document.createElement('div');
    drawerInner.className = 'ytc-mpb-drawer-inner';
    for (const tab of DRAWER_TABS) {
      drawerInner.appendChild(createTabButton(tab, bar));
    }
    drawerClip.appendChild(drawerInner);
    drawer.appendChild(drawerClip);

    // 下段：常時表示メイン行（ホーム / ショート / 再生リスト / ミュージック / 開閉ボタン）
    const mainRow = document.createElement('div');
    mainRow.className = 'ytc-mpb-main-row';
    for (const tab of MAIN_TABS) {
      mainRow.appendChild(createTabButton(tab, bar));
    }

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'ytc-mpb-btn ytc-mpb-toggle-btn';
    toggleBtn.setAttribute('aria-expanded', 'false');
    toggleBtn.setAttribute('aria-label', 'メニュー');
    toggleBtn.innerHTML = `<span class="ytc-mpb-icon ytc-mpb-toggle-icon">${TOGGLE_PLUS_SVG}</span><span class="ytc-mpb-label">メニュー</span>`;
    toggleBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      setMenuExpanded(bar, !menuExpanded);
    });
    mainRow.appendChild(toggleBtn);

    bar.append(drawer, mainRow);
    document.body.appendChild(bar);
  }

  setMenuExpanded(bar, menuExpanded);

  const activeKey = resolveActiveTab(settings.musicPlayer.dockOpen);
  for (const btn of Array.from(bar.querySelectorAll<HTMLButtonElement>('.ytc-mpb-btn'))) {
    if (btn.classList.contains('ytc-mpb-toggle-btn')) continue;
    btn.classList.toggle('is-active', btn.dataset.tabKey === activeKey);
  }
}
