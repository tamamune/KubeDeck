import { loadWatchStats } from '../shared/storage';
import { TA_KEY_KEY } from '../shared/taTypes';
import type { YtApiQuotaStatus } from '../background/trendingRankingService';
import { ensureModalsCss } from './lazyStyles';
import {
  ExtensionSettings,
  SmartFolderDefinition,
  SmartFolderRuleType,
  SubscriptionFolder,
  WatchStatsStore,
} from '../shared/types';
import { SubscriptionVideoItem } from './subscriptionsFetcher';

const EDITOR_MODAL_ID = 'ytc-smart-folder-modal';
const CACHE_TTL_MS = 5 * 60 * 1000;

/** 組み込み「過去7日間のリスト」スマートフォルダID */
export const WEEKLY_SUBS_SMART_FOLDER_ID = 'smart_weekly_subs';

/** 組み込み「急上昇ミュージック」スマートフォルダID */
export const TRENDING_MUSIC_SMART_FOLDER_ID = 'smart_trending_music';

/** 組み込みスマートフォルダの初期プリセット */
export const DEFAULT_BUILT_IN_SMART_FOLDERS: SmartFolderDefinition[] = [
  {
    id: 'smart_top_watched',
    name: 'よく見るチャンネル Top 20',
    icon: '★',
    enabled: true,
    builtIn: true,
    ruleType: 'topWatchedChannels',
    params: {
      topChannelCount: 20,
      statsRangeMonths: 3,
      excludeShorts: true,
      excludeLive: false,
      groupByDate: true,
    },
  },
  {
    id: WEEKLY_SUBS_SMART_FOLDER_ID,
    name: '過去7日間のリスト',
    icon: '7d',
    enabled: true,
    builtIn: true,
    ruleType: 'recentUploads',
    params: {
      publishedWithinHours: 168,
      excludeShorts: false,
      excludeLive: false,
      groupByDate: true,
    },
  },
  {
    id: 'smart_recent_24h',
    name: '直近24時間の新着',
    icon: '24h',
    enabled: true,
    builtIn: true,
    ruleType: 'recentUploads',
    params: {
      publishedWithinHours: 24,
      excludeShorts: true,
      excludeLive: false,
      groupByDate: true,
    },
  },
  {
    id: 'smart_unwatched_long',
    name: '未視聴の長尺動画（30分+）',
    icon: '30m+',
    enabled: true,
    builtIn: true,
    ruleType: 'unwatchedLongVideos',
    params: {
      minDurationSec: 1800,
      unwatchedOnly: true,
      excludeShorts: true,
      excludeLive: true,
      groupByDate: true,
    },
  },
  {
    id: 'smart_keyword_watch',
    name: 'タグ・キーワード指定',
    icon: '#',
    enabled: false,
    builtIn: true,
    ruleType: 'tagOrKeyword',
    params: {
      keywords: [],
      excludeShorts: true,
      excludeLive: false,
      groupByDate: true,
    },
  },
  {
    id: TRENDING_MUSIC_SMART_FOLDER_ID,
    name: '急上昇ミュージック',
    icon: '♪',
    enabled: true,
    builtIn: true,
    ruleType: 'trendingMusicPlaylist',
    params: {
      excludeShorts: false,
      excludeLive: false,
      groupByDate: false,
    },
  },
];

const evalCache = new Map<string, { fetchedAt: number; items: SubscriptionVideoItem[] }>();
let cachedWatchStats: WatchStatsStore | null = null;
let watchStatsLoading = false;

/**
 * ホーム画面の同期判定用・最小動画メタ情報インターフェース
 */
export interface HomeVideoLike {
  videoId: string;
  title: string;
  channel: string;
  channelUrl: string;
  ageSeconds: number | null;
  durationSeconds: number | null;
  isLive: boolean;
  isWatched: boolean;
  isShort: boolean;
}

/**
 * ホーム画面向けのスマートフォルダ同期評価コンテキスト
 */
export interface HomeSmartFolderContext {
  folder: SmartFolderDefinition;
  sourceKeys: Set<string> | null;
  topChannelKeys: Set<string> | null;
  statsReady: boolean;
  keywords: string[];
  tagMap: Map<string, string[]> | null;
  localSeenIds: Set<string>;
}

