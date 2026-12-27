import { TA_KEY_KEY } from '../shared/taTypes';

export interface TrendingRankingItem {
  rank: number;
  videoId: string;
  title: string;
  channelName: string;
  channelId: string;
  category: string;
  thumbnailUrl: string;
  durationText: string;
  metaText: string;
}

export interface YtApiQuotaStatus {
  day: string;
  used: number;
  limit: number;
  remaining: number;
}

export interface TrendingScrapeResult {
  dateKey: string;
  items: TrendingRankingItem[];
  categories: string[];
}

export interface TrendingApiResult {
  categoryId: string;
  items: TrendingRankingItem[];
  quota: YtApiQuotaStatus;
}

const QUOTA_STORAGE_KEY = 'tf-yt-api-quota';
const QUOTA_DAILY_LIMIT = 10_000;
const ALL_CACHE_PREFIX = 'tf-trd-all-v3-';
const LEGACY_ALL_CACHE_PREFIX = 'tf-trd-all-';
const CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_STORED_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const YT_CATEGORY_LABELS: Record<string, string> = {
  '1': 'Film & Animation',
  '2': 'Autos & Vehicles',
  '10': 'Music',
  '15': 'Pets & Animals',
  '17': 'Sports',
  '18': 'Short Movies',
  '19': 'Travel & Events',
  '20': 'Gaming',
  '22': 'People & Blogs',
  '23': 'Comedy',
  '24': 'Entertainment',
  '25': 'News & Politics',
  '26': 'Howto & Style',
  '27': 'Education',
  '28': 'Science & Technology',
  '29': 'Nonprofits & Activism',
};

const scrapeMemCache = new Map<string, { at: number; items: TrendingRankingItem[] }>();
const apiMemCache = new Map<string, { at: number; items: TrendingRankingItem[] }>();

/**
 * 太平洋時間（YouTube API クォータリセット基準）の日付キー YYYY-MM-DD を返す
 */
function getPacificDateKey(): string {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Los_Angeles',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
  } catch {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}

/**
 * ローカル日付の YYYY-MM-DD を返す
 */
function getLocalTodayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/**
 * HTML エンティティをデコードする
 */
