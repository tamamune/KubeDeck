import type { ExtensionSettings } from '../shared/types';

const BAR_ID = 'ytc-random-tag-search-bar';
const STATUS_TIMEOUT_MS = 2200;

let latestSettings: ExtensionSettings | null = null;
let initialized = false;
let blurHideTimer: number | null = null;
let statusTimer: number | null = null;
let statusMessage = '';
let isInputFocused = false;

/**
 * YouTube の検索入力欄を取得する（デスクトップ新旧UI両対応）
 */
function getSearchInput(): HTMLInputElement | null {
  return (
    document.querySelector<HTMLInputElement>('yt-searchbox input.ytSearchboxComponentInput') ??
    document.querySelector<HTMLInputElement>('yt-searchbox input[name="search_query"]') ??
    document.querySelector<HTMLInputElement>('form#search-form input#search') ??
    document.querySelector<HTMLInputElement>('input[name="search_query"]')
  );
}

/**
 * YouTube の検索ボックス外枠（ドロップダウン配置の基準）を取得する
 */
function getSearchBoxContainer(): HTMLElement | null {
  return (
    document.querySelector<HTMLElement>('yt-searchbox') ??
    document.querySelector<HTMLElement>('ytd-searchbox #container') ??
    document.querySelector<HTMLElement>('form#search-form')
  );
}

/**
 * 表示中の YouTube 標準サジェストリスト（ドロップダウン）を取得する
 */
function getVisibleSuggestionsContainer(): HTMLElement | null {
  const candidates = [
    'yt-searchbox .ytSearchboxComponentSuggestionsContainer',
    'yt-searchbox .ytSuggestionComponentSuggestionsContainer',
    'yt-searchbox [role="listbox"]',
    '.gstl_50 .sbdd_b ul.sbsb_b',
    'div.sbdd_b ul.sbsb_b',
  ];
  for (const selector of candidates) {
    const el = document.querySelector<HTMLElement>(selector);
    if (!el) continue;
    const rect = el.getBoundingClientRect();
    const style = window.getComputedStyle(el);
    if (style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 40) {
      return el;
    }
  }
  return null;
}

/**
 * 収集済みタグから重複なしでランダムに count 個取り出す
 */
function pickRandomTags(count: number): string[] {
  const entries = latestSettings?.tagCollection?.tags ?? [];
  const pool = entries
    .map((entry) => entry.tag.trim().replace(/^#+/, ''))
    .filter((tag) => tag.length > 0);

  if (pool.length === 0) return [];

  const unique = Array.from(new Set(pool));
  const pickedCount = Math.min(Math.max(1, count), unique.length);

  // Fisher-Yates シャッフル（必要数だけ先頭を確定）
  for (let i = 0; i < pickedCount; i++) {
    const j = i + Math.floor(Math.random() * (unique.length - i));
    const tmp = unique[i];
    unique[i] = unique[j];
    unique[j] = tmp;
  }

  return unique.slice(0, pickedCount);
}

/**
 * 検索クエリを組み立てる（2個以上は OR 検索用の | で連結）
 */
function buildSearchQuery(tags: string[]): string {
  return tags.join(' | ');
}

/**
 * 一時的な案内メッセージをバー上に表示する
 */
function showBarStatus(message: string): void {
  statusMessage = message;
  const bar = document.getElementById(BAR_ID);
  const statusEl = bar?.querySelector<HTMLElement>('.ytc-rt-status');
  if (statusEl) {
    statusEl.textContent = message;
    statusEl.hidden = !message;
  }
  if (statusTimer !== null) {
    window.clearTimeout(statusTimer);
  }
  if (message) {
    statusTimer = window.setTimeout(() => {
      statusTimer = null;
      statusMessage = '';
      const cur = document.getElementById(BAR_ID)?.querySelector<HTMLElement>('.ytc-rt-status');
      if (cur) {
        cur.textContent = '';
        cur.hidden = true;
      }
    }, STATUS_TIMEOUT_MS);
  }
}

/**
 * 検索入力欄へキーワードを設定し、YouTube の検索を実行する
 */
function executeTagSearch(count: number): void {
  const tags = pickRandomTags(count);
  if (tags.length === 0) {
    showBarStatus('収集タグがまだありません');
    return;
  }

  const query = buildSearchQuery(tags);
  const input = getSearchInput();
  if (input) {
    const nativeSetter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set;
    if (nativeSetter) {
      nativeSetter.call(input, query);
    } else {
      input.value = query;
    }
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  hideBar();

  // 検索フォーム送信を試し、送信できない場合は直接検索結果ページへ遷移
  const form = input?.closest('form') ?? document.querySelector<HTMLFormElement>('form#search-form');
  if (form) {
    const submitBtn =
      form.querySelector<HTMLButtonElement>('button[type="submit"]') ??
      document.querySelector<HTMLButtonElement>('#search-icon-legacy') ??
      document.querySelector<HTMLButtonElement>('yt-searchbox button.ytSearchboxComponentSearchButton');
    if (submitBtn) {
      submitBtn.click();
      return;
    }
  }

  window.location.href = `/results?search_query=${encodeURIComponent(query)}`;
}

/**
 * バー DOM を生成する
 */
function buildBarElement(): HTMLElement {
  const bar = document.createElement('div');
  bar.id = BAR_ID;
  bar.className = 'ytc-rt-bar';
  bar.setAttribute('role', 'toolbar');
  bar.setAttribute('aria-label', '収集タグのランダム検索');

  // クリック前に検索入力欄が blur してバーが消えるのを防止
  bar.addEventListener('mousedown', (e) => {
    e.preventDefault();
    e.stopPropagation();
  });

  const label = document.createElement('span');
  label.className = 'ytc-rt-label';
  label.textContent = 'タグ検索';
  bar.appendChild(label);

  const btnGroup = document.createElement('div');
  btnGroup.className = 'ytc-rt-btn-group';

  const counts = [1, 2, 3];
  for (const count of counts) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ytc-rt-btn';
    btn.textContent = `${count}個`;
    btn.title =
      count === 1
        ? '収集タグをランダムに1個入れて検索'
        : `収集タグをランダムに${count}個選び「|」でOR検索`;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      executeTagSearch(count);
    });
    btnGroup.appendChild(btn);
  }
  bar.appendChild(btnGroup);

  const countBadge = document.createElement('span');
  countBadge.className = 'ytc-rt-count';
  bar.appendChild(countBadge);

  const status = document.createElement('span');
  status.className = 'ytc-rt-status';
  status.hidden = !statusMessage;
  status.textContent = statusMessage;
  bar.appendChild(status);

  return bar;
}

