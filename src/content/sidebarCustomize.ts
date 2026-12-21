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

  // 3. 左サイドバー（ミニ・展開）の「登録チャンネル」の標準クリック動作を無効化する
  const subEntries = document.querySelectorAll<HTMLElement>(
    'ytd-mini-guide-renderer ytd-mini-guide-entry-renderer, ytd-guide-renderer ytd-guide-entry-renderer',
  );
  subEntries.forEach((entry) => {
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