function decodeHtml(raw: string): string {
  return raw
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

/**
 * ISO8601 の再生時間（例: PT1H2M3S）を h:mm:ss / m:ss に変換する
 */
function formatIsoDuration(iso: string): string {
  const m = iso.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  if (!m) return '';
  const h = Number(m[1] || 0);
  const min = Number(m[2] || 0);
  const sec = Number(m[3] || 0);
  if (h > 0) {
    return `${h}:${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  return `${min}:${String(sec).padStart(2, '0')}`;
}

/**
 * 視聴回数を読みやすい日本語表記に整形する
 */
function formatViewCount(raw: string | undefined): string {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n >= 100_000_000) return `${(n / 100_000_000).toFixed(1)}億回視聴`;
  if (n >= 10_000) return `${(n / 10_000).toFixed(1)}万回視聴`;
  return `${Math.round(n).toLocaleString()}回視聴`;
}

/**
 * 本日の YouTube Data API v3 クォータ利用状況を取得する（日付変更で自動リセット）
 */
export async function getYtApiQuota(): Promise<YtApiQuotaStatus> {
  const today = getPacificDateKey();
  const data = await chrome.storage.local.get(QUOTA_STORAGE_KEY);
  const raw = data[QUOTA_STORAGE_KEY] as { day?: unknown; used?: unknown } | undefined;
  const used =
    raw && raw.day === today && typeof raw.used === 'number' && Number.isFinite(raw.used) && raw.used >= 0
      ? Math.floor(raw.used)
      : 0;
  return {
    day: today,
    used,
    limit: QUOTA_DAILY_LIMIT,
    remaining: Math.max(0, QUOTA_DAILY_LIMIT - used),
  };
}

/**
 * YouTube Data API v3 のクォータ使用量を記録する
 */
export async function recordYtApiQuotaUsage(units = 1): Promise<YtApiQuotaStatus> {
  const current = await getYtApiQuota();
  const nextUsed = Math.max(0, current.used + Math.max(0, Math.floor(units)));
  await chrome.storage.local.set({
    [QUOTA_STORAGE_KEY]: { day: current.day, used: nextUsed },
  });
  return {
    day: current.day,
    used: nextUsed,
    limit: current.limit,
    remaining: Math.max(0, current.limit - nextUsed),
  };
}

/**
 * 古い全カテゴリ過去日キャッシュ（30日超）を削除する
 */
async function purgeOldAllScrapeCache(): Promise<void> {
  const all = await chrome.storage.local.get(null);
  const cutoff = Date.now() - MAX_STORED_DAYS * DAY_MS;
  const keysToRemove: string[] = [];

  for (const key of Object.keys(all)) {
    if (key.startsWith(LEGACY_ALL_CACHE_PREFIX) && !key.startsWith(ALL_CACHE_PREFIX)) {
      keysToRemove.push(key);
      continue;
    }
    if (!key.startsWith(ALL_CACHE_PREFIX)) continue;
    const dateStr = key.slice(ALL_CACHE_PREFIX.length);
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
 * youtube-trending.info の HTML から全カテゴリの急上昇動画を順番通りに抽出する
 */
function parseAllTrendingInfoHtml(html: string): TrendingRankingItem[] {
  // card-body で誤分割しないよう、class="card " または class="card" のみで分割する
  const parts = html.split(/<div\s+class="card(?:\s|")/i);
  const items: TrendingRankingItem[] = [];
  const seen = new Set<string>();

  for (let i = 1; i < parts.length; i += 1) {
    const block = parts[i];
    const idMatch = block.match(/data-video-id="([^"]+)"/i);
    const videoId = idMatch ? idMatch[1].trim() : '';
    if (!videoId || seen.has(videoId)) continue;
    seen.add(videoId);

    const titleMatch = block.match(/data-title="([^"]*)"/i);
    const title = titleMatch ? decodeHtml(titleMatch[1]) : videoId;

    const catMatch = block.match(/<li[^>]*>\s*<small>\s*Category\s*:\s*([^<]+)<\/small>/i);
    const category = catMatch ? decodeHtml(catMatch[1]) : 'Other';

    const chIdMatch = block.match(
      /<small>\s*Channel\s*<\/small>\s*:\s*<a[^>]*href="[^"]*channel_id=([^"&]+)"[^>]*>([^<]+)<\/a>/i,
    );
    const chMatch = chIdMatch
      ? null
      : block.match(/<small>\s*Channel\s*<\/small>\s*:\s*<a[^>]*>([^<]+)<\/a>/i);
    const channelId = chIdMatch ? decodeHtml(chIdMatch[1]) : '';
    const channelName = chIdMatch
      ? decodeHtml(chIdMatch[2])
      : chMatch
        ? decodeHtml(chMatch[1])
        : '';

    const durMatch = block.match(/<i[^>]*fa-clock[^>]*><\/i>\s*([0-9:]+)/i);
    const durationText = durMatch ? durMatch[1].trim() : '';

    const viewsMatch = block.match(/<i[^>]*fa-eye[^>]*><\/i>\s*([0-9.,]+[KMB]?)/i);
    const metaText = viewsMatch ? `${viewsMatch[1].trim()} 回視聴` : '';

    items.push({
      rank: items.length + 1,
      videoId,
      title,
      channelName,
      channelId,
      category,
      thumbnailUrl: `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`,
      durationText,
      metaText,
    });
  }

  return items;
}

/**
 * youtube-trending.info から指定日の全カテゴリ急上昇ランキングを取得する
 */
export async function fetchTrendingScrapeRanking(
  rawDateKey: string,
  forceRefresh = false,
): Promise<TrendingScrapeResult> {
  const todayKey = getLocalTodayKey();
  const dateKey = /^\d{4}-\d{2}-\d{2}$/.test(rawDateKey) ? rawDateKey : todayKey;
  const isToday = dateKey === todayKey;
  let items: TrendingRankingItem[] | null = null;

  if (!forceRefresh) {
    if (isToday) {
      const mem = scrapeMemCache.get(dateKey);
      if (mem && Date.now() - mem.at < CACHE_TTL_MS) {
        items = mem.items;
      }
    } else {
      const storageKey = `${ALL_CACHE_PREFIX}${dateKey}`;
      const stored = await chrome.storage.local.get(storageKey);
      if (Array.isArray(stored[storageKey])) {
        items = stored[storageKey] as TrendingRankingItem[];
      }
    }
  }

  if (!items) {
    // クエリパラメータ名は元サイト仕様に合わせて contry_code とする
    const url = `https://youtube-trending.info/video_list?date=${encodeURIComponent(dateKey)}&contry_code=JP`;
    const res = await fetch(url, { method: 'GET', cache: 'no-store' });
    if (!res.ok) {
      throw new Error(`youtube-trending.info 取得エラー [HTTP ${res.status}]`);
    }
    const html = await res.text();
    items = parseAllTrendingInfoHtml(html);

    if (isToday) {
      scrapeMemCache.set(dateKey, { at: Date.now(), items });
    } else if (items.length > 0) {
      await chrome.storage.local.set({ [`${ALL_CACHE_PREFIX}${dateKey}`]: items });
    }
    void purgeOldAllScrapeCache();
  }

  const catSet = new Set<string>();
  for (const item of items) {
    if (item.category) catSet.add(item.category);
  }

  return {
    dateKey,
    items,
    categories: Array.from(catSet),
  };
}

/**
 * YouTube Data API v3 から急上昇ランキング（総合 / ジャンル別）を取得し、クォータを記録する
 */
export async function fetchTrendingApiRanking(
  rawCategoryId = 'all',
  forceRefresh = false,
): Promise<TrendingApiResult> {
  const categoryId = rawCategoryId && rawCategoryId.trim() ? rawCategoryId.trim() : 'all';

  if (!forceRefresh) {
    const mem = apiMemCache.get(categoryId);
    if (mem && Date.now() - mem.at < CACHE_TTL_MS) {
      const quota = await getYtApiQuota();
      return { categoryId, items: mem.items, quota };
    }
  }

  const keyRes = await chrome.storage.local.get(TA_KEY_KEY);
  const apiKey = typeof keyRes[TA_KEY_KEY] === 'string' ? keyRes[TA_KEY_KEY].trim() : '';
  if (!apiKey) {
    throw new Error(
      'YouTube Data API v3 キーが未設定です。スマートフォルダ編集または音楽自動登録設定から API キーを入力してください。',
    );
  }

  const params = new URLSearchParams({
    part: 'snippet,contentDetails,statistics',
    chart: 'mostPopular',
    regionCode: 'JP',
    maxResults: '50',
    key: apiKey,
  });
  if (categoryId !== 'all') {
    params.set('videoCategoryId', categoryId);
  }

  const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params.toString()}`, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`YouTube Data API v3 エラー [HTTP ${res.status}]`);
  }

  const data = (await res.json()) as {
    items?: Array<{
      id?: string;
      snippet?: {
        title?: string;
        channelTitle?: string;
        channelId?: string;
        categoryId?: string;
        thumbnails?: {
          medium?: { url?: string };
          high?: { url?: string };
          default?: { url?: string };
        };
      };
      contentDetails?: { duration?: string };
      statistics?: { viewCount?: string };
    }>;
  };

  const items: TrendingRankingItem[] = [];
  for (const raw of data.items ?? []) {
    const videoId = typeof raw.id === 'string' ? raw.id.trim() : '';
    if (!videoId) continue;
    const catId = typeof raw.snippet?.categoryId === 'string' ? raw.snippet.categoryId.trim() : '';
    const thumb =
      raw.snippet?.thumbnails?.high?.url ||
      raw.snippet?.thumbnails?.medium?.url ||
      raw.snippet?.thumbnails?.default?.url ||
      `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;

    items.push({
      rank: items.length + 1,
      videoId,
      title: typeof raw.snippet?.title === 'string' ? raw.snippet.title.trim() : videoId,
      channelName: typeof raw.snippet?.channelTitle === 'string' ? raw.snippet.channelTitle.trim() : '',
      channelId: typeof raw.snippet?.channelId === 'string' ? raw.snippet.channelId.trim() : '',
      category: YT_CATEGORY_LABELS[catId] || (catId ? `Category ${catId}` : 'Other'),
      thumbnailUrl: thumb,
      durationText: formatIsoDuration(raw.contentDetails?.duration ?? ''),
      metaText: formatViewCount(raw.statistics?.viewCount),
    });
  }

  apiMemCache.set(categoryId, { at: Date.now(), items });
  const quota = await recordYtApiQuotaUsage(1);
  return { categoryId, items, quota };
}
