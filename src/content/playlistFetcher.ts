export interface PlaylistSummary {
  id: string;
  title: string;
  countText: string;
  url: string;
}

export interface PlaylistVideoItem {
  videoId: string;
  setVideoId?: string;
  title: string;
  channelName: string;
  channelUrl?: string;
  channelId?: string;
  durationText: string;
  metaText: string;
  thumbnailUrl: string;
  playlistId: string;
  index: number;
  watchUrl: string;
}

type JsonObject = Record<string, unknown>;

function isObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * YouTube のテキストオブジェクト（simpleText / runs / content）から文字列を取り出す
 */
function readText(node: unknown): string {
  if (typeof node === 'string') return node.trim();
  if (!isObject(node)) return '';
  if (typeof node.simpleText === 'string') return node.simpleText.trim();
  if (typeof node.content === 'string') return node.content.trim();
  if (Array.isArray(node.runs)) {
    return node.runs
      .map((r) => (isObject(r) && typeof r.text === 'string' ? r.text : ''))
      .join('')
      .trim();
  }
  return '';
}

/**
 * HTML 文字列から ytInitialData の JSON を安全に抽出する
 */
export function extractYtInitialData(html: string): unknown {
  const markers = ['var ytInitialData =', 'window["ytInitialData"] ='];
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
        const raw = html.slice(jsonStart, i + 1);
        return JSON.parse(raw);
      }
    }
  }

  return null;
}

/**
 * オブジェクトツリー内から指定されたキーを持つ値をすべて再帰的に収集する
 */
function findObjectsByKey(root: unknown, targetKey: string): unknown[] {
  const results: unknown[] = [];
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

    const obj = current as JsonObject;
    if (targetKey in obj && obj[targetKey] !== undefined) {
      results.push(obj[targetKey]);
    }

    const values = Object.values(obj);
    for (let i = values.length - 1; i >= 0; i--) {
      stack.push(values[i]);
    }
  }

  return results;
}

/**
 * lockupViewModel の中から動画本数バッジテキストを探す
 */
function extractBadgeCountText(node: unknown): string {
  const badges = findObjectsByKey(node, 'thumbnailBadgeViewModel');
  for (const badge of badges) {
    if (!isObject(badge)) continue;
    const text = readText(badge.text);
    if (text) return text;
  }
  return '';
}

/**
 * VL プレフィックスがあれば取り除く
 */
function normalizePlaylistId(rawId: string): string {
  return rawId.startsWith('VL') && rawId.length > 2 ? rawId.slice(2) : rawId;
}

/**
 * /feed/playlists からユーザーの再生リスト一覧を取得する
 */
