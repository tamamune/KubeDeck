import {
  classifyTrendCategory,
  DEFAULT_TRACKED_REGIONS,
  formatTrafficNumber,
  getTrendGeoLabel,
  isValidTrendGeo,
  mapGoogleCategoryIds,
  parseApproxTraffic,
  type TrendCategory,
  type TrendGeo,
  type TrendHours,
} from '../shared/trendMeta';

export type { TrendCategory, TrendGeo, TrendHours };

/** 急上昇ワードに紐づくニュース項目 */
export interface TrendNewsItem {
  title: string;
  snippet: string;
  url: string;
  picture: string;
  source: string;
}

/** Google 急上昇ワード 1 件のデータ */
export interface TrendEntry {
  title: string;
  approxTraffic: string;
  volume: number;
  growthPercent: number | null;
  pubDate: string;
  timestamp: number;
  picture: string;
  pictureSource: string;
  category: Exclude<TrendCategory, 'all'>;
  categories: Exclude<TrendCategory, 'all'>[];
  relatedQueries: string[];
  newsItems: TrendNewsItem[];
}

/** 地域別検索インタレスト集計 1 件のデータ */
export interface RegionInterestEntry {
  geo: string;
  pref: string;
  score: number;
  totalVolume: number;
  topKeywords: string;
}

/** キーワード別ニュース補完結果 */
export interface TrendNewsFetchResult {
  picture: string;
  pictureSource: string;
  newsItems: TrendNewsItem[];
}

interface CacheBucket {
  fetchedAt: number;
  items: TrendEntry[];
}

interface RegionCacheBucket {
  fetchedAt: number;
  regions: RegionInterestEntry[];
}

interface NewsCacheBucket {
  fetchedAt: number;
  result: TrendNewsFetchResult;
}

const CACHE_TTL_MS = 3 * 60 * 1000;
const REGION_CACHE_TTL_MS = 10 * 60 * 1000;
const NEWS_CACHE_TTL_MS = 15 * 60 * 1000;
const trendCache = new Map<string, CacheBucket>();
const regionCache = new Map<string, RegionCacheBucket>();
const newsCache = new Map<string, NewsCacheBucket>();

const VALID_HOURS: ReadonlySet<number> = new Set([4, 24, 48, 168]);

/**
 * 比較用のタイトル正規化ヘルパー
 */
function normalizeTitleKey(title: string): string {
  return title.toLowerCase().replace(/\s+/g, '');
}

/**
 * XML エンティティおよび CDATA をデコードしてプレーン文字列へ変換する
 */