/**
 * ホーム画面のスマートフォルダ（よく見るチャンネル等）用に視聴統計をキャッシュ読込する
 */
export function ensureWatchStatsCacheForHome(onReady: () => void): void {
  if (cachedWatchStats || watchStatsLoading) return;
  watchStatsLoading = true;
  void loadWatchStats()
    .then((stats) => {
      cachedWatchStats = stats;
    })
    .finally(() => {
      watchStatsLoading = false;
      onReady();
    });
}

function collectTopWatchedChannelKeys(
  stats: WatchStatsStore,
  months: number,
  limit: number,
): Set<string> {
  const safeMonths = Math.max(1, months);
  const now = new Date();
  const recentMonths = new Set<string>();
  for (let i = 0; i < safeMonths; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    recentMonths.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }

  const sumByCh = new Map<string, { sec: number; title: string }>();
  let hasRecentData = false;
  for (const [ym, chMap] of Object.entries(stats.monthly)) {
    if (recentMonths.has(ym)) {
      hasRecentData = true;
      for (const [chId, s] of Object.entries(chMap)) {
        const prev = sumByCh.get(chId);
        sumByCh.set(chId, {
          sec: (prev?.sec ?? 0) + s.totalWatchSec,
          title: s.channelTitle || prev?.title || '',
        });
      }
    }
  }
  if (!hasRecentData) {
    for (const chMap of Object.values(stats.monthly)) {
      for (const [chId, s] of Object.entries(chMap)) {
        const prev = sumByCh.get(chId);
        sumByCh.set(chId, {
          sec: (prev?.sec ?? 0) + s.totalWatchSec,
          title: s.channelTitle || prev?.title || '',
        });
      }
    }
  }

  const keys = new Set<string>();
  const top = Array.from(sumByCh.entries())
    .sort((a, b) => b[1].sec - a[1].sec)
    .slice(0, Math.max(1, limit));

  for (const [chId, info] of top) {
    const normId = normalizeKey(chId);
    if (normId) {
      keys.add(normId);
      if (!normId.startsWith('/channel/')) {
        keys.add(normalizeKey(`/channel/${chId}`));
      }
    }
    const normTitle = info.title.trim().toLowerCase();
    if (normTitle) {
      keys.add(normTitle);
    }
  }
  return keys;
}

/**
 * ホーム画面のグリッド動画を同期判定するためのスマートフォルダコンテキストを生成する
 */
export function buildHomeSmartFolderContext(
  folder: SmartFolderDefinition,
  settings: ExtensionSettings,
): HomeSmartFolderContext {
  const p = folder.params;
  const sourceKeys =
    p.sourceFolderIds && p.sourceFolderIds.length > 0
      ? collectSourceFolderChannelKeys(settings.subscriptionFolders.folders, p.sourceFolderIds)
      : null;

  let topChannelKeys: Set<string> | null = null;
  let statsReady = true;
  if (folder.ruleType === 'topWatchedChannels') {
    if (cachedWatchStats) {
      topChannelKeys = collectTopWatchedChannelKeys(
        cachedWatchStats,
        p.statsRangeMonths ?? 3,
        p.topChannelCount ?? 20,
      );
    } else {
      statsReady = false;
    }
  }

  const keywords = (p.keywords ?? []).map((k) => k.trim().toLowerCase()).filter(Boolean);
  const tagMap = keywords.length > 0 ? buildTagMatchSet(settings) : null;
  const localSeenIds = new Set(settings.customNotifications.seenVideoIds);

  return {
    folder,
    sourceKeys,
    topChannelKeys,
    statsReady,
    keywords,
    tagMap,
    localSeenIds,
  };
}

/**
 * ホーム画面の1動画カードがスマートフォルダの条件に一致するか同期判定する
 */