export async function fetchUserPlaylists(): Promise<PlaylistSummary[]> {
  const response = await fetch('/feed/playlists', {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`再生リスト一覧の取得に失敗しました (HTTP ${response.status})`);
  }

  const html = await response.text();
  const initialData = extractYtInitialData(html);
  if (!initialData) {
    throw new Error('再生リスト一覧データの解析に失敗しました');
  }

  const seen = new Set<string>();
  const playlists: PlaylistSummary[] = [];

  const addPlaylist = (rawId: string, title: string, countText: string) => {
    const id = normalizePlaylistId(rawId.trim());
    if (!id || seen.has(id)) return;
    seen.add(id);
    playlists.push({
      id,
      title: title || id,
      countText,
      url: `/playlist?list=${encodeURIComponent(id)}`,
    });
  };

  // 1. 新形式 lockupViewModel
  const lockups = findObjectsByKey(initialData, 'lockupViewModel');
  for (const lockup of lockups) {
    if (!isObject(lockup)) continue;

    const contentType = typeof lockup.contentType === 'string' ? lockup.contentType : '';
    const contentId = typeof lockup.contentId === 'string' ? lockup.contentId : '';

    let endpointPlaylistId = '';
    const rendererContext = isObject(lockup.rendererContext) ? lockup.rendererContext : null;
    const commandContext =
      rendererContext && isObject(rendererContext.commandContext)
        ? rendererContext.commandContext
        : null;
    const onTap = commandContext && isObject(commandContext.onTap) ? commandContext.onTap : null;
    const innerCmd =
      onTap && isObject(onTap.innertubeCommand) ? onTap.innertubeCommand : null;

    if (innerCmd && isObject(innerCmd.watchEndpoint) && typeof innerCmd.watchEndpoint.playlistId === 'string') {
      endpointPlaylistId = innerCmd.watchEndpoint.playlistId;
    } else if (
      innerCmd &&
      isObject(innerCmd.browseEndpoint) &&
      typeof innerCmd.browseEndpoint.browseId === 'string' &&
      innerCmd.browseEndpoint.browseId.startsWith('VL')
    ) {
      endpointPlaylistId = innerCmd.browseEndpoint.browseId;
    }

    const isPlaylist =
      contentType.includes('PLAYLIST') ||
      (endpointPlaylistId.length > 0 && contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO');
    if (!isPlaylist) continue;

    const id = contentId || endpointPlaylistId;
    if (!id) continue;

    const metadata = isObject(lockup.metadata) ? lockup.metadata : null;
    const metaVm =
      metadata && isObject(metadata.lockupMetadataViewModel)
        ? metadata.lockupMetadataViewModel
        : null;
    const title = metaVm ? readText(metaVm.title) : '';
    const countText = extractBadgeCountText(lockup);
    addPlaylist(id, title, countText);
  }

  // 2. 旧形式 gridPlaylistRenderer / playlistRenderer
  for (const key of ['gridPlaylistRenderer', 'playlistRenderer']) {
    const items = findObjectsByKey(initialData, key);
    for (const item of items) {
      if (!isObject(item)) continue;
      const id = typeof item.playlistId === 'string' ? item.playlistId : '';
      if (!id) continue;
      const title = readText(item.title);
      const countText =
        readText(item.videoCountText) || readText(item.videoCountShortText);
      addPlaylist(id, title, countText);
    }
  }

  return playlists;
}

/**
 * 指定された再生リストに含まれる動画一覧を取得する
 */
export async function fetchPlaylistVideos(playlistId: string): Promise<PlaylistVideoItem[]> {
  const url = `/playlist?list=${encodeURIComponent(playlistId)}`;
  const response = await fetch(url, {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`動画一覧の取得に失敗しました (HTTP ${response.status})`);
  }

  const html = await response.text();
  const initialData = extractYtInitialData(html);
  if (!initialData) {
    throw new Error('動画一覧データの解析に失敗しました');
  }

  const renderers = findObjectsByKey(initialData, 'playlistVideoRenderer');
  const videos: PlaylistVideoItem[] = [];
  const seen = new Set<string>();

  for (const raw of renderers) {
    if (!isObject(raw)) continue;
    const videoId = typeof raw.videoId === 'string' ? raw.videoId : '';
    if (!videoId || seen.has(videoId)) continue;
    seen.add(videoId);

    const setVideoId =
      typeof raw.setVideoId === 'string' && raw.setVideoId.length > 0
        ? raw.setVideoId
        : undefined;
    const title = readText(raw.title) || videoId;
    const channelName = readText(raw.shortBylineText);
    let channelId: string | undefined;
    let channelUrl: string | undefined;
    if (isObject(raw.shortBylineText) && Array.isArray(raw.shortBylineText.runs)) {
      const firstRun = raw.shortBylineText.runs[0];
      if (isObject(firstRun) && isObject(firstRun.navigationEndpoint)) {
        const nav = firstRun.navigationEndpoint;
        if (isObject(nav.browseEndpoint) && typeof nav.browseEndpoint.browseId === 'string') {
          const bid = nav.browseEndpoint.browseId;
          if (/^UC[\w-]+$/i.test(bid)) {
            channelId = bid;
          }
        }
        if (
          isObject(nav.commandMetadata) &&
          isObject(nav.commandMetadata.webCommandMetadata) &&
          typeof nav.commandMetadata.webCommandMetadata.url === 'string' &&
          nav.commandMetadata.webCommandMetadata.url.length > 0
        ) {
          channelUrl = nav.commandMetadata.webCommandMetadata.url;
        } else if (channelId) {
          channelUrl = `/channel/${channelId}`;
        }
      }
    }
    const durationText = readText(raw.lengthText);
    const metaText = readText(raw.videoInfo);

    let thumbnailUrl = `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/hqdefault.jpg`;
    if (isObject(raw.thumbnail) && Array.isArray(raw.thumbnail.thumbnails)) {
      const last = raw.thumbnail.thumbnails[raw.thumbnail.thumbnails.length - 1];
      if (isObject(last) && typeof last.url === 'string' && last.url.length > 0) {
        thumbnailUrl = last.url;
      }
    }

    const index = videos.length + 1;
    videos.push({
      videoId,
      setVideoId,
      title,
      channelName,
      channelUrl,
      channelId,
      durationText,
      metaText,
      thumbnailUrl,
      playlistId,
      index,
      watchUrl: `/watch?v=${encodeURIComponent(videoId)}&list=${encodeURIComponent(playlistId)}&index=${index}`,
    });
  }

  return videos;
}
