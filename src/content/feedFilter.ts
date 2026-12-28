import { FeedFilterSettings, HomeSortMode } from '../shared/types';
import { HomeSmartFolderContext, matchesHomeSmartFolder } from './smartFolders';

export interface VideoMetaInfo {
  videoId: string;
  title: string;
  channel: string;
  channelUrl: string;
  /** 投稿からの経過秒数（不明時は null） */
  ageSeconds: number | null;
  /** 再生回数または同時視聴数（不明時は null） */
  views: number | null;
  /** 動画の長さ秒数（不明時は null） */
  durationSeconds: number | null;
  isLive: boolean;
  isWatched: boolean;
  isShort: boolean;
  isMix: boolean;
  isMembersOnly: boolean;
}

export interface SubscribedChannelLookup {
  hrefs: Set<string>;
  names: Set<string>;
}

export const SORT_MODE_LABELS: ReadonlyArray<{ value: HomeSortMode; label: string }> = [
  { value: 'default', label: '標準' },
  { value: 'newest', label: '新着順' },
  { value: 'views_desc', label: '再生数が多い順' },
  { value: 'views_asc', label: '再生数が少ない順' },
  { value: 'duration_asc', label: '短い順' },
  { value: 'duration_desc', label: '長い順' },
];

/**
 * 相対日時文字列（例: "3時間前", "2 days ago"）を経過秒数へ変換する
 */
export function parseAgeSeconds(text: string): number | null {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (/たった今|just now/i.test(normalized)) {
    return 0;
  }

  // 日本語表記
  const jaMatch = normalized.match(/(\d+)\s*(秒|分|時間|日|週間|か月|ヶ月|カ月|ヵ月|年)前/);
  if (jaMatch) {
    const n = Number(jaMatch[1]);
    if (!Number.isFinite(n)) return null;
    const unit = jaMatch[2];
    switch (unit) {
      case '秒':
        return n;
      case '分':
        return n * 60;
      case '時間':
        return n * 3600;
      case '日':
        return n * 86400;
      case '週間':
        return n * 604800;
      case 'か月':
      case 'ヶ月':
      case 'カ月':
      case 'ヵ月':
        return n * 2592000;
      case '年':
        return n * 31536000;
    }
  }

  // 英語表記
  const enMatch = normalized.match(
    /(\d+)\s*(second|minute|hour|day|week|month|year)s?\s*ago/i,
  );
  if (enMatch) {
    const n = Number(enMatch[1]);
    if (!Number.isFinite(n)) return null;
    const unit = enMatch[2].toLowerCase();
    switch (unit) {
      case 'second':
        return n;
      case 'minute':
        return n * 60;
      case 'hour':
        return n * 3600;
      case 'day':
        return n * 86400;
      case 'week':
        return n * 604800;
      case 'month':
        return n * 2592000;
      case 'year':
        return n * 31536000;
    }
  }

  return null;
}

/**
 * 再生回数・視聴中人数文字列（例: "1.1万 回視聴", "919 人が視聴中", "23K views"）を数値へ変換する
 */
export function parseViewsCount(text: string): number | null {
  const clean = text.replace(/,/g, '').replace(/\s+/g, ' ').trim();

  // 日本語表記
  const jaMatch = clean.match(/([\d.]+)\s*(億|万|千)?\s*(?:回視聴|人が視聴中|回再生)/);
  if (jaMatch) {
    const base = Number(jaMatch[1]);
    if (!Number.isFinite(base)) return null;
    const unit = jaMatch[2];
    const mult = unit === '億' ? 1e8 : unit === '万' ? 1e4 : unit === '千' ? 1e3 : 1;
    return Math.round(base * mult);
  }

  // 英語表記
  const enMatch = clean.match(/([\d.]+)\s*([KMB])?\s*(?:views?|watching)/i);
  if (enMatch) {
    const base = Number(enMatch[1]);
    if (!Number.isFinite(base)) return null;
    const unit = (enMatch[2] ?? '').toUpperCase();
    const mult = unit === 'B' ? 1e9 : unit === 'M' ? 1e6 : unit === 'K' ? 1e3 : 1;
    return Math.round(base * mult);
  }

  return null;
}

/**
 * 再生時間文字列（例: "11:30", "1:02:45"）を秒数へ変換する
 */
