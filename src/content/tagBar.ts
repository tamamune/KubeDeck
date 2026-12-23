import {
  DEFAULT_FEED_FILTER,
  FeedFilterSettings,
  HomeSortMode,
  LiveFilterMode,
  SubscriptionFilterMode,
} from '../shared/types';
import { resolveOtherItems } from './accountMyPageMenu';
import { countActiveFilters, SORT_MODE_LABELS } from './feedFilter';

const TOOLS_BAR_CLASS = 'ytc-chip-tools';
const HOME_OTHER_CHIPS_CLASS = 'ytc-home-other-chips';
const FILTER_POPOVER_ID = 'ytc-feed-filter-popover';

export interface TagBarState {
  gridColumns: number;
  shortsColumns: number;
  feedFilter: FeedFilterSettings;
  refreshing?: boolean;
}

export interface TagBarCallbacks {
  onChangeGridColumns: (nextColumns: number) => void;
  onChangeShortsColumns: (nextColumns: number) => void;
  onChangeFeedFilter: (patch: Partial<FeedFilterSettings>) => void;
  onRefresh: () => void;
}

let latestState: TagBarState = {
  gridColumns: 0,
  shortsColumns: 0,
  feedFilter: { ...DEFAULT_FEED_FILTER },
};
let latestCallbacks: TagBarCallbacks | null = null;

let activePopover: HTMLElement | null = null;
let activePopoverAnchor: HTMLElement | null = null;
let globalPopoverListenersAttached = false;

/**
 * 次の列数を計算する（0=標準、範囲内で±1、範囲外なら0に戻す）
 */
function stepColumnValue(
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
 * フィルタ＆NGミュート用ポップオーバーを閉じる
 */
export function closeFeedFilterPopover(): void {
  if (activePopover) {
    activePopover.remove();
    activePopover = null;
  }
  if (activePopoverAnchor) {
    activePopoverAnchor.classList.remove('ytc-tool-active');
    activePopoverAnchor.setAttribute('aria-expanded', 'false');
    activePopoverAnchor = null;
  }
}

/**
 * ポップオーバーをボタン直下に配置する（画面右端・下端からはみ出さないよう調整）
 */
function positionPopover(popover: HTMLElement, anchor: HTMLElement): void {
  const anchorRect = anchor.getBoundingClientRect();
  const popRect = popover.getBoundingClientRect();
  const margin = 12;

  let left = anchorRect.right - popRect.width;
  left = Math.max(margin, Math.min(left, window.innerWidth - popRect.width - margin));

  let top = anchorRect.bottom + 8;
  const maxTop = window.innerHeight - popRect.height - margin;
  if (top > maxTop) {
    top = Math.max(margin, maxTop);
  }

  popover.style.left = `${Math.round(left)}px`;
  popover.style.top = `${Math.round(top)}px`;
}

/**
 * 外クリック・Escape・リサイズでポップオーバーを閉じるリスナーを1回だけ登録する
 */
function ensureGlobalPopoverListeners(): void {
  if (globalPopoverListenersAttached) return;
  globalPopoverListenersAttached = true;

  document.addEventListener(
    'mousedown',
    (e) => {
      if (!activePopover) return;
      const target = e.target as Node | null;
      if (!target) return;
      if (activePopover.contains(target) || activePopoverAnchor?.contains(target)) {
        return;
      }
      closeFeedFilterPopover();
    },
    true,
  );

  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && activePopover) {
        closeFeedFilterPopover();
      }
    },
    true,
  );

  window.addEventListener('resize', () => {
    if (activePopover && activePopoverAnchor) {
      positionPopover(activePopover, activePopoverAnchor);
    }
  });
}

/**
 * NGリスト（キーワード／チャンネル）編集セクションを構築する
 */
