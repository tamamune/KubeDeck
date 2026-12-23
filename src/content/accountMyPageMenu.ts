import { loadSubscribedChannels } from './subscriptionsFetcher';

const ACCOUNT_MYPAGE_BTN_CLASS = 'ytc-account-mypage-btn';
const ACCOUNT_SUBS_BTN_CLASS = 'ytc-account-subs-btn';
const ACCOUNT_OTHER_BTN_CLASS = 'ytc-account-other-btn';
const ACCOUNT_MYPAGE_BTN_OPEN_CLASS = 'ytc-account-mypage-btn-open';
const ACCOUNT_MYPAGE_POPUP_ID = 'ytc-account-mypage-popup';

const OTHER_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M6 10c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm12 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm-6 0c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>
  </svg>
`;

const LINK_ITEM_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="9"/>
    <path d="M12 8v8M8 12h8"/>
  </svg>
`;

const MYPAGE_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3.5c1.93 0 3.5 1.57 3.5 3.5S13.93 12.5 12 12.5 8.5 10.93 8.5 9 10.07 5.5 12 5.5zm0 14.5c-2.67 0-5.02-1.37-6.4-3.44.03-2.12 4.27-3.28 6.4-3.28 2.12 0 6.37 1.16 6.4 3.28-1.38 2.07-3.73 3.44-6.4 3.44z"/>
  </svg>
`;

const CHEVRON_RIGHT_SVG = `
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
    <path d="M9.4 18L8 16.6l4.6-4.6L8 7.4 9.4 6l6 6-6 6z"/>
  </svg>
`;

const CHANNEL_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M21 3H3c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H3V5h18v14zm-9-7c1.66 0 3-1.34 3-3s-1.34-3-3-3-3 1.34-3 3 1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V18h14v-.5c0-2.33-4.67-3.5-7-3.5z"/>
  </svg>
`;

const HISTORY_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M13 3a9 9 0 0 0-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42A8.954 8.954 0 0 0 13 21a9 9 0 0 0 0-18zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z"/>
  </svg>
`;

const PLAYLIST_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M22 7H2v1h20V7zm-9 5H2v-1h11v1zm0 4H2v-1h11v1zm2 3v-8l7 4-7 4z"/>
  </svg>
`;

const WATCH_LATER_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M12 2a10 10 0 1 0 10 10A10 10 0 0 0 12 2zm0 18a8 8 0 1 1 8-8 8 8 0 0 1-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67V7z"/>
  </svg>
`;

const LIKED_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M18.77 11h-4.23l1.52-4.94C16.38 5.03 15.54 4 14.38 4c-.58 0-1.14.24-1.52.65L7 11H3v10h4h1h9.43c1.06 0 1.98-.67 2.19-1.61l1.34-6C21.23 12.15 20.18 11 18.77 11zM7 20H4v-8h3v8zm12.98-6.83l-1.34 6c-.1.45-.56.83-1.21.83H8v-8.61l5.6-6.06c.19-.21.48-.33.78-.33.49 0 .84.42.73.84L13.48 11l-.31 1h5.6c.41 0 .76.17.98.45.21.27.29.62.23.72z"/>
  </svg>
`;

const YOUR_VIDEOS_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M10 8l6 4-6 4V8zm11-5v18H3V3h18zm-1 1H4v16h16V4z"/>
  </svg>
`;

const DOWNLOADS_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M17 18v1H6v-1h11zm-.5-6.6-.7-.7-3.8 3.7V4h-1v10.4l-3.8-3.8-.7.7 5 5 5-4.9z"/>
  </svg>
`;

const SUBSCRIPTIONS_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M20 8H4V6h16v2zm-2-6H6v2h12V2zm4 10v8c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2v-8c0-1.1.9-2 2-2h16c1.1 0 2 .9 2 2zm-6 4l-6-3.27v6.53L16 16z"/>
  </svg>