export function parseDurationSeconds(text: string): number | null {
  const match = text.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!match) return null;
  if (match[3] !== undefined) {
    return Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3]);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * 動画カード（旧 ytd-rich-grid-media / 新 yt-lockup-view-model）からメタ情報を抽出する
 */
export function extractVideoMeta(item: HTMLElement): VideoMetaInfo {
  const titleEl =
    item.querySelector<HTMLElement>('#video-title') ??
    item.querySelector<HTMLElement>('.yt-lockup-metadata-view-model__title') ??
    item.querySelector<HTMLElement>('h3 a, a#video-title-link');
  const title = (titleEl?.textContent || titleEl?.getAttribute('title') || '').trim();

  const channelEl =
    item.querySelector<HTMLElement>('ytd-channel-name #text a, ytd-channel-name #text') ??
    item.querySelector<HTMLElement>(
      '.yt-content-metadata-view-model__metadata-row a[href*="/@"], .yt-content-metadata-view-model__metadata-row a[href*="/channel/"]',
    ) ??
    item.querySelector<HTMLElement>('a[href*="/@"], a[href*="/channel/"]') ??
    item.querySelector<HTMLElement>('.yt-content-metadata-view-model__metadata-row:first-child');
  const channel = (channelEl?.textContent || '').trim();

  const channelAnchor =
    item.querySelector<HTMLAnchorElement>('ytd-channel-name a[href]') ??
    item.querySelector<HTMLAnchorElement>('a[href*="/@"], a[href*="/channel/"]');
  const channelUrl = (channelAnchor?.getAttribute('href') ?? '').trim();

  const metaChunks: string[] = [];
  item
    .querySelectorAll<HTMLElement>(
      '#metadata-line span, .yt-content-metadata-view-model__metadata-text, .yt-content-metadata-view-model-wiz__metadata-text, yt-content-metadata-view-model span',
    )
    .forEach((span) => {
      const t = span.textContent?.trim();
      if (t) metaChunks.push(t);
    });
  const combinedMeta = metaChunks.join(' ');
  const fullText = item.textContent ?? '';
  const watchLinkAria =
    item.querySelector<HTMLAnchorElement>('a#video-title-link, a[href*="/watch"]')?.getAttribute(
      'aria-label',
    ) ?? '';
  const parseSource = `${combinedMeta} ${watchLinkAria} ${fullText}`;

  // 再生時間バッジ
  let durationSeconds: number | null = null;
  const durationBadge =
    item.querySelector<HTMLElement>(
      'ytd-thumbnail-overlay-time-status-renderer #text, badge-shape .yt-badge-shape__text',
    );
  if (durationBadge?.textContent) {
    durationSeconds = parseDurationSeconds(durationBadge.textContent);
  }
  if (durationSeconds === null) {
    const badges = item.querySelectorAll<HTMLElement>('span, div');
    for (let i = 0; i < Math.min(badges.length, 40); i++) {
      const b = badges[i];
      if (b.children.length > 0) continue;
      const parsed = parseDurationSeconds(b.textContent ?? '');
      if (parsed !== null) {
        durationSeconds = parsed;
        break;
      }
    }
  }

  // ライブ判定
  const isLive = Boolean(
    item.querySelector(
      '.badge-style-type-live-now, .badge-style-type-live-now-alternate, .yt-badge-shape--live, ytd-thumbnail-overlay-time-status-renderer[overlay-style="LIVE"]',
    ) ||
      /人が視聴中|ライブ配信中|\bLIVE\b|\bwatching\b/i.test(combinedMeta) ||
      /(?:^|\s)ライブ(?:\s|$)/.test(fullText),
  );

  // 視聴済み判定（赤い再生進捗バーが存在し幅 > 0）
  let isWatched = false;
  const progressBar = item.querySelector<HTMLElement>(
    'ytd-thumbnail-overlay-resume-playback-renderer #progress, .ytThumbnailOverlayProgressBarHostWatchedProgressBarSegment',
  );
  if (progressBar) {
    const widthStr = progressBar.style.width || getComputedStyle(progressBar).width;
    const widthVal = Number.parseFloat(widthStr);
    isWatched = !Number.isNaN(widthVal) && widthVal > 0;
  }

  // ミックスリスト判定
  const links = item.querySelectorAll<HTMLAnchorElement>('a[href]');
  let hasMixLink = false;
  links.forEach((a) => {
    const href = a.getAttribute('href') ?? '';
    if (/[?&]list=RD/.test(href)) {
      hasMixLink = true;
    }
  });
  const isMix =
    hasMixLink ||
    /^ミックスリスト|^Mix\s*[-–]/i.test(title) ||
    Boolean(item.querySelector('yt-collection-thumbnail-view-model'));

  // メンバー限定判定
  const isMembersOnly = Boolean(
    item.querySelector('.badge-style-type-members-only, .yt-badge-shape--membership') ||
      /メンバー限定|Members only/i.test(fullText),
  );

  const ageSeconds = isLive ? 0 : parseAgeSeconds(parseSource);
  const views = parseViewsCount(parseSource);

  // 動画ID・ショート判定
  let videoId = '';
  const watchAnchor = item.querySelector<HTMLAnchorElement>('a#video-title-link, a[href*="/watch?v="], a[href*="/watch"]');
  const watchHref = watchAnchor?.getAttribute('href') ?? '';
  const watchMatch = watchHref.match(/[?&]v=([\w-]{6,})/);
  if (watchMatch) {
    videoId = watchMatch[1];
  } else {
    const shortAnchor = item.querySelector<HTMLAnchorElement>('a[href*="/shorts/"]');
    const shortMatch = shortAnchor?.getAttribute('href')?.match(/\/shorts\/([\w-]{6,})/);
    if (shortMatch) {
      videoId = shortMatch[1];
    }
  }
  const isShort = Boolean(item.querySelector('a[href*="/shorts/"], ytm-shorts-lockup-view-model'));

  return {
    videoId,
    title,
    channel,
    channelUrl,
    ageSeconds,
    views,
    durationSeconds,
    isLive,
    isWatched,
    isShort,
    isMix,
    isMembersOnly,
  };
}