function buildMuteSection(
  title: string,
  placeholder: string,
  items: string[],
  onChange: (nextItems: string[]) => void,
): HTMLElement {
  const section = document.createElement('div');
  section.className = 'ytc-ff-section';

  const label = document.createElement('div');
  label.className = 'ytc-ff-section-title';
  label.textContent = title;
  section.appendChild(label);

  const inputRow = document.createElement('div');
  inputRow.className = 'ytc-ff-input-row';

  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'ytc-ff-input';
  input.placeholder = placeholder;

  const addBtn = document.createElement('button');
  addBtn.type = 'button';
  addBtn.className = 'ytc-ff-add-btn';
  addBtn.textContent = '追加';

  const submit = () => {
    const val = input.value.trim();
    if (!val) return;
    if (!items.some((existing) => existing.toLowerCase() === val.toLowerCase())) {
      onChange([...items, val]);
    }
    input.value = '';
  };

  addBtn.addEventListener('click', submit);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
  });

  inputRow.append(input, addBtn);
  section.appendChild(inputRow);

  const chipList = document.createElement('div');
  chipList.className = 'ytc-ff-chip-list';
  if (items.length === 0) {
    const empty = document.createElement('span');
    empty.className = 'ytc-ff-empty';
    empty.textContent = '登録なし';
    chipList.appendChild(empty);
  } else {
    items.forEach((word) => {
      const chip = document.createElement('span');
      chip.className = 'ytc-ff-chip';
      const txt = document.createElement('span');
      txt.textContent = word;
      const removeBtn = document.createElement('button');
      removeBtn.type = 'button';
      removeBtn.className = 'ytc-ff-chip-remove';
      removeBtn.textContent = '×';
      removeBtn.setAttribute('aria-label', `${word} を削除`);
      removeBtn.addEventListener('click', () => {
        onChange(items.filter((x) => x !== word));
      });
      chip.append(txt, removeBtn);
      chipList.appendChild(chip);
    });
  }
  section.appendChild(chipList);

  return section;
}

/**
 * ポップオーバー内部を描画する
 */
function renderPopoverContent(popover: HTMLElement): void {
  const filter = latestState.feedFilter;
  popover.innerHTML = '';

  const header = document.createElement('div');
  header.className = 'ytc-ff-header';
  const heading = document.createElement('span');
  heading.className = 'ytc-ff-title';
  heading.textContent = 'フィルタ・NGミュート';
  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ytc-ff-close';
  closeBtn.textContent = '×';
  closeBtn.setAttribute('aria-label', '閉じる');
  closeBtn.addEventListener('click', () => closeFeedFilterPopover());
  header.append(heading, closeBtn);
  popover.appendChild(header);

  const body = document.createElement('div');
  body.className = 'ytc-ff-body';

  // 登録チャンネルの有無フィルタ（3択）
  const subSection = document.createElement('div');
  subSection.className = 'ytc-ff-section';
  const subTitle = document.createElement('div');
  subTitle.className = 'ytc-ff-section-title';
  subTitle.textContent = '登録チャンネル';
  const subSegGroup = document.createElement('div');
  subSegGroup.className = 'ytc-ff-seg-group';

  const subOptions: ReadonlyArray<{ value: SubscriptionFilterMode; label: string }> = [
    { value: 'all', label: 'すべて' },
    { value: 'subscribed', label: '登録済みのみ' },
    { value: 'unsubscribed', label: '未登録のみ' },
  ];
  for (const opt of subOptions) {
    const segBtn = document.createElement('button');
    segBtn.type = 'button';
    segBtn.className = `ytc-ff-seg-btn${filter.subscriptionFilter === opt.value ? ' is-active' : ''}`;
    segBtn.textContent = opt.label;
    segBtn.addEventListener('click', () => {
      latestCallbacks?.onChangeFeedFilter({ subscriptionFilter: opt.value });
    });
    subSegGroup.appendChild(segBtn);
  }
  const subHelp = document.createElement('div');
  subHelp.className = 'ytc-ff-note';
  subHelp.textContent =
    '「登録済みのみ」選択時はホームに過去7日間の新着動画を日付・件数付きで表示します。';
  subSection.append(subTitle, subSegGroup, subHelp);
  body.appendChild(subSection);

  // ライブ配信フィルタ（3択）
  const liveSection = document.createElement('div');
  liveSection.className = 'ytc-ff-section';
  const liveTitle = document.createElement('div');
  liveTitle.className = 'ytc-ff-section-title';
  liveTitle.textContent = 'ライブ配信';
  const segGroup = document.createElement('div');
  segGroup.className = 'ytc-ff-seg-group';

  const liveOptions: ReadonlyArray<{ value: LiveFilterMode; label: string }> = [
    { value: 'all', label: 'すべて' },
    { value: 'only', label: 'ライブのみ' },
    { value: 'exclude', label: 'ライブ除外' },
  ];
  for (const opt of liveOptions) {
    const segBtn = document.createElement('button');
    segBtn.type = 'button';
    segBtn.className = `ytc-ff-seg-btn${filter.liveFilter === opt.value ? ' is-active' : ''}`;
    segBtn.textContent = opt.label;
    segBtn.addEventListener('click', () => {
      latestCallbacks?.onChangeFeedFilter({ liveFilter: opt.value });
    });
    segGroup.appendChild(segBtn);
  }
  liveSection.append(liveTitle, segGroup);
  body.appendChild(liveSection);

  // トグル項目
  const toggleSection = document.createElement('div');
  toggleSection.className = 'ytc-ff-section';
  const toggles: ReadonlyArray<{
    key: keyof Pick<
      FeedFilterSettings,
      'pinLiveFirst' | 'hideWatched' | 'hideShortsShelf' | 'hideMixes' | 'hideMembersOnly'
    >;
    label: string;
  }> = [
    { key: 'pinLiveFirst', label: '並び替え時にライブ配信を先頭固定' },
    { key: 'hideWatched', label: '視聴済み動画を非表示' },
    { key: 'hideShortsShelf', label: 'ショート棚を非表示' },
    { key: 'hideMixes', label: 'ミックスリストを非表示' },
    { key: 'hideMembersOnly', label: 'メンバー限定動画を非表示' },
  ];

  for (const t of toggles) {
    const row = document.createElement('label');
    row.className = 'ytc-ff-toggle-row';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = filter[t.key];
    cb.addEventListener('change', () => {
      latestCallbacks?.onChangeFeedFilter({ [t.key]: cb.checked });
    });
    const text = document.createElement('span');
    text.textContent = t.label;
    row.append(cb, text);
    toggleSection.appendChild(row);
  }
  body.appendChild(toggleSection);

  // NGキーワード
  body.appendChild(
    buildMuteSection(
      'NG キーワード（タイトル）',
      '例: 切り抜き',
      filter.mutedKeywords,
      (mutedKeywords) => latestCallbacks?.onChangeFeedFilter({ mutedKeywords }),
    ),
  );

  // NGチャンネル
  body.appendChild(
    buildMuteSection(
      'NG チャンネル名',
      '例: チャンネル名',
      filter.mutedChannels,
      (mutedChannels) => latestCallbacks?.onChangeFeedFilter({ mutedChannels }),
    ),
  );

  popover.appendChild(body);

  const footer = document.createElement('div');
  footer.className = 'ytc-ff-footer';
  const note = document.createElement('span');
  note.className = 'ytc-ff-note';
  note.textContent = 'Google Drive 同期対象';
  const resetBtn = document.createElement('button');
  resetBtn.type = 'button';
  resetBtn.className = 'ytc-ff-reset-btn';
  resetBtn.textContent = 'すべてリセット';
  resetBtn.addEventListener('click', () => {
    latestCallbacks?.onChangeFeedFilter({
      ...DEFAULT_FEED_FILTER,
      mutedKeywords: [],
      mutedChannels: [],
    });
  });
  footer.append(note, resetBtn);
  popover.appendChild(footer);
}