`;

const ALL_CHANNELS_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M4 6h16v2H4zm0 5h16v2H4zm0 5h10v2H4zm13 1l4 2.5L17 22v-5z"/>
  </svg>
`;

export interface MyPageMenuItem {
  label: string;
  href: string;
  iconSvg: string;
  external?: boolean;
}

let activePopup: HTMLElement | null = null;
let activeTriggerBtn: HTMLElement | null = null;
let globalListenersAttached = false;

/**
 * 指定要素が現在画面上に表示されているかどうかを判定する
 */
function isElementVisible(el: HTMLElement | null): boolean {
  if (!el || !el.isConnected) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

/**
 * 右上アカウントメニューの ytd-multi-page-menu-renderer を検出する
 * （通知メニューなど別のマルチページメニューには干渉しない）
 */
function findAccountMenuRenderer(): HTMLElement | null {
  const menus = document.querySelectorAll<HTMLElement>('ytd-multi-page-menu-renderer');
  for (const menu of menus) {
    if (menu.querySelector('ytd-active-account-header-renderer')) {
      return menu;
    }
  }
  return null;
}

/**
 * マイページの各メニュー項目リンクを現在の画面情報から解決する
 */
function resolveMyPageItems(accountMenu: HTMLElement): MyPageMenuItem[] {
  const headerChannelLink = accountMenu.querySelector<HTMLAnchorElement>(
    'ytd-active-account-header-renderer a[href*="/@"], ytd-active-account-header-renderer a[href*="/channel/"]',
  );
  const channelHref = headerChannelLink?.getAttribute('href') || '/feed/you';

  const studioLink =
    document.querySelector<HTMLAnchorElement>(
      'ytd-guide-renderer a[href*="studio.youtube.com/channel/"][href*="/videos"]',
    ) ??
    document.querySelector<HTMLAnchorElement>('ytd-guide-renderer a[href*="studio.youtube.com"]');
  const yourVideosHref = studioLink?.getAttribute('href') || 'https://studio.youtube.com/';

  return [
    { label: 'チャンネル', href: channelHref, iconSvg: CHANNEL_ICON_SVG },
    { label: '履歴', href: '/feed/history', iconSvg: HISTORY_ICON_SVG },
    { label: '再生リスト', href: '/feed/playlists', iconSvg: PLAYLIST_ICON_SVG },
    { label: '後で見る', href: '/playlist?list=WL', iconSvg: WATCH_LATER_ICON_SVG },
    { label: '高く評価した動画', href: '/playlist?list=LL', iconSvg: LIKED_ICON_SVG },
    {
      label: '作成した動画',
      href: yourVideosHref,
      iconSvg: YOUR_VIDEOS_ICON_SVG,
      external: true,
    },
    { label: 'オフライン', href: '/feed/downloads', iconSvg: DOWNLOADS_ICON_SVG },
  ];
}

/**
 * 親のアカウントドロップダウン（tp-yt-iron-dropdown）を閉じる
 */
function closeParentAccountDropdown(origin: HTMLElement | null): void {
  const dropdown = origin?.closest<HTMLElement & { opened?: boolean }>('tp-yt-iron-dropdown');
  if (!dropdown) return;
  if (typeof dropdown.opened === 'boolean') {
    dropdown.opened = false;
  } else {
    dropdown.removeAttribute('opened');
    dropdown.style.display = 'none';
  }
}

/**
 * マイページポップアップメニューを閉じる
 */
export function closeAccountMyPageMenu(): void {
  if (activePopup) {
    activePopup.remove();
    activePopup = null;
  }
  if (activeTriggerBtn) {
    activeTriggerBtn.classList.remove(ACCOUNT_MYPAGE_BTN_OPEN_CLASS);
    activeTriggerBtn.setAttribute('aria-expanded', 'false');
    activeTriggerBtn = null;
  }
}

/**
 * ポップアップをアカウントメニューの左隣（スペース不足時は画面内）に配置する
 */
function positionPopup(
  popup: HTMLElement,
  triggerBtn: HTMLElement,
  accountMenu: HTMLElement,
): void {
  const btnRect = triggerBtn.getBoundingClientRect();
  const menuRect = accountMenu.getBoundingClientRect();
  const popupRect = popup.getBoundingClientRect();
  const margin = 12;
  const gap = 8;

  let left = menuRect.left - popupRect.width - gap;
  if (left < margin) {
    left = Math.max(margin, btnRect.left - gap);
  }

  let top = btnRect.top - 12;
  const maxTop = window.innerHeight - popupRect.height - margin;
  top = Math.max(margin, Math.min(top, maxTop));

  popup.style.left = `${Math.round(left)}px`;
  popup.style.top = `${Math.round(top)}px`;
}

/**
 * ポップアップ外クリック・Escape・リサイズでメニューを閉じるイベントを1回だけ登録する
 */
function ensureGlobalListeners(): void {
  if (globalListenersAttached) return;
  globalListenersAttached = true;

  document.addEventListener(
    'mousedown',
    (e) => {
      if (!activePopup) return;
      const target = e.target as Node | null;
      if (!target) return;
      if (activePopup.contains(target) || activeTriggerBtn?.contains(target)) {
        return;
      }
      closeAccountMyPageMenu();
    },
    true,
  );

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && activePopup) {
        closeAccountMyPageMenu();
      }
    },
    true,
  );

  window.addEventListener('resize', () => {
    if (activePopup) {
      closeAccountMyPageMenu();
    }
  });
}

