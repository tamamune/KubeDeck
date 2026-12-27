const YT_ORIGIN = 'https://www.youtube.com';
const INNERTUBE_BASE = `${YT_ORIGIN}/youtubei/v1`;

const INNERTUBE_CONTEXT = {
  client: {
    clientName: 'WEB',
    clientVersion: '2.20250501.00.00',
    hl: 'ja',
    gl: 'JP',
  },
};

/**
 * SHA-1 ハッシュを小文字 16 進文字列で返す
 */
async function sha1Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest('SHA-1', bytes);
  const arr = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < arr.length; i += 1) {
    hex += arr[i].toString(16).padStart(2, '0');
  }
  return hex;
}

/**
 * chrome.cookies から SAPISID（なければ __Secure-3PAPISID）を取得し SAPISIDHASH ヘッダーを生成する
 */
async function buildSapisidAuthHeader(): Promise<string> {
  let sapisid = '';
  try {
    const c1 = await chrome.cookies.get({ url: YT_ORIGIN, name: 'SAPISID' });
    sapisid = c1?.value?.trim() || '';
    if (!sapisid) {
      const c2 = await chrome.cookies.get({ url: YT_ORIGIN, name: '__Secure-3PAPISID' });
      sapisid = c2?.value?.trim() || '';
    }
  } catch (err) {
    throw new Error(
      err instanceof Error ? `YouTube Cookie 取得に失敗しました: ${err.message}` : 'YouTube Cookie 取得に失敗しました。',
    );
  }

  if (!sapisid) {
    throw new Error('YouTube にログインしていません（SAPISID Cookie が見つかりません）。');
  }

  const sec = Math.floor(Date.now() / 1000);
  const hash = await sha1Hex(`${sec} ${sapisid} ${YT_ORIGIN}`);
  return `SAPISIDHASH ${sec}_${hash}`;
}

/**
 * YouTube 内部 API（youtubei/v1）へ認証付き POST を行う
 */
async function youtubeiPost<T = Record<string, unknown>>(
  endpoint: string,
  body: Record<string, unknown>,
): Promise<T> {
  const authHeader = await buildSapisidAuthHeader();
  const res = await fetch(`${INNERTUBE_BASE}/${endpoint}`, {
    method: 'POST',
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
      Origin: YT_ORIGIN,
      'X-Origin': YT_ORIGIN,
    },
    body: JSON.stringify({
      context: INNERTUBE_CONTEXT,
      ...body,
    }),
  });

  if (!res.ok) {
    throw new Error(`YouTube 内部 API (${endpoint}) がエラーを返しました [HTTP ${res.status}]`);
  }

  return (await res.json()) as T;
}

/**
 * JSON ツリーから playlistVideoRenderer の videoId と継続トークンを抽出する
 */
function extractIdsAndContinuation(root: unknown): {
  videoIds: string[];
  continuation: string | null;
} {
  const videoIds: string[] = [];
  let continuation: string | null = null;
  const stack: unknown[] = [root];

  while (stack.length > 0) {
    const cur = stack.pop();
    if (!cur || typeof cur !== 'object') continue;
    if (Array.isArray(cur)) {
      for (let i = cur.length - 1; i >= 0; i -= 1) {
        stack.push(cur[i]);
      }
      continue;
    }

    const obj = cur as Record<string, unknown>;
    if (obj.playlistVideoRenderer && typeof obj.playlistVideoRenderer === 'object') {
      const pvr = obj.playlistVideoRenderer as Record<string, unknown>;
      if (typeof pvr.videoId === 'string' && pvr.videoId.trim()) {
        videoIds.push(pvr.videoId.trim());
      }
    }

    if (!continuation) {
      const contCmd = obj.continuationCommand as Record<string, unknown> | undefined;
      if (contCmd && typeof contCmd.token === 'string' && contCmd.token.trim()) {
        continuation = contCmd.token.trim();
      }
      const nextCont = obj.nextContinuationData as Record<string, unknown> | undefined;
      if (nextCont && typeof nextCont.continuation === 'string' && nextCont.continuation.trim()) {
        continuation = nextCont.continuation.trim();
      }
    }

    const values = Object.values(obj);
    for (let i = values.length - 1; i >= 0; i -= 1) {
      stack.push(values[i]);
    }
  }

  return { videoIds, continuation };
}

/**
 * YouTube 内部 API クライアント（仕様書 §8 準拠）
 */
export const YTA = {
  /**
   * 再生リスト内の全動画 ID を継続トークンで取得する
   */
  async playlistIds(playlistId: string, limit = 2000): Promise<string[]> {
    const cleanId = playlistId.trim();
    if (!cleanId) return [];
    const browseId = cleanId.startsWith('VL') ? cleanId : `VL${cleanId}`;

    const seen = new Set<string>();
    const result: string[] = [];
    let continuation: string | null = null;

    for (let page = 0; page < 40; page += 1) {
      const data = await youtubeiPost<Record<string, unknown>>(
        'browse',
        continuation ? { continuation } : { browseId },
      );
      const extracted = extractIdsAndContinuation(data);
      for (const id of extracted.videoIds) {
        if (!seen.has(id)) {
          seen.add(id);
          result.push(id);
          if (result.length >= limit) return result;
        }
      }
      continuation = extracted.continuation;
      if (!continuation || extracted.videoIds.length === 0) break;
    }

    return result;
  },

  /**
   * 再生リストへ動画を重複スキップ付きで追加する
   */
  async addVideo(playlistId: string, videoId: string): Promise<void> {
    await youtubeiPost('browse/edit_playlist', {
      playlistId: playlistId.trim(),
      actions: [
        {
          action: 'ACTION_ADD_VIDEO',
          addedVideoId: videoId.trim(),
          dedupeOption: 'DEDUPE_OPTION_SKIP',
        },
      ],
    });
  },

  /**
   * 再生リストから指定 videoId の動画を削除する
   */
  async removeVideo(playlistId: string, videoId: string): Promise<void> {
    await youtubeiPost('browse/edit_playlist', {
      playlistId: playlistId.trim(),
      actions: [
        {
          action: 'ACTION_REMOVE_VIDEO_BY_VIDEO_ID',
          removedVideoId: videoId.trim(),
        },
      ],
    });
  },

  /**
   * 再生リストから複数 videoId の動画を一括削除する
   */
  async removeVideosBatch(playlistId: string, videoIds: string[]): Promise<void> {
    const actions = videoIds
      .map((id) => id.trim())
      .filter(Boolean)
      .map((removedVideoId) => ({
        action: 'ACTION_REMOVE_VIDEO_BY_VIDEO_ID',
        removedVideoId,
      }));
    if (actions.length === 0) return;

    await youtubeiPost('browse/edit_playlist', {
      playlistId: playlistId.trim(),
      actions,
    });
  },
};