/**
 * フィルタポップオーバーを開く
 */
function openFeedFilterPopover(anchor: HTMLElement): void {
  closeFeedFilterPopover();
  ensureGlobalPopoverListeners();

  const popover = document.createElement('div');
  popover.id = FILTER_POPOVER_ID;
  popover.setAttribute('role', 'dialog');
  popover.setAttribute('aria-label', 'フィルタ・NGミュート設定');

  renderPopoverContent(popover);
  document.body.appendChild(popover);

  activePopover = popover;
  activePopoverAnchor = anchor;
  anchor.classList.add('ytc-tool-active');
  anchor.setAttribute('aria-expanded', 'true');

  positionPopover(popover, anchor);
}

/**
 * 「その他」項目一覧から「映画・音楽・ライブ」の3項目のみを順序固定で抽出する
 */
function pickHomeOtherItems(
  items: ReturnType<typeof resolveOtherItems>,
): ReturnType<typeof resolveOtherItems> {
  const matchers: Array<(item: (typeof items)[number]) => boolean> = [
    (item) => item.href.includes('/feed/storefront') || /^(?:映画|Movies)/i.test(item.label),
    (item) =>
      item.href.includes('/channel/UC-9-kyTW8ZkZNDHQJ6FgpwQ') ||
      /^(?:音楽|Music)$/i.test(item.label),
    (item) =>
      item.href.includes('/channel/UC4R8DWoMoI7CAwX8_LjQHig') ||
      /^(?:ライブ|Live)$/i.test(item.label),
  ];

  const picked: ReturnType<typeof resolveOtherItems> = [];
  for (const matcher of matchers) {
    const found = items.find(matcher);
    if (found) picked.push(found);
  }
  return picked;
}

/**
 * ホーム画面のツールバー左側に「その他」メニューの映画・音楽・ライブの3項目チップを同期する
 */