/**
 * マイページポップアップメニューを開く
 */
function openPopup(triggerBtn: HTMLElement, accountMenu: HTMLElement): void {
  closeAccountMyPageMenu();
  ensureGlobalListeners();

  const popup = document.createElement('div');
  popup.id = ACCOUNT_MYPAGE_POPUP_ID;
  popup.setAttribute('role', 'menu');
  popup.setAttribute('aria-label', 'マイページ');

  const headerLink = document.createElement('a');
  headerLink.className = 'ytc-account-mypage-header';
  headerLink.href = '/feed/you';
  headerLink.textContent = 'マイページ';
  headerLink.addEventListener('click', () => {
    const origin = activeTriggerBtn;
    closeAccountMyPageMenu();
    closeParentAccountDropdown(origin);
  });
  popup.appendChild(headerLink);

  const list = document.createElement('div');
  list.className = 'ytc-account-mypage-list';

  for (const item of resolveMyPageItems(accountMenu)) {
    const link = document.createElement('a');
    link.className = 'ytc-account-mypage-item';
    link.href = item.href;
    link.setAttribute('role', 'menuitem');
    if (item.external) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    link.innerHTML = `
      <span class="ytc-account-mypage-item-icon">${item.iconSvg}</span>
      <span class="ytc-account-mypage-item-label">${item.label}</span>
    `;
    link.addEventListener('click', () => {
      const origin = activeTriggerBtn;
      closeAccountMyPageMenu();
      closeParentAccountDropdown(origin);
    });
    list.appendChild(link);
  }

  popup.appendChild(list);
  document.body.appendChild(popup);

  activePopup = popup;
  activeTriggerBtn = triggerBtn;
  triggerBtn.classList.add(ACCOUNT_MYPAGE_BTN_OPEN_CLASS);
  triggerBtn.setAttribute('aria-expanded', 'true');

  positionPopup(popup, triggerBtn, accountMenu);
}

/**
 * 登録チャンネルポップアップメニューを開く
 */
