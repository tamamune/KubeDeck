import {
  mergeTaLedger,
  mergeTaSettings,
  TA_ALARM_NAME,
  TA_CACHE_PREFIX,
  TA_KEY_KEY,
  TA_LED_KEY,
  TA_SET_KEY,
  type TaLedger,
  type TaSettings,
} from '../shared/taTypes';
import { recordYtApiQuotaUsage } from './trendingRankingService';
import { YTA } from './ytapi';

export interface TaCandidate {
  id: string;
  title: string;
}

export interface TaRunResponse {
  ok: boolean;
  msg: string;
  added: number;
  expired: number;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DUE_INTERVAL_MS = 20 * 60 * 60 * 1000;
const REMOVED_PURGE_MS = 400 * DAY_MS;
const TODAY_CACHE_TTL_MS = 30 * 60 * 1000;
const CACHE_MAX_DAYS = 60;

/** 排他制御フラグ */
let taBusy = false;

/** 当日分スクレイピングのメモリキャッシュ（30分） */
const trdMem = new Map<string, { at: number; items: TaCandidate[] }>();

/**
 * ローカル日付の YYYY-MM-DD を返す
 */
function formatDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * HTML エンティティを最小限デコードする
 */
function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

export async function loadTaSettings(): Promise<TaSettings> {
  const res = await chrome.storage.local.get(TA_SET_KEY);
  return mergeTaSettings(res[TA_SET_KEY]);
}

export async function saveTaSettings(next: TaSettings): Promise<void> {
  await chrome.storage.local.set({ [TA_SET_KEY]: mergeTaSettings(next) });
}

export async function loadTaLedger(): Promise<TaLedger> {
  const res = await chrome.storage.local.get(TA_LED_KEY);
  return mergeTaLedger(res[TA_LED_KEY]);
}

export async function saveTaLedger(next: TaLedger): Promise<void> {
  await chrome.storage.local.set({ [TA_LED_KEY]: mergeTaLedger(next) });
}

export async function loadTaApiKey(): Promise<string> {
  const res = await chrome.storage.local.get(TA_KEY_KEY);
  return typeof res[TA_KEY_KEY] === 'string' ? res[TA_KEY_KEY].trim() : '';
}

/**
 * 60日を超えた過去日付スクレイピングキャッシュを削除する
 */
async function purgeOldScrapeCache(): Promise<void> {
  const all = await chrome.storage.local.get(null);
  const cutoff = Date.now() - CACHE_MAX_DAYS * DAY_MS;
  const keysToRemove: string[] = [];

  for (const key of Object.keys(all)) {
    if (!key.startsWith(TA_CACHE_PREFIX)) continue;
    const dateStr = key.slice(TA_CACHE_PREFIX.length);
    const parsed = Date.parse(`${dateStr}T00:00:00`);
    if (Number.isFinite(parsed) && parsed < cutoff) {
      keysToRemove.push(key);
    }
  }

  if (keysToRemove.length > 0) {
    await chrome.storage.local.remove(keysToRemove);
  }
}

/**
 * youtube-trending.info の HTML カードから Music カテゴリ動画のみを厳密抽出する
 */
function parseTrendingInfoHtml(html: string): TaCandidate[] {
  const parts = html.split(/<div\s+class="card\b/i);
  const candidates: TaCandidate[] = [];
  const seen = new Set<string>();

  for (let i = 1; i < parts.length; i += 1) {
    const block = parts[i];
    // <li ...><small>Category:Music</small></li> の厳密一致のみ許可
    const catMatch = block.match(/<li[^>]*>\s*<small>\s*Category\s*:\s*([^<]+)<\/small>/i);
    const cat = catMatch ? decodeHtmlEntities(catMatch[1]) : '';
    if (cat.trim().toLowerCase() !== 'music') continue;

    const idMatch = block.match(/data-video-id="([^"]+)"/i);
    const videoId = idMatch ? idMatch[1].trim() : '';
    if (!videoId || seen.has(videoId)) continue;
    seen.add(videoId);

    const titleMatch = block.match(/data-title="([^"]*)"/i);
    const title = titleMatch ? decodeHtmlEntities(titleMatch[1]) : videoId;
    candidates.push({ id: videoId, title });
  }