export function matchesHomeSmartFolder(
  video: HomeVideoLike,
  ctx: HomeSmartFolderContext,
): boolean {
  const { folder, sourceKeys, topChannelKeys, statsReady, keywords, tagMap, localSeenIds } = ctx;
  const p = folder.params;

  if (p.excludeShorts && video.isShort) return false;
  if (p.excludeLive && video.isLive) return false;

  if (sourceKeys && sourceKeys.size > 0) {
    const chUrlNorm = video.channelUrl ? normalizeKey(video.channelUrl) : '';
    const chNameNorm = video.channel.trim().toLowerCase();
    const ok =
      (chUrlNorm !== '' && sourceKeys.has(chUrlNorm)) ||
      (chNameNorm !== '' && sourceKeys.has(chNameNorm));
    if (!ok) return false;
  }

  if (p.unwatchedOnly) {
    if (video.isWatched) return false;
    if (video.videoId && localSeenIds.has(video.videoId)) return false;
  }

  if (p.publishedWithinHours !== undefined && p.publishedWithinHours > 0) {
    if (video.ageSeconds === null || video.ageSeconds > p.publishedWithinHours * 3600) {
      return false;
    }
  }

  if (p.minDurationSec !== undefined && p.minDurationSec > 0) {
    if (video.durationSeconds === null || video.durationSeconds < p.minDurationSec) {
      return false;
    }
  }

  if (p.maxDurationSec !== undefined && p.maxDurationSec > 0) {
    if (video.durationSeconds === null || video.durationSeconds > p.maxDurationSec) {
      return false;
    }
  }

  if (folder.ruleType === 'topWatchedChannels') {
    // 視聴統計の読込完了前は全非表示にせず待機する
    if (!statsReady) return true;
    if (!topChannelKeys || topChannelKeys.size === 0) return false;
    const chUrlNorm = video.channelUrl ? normalizeKey(video.channelUrl) : '';
    const chNameNorm = video.channel.trim().toLowerCase();
    const hit =
      (chUrlNorm !== '' && topChannelKeys.has(chUrlNorm)) ||
      (chNameNorm !== '' && topChannelKeys.has(chNameNorm));
    if (!hit) return false;
  }

  if (folder.ruleType === 'tagOrKeyword' || (keywords.length > 0 && folder.ruleType === 'custom')) {
    if (keywords.length === 0) return false;
    const titleLower = video.title.toLowerCase();
    const videoTags = video.videoId ? tagMap?.get(video.videoId) ?? [] : [];
    const hit = keywords.some(
      (kw) => titleLower.includes(kw) || videoTags.some((t) => t.includes(kw)),
    );
    if (!hit) return false;
  }

  return true;
}

function normalizeKey(raw: string): string {
  return raw.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
}