function openSubscriptionsPopup(triggerBtn: HTMLElement, accountMenu: HTMLElement): void {
  closeAccountMyPageMenu();
  ensureGlobalListeners();

  const popup = document.createElement('div');
  popup.id = ACCOUNT_MYPAGE_POPUP_ID;
  popup.setAttribute('role', 'menu');
  popup.setAttribute('aria-label', '登録チャンネル');

  const headerLink = document.createElement('a');
  headerLink.className = 'ytc-account-mypage-header';
  headerLink.href = '/feed/subscriptions';
  headerLink.textContent = '登録チャンネル';
  headerLink.addEventListener('click', () => {
    const origin = activeTriggerBtn;
    closeAccountMyPageMenu();
    closeParentAccountDropdown(origin);
  });
  popup.appendChild(headerLink);

  const allChannelsLink = document.createElement('a');
  allChannelsLink.className = 'ytc-account-mypage-item';
  allChannelsLink.href = '/feed/channels';
  allChannelsLink.setAttribute('role', 'menuitem');
  allChannelsLink.innerHTML = `
    <span class="ytc-account-mypage-item-icon">${ALL_CHANNELS_ICON_SVG}</span>
    <span class="ytc-account-mypage-item-label">すべての登録チャンネル</span>
  `;
  allChannelsLink.addEventListener('click', () => {
    const origin = activeTriggerBtn;
    closeAccountMyPageMenu();
    closeParentAccountDropdown(origin);
  });
  popup.appendChild(allChannelsLink);

  const divider = document.createElement('div');
  divider.className = 'ytc-account-mypage-divider';
  popup.appendChild(divider);

  const listContainer = document.createElement('div');
  listContainer.className = 'ytc-account-subs-list';

  const statusEl = document.createElement('div');
  statusEl.className = 'ytc-account-subs-status';
  statusEl.textContent = '登録チャンネルを読み込み中...';
  listContainer.appendChild(statusEl);
  popup.appendChild(listContainer);

  document.body.appendChild(popup);
  activePopup = popup;
  activeTriggerBtn = triggerBtn;
  triggerBtn.classList.add(ACCOUNT_MYPAGE_BTN_OPEN_CLASS);
  triggerBtn.setAttribute('aria-expanded', 'true');
  positionPopup(popup, triggerBtn, accountMenu);

  void loadSubscribedChannels()
    .then((channels) => {
      if (activePopup !== popup || !popup.isConnected) return;
      listContainer.innerHTML = '';

      if (channels.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'ytc-account-subs-status';
        empty.textContent = '登録チャンネルは見つかりませんでした。';
        listContainer.appendChild(empty);
      } else {
        for (const ch of channels) {
          const link = document.createElement('a');
          link.className = 'ytc-account-mypage-item';
          link.href = ch.href;
          link.setAttribute('role', 'menuitem');

          const iconWrap = document.createElement('span');
          iconWrap.className = 'ytc-account-mypage-item-icon';
          if (ch.avatarUrl) {
            const img = document.createElement('img');
            img.className = 'ytc-account-subs-avatar';
            img.src = ch.avatarUrl;
            img.alt = '';
            img.loading = 'lazy';
            iconWrap.appendChild(img);
          } else {
            const fallback = document.createElement('span');
            fallback.className = 'ytc-account-subs-avatar-fallback';
            fallback.textContent = ch.title.slice(0, 1).toUpperCase();
            iconWrap.appendChild(fallback);
          }

          const label = document.createElement('span');
          label.className = 'ytc-account-mypage-item-label';
          label.textContent = ch.title;

          link.append(iconWrap, label);
          link.addEventListener('click', () => {
            const origin = activeTriggerBtn;
            closeAccountMyPageMenu();
            closeParentAccountDropdown(origin);
          });
          listContainer.appendChild(link);
        }
      }

      positionPopup(popup, triggerBtn, accountMenu);
    })
    .catch((err: unknown) => {
      if (activePopup !== popup || !popup.isConnected) return;
      listContainer.innerHTML = '';
      const errorEl = document.createElement('div');
      errorEl.className = 'ytc-account-subs-status';
      errorEl.textContent =
        err instanceof Error ? err.message : '登録チャンネルの読み込みに失敗しました。';
      listContainer.appendChild(errorEl);
      positionPopup(popup, triggerBtn, accountMenu);
    });
}