  return candidates;
}

/**
 * 方式A：youtube-trending.info から今日〜最大3日前をさかのぼって Music 候補を取得する
 */
async function fetchScrapeCandidates(): Promise<TaCandidate[]> {
  const today = new Date();
  const todayKey = formatDateKey(today);
  const merged: TaCandidate[] = [];
  const seen = new Set<string>();

  for (let offset = 0; offset < 3; offset += 1) {
    const d = new Date(today.getTime() - offset * DAY_MS);
    const dateKey = formatDateKey(d);
    const isToday = dateKey === todayKey;
    let dayItems: TaCandidate[] | null = null;

    if (isToday) {
      const mem = trdMem.get(dateKey);
      if (mem && Date.now() - mem.at < TODAY_CACHE_TTL_MS) {
        dayItems = mem.items;
      }
    } else {
      const storageKey = `${TA_CACHE_PREFIX}${dateKey}`;
      const stored = await chrome.storage.local.get(storageKey);
      if (Array.isArray(stored[storageKey])) {
        dayItems = stored[storageKey] as TaCandidate[];
      }
    }

    if (!dayItems) {
      // クエリパラメータ名は元サイト仕様に合わせて contry_code とする
      const url = `https://youtube-trending.info/video_list?date=${dateKey}&contry_code=JP`;
      try {
        const res = await fetch(url, { method: 'GET', cache: 'no-store' });
        if (!res.ok) continue;
        const html = await res.text();
        dayItems = parseTrendingInfoHtml(html);

        if (isToday) {
          trdMem.set(dateKey, { at: Date.now(), items: dayItems });
        } else {
          await chrome.storage.local.set({ [`${TA_CACHE_PREFIX}${dateKey}`]: dayItems });
        }
      } catch {
        continue;
      }
    }

    for (const item of dayItems) {
      if (!seen.has(item.id)) {
        seen.add(item.id);
        merged.push(item);
      }
    }
  }

  void purgeOldScrapeCache();
  return merged;
}

/**
 * 方式B：YouTube Data API v3 から急上昇音楽（categoryId=10）を取得する
 */
