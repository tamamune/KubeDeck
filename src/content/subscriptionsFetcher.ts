import { parseAgeSeconds, SubscribedChannelLookup } from './feedFilter';
import { extractYtInitialData } from './playlistFetcher';

export interface SubscribedChannelItem {
  title: string;
  href: string;
  avatarUrl: string;
  channelId?: string;
}

export interface SubscriptionVideoItem {
  videoId: string;
  title: string;
  channelName: string;
  channelUrl: string;
  channelId?: string;
  watchUrl: string;
  thumbnailUrl: string;
  durationText: string;
  viewsText: string;
  publishedText: string;
  ageSeconds: number;
  uploadDateKey: string;
  uploadDateLabel: string;
  isLive: boolean;
  isShort: boolean;
  /** 配信予定・プレミア公開予定かどうか */
  isUpcoming?: boolean;
  /** プレミア公開かどうか */
  isPremiere?: boolean;
  /** 予定開始日時（Unix ms） */
  scheduledStartTimeMs?: number;
  /** YouTube 上の視聴済み進捗率（0〜100） */
  watchedPercent?: number;
}

interface InnerTubeConfig {
  apiKey: string;
  clientVersion: string;
  visitorData: string;
  sessionIndex: string;
  delegatedSessionId: string;
}

const SEVEN_DAYS_SECONDS = 7 * 86400;
const VIDEOS_CACHE_TTL_MS = 3 * 60 * 1000;
const MAX_VIDEO_CONTINUATION_PAGES = 15;
const MAX_CHANNEL_CONTINUATION_PAGES = 30;
const WEEKDAYS_JA = ['日', '月', '火', '水', '木', '金', '土'];

let subscribedChannelsCache: SubscribedChannelItem[] | null = null;
let subscribedLookupCache: SubscribedChannelLookup | null = null;
let subscribedChannelsPromise: Promise<SubscribedChannelItem[]> | null = null;

let recentVideosCache: SubscriptionVideoItem[] | null = null;
let recentVideosFetchedAt = 0;
let recentVideosPromise: Promise<SubscriptionVideoItem[]> | null = null;

let allFeedVideosCache: SubscriptionVideoItem[] | null = null;
let allFeedVideosFetchedAt = 0;
let allFeedVideosPromise: Promise<SubscriptionVideoItem[]> | null = null;

let liveUpcomingCache: SubscriptionVideoItem[] | null = null;
let liveUpcomingFetchedAt = 0;
let liveUpcomingPromise: Promise<SubscriptionVideoItem[]> | null = null;

/**
 * URL パスを比較用に正規化する
 */
function normalizeChannelHref(href: string): string {
  return href.split('?')[0].replace(/\/$/, '').toLowerCase();
}

/**
 * オブジェクトかどうかを安全に判定する
 */
function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

/**
 * YouTube のテキストオブジェクトから文字列を取り出す
 */
function readText(node: unknown): string {
  if (typeof node === 'string') return node.trim();
  if (!node || typeof node !== 'object') return '';
  const obj = node as Record<string, unknown>;
  if (typeof obj.simpleText === 'string') return obj.simpleText.trim();
  if (typeof obj.content === 'string') return obj.content.trim();
  if (Array.isArray(obj.runs)) {
    return (obj.runs as Array<Record<string, unknown>>)
      .map((r) => (typeof r?.text === 'string' ? r.text : ''))
      .join('')
      .trim();
  }
  return '';
}

/**
 * オブジェクトツリー内から指定キーの値を再帰的に収集する
 */
function findNestedByKey(root: unknown, targetKey: string): unknown[] {
  const results: unknown[] = [];
  const stack: unknown[] = [root];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || typeof current !== 'object') continue;
    if (Array.isArray(current)) {
      for (let i = current.length - 1; i >= 0; i--) stack.push(current[i]);
      continue;
    }
    const obj = current as Record<string, unknown>;
    if (targetKey in obj && obj[targetKey] !== undefined) {
      results.push(obj[targetKey]);
    }
    const values = Object.values(obj);
    for (let i = values.length - 1; i >= 0; i--) stack.push(values[i]);
  }
  return results;
}

/**
 * HTML 文字列から InnerTube API 呼び出しに必要な設定値を抽出する
 */
function extractInnerTubeConfig(html: string): InnerTubeConfig {
  const readString = (key: string): string => {
    const match = html.match(new RegExp(`"${key}"\\s*:\\s*"([^"]*)"`));
    return match?.[1] ?? '';
  };

  return {
    apiKey: readString('INNERTUBE_API_KEY'),
    clientVersion: readString('INNERTUBE_CLIENT_VERSION') || '2.20260101.00.00',
    visitorData: readString('VISITOR_DATA'),
    sessionIndex: readString('SESSION_INDEX') || '0',
    delegatedSessionId: readString('DELEGATED_SESSION_ID'),
  };
}

/**
 * Cookie から指定名の値を取得する
 */
