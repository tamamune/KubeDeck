import { PlayerCommentItem } from './types';

type JsonObject = Record<string, unknown>;

interface YtCfgGlobal {
  get?: (key: string) => unknown;
}

interface WatchFlexyElement extends HTMLElement {
  __data?: { data?: unknown };
  data?: unknown;
}

const MAX_COMMENTS = 50;

function isObj(v: unknown): v is JsonObject {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function readText(node: unknown): string {
  if (typeof node === 'string') return node.trim();
  if (!isObj(node)) return '';
  if (typeof node.simpleText === 'string') return node.simpleText.trim();
  if (typeof node.content === 'string') return node.content.trim();
  if (Array.isArray(node.runs)) {
    return node.runs
      .map((r) => (isObj(r) && typeof r.text === 'string' ? r.text : ''))
      .join('')
      .trim();
  }
  return '';
}

function normalizeCommentText(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim();
}

function getInnerTubeContextAndKey(): { apiKey: string; context: JsonObject } | null {
  const ytcfg = (window as unknown as { ytcfg?: YtCfgGlobal }).ytcfg;
  const apiKey = ytcfg?.get?.('INNERTUBE_API_KEY');
  const context = ytcfg?.get?.('INNERTUBE_CONTEXT');
  if (typeof apiKey !== 'string' || !apiKey || !isObj(context)) {
    return null;
  }
  return { apiKey, context };
}

/**
 * データツリー内の動画IDが対象 videoId と一致するか確認する
 */
function matchesVideoId(data: unknown, videoId: string): boolean {
  if (!isObj(data)) return false;
  const currentEndpoint = isObj(data.currentVideoEndpoint) ? data.currentVideoEndpoint : null;
  const watchEndpoint = currentEndpoint && isObj(currentEndpoint.watchEndpoint) ? currentEndpoint.watchEndpoint : null;
  return typeof watchEndpoint?.videoId === 'string' && watchEndpoint.videoId === videoId;
}

/**
 * itemSectionRenderer（comment-item-section / comments-section）から
 * continuationCommand.token を探索する
 */
function findCommentContinuationToken(root: unknown): string {
  const stack: unknown[] = [root];
  let steps = 0;
  const MAX_STEPS = 40000;

  while (stack.length > 0 && steps < MAX_STEPS) {
    steps++;
    const current = stack.pop();
    if (!current || typeof current !== 'object') continue;
    if (Array.isArray(current)) {
      for (let i = current.length - 1; i >= 0; i--) {
        stack.push(current[i]);
      }
      continue;
    }

    const obj = current as JsonObject;
    if (isObj(obj.itemSectionRenderer)) {
      const section = obj.itemSectionRenderer;
      const identifier = typeof section.sectionIdentifier === 'string' ? section.sectionIdentifier : '';
      const targetId = typeof section.targetId === 'string' ? section.targetId : '';
      if (identifier === 'comment-item-section' || targetId === 'comments-section') {
        const token = findFirstContinuationToken(section);
        if (token) return token;
      }
    }

    const values = Object.values(obj);
    for (let i = values.length - 1; i >= 0; i--) {
      const val = values[i];
      if (val && typeof val === 'object') {
        stack.push(val);
      }
    }
  }

  return '';
}

function findFirstContinuationToken(root: unknown): string {
  const stack: unknown[] = [root];
  let steps = 0;
  const MAX_STEPS = 5000;

  while (stack.length > 0 && steps < MAX_STEPS) {
    steps++;
    const current = stack.pop();
    if (!current || typeof current !== 'object') continue;
    if (Array.isArray(current)) {
      for (let i = current.length - 1; i >= 0; i--) {
        stack.push(current[i]);
      }
      continue;
    }

    const obj = current as JsonObject;
    if (isObj(obj.continuationCommand) && typeof obj.continuationCommand.token === 'string') {
      return obj.continuationCommand.token;
    }

    const values = Object.values(obj);
    for (let i = values.length - 1; i >= 0; i--) {
      const val = values[i];
      if (val && typeof val === 'object') {
        stack.push(val);
      }
    }
  }

  return '';
}

/**
 * /youtubei/v1/next レスポンスからコメント一覧をパースする
 */
function parseCommentsFromNextResponse(data: unknown): PlayerCommentItem[] {
  const items: PlayerCommentItem[] = [];
  const seen = new Set<string>();

  const pushItem = (item: PlayerCommentItem): void => {
    if (!item.text || items.length >= MAX_COMMENTS) return;
    const key = `${item.authorRaw}::${item.text.slice(0, 80)}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push(item);
  };

  if (!isObj(data)) return items;

  // 新形式（Entity ベース）: frameworkUpdates.entityBatchUpdate.mutations
  const frameworkUpdates = isObj(data.frameworkUpdates) ? data.frameworkUpdates : null;
  const entityBatchUpdate =
    frameworkUpdates && isObj(frameworkUpdates.entityBatchUpdate) ? frameworkUpdates.entityBatchUpdate : null;
  const mutations = entityBatchUpdate && Array.isArray(entityBatchUpdate.mutations) ? entityBatchUpdate.mutations : [];

  for (const mutation of mutations) {
    if (items.length >= MAX_COMMENTS) break;
    if (!isObj(mutation) || !isObj(mutation.payload)) continue;
    const payload = mutation.payload.commentEntityPayload;
    if (!isObj(payload)) continue;

    const properties = isObj(payload.properties) ? payload.properties : null;
    const content = properties && isObj(properties.content) ? properties.content : null;
    const rawText = typeof content?.content === 'string' ? content.content : '';
    const text = normalizeCommentText(rawText);
    if (!text) continue;

    const author = isObj(payload.author) ? payload.author : null;
    const authorRaw =
      (typeof author?.displayName === 'string' ? author.displayName.trim() : '') || '匿名';

    let authorUrl = '';
    const channelCommand = author && isObj(author.channelCommand) ? author.channelCommand : null;
    const innerCmd =
      channelCommand && isObj(channelCommand.innertubeCommand) ? channelCommand.innertubeCommand : null;
    const browseEp = innerCmd && isObj(innerCmd.browseEndpoint) ? innerCmd.browseEndpoint : null;
    if (typeof browseEp?.canonicalBaseUrl === 'string') {
      authorUrl = browseEp.canonicalBaseUrl;
    }

    let avatarUrl = '';
    if (typeof author?.avatarThumbnailUrl === 'string') {
      avatarUrl = author.avatarThumbnailUrl;
    } else {
      const image = author && isObj(author.image) ? author.image : null;
      const sources = image && Array.isArray(image.sources) ? image.sources : [];
      if (isObj(sources[0]) && typeof sources[0].url === 'string') {
        avatarUrl = sources[0].url;
      }
    }

    pushItem({ avatarUrl, authorRaw, authorUrl, text });
  }

  if (items.length > 0) {
    return items;
  }

  // 旧形式（Renderer ベース・フォールバック）: commentRenderer
  const stack: unknown[] = [data];
  let steps = 0;
  const MAX_STEPS = 40000;

  while (stack.length > 0 && steps < MAX_STEPS && items.length < MAX_COMMENTS) {
    steps++;
    const current = stack.pop();
    if (!current || typeof current !== 'object') continue;
    if (Array.isArray(current)) {
      for (let i = current.length - 1; i >= 0; i--) {
        stack.push(current[i]);
      }
      continue;
    }

    const obj = current as JsonObject;
    if (isObj(obj.commentRenderer)) {
      const cr = obj.commentRenderer;
      const text = normalizeCommentText(readText(cr.contentText));
      if (text) {
        const authorRaw = readText(cr.authorText) || '匿名';
        const authorEp = isObj(cr.authorEndpoint) ? cr.authorEndpoint : null;
        const browseEp = authorEp && isObj(authorEp.browseEndpoint) ? authorEp.browseEndpoint : null;
        const authorUrl = typeof browseEp?.canonicalBaseUrl === 'string' ? browseEp.canonicalBaseUrl : '';
        const authorThumb = isObj(cr.authorThumbnail) ? cr.authorThumbnail : null;
        const thumbs = authorThumb && Array.isArray(authorThumb.thumbnails) ? authorThumb.thumbnails : [];
        const avatarUrl = isObj(thumbs[0]) && typeof thumbs[0].url === 'string' ? thumbs[0].url : '';
        pushItem({ avatarUrl, authorRaw, authorUrl, text });
      }
      continue;
    }

    const values = Object.values(obj);
    for (let i = values.length - 1; i >= 0; i--) {
      const val = values[i];
      if (val && typeof val === 'object') {
        stack.push(val);
      }
    }
  }

  return items;
}

/**
 * MAIN ワールドで YouTube 内部 API（/youtubei/v1/next）を使い
 * 対象動画のコメント一覧を取得する
 */
export async function fetchVideoCommentsInMain(videoId: string): Promise<PlayerCommentItem[]> {
  if (!videoId) return [];
  const cfg = getInnerTubeContextAndKey();
  if (!cfg) return [];

  const nextUrl = `/youtubei/v1/next?key=${encodeURIComponent(cfg.apiKey)}&prettyPrint=false`;

  let token = '';

  // 1. 視聴ページ上のデータ（ytd-watch-flexy / window.ytInitialData）からトークンを探索
  const watchFlexy = document.querySelector('ytd-watch-flexy') as WatchFlexyElement | null;
  const flexyData = watchFlexy?.__data?.data ?? watchFlexy?.data;
  if (matchesVideoId(flexyData, videoId)) {
    token = findCommentContinuationToken(flexyData);
  }

  if (!token) {
    const initialData = (window as unknown as { ytInitialData?: unknown }).ytInitialData;
    if (matchesVideoId(initialData, videoId)) {
      token = findCommentContinuationToken(initialData);
    }
  }

  // 2. 見つからない場合は /youtubei/v1/next を videoId で呼び出してトークンを取得
  if (!token) {
    try {
      const res = await fetch(nextUrl, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context: cfg.context,
          videoId,
        }),
      });
      if (res.ok) {
        const json: unknown = await res.json();
        token = findCommentContinuationToken(json);
      }
    } catch {
      return [];
    }
  }

  if (!token) return [];

  // 3. トークンを使ってコメント一覧を取得
  try {
    const res = await fetch(nextUrl, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        context: cfg.context,
        continuation: token,
      }),
    });
    if (!res.ok) return [];
    const json: unknown = await res.json();
    return parseCommentsFromNextResponse(json);
  } catch {
    return [];
  }
}
