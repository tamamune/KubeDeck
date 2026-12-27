/** YouTube Data API v3 急上昇音楽動画アイテム */
export interface TrendingMusicVideo {
  videoId: string;
  title: string;
  channelTitle: string;
}

interface YouTubeVideoItemResponse {
  id?: string;
  snippet?: {
    title?: string;
    channelTitle?: string;
  };
}

/**
 * YouTube Data API v3 から日本の急上昇動画（音楽カテゴリ: videoCategoryId=10）を全件取得する
 */
export async function fetchTrendingMusicVideos(apiKey: string): Promise<TrendingMusicVideo[]> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error(
      'YouTube Data API v3 キーが未設定です。再生リスト「音楽」の「急上昇設定」から入力してください。',
    );
  }

  const results: TrendingMusicVideo[] = [];
  const seen = new Set<string>();
  let pageToken = '';

  // 最大 10 ページ（最大 500 件）まで nextPageToken を辿って全件取得
  for (let page = 0; page < 10; page += 1) {
    const params = new URLSearchParams({
      part: 'snippet',
      chart: 'mostPopular',
      regionCode: 'JP',
      videoCategoryId: '10',
      maxResults: '50',
      key: trimmedKey,
    });
    if (pageToken) {
      params.set('pageToken', pageToken);
    }

    const res = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params.toString()}`, {
      method: 'GET',
      cache: 'no-store',
    });

    if (!res.ok) {
      let detail = '';
      try {
        const json = (await res.json()) as { error?: { message?: string } };
        if (typeof json.error?.message === 'string') {
          detail = ` (${json.error.message})`;
        }
      } catch {
        // JSON でない応答は無視
      }
      throw new Error(`YouTube 急上昇音楽の取得に失敗しました [HTTP ${res.status}]${detail}`);
    }

    const data = (await res.json()) as {
      items?: YouTubeVideoItemResponse[];
      nextPageToken?: string;
    };

    for (const item of data.items ?? []) {
      const videoId = typeof item.id === 'string' ? item.id.trim() : '';
      if (!videoId || seen.has(videoId)) continue;
      seen.add(videoId);
      results.push({
        videoId,
        title: typeof item.snippet?.title === 'string' ? item.snippet.title.trim() : videoId,
        channelTitle:
          typeof item.snippet?.channelTitle === 'string' ? item.snippet.channelTitle.trim() : '',
      });
    }

    pageToken = typeof data.nextPageToken === 'string' ? data.nextPageToken : '';
    if (!pageToken) break;
  }

  return results;
}