export function parseDurationSeconds(text: string): number | null {
  if (!text) return null;
  const cleaned = text.trim();
  if (!/^\d{1,2}:\d{2}(?::\d{2})?$/.test(cleaned)) return null;
  const parts = cleaned.split(':').map(Number);
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

/**
 * 設定上の有効なスマートフォルダ一覧を返す（未設定時は組み込みプリセット4種を返す）
 */
export function getEffectiveSmartFolders(settings: ExtensionSettings): SmartFolderDefinition[] {
  if (settings.smartFolders && settings.smartFolders.length > 0) {
    return settings.smartFolders;
  }
  return DEFAULT_BUILT_IN_SMART_FOLDERS.map((f) => ({
    ...f,
    params: { ...f.params, keywords: f.params.keywords ? [...f.params.keywords] : undefined },
  }));
}

/**
 * スマートフォルダの評価キャッシュを無効化する
 */
export function invalidateSmartFolderCache(folderId?: string): void {
  if (folderId) {
    evalCache.delete(folderId);
  } else {
    evalCache.clear();
  }
}

function collectSourceFolderChannelKeys(
  allFolders: SubscriptionFolder[],
  folderIds: string[],
): Set<string> {
  const keys = new Set<string>();
  const byParent = new Map<string | null, SubscriptionFolder[]>();
  for (const f of allFolders) {
    const p = f.parentId ?? null;
    const arr = byParent.get(p) ?? [];
    arr.push(f);
    byParent.set(p, arr);
  }
  const visit = (id: string) => {
    const f = allFolders.find((x) => x.id === id);
    if (!f) return;
    for (const k of f.channelKeys) keys.add(normalizeKey(k));
    for (const c of byParent.get(id) ?? []) visit(c.id);
  };
  for (const id of folderIds) visit(id);
  return keys;
}

function buildTagMatchSet(settings: ExtensionSettings): Map<string, string[]> {
  // videoId -> lowercased tags
  const map = new Map<string, string[]>();
  for (const entry of settings.tagCollection.tags) {
    const tagLower = entry.tag.toLowerCase();
    for (const vid of entry.videoIds) {
      const list = map.get(vid) ?? [];
      list.push(tagLower);
      map.set(vid, list);
    }
  }
  return map;
}

/**
 * スマートフォルダをクライアント側で評価して一致動画一覧を返す（5分間キャッシュ・重複排除）
 */
export async function evaluateSmartFolder(
  folder: SmartFolderDefinition,
  feedVideos: SubscriptionVideoItem[],
  settings: ExtensionSettings,
  force = false,
): Promise<SubscriptionVideoItem[]> {
  const cacheKey = folder.id;
  if (!force) {
    const cached = evalCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      return cached.items;
    }
  }

  const p = folder.params;
  const sourceKeys =
    p.sourceFolderIds && p.sourceFolderIds.length > 0
      ? collectSourceFolderChannelKeys(settings.subscriptionFolders.folders, p.sourceFolderIds)
      : null;

  let topChannelIds: Set<string> | null = null;
  if (folder.ruleType === 'topWatchedChannels') {
    const stats = await loadWatchStats();
    const months = Math.max(1, p.statsRangeMonths ?? 3);
    const now = new Date();
    const recentMonths = new Set<string>();
    for (let i = 0; i < months; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      recentMonths.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
    }

    const sumByCh = new Map<string, number>();
    let hasRecentData = false;
    for (const [ym, chMap] of Object.entries(stats.monthly)) {
      if (recentMonths.has(ym)) {
        hasRecentData = true;
        for (const [chId, s] of Object.entries(chMap)) {
          sumByCh.set(chId, (sumByCh.get(chId) ?? 0) + s.totalWatchSec);
        }
      }
    }
    // 直近Nヶ月のデータがない場合は全期間へフォールバック
    if (!hasRecentData) {
      for (const chMap of Object.values(stats.monthly)) {
        for (const [chId, s] of Object.entries(chMap)) {
          sumByCh.set(chId, (sumByCh.get(chId) ?? 0) + s.totalWatchSec);
        }
      }
    }

    const limit = Math.max(1, p.topChannelCount ?? 20);
    const top = Array.from(sumByCh.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([id]) => normalizeKey(id));
    topChannelIds = new Set(top);
  }

  const keywords = (p.keywords ?? []).map((k) => k.trim().toLowerCase()).filter(Boolean);
  const tagMap = keywords.length > 0 ? buildTagMatchSet(settings) : null;
  const localSeenIds = new Set(settings.customNotifications.seenVideoIds);

  const seenVideoIds = new Set<string>();
  const matched: SubscriptionVideoItem[] = [];

  for (const video of feedVideos) {
    if (!video.videoId || seenVideoIds.has(video.videoId)) continue;
    if (video.isUpcoming) continue;
    if (p.excludeShorts && video.isShort) continue;
    if (p.excludeLive && video.isLive) continue;

    if (sourceKeys && sourceKeys.size > 0) {
      const ok =
        (video.channelId && sourceKeys.has(normalizeKey(`/channel/${video.channelId}`))) ||
        (video.channelId && sourceKeys.has(normalizeKey(video.channelId))) ||
        (video.channelUrl && sourceKeys.has(normalizeKey(video.channelUrl)));
      if (!ok) continue;
    }

    if (p.unwatchedOnly) {
      if (typeof video.watchedPercent === 'number' && video.watchedPercent >= 20) continue;
      if (localSeenIds.has(video.videoId)) continue;
    }

    if (p.publishedWithinHours !== undefined && p.publishedWithinHours > 0) {
      if (video.ageSeconds > p.publishedWithinHours * 3600) continue;
    }

    const durSec = parseDurationSeconds(video.durationText);
    if (p.minDurationSec !== undefined && p.minDurationSec > 0) {
      if (durSec === null || durSec < p.minDurationSec) continue;
    }
    if (p.maxDurationSec !== undefined && p.maxDurationSec > 0) {
      if (durSec === null || durSec > p.maxDurationSec) continue;
    }

    if (folder.ruleType === 'topWatchedChannels' && topChannelIds) {
      if (topChannelIds.size === 0) continue;
      const hit =
        (video.channelId && topChannelIds.has(normalizeKey(video.channelId))) ||
        (video.channelId && topChannelIds.has(normalizeKey(`/channel/${video.channelId}`))) ||
        (video.channelUrl && topChannelIds.has(normalizeKey(video.channelUrl)));
      if (!hit) continue;
    }

    if (folder.ruleType === 'tagOrKeyword' || (keywords.length > 0 && folder.ruleType === 'custom')) {
      if (keywords.length === 0) continue;
      const titleLower = video.title.toLowerCase();
      const videoTags = tagMap?.get(video.videoId) ?? [];
      const hit = keywords.some(
        (kw) => titleLower.includes(kw) || videoTags.some((t) => t.includes(kw)),
      );
      if (!hit) continue;
    }

    seenVideoIds.add(video.videoId);
    matched.push(video);
  }

  matched.sort((a, b) => a.ageSeconds - b.ageSeconds);
  evalCache.set(cacheKey, { fetchedAt: Date.now(), items: matched });
  return matched;
}