function readCookie(name: string): string {
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]+)`));
  return match?.[1] ? decodeURIComponent(match[1]) : '';
}

/**
 * SHA-1 ハッシュを 16 進文字列で返す
 */
async function sha1Hex(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-1', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * InnerTube browse API 用の認証ヘッダを構築する
 */
async function buildInnerTubeHeaders(config: InnerTubeConfig): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Origin': location.origin,
    'X-Goog-AuthUser': config.sessionIndex || '0',
  };

  if (config.visitorData) {
    headers['X-Goog-Visitor-Id'] = config.visitorData;
  }
  if (config.delegatedSessionId) {
    headers['X-Goog-PageId'] = config.delegatedSessionId;
  }

  const sapisid =
    readCookie('SAPISID') ||
    readCookie('__Secure-3PAPISID') ||
    readCookie('__Secure-1PAPISID');
  if (sapisid) {
    const ts = Math.floor(Date.now() / 1000);
    const hash = await sha1Hex(`${ts} ${sapisid} ${location.origin}`);
    headers['Authorization'] = `SAPISIDHASH ${ts}_${hash}`;
  }

  return headers;
}

/**
 * データツリーから未使用の continuationCommand.token を取り出す
 */
function extractContinuationToken(root: unknown, usedTokens: Set<string>): string | null {
  const commands = findNestedByKey(root, 'continuationCommand');
  for (const cmd of commands) {
    const obj = asRecord(cmd);
    const token = typeof obj?.token === 'string' ? obj.token : '';
    if (token && !usedTokens.has(token)) {
      return token;
    }
  }
  return null;
}

/**
 * InnerTube /youtubei/v1/browse で継続ページを取得する
 */
async function fetchBrowseContinuation(
  config: InnerTubeConfig,
  token: string,
): Promise<unknown | null> {
  if (!config.apiKey) return null;

  const headers = await buildInnerTubeHeaders(config);
  const client: Record<string, unknown> = {
    clientName: 'WEB',
    clientVersion: config.clientVersion,
    hl: 'ja',
    gl: 'JP',
  };
  if (config.visitorData) {
    client.visitorData = config.visitorData;
  }

  const res = await fetch(
    `/youtubei/v1/browse?key=${encodeURIComponent(config.apiKey)}`,
    {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify({
        context: { client },
        continuation: token,
      }),
    },
  );
  if (!res.ok) return null;
  return res.json();
}

/**
 * 展開サイドバーのDOMから登録済みチャンネル一覧を抽出する（フォールバック用）
 */
function readSubscribedChannelsFromSidebar(): SubscribedChannelItem[] {
  const sections = document.querySelectorAll<HTMLElement>(
    'ytd-guide-renderer ytd-guide-section-renderer',
  );
  const results: SubscribedChannelItem[] = [];
  const seen = new Set<string>();

  for (const section of sections) {
    const titleEl = section.querySelector<HTMLElement>('#guide-section-title');
    const titleText = titleEl?.textContent?.trim() ?? '';
    const hasAllChannelsLink = Boolean(section.querySelector('a[href="/feed/channels"]'));
    if (!hasAllChannelsLink && !titleText.includes('登録チャンネル')) {
      continue;
    }

    const entries = section.querySelectorAll<HTMLElement>('ytd-guide-entry-renderer');
    for (const entry of entries) {
      const link = entry.querySelector<HTMLAnchorElement>(
        'a[href*="/@"], a[href*="/channel/"]',
      );
      const rawHref = link?.getAttribute('href')?.trim() ?? '';
      if (!rawHref || rawHref.startsWith('/feed/')) continue;
      if (seen.has(rawHref)) continue;

      const labelEl = entry.querySelector<HTMLElement>('.title, yt-formatted-string.title');
      const title = labelEl?.textContent?.trim() || link?.getAttribute('title')?.trim() || '';
      if (!title) continue;

      const img = entry.querySelector<HTMLImageElement>('img');
      const avatarUrl = img?.src || img?.getAttribute('src') || '';

      seen.add(rawHref);
      results.push({ title, href: rawHref, avatarUrl });
    }
  }

  return results;
}

/**
 * オブジェクトツリー内から channelRenderer を再帰的に収集して results へ追記する
 */
function collectChannelRenderers(
  root: unknown,
  seen: Set<string>,
  results: SubscribedChannelItem[],
): void {
  const stack: unknown[] = [root];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || typeof current !== 'object') continue;

    if (Array.isArray(current)) {
      for (let i = current.length - 1; i >= 0; i--) {
        stack.push(current[i]);
      }
      continue;
    }

    const obj = current as Record<string, unknown>;
    const cr = asRecord(obj.channelRenderer);
    if (cr) {
      const title = readText(cr.title);
      const nav = asRecord(cr.navigationEndpoint);
      const webMeta = asRecord(asRecord(nav?.commandMetadata)?.webCommandMetadata);
      const channelId = typeof cr.channelId === 'string' ? cr.channelId : '';
      const href =
        typeof webMeta?.url === 'string' && webMeta.url.length > 0
          ? webMeta.url
          : channelId
            ? `/channel/${channelId}`
            : '';

      const thumbObj = asRecord(cr.thumbnail);
      const thumbs = Array.isArray(thumbObj?.thumbnails)
        ? (thumbObj.thumbnails as Array<Record<string, unknown>>)
        : [];
      const rawThumb =
        typeof thumbs[thumbs.length - 1]?.url === 'string'
          ? (thumbs[thumbs.length - 1].url as string)
          : typeof thumbs[0]?.url === 'string'
            ? (thumbs[0].url as string)
            : '';
      const avatarUrl = rawThumb.startsWith('//') ? `https:${rawThumb}` : rawThumb;

      if (title && href && !seen.has(href)) {
        seen.add(href);
        results.push({ title, href, avatarUrl, channelId: channelId || undefined });
      }
    }

    const values = Object.values(obj);
    for (let i = values.length - 1; i >= 0; i--) {
      stack.push(values[i]);
    }
  }
}

/**
 * キャッシュから登録チャンネル参照用 Lookup を構築する
 */
function buildLookup(channels: SubscribedChannelItem[]): SubscribedChannelLookup {
  const hrefs = new Set<string>();
  const names = new Set<string>();
  for (const ch of channels) {
    if (ch.href) hrefs.add(normalizeChannelHref(ch.href));
    if (ch.channelId) hrefs.add(`/channel/${ch.channelId.toLowerCase()}`);
    if (ch.title) names.add(ch.title.trim().toLowerCase());
  }
  return { hrefs, names };
}

/**
 * 同期的に現在のキャッシュ Lookup を返す（未取得なら null）
 */
export function getCachedSubscribedChannelLookup(): SubscribedChannelLookup | null {
  return subscribedLookupCache;
}

/**
 * 同期的に現在の登録チャンネル一覧キャッシュを返す（未取得なら null）
 */
export function getCachedSubscribedChannels(): SubscribedChannelItem[] | null {
  return subscribedChannelsCache;
}

/**
 * 登録チャンネル一覧を全件取得する（/feed/channels + continuation 優先、失敗時のみサイドバーDOM）
 */
export async function loadSubscribedChannels(force = false): Promise<SubscribedChannelItem[]> {
  if (!force && subscribedChannelsCache && subscribedChannelsCache.length > 0) {
    return subscribedChannelsCache;
  }
  if (!force && subscribedChannelsPromise) {
    return subscribedChannelsPromise;
  }

  const run = async (): Promise<SubscribedChannelItem[]> => {
    try {
      const res = await fetch('/feed/channels', { credentials: 'include' });
      if (!res.ok) {
        throw new Error(`登録チャンネルの取得に失敗しました (HTTP ${res.status})`);
      }
      const html = await res.text();
      const config = extractInnerTubeConfig(html);
      const initialData = extractYtInitialData(html);
      const seen = new Set<string>();
      const results: SubscribedChannelItem[] = [];

      if (initialData) {
        collectChannelRenderers(initialData, seen, results);

        const usedTokens = new Set<string>();
        let nextToken = extractContinuationToken(initialData, usedTokens);
        for (let page = 0; page < MAX_CHANNEL_CONTINUATION_PAGES && nextToken && config.apiKey; page++) {
          usedTokens.add(nextToken);
          const nextData = await fetchBrowseContinuation(config, nextToken);
          if (!nextData) break;
          collectChannelRenderers(nextData, seen, results);
          nextToken = extractContinuationToken(nextData, usedTokens);
        }
      }

      if (results.length > 0) {
        subscribedChannelsCache = results;
        subscribedLookupCache = buildLookup(results);
        return results;
      }
    } catch {
      // /feed/channels 取得失敗時はサイドバーDOMへフォールバックする
    }

    const fromDom = readSubscribedChannelsFromSidebar();
    if (fromDom.length > 0) {
      subscribedChannelsCache = fromDom;
      subscribedLookupCache = buildLookup(fromDom);
    }
    return fromDom;
  };

  subscribedChannelsPromise = run().finally(() => {
    subscribedChannelsPromise = null;
  });
  return subscribedChannelsPromise;
}

/**
 * 経過秒数から現在時刻ベースのアップロード年月日ラベルを生成する
 */
function formatUploadDate(ageSeconds: number): { key: string; label: string } {
  const date = new Date(Date.now() - Math.max(0, ageSeconds) * 1000);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  const w = WEEKDAYS_JA[date.getDay()];
  return {
    key: `${y}/${m}/${d}`,
    label: `${y}/${m}/${d} (${w})`,
  };
}

/**
 * 条件（任意の日数上限）を満たす動画アイテムを重複排除しつつ結果配列へ追加する
 * maxAgeSeconds が指定されていて上限より古い動画だった場合は 'older' を返す
 */
function pushVideoIfWithinMaxAge(
  seen: Set<string>,
  results: SubscriptionVideoItem[],
  candidate: {
    videoId: string;
    title: string;
    channelName: string;
    channelUrl: string;
    channelId?: string;
    watchUrl: string;
    thumbnailUrl: string;
    durationText: string;
    viewsText: string;
    publishedText: string;
    isLive: boolean;
    isUpcoming?: boolean;
    isPremiere?: boolean;
    scheduledStartTimeMs?: number;
    watchedPercent?: number;
  },
  maxAgeSeconds: number | null,
  options?: { includeUpcoming?: boolean; upcomingOnly?: boolean },
): 'added' | 'older' | 'skipped' {
  const { videoId } = candidate;
  if (!videoId || seen.has(videoId)) return 'skipped';

  const isUpcoming = Boolean(candidate.isUpcoming);
  if (options?.upcomingOnly) {
    if (!candidate.isLive && !isUpcoming) return 'skipped';
  } else if (isUpcoming && !options?.includeUpcoming) {
    return 'skipped';
  }

  const parsedAge = candidate.isLive || isUpcoming ? 0 : parseAgeSeconds(candidate.publishedText);
  if (!candidate.isLive && !isUpcoming && parsedAge === null) return 'skipped';
  const safeAge = parsedAge ?? 0;
  if (!isUpcoming && maxAgeSeconds !== null && safeAge > maxAgeSeconds) return 'older';

  const safeThumb = candidate.thumbnailUrl
    ? candidate.thumbnailUrl.startsWith('//')
      ? `https:${candidate.thumbnailUrl}`
      : candidate.thumbnailUrl
    : `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

  const watchUrl = candidate.watchUrl || `/watch?v=${videoId}`;
  const isShort = watchUrl.includes('/shorts/');
  const { key: uploadDateKey, label: uploadDateLabel } = formatUploadDate(safeAge);

  const item: SubscriptionVideoItem = {
    videoId,
    title: candidate.title,
    channelName: candidate.channelName,
    channelUrl: candidate.channelUrl,
    channelId: candidate.channelId || undefined,
    watchUrl,
    thumbnailUrl: safeThumb,
    durationText: candidate.isLive ? 'ライブ' : isUpcoming ? '予定' : candidate.durationText,
    viewsText: candidate.viewsText,
    publishedText: candidate.isLive
      ? 'ライブ配信中'
      : isUpcoming
        ? candidate.publishedText || '配信予定'
        : candidate.publishedText,
    ageSeconds: safeAge,
    uploadDateKey,
    uploadDateLabel,
    isLive: candidate.isLive,
    isShort,
  };
  if (isUpcoming) item.isUpcoming = true;
  if (candidate.isPremiere) item.isPremiere = true;
  if (
    typeof candidate.scheduledStartTimeMs === 'number' &&
    Number.isFinite(candidate.scheduledStartTimeMs) &&
    candidate.scheduledStartTimeMs > 0
  ) {
    item.scheduledStartTimeMs = candidate.scheduledStartTimeMs;
  }
  if (
    typeof candidate.watchedPercent === 'number' &&
    Number.isFinite(candidate.watchedPercent) &&
    candidate.watchedPercent >= 0
  ) {
    item.watchedPercent = Math.min(100, Math.round(candidate.watchedPercent));
  }

  seen.add(videoId);
  results.push(item);
  return 'added';
}

