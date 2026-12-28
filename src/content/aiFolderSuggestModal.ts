import type { AiSuggestFolderResult } from '../background/aiSuggestService';
import { ExtensionSettings, SubscriptionFolder } from '../shared/types';
import { ensureModalsCss } from './lazyStyles';
import { openSettingsModal } from './settingsModal';
import {
  ChannelPreviewItem,
  fetchChannelTabPreview,
  SubscribedChannelItem,
} from './subscriptionsFetcher';
import { extractHashtagsFromText } from './videoTagCollector';

const MODAL_ID = 'ytc-ai-suggest-modal';

interface SuggestRow {
  channel: SubscribedChannelItem;
  channelKey: string;
  selected: boolean;
  suggestedFolderId: string;
  suggestedFolderPath: string;
  confidence: number;
  reason: string;
  usedFallback: boolean;
  description: string;
  recentVideos: ChannelPreviewItem[];
  previewOpen: boolean;
  error?: string;
}

let modalBackdrop: HTMLElement | null = null;
let keydownHandler: ((e: KeyboardEvent) => void) | null = null;
let latestSettings: ExtensionSettings | null = null;
let latestUpdateCallback: ((patch: Partial<ExtensionSettings>) => void) | null = null;
let allChannels: SubscribedChannelItem[] = [];

const pickedUnassignedKeys = new Set<string>();
let resultRows: SuggestRow[] = [];
let generating = false;
let abortRequested = false;
let progress = { done: 0, total: 0 };
let searchFilter = '';

function normalizeKey(raw: string): string {
  return raw.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
}

function getChannelKey(ch: SubscribedChannelItem): string {
  if (ch.channelId) return normalizeKey(`/channel/${ch.channelId}`);
  return normalizeKey(ch.href);
}

/**
 * 既存フォルダの階層パス一覧（"親/子" 形式）と path <-> id マップを構築する
 */
function buildFolderPathMaps(folders: SubscriptionFolder[]): {
  paths: string[];
  idByPath: Map<string, string>;
  pathById: Map<string, string>;
} {
  const byId = new Map(folders.map((f) => [f.id, f]));
  const paths: string[] = [];
  const idByPath = new Map<string, string>();
  const pathById = new Map<string, string>();

  const buildPath = (folder: SubscriptionFolder): string => {
    const names: string[] = [];
    const visited = new Set<string>();
    let cur: SubscriptionFolder | undefined = folder;
    while (cur && !visited.has(cur.id)) {
      visited.add(cur.id);
      names.unshift(cur.name);
      cur = cur.parentId ? byId.get(cur.parentId) : undefined;
    }
    return names.join('/');
  };

  for (const folder of folders) {
    const path = buildPath(folder);
    paths.push(path);
    idByPath.set(path, folder.id);
    pathById.set(folder.id, path);
  }
  return { paths, idByPath, pathById };
}

function getUnassignedChannels(
  channels: SubscribedChannelItem[],
  folders: SubscriptionFolder[],
): SubscribedChannelItem[] {
  const assigned = new Set<string>();
  for (const f of folders) {
    for (const k of f.channelKeys) assigned.add(normalizeKey(k));
  }
  return channels.filter((ch) => {
    if (assigned.has(normalizeKey(ch.href))) return false;
    if (ch.channelId && assigned.has(normalizeKey(`/channel/${ch.channelId}`))) return false;
    if (ch.channelId && assigned.has(normalizeKey(ch.channelId))) return false;
    return true;
  });
}

function getConfidenceBadgeClass(confidence: number): string {
  if (confidence >= 0.75) return 'is-high';
  if (confidence >= 0.45) return 'is-mid';
  return 'is-low';
}

function getConfidenceLabel(confidence: number): string {
  const pct = Math.round(confidence * 100);
  if (confidence >= 0.75) return `高 ${pct}%`;
  if (confidence >= 0.45) return `中 ${pct}%`;
  return `低 ${pct}%`;
}

/**
 * 選択した未分類チャンネルに対して順次 AI フォルダ提案を生成する
 */