/**
 * YouTube サイドバー項目から SVG アイコンを抽出する（未取得時は汎用アイコンを返す）
 */
function extractGuideEntryIconSvg(anchor: HTMLAnchorElement): string {
  const entry = anchor.closest('ytd-guide-entry-renderer') ?? anchor;
  const svg = entry.querySelector<SVGElement>('yt-icon svg, svg');
  if (!svg) return LINK_ITEM_ICON_SVG;

  const clone = svg.cloneNode(true) as SVGElement;
  clone.removeAttribute('style');
  clone.setAttribute('width', '20');
  clone.setAttribute('height', '20');
  clone.setAttribute('aria-hidden', 'true');
  return clone.outerHTML;
}

/**
 * 指定コンテナ内の「その他」子項目リンクを重複・見出し・トグルを除いて収集する
 */
function collectOtherItemsFromContainer(
  container: ParentNode,
  items: MyPageMenuItem[],
  seenHrefs: Set<string>,
): void {
  container.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => {
    // ミニガイド自身・折りたたみ見出し自身・展開/折りたたみトグル・独自登録チャンネル欄は除外
    if (
      a.closest('ytd-mini-guide-entry-renderer') ||
      a.closest('#header-entry') ||
      a.closest('#expander-item, #collapser-item') ||
      a.closest('#ytc-sidebar-subs-section')
    ) {
      return;
    }

    const href = a.getAttribute('href')?.trim() || '';
    if (!href || href === '#' || href.toLowerCase().startsWith('javascript:') || seenHrefs.has(href)) {
      return;
    }

    const label = (
      a.querySelector('.title')?.textContent ??
      a.getAttribute('title') ??
      a.textContent ??
      ''
    ).trim();
    if (!label || /^(?:その他|More|もっと見る|Show more|一部を表示|Show fewer|一部のみ表示)$/i.test(label)) {
      return;
    }

    seenHrefs.add(href);
    const isExternal = /^https?:\/\//i.test(href) && !/^https?:\/\/www\.youtube\.com\//i.test(href);
    items.push({
      label,
      href,
      iconSvg: extractGuideEntryIconSvg(a),
      external: isExternal,
    });
  });
}

/**
 * サイドバーの「その他」セクションから項目一覧を収集する（未取得時はフォールバック）
 */
export function resolveOtherItems(): MyPageMenuItem[] {
  const items: MyPageMenuItem[] = [];
  const seenHrefs = new Set<string>();

  // 1. 展開サイドバーで非表示化済みの「その他」セクションから子項目を収集（ミニガイドは対象外）
  document
    .querySelectorAll<HTMLElement>('ytd-guide-renderer [data-ytc-hidden-other="true"]')
    .forEach((container) => {
      collectOtherItemsFromContainer(container, items, seenHrefs);
    });

  // 2. 未取得時は見出し名から展開サイドバーの該当セクションを検索して収集
  if (items.length === 0) {
    document
      .querySelectorAll<HTMLElement>('ytd-guide-renderer #sections > ytd-guide-section-renderer')
      .forEach((section) => {
        const title = (section.querySelector('#guide-section-title')?.textContent ?? '').trim();
        if (/^(?:その他|More|探索|Explore|YouTube の他のサービス|More from YouTube)$/i.test(title)) {
          collectOtherItemsFromContainer(section, items, seenHrefs);
        }
      });
  }

  if (items.length > 0) return items;

  // 3. 展開サイドバーが未描画などの場合のフォールバック項目一覧
  return [
    { label: '急上昇', href: '/feed/trending', iconSvg: LINK_ITEM_ICON_SVG },
    { label: '音楽', href: '/channel/UC-9-kyTW8ZkZNDHQJ6FgpwQ', iconSvg: LINK_ITEM_ICON_SVG },
    { label: '映画', href: '/feed/storefront', iconSvg: LINK_ITEM_ICON_SVG },
    { label: 'ライブ', href: '/channel/UC4R8DWoMoI7CAwX8_LjQHig', iconSvg: LINK_ITEM_ICON_SVG },
    { label: 'ゲーム', href: '/gaming', iconSvg: LINK_ITEM_ICON_SVG },
    { label: 'ニュース', href: '/channel/UCYfdidRxbB8Qhf0Nx7ioOYw', iconSvg: LINK_ITEM_ICON_SVG },
    { label: 'スポーツ', href: '/channel/UCEgdi0XIXXZ-qJOFPf4JSKw', iconSvg: LINK_ITEM_ICON_SVG },
    { label: 'ポッドキャスト', href: '/podcasts', iconSvg: LINK_ITEM_ICON_SVG },
    { label: 'YouTube Premium', href: '/premium', iconSvg: LINK_ITEM_ICON_SVG },
    { label: 'YouTube Studio', href: 'https://studio.youtube.com/', iconSvg: LINK_ITEM_ICON_SVG, external: true },
    { label: 'YouTube Music', href: 'https://music.youtube.com/', iconSvg: LINK_ITEM_ICON_SVG, external: true },
    { label: 'YouTube Kids', href: 'https://www.youtubekids.com/', iconSvg: LINK_ITEM_ICON_SVG, external: true },
  ];
}