function syncHomeOtherChips(tools: HTMLElement, include: boolean): void {
  let container = tools.querySelector<HTMLElement>(`:scope > .${HOME_OTHER_CHIPS_CLASS}`);
  if (!include) {
    container?.remove();
    tools.classList.remove('ytc-chip-tools-has-other');
    return;
  }

  tools.classList.add('ytc-chip-tools-has-other');
  if (!container) {
    container = document.createElement('div');
    container.className = HOME_OTHER_CHIPS_CLASS;
    container.setAttribute('role', 'navigation');
    container.setAttribute('aria-label', 'その他');
    tools.insertBefore(container, tools.firstChild);
  }

  const items = pickHomeOtherItems(resolveOtherItems());
  const signature = items.map((item) => `${item.label}|${item.href}`).join('\n');
  if (container.dataset.ytcOtherSig === signature) {
    return;
  }

  container.dataset.ytcOtherSig = signature;
  const fragment = document.createDocumentFragment();
  for (const item of items) {
    const link = document.createElement('a');
    link.className = 'ytc-home-other-chip';
    link.href = item.href;
    link.textContent = item.label;
    if (item.external) {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    }
    fragment.appendChild(link);
  }
  container.replaceChildren(fragment);
}

/**
 * タグバー下の2行目右側にツールエリア（並び替え・フィルタ・動画列数・ショート列数）を挿入・更新する
 */
function ensureToolsBar(
  wrapper: HTMLElement,
  state: TagBarState,
  includeHomeOtherChips = false,
): void {
  let tools = wrapper.querySelector<HTMLElement>(`:scope > .${TOOLS_BAR_CLASS}`);
  if (!tools) {
    tools = document.createElement('div');
    tools.className = TOOLS_BAR_CLASS;

    const sortOptionsHtml = SORT_MODE_LABELS.map(
      (opt) => `<option value="${opt.value}">${opt.label}</option>`,
    ).join('');

    tools.innerHTML = `
      <div class="ytc-tool-group" title="読み込み済み動画を並び替えます">
        <span class="ytc-tool-label">並び</span>
        <select class="ytc-tool-select" data-ytc-tool-sort aria-label="動画の並び替え">
          ${sortOptionsHtml}
        </select>
      </div>
      <div class="ytc-tool-group">
        <button type="button" class="ytc-tool-filter-btn" data-ytc-tool="filter-toggle" aria-haspopup="dialog" aria-expanded="false">フィルタ</button>
      </div>
      <div class="ytc-tool-group" title="動画サムネイルの1行あたり表示数（中央クリックで標準に戻す）">
        <span class="ytc-tool-label">動画</span>
        <button type="button" class="ytc-tool-btn" data-ytc-tool="grid-dec" aria-label="動画列数を減らす">−</button>
        <button type="button" class="ytc-tool-val" data-ytc-tool="grid-reset" title="クリックで標準に戻す">標準</button>
        <button type="button" class="ytc-tool-btn" data-ytc-tool="grid-inc" aria-label="動画列数を増やす">＋</button>
      </div>
      <div class="ytc-tool-group" title="ショートサムネイルの1行あたり表示数（中央クリックで標準に戻す）">
        <span class="ytc-tool-label">ショート</span>
        <button type="button" class="ytc-tool-btn" data-ytc-tool="shorts-dec" aria-label="ショート列数を減らす">−</button>
        <button type="button" class="ytc-tool-val" data-ytc-tool="shorts-reset" title="クリックで標準に戻す">標準</button>
        <button type="button" class="ytc-tool-btn" data-ytc-tool="shorts-inc" aria-label="ショート列数を増やす">＋</button>
      </div>
      <div class="ytc-tool-group" title="現在の画面を最新状態に更新">
        <button type="button" class="ytc-tool-filter-btn" data-ytc-tool="refresh">更新</button>
      </div>
    `;

    const sortSelect = tools.querySelector<HTMLSelectElement>('[data-ytc-tool-sort]');
    sortSelect?.addEventListener('change', (e) => {
      e.stopPropagation();
      const value = sortSelect.value as HomeSortMode;
      latestCallbacks?.onChangeFeedFilter({ sortMode: value });
    });

    tools.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-ytc-tool]');
      if (!btn || !latestCallbacks) return;
      e.preventDefault();
      e.stopPropagation();

      const action = btn.dataset.ytcTool;
      if (action === 'filter-toggle') {
        if (activePopover && activePopoverAnchor === btn) {
          closeFeedFilterPopover();
        } else {
          openFeedFilterPopover(btn);
        }
      } else if (action === 'grid-dec') {
        latestCallbacks.onChangeGridColumns(
          stepColumnValue(latestState.gridColumns, -1, 2, 8, 4, 3),
        );
      } else if (action === 'grid-inc') {
        latestCallbacks.onChangeGridColumns(
          stepColumnValue(latestState.gridColumns, 1, 2, 8, 4, 3),
        );
      } else if (action === 'grid-reset') {
        latestCallbacks.onChangeGridColumns(0);
      } else if (action === 'shorts-dec') {
        latestCallbacks.onChangeShortsColumns(
          stepColumnValue(latestState.shortsColumns, -1, 2, 10, 6, 5),
        );
      } else if (action === 'shorts-inc') {
        latestCallbacks.onChangeShortsColumns(
          stepColumnValue(latestState.shortsColumns, 1, 2, 10, 6, 5),
        );
      } else if (action === 'shorts-reset') {
        latestCallbacks.onChangeShortsColumns(0);
      } else if (action === 'refresh') {
        latestCallbacks.onRefresh();
      }
    });

    wrapper.appendChild(tools);
  }

  syncHomeOtherChips(tools, includeHomeOtherChips);

  const sortSelect = tools.querySelector<HTMLSelectElement>('[data-ytc-tool-sort]');
  if (sortSelect && sortSelect.value !== state.feedFilter.sortMode) {
    sortSelect.value = state.feedFilter.sortMode;
  }

  const activeCount = countActiveFilters(state.feedFilter);
  const filterBtn = tools.querySelector<HTMLButtonElement>('[data-ytc-tool="filter-toggle"]');
  if (filterBtn) {
    filterBtn.textContent = activeCount > 0 ? `フィルタ (${activeCount})` : 'フィルタ';
    filterBtn.classList.toggle(
      'ytc-tool-active',
      activeCount > 0 || (activePopover !== null && activePopoverAnchor === filterBtn),
    );
  }

  const gridValEl = tools.querySelector<HTMLElement>('[data-ytc-tool="grid-reset"]');
  if (gridValEl) {
    gridValEl.textContent = state.gridColumns > 0 ? `${state.gridColumns}列` : '標準';
    gridValEl.classList.toggle('ytc-tool-active', state.gridColumns > 0);
  }

  const shortsValEl = tools.querySelector<HTMLElement>('[data-ytc-tool="shorts-reset"]');
  if (shortsValEl) {
    shortsValEl.textContent = state.shortsColumns > 0 ? `${state.shortsColumns}列` : '標準';
    shortsValEl.classList.toggle('ytc-tool-active', state.shortsColumns > 0);
  }

  const refreshBtn = tools.querySelector<HTMLButtonElement>('[data-ytc-tool="refresh"]');
  if (refreshBtn) {
    refreshBtn.disabled = Boolean(state.refreshing);
    refreshBtn.textContent = state.refreshing ? '更新中...' : '更新';
  }
}

