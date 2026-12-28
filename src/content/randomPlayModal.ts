import { ensureModalsCss } from './lazyStyles';
import {
  DigestQueuePreset,
  ExtensionSettings,
  RandomPlayFilter,
  SubscriptionFolder,
} from '../shared/types';
import { appendVideoToDigestQueue, runDigestQueuePreset } from './digestQueue';
import { fetchPlaylistVideos } from './playlistFetcher';
import { fetchSubscriptionFeedVideos, SubscriptionVideoItem } from './subscriptionsFetcher';

const MODAL_ID = 'ytc-random-play-backdrop';
const RECENT_HISTORY_LIMIT = 20;

interface CandidateVideo {
  videoId: string;
  title: string;
  channelName: string;
  channelUrl: string;
  channelId?: string;
  watchUrl: string;
  thumbnailUrl: string;
  durationText: string;
  durationSeconds: number | null;
  publishedText: string;
  ageSeconds: number | null;
  isLive: boolean;
  isShort: boolean;
  watchedPercent?: number;
}

let modalBackdrop: HTMLElement | null = null;
let keydownHandler: ((e: KeyboardEvent) => void) | null = null;
let latestSettings: ExtensionSettings | null = null;
let latestUpdateCallback: ((patch: Partial<ExtensionSettings>) => void) | null = null;

/** セッション内の直近20件の排出履歴 */
let recentRolledIds: string[] = [];
let instantPlayEnabled = false;
let rolling = false;
let errorText: string | null = null;
let currentResult: CandidateVideo | null = null;
let selectedPresetId = '';
let customCandidatesOverride: SubscriptionVideoItem[] | null = null;
let customSourceLabelOverride = '';

let activeMode: 'random' | 'digest' = 'random';
let draftFilter: RandomPlayFilter = createDefaultDraft();
let draftDigest: DigestQueuePreset = createDefaultDigestDraft();

function createDefaultDigestDraft(initialFolderId?: string): DigestQueuePreset {
  return {
    id: '',
    name: '',
    folderIds: initialFolderId ? [initialFolderId] : [],
    unwatchedOnly: true,
    publishedWithinHours: 72,
    maxItems: 10,
    sortOrder: 'newest',
    excludeShorts: true,
  };
}

function createDefaultDraft(initialFolderId?: string): RandomPlayFilter {
  return {
    id: '',
    name: '',
    folderIds: initialFolderId ? [initialFolderId] : [],
    includeWatchLater: false,
    unwatchedOnly: true,
    excludeShorts: true,
    excludeLive: true,
  };
}

function normalizeKey(raw: string): string {
  return raw.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
}

/**
 * "M:SS" / "H:MM:SS" を秒数へ変換する
 */
