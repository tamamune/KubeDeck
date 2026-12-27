import type { MusicPlaylist, MusicTrack } from '../../shared/musicPlayerTypes';

const YOUTUBE_API_BASE = 'https://www.googleapis.com/youtube/v3';

interface YouTubeThumbnailItem {
  url?: string;
}

interface YouTubeThumbnails {
  maxres?: YouTubeThumbnailItem;
  standard?: YouTubeThumbnailItem;
  high?: YouTubeThumbnailItem;
  medium?: YouTubeThumbnailItem;
  default?: YouTubeThumbnailItem;
}

interface YouTubePlaylistItemResponse {
  id?: string;
  snippet?: {
    title?: string;
    description?: string;
    thumbnails?: YouTubeThumbnails;
  };
  contentDetails?: {
    itemCount?: number;
  };
}

interface YouTubePlaylistTrackResponse {
  snippet?: {
    title?: string;
    videoOwnerChannelTitle?: string;
    channelTitle?: string;
    thumbnails?: YouTubeThumbnails;
    resourceId?: {
      videoId?: string;
    };
  };
  contentDetails?: {
    videoId?: string;
  };
}

/**
 * YouTube サムネイル群から最も高画質な URL を選択する
 */
function pickBestThumbnail(thumbnails?: YouTubeThumbnails, fallbackVideoId?: string): string {
  const url =
    thumbnails?.maxres?.url ||
    thumbnails?.standard?.url ||
    thumbnails?.high?.url ||
    thumbnails?.medium?.url ||
    thumbnails?.default?.url ||
    '';
  if (url) return url;
  if (fallbackVideoId) {
    return `https://i.ytimg.com/vi/${encodeURIComponent(fallbackVideoId)}/hqdefault.jpg`;
  }
  return '';
}

/**
 * YouTube Data API エラーを日本語メッセージに整形する
 */
async function buildYouTubeApiError(res: Response, actionLabel: string): Promise<Error> {
  let detail = '';
  try {
    const json = (await res.json()) as { error?: { message?: string } };
    if (typeof json.error?.message === 'string') {
      detail = ` (${json.error.message})`;
    }
  } catch {
    // JSON でない応答は無視する
  }
  if (res.status === 401) {
    return new Error(`認証の有効期限が切れています。再ログインしてください。${detail}`);
  }
  if (res.status === 403) {
    return new Error(
      `YouTube Data API へのアクセスが拒否されました。Google Cloud で YouTube Data API v3 が有効か確認してください。${detail}`,
    );
  }
  return new Error(`${actionLabel}に失敗しました [HTTP ${res.status}]${detail}`);
}

/**
 * ログイン中ユーザーの YouTube 再生リスト一覧を取得する（最大 200 件）
 */
export async function fetchMyPlaylists(accessToken: string): Promise<MusicPlaylist[]> {
  const playlists: MusicPlaylist[] = [];
  let pageToken = '';

  for (let page = 0; page < 4; page += 1) {
    const params = new URLSearchParams({
      part: 'snippet,contentDetails',
      mine: 'true',
      maxResults: '50',
    });
    if (pageToken) {
      params.set('pageToken', pageToken);
    }

    const res = await fetch(`${YOUTUBE_API_BASE}/playlists?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      throw await buildYouTubeApiError(res, '再生リストの取得');
    }

    const data = (await res.json()) as {
      items?: YouTubePlaylistItemResponse[];
      nextPageToken?: string;
    };

    for (const item of data.items ?? []) {
      const id = typeof item.id === 'string' ? item.id.trim() : '';
      const title = typeof item.snippet?.title === 'string' ? item.snippet.title.trim() : '';
      if (!id || !title) continue;

      playlists.push({
        id,
        title,
        thumbnailUrl: pickBestThumbnail(item.snippet?.thumbnails),
        itemCount:
          typeof item.contentDetails?.itemCount === 'number' ? item.contentDetails.itemCount : 0,
        description:
          typeof item.snippet?.description === 'string' ? item.snippet.description.trim() : undefined,
      });
    }

    pageToken = typeof data.nextPageToken === 'string' ? data.nextPageToken : '';
    if (!pageToken) break;
  }

  return playlists;
}

/**
 * 指定した YouTube 再生リスト内の楽曲一覧を取得する（最大 300 件）
 */
export async function fetchPlaylistTracks(
  accessToken: string,
  playlistId: string,
): Promise<MusicTrack[]> {
  const tracks: MusicTrack[] = [];
  const seenIds = new Set<string>();
  let pageToken = '';

  for (let page = 0; page < 6; page += 1) {
    const params = new URLSearchParams({
      part: 'snippet,contentDetails',
      playlistId,
      maxResults: '50',
    });
    if (pageToken) {
      params.set('pageToken', pageToken);
    }

    const res = await fetch(`${YOUTUBE_API_BASE}/playlistItems?${params.toString()}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      throw await buildYouTubeApiError(res, '再生リスト内の曲取得');
    }

    const data = (await res.json()) as {
      items?: YouTubePlaylistTrackResponse[];
      nextPageToken?: string;
    };

    for (const item of data.items ?? []) {
      const snippet = item.snippet;
      const videoId =
        item.contentDetails?.videoId?.trim() || snippet?.resourceId?.videoId?.trim() || '';
      const title = snippet?.title?.trim() || '';

      // 削除済み・非公開・ID欠損の動画は再生対象から除外する
      if (
        !videoId ||
        !title ||
        title === 'Private video' ||
        title === 'Deleted video' ||
        seenIds.has(videoId)
      ) {
        continue;
      }
      seenIds.add(videoId);

      const channelTitle =
        snippet?.videoOwnerChannelTitle?.trim() || snippet?.channelTitle?.trim() || '不明なチャンネル';

      tracks.push({
        videoId,
        title,
        channelTitle,
        thumbnailUrl: pickBestThumbnail(snippet?.thumbnails, videoId),
        playlistId,
      });
    }

    pageToken = typeof data.nextPageToken === 'string' ? data.nextPageToken : '';
    if (!pageToken) break;
  }

  return tracks;
}