/**
 * バー内のタグ件数バッジを更新する
 */
function updateBarBadge(bar: HTMLElement): void {
  const total = latestSettings?.tagCollection?.tags?.length ?? 0;
  const badge = bar.querySelector<HTMLElement>('.ytc-rt-count');
  if (badge) {
    badge.textContent = total > 0 ? `(${total}件)` : '(0件)';
  }
}

/**
 * バーを適切な位置（標準サジェストの先頭、または検索ボックス直下のフロート）へ配置する
 */
function showAndPositionBar(): void {
  if (window.location.hostname === 'm.youtube.com') return;

  const suggestions = getVisibleSuggestionsContainer();
  const searchBox = getSearchBoxContainer();
  if (!suggestions && !searchBox) return;

  let bar = document.getElementById(BAR_ID);
  if (!bar) {
    bar = buildBarElement();
  }
  updateBarBadge(bar);

  if (suggestions) {
    bar.classList.remove('is-floating');
    if (suggestions.firstElementChild !== bar) {
      suggestions.insertBefore(bar, suggestions.firstElementChild);
    }
    return;
  }

  if (searchBox) {
    const rect = searchBox.getBoundingClientRect();
    bar.classList.add('is-floating');
    bar.style.top = `${Math.round(rect.bottom + 6)}px`;
    bar.style.left = `${Math.round(rect.left)}px`;
    bar.style.width = `${Math.round(Math.max(280, rect.width))}px`;
    if (bar.parentElement !== document.body) {
      document.body.appendChild(bar);
    }
  }
}

/**
 * バーを非表示（DOM から除去）にする
 */
function hideBar(): void {
  const bar = document.getElementById(BAR_ID);
  if (bar) bar.remove();
}

/**
 * フォーカス・クリック監視を初期化する
 */
function ensureListeners(): void {
  if (initialized) return;
  initialized = true;

  document.addEventListener(
    'focusin',
    (e) => {
      const target = e.target as HTMLElement | null;
      const input = getSearchInput();
      if (!target || !input) return;
      if (target === input || target.closest('yt-searchbox, form#search-form')) {
        if (blurHideTimer !== null) {
          window.clearTimeout(blurHideTimer);
          blurHideTimer = null;
        }
        isInputFocused = true;
        // サジェストドロップダウンが開き切るのを少し待って配置
        showAndPositionBar();
        window.setTimeout(() => {
          if (isInputFocused) showAndPositionBar();
        }, 120);
      }
    },
    true,
  );

  document.addEventListener(
    'focusout',
    (e) => {
      const target = e.target as HTMLElement | null;
      const input = getSearchInput();
      if (!target || !input) return;
      if (target === input || target.closest('yt-searchbox, form#search-form')) {
        isInputFocused = false;
        if (blurHideTimer !== null) {
          window.clearTimeout(blurHideTimer);
        }
        blurHideTimer = window.setTimeout(() => {
          blurHideTimer = null;
          if (!isInputFocused) {
            hideBar();
          }
        }, 180);
      }
    },
    true,
  );

  document.addEventListener(
    'input',
    (e) => {
      if (!isInputFocused) return;
      const target = e.target as HTMLElement | null;
      if (target && target.closest('yt-searchbox, form#search-form')) {
        window.setTimeout(() => {
          if (isInputFocused) showAndPositionBar();
        }, 80);
      }
    },
    true,
  );

  window.addEventListener('resize', () => {
    if (isInputFocused) showAndPositionBar();
  });
}

/**
 * 収集タグのランダム検索バーを適用・最新設定を同期する
 */
export function applyRandomTagSearch(settings: ExtensionSettings): void {
  latestSettings = settings;
  if (window.location.hostname === 'm.youtube.com') return;

  ensureListeners();

  if (isInputFocused) {
    showAndPositionBar();
  }
}