function parseDurationSeconds(text: string): number | null {
  if (!text) return null;
  const cleaned = text.trim();
  if (!/^\d{1,2}:\d{2}(?::\d{2})?$/.test(cleaned)) return null;
  const parts = cleaned.split(':').map(Number);
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function collectFolderChannelKeys(
  allFolders: SubscriptionFolder[],
  folderIds: string[],
): Set<string> {
  const keys = new Set<string>();
  const byParent = new Map<string | null, SubscriptionFolder[]>();
  for (const f of allFolders) {
    const p = f.parentId ?? null;
    const list = byParent.get(p) ?? [];
    list.push(f);
    byParent.set(p, list);
  }
  const visit = (id: string) => {
    const folder = allFolders.find((f) => f.id === id);
    if (!folder) return;
    for (const k of folder.channelKeys) keys.add(normalizeKey(k));
    for (const child of byParent.get(id) ?? []) visit(child.id);
  };
  for (const fid of folderIds) visit(fid);
  return keys;
}

function toCandidateFromSub(v: SubscriptionVideoItem): CandidateVideo {
  return {
    videoId: v.videoId,
    title: v.title,
    channelName: v.channelName,
    channelUrl: v.channelUrl,
    channelId: v.channelId,
    watchUrl: v.watchUrl,
    thumbnailUrl: v.thumbnailUrl,
    durationText: v.durationText,
    durationSeconds: parseDurationSeconds(v.durationText),
    publishedText: v.publishedText,
    ageSeconds: v.ageSeconds,
    isLive: v.isLive,
    isShort: v.isShort,
    watchedPercent: v.watchedPercent,
  };
}

/**
 * 条件に合致する候補から直近20件の排出履歴を除外してランダムに1本選出する
 */
async function rollRandomVideo(): Promise<void> {
  if (!latestSettings || rolling) return;
  rolling = true;
  errorText = null;
  renderModal();

  try {
    const candidatesMap = new Map<string, CandidateVideo>();

    if (customCandidatesOverride) {
      for (const v of customCandidatesOverride) {
        if (v.isUpcoming) continue;
        candidatesMap.set(v.videoId, toCandidateFromSub(v));
      }
    } else {
      const feedVideos = await fetchSubscriptionFeedVideos(false);
      const folderKeys =
        draftFilter.folderIds.length > 0
          ? collectFolderChannelKeys(latestSettings.subscriptionFolders.folders, draftFilter.folderIds)
          : null;

      for (const v of feedVideos) {
        if (v.isUpcoming) continue;
        if (folderKeys && folderKeys.size > 0) {
          const match =
            (v.channelId && folderKeys.has(normalizeKey(`/channel/${v.channelId}`))) ||
            (v.channelId && folderKeys.has(normalizeKey(v.channelId))) ||
            (v.channelUrl && folderKeys.has(normalizeKey(v.channelUrl)));
          if (!match) continue;
        }
        candidatesMap.set(v.videoId, toCandidateFromSub(v));
      }
    }

    if (draftFilter.includeWatchLater) {
      try {
        const wlVideos = await fetchPlaylistVideos('WL');
        for (const wv of wlVideos) {
          if (!wv.videoId || candidatesMap.has(wv.videoId)) continue;
          candidatesMap.set(wv.videoId, {
            videoId: wv.videoId,
            title: wv.title,
            channelName: wv.channelName,
            channelUrl: '',
            watchUrl: wv.watchUrl || `/watch?v=${wv.videoId}`,
            thumbnailUrl: wv.thumbnailUrl,
            durationText: wv.durationText,
            durationSeconds: parseDurationSeconds(wv.durationText),
            publishedText: '後で見る',
            ageSeconds: null,
            isLive: false,
            isShort: Boolean(wv.watchUrl?.includes('/shorts/')),
          });
        }
      } catch {
        // 「後で見る」が取得できない場合は無視して続行
      }
    }

    const localSeenIds = new Set(latestSettings.customNotifications.seenVideoIds);

    const filtered = Array.from(candidatesMap.values()).filter((item) => {
      if (draftFilter.excludeShorts && item.isShort) return false;
      if (draftFilter.excludeLive && item.isLive) return false;
      if (draftFilter.unwatchedOnly) {
        if (typeof item.watchedPercent === 'number' && item.watchedPercent >= 20) return false;
        if (localSeenIds.has(item.videoId)) return false;
      }
      if (draftFilter.minDurationSec !== undefined && draftFilter.minDurationSec > 0) {
        if (item.durationSeconds === null || item.durationSeconds < draftFilter.minDurationSec) {
          return false;
        }
      }
      if (draftFilter.maxDurationSec !== undefined && draftFilter.maxDurationSec > 0) {
        if (item.durationSeconds === null || item.durationSeconds > draftFilter.maxDurationSec) {
          return false;
        }
      }
      if (draftFilter.publishedWithinDays !== undefined && draftFilter.publishedWithinDays > 0) {
        const maxAge = draftFilter.publishedWithinDays * 86400;
        if (item.ageSeconds !== null && item.ageSeconds > maxAge) {
          return false;
        }
      }
      return true;
    });

    if (filtered.length === 0) {
      currentResult = null;
      errorText = '指定条件に該当する動画が見つかりませんでした。条件を緩めてみてください。';
      return;
    }

    const recentSet = new Set(recentRolledIds);
    const pool = filtered.filter((x) => !recentSet.has(x.videoId));
    const finalPool = pool.length > 0 ? pool : filtered;
    const picked = finalPool[Math.floor(Math.random() * finalPool.length)];

    recentRolledIds = [picked.videoId, ...recentRolledIds.filter((id) => id !== picked.videoId)].slice(
      0,
      RECENT_HISTORY_LIMIT,
    );
    currentResult = picked;

    if (instantPlayEnabled) {
      closeRandomPlayModal();
      location.href = `/watch?v=${encodeURIComponent(picked.videoId)}`;
    }
  } catch (err) {
    errorText = err instanceof Error ? err.message : '抽選中にエラーが発生しました。';
  } finally {
    rolling = false;
    if (modalBackdrop) renderModal();
  }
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

  modalBackdrop.innerHTML = '';
  const dialog = el('div', 'ytc-rp-dialog');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-label', 'おまかせ再生');
  dialog.addEventListener('click', (e) => e.stopPropagation());

  // ヘッダー
  const header = el('div', 'ytc-rp-header');
  header.appendChild(el('h2', 'ytc-rp-title', 'おまかせ・まとめて再生'));
  const closeBtn = el('button', 'ytc-rp-close', '×');
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', closeRandomPlayModal);
  header.appendChild(closeBtn);
  dialog.appendChild(header);

  // モード切替タブ（1本おまかせ抽選 / まとめて消化キュー）
  const modeTabs = el('div', 'ytc-rp-mode-tabs');
  modeTabs.setAttribute('role', 'tablist');

  const randomTabBtn = el(
    'button',
    `ytc-rp-mode-tab${activeMode === 'random' ? ' is-active' : ''}`,
    '1本おまかせ抽選',
  );
  randomTabBtn.type = 'button';
  randomTabBtn.setAttribute('role', 'tab');
  randomTabBtn.setAttribute('aria-selected', String(activeMode === 'random'));
  randomTabBtn.addEventListener('click', () => {
    activeMode = 'random';
    errorText = null;
    renderModal();
  });

  const digestTabBtn = el(
    'button',
    `ytc-rp-mode-tab${activeMode === 'digest' ? ' is-active' : ''}`,
    'まとめて消化キュー',
  );
  digestTabBtn.type = 'button';
  digestTabBtn.setAttribute('role', 'tab');
  digestTabBtn.setAttribute('aria-selected', String(activeMode === 'digest'));
  digestTabBtn.addEventListener('click', () => {
    activeMode = 'digest';
    errorText = null;
    renderModal();
  });

  modeTabs.append(randomTabBtn, digestTabBtn);
  dialog.appendChild(modeTabs);

  const body = el('div', 'ytc-rp-body');

  if (activeMode === 'digest') {
    // 保存済み消化キュープリセット
    if (settings.digestQueuePresets.length > 0) {
      const savedCard = el('div', 'ytc-rp-card');
      savedCard.appendChild(el('div', 'ytc-rp-label', '保存済みプリセット（ワンクリック実行）'));
      const presetList = el('div', 'ytc-rp-chips');
      for (const preset of settings.digestQueuePresets) {
        const pBtn = el('button', 'ytc-rp-btn is-primary', `▶ ${preset.name}`);
        pBtn.type = 'button';
        pBtn.addEventListener('click', () => {
          closeRandomPlayModal();
          void runDigestQueuePreset(preset, settings);
        });
        presetList.appendChild(pBtn);
      }
      savedCard.appendChild(presetList);
      body.appendChild(savedCard);
    }

    // 都度条件指定で消化キューを生成
    const digestCard = el('div', 'ytc-rp-card');
    digestCard.appendChild(
      el('div', 'ytc-rp-label', '対象フォルダ（未選択＝全登録チャンネル）'),
    );
    const dFolderChips = el('div', 'ytc-rp-chips');
    for (const folder of settings.subscriptionFolders.folders) {
      const active = draftDigest.folderIds.includes(folder.id);
      const chip = el('button', `ytc-rp-chip${active ? ' is-active' : ''}`, folder.name);
      chip.type = 'button';
      chip.addEventListener('click', () => {
        draftDigest.folderIds = active
          ? draftDigest.folderIds.filter((id) => id !== folder.id)
          : [...draftDigest.folderIds, folder.id];
        renderModal();
      });
      dFolderChips.appendChild(chip);
    }
    if (settings.subscriptionFolders.folders.length === 0) {
      dFolderChips.appendChild(
        el('span', 'ytc-rp-muted', 'フォルダが未作成のため全登録チャンネルが対象です'),
      );
    }
    digestCard.appendChild(dFolderChips);

    const optRow = el('div', 'ytc-rp-row');

    const periodSelect = document.createElement('select');
    periodSelect.className = 'ytc-rp-select';
    for (const p of [
      { label: '直近24時間', hours: 24 },
      { label: '直近3日間', hours: 72 },
      { label: '直近7日間', hours: 168 },
      { label: '直近30日間', hours: 720 },
    ]) {
      const o = document.createElement('option');
      o.value = String(p.hours);
      o.textContent = p.label;
      o.selected = draftDigest.publishedWithinHours === p.hours;
      periodSelect.appendChild(o);
    }
    periodSelect.addEventListener('change', () => {
      draftDigest.publishedWithinHours = Number(periodSelect.value) || 72;
    });

    const maxSelect = document.createElement('select');
    maxSelect.className = 'ytc-rp-select';
    for (const n of [5, 10, 15, 20, 30]) {
      const o = document.createElement('option');
      o.value = String(n);
      o.textContent = `最大 ${n} 本`;
      o.selected = draftDigest.maxItems === n;
      maxSelect.appendChild(o);
    }
    maxSelect.addEventListener('change', () => {
      draftDigest.maxItems = Number(maxSelect.value) || 10;
    });

    const sortSelect = document.createElement('select');
    sortSelect.className = 'ytc-rp-select';
    for (const s of [
      { value: 'newest', label: '新着順' },
      { value: 'oldest', label: '古い順' },
      { value: 'folderOrder', label: 'フォルダ順' },
      { value: 'shuffle', label: 'シャッフル' },
    ] as const) {
      const o = document.createElement('option');
      o.value = s.value;
      o.textContent = s.label;
      o.selected = draftDigest.sortOrder === s.value;
      sortSelect.appendChild(o);
    }
    sortSelect.addEventListener('change', () => {
      draftDigest.sortOrder = sortSelect.value as DigestQueuePreset['sortOrder'];
    });

    optRow.append(periodSelect, maxSelect, sortSelect);
    digestCard.appendChild(optRow);

    const dChecks = el('div', 'ytc-rp-checks');
    const addDigestCheck = (labelText: string, checked: boolean, onChange: (v: boolean) => void) => {
      const lbl = el('label', 'ytc-rp-check');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = checked;
      cb.addEventListener('change', () => onChange(cb.checked));
      lbl.append(cb, el('span', '', labelText));
      dChecks.appendChild(lbl);
    };
    addDigestCheck('未視聴のみ', draftDigest.unwatchedOnly, (v) => (draftDigest.unwatchedOnly = v));
    addDigestCheck('Shorts を除外', draftDigest.excludeShorts, (v) => (draftDigest.excludeShorts = v));
    digestCard.appendChild(dChecks);

    const dNameRow = el('div', 'ytc-rp-row');
    const dNameInput = document.createElement('input');
    dNameInput.type = 'text';
    dNameInput.className = 'ytc-rp-input';
    dNameInput.placeholder = 'プリセット名（保存する場合・例: 朝のニュース）';
    dNameInput.value = draftDigest.name;
    dNameInput.addEventListener('input', () => {
      draftDigest.name = dNameInput.value;
    });

    const saveDigestBtn = el('button', 'ytc-rp-btn', 'プリセット保存');
    saveDigestBtn.type = 'button';
    saveDigestBtn.addEventListener('click', () => {
      const trimmed = draftDigest.name.trim();
      if (!trimmed) {
        errorText = '保存するプリセット名を入力してください。';
        renderModal();
        return;
      }
      const nextPreset: DigestQueuePreset = {
        ...draftDigest,
        id: `dq_${Date.now()}`,
        name: trimmed,
        folderIds: [...draftDigest.folderIds],
      };
      latestUpdateCallback?.({
        digestQueuePresets: [...settings.digestQueuePresets, nextPreset],
      });
      draftDigest.name = '';
      errorText = null;
      renderModal();
    });
    dNameRow.append(dNameInput, saveDigestBtn);
    digestCard.appendChild(dNameRow);

    const runRow = el('div', 'ytc-rp-roll-row');
    const runBtn = el('button', 'ytc-rp-btn is-primary is-lg', '▶ キューを生成して連続再生');
    runBtn.type = 'button';
    runBtn.addEventListener('click', () => {
      const tempPreset: DigestQueuePreset = {
        ...draftDigest,
        id: `dq_tmp_${Date.now()}`,
        name: draftDigest.name.trim() || '消化キュー',
        folderIds: [...draftDigest.folderIds],
      };
      closeRandomPlayModal();
      void runDigestQueuePreset(tempPreset, settings);
    });
    runRow.appendChild(runBtn);
    digestCard.appendChild(runRow);

    body.appendChild(digestCard);
    if (errorText) {
      body.appendChild(el('div', 'ytc-rp-error', errorText));
    }
    dialog.appendChild(body);
    modalBackdrop.appendChild(dialog);
    return;
  }

  // プリセット操作バー
  const presetCard = el('div', 'ytc-rp-card');
  const presetRow = el('div', 'ytc-rp-row');
  const presetSelect = document.createElement('select');
  presetSelect.className = 'ytc-rp-select';
  const emptyOpt = document.createElement('option');
  emptyOpt.value = '';
  emptyOpt.textContent = 'プリセットを選択...';
  emptyOpt.selected = !selectedPresetId;
  presetSelect.appendChild(emptyOpt);
  for (const preset of settings.randomPlayFilters) {
    const o = document.createElement('option');
    o.value = preset.id;
    o.textContent = preset.name;
    o.selected = selectedPresetId === preset.id;
    presetSelect.appendChild(o);
  }
  presetSelect.addEventListener('change', () => {
    selectedPresetId = presetSelect.value;
    const found = settings.randomPlayFilters.find((p) => p.id === selectedPresetId);
    if (found) {
      draftFilter = { ...found, folderIds: [...found.folderIds] };
      renderModal();
    }
  });

  const nameInput = document.createElement('input');
  nameInput.type = 'text';
  nameInput.className = 'ytc-rp-input';
  nameInput.placeholder = 'プリセット名（例: 作業用30分）';
  nameInput.value = draftFilter.name;
  nameInput.addEventListener('input', () => {
    draftFilter.name = nameInput.value;
  });

  const savePresetBtn = el('button', 'ytc-rp-btn', '保存');
  savePresetBtn.type = 'button';
  savePresetBtn.addEventListener('click', () => {
    const trimmedName = draftFilter.name.trim();
    if (!trimmedName) {
      errorText = 'プリセット名を入力してください。';
      renderModal();
      return;
    }
    const id = selectedPresetId || `rp_${Date.now()}`;
    const saved: RandomPlayFilter = {
      ...draftFilter,
      id,
      name: trimmedName,
      folderIds: [...draftFilter.folderIds],
    };
    const nextList = settings.randomPlayFilters.some((p) => p.id === id)
      ? settings.randomPlayFilters.map((p) => (p.id === id ? saved : p))
      : [...settings.randomPlayFilters, saved];
    selectedPresetId = id;
    latestUpdateCallback?.({ randomPlayFilters: nextList });
    errorText = null;
    renderModal();
  });

  const delPresetBtn = el('button', 'ytc-rp-btn is-danger', '削除');
  delPresetBtn.type = 'button';
  delPresetBtn.disabled = !selectedPresetId;
  delPresetBtn.addEventListener('click', () => {
    if (!selectedPresetId) return;
    const nextList = settings.randomPlayFilters.filter((p) => p.id !== selectedPresetId);
    selectedPresetId = '';
    draftFilter = createDefaultDraft();
    latestUpdateCallback?.({ randomPlayFilters: nextList });
    renderModal();
  });

  presetRow.append(presetSelect, nameInput, savePresetBtn, delPresetBtn);
  presetCard.appendChild(presetRow);
  body.appendChild(presetCard);

  // 条件設定カード
  const filterCard = el('div', 'ytc-rp-card');

  // 対象フォルダ
  filterCard.appendChild(
    el(
      'div',
      'ytc-rp-label',
      customSourceLabelOverride
        ? `対象ソース: ${customSourceLabelOverride}（${customCandidatesOverride?.length ?? 0}本）`
        : '対象ソース（未選択＝全登録チャンネル）',
    ),
  );
  const folderChips = el('div', 'ytc-rp-chips');
  for (const folder of settings.subscriptionFolders.folders) {
    const active = draftFilter.folderIds.includes(folder.id);
    const chip = el('button', `ytc-rp-chip${active ? ' is-active' : ''}`, folder.name);
    chip.type = 'button';
    chip.addEventListener('click', () => {
      draftFilter.folderIds = active
        ? draftFilter.folderIds.filter((id) => id !== folder.id)
        : [...draftFilter.folderIds, folder.id];
      renderModal();
    });
    folderChips.appendChild(chip);
  }
  if (settings.subscriptionFolders.folders.length === 0) {
    folderChips.appendChild(el('span', 'ytc-rp-muted', 'フォルダが未作成のため全登録チャンネルが対象です'));
  }
  filterCard.appendChild(folderChips);

  // 動画尺プリセット
  filterCard.appendChild(el('div', 'ytc-rp-label', '動画尺'));
  const durRow = el('div', 'ytc-rp-row');
  const durPresets = [
    { label: 'すべて', min: undefined, max: undefined },
    { label: '〜10分', min: undefined, max: 600 },
    { label: '10〜30分', min: 600, max: 1800 },
    { label: '30分〜', min: 1800, max: undefined },
  ];
  for (const dp of durPresets) {
    const active = draftFilter.minDurationSec === dp.min && draftFilter.maxDurationSec === dp.max;
    const chip = el('button', `ytc-rp-chip${active ? ' is-active' : ''}`, dp.label);
    chip.type = 'button';
    chip.addEventListener('click', () => {
      draftFilter.minDurationSec = dp.min;
      draftFilter.maxDurationSec = dp.max;
      renderModal();
    });
    durRow.appendChild(chip);
  }
  const minInput = document.createElement('input');
  minInput.type = 'number';
  minInput.className = 'ytc-rp-input is-narrow';
  minInput.placeholder = '最小秒';
  minInput.min = '0';
  minInput.value = draftFilter.minDurationSec !== undefined ? String(draftFilter.minDurationSec) : '';
  minInput.addEventListener('change', () => {
    const v = Number(minInput.value);
    draftFilter.minDurationSec = minInput.value && Number.isFinite(v) && v >= 0 ? Math.floor(v) : undefined;
  });

  const maxInput = document.createElement('input');
  maxInput.type = 'number';
  maxInput.className = 'ytc-rp-input is-narrow';
  maxInput.placeholder = '最大秒';
  maxInput.min = '0';
  maxInput.value = draftFilter.maxDurationSec !== undefined ? String(draftFilter.maxDurationSec) : '';
  maxInput.addEventListener('change', () => {
    const v = Number(maxInput.value);
    draftFilter.maxDurationSec = maxInput.value && Number.isFinite(v) && v >= 0 ? Math.floor(v) : undefined;
  });
  durRow.append(minInput, el('span', 'ytc-rp-muted', '〜'), maxInput);
  filterCard.appendChild(durRow);

  // 投稿期間
  filterCard.appendChild(el('div', 'ytc-rp-label', '投稿期間'));
  const periodRow = el('div', 'ytc-rp-chips');
  for (const p of [
    { label: '今日', days: 1 },
    { label: '今週', days: 7 },
    { label: '今月', days: 30 },
    { label: '過去1年', days: 365 },
    { label: '全期間', days: undefined },
  ]) {
    const active = draftFilter.publishedWithinDays === p.days;
    const chip = el('button', `ytc-rp-chip${active ? ' is-active' : ''}`, p.label);
    chip.type = 'button';
    chip.addEventListener('click', () => {
      draftFilter.publishedWithinDays = p.days;
      renderModal();
    });
    periodRow.appendChild(chip);
  }
  filterCard.appendChild(periodRow);

  // チェックボックスオプション
  const checks = el('div', 'ytc-rp-checks');
  const addCheck = (labelText: string, checked: boolean, onChange: (v: boolean) => void) => {
    const lbl = el('label', 'ytc-rp-check');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = checked;
    cb.addEventListener('change', () => onChange(cb.checked));
    lbl.append(cb, el('span', '', labelText));
    checks.appendChild(lbl);
  };
  addCheck('未視聴のみ', draftFilter.unwatchedOnly, (v) => (draftFilter.unwatchedOnly = v));
  addCheck('後で見るを含める', Boolean(draftFilter.includeWatchLater), (v) => (draftFilter.includeWatchLater = v));
  addCheck('Shorts を除外', draftFilter.excludeShorts, (v) => (draftFilter.excludeShorts = v));
  addCheck('ライブ・アーカイブを除外', draftFilter.excludeLive, (v) => (draftFilter.excludeLive = v));
  addCheck('ワンクリック即再生', instantPlayEnabled, (v) => (instantPlayEnabled = v));
  filterCard.appendChild(checks);

  // 抽選ボタン
  const rollRow = el('div', 'ytc-rp-roll-row');
  const rollBtn = el(
    'button',
    'ytc-rp-btn is-primary is-lg',
    rolling ? '抽選中...' : currentResult ? '引き直す' : 'おまかせで1本選ぶ',
  );
  rollBtn.type = 'button';
  rollBtn.disabled = rolling;
  rollBtn.addEventListener('click', () => {
    void rollRandomVideo();
  });
  rollRow.appendChild(rollBtn);
  rollRow.appendChild(
    el('span', 'ytc-rp-muted', `直近除外履歴: ${recentRolledIds.length} / ${RECENT_HISTORY_LIMIT} 件`),
  );
  filterCard.appendChild(rollRow);
  body.appendChild(filterCard);

  if (errorText) {
    body.appendChild(el('div', 'ytc-rp-error', errorText));
  }

  // 結果プレビュー
  if (currentResult) {
    const res = currentResult;
    const resCard = el('div', 'ytc-rp-result');
    const thumbWrap = el('div', 'ytc-rp-thumb-wrap');
    const img = document.createElement('img');
    img.src = res.thumbnailUrl;
    img.alt = res.title;
    thumbWrap.appendChild(img);
    if (res.durationText) {
      thumbWrap.appendChild(el('span', 'ytc-rp-duration', res.durationText));
    }

    const info = el('div', 'ytc-rp-res-info');
    info.appendChild(el('div', 'ytc-rp-res-title', res.title));
    info.appendChild(el('div', 'ytc-rp-res-meta', `${res.channelName} ・ ${res.publishedText}`));

    const resActions = el('div', 'ytc-rp-row');
    const playBtn = el('button', 'ytc-rp-btn is-primary', '今すぐ再生');
    playBtn.type = 'button';
    playBtn.addEventListener('click', () => {
      closeRandomPlayModal();
      location.href = `/watch?v=${encodeURIComponent(res.videoId)}`;
    });

    const rerollBtn = el('button', 'ytc-rp-btn', '引き直し');
    rerollBtn.type = 'button';
    rerollBtn.disabled = rolling;
    rerollBtn.addEventListener('click', () => {
      void rollRandomVideo();
    });

    const queueBtn = el('button', 'ytc-rp-btn', 'Deckキューに追加');
    queueBtn.type = 'button';
    queueBtn.addEventListener('click', () => {
      void appendVideoToDigestQueue({
        videoId: res.videoId,
        title: res.title,
        channelName: res.channelName,
        thumbnailUrl: res.thumbnailUrl,
        watchUrl: res.watchUrl,
        durationText: res.durationText,
        publishedText: res.publishedText,
      });
    });

    resActions.append(playBtn, rerollBtn, queueBtn);
    info.appendChild(resActions);
    resCard.append(thumbWrap, info);
    body.appendChild(resCard);
  }

  dialog.appendChild(body);
  modalBackdrop.appendChild(dialog);
}

/**
 * おまかせ再生モーダルを開く
 */
export function openRandomPlayModal(
  settings: ExtensionSettings,
  updateSettings: (patch: Partial<ExtensionSettings>) => void,
  options?: {
    initialFolderId?: string;
    initialPresetId?: string;
    initialMode?: 'random' | 'digest';
    customCandidates?: SubscriptionVideoItem[];
    customSourceLabel?: string;
  },
): void {
  ensureModalsCss();
  latestSettings = settings;
  latestUpdateCallback = updateSettings;
  activeMode = options?.initialMode ?? 'random';
  errorText = null;
  currentResult = null;
  customCandidatesOverride = options?.customCandidates ?? null;
  customSourceLabelOverride = options?.customSourceLabel ?? '';
  const presetMatch = options?.initialPresetId
    ? settings.randomPlayFilters.find((p) => p.id === options.initialPresetId)
    : undefined;
  if (presetMatch) {
    selectedPresetId = presetMatch.id;
    draftFilter = { ...presetMatch, folderIds: [...presetMatch.folderIds] };
  } else {
    selectedPresetId = '';
    draftFilter = createDefaultDraft(options?.initialFolderId);
  }
  draftDigest = createDefaultDigestDraft(options?.initialFolderId);

  if (!modalBackdrop) {
    modalBackdrop = document.createElement('div');
    modalBackdrop.id = MODAL_ID;
    modalBackdrop.addEventListener('click', closeRandomPlayModal);
    document.body.appendChild(modalBackdrop);
  }

  if (!keydownHandler) {
    keydownHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRandomPlayModal();
    };
    window.addEventListener('keydown', keydownHandler, true);
  }

  renderModal();
}

/**
 * おまかせ再生モーダルを閉じる
 */
export function closeRandomPlayModal(): void {
  if (modalBackdrop) {
    modalBackdrop.remove();
    modalBackdrop = null;
  }
  if (keydownHandler) {
    window.removeEventListener('keydown', keydownHandler, true);
    keydownHandler = null;
  }
}
