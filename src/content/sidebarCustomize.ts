/**
 * 左サイドバーのカスタマイズを適用する
 * - 「マイページ」エントリを非表示にする（DOMは削除せずPolymerとの整合性を保つ）
 * - 「登録チャンネル」はボタンのみ残し、標準遷移を止めて将来の独自機能用イベントを発火する
 */
export function applySidebarCustomizations(): void {
  // 1. ミニサイドバーの「マイページ」を非表示にする
  document
    .querySelectorAll<HTMLElement>('ytd-mini-guide-renderer ytd-mini-guide-entry-renderer')
    .forEach((entry) => {
      if (entry.querySelector('a[href="/feed/you"]')) {
        entry.dataset.ytcHiddenMypage = 'true';
      }
    });

  // 2. 展開サイドバーの「マイページ」を非表示にする
  document
    .querySelectorAll<HTMLAnchorElement>('ytd-guide-renderer a[href="/feed/you"]')
    .forEach((link) => {
      const collapsible = link.closest<HTMLElement>('ytd-guide-collapsible-section-entry-renderer');
      const target = collapsible ?? link.closest<HTMLElement>('ytd-guide-entry-renderer');
      if (target) {
        target.dataset.ytcHiddenMypage = 'true';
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
        collapsible.dataset.ytcHiddenNativeSubs = 'true';
      } else {
        entry.dataset.ytcHiddenNativeSubs = 'true';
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
        el.dataset.ytcHiddenOther = 'true';
      }
    });

  // 5. ミニサイドバーの「登録チャンネル」の標準クリック動作を無効化する
  const miniSubEntries = document.querySelectorAll<HTMLElement>(
    'ytd-mini-guide-renderer ytd-mini-guide-entry-renderer',
  );
  miniSubEntries.forEach((entry) => {
    const link = entry.querySelector<HTMLAnchorElement>('a[href="/feed/subscriptions"]');
    if (!link) return;
    if (entry.dataset.ytcSubIntercepted === 'true') return;
    entry.dataset.ytcSubIntercepted = 'true';

    const interceptClick = (e: Event) => {
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      window.dispatchEvent(new CustomEvent('ytc-subscriptions-button-click'));
    };

    entry.addEventListener('click', interceptClick, true);
    link.addEventListener('click', interceptClick, true);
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
