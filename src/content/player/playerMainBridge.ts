import {
  formatSecondsToTime,
  PlayerBridgeRequest,
  PlayerBridgeResponse,
  PlayerCaptionState,
  PlayerTimestampItem,
  PlayerVideoMeta,
} from './types';

interface YtCaptionTrack {
  languageCode?: string;
  languageName?: string;
  displayName?: string;
  kind?: string;
  is_default?: boolean;
  is_servable?: boolean;
  translationLanguage?: {
    languageCode: string;
    languageName: string;
  };
  [key: string]: unknown;
}

interface YtMoviePlayerElement extends HTMLElement {
  getVideoData?: () => { video_id?: string; title?: string };
  getPlayerResponse?: () => Record<string, unknown> | undefined;
  getDuration?: () => number;
  getAudioTrack?: () => { id?: string; captionTrack?: { languageCode?: string } } | undefined;
  getOption?: (module: string, option: string) => unknown;
  setOption?: (module: string, option: string, value: unknown) => void;
  loadModule?: (module: string) => void;
  unloadModule?: (module: string) => void;
}

type JsonObject = Record<string, unknown>;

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

function findObjectsByKey(root: unknown, targetKey: string): unknown[] {
  const results: unknown[] = [];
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
    if (targetKey in obj && obj[targetKey] !== undefined) {
      results.push(obj[targetKey]);
    }
    const values = Object.values(obj);
    for (let i = values.length - 1; i >= 0; i--) {
      const val = values[i];
      if (val && typeof val === 'object') {
        stack.push(val);
      }
    }
  }
  return results;
}

function getPlayer(): YtMoviePlayerElement | null {
  return document.getElementById('movie_player') as YtMoviePlayerElement | null;
}

/**
 * 言語コードを正規化する（例: "ja-JP" -> "ja"）
 */
function normalizeLangCode(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return '';
  return trimmed.split(/[-_]/)[0];
}

/**
 * 音声トラックまたは字幕メタ情報から動画の音声言語コードを推定する
 */
function detectAudioLanguage(
  player: YtMoviePlayerElement | null,
  playerResponse: Record<string, unknown> | undefined,
): string {
  try {
    const audioTrack = player?.getAudioTrack?.();
    if (audioTrack && typeof audioTrack.id === 'string') {
      const match = audioTrack.id.match(/^([a-zA-Z]{2,3})(?:[-_.]|$)/);
      if (match) return normalizeLangCode(match[1]);
    }
    if (audioTrack?.captionTrack?.languageCode) {
      return normalizeLangCode(audioTrack.captionTrack.languageCode);
    }
  } catch {
    // 無視してフォールバック
  }

  // playerResponse.captions の自動生成（ASR）字幕言語は元音声言語と一致することが多い
  try {
    const captions = isObj(playerResponse?.captions) ? playerResponse?.captions : null;
    const renderer =
      captions && isObj(captions.playerCaptionsTracklistRenderer)
        ? captions.playerCaptionsTracklistRenderer
        : null;
    const captionTracks = renderer && Array.isArray(renderer.captionTracks) ? renderer.captionTracks : [];
    for (const track of captionTracks) {
      if (isObj(track) && track.kind === 'asr' && typeof track.languageCode === 'string') {
        return normalizeLangCode(track.languageCode);
      }
    }
    // 1つだけ手動字幕がある場合はそれもヒントとして利用
    if (captionTracks.length === 1 && isObj(captionTracks[0]) && typeof captionTracks[0].languageCode === 'string') {
      return normalizeLangCode(captionTracks[0].languageCode);
    }
  } catch {
    // 無視
  }

  // streamingData.adaptiveFormats の audioTrack.id を確認
  try {
    const streaming = isObj(playerResponse?.streamingData) ? playerResponse?.streamingData : null;
    const formats = streaming && Array.isArray(streaming.adaptiveFormats) ? streaming.adaptiveFormats : [];
    for (const fmt of formats) {
      if (!isObj(fmt)) continue;
      if (isObj(fmt.audioTrack) && fmt.audioTrack.audioIsDefault && typeof fmt.audioTrack.id === 'string') {
        const m = fmt.audioTrack.id.match(/^([a-zA-Z]{2,3})(?:[-_.]|$)/);
        if (m) return normalizeLangCode(m[1]);
      }
    }
  } catch {
    // 無視
  }

  return '';
}

/**
 * ytInitialData から動画チャプター一覧を抽出する
 */