/**
 * 予定開始テキスト（例: "2026/12/25 21:00" や "12月25日 21:00"）から Unix ms を推定する
 */
function parseUpcomingTimeFromText(text: string): number | undefined {
  if (!text) return undefined;
  const normalized = text.replace(/\s+/g, ' ').trim();

  // YYYY/MM/DD HH:MM
  const fullMatch = normalized.match(/(\d{4})[\/\-年](\d{1,2})[\/\-月](\d{1,2})日?\s*(\d{1,2}):(\d{2})/);
  if (fullMatch) {
    const dt = new Date(
      Number(fullMatch[1]),
      Number(fullMatch[2]) - 1,
      Number(fullMatch[3]),
      Number(fullMatch[4]),
      Number(fullMatch[5]),
    );
    if (Number.isFinite(dt.getTime())) return dt.getTime();
  }

  // MM/DD HH:MM または M月D日 HH:MM
  const mdMatch = normalized.match(/(\d{1,2})[\/月](\d{1,2})日?\s*(\d{1,2}):(\d{2})/);
  if (mdMatch) {
    const now = new Date();
    const dt = new Date(
      now.getFullYear(),
      Number(mdMatch[1]) - 1,
      Number(mdMatch[2]),
      Number(mdMatch[3]),
      Number(mdMatch[4]),
    );
    if (dt.getTime() < now.getTime() - 24 * 3600 * 1000) {
      dt.setFullYear(dt.getFullYear() + 1);
    }
    if (Number.isFinite(dt.getTime())) return dt.getTime();
  }

  return undefined;
}