async function fetchApiCandidates(): Promise<TaCandidate[]> {
  const apiKey = await loadTaApiKey();
  if (!apiKey) {
    throw new Error('YouTube Data API v3 キー（tf-ta-key）が未設定です。');
  }

  const params = new URLSearchParams({
    part: 'snippet',
    chart: 'mostPopular',
    videoCategoryId: '10',
    regionCode: 'JP',
    maxResults: '50',
    key: apiKey,
  });

  const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params.toString()}`, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`YouTube Data API v3 エラー [HTTP ${res.status}]`);
  }
  void recordYtApiQuotaUsage(1);

  const data = (await res.json()) as {
    items?: Array<{ id?: string; snippet?: { title?: string; categoryId?: string } }>;
  };
  const candidates: TaCandidate[] = [];
  for (const item of data.items ?? []) {
    const id = typeof item.id === 'string' ? item.id.trim() : '';
    const categoryId = typeof item.snippet?.categoryId === 'string' ? item.snippet.categoryId.trim() : '';
    // Music カテゴリ（10）のみ厳密に抽出
    if (!id || categoryId !== '10') continue;
    const title = typeof item.snippet?.title === 'string' ? item.snippet.title.trim() : id;
    candidates.push({ id, title });
  }
  return candidates;
}

/**
 * 設定に応じて急上昇音楽の候補動画一覧を取得する
 */
export async function taCandidates(set: TaSettings): Promise<TaCandidate[]> {
  return set.src === 'api' ? fetchApiCandidates() : fetchScrapeCandidates();
}

/**
 * 自動実行の条件を満たしているか判定する（前回成功から20時間以上経過）
 */
export function taDue(set: TaSettings, led: TaLedger): boolean {
  if (!set.on || !set.pid.trim()) return false;
  return Date.now() - led.lastOk >= DUE_INTERVAL_MS;
}

/**
 * 音楽自動登録・期限削除の同期処理を実行する
 */
export async function taRun(manual = false): Promise<TaRunResponse> {
  if (taBusy) {
    return { ok: false, msg: '既に同期処理が実行中です。', added: 0, expired: 0 };
  }

  const set = await loadTaSettings();
  const led = await loadTaLedger();

  if (!manual && !set.on) {
    return { ok: true, msg: '自動実行は無効です。', added: 0, expired: 0 };
  }
  if (!set.pid.trim()) {
    const msg = '登録先の再生リスト ID（pid）が未設定です。';
    led.last = Date.now();
    led.msg = msg;
    await saveTaLedger(led);
    return { ok: false, msg, added: 0, expired: 0 };
  }

  taBusy = true;
  const now = Date.now();
  led.last = now;

  try {
    const listIds = await YTA.playlistIds(set.pid, 2000);
    const hasTrackedAdded = Object.keys(led.added).length > 0;
    // 自動実行時かつ台帳に自動登録済み動画がある場合のみ、0件取得を「取得失敗」と見なして中断する
    // （初回登録・全削除後・手動実行時は空リストとしてそのまま登録へ進む）
    if (listIds.length === 0 && hasTrackedAdded && !manual) {
      const msg = '再生リストが空または取得に失敗したため中断しました（台帳保護）。';
      led.msg = msg;
      await saveTaLedger(led);
      return { ok: false, msg, added: 0, expired: 0 };
    }

    const inList = new Set(listIds);

    // 既存動画が取得できた場合のみ、手動削除検知・手動追加検知・クリーンアップを行う
    if (listIds.length > 0) {
      // 1. 手動削除の検知（added にあり inList に無い → removed へ移動）
      for (const id of Object.keys(led.added)) {
        if (!inList.has(id)) {
          led.removed[id] = now;
          delete led.added[id];
        }
      }

      // 2. 手動追加の検知（inList にあり added に無い → seen へ記録）
      for (const id of listIds) {
        if (!led.added[id] && !led.seen[id]) {
          led.seen[id] = now;
        }
      }

      // 3. クリーンアップ（inList から消えた ID を seen/keep から除去）
      for (const id of Object.keys(led.seen)) {
        if (!inList.has(id)) delete led.seen[id];
      }
      for (const id of Object.keys(led.keep)) {
        if (!inList.has(id)) delete led.keep[id];
      }
    }

    // 400日超の removed をパージ
    for (const [id, removedAt] of Object.entries(led.removed)) {
      if (now - removedAt >= REMOVED_PURGE_MS) {
        delete led.removed[id];
      }
    }

    // 4. 期限切れ動画の削除（keep されておらず set.days 日以上経過した added 動画）
    const retentionMs = set.days * DAY_MS;
    let expired = 0;
    for (const [id, entry] of Object.entries(led.added)) {
      if (led.keep[id]) continue;
      if (now - entry.at >= retentionMs) {
        await YTA.removeVideo(set.pid, id);
        delete led.added[id];
        led.removed[id] = now;
        inList.delete(id);
        expired += 1;
      }
    }

    // 5. 新規候補の先頭 60 件を順に処理
    const allCandidates = await taCandidates(set);
    const targets = allCandidates.slice(0, 60);
    let added = 0;
    let skipped = 0;

    for (const c of targets) {
      if (inList.has(c.id) || led.removed[c.id]) {
        skipped += 1;
        continue;
      }
      await YTA.addVideo(set.pid, c.id);
      led.added[c.id] = { at: Date.now(), t: c.title };
      inList.add(c.id);
      added += 1;
    }

    const msg = `候補 ${targets.length} 件 / 追加 ${added} 件 / スキップ ${skipped} 件 / 期限削除 ${expired} 件`;
    led.lastOk = Date.now();
    led.msg = msg;
    await saveTaLedger(led);
    return { ok: true, msg, added, expired };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '音楽自動同期中にエラーが発生しました。';
    led.msg = msg;
    await saveTaLedger(led);
    return { ok: false, msg, added: 0, expired: 0 };
  } finally {
    taBusy = false;
  }
}

/**
 * 指定動画を再生リストから削除し、removed 台帳へ記録する（{ tf: "ta-del", id }）
 */
export async function taDeleteVideo(id: string): Promise<{ ok: boolean; msg: string }> {
  const videoId = id.trim();
  if (!videoId) return { ok: false, msg: '動画 ID が不正です。' };

  const set = await loadTaSettings();
  if (!set.pid.trim()) return { ok: false, msg: '登録先再生リスト ID が未設定です。' };

  await YTA.removeVideo(set.pid, videoId);
  const led = await loadTaLedger();
  led.removed[videoId] = Date.now();
  delete led.added[videoId];
  delete led.seen[videoId];
  delete led.keep[videoId];
  await saveTaLedger(led);
  return { ok: true, msg: '動画を削除し台帳に記録しました。' };
}

/**
 * 指定動画の取り置きフラグ（keep）を切り替える（{ tf: "ta-keep", id, on }）
 */
export async function taToggleKeep(id: string, on: boolean): Promise<{ ok: boolean }> {
  const videoId = id.trim();
  if (!videoId) return { ok: false };

  const led = await loadTaLedger();
  if (on) {
    led.keep[videoId] = 1;
  } else {
    delete led.keep[videoId];
  }
  await saveTaLedger(led);
  return { ok: true };
}

/**
 * 指定再生リスト内の全動画を YTA（SAPISIDHASH）経由で一括削除する（{ tf: "ta-clear", pid, keepPinned }）
 */
export async function taClearPlaylist(
  playlistId: string,
  keepPinned: boolean,
): Promise<{ ok: boolean; removed: number; remaining: number; msg: string }> {
  const pid = playlistId.trim();
  if (!pid) {
    return { ok: false, removed: 0, remaining: 0, msg: '再生リスト ID が不正です。' };
  }

  const led = await loadTaLedger();
  const listIds = await YTA.playlistIds(pid, 2000);
  if (listIds.length === 0) {
    return { ok: true, removed: 0, remaining: 0, msg: '再生リストは既に空です。' };
  }

  const targets = keepPinned ? listIds.filter((id) => !led.keep[id]) : listIds;
  const remaining = listIds.length - targets.length;
  const now = Date.now();
  let removed = 0;

  for (let i = 0; i < targets.length; i += 20) {
    const chunk = targets.slice(i, i + 20);
    try {
      await YTA.removeVideosBatch(pid, chunk);
      for (const id of chunk) {
        led.removed[id] = now;
        delete led.added[id];
        delete led.seen[id];
        if (!keepPinned) delete led.keep[id];
      }
      removed += chunk.length;
    } catch {
      // バッチ失敗時は 1 件ずつフォールバック削除
      for (const id of chunk) {
        try {
          await YTA.removeVideo(pid, id);
          led.removed[id] = now;
          delete led.added[id];
          delete led.seen[id];
          if (!keepPinned) delete led.keep[id];
          removed += 1;
        } catch {
          // 個別エラーはスキップ
        }
      }
    }
  }

  led.msg = `全削除: ${removed} 件削除（残り ${remaining} 件）`;
  await saveTaLedger(led);
  return { ok: true, removed, remaining, msg: led.msg };
}

/**
 * 定期実行アラーム（3時間ごと確認）を登録する
 */
export function ensureTaAlarm(): void {
  chrome.alarms.create(TA_ALARM_NAME, { periodInMinutes: 180, delayInMinutes: 2 });
}

/**
 * アラーム発火時・起動 30 秒後の判定実行
 */
export async function checkAndRunTaIfDue(): Promise<void> {
  const [set, led] = await Promise.all([loadTaSettings(), loadTaLedger()]);
  if (taDue(set, led)) {
    await taRun(false);
  }
}

/**
 * chrome.runtime.onStartup 時の 30 秒後チェックを予約する
 */
export function scheduleTaStartupCheck(): void {
  setTimeout(() => {
    void checkAndRunTaIfDue();
  }, 30 * 1000);
}
