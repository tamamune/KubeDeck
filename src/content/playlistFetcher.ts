export interface PlaylistSummary {
  id: string;
  title: string;
  countText: string;
  url: string;
  /** 再生リストの代表サムネイル URL */
  thumbnailUrl?: string;
  /** YouTube の「ライブラリに保存」された公式／他チャンネル再生リストかどうか */
  isSavedLibrary?: boolean;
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
 * JS 文字列リテラル内のエスケープシーケンス（\xHH, \uHHHH, \', \", \\, \n 等）をデコードする
 */
function decodeJsStringEscapes(raw: string): string {
  return raw.replace(
    /\\(x[0-9a-fA-F]{2}|u[0-9a-fA-F]{4}|["'\\/bfnrt])/g,
    (_, seq: string) => {
      if (seq.startsWith('x')) return String.fromCharCode(parseInt(seq.slice(1), 16));
      if (seq.startsWith('u')) return String.fromCharCode(parseInt(seq.slice(1), 16));
      switch (seq) {
        case 'n':
          return '\n';
        case 'r':
          return '\r';
        case 't':
          return '\t';
        case 'b':
          return '\b';
        case 'f':
          return '\f';
        default:
          return seq;
      }
    },
  );
}

/**
 * HTML 文字列から ytInitialData の JSON を安全に抽出する
 * ※www.youtube.com のオブジェクトリテラル形式と m.youtube.com の JS 文字列リテラル形式の両対応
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

  // 空白をスキップして値の種類（' / " / {）を判定する
  let pos = startIdx;
  while (pos < html.length && /\s/.test(html[pos])) {
    pos++;
  }
  if (pos >= html.length) return null;

  const firstChar = html[pos];

  // m.youtube.com 形式: var ytInitialData = '\x7b\x22...\x22\x7d';
  if (firstChar === "'" || firstChar === '"') {
    const quote = firstChar;
    let escaped = false;
    let endIdx = -1;
    for (let i = pos + 1; i < html.length; i++) {
      const ch = html[i];
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === quote) {
        endIdx = i;
        break;
      }
    }
    if (endIdx === -1) return null;
    try {
      const decoded = decodeJsStringEscapes(html.slice(pos + 1, endIdx));
      return JSON.parse(decoded);
    } catch {
      return null;
    }
  }

  // www.youtube.com 形式: var ytInitialData = { ... };
  const jsonStart = html.indexOf('{', pos);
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
        try {
          return JSON.parse(raw);
        } catch {
          return null;
        }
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
 * ノードが「ライブラリに保存」された他チャンネル／公式再生リストかどうかを判定する
 */
function detectIsSavedLibrary(node: unknown, playlistId: string): boolean {
  const id = normalizePlaylistId(playlistId.trim());
  if (id === 'WL' || id === 'LL') return false;

  // YouTube Music アルバム・ミックス・公式チャート等の確定プレフィックス
  if (
    id.startsWith('OLAK5uy_') ||
    id.startsWith('RDCLAK5uy_') ||
    id.startsWith('PL4fGSI1pDJn')
  ) {
    return true;
  }

  let serialized = '';
  try {
    serialized = JSON.stringify(node);
  } catch {
    return false;
  }

  // 「ライブラリから削除」ボタンや文言が含まれていれば保存済みライブラリ項目
  if (
    serialized.includes('ライブラリから削除') ||
    serialized.includes('Remove from library')
  ) {
    return true;
  }

  if (!isObject(node)) return false;

  // 旧形式 gridPlaylistRenderer / playlistRenderer / compactPlaylistRenderer の shortBylineText
  if (readText(node.shortBylineText).length > 0) {
    return true;
  }

  // 新形式 lockupViewModel の metadataRows を走査して公開設定 vs 他チャンネルリンクを判定
  const metadata = isObject(node.metadata) ? node.metadata : null;
  const metaVm =
    metadata && isObject(metadata.lockupMetadataViewModel)
      ? metadata.lockupMetadataViewModel
      : null;
  const contentMeta =
    metaVm && isObject(metaVm.metadata) && isObject(metaVm.metadata.contentMetadataViewModel)
      ? metaVm.metadata.contentMetadataViewModel
      : null;
  if (contentMeta && Array.isArray(contentMeta.metadataRows)) {
    const rowText = contentMeta.metadataRows
      .map((row) =>
        isObject(row) && Array.isArray(row.metadataParts)
          ? row.metadataParts
              .map((part) => (isObject(part) ? readText(part.text) : ''))
              .join(' ')
          : '',
      )
      .join(' ');

    // 自分の作成リストには公開設定ラベル（公開・限定公開・非公開）が付く
    if (/(?:^|\s|・)(?:公開|限定公開|非公開|Public|Unlisted|Private)(?:\s|・|$)/i.test(rowText)) {
      return false;
    }

    const rowJson = JSON.stringify(contentMeta.metadataRows);
    if (
      /"browseId":"UC[\w-]+"/.test(rowJson) ||
      /"(?:url|canonicalBaseUrl)":"\/(?:@|channel\/|c\/|user\/)/.test(rowJson)
    ) {
      return true;
    }
  }

  return false;
}

/**
 * 再生リストノードから代表サムネイル URL を抽出する
 */
function extractPlaylistThumbnail(node: unknown): string {
  const normalizeUrl = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    return trimmed.startsWith('//') ? `https:${trimmed}` : trimmed;
  };

  // 1. 新形式 lockupViewModel -> thumbnailViewModel -> image.sources
  const thumbVms = findObjectsByKey(node, 'thumbnailViewModel');
  for (const vm of thumbVms) {
    if (!isObject(vm) || !isObject(vm.image) || !Array.isArray(vm.image.sources)) continue;
    const sources = vm.image.sources;
    for (let i = sources.length - 1; i >= 0; i--) {
      const s = sources[i];
      if (isObject(s) && typeof s.url === 'string' && s.url.trim()) {
        return normalizeUrl(s.url);
      }
    }
  }

  // 2. 旧形式・モバイル形式 thumbnail.thumbnails / thumbnails[0].thumbnails
  if (isObject(node)) {
    const candidates: unknown[] = [];
    if (isObject(node.thumbnail) && Array.isArray(node.thumbnail.thumbnails)) {
      candidates.push(...node.thumbnail.thumbnails);
    }
    if (Array.isArray(node.thumbnails)) {
      for (const entry of node.thumbnails) {
        if (isObject(entry) && Array.isArray(entry.thumbnails)) {
          candidates.push(...entry.thumbnails);
        }
      }
    }
    for (let i = candidates.length - 1; i >= 0; i--) {
      const c = candidates[i];
      if (isObject(c) && typeof c.url === 'string' && c.url.trim()) {
        return normalizeUrl(c.url);
      }
    }
  }

  return '';
}

/**
 * ytInitialData ツリーから再生リスト一覧を抽出する（PC / モバイル共通）
 */
function extractPlaylistsFromInitialData(initialData: unknown): PlaylistSummary[] {
  const seen = new Set<string>();
  const playlists: PlaylistSummary[] = [];

  const addPlaylist = (rawId: string, title: string, countText: string, sourceNode: unknown) => {
    const id = normalizePlaylistId(rawId.trim());
    if (!id || seen.has(id)) return;
    seen.add(id);
    const thumbnailUrl = extractPlaylistThumbnail(sourceNode);
    playlists.push({
      id,
      title: title || id,
      countText,
      url: `/playlist?list=${encodeURIComponent(id)}`,
      thumbnailUrl: thumbnailUrl || undefined,
      isSavedLibrary: detectIsSavedLibrary(sourceNode, id),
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
    addPlaylist(id, title, countText, lockup);
  }

  // 2. 旧形式・モバイル形式 gridPlaylistRenderer / playlistRenderer / compactPlaylistRenderer
  for (const key of ['gridPlaylistRenderer', 'playlistRenderer', 'compactPlaylistRenderer']) {
    const items = findObjectsByKey(initialData, key);
    for (const item of items) {
      if (!isObject(item)) continue;
      const id = typeof item.playlistId === 'string' ? item.playlistId : '';
      if (!id) continue;
      const title = readText(item.title);
      const countText =
        readText(item.videoCountShortText) || readText(item.videoCountText);
      addPlaylist(id, title, countText, item);
    }
  }

  return playlists;
}

/**
 * /feed/playlists（0件時は /feed/library フォールバック）からユーザーの再生リスト一覧を取得する
 */
export async function fetchUserPlaylists(): Promise<PlaylistSummary[]> {
  const candidates = ['/feed/playlists', '/feed/library'];
  let lastError: Error | null = null;
  let parsedAny = false;

  for (const path of candidates) {
    try {
      const response = await fetch(path, {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!response.ok) {
        lastError = new Error(`再生リスト一覧の取得に失敗しました (HTTP ${response.status})`);
        continue;
      }

      const html = await response.text();
      const initialData = extractYtInitialData(html);
      if (!initialData) {
        lastError = new Error('再生リスト一覧データの解析に失敗しました');
        continue;
      }
      parsedAny = true;

      const playlists = extractPlaylistsFromInitialData(initialData);
      if (playlists.length > 0) {
        return playlists;
      }
    } catch (err) {
      lastError = err instanceof Error ? err : new Error('再生リスト一覧の取得に失敗しました');
    }
  }

  if (!parsedAny && lastError) {
    throw lastError;
  }
  return [];
}

/**
 * 初期データ / browse JSON ツリーから再生リスト動画一覧を抽出する
 * ※関連動画やおすすめ動画の混入を防ぐため、再生リスト専用レンダラーのみ抽出する
 */
function extractVideosFromInitialData(
  initialData: unknown,
  playlistId: string,
): PlaylistVideoItem[] {
  const rendererKeys = ['playlistVideoRenderer', 'playlistPanelVideoRenderer', 'videoRenderer'];

  let renderers: unknown[] = [];
  for (const key of rendererKeys) {
    const found = findObjectsByKey(initialData, key);
    if (found.length > 0) {
      renderers = found;
      break;
    }
  }

  // 汎用レンダラーが0件だった場合のみ lockupViewModel から動画項目を救出する
  if (renderers.length === 0) {
    const lockups = findObjectsByKey(initialData, 'lockupViewModel');
    const rescued: JsonObject[] = [];
    for (const rawLockup of lockups) {
      if (!isObject(rawLockup)) continue;
      const contentId = typeof rawLockup.contentId === 'string' ? rawLockup.contentId : '';
      if (!/^[\w-]{11}$/.test(contentId)) continue;
      const metaVm =
        isObject(rawLockup.metadata) && isObject(rawLockup.metadata.lockupMetadataViewModel)
          ? rawLockup.metadata.lockupMetadataViewModel
          : null;
      const titleText = metaVm ? readText(metaVm.title) : '';
      rescued.push({
        videoId: contentId,
        title: { simpleText: titleText || contentId },
      });
    }
    renderers = rescued;
  }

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
    const title = readText(raw.title) || readText(raw.headline) || videoId;
    const bylineNode = raw.shortBylineText ?? raw.longBylineText ?? raw.ownerText;
    const channelName = readText(bylineNode);
    let channelId: string | undefined;
    let channelUrl: string | undefined;
    if (isObject(bylineNode) && Array.isArray(bylineNode.runs)) {
      const firstRun = bylineNode.runs[0];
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
        thumbnailUrl = last.url.startsWith('//') ? `https:${last.url}` : last.url;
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

/**
 * 指定された再生リストに含まれる動画一覧を取得する
 * （/playlist → /youtubei/v1/browse → /watch?list= の3段階フォールバック）
 */
export async function fetchPlaylistVideos(playlistId: string): Promise<PlaylistVideoItem[]> {
  const normalizedId = normalizePlaylistId(playlistId.trim());
  const isOfficialChart =
    normalizedId.startsWith('OLAK5uy_') ||
    normalizedId.startsWith('RDCLAK5uy_') ||
    normalizedId.startsWith('PL4fGSI1pDJn');

  // 1. /playlist?list=... HTML から抽出
  try {
    const response = await fetch(`/playlist?list=${encodeURIComponent(normalizedId)}`, {
      credentials: 'include',
      cache: 'no-store',
    });
    if (response.ok) {
      const html = await response.text();
      const initialData = extractYtInitialData(html);
      if (initialData) {
        const items = extractVideosFromInitialData(initialData, normalizedId);
        if (items.length > 0) return items;
      }
    }
  } catch {
    // 次のフォールバックへ
  }

  // 2. /youtubei/v1/browse JSON API から抽出
  try {
    const browseRes = await fetch('/youtubei/v1/browse', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        context: {
          client: {
            clientName: 'WEB',
            clientVersion: '2.20250501.00.00',
            hl: 'ja',
            gl: 'JP',
          },
        },
        browseId: normalizedId.startsWith('VL') ? normalizedId : `VL${normalizedId}`,
      }),
    });
    if (browseRes.ok) {
      const json = (await browseRes.json()) as unknown;
      const items = extractVideosFromInitialData(json, normalizedId);
      if (items.length > 0) return items;
    }
  } catch {
    // 次のフォールバックへ
  }

  // 3. /playlist や /browse で空だった場合は /watch?list=... のパネル内動画から抽出（LL/WL/公式チャート等）
  const isSystemOrChart = isOfficialChart || normalizedId === 'LL' || normalizedId === 'WL';
  if (!isSystemOrChart) {
    return [];
  }
  const watchRes = await fetch(`/watch?list=${encodeURIComponent(normalizedId)}`, {
    credentials: 'include',
    cache: 'no-store',
  });
  if (!watchRes.ok) {
    throw new Error(`動画一覧の取得に失敗しました (HTTP ${watchRes.status})`);
  }
  const watchHtml = await watchRes.text();
  const watchData = extractYtInitialData(watchHtml);
  if (!watchData) {
    throw new Error('動画一覧データの解析に失敗しました');
  }
  return extractVideosFromInitialData(watchData, normalizedId);
}