/**
 * データツリーから videoRenderer / gridVideoRenderer / lockupViewModel を収集して結果リストへ追記する
 */
function collectSubscriptionVideosFromData(
  root: unknown,
  seen: Set<string>,
  results: SubscriptionVideoItem[],
  maxAgeSeconds: number | null = SEVEN_DAYS_SECONDS,
  options?: { includeUpcoming?: boolean; upcomingOnly?: boolean },
): { reachedOlderThanMaxAge: boolean } {
  let reachedOlderThanMaxAge = false;
  const stack: unknown[] = [root];

  while (stack.length > 0) {
    const current = stack.pop();
    if (!current || typeof current !== 'object') continue;

    if (Array.isArray(current)) {
      for (let i = current.length - 1; i >= 0; i--) {
        stack.push(current[i]);
      }
      continue;
    }

    const obj = current as Record<string, unknown>;

    // 1. 新型: lockupViewModel（現在の /feed/subscriptions 主流形式）
    const lvm = asRecord(obj.lockupViewModel);
    if (lvm) {
      const contentType = typeof lvm.contentType === 'string' ? lvm.contentType : '';
      const isNonVideo =
        contentType.includes('PLAYLIST') ||
        contentType.includes('CHANNEL') ||
        contentType.includes('PODCAST');

      if (!isNonVideo) {
        const rendererContext = asRecord(lvm.rendererContext);
        const commandContext = asRecord(rendererContext?.commandContext);
        const onTap = asRecord(commandContext?.onTap);
        const innertube = asRecord(onTap?.innertubeCommand);
        const watchEndpoint = asRecord(innertube?.watchEndpoint);
        const rawId =
          typeof watchEndpoint?.videoId === 'string'
            ? watchEndpoint.videoId
            : typeof lvm.contentId === 'string'
              ? lvm.contentId
              : '';
        const videoId = /^[A-Za-z0-9_-]{11}$/.test(rawId) ? rawId : '';

        if (videoId && !seen.has(videoId)) {
          const metaWrapper = asRecord(lvm.metadata);
          const lmv = asRecord(metaWrapper?.lockupMetadataViewModel);
          const title = readText(lmv?.title);

          const metaInner = asRecord(lmv?.metadata);
          const cmv = asRecord(metaInner?.contentMetadataViewModel);
          const rows = Array.isArray(cmv?.metadataRows) ? cmv.metadataRows : [];
          const partTexts: string[] = [];
          for (const row of rows) {
            const rowObj = asRecord(row);
            const parts = Array.isArray(rowObj?.metadataParts) ? rowObj.metadataParts : [];
            for (const part of parts) {
              const partObj = asRecord(part);
              const t = readText(partObj?.text);
              if (t) partTexts.push(t);
            }
          }

          const channelName = partTexts[0] ?? '';
          const publishedText = partTexts.find((t) => parseAgeSeconds(t) !== null) ?? '';
          const viewsText =
            partTexts.find((t) => /回視聴|人が視聴中|views?|watching/i.test(t)) ?? '';

          const imageObj = asRecord(lmv?.image);
          const avatarObj = asRecord(imageObj?.decoratedAvatarViewModel);
          const avatarCtx = asRecord(asRecord(avatarObj?.rendererContext)?.commandContext);
          const avatarCmd = asRecord(asRecord(avatarCtx?.onTap)?.innertubeCommand);
          const browseEndpoint = asRecord(avatarCmd?.browseEndpoint);
          const avatarWebMeta = asRecord(asRecord(avatarCmd?.commandMetadata)?.webCommandMetadata);
          const channelId =
            typeof browseEndpoint?.browseId === 'string' && /^UC[\w-]+$/i.test(browseEndpoint.browseId)
              ? browseEndpoint.browseId
              : '';
          const channelUrl =
            typeof browseEndpoint?.canonicalBaseUrl === 'string'
              ? browseEndpoint.canonicalBaseUrl
              : typeof avatarWebMeta?.url === 'string'
                ? avatarWebMeta.url
                : channelId
                  ? `/channel/${channelId}`
                  : '';

          const contentImage = asRecord(lvm.contentImage);
          const tvm = asRecord(contentImage?.thumbnailViewModel);
          const imgSources = Array.isArray(asRecord(tvm?.image)?.sources)
            ? (asRecord(tvm?.image)?.sources as Array<Record<string, unknown>>)
            : [];
          const thumbnailUrl =
            typeof imgSources[imgSources.length - 1]?.url === 'string'
              ? (imgSources[imgSources.length - 1].url as string)
              : '';

          let durationText = '';
          let isLive = false;
          const badgeNodes = findNestedByKey(tvm?.overlays, 'thumbnailBadgeViewModel');
          for (const bn of badgeNodes) {
            const b = asRecord(bn);
            if (!b) continue;
            const bText = readText(b.text);
            const bStyle = typeof b.badgeStyle === 'string' ? b.badgeStyle : '';
            if (/LIVE/i.test(bStyle) || /^(?:ライブ|LIVE)$/i.test(bText)) {
              isLive = true;
            } else if (/^\d{1,2}:\d{2}(?::\d{2})?$/.test(bText)) {
              durationText = bText;
            }
          }
          if (/人が視聴中|ライブ配信中|\bwatching\b/i.test(viewsText)) {
            isLive = true;
          }

          const webMeta = asRecord(asRecord(innertube?.commandMetadata)?.webCommandMetadata);
          const watchUrl =
            typeof webMeta?.url === 'string' && webMeta.url.length > 0
              ? webMeta.url
              : `/watch?v=${videoId}`;

          const isUpcoming =
            !isLive &&
            publishedText === '' &&
            /予定|プレミア公開|Upcoming|Premieres/i.test(partTexts.join(' '));
          const isPremiere = /プレミア|Premiere/i.test(partTexts.join(' '));
          const scheduledStartTimeMs = isUpcoming
            ? parseUpcomingTimeFromText(partTexts.join(' '))
            : undefined;

          let watchedPercent: number | undefined;
          const progressNodes = findNestedByKey(tvm?.overlays, 'thumbnailOverlayProgressBarViewModel');
          for (const pn of progressNodes) {
            const pRec = asRecord(pn);
            const pctVal =
              typeof pRec?.startPercent === 'number'
                ? pRec.startPercent
                : typeof pRec?.percentDurationWatched === 'number'
                  ? pRec.percentDurationWatched
                  : undefined;
            if (pctVal !== undefined) {
              watchedPercent = pctVal;
              break;
            }
          }
          if (watchedPercent === undefined) {
            const segNodes = findNestedByKey(tvm?.overlays, 'thumbnailOverlayResumePlaybackRenderer');
            for (const sn of segNodes) {
              const sRec = asRecord(sn);
              if (typeof sRec?.percentDurationWatched === 'number') {
                watchedPercent = sRec.percentDurationWatched;
                break;
              }
            }
          }

          const status = pushVideoIfWithinMaxAge(
            seen,
            results,
            {
              videoId,
              title,
              channelName,
              channelUrl,
              channelId,
              watchUrl,
              thumbnailUrl,
              durationText,
              viewsText,
              publishedText: isUpcoming ? partTexts.join(' / ') : publishedText,
              isLive,
              isUpcoming,
              isPremiere,
              scheduledStartTimeMs,
              watchedPercent,
            },
            maxAgeSeconds,
            options,
          );
          if (status === 'older') {
            reachedOlderThanMaxAge = true;
          }
        }
      }
    }

    // 2. 従来リスト形式: videoRenderer / 3. グリッド形式: gridVideoRenderer
    const vr = asRecord(obj.videoRenderer) ?? asRecord(obj.gridVideoRenderer);
    if (vr) {
      const videoId = typeof vr.videoId === 'string' ? vr.videoId : '';
      if (videoId && !seen.has(videoId)) {
        const title = readText(vr.title);
        const ownerObj =
          asRecord(vr.ownerText) ?? asRecord(vr.shortBylineText) ?? asRecord(vr.longBylineText);
        const ownerRuns = ownerObj?.runs;
        const channelName =
          readText(vr.ownerText) || readText(vr.shortBylineText) || readText(vr.longBylineText) || '';

        const firstOwnerRun = Array.isArray(ownerRuns) ? asRecord(ownerRuns[0]) : null;
        const nav = asRecord(firstOwnerRun?.navigationEndpoint);
        const navBrowse = asRecord(nav?.browseEndpoint);
        const channelId =
          typeof navBrowse?.browseId === 'string' && /^UC[\w-]+$/i.test(navBrowse.browseId)
            ? navBrowse.browseId
            : '';
        const webMeta = asRecord(asRecord(nav?.commandMetadata)?.webCommandMetadata);
        const channelUrl =
          typeof webMeta?.url === 'string' && webMeta.url.length > 0
            ? webMeta.url
            : channelId
              ? `/channel/${channelId}`
              : '';

        const publishedText = readText(vr.publishedTimeText);
        const viewsText = readText(vr.viewCountText) || readText(vr.shortViewCountText);
        let durationText = readText(vr.lengthText);

        const badges = Array.isArray(vr.badges) ? vr.badges : [];
        let isLive = badges.some((b) => {
          const mr = asRecord(asRecord(b)?.metadataBadgeRenderer);
          return mr?.style === 'BADGE_STYLE_TYPE_LIVE_NOW' || /ライブ|LIVE/i.test(readText(mr?.label));
        });

        let watchedPercent: number | undefined;
        const overlays = Array.isArray(vr.thumbnailOverlays) ? vr.thumbnailOverlays : [];
        for (const ov of overlays) {
          const ovRec = asRecord(ov);
          const ts = asRecord(ovRec?.thumbnailOverlayTimeStatusRenderer);
          if (ts) {
            if (ts.style === 'LIVE') {
              isLive = true;
            } else if (!durationText) {
              durationText = readText(ts.text);
            }
          }
          const resume = asRecord(ovRec?.thumbnailOverlayResumePlaybackRenderer);
          if (resume && typeof resume.percentDurationWatched === 'number') {
            watchedPercent = resume.percentDurationWatched;
          }
        }
        if (/人が視聴中|watching/i.test(viewsText)) {
          isLive = true;
        }

        const upcomingData = asRecord(vr.upcomingEventData);
        const isUpcoming = Boolean(upcomingData);
        const startTimeRaw = upcomingData?.startTime;
        const scheduledStartTimeMs =
          typeof startTimeRaw === 'string' && /^\d+$/.test(startTimeRaw)
            ? Number(startTimeRaw) * 1000
            : typeof startTimeRaw === 'number' && Number.isFinite(startTimeRaw)
              ? startTimeRaw * 1000
              : isUpcoming
                ? parseUpcomingTimeFromText(readText(upcomingData?.upcomingEventText) || publishedText)
                : undefined;

        const isPremiere =
          badges.some((b) => {
            const mr = asRecord(asRecord(b)?.metadataBadgeRenderer);
            return /プレミア|PREMIERE/i.test(readText(mr?.label));
          }) || /プレミア|PREMIERE/i.test(readText(upcomingData?.upcomingEventText));

        const thumbObj = asRecord(vr.thumbnail);
        const thumbs = Array.isArray(thumbObj?.thumbnails)
          ? (thumbObj.thumbnails as Array<Record<string, unknown>>)
          : [];
        const thumbnailUrl =
          typeof thumbs[thumbs.length - 1]?.url === 'string'
            ? (thumbs[thumbs.length - 1].url as string)
            : '';

        const vWebMeta = asRecord(
          asRecord(asRecord(vr.navigationEndpoint)?.commandMetadata)?.webCommandMetadata,
        );
        const watchUrl =
          typeof vWebMeta?.url === 'string' && vWebMeta.url.length > 0
            ? vWebMeta.url
            : `/watch?v=${videoId}`;

        const status = pushVideoIfWithinMaxAge(
          seen,
          results,
          {
            videoId,
            title,
            channelName,
            channelUrl,
            channelId,
            watchUrl,
            thumbnailUrl,
            durationText,
            viewsText,
            publishedText: isUpcoming ? readText(upcomingData?.upcomingEventText) || publishedText : publishedText,
            isLive,
            isUpcoming,
            isPremiere,
            scheduledStartTimeMs,
            watchedPercent,
          },
          maxAgeSeconds,
          options,
        );
        if (status === 'older') {
          reachedOlderThanMaxAge = true;
        }
      }
    }

    const values = Object.values(obj);
    for (let i = values.length - 1; i >= 0; i--) {
      stack.push(values[i]);
    }
  }

  return { reachedOlderThanMaxAge };
}