/**
 * 「その他」ポップアップメニューを開く
 */
function openOtherPopup(triggerBtn: HTMLElement, accountMenu: HTMLElement): void {
  closeAccountMyPageMenu();
  ensureGlobalListeners();

  const popup = document.createElement('div');
  popup.id = ACCOUNT_MYPAGE_POPUP_ID;
  popup.setAttribute('role', 'menu');
  popup.setAttribute('aria-label', 'その他');

  const header = document.createElement('div');
  header.className = 'ytc-account-mypage-header';
  header.textContent = 'その他';
  popup.appendChild(header);

  const list = document.createElement('div');
  list.className = 'ytc-account-mypage-list';

  for (const item of resolveOtherItems()) {
    const link = document.createElement('a');
    link.className = 'ytc-account-mypage-item';
    link.href = item.href;
    link.setAttribute('role', 'menuitem');
    if (item.external) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    const iconSpan = document.createElement('span');
    iconSpan.className = 'ytc-account-mypage-item-icon';
    iconSpan.innerHTML = item.iconSvg;
    const labelSpan = document.createElement('span');
    labelSpan.className = 'ytc-account-mypage-item-label';
    labelSpan.textContent = item.label;
    link.append(iconSpan, labelSpan);
    link.addEventListener('click', () => {
      const origin = activeTriggerBtn;
      closeAccountMyPageMenu();
      closeParentAccountDropdown(origin);
    });
    list.appendChild(link);
  }

  popup.appendChild(list);
  document.body.appendChild(popup);

  activePopup = popup;
  activeTriggerBtn = triggerBtn;
  triggerBtn.classList.add(ACCOUNT_MYPAGE_BTN_OPEN_CLASS);
  triggerBtn.setAttribute('aria-expanded', 'true');

  positionPopup(popup, triggerBtn, accountMenu);
}

/**
 * アカウントメニューの「Google アカウント」の直上に「マイページ」「登録チャンネル」「その他」ボタンを挿入する
 */