// =========================================================
// スマートフォルダ作成・編集モーダル
// =========================================================
let modalBackdrop: HTMLElement | null = null;
let keydownHandler: ((e: KeyboardEvent) => void) | null = null;
let editorSettings: ExtensionSettings | null = null;
let editorUpdateCb: ((patch: Partial<ExtensionSettings>) => void) | null = null;
let draftFolders: SmartFolderDefinition[] = [];
let selectedId = '';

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

function saveDraftFolders(): void {
  invalidateSmartFolderCache();
  editorUpdateCb?.({ smartFolders: draftFolders });
}

function renderEditorModal(): void {
  if (!modalBackdrop || !editorSettings) return;

  modalBackdrop.innerHTML = '';
  const dialog = el('div', 'ytc-smf-dialog');
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.addEventListener('click', (e) => e.stopPropagation());

  const header = el('div', 'ytc-rp-header');
  header.appendChild(el('h2', 'ytc-rp-title', 'スマートフォルダ編集'));
  const closeBtn = el('button', 'ytc-rp-close', '×');
  closeBtn.type = 'button';
  closeBtn.addEventListener('click', closeSmartFolderEditorModal);
  header.appendChild(closeBtn);
  dialog.appendChild(header);

  const body = el('div', 'ytc-smf-body');

  // 編集フォーム（1ペイン）
  const right = el('div', 'ytc-smf-form-pane');
  const current = draftFolders.find((f) => f.id === selectedId);
  if (!current) {
    right.appendChild(el('div', 'ytc-rp-muted', '対象のスマートフォルダが見つかりませんでした。'));
  } else {
    const updateCurrent = (patch: Partial<SmartFolderDefinition>) => {
      draftFolders = draftFolders.map((f) => (f.id === current.id ? { ...f, ...patch } : f));
      saveDraftFolders();
    };
    const updateParams = (patch: Partial<SmartFolderDefinition['params']>) => {
      updateCurrent({ params: { ...current.params, ...patch } });
    };

    const enableLbl = el('label', 'ytc-rp-check');
    const enableCb = document.createElement('input');
    enableCb.type = 'checkbox';
    enableCb.checked = current.enabled;
    enableCb.addEventListener('change', () => {
      updateCurrent({ enabled: enableCb.checked });
      renderEditorModal();
    });
    enableLbl.append(enableCb, el('span', '', 'ホームのスマートフォルダに表示（有効）'));
    right.appendChild(enableLbl);

    const grid = el('div', 'ytc-ai-settings-grid');

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'ytc-rp-input';
    nameInput.value = current.name;
    nameInput.addEventListener('change', () => {
      const v = nameInput.value.trim();
      if (v) {
        updateCurrent({ name: v });
        renderEditorModal();
      }
    });
    const nameWrap = el('label', 'ytc-modal-dq-field');
    nameWrap.append(el('span', '', '表示名'), nameInput);

    const iconInput = document.createElement('input');
    iconInput.type = 'text';
    iconInput.className = 'ytc-rp-input';
    iconInput.value = current.icon;
    iconInput.addEventListener('change', () => {
      updateCurrent({ icon: iconInput.value.trim() || '⚡' });
      renderEditorModal();
    });
    const iconWrap = el('label', 'ytc-modal-dq-field');
    iconWrap.append(el('span', '', 'アイコン（絵文字・短語）'), iconInput);

    const ruleSelect = document.createElement('select');
    ruleSelect.className = 'ytc-rp-select';
    for (const opt of [
      { value: 'topWatchedChannels', label: 'よく見るチャンネル' },
      { value: 'recentUploads', label: '直近の新着' },
      { value: 'unwatchedLongVideos', label: '未視聴の長尺動画' },
      { value: 'tagOrKeyword', label: 'タグ／キーワード一致' },
      { value: 'trendingScrape', label: '急上昇ランキング（youtube-trending.info）' },
      { value: 'trendingApi', label: '急上昇ランキング（YouTube Data API）' },
      { value: 'trendingMusicPlaylist', label: '急上昇ミュージック（再生リスト）' },
      { value: 'custom', label: 'カスタム組み合わせ' },
    ] as const) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      o.selected = current.ruleType === opt.value;
      ruleSelect.appendChild(o);
    }
    ruleSelect.addEventListener('change', () => {
      const nextRule = ruleSelect.value as SmartFolderRuleType;
      const patch: Partial<SmartFolderDefinition> = { ruleType: nextRule };
      // 既定名「スマートフォルダ N」のままなら分かりやすい名前・アイコンを自動提案
      if (/^スマートフォルダ \d+$/.test(current.name)) {
        if (nextRule === 'trendingScrape') {
          patch.name = '急上昇ランキング';
          patch.icon = '🔥';
        } else if (nextRule === 'trendingApi') {
          patch.name = '急上昇 (API)';
          patch.icon = '📊';
        } else if (nextRule === 'trendingMusicPlaylist') {
          patch.name = '急上昇ミュージック';
          patch.icon = '♪';
        }
      }
      if (nextRule === 'trendingScrape' || nextRule === 'trendingApi') {
        patch.params = { ...current.params, trendingCategory: 'all' };
      }
      updateCurrent(patch);
      renderEditorModal();
    });
    const ruleWrap = el('label', 'ytc-modal-dq-field ytc-ai-field-wide');
    ruleWrap.append(el('span', '', 'ルール種別'), ruleSelect);

    const isTrendingScrape = current.ruleType === 'trendingScrape';
    const isTrendingApi = current.ruleType === 'trendingApi';
    const isTrendingMusic = current.ruleType === 'trendingMusicPlaylist';

    if (isTrendingScrape) {
      grid.append(nameWrap, iconWrap, ruleWrap);
      right.appendChild(grid);
      right.appendChild(
        el(
          'div',
          'ytc-rp-muted',
          'ホーム画面で 1 番からの総合ランキング表示・右上の日付選択による過去日さかのぼりが利用できます（API キー不要）。',
        ),
      );
    } else if (isTrendingApi) {
      const catSelect = document.createElement('select');
      catSelect.className = 'ytc-rp-select';
      const catOptions = [
        { value: 'all', label: 'すべて（総合）' },
        { value: '10', label: '音楽' },
        { value: '20', label: 'ゲーム' },
        { value: '24', label: 'エンタメ' },
        { value: '17', label: 'スポーツ' },
        { value: '25', label: 'ニュースと政治' },
        { value: '28', label: '科学と技術' },
        { value: '1', label: '映画とアニメ' },
        { value: '22', label: 'ブログ' },
        { value: '23', label: 'コメディ' },
        { value: '26', label: 'ハウツーとスタイル' },
        { value: '15', label: 'ペットと動物' },
        { value: '2', label: '自動車と乗り物' },
      ];
      const activeCat = current.params.trendingCategory || 'all';
      for (const opt of catOptions) {
        const o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        o.selected = activeCat === opt.value;
        catSelect.appendChild(o);
      }
      catSelect.addEventListener('change', () => {
        updateParams({ trendingCategory: catSelect.value });
      });
      const catWrap = el('label', 'ytc-modal-dq-field ytc-ai-field-wide');
      catWrap.append(el('span', '', '初期表示ジャンル'), catSelect);

      grid.append(nameWrap, iconWrap, ruleWrap, catWrap);
      right.appendChild(grid);

      const keyInput = document.createElement('input');
      keyInput.type = 'password';
      keyInput.className = 'ytc-rp-input';
      keyInput.placeholder = 'AIza...（ローカル専用・Drive非同期）';
      keyInput.addEventListener('change', () => {
        void chrome.storage.local.set({ [TA_KEY_KEY]: keyInput.value.trim() });
      });
      void chrome.storage.local.get(TA_KEY_KEY).then((res) => {
        if (typeof res[TA_KEY_KEY] === 'string' && keyInput.isConnected) {
          keyInput.value = res[TA_KEY_KEY];
        }
      });
      const keyWrap = el('label', 'ytc-modal-dq-field ytc-ai-field-wide');
      keyWrap.append(el('span', '', 'YouTube Data API v3 キー（音楽自動登録と共用）'), keyInput);
      right.appendChild(keyWrap);

      const quotaBox = el('div', 'ytc-rp-muted', '本日の API 利用枠を読み込み中...');
      right.appendChild(quotaBox);
      void chrome.runtime
        .sendMessage({ type: 'KUBEDECK_YT_API_QUOTA_GET' })
        .then((res: { ok?: boolean; quota?: YtApiQuotaStatus } | undefined) => {
          if (!quotaBox.isConnected) return;
          if (res?.ok && res.quota) {
            quotaBox.textContent = `本日のAPI使用量: ${res.quota.used.toLocaleString()} / ${res.quota.limit.toLocaleString()} unit（残り ${res.quota.remaining.toLocaleString()} unit）`;
          } else {
            quotaBox.textContent = 'API利用枠の取得に失敗しました。';
          }
        })
        .catch(() => {
          if (quotaBox.isConnected) {
            quotaBox.textContent = 'API利用枠の取得に失敗しました。';
          }
        });
    } else if (isTrendingMusic) {
      grid.append(nameWrap, iconWrap, ruleWrap);
      right.appendChild(grid);
      right.appendChild(
        el(
          'div',
          'ytc-rp-muted',
          '再生リスト「音楽」で自動同期している急上昇ミュージック再生リストをホーム画面上に表示します。対象リストはホーム画面の「⚙ 同期設定」から変更できます。',
        ),
      );
    } else {
      const hoursInput = document.createElement('input');
      hoursInput.type = 'number';
      hoursInput.className = 'ytc-rp-input';
      hoursInput.placeholder = '例: 24';
      hoursInput.value = current.params.publishedWithinHours ? String(current.params.publishedWithinHours) : '';
      hoursInput.addEventListener('change', () => {
        const n = Number(hoursInput.value);
        updateParams({ publishedWithinHours: hoursInput.value && n > 0 ? Math.floor(n) : undefined });
      });
      const hoursWrap = el('label', 'ytc-modal-dq-field');
      hoursWrap.append(el('span', '', '公開から何時間以内'), hoursInput);

      const minDurInput = document.createElement('input');
      minDurInput.type = 'number';
      minDurInput.className = 'ytc-rp-input';
      minDurInput.placeholder = '例: 30';
      minDurInput.value = current.params.minDurationSec ? String(Math.round(current.params.minDurationSec / 60)) : '';
      minDurInput.addEventListener('change', () => {
        const n = Number(minDurInput.value);
        updateParams({ minDurationSec: minDurInput.value && n >= 0 ? Math.floor(n * 60) : undefined });
      });
      const minDurWrap = el('label', 'ytc-modal-dq-field');
      minDurWrap.append(el('span', '', '最小動画尺（分）'), minDurInput);

      const kwInput = document.createElement('input');
      kwInput.type = 'text';
      kwInput.className = 'ytc-rp-input';
      kwInput.placeholder = 'カンマ区切り（例: AI, TypeScript, キャンプ）';
      kwInput.value = (current.params.keywords ?? []).join(', ');
      kwInput.addEventListener('change', () => {
        const listVal = kwInput.value
          .split(/[,、]/)
          .map((s) => s.trim())
          .filter(Boolean);
        updateParams({ keywords: listVal });
      });
      const kwWrap = el('label', 'ytc-modal-dq-field ytc-ai-field-wide');
      kwWrap.append(el('span', '', 'タグ／キーワード（OR 部分一致）'), kwInput);

      grid.append(nameWrap, iconWrap, ruleWrap, hoursWrap, minDurWrap, kwWrap);
      right.appendChild(grid);

      const checks = el('div', 'ytc-rp-checks');
      const addCheck = (label: string, val: boolean, cb: (v: boolean) => void) => {
        const l = el('label', 'ytc-rp-check');
        const i = document.createElement('input');
        i.type = 'checkbox';
        i.checked = val;
        i.addEventListener('change', () => cb(i.checked));
        l.append(i, el('span', '', label));
        checks.appendChild(l);
      };
      addCheck('未視聴のみ', Boolean(current.params.unwatchedOnly), (v) => updateParams({ unwatchedOnly: v }));
      addCheck('Shorts除外', Boolean(current.params.excludeShorts), (v) => updateParams({ excludeShorts: v }));
      addCheck('ライブ除外', Boolean(current.params.excludeLive), (v) => updateParams({ excludeLive: v }));
      addCheck('日付毎に分ける', current.params.groupByDate !== false, (v) =>
        updateParams({ groupByDate: v }),
      );
      right.appendChild(checks);
    }

    const delBtn = el('button', 'ytc-rp-btn is-danger', 'このスマートフォルダを削除');
    delBtn.type = 'button';
    delBtn.addEventListener('click', () => {
      const deletedId = current.id;
      draftFolders = draftFolders.filter((f) => f.id !== deletedId);
      selectedId = draftFolders[0]?.id ?? '';
      invalidateSmartFolderCache();
      if (editorSettings?.feedFilter.activeSmartFolderId === deletedId) {
        editorUpdateCb?.({
          smartFolders: draftFolders,
          feedFilter: {
            ...editorSettings.feedFilter,
            activeSmartFolderId: null,
          },
        });
      } else {
        editorUpdateCb?.({ smartFolders: draftFolders });
      }
      closeSmartFolderEditorModal();
    });
    right.appendChild(delBtn);
  }

  body.appendChild(right);
  dialog.appendChild(body);
  modalBackdrop.appendChild(dialog);
}

