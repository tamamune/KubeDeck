const TOOLS_BAR_CLASS = 'ytc-chip-tools';

export interface TagBarState {
  gridColumns: number;
  shortsColumns: number;
}

export interface TagBarCallbacks {
  onChangeGridColumns: (nextColumns: number) => void;
  onChangeShortsColumns: (nextColumns: number) => void;
}

let latestState: TagBarState = {
  gridColumns: 0,
  shortsColumns: 0,
};
let latestCallbacks: TagBarCallbacks | null = null;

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
 * タグバー下の2行目右側にツールエリア（動画列数・ショート列数）を挿入・更新する
 */
function ensureToolsBar(wrapper: HTMLElement, state: TagBarState): void {
  let tools = wrapper.querySelector<HTMLElement>(`:scope > .${TOOLS_BAR_CLASS}`);
  if (!tools) {
    tools = document.createElement('div');
    tools.className = TOOLS_BAR_CLASS;
    tools.innerHTML = `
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
    `;

    tools.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-ytc-tool]');
      if (!btn || !latestCallbacks) return;
      e.preventDefault();
      e.stopPropagation();

      const action = btn.dataset.ytcTool;
      if (action === 'grid-dec') {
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
      }
    });

    wrapper.appendChild(tools);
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
}

/**
 * タグバー下の列数調整ツールバーを適用する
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
      ensureToolsBar(wrapper, state);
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
}