async function generateSuggestions(): Promise<void> {
  if (!latestSettings || generating) return;
  const folders = latestSettings.subscriptionFolders.folders;
  const { paths, idByPath } = buildFolderPathMaps(folders);
  if (paths.length === 0) return;

  const unassigned = getUnassignedChannels(allChannels, folders);
  const targets = unassigned.filter((ch) => pickedUnassignedKeys.has(getChannelKey(ch)));
  if (targets.length === 0) return;

  generating = true;
  abortRequested = false;
  resultRows = [];
  progress = { done: 0, total: targets.length };
  renderModal();

  const maxVideos = Math.max(1, latestSettings.aiFolderSuggest.maxVideosPerChannel || 3);

  for (const ch of targets) {
    if (abortRequested) break;
    const chKey = getChannelKey(ch);
    try {
      const preview = await fetchChannelTabPreview(ch.href, 'videos');
      const desc = (preview.description || '').slice(0, 300);
      const titles = preview.items.slice(0, maxVideos).map((i) => i.title);
      const extractedTags = extractHashtagsFromText(`${desc}\n${titles.join(' ')}`);

      const response = (await chrome.runtime.sendMessage({
        type: 'KUBEDECK_AI_SUGGEST_FOLDER',
        input: {
          folderPaths: paths,
          channelName: ch.title,
          channelDescription: desc,
          recentVideoTitles: titles,
          tags: extractedTags,
        },
      })) as AiSuggestFolderResult | undefined;

      if (response?.ok && response.suggestedFolderPath) {
        const folderId = idByPath.get(response.suggestedFolderPath) ?? folders[0].id;
        const confidence = response.confidence ?? 0.5;
        const usedFallback = Boolean(response.usedFallback);
        resultRows.push({
          channel: ch,
          channelKey: chKey,
          selected: confidence >= 0.7 && !usedFallback,
          suggestedFolderId: folderId,
          suggestedFolderPath: response.suggestedFolderPath,
          confidence,
          reason: response.reason ?? '',
          usedFallback,
          description: preview.description || '',
          recentVideos: preview.items.slice(0, 5),
          previewOpen: false,
        });
      } else {
        resultRows.push({
          channel: ch,
          channelKey: chKey,
          selected: false,
          suggestedFolderId: folders[0].id,
          suggestedFolderPath: paths[0],
          confidence: 0,
          reason: '',
          usedFallback: true,
          description: preview.description || '',
          recentVideos: preview.items.slice(0, 5),
          previewOpen: false,
          error: response?.error ?? '提案の取得に失敗しました。',
        });
      }
    } catch (err) {
      resultRows.push({
        channel: ch,
        channelKey: chKey,
        selected: false,
        suggestedFolderId: folders[0].id,
        suggestedFolderPath: paths[0],
        confidence: 0,
        reason: '',
        usedFallback: true,
        description: '',
        recentVideos: [],
        previewOpen: false,
        error: err instanceof Error ? err.message : '処理中にエラーが発生しました。',
      });
    }

    progress.done++;
    renderModal();
  }

  generating = false;
  renderModal();
}

/**
 * チェックされた提案をフォルダ設定へ一括適用する
 */
