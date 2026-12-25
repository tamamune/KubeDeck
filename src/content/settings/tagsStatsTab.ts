import { pruneUnusedTagVideos, trimTagEntries } from '../../shared/storage';
import {
  CollectedTagEntry,
  TAG_COLLECTION_MAX_LIMITS,
  TagCollectionMaxLimit,
} from '../../shared/types';
import { getCurrentVideoTags } from '../videoTagCollector';
import { renderWatchStatsDashboard } from '../watchStatsDashboard';
import { createCard, createToggleRow, el, SettingsTabContext } from './helpers';

type SubTab = 'tags' | 'stats';
type TagSortBy = 'count' | 'recent' | 'name';

let activeSubTab: SubTab = 'tags';
let tagSearchQuery = '';
let tagSortBy: TagSortBy = 'count';
let tagNotice: string | null = null;
let tagVisibleLimit = 100;
const openTagRows = new Set<string>();

function filterAndSortTags(
  entries: CollectedTagEntry[],
  query: string,
  sortBy: TagSortBy,
): CollectedTagEntry[] {
  const q = query.trim().toLowerCase();
  const filtered = q ? entries.filter((item) => item.tag.toLowerCase().includes(q)) : entries;
  const sorted = [...filtered];
  sorted.sort((a, b) => {
    const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
    if (pinDiff !== 0) return pinDiff;
    if (sortBy === 'recent') return b.lastSeenAt - a.lastSeenAt;
    if (sortBy === 'name') return a.tag.localeCompare(b.tag, 'ja');
    return b.count - a.count || b.lastSeenAt - a.lastSeenAt;
  });
  return sorted;
}

function copyTagsToClipboard(text: string, label: string, rerender: () => void): void {
  void navigator.clipboard
    .writeText(text)
    .then(() => {
      tagNotice = `${label} をコピーしました。`;
      rerender();
    })
    .catch(() => {
      tagNotice = 'コピーに失敗しました。';
      rerender();
    });
}

/**
 * タブ4「タグ・統計」を構築する（動画タグ自動収集・視聴統計ダッシュボードを統合）
 */
