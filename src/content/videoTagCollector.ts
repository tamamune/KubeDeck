import { CollectedTagEntry, ExtensionSettings } from '../shared/types';

export interface CurrentVideoTags {
  videoId: string;
  title: string;
  hashtags: string[];
  videoTags: string[];
}

const MAX_TAG_ENTRIES = 500;

let currentVideoTags: CurrentVideoTags | null = null;
let lastCollectedVideoId = '';
let collectingVideoId = '';

/**
 * HTML 文字列から ytInitialPlayerResponse の JSON を安全に抽出する
 */
function extractPlayerResponseJson(html: string): Record<string, unknown> | null {
  const markers = [
    'var ytInitialPlayerResponse =',
    'window["ytInitialPlayerResponse"] =',
    'ytInitialPlayerResponse =',
  ];
  let startIdx = -1;
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx !== -1) {
      startIdx = idx + marker.length;
      break;
    }
  }
  if (startIdx === -1) return null;

  const jsonStart = html.indexOf('{', startIdx);
  if (jsonStart === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = jsonStart; i < html.length; i++) {
    const ch = html[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }
    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(html.slice(jsonStart, i + 1)) as Record<string, unknown>;
        } catch {
          return null;
        }
      }
    }
  }
  return null;
}

/**
 * テキスト（概要欄など）から #ハッシュタグ を抽出して重複排除する
 */
export function extractHashtagsFromText(text: string): string[] {
  if (!text) return [];
  // URL 内の #fragment を拾わないよう、行頭または空白・記号の直後にある # のみを対象にする
  const regex = /(?:^|[\s\u3000、。・,()（）「」『』【】])#([^\s#\u3000、。・,()（）「」『』【】/\\?&=]+)/g;
  const seen = new Set<string>();
  const results: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    const body = match[1].trim();
    if (!body) continue;
    const tag = `#${body}`;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    results.push(tag);
  }
  return results;
}

/**
 * 現在表示中の DOM（概要欄・タイトル下）から #ハッシュタグ を補助抽出する
 */
function readHashtagsFromDom(): string[] {
  const seen = new Set<string>();
  const results: string[] = [];
  document
    .querySelectorAll<HTMLAnchorElement>('ytd-watch-metadata a[href^="/hashtag/"]')
    .forEach((a) => {
      const raw = (a.textContent ?? '').trim();
      if (!raw) return;
      const tag = raw.startsWith('#') ? raw : `#${raw}`;
      const key = tag.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      results.push(tag);
    });
  return results;
}

/**
 * 既存のタグ一覧に新規取得タグをマージする
 */
function mergeTagList(
  existing: CollectedTagEntry[],
  incoming: string[],
  now: number,
): CollectedTagEntry[] {
  if (incoming.length === 0) return existing;

  const byKey = new Map<string, CollectedTagEntry>();
  for (const entry of existing) {
    byKey.set(entry.tag.toLowerCase(), { ...entry });
  }

  for (const rawTag of incoming) {
    const tag = rawTag.trim();
    if (!tag) continue;
    const key = tag.toLowerCase();
    const current = byKey.get(key);
    if (current) {
      current.count += 1;
      current.lastSeenAt = now;
    } else {
      byKey.set(key, {
        tag,
        count: 1,
        lastSeenAt: now,
      });
    }
  }

  const list = Array.from(byKey.values());
  if (list.length <= MAX_TAG_ENTRIES) return list;

  list.sort((a, b) => {
    if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
    return b.lastSeenAt - a.lastSeenAt;
  });
  return list.slice(0, MAX_TAG_ENTRIES);
}

/**
 * 現在再生中の動画から取得したタグ・ハッシュタグ情報を返す
 */
export function getCurrentVideoTags(): CurrentVideoTags | null {
  return currentVideoTags;
}

/**
 * 動画再生ページ（/watch?v=...）で概要欄ハッシュタグと裏側バックタグを取得・蓄積する
 */
export function collectVideoTagsOnWatchPage(
  settings: ExtensionSettings,
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  if (location.pathname !== '/watch') {
    currentVideoTags = null;
    lastCollectedVideoId = '';
    collectingVideoId = '';
    return;
  }

  const videoId = new URLSearchParams(location.search).get('v') ?? '';
  if (!videoId) return;
  if (videoId === lastCollectedVideoId || videoId === collectingVideoId) {
    return;
  }

  collectingVideoId = videoId;

  void (async () => {
    try {
      const res = await fetch(`/watch?v=${encodeURIComponent(videoId)}`, {
        credentials: 'include',
      });
      if (!res.ok) return;
      const html = await res.text();
      // 取得中に別動画へ遷移していたら破棄する
      const nowVideoId = new URLSearchParams(location.search).get('v') ?? '';
      if (location.pathname !== '/watch' || nowVideoId !== videoId) {
        return;
      }

      const playerResp = extractPlayerResponseJson(html);
      const videoDetails =
        playerResp && typeof playerResp.videoDetails === 'object' && playerResp.videoDetails
          ? (playerResp.videoDetails as Record<string, unknown>)
          : null;

      const title =
        typeof videoDetails?.title === 'string'
          ? videoDetails.title.trim()
          : document.title.replace(/ - YouTube$/, '').trim();

      const shortDescription =
        typeof videoDetails?.shortDescription === 'string'
          ? videoDetails.shortDescription
          : '';

      const rawKeywords = Array.isArray(videoDetails?.keywords) ? videoDetails.keywords : [];
      const videoTagsSeen = new Set<string>();
      const videoTags: string[] = [];
      for (const kw of rawKeywords) {
        if (typeof kw !== 'string') continue;
        const trimmed = kw.trim();
        if (!trimmed) continue;
        const key = trimmed.toLowerCase();
        if (videoTagsSeen.has(key)) continue;
        videoTagsSeen.add(key);
        videoTags.push(trimmed);
      }

      const hashtagSeen = new Set<string>();
      const hashtags: string[] = [];
      for (const h of [...extractHashtagsFromText(shortDescription), ...readHashtagsFromDom()]) {
        const key = h.toLowerCase();
        if (hashtagSeen.has(key)) continue;
        hashtagSeen.add(key);
        hashtags.push(h);
      }

      currentVideoTags = {
        videoId,
        title,
        hashtags,
        videoTags,
      };
      lastCollectedVideoId = videoId;

      if (settings.tagCollection.autoCollect && (hashtags.length > 0 || videoTags.length > 0)) {
        const now = Date.now();
        onUpdateSettings({
          tagCollection: {
            ...settings.tagCollection,
            hashtags: mergeTagList(settings.tagCollection.hashtags, hashtags, now),
            videoTags: mergeTagList(settings.tagCollection.videoTags, videoTags, now),
          },
        });
      }
    } catch {
      // ネットワーク失敗時は次回遷移時に再試行できるよう無視する
    } finally {
      if (collectingVideoId === videoId) {
        collectingVideoId = '';
      }
    }
  })();
}