function applyCheckedSuggestions(): void {
  if (!latestSettings || !latestUpdateCallback) return;
  const accepted = resultRows.filter((r) => r.selected && r.suggestedFolderId);
  if (accepted.length === 0) return;

  const sf = latestSettings.subscriptionFolders;
  const nextFolders = sf.folders.map((folder) => {
    const adding = accepted
      .filter((r) => r.suggestedFolderId === folder.id)
      .map((r) => r.channelKey);
    if (adding.length === 0) return folder;
    const merged = Array.from(new Set([...folder.channelKeys, ...adding]));
    return { ...folder, channelKeys: merged };
  });

  latestUpdateCallback({
    subscriptionFolders: {
      ...sf,
      folders: nextFolders,
    },
  });
  closeAiFolderSuggestModal();
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderModal(): void {
  if (!modalBackdrop || !latestSettings) return;
  const settings = latestSettings;
  const folders = settings.subscriptionFolders.folders;
  const { paths, pathById } = buildFolderPathMaps(folders);

  modalBackdrop.innerHTML = '';
  const dialog = el('div', 'ytc-ai-dialog');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.addEventListener('click', (e) => e.stopPropagation());

  const header = el('div', 'ytc-rp-header');
  const titleGroup = el('div', 'ytc-ai-header-left');
  titleGroup.appendChild(el('h2', 'ytc-rp-title', 'AI フォルダ自動分類提案'));
  titleGroup.appendChild(
    el('span', 'ytc-ai-model-tag', `${settings.aiFolderSuggest.provider} / ${settings.aiFolderSuggest.model}`),
  );
  const openSettingsLink = el('button', 'ytc-ps-mini-btn', '設定を変更');
  openSettingsLink.type = 'button';
  openSettingsLink.addEventListener('click', () => {
    closeAiFolderSuggestModal();
    openSettingsModal('general');
  });
  titleGroup.appendChild(openSettingsLink);
  header.appendChild(titleGroup);
  const closeBtn = el('button', 'ytc-rp-close', '×');
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', closeAiFolderSuggestModal);
  header.appendChild(closeBtn);
  dialog.appendChild(header);

  const body = el('div', 'ytc-rp-body');

  // AI連携が無効の場合は設定画面への案内を表示
  if (!settings.aiFolderSuggest.enabled) {
    const guide = el('div', 'ytc-rp-card');
    guide.append(
      el('div', 'ytc-rp-label', 'AI 連携がオフになっています'),
      el(
        'p',
        'ytc-rp-muted',
        '自動フォルダ提案を利用するには、設定画面の「一般設定」→「AI連携（自動フォルダ提案）」を有効にして接続設定を行ってください。',
      ),
    );
    const openBtn = el('button', 'ytc-rp-btn is-primary', '設定画面を開く');
    openBtn.type = 'button';
    openBtn.addEventListener('click', () => {
      closeAiFolderSuggestModal();
      openSettingsModal('general');
    });
    guide.appendChild(openBtn);
    body.appendChild(guide);
    dialog.appendChild(body);
    modalBackdrop.appendChild(dialog);
    return;
  }

  if (folders.length === 0) {
    body.appendChild(el('div', 'ytc-rp-error', '先に分類先となるフォルダを1つ以上作成してください。'));
    dialog.appendChild(body);
    modalBackdrop.appendChild(dialog);
    return;
  }

  const unassigned = getUnassignedChannels(allChannels, folders);
  const normalizedQuery = searchFilter.trim().toLowerCase();
  const visibleUnassigned = normalizedQuery
    ? unassigned.filter((ch) => ch.title.toLowerCase().includes(normalizedQuery))
    : unassigned;

  // 未分類チャンネル選択カード
  const pickCard = el('div', 'ytc-rp-card');
  const pickHead = el('div', 'ytc-rp-row');
  pickHead.appendChild(
    el('span', 'ytc-rp-label', `未分類チャンネル（${unassigned.length} 件 / 選択 ${pickedUnassignedKeys.size} 件）`),
  );

  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.className = 'ytc-ai-search';
  searchInput.placeholder = 'チャンネル名で絞り込み...';
  searchInput.value = searchFilter;
  searchInput.disabled = generating;
  searchInput.addEventListener('input', () => {
    searchFilter = searchInput.value;
    const pos = searchInput.selectionStart ?? searchFilter.length;
    renderModal();
    const nextInput = modalBackdrop?.querySelector<HTMLInputElement>('.ytc-ai-search');
    if (nextInput) {
      nextInput.focus();
      nextInput.setSelectionRange(pos, pos);
    }
  });

  const pick10Btn = el('button', 'ytc-rp-btn', '表示中から10件選択');
  pick10Btn.type = 'button';
  pick10Btn.disabled = generating || visibleUnassigned.length === 0;
  pick10Btn.addEventListener('click', () => {
    for (const ch of visibleUnassigned.slice(0, 10)) {
      pickedUnassignedKeys.add(getChannelKey(ch));
    }
    renderModal();
  });

  const clearSelBtn = el('button', 'ytc-rp-btn', '全解除');
  clearSelBtn.type = 'button';
  clearSelBtn.disabled = generating || pickedUnassignedKeys.size === 0;
  clearSelBtn.addEventListener('click', () => {
    pickedUnassignedKeys.clear();
    renderModal();
  });

  const genBtn = el(
    'button',
    'ytc-rp-btn is-primary',
    generating ? '提案を生成中...' : `提案を生成（${pickedUnassignedKeys.size} 件）`,
  );
  genBtn.type = 'button';
  genBtn.disabled = generating || pickedUnassignedKeys.size === 0;
  genBtn.addEventListener('click', () => void generateSuggestions());

  const abortBtn = el('button', 'ytc-rp-btn is-danger', '中断');
  abortBtn.type = 'button';
  abortBtn.style.display = generating ? '' : 'none';
  abortBtn.addEventListener('click', () => {
    abortRequested = true;
  });

  pickHead.append(searchInput, pick10Btn, clearSelBtn, genBtn, abortBtn);
  pickCard.appendChild(pickHead);

  if (generating && progress.total > 0) {
    const pct = Math.round((progress.done / progress.total) * 100);
    const progRow = el('div', 'ytc-audit-progress-row');
    progRow.innerHTML = `<div class="ytc-audit-progress-wrap"><div class="ytc-audit-progress-bar" style="width:${pct}%"></div></div><span class="ytc-audit-progress-text">${progress.done} / ${progress.total}（${pct}%）</span>`;
    pickCard.appendChild(progRow);
  }

  const pickList = el('div', 'ytc-ai-pick-list');
  if (visibleUnassigned.length === 0) {
    pickList.appendChild(
      el(
        'span',
        'ytc-rp-muted',
        unassigned.length === 0
          ? '未分類のチャンネルはありません。'
          : '検索条件に一致するチャンネルがありません。',
      ),
    );
  } else {
    for (const ch of visibleUnassigned) {
      const k = getChannelKey(ch);
      const lbl = el('label', 'ytc-ai-pick-chip');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = pickedUnassignedKeys.has(k);
      cb.disabled = generating;
      cb.addEventListener('change', () => {
        if (cb.checked) pickedUnassignedKeys.add(k);
        else pickedUnassignedKeys.delete(k);
        renderModal();
      });
      lbl.append(cb, el('span', '', ch.title));
      pickList.appendChild(lbl);
    }
  }
  pickCard.appendChild(pickList);
  body.appendChild(pickCard);

  // 提案結果テーブル
  if (resultRows.length > 0) {
    const resCard = el('div', 'ytc-rp-card');
    const selectedCount = resultRows.filter((r) => r.selected).length;
    const resHead = el('div', 'ytc-rp-row');
    resHead.appendChild(el('span', 'ytc-rp-label', `提案結果（${resultRows.length} 件）`));

    const applyBtn = el(
      'button',
      'ytc-rp-btn is-primary',
      `チェックした提案を一括適用（${selectedCount} 件）`,
    );
    applyBtn.type = 'button';
    applyBtn.disabled = generating || selectedCount === 0;
    applyBtn.addEventListener('click', applyCheckedSuggestions);

    const allOpen = resultRows.every((r) => r.previewOpen);
    const toggleAllPreviewBtn = el(
      'button',
      'ytc-rp-btn',
      allOpen ? 'プレビューをすべて閉じる' : 'プレビューをすべて開く',
    );
    toggleAllPreviewBtn.type = 'button';
    toggleAllPreviewBtn.addEventListener('click', () => {
      const nextState = !allOpen;
      for (const r of resultRows) r.previewOpen = nextState;
      renderModal();
    });

    resHead.append(applyBtn, toggleAllPreviewBtn);
    resCard.appendChild(resHead);

    const table = el('div', 'ytc-ai-result-list');
    for (const row of resultRows) {
      const itemWrap = el('div', 'ytc-ai-result-item');
      const tr = el('div', 'ytc-ai-result-row');

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = row.selected;
      cb.addEventListener('change', () => {
        row.selected = cb.checked;
        renderModal();
      });

      const chUrl = row.channel.href.startsWith('http')
        ? row.channel.href
        : `https://www.youtube.com${row.channel.href.startsWith('/') ? '' : '/'}${row.channel.href}`;

      const chCell = el('div', 'ytc-ai-ch-cell');
      const chLink = document.createElement('a');
      chLink.className = 'ytc-ai-ch-name';
      chLink.href = chUrl;
      chLink.target = '_blank';
      chLink.rel = 'noopener noreferrer';
      chLink.textContent = row.channel.title;

      const previewBtn = el(
        'button',
        `ytc-ps-mini-btn ytc-ai-preview-toggle${row.previewOpen ? ' is-open' : ''}`,
        row.previewOpen ? '閉じる' : '中身を確認',
      );
      previewBtn.type = 'button';
      previewBtn.addEventListener('click', () => {
        row.previewOpen = !row.previewOpen;
        renderModal();
      });
      chCell.append(chLink, previewBtn);

      const sel = document.createElement('select');
      sel.className = 'ytc-rp-select';
      for (const folder of folders) {
        const o = document.createElement('option');
        o.value = folder.id;
        o.textContent = pathById.get(folder.id) ?? folder.name;
        o.selected = row.suggestedFolderId === folder.id;
        sel.appendChild(o);
      }
      sel.addEventListener('change', () => {
        row.suggestedFolderId = sel.value;
        row.suggestedFolderPath = pathById.get(sel.value) ?? paths[0];
        row.selected = true;
        renderModal();
      });

      const meta = el('div', 'ytc-ai-meta');
      if (row.error) {
        meta.appendChild(el('span', 'ytc-ai-conf is-low', 'エラー'));
        meta.appendChild(el('span', 'ytc-ai-reason', row.error));
      } else {
        meta.appendChild(
          el('span', `ytc-ai-conf ${getConfidenceBadgeClass(row.confidence)}`, getConfidenceLabel(row.confidence)),
        );
        meta.appendChild(el('span', 'ytc-ai-reason', row.reason));
      }

      tr.append(cb, chCell, sel, meta);
      itemWrap.appendChild(tr);

      // 展開時：チャンネル概要文と直近動画プレビュー
      if (row.previewOpen) {
        const preview = el('div', 'ytc-ai-preview');

        const descRow = el('div', 'ytc-ai-preview-desc-row');
        const descText = el(
          'p',
          'ytc-ai-preview-desc',
          row.description.trim() ? row.description.trim().slice(0, 300) : '概要文なし',
        );
        const openChLink = document.createElement('a');
        openChLink.className = 'ytc-ai-open-ch';
        openChLink.href = chUrl;
        openChLink.target = '_blank';
        openChLink.rel = 'noopener noreferrer';
        openChLink.textContent = 'チャンネルを開く ↗';
        descRow.append(descText, openChLink);
        preview.appendChild(descRow);

        if (row.recentVideos.length > 0) {
          const videosGrid = el('div', 'ytc-ai-preview-videos');
          for (const v of row.recentVideos) {
            const card = document.createElement('a');
            card.className = 'ytc-ai-preview-card';
            card.href = v.watchUrl.startsWith('http')
              ? v.watchUrl
              : `https://www.youtube.com${v.watchUrl.startsWith('/') ? '' : '/'}${v.watchUrl}`;
            card.target = '_blank';
            card.rel = 'noopener noreferrer';

            const thumbWrap = el('div', 'ytc-ai-preview-thumb');
            const img = document.createElement('img');
            img.src = v.thumbnailUrl;
            img.alt = v.title;
            img.loading = 'lazy';
            thumbWrap.appendChild(img);
            if (v.durationText) {
              thumbWrap.appendChild(el('span', 'ytc-ai-preview-dur', v.durationText));
            }

            card.append(thumbWrap, el('div', 'ytc-ai-preview-title', v.title));
            videosGrid.appendChild(card);
          }
          preview.appendChild(videosGrid);
        } else {
          preview.appendChild(el('div', 'ytc-rp-muted', '直近動画の情報が取得できませんでした。'));
        }

        itemWrap.appendChild(preview);
      }

      table.appendChild(itemWrap);
    }
    resCard.appendChild(table);
    body.appendChild(resCard);
  }

  dialog.appendChild(body);
  modalBackdrop.appendChild(dialog);
}

/**
 * AI フォルダ提案モーダルを開く
 */
export function openAiFolderSuggestModal(
  channels: SubscribedChannelItem[],
  settings: ExtensionSettings,
  updateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  ensureModalsCss();
  allChannels = channels;
  latestSettings = settings;
  latestUpdateCallback = updateSettings;
  resultRows = [];
  pickedUnassignedKeys.clear();
  generating = false;
  abortRequested = false;

  // 初期表示で先頭10件を仮選択して操作しやすくする
  const unassigned = getUnassignedChannels(channels, settings.subscriptionFolders.folders);
  for (const ch of unassigned.slice(0, 10)) {
    pickedUnassignedKeys.add(getChannelKey(ch));
  }

  if (!modalBackdrop) {
    modalBackdrop = document.createElement('div');
    modalBackdrop.id = MODAL_ID;
    modalBackdrop.addEventListener('click', closeAiFolderSuggestModal);
    document.body.appendChild(modalBackdrop);
  }

  if (!keydownHandler) {
    keydownHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAiFolderSuggestModal();
    };
    window.addEventListener('keydown', keydownHandler, true);
  }

  renderModal();
}

/**
 * AI フォルダ提案モーダルを閉じる
 */
export function closeAiFolderSuggestModal(): void {
  abortRequested = true;
  if (modalBackdrop) {
    modalBackdrop.remove();
    modalBackdrop = null;
  }
  if (keydownHandler) {
    window.removeEventListener('keydown', keydownHandler, true);
    keydownHandler = null;
  }
}
