/**
 * dataset の値が異なる場合のみ更新する（MutationObserver の不要な再発火を防止）
 */
function setDatasetIfChanged(el: HTMLElement, key: string, value: string): void {
  if (el.dataset[key] !== value) {
    el.dataset[key] = value;
  }
}

/**
 * CSS カスタムプロパティの値が異なる場合のみ更新する
 */
function setCssVarIfChanged(el: HTMLElement, name: string, value: string | null): void {
  const current = el.style.getPropertyValue(name);
  if (value === null) {
    if (current !== '') {
      el.style.removeProperty(name);
    }
    return;
  }
  if (current !== value) {
    el.style.setProperty(name, value);
  }
}

/**
 * 数値を指定範囲内にクランプする
 */
function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

let lastMiniGeomItems: HTMLElement | null = null;
let lastMiniGeomKey = '';

/**
 * ミニサイドバー標準エントリのアイコン中心・幅・ラベル表示状態に合わせて
 * KubeDeck 独自ボタン（再生リスト／設定）の位置・サイズ・表示モードを同期する
 */
function syncMiniSidebarGeometry(miniItems: HTMLElement): void {
  const itemsRect = miniItems.getBoundingClientRect();
  if (itemsRect.width <= 0 || itemsRect.height <= 0) return;

  const iconOnlyState = miniItems.dataset.ytcMiniIconOnly ?? '';
  const geomKey = `${window.innerWidth}:${Math.round(itemsRect.width)}:${miniItems.childElementCount}:${iconOnlyState}`;
  if (iconOnlyState !== '' && miniItems === lastMiniGeomItems && geomKey === lastMiniGeomKey) {
    return;
  }

  const isVisibleEntry = (entry: HTMLElement): boolean => {
    if (entry.dataset.ytcHiddenMypage === 'true' || entry.dataset.ytcHiddenOther === 'true') {
      return false;
    }
    const style = window.getComputedStyle(entry);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    const rect = entry.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };

  // 基準となる可視の標準エントリ（「ホーム」を優先）を取得する
  const homeEntry = miniItems.querySelector<HTMLElement>(
    ':scope > ytd-mini-guide-entry-renderer[data-ytc-mini-item="home"]',
  );
  let refEntry: HTMLElement | null =
    homeEntry && isVisibleEntry(homeEntry) ? homeEntry : null;

  if (!refEntry) {
    const entries = Array.from(
      miniItems.querySelectorAll<HTMLElement>(':scope > ytd-mini-guide-entry-renderer'),
    );
    refEntry = entries.find((entry) => isVisibleEntry(entry)) ?? null;
  }

  if (!refEntry) return;

  // ラベルが視覚的に表示されているか判定する（YouTube新UIのアイコンのみモード検知）
  const labelEl = refEntry.querySelector<HTMLElement>('.title, yt-formatted-string');
  let hasVisibleLabel = false;
  if (labelEl) {
    const labelText = (labelEl.textContent ?? '').trim();
    if (labelText.length > 0) {
      const labelStyle = window.getComputedStyle(labelEl);
      const labelRect = labelEl.getBoundingClientRect();
      hasVisibleLabel =
        labelStyle.display !== 'none' &&
        labelStyle.visibility !== 'hidden' &&
        labelStyle.opacity !== '0' &&
        labelRect.width > 2 &&
        labelRect.height > 2;
    }
  }

  const iconOnly = !hasVisibleLabel;
  setDatasetIfChanged(miniItems, 'ytcMiniIconOnly', iconOnly ? 'true' : 'false');

  // 基準アイコンの中心 X 座標を計測する
  const iconEl = refEntry.querySelector<HTMLElement>('yt-icon, svg');
  const refRect = refEntry.getBoundingClientRect();
  const iconRect = iconEl ? iconEl.getBoundingClientRect() : null;
  const refCenterX =
    iconRect && iconRect.width > 0
      ? iconRect.left + iconRect.width / 2
      : refRect.left + refRect.width / 2;

  let targetWidth: number;
  if (iconOnly) {
    const innerBtn = refEntry.querySelector<HTMLElement>('a, button, #endpoint');
    const baseRect =
      innerBtn && innerBtn.getBoundingClientRect().width > 0
        ? innerBtn.getBoundingClientRect()
        : refRect;
    const centerFromLeft = refCenterX - itemsRect.left;
    const maxWidthFromCenter = Math.max(40, Math.floor(centerFromLeft * 2));
    targetWidth = Math.min(
      clamp(Math.round(baseRect.width), 40, 56),
      maxWidthFromCenter,
    );
    const targetHeight = clamp(Math.round(baseRect.height), 40, 56);
    setCssVarIfChanged(miniItems, '--ytc-mini-btn-height', `${targetHeight}px`);
  } else {
    targetWidth = Math.round(refRect.width) || 64;
    setCssVarIfChanged(miniItems, '--ytc-mini-btn-height', null);
  }

  const offsetLeft = Math.max(0, Math.round(refCenterX - itemsRect.left - targetWidth / 2));
  setCssVarIfChanged(miniItems, '--ytc-mini-btn-width', `${targetWidth}px`);
  setCssVarIfChanged(miniItems, '--ytc-mini-btn-offset-x', `${offsetLeft}px`);

  lastMiniGeomItems = miniItems;
  lastMiniGeomKey = `${window.innerWidth}:${Math.round(itemsRect.width)}:${miniItems.childElementCount}:${miniItems.dataset.ytcMiniIconOnly ?? ''}`;
}