function decodeXmlText(raw: string): string {
  const withoutCdata = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return withoutCdata
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

/**
 * XML ブロック内から指定タグのテキストを抽出する
 */
function extractTag(block: string, tagName: string): string {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)</${escaped}>`, 'i');
  const match = block.match(re);
  return match ? decodeXmlText(match[1]) : '';
}

/**
 * Google Trends RSS XML を TrendEntry 配列にパースする
 */
function parseTrendsRss(xml: string): TrendEntry[] {
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  const entries: TrendEntry[] = [];

  for (const itemXml of itemMatches) {
    const title = extractTag(itemXml, 'title');
    if (!title) continue;

    const approxTraffic = extractTag(itemXml, 'ht:approx_traffic');
    const volume = parseApproxTraffic(approxTraffic);
    const pubDate = extractTag(itemXml, 'pubDate');
    const parsedTime = pubDate ? Date.parse(pubDate) : NaN;
    const timestamp = Number.isFinite(parsedTime) ? parsedTime : 0;
    const picture = extractTag(itemXml, 'ht:picture');
    const pictureSource = extractTag(itemXml, 'ht:picture_source');

    const newsMatches = itemXml.match(/<ht:news_item>[\s\S]*?<\/ht:news_item>/gi) ?? [];
    const newsItems: TrendNewsItem[] = [];
    for (const newsXml of newsMatches) {
      const newsTitle = extractTag(newsXml, 'ht:news_item_title');
      const newsUrl = extractTag(newsXml, 'ht:news_item_url');
      if (!newsTitle || !newsUrl) continue;
      newsItems.push({
        title: newsTitle,
        snippet: extractTag(newsXml, 'ht:news_item_snippet'),
        url: newsUrl,
        picture: extractTag(newsXml, 'ht:news_item_picture'),
        source: extractTag(newsXml, 'ht:news_item_source'),
      });
    }

    const fallbackCat = classifyTrendCategory(title, newsItems);
    entries.push({
      title,
      approxTraffic,
      volume,
      growthPercent: null,
      pubDate,
      timestamp,
      picture,
      pictureSource,
      category: fallbackCat,
      categories: [fallbackCat],
      relatedQueries: [],
      newsItems,
    });
  }

  return entries;
}

/**
 * 本家 Google Trends HTML の AF_initDataCallback(ds:0) から全件データを抽出・パースする
 */
function parseTrendsDs0Html(html: string): TrendEntry[] {
  const match = html.match(
    /AF_initDataCallback\(\{key:\s*'ds:0'[\s\S]*?data:([\s\S]*?),\s*sideChannel:/,
  );
  if (!match) {
    throw new Error('Google Trends 本家データの抽出に失敗しました。');
  }

  const parsed = JSON.parse(match[1]) as unknown;
  if (!Array.isArray(parsed) || !Array.isArray(parsed[1])) {
    throw new Error('Google Trends 本家データの形式が想定と異なります。');
  }

  const rows = parsed[1] as unknown[];
  const entries: TrendEntry[] = [];

  for (const rawRow of rows) {
    if (!Array.isArray(rawRow)) continue;
    const title = typeof rawRow[0] === 'string' ? rawRow[0].trim() : '';
    if (!title) continue;

    // row[3]?.[0] は Unix 秒
    const rawTs = Array.isArray(rawRow[3]) ? rawRow[3][0] : null;
    const timestamp = typeof rawTs === 'number' && Number.isFinite(rawTs) ? rawTs * 1000 : 0;
    const pubDate = timestamp > 0 ? new Date(timestamp).toUTCString() : '';

    // row[6] は検索ボリューム（数値）
    const volume = typeof rawRow[6] === 'number' && Number.isFinite(rawRow[6]) ? rawRow[6] : 0;
    const approxTraffic = formatTrafficNumber(volume);

    // row[8] は急上昇率（例: 1000 → +1,000%）
    const growthPercent =
      typeof rawRow[8] === 'number' && Number.isFinite(rawRow[8]) ? rawRow[8] : null;

    // row[9] は関連キーワード配列（タイトル自身を除外して上位8件）
    const titleKey = normalizeTitleKey(title);
    const relatedQueries: string[] = [];
    if (Array.isArray(rawRow[9])) {
      for (const q of rawRow[9]) {
        if (typeof q !== 'string') continue;
        const trimmed = q.trim();
        if (!trimmed || normalizeTitleKey(trimmed) === titleKey) continue;
        if (!relatedQueries.includes(trimmed)) {
          relatedQueries.push(trimmed);
          if (relatedQueries.length >= 8) break;
        }
      }
    }

    // row[10] は公式カテゴリ ID 配列
    const categories = mapGoogleCategoryIds(rawRow[10]);

    entries.push({
      title,
      approxTraffic,
      volume,
      growthPercent,
      pubDate,
      timestamp,
      picture: '',
      pictureSource: '',
      category: categories[0],
      categories,
      relatedQueries,
      newsItems: [],
    });
  }

  return entries;
}

/**
 * RSS 側の画像・ニュース記事を本家 ds:0 エントリへマージする
 */
function mergeRssNewsIntoDs0(ds0Items: TrendEntry[], rssItems: TrendEntry[]): TrendEntry[] {
  const rssMap = new Map<string, TrendEntry>();
  for (const r of rssItems) {
    rssMap.set(normalizeTitleKey(r.title), r);
  }

  return ds0Items.map((item) => {
    const matched = rssMap.get(normalizeTitleKey(item.title));
    if (!matched) return item;
    return {
      ...item,
      picture: matched.picture || item.picture,
      pictureSource: matched.pictureSource || item.pictureSource,
      newsItems: matched.newsItems.length > 0 ? matched.newsItems : item.newsItems,
    };
  });
}

/**
 * Google Trends の急上昇ワード（本家 ds:0 全件 + RSS ニュース統合）を取得する
 */
export async function fetchGoogleTrends(
  rawHours: number,
  forceRefresh = false,
  rawGeo = 'JP',
): Promise<TrendEntry[]> {
  const hours: TrendHours = VALID_HOURS.has(rawHours) ? (rawHours as TrendHours) : 24;
  const geo: TrendGeo = isValidTrendGeo(rawGeo) ? rawGeo : 'JP';
  const cacheKey = `${geo}:${hours}`;

  const cached = trendCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.items;
  }

  const pageUrl = `https://trends.google.com/trending?geo=${geo}&hl=ja&hours=${hours}`;
  const rssUrl = `https://trends.google.com/trending/rss?geo=${geo}&hours=${hours}`;

  const [pageRes, rssRes] = await Promise.allSettled([
    fetch(pageUrl, { method: 'GET', cache: 'no-store' }),
    fetch(rssUrl, { method: 'GET', cache: 'no-store' }),
  ]);

  let rssItems: TrendEntry[] = [];
  if (rssRes.status === 'fulfilled' && rssRes.value.ok) {
    const xml = await rssRes.value.text();
    rssItems = parseTrendsRss(xml);
  }

  let items: TrendEntry[] = [];
  if (pageRes.status === 'fulfilled' && pageRes.value.ok) {
    try {
      const html = await pageRes.value.text();
      const ds0Items = parseTrendsDs0Html(html);
      items = mergeRssNewsIntoDs0(ds0Items, rssItems);
    } catch {
      items = rssItems;
    }
  } else {
    items = rssItems;
  }

  if (items.length === 0) {
    throw new Error('Google 急上昇ワードの取得に失敗しました。');
  }

  trendCache.set(cacheKey, { fetchedAt: Date.now(), items });
  return items;
}