/**
 * チャンネルURLまたは名前から登録済みかどうかを判定する
 */
export function isMetaSubscribed(
  meta: Pick<VideoMetaInfo, 'channel' | 'channelUrl'>,
  lookup: SubscribedChannelLookup,
): boolean {
  if (meta.channelUrl) {
    const normalized = meta.channelUrl.split('?')[0].replace(/\/$/, '').toLowerCase();
    if (lookup.hrefs.has(normalized)) {
      return true;
    }
  }
  if (meta.channel) {
    if (lookup.names.has(meta.channel.trim().toLowerCase())) {
      return true;
    }
  }
  return false;
}

/**
 * 動画アイテムをフィルタ設定（および適用中スマートフォルダ）に基づいて非表示にすべきか判定する
 */
export function shouldHideVideoItem(
  meta: VideoMetaInfo,
  filter: FeedFilterSettings,
  subscribedLookup?: SubscribedChannelLookup | null,
  smartContext?: HomeSmartFolderContext | null,
): boolean {
  const sfParams = smartContext?.folder.params;

  if (smartContext) {
    if (!matchesHomeSmartFolder(meta, smartContext)) {
      return true;
    }
  }

  // 視聴済み（スマートフォルダで unwatchedOnly が有効な場合は既に判定済み）
  if (!sfParams?.unwatchedOnly && filter.hideWatched && meta.isWatched) return true;
  if (meta.videoId && filter.hiddenVideoIds?.includes(meta.videoId)) return true;
  if (
    !sfParams?.unwatchedOnly &&
    filter.hideWatched &&
    meta.videoId &&
    filter.markedWatchedVideoIds?.includes(meta.videoId)
  ) {
    return true;
  }
  if (filter.hideMixes && meta.isMix) return true;
  if (filter.hideMembersOnly && meta.isMembersOnly) return true;

  // 期限付き一時ミュート（チャンネル / キーワード）
  if (filter.temporaryMutes && filter.temporaryMutes.length > 0) {
    const now = Date.now();
    const titleLower = meta.title ? meta.title.toLowerCase() : '';
    const channelLower = meta.channel ? meta.channel.toLowerCase() : '';
    for (const m of filter.temporaryMutes) {
      if (!m || m.expiresAt <= now || !m.value) continue;
      const needle = m.value.toLowerCase();
      if (m.kind === 'channel' && channelLower && channelLower.includes(needle)) return true;
      if (m.kind === 'keyword' && titleLower && titleLower.includes(needle)) return true;
    }
  }

  // ライブ配信（スマートフォルダで excludeLive が有効な場合はスマートフォルダ側を優先）
  if (!sfParams?.excludeLive) {
    if (filter.liveFilter === 'only' && !meta.isLive) return true;
    if (filter.liveFilter === 'exclude' && meta.isLive) return true;
  }

  if (
    subscribedLookup &&
    (subscribedLookup.hrefs.size > 0 || subscribedLookup.names.size > 0)
  ) {
    if (filter.subscriptionFilter === 'unsubscribed' && isMetaSubscribed(meta, subscribedLookup)) {
      return true;
    }
    if (filter.subscriptionFilter === 'subscribed' && !isMetaSubscribed(meta, subscribedLookup)) {
      return true;
    }
  }

  if (filter.mutedKeywords.length > 0 && meta.title) {
    const titleLower = meta.title.toLowerCase();
    for (const kw of filter.mutedKeywords) {
      if (kw && titleLower.includes(kw.toLowerCase())) {
        return true;
      }
    }
  }

  if (filter.mutedChannels.length > 0 && meta.channel) {
    const channelLower = meta.channel.toLowerCase();
    for (const ch of filter.mutedChannels) {
      if (ch && channelLower.includes(ch.toLowerCase())) {
        return true;
      }
    }
  }

  return false;
}