/**
 * スマートフォルダ作成・編集モーダルを開く（'__new__' 指定で新規作成して編集開始）
 */
export function openSmartFolderEditorModal(
  settings: ExtensionSettings,
  updateSettings: (patch: Partial<ExtensionSettings>) => void,
  initialFolderId?: string,
): void {
  ensureModalsCss();
  editorSettings = settings;
  editorUpdateCb = updateSettings;
  draftFolders = getEffectiveSmartFolders(settings).map((f) => ({
    ...f,
    params: {
      ...f.params,
      keywords: f.params.keywords ? [...f.params.keywords] : undefined,
      sourceFolderIds: f.params.sourceFolderIds ? [...f.params.sourceFolderIds] : undefined,
    },
  }));
  if (initialFolderId === '__new__') {
    const newItem: SmartFolderDefinition = {
      id: `smart_${Date.now()}`,
      name: `スマートフォルダ ${draftFolders.length + 1}`,
      icon: '⚡',
      enabled: true,
      ruleType: 'custom',
      params: { excludeShorts: true, excludeLive: false, groupByDate: true },
    };
    draftFolders = [...draftFolders, newItem];
    selectedId = newItem.id;
    saveDraftFolders();
  } else {
    selectedId =
      initialFolderId && draftFolders.some((f) => f.id === initialFolderId)
        ? initialFolderId
        : (draftFolders[0]?.id ?? '');
  }

  if (!modalBackdrop) {
    modalBackdrop = document.createElement('div');
    modalBackdrop.id = EDITOR_MODAL_ID;
    modalBackdrop.addEventListener('click', closeSmartFolderEditorModal);
    document.body.appendChild(modalBackdrop);
  }
  if (!keydownHandler) {
    keydownHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeSmartFolderEditorModal();
    };
    window.addEventListener('keydown', keydownHandler, true);
  }

  renderEditorModal();
}

/**
 * スマートフォルダ作成・編集モーダルを閉じる
 */
export function closeSmartFolderEditorModal(): void {
  if (modalBackdrop) {
    modalBackdrop.remove();
    modalBackdrop = null;
  }
  if (keydownHandler) {
    window.removeEventListener('keydown', keydownHandler, true);
    keydownHandler = null;
  }
}