function extractChaptersFromData(): PlayerTimestampItem[] {
  const win = window as unknown as { ytInitialData?: unknown };
  const initialData = win.ytInitialData;
  if (!initialData) return [];

  const chapters: PlayerTimestampItem[] = [];
  const seen = new Set<string>();

  const addChapter = (seconds: number, title: string): void => {
    if (!Number.isFinite(seconds) || seconds < 0 || !title) return;
    const sec = Math.floor(seconds);
    const key = `${sec}:${title}`;
    if (seen.has(key)) return;
    seen.add(key);
    chapters.push({
      seconds: sec,
      timeText: formatSecondsToTime(sec),
      label: title,
      source: 'chapter',
    });
  };

  // multiMarkersPlayerBarRenderer.markersMap を優先探索
  const markersMaps = findObjectsByKey(initialData, 'markersMap');
  for (const mapVal of markersMaps) {
    if (!Array.isArray(mapVal)) continue;
    for (const entry of mapVal) {
      if (!isObj(entry)) continue;
      const key = typeof entry.key === 'string' ? entry.key : '';
      if (key !== 'DESCRIPTION_CHAPTERS' && key !== 'AUTO_CHAPTERS') continue;
      const value = isObj(entry.value) ? entry.value : null;
      const list = value && Array.isArray(value.chapters) ? value.chapters : [];
      for (const ch of list) {
        if (!isObj(ch)) continue;
        const renderer = isObj(ch.chapterRenderer) ? ch.chapterRenderer : ch;
        const title = readText(renderer.title);
        const startMs =
          typeof renderer.timeRangeStartMillis === 'number'
            ? renderer.timeRangeStartMillis
            : NaN;
        if (Number.isFinite(startMs) && title) {
          addChapter(startMs / 1000, title);
        }
      }
      if (chapters.length > 0) {
        chapters.sort((a, b) => a.seconds - b.seconds);
        return chapters;
      }
    }
  }

  return chapters;
}

/**
 * 現在の動画メタ情報を取得する
 */