/**
 * 表示対象の動画アイテムを並び替え設定に従って安定ソートする
 */
export function sortVideoItems<
  T extends { el: HTMLElement; meta: VideoMetaInfo; index: number },
>(items: T[], filter: FeedFilterSettings): T[] {
  if (filter.sortMode === 'default') {
    return items;
  }

  const copy = [...items];
  copy.sort((a, b) => {
    if (filter.pinLiveFirst && a.meta.isLive !== b.meta.isLive) {
      return a.meta.isLive ? -1 : 1;
    }

    let cmp = 0;
    switch (filter.sortMode) {
      case 'newest': {
        const av = a.meta.ageSeconds ?? Number.POSITIVE_INFINITY;
        const bv = b.meta.ageSeconds ?? Number.POSITIVE_INFINITY;
        cmp = av - bv;
        break;
      }
      case 'views_desc': {
        const av = a.meta.views ?? Number.NEGATIVE_INFINITY;
        const bv = b.meta.views ?? Number.NEGATIVE_INFINITY;
        cmp = bv - av;
        break;
      }
      case 'views_asc': {
        const av = a.meta.views ?? Number.POSITIVE_INFINITY;
        const bv = b.meta.views ?? Number.POSITIVE_INFINITY;
        cmp = av - bv;
        break;
      }
      case 'duration_asc': {
        const av = a.meta.durationSeconds ?? Number.POSITIVE_INFINITY;
        const bv = b.meta.durationSeconds ?? Number.POSITIVE_INFINITY;
        cmp = av - bv;
        break;
      }
      case 'duration_desc': {
        const av = a.meta.durationSeconds ?? Number.NEGATIVE_INFINITY;
        const bv = b.meta.durationSeconds ?? Number.NEGATIVE_INFINITY;
        cmp = bv - av;
        break;
      }
    }

    return cmp !== 0 ? cmp : a.index - b.index;
  });

  return copy;
}

/**
 * アクティブなフィルタ・NGミュート件数を数える（ボタンのバッジ表示用）
 */
export function countActiveFilters(filter: FeedFilterSettings): number {
  let count = 0;
  if (filter.activeSmartFolderId) count++;
  if (filter.liveFilter !== 'all') count++;
  if (filter.subscriptionFilter !== 'all') count++;
  if (filter.hideWatched) count++;
  if (filter.hideShortsShelf) count++;
  if (filter.hideMixes) count++;
  if (filter.hideMembersOnly) count++;
  count += filter.mutedKeywords.length;
  count += filter.mutedChannels.length;
  return count;
}

/**
 * セクション要素がショート棚かどうかを判定する
 */
export function isShortsSectionElement(section: HTMLElement): boolean {
  if (section.querySelector('ytd-rich-shelf-renderer[is-shorts], ytd-reel-shelf-renderer')) {
    return true;
  }
  return Boolean(section.querySelector('a[href*="/shorts/"]'));
}