/**
 * 登録チャンネルの過去7日間の新着動画を continuation ページネーションで順次取得する
 * onProgress が渡された場合、1ページ目完了直後から段階的に新着順リストを通知する
 */
export async function fetchSubscriptionRecentVideos(
  force = false,
  onProgress?: (videos: SubscriptionVideoItem[], done: boolean) => void,
): Promise<SubscriptionVideoItem[]> {
  if (
    !force &&
    recentVideosCache &&
    Date.now() - recentVideosFetchedAt < VIDEOS_CACHE_TTL_MS
  ) {
    onProgress?.(recentVideosCache, true);
    return recentVideosCache;
  }
  if (!force && recentVideosPromise) {
    const finalVideos = await recentVideosPromise;
    onProgress?.(finalVideos, true);
    return finalVideos;
  }

  const emitProgress = (items: SubscriptionVideoItem[], done: boolean) => {
    if (!onProgress) return;
    const sorted = [...items].sort((a, b) => a.ageSeconds - b.ageSeconds);
    onProgress(sorted, done);
  };

  const run = async (): Promise<SubscriptionVideoItem[]> => {
    const res = await fetch('/feed/subscriptions', { credentials: 'include' });
    if (!res.ok) {
      throw new Error(`登録チャンネル新着動画の取得に失敗しました (HTTP ${res.status})`);
    }
    const html = await res.text();
    const config = extractInnerTubeConfig(html);
    const initialData = extractYtInitialData(html);

    const seen = new Set<string>();
    const results: SubscriptionVideoItem[] = [];

    if (initialData) {
      let { reachedOlderThanMaxAge: reachedOlderThan7Days } = collectSubscriptionVideosFromData(
        initialData,
        seen,
        results,
        SEVEN_DAYS_SECONDS,
      );

      // 初回ページ分の取得直後に即座に描画できるよう通知する
      const usedTokens = new Set<string>();
      let nextToken = extractContinuationToken(initialData, usedTokens);
      const hasMore = !reachedOlderThan7Days && Boolean(nextToken) && Boolean(config.apiKey);
      emitProgress(results, !hasMore);

      for (
        let page = 0;
        page < MAX_VIDEO_CONTINUATION_PAGES && !reachedOlderThan7Days && nextToken && config.apiKey;
        page++
      ) {
        usedTokens.add(nextToken);
        const nextData = await fetchBrowseContinuation(config, nextToken);
        if (!nextData) break;

        const prevLen = results.length;
        const pageResult = collectSubscriptionVideosFromData(
          nextData,
          seen,
          results,
          SEVEN_DAYS_SECONDS,
        );
        if (pageResult.reachedOlderThanMaxAge) {
          reachedOlderThan7Days = true;
        }
        nextToken = extractContinuationToken(nextData, usedTokens);

        if (results.length > prevLen) {
          const stillHasMore =
            !reachedOlderThan7Days &&
            Boolean(nextToken) &&
            page + 1 < MAX_VIDEO_CONTINUATION_PAGES;
          emitProgress(results, !stillHasMore);
        }
      }
    }

    // 新着順（ageSeconds 昇順）に並べる
    results.sort((a, b) => a.ageSeconds - b.ageSeconds);
    recentVideosCache = results;
    recentVideosFetchedAt = Date.now();
    emitProgress(results, true);
    return results;
  };

  recentVideosPromise = run().finally(() => {
    recentVideosPromise = null;
  });
  return recentVideosPromise;
}