export function applyAccountMyPageMenu(): void {
  const accountMenu = findAccountMenuRenderer();
  if (!accountMenu) {
    if (activePopup) {
      closeAccountMyPageMenu();
    }
    return;
  }

  // アカウントメニュー自体が閉じて非表示になった場合はポップアップも閉じる
  if (activePopup && !isElementVisible(accountMenu)) {
    closeAccountMyPageMenu();
  }

  // 「Google アカウント」リンクの親コンテナを優先的に探し、なければ先頭セクションの #items を使う
  const googleAccountLink = accountMenu.querySelector<HTMLElement>(
    'ytd-compact-link-renderer a[href*="myaccount.google.com"]',
  );
  const googleAccountItem = googleAccountLink?.closest<HTMLElement>('ytd-compact-link-renderer');
  const firstSectionItems = accountMenu.querySelector<HTMLElement>(
    '#sections yt-multi-page-menu-section-renderer #items',
  );

  const container = googleAccountItem?.parentElement ?? firstSectionItems;
  if (!container) return;

  // 1. 「マイページ」ボタン（未挿入時のみ追加）
  let myPageBtn = accountMenu.querySelector<HTMLButtonElement>(`.${ACCOUNT_MYPAGE_BTN_CLASS}`);
  if (!myPageBtn) {
    myPageBtn = document.createElement('button');
    myPageBtn.type = 'button';
    myPageBtn.className = ACCOUNT_MYPAGE_BTN_CLASS;
    myPageBtn.setAttribute('aria-haspopup', 'menu');
    myPageBtn.setAttribute('aria-expanded', 'false');
    myPageBtn.innerHTML = `
      <span class="ytc-account-mypage-btn-icon">${MYPAGE_ICON_SVG}</span>
      <span class="ytc-account-mypage-btn-label">マイページ</span>
      <span class="ytc-account-mypage-btn-chevron">${CHEVRON_RIGHT_SVG}</span>
    `;

    const trigger = myPageBtn;
    myPageBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (activePopup && activeTriggerBtn === trigger) {
        closeAccountMyPageMenu();
      } else {
        openPopup(trigger, accountMenu);
      }
    });

    if (googleAccountItem) {
      container.insertBefore(myPageBtn, googleAccountItem);
    } else {
      container.insertBefore(myPageBtn, container.firstChild);
    }
  }

  // 2. 「登録チャンネル」ボタン（「マイページ」直下に未挿入時のみ追加）
  let subsBtn = accountMenu.querySelector<HTMLButtonElement>(`.${ACCOUNT_SUBS_BTN_CLASS}`);
  if (!subsBtn) {
    subsBtn = document.createElement('button');
    subsBtn.type = 'button';
    subsBtn.className = ACCOUNT_SUBS_BTN_CLASS;
    subsBtn.setAttribute('aria-haspopup', 'menu');
    subsBtn.setAttribute('aria-expanded', 'false');
    subsBtn.innerHTML = `
      <span class="ytc-account-mypage-btn-icon">${SUBSCRIPTIONS_ICON_SVG}</span>
      <span class="ytc-account-mypage-btn-label">登録チャンネル</span>
      <span class="ytc-account-mypage-btn-chevron">${CHEVRON_RIGHT_SVG}</span>
    `;

    const trigger = subsBtn;
    subsBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (activePopup && activeTriggerBtn === trigger) {
        closeAccountMyPageMenu();
      } else {
        openSubscriptionsPopup(trigger, accountMenu);
      }
    });

    myPageBtn.insertAdjacentElement('afterend', subsBtn);
  }

  // 3. 「その他」ボタン（「登録チャンネル」直下に未挿入時のみ追加）
  if (!accountMenu.querySelector(`.${ACCOUNT_OTHER_BTN_CLASS}`)) {
    const otherBtn = document.createElement('button');
    otherBtn.type = 'button';
    otherBtn.className = ACCOUNT_OTHER_BTN_CLASS;
    otherBtn.setAttribute('aria-haspopup', 'menu');
    otherBtn.setAttribute('aria-expanded', 'false');
    otherBtn.innerHTML = `
      <span class="ytc-account-mypage-btn-icon">${OTHER_ICON_SVG}</span>
      <span class="ytc-account-mypage-btn-label">その他</span>
      <span class="ytc-account-mypage-btn-chevron">${CHEVRON_RIGHT_SVG}</span>
    `;

    otherBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (activePopup && activeTriggerBtn === otherBtn) {
        closeAccountMyPageMenu();
      } else {
        openOtherPopup(otherBtn, accountMenu);
      }
    });

    subsBtn.insertAdjacentElement('afterend', otherBtn);
  }
}