/**
 * 左サイドバーのカスタマイズを適用する
 * - 「マイページ」エントリを非表示にする（DOMは削除せずPolymerとの整合性を保つ）
 * - 「登録チャンネル」はボタンのみ残し、標準遷移を止めて将来の独自機能用イベントを発火する
 */
export function applySidebarCustomizations(): void {
  // 1. ミニサイドバーの各エントリを判定・分類し、非表示制御および位置同期を行う
  const miniItems = document.querySelector<HTMLElement>('ytd-mini-guide-renderer #items');
  if (miniItems) {
    for (const child of Array.from(miniItems.children) as HTMLElement[]) {
      if (
        child.classList.contains('ytc-mini-sidebar-playlists-entry') ||
        child.classList.contains('ytc-mini-sidebar-subs-entry') ||
        child.classList.contains('ytc-mini-sidebar-music-entry') ||
        child.classList.contains('ytc-mini-sidebar-trends-entry') ||
        child.classList.contains('ytc-mini-sidebar-settings-entry')
      ) {
        continue;
      }

      const link = child.querySelector<HTMLAnchorElement>('a[href]');
      const href = link?.getAttribute('href') ?? '';
      const rawTitle =
        link?.getAttribute('title') ||
        child.getAttribute('title') ||
        '';
      const rawAria =
        link?.getAttribute('aria-label') ||
        child.querySelector('button, #endpoint')?.getAttribute('aria-label') ||
        child.getAttribute('aria-label') ||
        '';
      const rawText = (
        child.querySelector('.title, yt-formatted-string')?.textContent ??
        child.textContent ??
        ''
      ).trim();

      const matchesLabel = (pattern: RegExp): boolean =>
        pattern.test(rawTitle.trim()) ||
        pattern.test(rawAria.trim()) ||
        pattern.test(rawText);

      // マイページ → 非表示
      if (href === '/feed/you' || matchesLabel(/^(?:マイページ|You)$/i)) {
        setDatasetIfChanged(child, 'ytcHiddenMypage', 'true');
        continue;
      }

      // その他（…） → 非表示
      if (matchesLabel(/^(?:その他|More)$/i)) {
        setDatasetIfChanged(child, 'ytcHiddenOther', 'true');
        continue;
      }

      // ホーム
      if (href === '/' || matchesLabel(/^(?:ホーム|Home)$/i)) {
        setDatasetIfChanged(child, 'ytcMiniItem', 'home');
        continue;
      }

      // ショート
      if (href.startsWith('/shorts') || matchesLabel(/^(?:ショート|Shorts)$/i)) {
        setDatasetIfChanged(child, 'ytcMiniItem', 'shorts');
        continue;
      }

      // 登録チャンネル（標準要素はホバーポップアップを抑止するため非表示にし、独自ボタンへ置換）
      if (href === '/feed/subscriptions' || matchesLabel(/^(?:登録チャンネル|Subscriptions)$/i)) {
        setDatasetIfChanged(child, 'ytcHiddenNativeSubs', 'true');
      }
    }

    syncMiniSidebarGeometry(miniItems);
  }

  // 2. 展開サイドバーの「マイページ」を非表示にする
  document
    .querySelectorAll<HTMLAnchorElement>('ytd-guide-renderer a[href="/feed/you"]')
    .forEach((link) => {
      const collapsible = link.closest<HTMLElement>('ytd-guide-collapsible-section-entry-renderer');
      const target = collapsible ?? link.closest<HTMLElement>('ytd-guide-entry-renderer');
      if (target) {
        setDatasetIfChanged(target, 'ytcHiddenMypage', 'true');
      }
    });

  // 3. 左サイドバーの標準「登録チャンネル」を処理する
  // - 展開サイドバー：YouTube標準要素は丸ごと非表示にし、KubeDeck独自の「登録チャンネル＋フォルダツリー」へ完全置換する
  // - ミニサイドバー：標準ボタンのクリックを横取りして動画フィードを開く
  document
    .querySelectorAll<HTMLElement>('ytd-guide-renderer ytd-guide-entry-renderer')
    .forEach((entry) => {
      if (entry.closest('#ytc-sidebar-subs-section')) return;
      const link = entry.querySelector<HTMLAnchorElement>('a[href="/feed/subscriptions"]');
      if (!link) return;
      const collapsible = entry.closest<HTMLElement>('ytd-guide-collapsible-section-entry-renderer');
      if (collapsible) {
        setDatasetIfChanged(collapsible, 'ytcHiddenNativeSubs', 'true');
      } else {
        setDatasetIfChanged(entry, 'ytcHiddenNativeSubs', 'true');
      }
    });

  // 4. 展開サイドバーの「その他」セクションを非表示にする（アカウントメニューへ移動済み）
  document
    .querySelectorAll<HTMLElement>(
      'ytd-guide-renderer ytd-guide-collapsible-section-entry-renderer, ytd-guide-renderer #sections > ytd-guide-section-renderer:first-of-type > #items > ytd-guide-entry-renderer',
    )
    .forEach((el) => {
      if (el.closest('#ytc-sidebar-subs-section')) return;
      if (el.dataset.ytcHiddenNativeSubs === 'true' || el.dataset.ytcHiddenMypage === 'true') return;
      const header =
        el.tagName.toLowerCase() === 'ytd-guide-collapsible-section-entry-renderer'
          ? el.querySelector<HTMLElement>('#header-entry, ytd-guide-entry-renderer')
          : el;
      const label = (header?.querySelector('.title')?.textContent ?? header?.textContent ?? '').trim();
      if (/^(?:その他|More)$/i.test(label)) {
        setDatasetIfChanged(el, 'ytcHiddenOther', 'true');
      }
    });
}

/**
 * ヘッダー右上の「＋ 作成」ボタンに識別属性を付与し、設定に応じて非表示にする
 */
export function applyHeaderCustomizations(hideCreateButton: boolean): void {
  document.documentElement.dataset.ytcHideCreateBtn = hideCreateButton ? 'true' : 'false';

  const buttonsContainer = document.querySelector<HTMLElement>('ytd-masthead #buttons');
  if (!buttonsContainer) return;

  for (const child of Array.from(buttonsContainer.children) as HTMLElement[]) {
    // 通知ベル・アカウントボタンは除外する
    if (
      child.tagName.toLowerCase() === 'ytd-notification-topbar-button-renderer' ||
      child.id === 'avatar-btn' ||
      child.querySelector('#avatar-btn')
    ) {
      continue;
    }

    const text = (child.textContent ?? '').trim();
    const aria =
      child.getAttribute('aria-label') ||
      child.querySelector('button, a')?.getAttribute('aria-label') ||
      '';
    const isCreateBtn =
      /^(?:作成|Create)$/i.test(text) || /(?:作成|Create)/i.test(aria);

    if (isCreateBtn) {
      child.dataset.ytcCreateBtn = 'true';
    }
  }
}