/**
 * 登録チャンネルのフィードから日付制限なしで動画一覧を取得する（フォルダ別ホーム風一覧用）
 */
export async function fetchSubscriptionFeedVideos(
  force = false,
  onProgress?: (videos: SubscriptionVideoItem[], done: boolean) => void,
): Promise<SubscriptionVideoItem[]> {
  if (
    !force &&
    allFeedVideosCache &&
    Date.now() - allFeedVideosFetchedAt < VIDEOS_CACHE_TTL_MS
  ) {
    onProgress?.(allFeedVideosCache, true);
    return allFeedVideosCache;
  }
  if (!force && allFeedVideosPromise) {
    const finalVideos = await allFeedVideosPromise;
    onProgress?.(finalVideos, true);
    return finalVideos;
  }

  const emitProgress = (items: SubscriptionVideoItem[], done: boolean) => {
    if (!onProgress) return;
    const sorted = [...items].sort((a, b) => a.ageSeconds - b.ageSeconds);
    onProgress(sorted, done);
  };

  const run = async (): Promise<SubscriptionVideoItem[]> => {
    const res = await fetch('/feed/subscriptions', { credentials: 'include' });
    if (!res.ok) {
      throw new Error(`登録チャンネル動画フィードの取得に失敗しました (HTTP ${res.status})`);
    }
    const html = await res.text();
    const config = extractInnerTubeConfig(html);
    const initialData = extractYtInitialData(html);

    const seen = new Set<string>();
    const results: SubscriptionVideoItem[] = [];

    if (initialData) {
      collectSubscriptionVideosFromData(initialData, seen, results, null);

      const usedTokens = new Set<string>();
      let nextToken = extractContinuationToken(initialData, usedTokens);
      const hasMore = Boolean(nextToken) && Boolean(config.apiKey);
      emitProgress(results, !hasMore);

      for (
        let page = 0;
        page < MAX_VIDEO_CONTINUATION_PAGES && nextToken && config.apiKey;
        page++
      ) {
        usedTokens.add(nextToken);
        const nextData = await fetchBrowseContinuation(config, nextToken);
        if (!nextData) break;

        const prevLen = results.length;
        collectSubscriptionVideosFromData(nextData, seen, results, null);
        nextToken = extractContinuationToken(nextData, usedTokens);

        if (results.length > prevLen) {
          const stillHasMore =
            Boolean(nextToken) && page + 1 < MAX_VIDEO_CONTINUATION_PAGES;
          emitProgress(results, !stillHasMore);
        }
      }
    }

    results.sort((a, b) => a.ageSeconds - b.ageSeconds);
    allFeedVideosCache = results;
    allFeedVideosFetchedAt = Date.now();
    emitProgress(results, true);
    return results;
  };

  allFeedVideosPromise = run().finally(() => {
    allFeedVideosPromise = null;
  });
  return allFeedVideosPromise;
}

/**
 * 登録チャンネルから「配信中（LIVE）」「配信予定（UPCOMING）」「プレミア公開予定」のみを取得する
 */