function handleGetVideoMeta(): PlayerVideoMeta {
  const player = getPlayer();
  const win = window as unknown as { ytInitialPlayerResponse?: Record<string, unknown> };
  const videoData = player?.getVideoData?.();
  const playerResponse = player?.getPlayerResponse?.() ?? win.ytInitialPlayerResponse;
  const videoDetails = isObj(playerResponse?.videoDetails) ? playerResponse?.videoDetails : null;

  const videoId =
    videoData?.video_id ??
    (typeof videoDetails?.videoId === 'string' ? videoDetails.videoId : '') ??
    new URLSearchParams(location.search).get('v') ??
    '';

  const title =
    videoData?.title ??
    (typeof videoDetails?.title === 'string' ? videoDetails.title : '') ??
    '';

  const shortDescription =
    typeof videoDetails?.shortDescription === 'string' ? videoDetails.shortDescription : '';

  const duration =
    typeof player?.getDuration === 'function'
      ? Number(player.getDuration() || 0)
      : Number(videoDetails?.lengthSeconds || 0);

  const audioLang = detectAudioLanguage(player, playerResponse);
  const chapters = extractChaptersFromData();
  const isAdPlaying = Boolean(
    player &&
      (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting')),
  );

  return {
    videoId,
    title,
    shortDescription,
    duration: Number.isFinite(duration) ? duration : 0,
    audioLang,
    chapters,
    isAdPlaying,
  };
}

/**
 * 字幕ボタン要素を取得する
 */
function getSubtitlesButton(): HTMLButtonElement | null {
  return document.querySelector<HTMLButtonElement>('#movie_player .ytp-subtitles-button');
}

/**
 * 現在の字幕状態を取得する
 */
function handleGetCaptionState(): PlayerCaptionState {
  const player = getPlayer();
  const btn = getSubtitlesButton();
  const ariaPressed = btn?.getAttribute('aria-pressed') === 'true';
  let tracklist: YtCaptionTrack[] = [];
  let currentTrack: YtCaptionTrack | null = null;

  try {
    const rawList = player?.getOption?.('captions', 'tracklist');
    if (Array.isArray(rawList)) {
      tracklist = rawList as YtCaptionTrack[];
    }
    const rawTrack = player?.getOption?.('captions', 'track');
    if (isObj(rawTrack) && Object.keys(rawTrack).length > 0) {
      currentTrack = rawTrack as YtCaptionTrack;
    }
  } catch {
    // 無視
  }

  return {
    isOn: ariaPressed || Boolean(currentTrack?.languageCode),
    hasCaptions: tracklist.length > 0 || (btn !== null && !btn.disabled),
    languageCode: normalizeLangCode(currentTrack?.languageCode ?? ''),
    isAutoTranslated: Boolean(currentTrack?.translationLanguage?.languageCode),
  };
}

/**
 * 字幕をOFFにする
 */
function handleSetSubtitlesOff(): PlayerCaptionState {
  const player = getPlayer();
  const btn = getSubtitlesButton();
  if (btn && btn.getAttribute('aria-pressed') === 'true') {
    btn.click();
  }
  try {
    player?.setOption?.('captions', 'track', {});
    player?.unloadModule?.('captions');
  } catch {
    // 無視
  }
  return handleGetCaptionState();
}

/**
 * 字幕をONにし、日本語字幕（なければ日本語自動翻訳）を選択する
 */
function handleSetSubtitlesJapanese(): PlayerCaptionState {
  const player = getPlayer();
  if (!player) return handleGetCaptionState();

  try {
    player.loadModule?.('captions');
  } catch {
    // 無視
  }

  let tracklist: YtCaptionTrack[] = [];
  try {
    const rawList = player.getOption?.('captions', 'tracklist');
    if (Array.isArray(rawList)) {
      tracklist = rawList as YtCaptionTrack[];
    }
  } catch {
    // 無視
  }

  if (tracklist.length > 0) {
    // 1. 手動の日本語字幕を優先
    const manualJa = tracklist.find(
      (t) => normalizeLangCode(t.languageCode ?? '') === 'ja' && t.kind !== 'asr',
    );
    // 2. 自動生成の日本語字幕
    const asrJa = tracklist.find(
      (t) => normalizeLangCode(t.languageCode ?? '') === 'ja' && t.kind === 'asr',
    );

    if (manualJa || asrJa) {
      const target = manualJa ?? asrJa!;
      try {
        player.setOption?.('captions', 'track', target);
      } catch {
        // 無視
      }
    } else {
      // 3. デフォルト（または先頭）トラックを日本語自動翻訳で表示
      const base = tracklist.find((t) => t.is_default) ?? tracklist[0];
      const translatedTrack: YtCaptionTrack = {
        ...base,
        translationLanguage: {
          languageCode: 'ja',
          languageName: '日本語',
        },
      };
      try {
        player.setOption?.('captions', 'track', translatedTrack);
      } catch {
        // 無視
      }
    }
  }

  const btn = getSubtitlesButton();
  if (btn && btn.getAttribute('aria-pressed') !== 'true') {
    btn.click();
  }

  return handleGetCaptionState();
}

/**
 * 字幕ON/OFFを切り替える
 */
function handleToggleSubtitles(): PlayerCaptionState {
  const btn = getSubtitlesButton();
  if (btn) {
    btn.click();
    return handleGetCaptionState();
  }
  const current = handleGetCaptionState();
  if (current.isOn) {
    return handleSetSubtitlesOff();
  }
  return handleSetSubtitlesJapanese();
}

let initialized = false;

/**
 * MAIN ワールドで動作するプレイヤーブリッジを初期化する
 */
export function initPlayerMainBridge(): void {
  if (initialized) return;
  initialized = true;

  window.addEventListener('message', (event: MessageEvent) => {
    if (event.source !== window) return;
    const msg = event.data as Partial<PlayerBridgeRequest> | null;
    if (!msg || msg.source !== 'kubedeck-player-cs' || !msg.requestId || !msg.action) {
      return;
    }

    let response: PlayerBridgeResponse;
    try {
      let data: unknown;
      switch (msg.action) {
        case 'getVideoMeta':
          data = handleGetVideoMeta();
          break;
        case 'getCaptionState':
          data = handleGetCaptionState();
          break;
        case 'setSubtitlesOff':
          data = handleSetSubtitlesOff();
          break;
        case 'setSubtitlesJapanese':
          data = handleSetSubtitlesJapanese();
          break;
        case 'toggleSubtitles':
          data = handleToggleSubtitles();
          break;
        default:
          throw new Error(`未対応のブリッジアクション: ${String(msg.action)}`);
      }
      response = {
        source: 'kubedeck-player-main',
        requestId: msg.requestId,
        ok: true,
        data,
      };
    } catch (err) {
      response = {
        source: 'kubedeck-player-main',
        requestId: msg.requestId,
        ok: false,
        error: err instanceof Error ? err.message : 'プレイヤー操作に失敗しました。',
      };
    }

    window.postMessage(response, '*');
  });
}