export function buildTagsStatsTab(ctx: SettingsTabContext): HTMLElement {
  const { settings, updateSettings, rerender } = ctx;
  const container = el('div', 'ytc-modal-stack');

  // サブタブ切替
  const subBar = el('div', 'ytc-modal-subtabs');
  const tagsBtn = el(
    'button',
    `ytc-modal-subtab-btn${activeSubTab === 'tags' ? ' is-active' : ''}`,
    `収集タグ管理（${settings.tagCollection.tags.length}）`,
  );
  tagsBtn.type = 'button';
  tagsBtn.addEventListener('click', () => {
    activeSubTab = 'tags';
    rerender();
  });

  const statsBtn = el(
    'button',
    `ytc-modal-subtab-btn${activeSubTab === 'stats' ? ' is-active' : ''}`,
    '視聴統計ダッシュボード',
  );
  statsBtn.type = 'button';
  statsBtn.addEventListener('click', () => {
    activeSubTab = 'stats';
    rerender();
  });
  subBar.append(tagsBtn, statsBtn);
  container.appendChild(subBar);

  if (activeSubTab === 'stats') {
    const statsWrap = el('div', 'ytc-stats-tab-host');
    container.appendChild(statsWrap);
    renderWatchStatsDashboard(statsWrap, settings);
    return container;
  }

  // タグ管理ビュー
  const tc = settings.tagCollection;
  const configCard = createCard(
    '動画タグ自動収集',
    '視聴した動画のハッシュタグ・メタタグを自動で蓄積して検索・再利用できます。',
  );
  configCard.appendChild(
    createToggleRow(
      '動画再生時にタグを自動収集する',
      '',
      tc.autoCollect,
      (autoCollect) => updateSettings({ tagCollection: { ...tc, autoCollect } }),
    ),
  );

  const limitRow = el('div', 'ytc-modal-setting-row');
  limitRow.appendChild(el('div', 'ytc-modal-setting-label', '最大保存件数'));
  const limitSelect = document.createElement('select');
  limitSelect.className = 'ytc-modal-input';
  for (const lim of TAG_COLLECTION_MAX_LIMITS) {
    const o = document.createElement('option');
    o.value = String(lim);
    o.textContent = `${lim.toLocaleString()} 件`;
    o.selected = tc.maxEntries === lim;
    limitSelect.appendChild(o);
  }
  limitSelect.addEventListener('change', () => {
    const nextMax = Number(limitSelect.value) as TagCollectionMaxLimit;
    const trimmed = trimTagEntries(tc.tags, nextMax);
    const prunedVideos = pruneUnusedTagVideos(trimmed, tc.videos);
    updateSettings({
      tagCollection: { ...tc, maxEntries: nextMax, tags: trimmed, videos: prunedVideos },
    });
  });
  limitRow.appendChild(limitSelect);
  configCard.appendChild(limitRow);
  container.appendChild(configCard);

  // 再生中動画のタグ表示
  const current = getCurrentVideoTags();
  if (current && current.tags.length > 0) {
    const curCard = createCard('現在再生中の動画タグ', current.title || current.videoId);
    const chipWrap = el('div', 'ytc-ff-chip-list');
    for (const t of current.tags) {
      chipWrap.appendChild(el('span', 'ytc-ff-chip', `#${t}`));
    }
    const copyCurBtn = el('button', 'ytc-modal-btn', 'すべてコピー');
    copyCurBtn.type = 'button';
    copyCurBtn.addEventListener('click', () => {
      copyTagsToClipboard(
        current.tags.map((t) => `#${t}`).join(' '),
        `現在の動画タグ ${current.tags.length} 件`,
        rerender,
      );
    });
    curCard.append(chipWrap, copyCurBtn);
    container.appendChild(curCard);
  }

  // 収集済みタグ一覧
  const listCard = createCard(`収集済みタグ（${tc.tags.length} / ${tc.maxEntries} 件）`);

  const toolbar = el('div', 'ytc-modal-input-row');
  const searchInput = document.createElement('input');
  searchInput.type = 'text';
  searchInput.id = 'ytc-modal-tag-search-input';
  searchInput.className = 'ytc-modal-input';
  searchInput.placeholder = 'タグを検索...';
  searchInput.value = tagSearchQuery;
  searchInput.addEventListener('input', () => {
    tagSearchQuery = searchInput.value;
    tagVisibleLimit = 100;
    rerender();
  });

  const sortSelect = document.createElement('select');
  sortSelect.className = 'ytc-modal-input';
  for (const s of [
    { value: 'count', label: '出現回数順' },
    { value: 'recent', label: '新着順' },
    { value: 'name', label: '名前順' },
  ] as const) {
    const o = document.createElement('option');
    o.value = s.value;
    o.textContent = s.label;
    o.selected = tagSortBy === s.value;
    sortSelect.appendChild(o);
  }
  sortSelect.addEventListener('change', () => {
    tagSortBy = sortSelect.value as TagSortBy;
    rerender();
  });

  const clearBtn = el('button', 'ytc-modal-btn is-danger', '全削除');
  clearBtn.type = 'button';
  clearBtn.disabled = tc.tags.length === 0;
  clearBtn.addEventListener('click', () => {
    if (!window.confirm('収集済みのタグをすべて削除しますか？')) return;
    tagNotice = 'すべてのタグを削除しました。';
    updateSettings({
      tagCollection: { ...tc, tags: [], videos: {} },
    });
  });

  toolbar.append(searchInput, sortSelect, clearBtn);
  listCard.appendChild(toolbar);

  if (tagNotice) {
    listCard.appendChild(el('div', 'ytc-modal-notice is-success', tagNotice));
  }

  const filtered = filterAndSortTags(tc.tags, tagSearchQuery, tagSortBy);
  if (filtered.length === 0) {
    listCard.appendChild(el('p', 'ytc-modal-setting-help', '該当するタグはありません。'));
  } else {
    const listWrap = el('div', 'ytc-modal-tag-list');
    const slice = filtered.slice(0, tagVisibleLimit);
    for (const entry of slice) {
      const key = entry.tag.toLowerCase();
      const row = el('div', 'ytc-modal-tag-row');

      const main = el('div', 'ytc-modal-tag-main');

      const nameBtn = el('button', 'ytc-modal-tag-name', `#${entry.tag}`);
      nameBtn.type = 'button';
      nameBtn.addEventListener('click', () => {
        if (openTagRows.has(key)) openTagRows.delete(key);
        else openTagRows.add(key);
        rerender();
      });

      const countSpan = el('span', 'ytc-modal-tag-count', `${entry.count}回`);

      const searchLink = document.createElement('a');
      searchLink.className = 'ytc-modal-tag-action';
      searchLink.href = `/results?search_query=${encodeURIComponent(entry.tag)}`;
      searchLink.title = 'YouTubeで検索';
      searchLink.setAttribute('aria-label', 'YouTubeで検索');
      searchLink.innerHTML =
        '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';

      const copyBtn = el('button', 'ytc-modal-tag-action');
      copyBtn.type = 'button';
      copyBtn.title = 'コピー';
      copyBtn.setAttribute('aria-label', 'コピー');
      copyBtn.innerHTML =
        '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>';
      copyBtn.addEventListener('click', () => {
        copyTagsToClipboard(`#${entry.tag}`, `#${entry.tag}`, rerender);
      });

      const delBtn = el('button', 'ytc-modal-tag-action is-danger', '×');
      delBtn.type = 'button';
      delBtn.title = '削除';
      delBtn.setAttribute('aria-label', '削除');
      delBtn.addEventListener('click', () => {
        const nextTags = tc.tags.filter((item) => item.tag !== entry.tag);
        const nextVideos = pruneUnusedTagVideos(nextTags, tc.videos);
        updateSettings({
          tagCollection: { ...tc, tags: nextTags, videos: nextVideos },
        });
      });

      main.append(nameBtn, countSpan, searchLink, copyBtn, delBtn);
      row.appendChild(main);

      if (openTagRows.has(key) && entry.videoIds.length > 0) {
        const vidsWrap = el('div', 'ytc-modal-tag-videos');
        for (const vid of entry.videoIds.slice(0, 8)) {
          const meta = tc.videos[vid];
          const vLink = document.createElement('a');
          vLink.className = 'ytc-modal-tag-video-link';
          vLink.href = `/watch?v=${encodeURIComponent(vid)}`;
          vLink.textContent = meta?.title || vid;
          vidsWrap.appendChild(vLink);
        }
        row.appendChild(vidsWrap);
      }

      listWrap.appendChild(row);
    }
    listCard.appendChild(listWrap);

    if (filtered.length > tagVisibleLimit) {
      const moreBtn = el(
        'button',
        'ytc-modal-btn',
        `さらに表示（残り ${filtered.length - tagVisibleLimit} 件）`,
      );
      moreBtn.type = 'button';
      moreBtn.addEventListener('click', () => {
        tagVisibleLimit += 100;
        rerender();
      });
      listCard.appendChild(moreBtn);
    }
  }

  container.appendChild(listCard);
  return container;
}