export async function fetchSubscriptionLiveAndUpcoming(
  force = false,
): Promise<SubscriptionVideoItem[]> {
  if (
    !force &&
    liveUpcomingCache &&
    Date.now() - liveUpcomingFetchedAt < VIDEOS_CACHE_TTL_MS
  ) {
    return liveUpcomingCache;
  }
  if (!force && liveUpcomingPromise) {
    return liveUpcomingPromise;
  }

  const run = async (): Promise<SubscriptionVideoItem[]> => {
    const res = await fetch('/feed/subscriptions', { credentials: 'include' });
    if (!res.ok) {
      throw new Error(`ライブ配信情報の取得に失敗しました (HTTP ${res.status})`);
    }
    const html = await res.text();
    const config = extractInnerTubeConfig(html);
    const initialData = extractYtInitialData(html);

    const seen = new Set<string>();
    const results: SubscriptionVideoItem[] = [];
    const opts = { upcomingOnly: true, includeUpcoming: true };

    if (initialData) {
      collectSubscriptionVideosFromData(initialData, seen, results, null, opts);
      const usedTokens = new Set<string>();
      let nextToken = extractContinuationToken(initialData, usedTokens);
      for (let page = 0; page < 4 && nextToken && config.apiKey; page++) {
        usedTokens.add(nextToken);
        const nextData = await fetchBrowseContinuation(config, nextToken);
        if (!nextData) break;
        collectSubscriptionVideosFromData(nextData, seen, results, null, opts);
        nextToken = extractContinuationToken(nextData, usedTokens);
      }
    }

    results.sort((a, b) => {
      if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
      const ta = a.scheduledStartTimeMs ?? Number.MAX_SAFE_INTEGER;
      const tb = b.scheduledStartTimeMs ?? Number.MAX_SAFE_INTEGER;
      return ta - tb;
    });

    liveUpcomingCache = results;
    liveUpcomingFetchedAt = Date.now();
    return results;
  };

  liveUpcomingPromise = run().finally(() => {
    liveUpcomingPromise = null;
  });
  return liveUpcomingPromise;
}

/**
 * チャンネルページ（/videos）から最新動画を最大12件取得する（フィード未ヒットチャンネルの補完用）
 */
export async function fetchChannelRecentVideos(
  channelPath: string,
  channelId?: string,
  fallbackChannelName?: string,
): Promise<SubscriptionVideoItem[]> {
  const cleanPath = channelPath.split('?')[0].replace(/\/$/, '');
  if (!cleanPath) return [];

  const targetUrl = cleanPath.endsWith('/videos') ? cleanPath : `${cleanPath}/videos`;
  try {
    const res = await fetch(targetUrl, { credentials: 'include' });
    if (!res.ok) return [];
    const html = await res.text();
    const initialData = extractYtInitialData(html);
    if (!initialData) return [];

    const dataObj = asRecord(initialData);
    const metadata = asRecord(asRecord(dataObj?.metadata)?.channelMetadataRenderer);
    const header = asRecord(dataObj?.header);
    const c4Header = asRecord(header?.c4TabbedHeaderRenderer);
    const pageHeader = asRecord(asRecord(header?.pageHeaderRenderer)?.content);
    const pageHeaderVm = asRecord(pageHeader?.pageHeaderViewModel);

    const resolvedChannelName =
      (typeof metadata?.title === 'string' ? metadata.title.trim() : '') ||
      readText(c4Header?.title) ||
      readText(pageHeaderVm?.title) ||
      fallbackChannelName ||
      '';

    const resolvedChannelId =
      (typeof metadata?.externalId === 'string' && /^UC[\w-]+$/i.test(metadata.externalId)
        ? metadata.externalId
        : '') ||
      channelId ||
      '';

    const vanityUrl = typeof metadata?.vanityChannelUrl === 'string' ? metadata.vanityChannelUrl : '';
    let resolvedChannelUrl = cleanPath.replace(/\/videos$/, '');
    if (vanityUrl) {
      try {
        resolvedChannelUrl = new URL(vanityUrl).pathname;
      } catch {
        // 元の cleanPath を維持
      }
    }

    const seen = new Set<string>();
    const results: SubscriptionVideoItem[] = [];
    collectSubscriptionVideosFromData(initialData, seen, results, null);

    return results.slice(0, 12).map((item) => ({
      ...item,
      channelName: item.channelName || resolvedChannelName,
      channelUrl: item.channelUrl || resolvedChannelUrl,
      channelId: item.channelId || resolvedChannelId || undefined,
    }));
  } catch {
    return [];
  }
}

/** チャンネル詳細プレビューのタブ種別 */
export type ChannelPreviewTab = 'videos' | 'shorts' | 'streams';

/** チャンネル詳細プレビューの新着アイテム */
export interface ChannelPreviewItem {
  videoId: string;
  title: string;
  watchUrl: string;
  thumbnailUrl: string;
  publishedText: string;
  durationText: string;
  isShort: boolean;
}

/** チャンネル詳細プレビューの取得結果 */
export interface ChannelTabPreviewResult {
  channelName: string;
  description: string;
  items: ChannelPreviewItem[];
}

const CHANNEL_PREVIEW_CACHE_TTL_MS = 5 * 60 * 1000;
const CHANNEL_PREVIEW_MAX_ITEMS = 5;

const channelTabPreviewCache = new Map<
  string,
  { fetchedAt: number; data: ChannelTabPreviewResult }
>();

/**
 * データツリーからショート動画（shortsLockupViewModel / reelItemRenderer）を収集する
 */