/**
 * Bing のニュースリダイレクトリンクから実記事 URL を抽出する
 */
function unwrapBingNewsUrl(rawLink: string): string {
  try {
    const u = new URL(rawLink);
    const target = u.searchParams.get('url');
    if (target && /^https?:\/\//i.test(target)) {
      return target;
    }
  } catch {
    // そのまま返す
  }
  return rawLink;
}

/**
 * Bing News RSS XML から最大3件のニュース記事を抽出する
 */
function parseBingNewsRss(xml: string): TrendNewsItem[] {
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  const newsItems: TrendNewsItem[] = [];

  for (const itemXml of itemMatches) {
    const title = extractTag(itemXml, 'title');
    const rawLink = extractTag(itemXml, 'link');
    if (!title || !rawLink) continue;

    const snippet = extractTag(itemXml, 'description');
    const source = extractTag(itemXml, 'News:Source');
    const rawImage = extractTag(itemXml, 'News:Image');
    const picture = rawImage ? rawImage.replace(/^http:\/\//i, 'https://') : '';

    newsItems.push({
      title,
      snippet,
      url: unwrapBingNewsUrl(rawLink),
      picture,
      source,
    });
    if (newsItems.length >= 3) break;
  }

  return newsItems;
}

/**
 * Google News RSS XML から最大3件のニュース記事を抽出する（Bing 失敗時フォールバック）
 */
function parseGoogleNewsRss(xml: string): TrendNewsItem[] {
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  const newsItems: TrendNewsItem[] = [];

  for (const itemXml of itemMatches) {
    let title = extractTag(itemXml, 'title');
    const link = extractTag(itemXml, 'link');
    if (!title || !link) continue;

    const source = extractTag(itemXml, 'source');
    if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(source.length + 3)).trim();
    }

    newsItems.push({
      title,
      snippet: '',
      url: link,
      picture: '',
      source,
    });
    if (newsItems.length >= 3) break;
  }

  return newsItems;
}

/**
 * Bing News RSS（失敗時は Google News RSS にフォールバック）からニュース記事（最大3件）を取得する
 */