/**
 * タグバー下の列数・並び替え・フィルタ調整ツールバーを適用する
 */
export function applyTagBarSettings(
  state: TagBarState,
  callbacks: TagBarCallbacks,
): void {
  latestState = state;
  latestCallbacks = callbacks;

  document
    .querySelectorAll<HTMLElement>('ytd-feed-filter-chip-bar-renderer')
    .forEach((bar) => {
      const wrapper = bar.querySelector<HTMLElement>('#chips-wrapper') ?? bar;
      const isHomeChipBar = Boolean(bar.closest('ytd-browse[page-subtype="home"]'));
      ensureToolsBar(wrapper, state, isHomeChipBar);
    });

  document
    .querySelectorAll<HTMLElement>('ytd-search-header-renderer')
    .forEach((header) => {
      ensureToolsBar(header, state);
    });

  document
    .querySelectorAll<HTMLElement>('ytd-browse[page-subtype="playlist"] ytd-playlist-video-list-renderer')
    .forEach((listRenderer) => {
      const parent = listRenderer.parentElement;
      if (!parent) return;

      let host = parent.querySelector<HTMLElement>(':scope > .ytc-playlist-toolbar-host');
      if (!host) {
        host = document.createElement('div');
        host.className = 'ytc-playlist-toolbar-host';
        parent.insertBefore(host, listRenderer);
      }
      ensureToolsBar(host, state);
    });

  // ポップオーバー表示中は、入力フォーカス中でなければ最新状態で内容を更新する
  if (activePopover && activePopoverAnchor) {
    const activeEl = document.activeElement;
    if (!activeEl || !activePopover.contains(activeEl) || activeEl.tagName !== 'INPUT') {
      renderPopoverContent(activePopover);
      positionPopover(activePopover, activePopoverAnchor);
    }
  }
}