function collectShortsFromData(
  node: unknown,
  seen: Set<string>,
  out: ChannelPreviewItem[],
): void {
  if (!node || typeof node !== 'object' || out.length >= CHANNEL_PREVIEW_MAX_ITEMS) return;

  if (Array.isArray(node)) {
    for (const item of node) {
      if (out.length >= CHANNEL_PREVIEW_MAX_ITEMS) break;
      collectShortsFromData(item, seen, out);
    }
    return;
  }

  const obj = node as Record<string, unknown>;

  // 1. 新型: shortsLockupViewModel
  const slvm = asRecord(obj.shortsLockupViewModel);
  if (slvm) {
    const onTap = asRecord(slvm.onTap);
    const innertubeCmd = asRecord(onTap?.innertubeCommand);
    const reelEndpoint = asRecord(innertubeCmd?.reelWatchEndpoint);
    let videoId = typeof reelEndpoint?.videoId === 'string' ? reelEndpoint.videoId : '';
    if (!videoId && typeof slvm.entityId === 'string') {
      const m = slvm.entityId.match(/shorts-shelf-item-([\w-]{11})/);
      if (m) videoId = m[1];
    }

    if (videoId && !seen.has(videoId)) {
      seen.add(videoId);
      const overlayMeta = asRecord(slvm.overlayMetadata);
      const primaryText = asRecord(overlayMeta?.primaryText);
      const secondaryText = asRecord(overlayMeta?.secondaryText);
      const title =
        (typeof primaryText?.content === 'string' ? primaryText.content.trim() : '') ||
        (typeof slvm.accessibilityText === 'string' ? slvm.accessibilityText.trim() : '') ||
        'ショート動画';
      const publishedText =
        typeof secondaryText?.content === 'string' ? secondaryText.content.trim() : '';

      const thumbSources =
        (asRecord(slvm.thumbnail)?.sources as unknown[] | undefined) ??
        (asRecord(
          asRecord(asRecord(slvm.thumbnailViewModel)?.thumbnailViewModel)?.image,
        )?.sources as unknown[] | undefined);
      const firstSrc = thumbSources && thumbSources.length > 0 ? asRecord(thumbSources[0]) : null;
      const thumbnailUrl =
        (typeof firstSrc?.url === 'string' && firstSrc.url) ||
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

      out.push({
        videoId,
        title,
        watchUrl: `/shorts/${videoId}`,
        thumbnailUrl,
        publishedText,
        durationText: 'SHORTS',
        isShort: true,
      });
      return;
    }
  }

  // 2. 従来型: reelItemRenderer
  const rir = asRecord(obj.reelItemRenderer);
  if (rir) {
    const videoId = typeof rir.videoId === 'string' ? rir.videoId : '';
    if (videoId && !seen.has(videoId)) {
      seen.add(videoId);
      const thumbs = asRecord(rir.thumbnail)?.thumbnails as unknown[] | undefined;
      const firstThumb = thumbs && thumbs.length > 0 ? asRecord(thumbs[0]) : null;
      const thumbnailUrl =
        (typeof firstThumb?.url === 'string' && firstThumb.url) ||
        `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;

      out.push({
        videoId,
        title: readText(rir.headline) || 'ショート動画',
        watchUrl: `/shorts/${videoId}`,
        thumbnailUrl,
        publishedText: readText(rir.viewCountText),
        durationText: 'SHORTS',
        isShort: true,
      });
      return;
    }
  }

  for (const value of Object.values(obj)) {
    if (out.length >= CHANNEL_PREVIEW_MAX_ITEMS) break;
    if (value && typeof value === 'object') {
      collectShortsFromData(value, seen, out);
    }
  }
}

/**
 * チャンネルの指定タブ（動画／ショート／ライブ配信）から説明欄と新着5件を取得する
 */
export async function fetchChannelTabPreview(
  channelPath: string,
  tab: ChannelPreviewTab,
  fallbackChannelName?: string,
): Promise<ChannelTabPreviewResult> {
  const basePath = channelPath
    .split('?')[0]
    .replace(/\/$/, '')
    .replace(/\/(videos|shorts|streams|featured|playlists|community|about)$/i, '');

  const fallback: ChannelTabPreviewResult = {
    channelName: fallbackChannelName ?? '',
    description: '',
    items: [],
  };
  if (!basePath) return fallback;

  const cacheKey = `${basePath.toLowerCase()}::${tab}`;
  const cached = channelTabPreviewCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < CHANNEL_PREVIEW_CACHE_TTL_MS) {
    return cached.data;
  }

  const targetUrl = `${basePath}/${tab}`;
  try {
    const res = await fetch(targetUrl, { credentials: 'include' });
    if (!res.ok) return fallback;
    const html = await res.text();
    const initialData = extractYtInitialData(html);
    if (!initialData) return fallback;

    const dataObj = asRecord(initialData);
    const metadata = asRecord(asRecord(dataObj?.metadata)?.channelMetadataRenderer);
    const header = asRecord(dataObj?.header);
    const c4Header = asRecord(header?.c4TabbedHeaderRenderer);
    const pageHeader = asRecord(asRecord(header?.pageHeaderRenderer)?.content);
    const pageHeaderVm = asRecord(pageHeader?.pageHeaderViewModel);

    const channelName =
      (typeof metadata?.title === 'string' ? metadata.title.trim() : '') ||
      readText(c4Header?.title) ||
      readText(pageHeaderVm?.title) ||
      fallbackChannelName ||
      '';

    const pageHeaderDesc = asRecord(
      asRecord(pageHeaderVm?.description)?.descriptionPreviewViewModel,
    )?.description;
    const description =
      (typeof metadata?.description === 'string' ? metadata.description.trim() : '') ||
      (typeof asRecord(pageHeaderDesc)?.content === 'string'
        ? (asRecord(pageHeaderDesc)!.content as string).trim()
        : '');

    const items: ChannelPreviewItem[] = [];
    const seen = new Set<string>();

    if (tab === 'shorts') {
      collectShortsFromData(initialData, seen, items);
      if (items.length < CHANNEL_PREVIEW_MAX_ITEMS) {
        const videoFallback: SubscriptionVideoItem[] = [];
        const vSeen = new Set<string>();
        collectSubscriptionVideosFromData(initialData, vSeen, videoFallback, null);
        for (const v of videoFallback) {
          if (items.length >= CHANNEL_PREVIEW_MAX_ITEMS) break;
          if (!v.isShort || seen.has(v.videoId)) continue;
          seen.add(v.videoId);
          items.push({
            videoId: v.videoId,
            title: v.title,
            watchUrl: v.watchUrl,
            thumbnailUrl: v.thumbnailUrl,
            publishedText: v.publishedText,
            durationText: v.durationText || 'SHORTS',
            isShort: true,
          });
        }
      }
    } else {
      const videos: SubscriptionVideoItem[] = [];
      collectSubscriptionVideosFromData(initialData, seen, videos, null);
      for (const v of videos.slice(0, CHANNEL_PREVIEW_MAX_ITEMS)) {
        items.push({
          videoId: v.videoId,
          title: v.title,
          watchUrl: v.watchUrl,
          thumbnailUrl: v.thumbnailUrl,
          publishedText: v.publishedText,
          durationText: v.durationText,
          isShort: v.isShort,
        });
      }
    }

    const result: ChannelTabPreviewResult = {
      channelName,
      description,
      items,
    };
    channelTabPreviewCache.set(cacheKey, {
      fetchedAt: Date.now(),
      data: result,
    });
    return result;
  } catch {
    return fallback;
  }
}
