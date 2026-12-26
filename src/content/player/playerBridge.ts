import {
  PlayerBridgeAction,
  PlayerBridgeRequest,
  PlayerBridgeResponse,
  PlayerCaptionState,
  PlayerCommentItem,
  PlayerVideoMeta,
} from './types';

let requestCounter = 0;
const inFlightComments = new Map<string, Promise<PlayerCommentItem[]>>();
let cachedCommentsVideoId = '';
let cachedCommentsItems: PlayerCommentItem[] = [];

/**
 * MAIN ワールドのプレイヤーブリッジが初期化完了するまで待機する
 */
function waitForMainBridgeReady(maxWaitMs = 3000): Promise<boolean> {
  if (document.documentElement.dataset.ytcPlayerMainReady === 'true') {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    let done = false;
    const finish = (ready: boolean): void => {
      if (done) return;
      done = true;
      window.clearTimeout(timer);
      window.clearInterval(poll);
      window.removeEventListener('message', onReady);
      resolve(ready);
    };

    const onReady = (event: MessageEvent): void => {
      if (event.source !== window) return;
      const msg = event.data as { source?: string; type?: string } | null;
      if (msg?.source === 'kubedeck-player-main' && msg.type === 'ready') {
        finish(true);
      }
    };

    const poll = window.setInterval(() => {
      if (document.documentElement.dataset.ytcPlayerMainReady === 'true') {
        finish(true);
      }
    }, 50);

    const timer = window.setTimeout(() => {
      finish(document.documentElement.dataset.ytcPlayerMainReady === 'true');
    }, maxWaitMs);

    window.addEventListener('message', onReady);
  });
}

/**
 * MAIN ワールドのプレイヤーブリッジへリクエストを送信して結果を受け取る
 */
function callMainBridge<T>(
  action: PlayerBridgeAction,
  timeoutMs = 1500,
  extra?: Partial<Pick<PlayerBridgeRequest, 'videoId' | 'quality' | 'languageCode' | 'autoTranslate'>>,
): Promise<T | null> {
  return waitForMainBridgeReady().then((ready) => {
    if (!ready) return null;
    return new Promise((resolve) => {
      const requestId = `kbp_${Date.now()}_${++requestCounter}`;
      let done = false;

      const timer = window.setTimeout(() => {
        if (done) return;
        done = true;
        window.removeEventListener('message', onMessage);
        resolve(null);
      }, timeoutMs);

      const onMessage = (event: MessageEvent): void => {
        if (event.source !== window) return;
        const msg = event.data as Partial<PlayerBridgeResponse> | null;
        if (!msg || msg.source !== 'kubedeck-player-main' || msg.requestId !== requestId) {
          return;
        }
        if (done) return;
        done = true;
        window.clearTimeout(timer);
        window.removeEventListener('message', onMessage);
        resolve(msg.ok ? (msg.data as T) : null);
      };

      window.addEventListener('message', onMessage);

      const payload: PlayerBridgeRequest = {
        source: 'kubedeck-player-cs',
        requestId,
        action,
        ...(extra ?? {}),
      };
      window.postMessage(payload, '*');
    });
  });
}

export function fetchVideoMetaFromMain(): Promise<PlayerVideoMeta | null> {
  return callMainBridge<PlayerVideoMeta>('getVideoMeta');
}

export function getCaptionStateFromMain(): Promise<PlayerCaptionState | null> {
  return callMainBridge<PlayerCaptionState>('getCaptionState');
}

export function setSubtitlesOffInMain(): Promise<PlayerCaptionState | null> {
  return callMainBridge<PlayerCaptionState>('setSubtitlesOff');
}

export function setSubtitlesJapaneseInMain(): Promise<PlayerCaptionState | null> {
  return callMainBridge<PlayerCaptionState>('setSubtitlesJapanese', 3500);
}

export function toggleSubtitlesInMain(): Promise<PlayerCaptionState | null> {
  return callMainBridge<PlayerCaptionState>('toggleSubtitles', 3500);
}

export function setSubtitlesLanguageInMain(
  languageCode: string,
  autoTranslate: boolean,
): Promise<PlayerCaptionState | null> {
  return callMainBridge<PlayerCaptionState>('setSubtitlesLanguage', 3500, {
    languageCode,
    autoTranslate,
  });
}

export function setPlaybackQualityInMain(
  quality: string,
): Promise<{ appliedQuality: string } | null> {
  return callMainBridge<{ appliedQuality: string }>('setPlaybackQuality', 1500, { quality });
}

export function fetchCommentsFromMain(videoId: string): Promise<PlayerCommentItem[]> {
  if (!videoId) return Promise.resolve([]);
  if (cachedCommentsVideoId === videoId && cachedCommentsItems.length > 0) {
    return Promise.resolve(cachedCommentsItems);
  }
  const existing = inFlightComments.get(videoId);
  if (existing) {
    return existing;
  }

  const promise = callMainBridge<PlayerCommentItem[]>('fetchComments', 6000, { videoId })
    .then((result) => {
      const items = Array.isArray(result) ? result : [];
      if (items.length > 0) {
        cachedCommentsVideoId = videoId;
        cachedCommentsItems = items;
      }
      return items;
    })
    .finally(() => {
      inFlightComments.delete(videoId);
    });

  inFlightComments.set(videoId, promise);
  return promise;
}
