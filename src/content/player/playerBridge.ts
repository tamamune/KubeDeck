import {
  PlayerBridgeAction,
  PlayerBridgeRequest,
  PlayerBridgeResponse,
  PlayerCaptionState,
  PlayerVideoMeta,
} from './types';

let requestCounter = 0;

/**
 * MAIN ワールドのプレイヤーブリッジへリクエストを送信して結果を受け取る
 */
function callMainBridge<T>(action: PlayerBridgeAction, timeoutMs = 1500): Promise<T | null> {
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
    };
    window.postMessage(payload, '*');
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
  return callMainBridge<PlayerCaptionState>('setSubtitlesJapanese');
}

export function toggleSubtitlesInMain(): Promise<PlayerCaptionState | null> {
  return callMainBridge<PlayerCaptionState>('toggleSubtitles');
}