export async function fetchTrendNews(query: string): Promise<TrendNewsFetchResult> {
  const trimmed = query.trim();
  if (!trimmed) {
    return { picture: '', pictureSource: '', newsItems: [] };
  }

  const key = normalizeTitleKey(trimmed);
  const cached = newsCache.get(key);
  if (cached && Date.now() - cached.fetchedAt < NEWS_CACHE_TTL_MS) {
    return cached.result;
  }

  let newsItems: TrendNewsItem[] = [];

  // 1. Bing News RSS（サムネ付き）
  try {
    const bingUrl = `https://www.bing.com/news/search?q=${encodeURIComponent(trimmed)}&format=rss&mkt=ja-JP`;
    const res = await fetch(bingUrl, { method: 'GET', cache: 'no-store' });
    if (res.ok) {
      const xml = await res.text();
      newsItems = parseBingNewsRss(xml);
    }
  } catch {
    // フォールバックへ
  }

  // 2. Bing が0件またはエラー時は Google News RSS へフォールバック
  if (newsItems.length === 0) {
    try {
      const gUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(trimmed)}&hl=ja&gl=JP&ceid=JP:ja`;
      const res = await fetch(gUrl, { method: 'GET', cache: 'no-store' });
      if (res.ok) {
        const xml = await res.text();
        newsItems = parseGoogleNewsRss(xml);
      }
    } catch {
      // 何もしない
    }
  }

  const firstWithPic = newsItems.find((n) => n.picture) ?? newsItems[0];
  const result: TrendNewsFetchResult = {
    picture: firstWithPic?.picture ?? '',
    pictureSource: firstWithPic?.source ?? '',
    newsItems,
  };

  // 空結果（0件）はキャッシュしない
  if (newsItems.length > 0) {
    newsCache.set(key, { fetchedAt: Date.now(), result });
  }
  return result;
}

/**
 * 指定された都道府県コード配列（最大6件）の RSS を並列取得して地域別検索インタレスト指数（0〜100）を算出する
 */
export async function fetchRegionalInterest(
  rawHours: number,
  forceRefresh = false,
  rawGeos?: string[],
): Promise<RegionInterestEntry[]> {
  const hours: TrendHours = VALID_HOURS.has(rawHours) ? (rawHours as TrendHours) : 24;

  const geos: string[] = [];
  if (Array.isArray(rawGeos)) {
    for (const g of rawGeos) {
      if (typeof g === 'string' && g !== 'JP' && isValidTrendGeo(g) && !geos.includes(g)) {
        geos.push(g);
        if (geos.length >= 6) break;
      }
    }
  }
  const targetGeos = geos.length > 0 ? geos : [...DEFAULT_TRACKED_REGIONS];
  const cacheKey = `${hours}:${targetGeos.join(',')}`;

  const cached = regionCache.get(cacheKey);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < REGION_CACHE_TTL_MS) {
    return cached.regions;
  }

  const settled = await Promise.allSettled(
    targetGeos.map(async (geo) => {
      const res = await fetch(
        `https://trends.google.com/trending/rss?geo=${geo}&hours=${hours}`,
        { method: 'GET', cache: 'no-store' },
      );
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const xml = await res.text();
      const entries = parseTrendsRss(xml);
      const totalVolume = entries.reduce((sum, e) => sum + e.volume, 0);
      const topKeywords = entries
        .slice(0, 2)
        .map((e) => e.title)
        .join(' / ');
      return {
        geo,
        pref: getTrendGeoLabel(geo, false),
        totalVolume,
        topKeywords,
      };
    }),
  );

  const rawList: Array<{
    geo: string;
    pref: string;
    totalVolume: number;
    topKeywords: string;
  }> = [];

  for (const r of settled) {
    if (r.status === 'fulfilled') {
      rawList.push(r.value);
    }
  }

  if (rawList.length === 0) {
    return [];
  }

  const maxVolume = Math.max(...rawList.map((x) => x.totalVolume), 1);
  const regions: RegionInterestEntry[] = rawList
    .map((x) => ({
      geo: x.geo,
      pref: x.pref,
      totalVolume: x.totalVolume,
      score: Math.round((x.totalVolume / maxVolume) * 100),
      topKeywords: x.topKeywords,
    }))
    .sort((a, b) => b.score - a.score);

  regionCache.set(cacheKey, { fetchedAt: Date.now(), regions });
  return regions;
}
