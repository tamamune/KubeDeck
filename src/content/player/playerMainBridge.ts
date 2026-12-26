import { fetchVideoCommentsInMain } from './commentFetcherMain';
import {
  formatSecondsToTime,
  parseTimeTextToSeconds,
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
  getVideoData?: () => { video_id?: string; title?: string; author?: string };
  getPlayerResponse?: () => Record<string, unknown> | undefined;
  getDuration?: () => number;
  getAudioTrack?: () => { id?: string; captionTrack?: { languageCode?: string } } | undefined;
  getOption?: (module: string, option: string) => unknown;
  setOption?: (module: string, option: string, value: unknown) => void;
  loadModule?: (module: string) => void;
  unloadModule?: (module: string) => void;
  getPlaybackQuality?: () => string;
  getAvailableQualityLevels?: () => string[];
  setPlaybackQualityRange?: (min: string, max?: string) => void;
  setPlaybackQuality?: (quality: string) => void;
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

const INVALID_LANG_CODES = new Set(['und', 'zxx', 'mul', 'def', 'unk', 'mis']);

/**
 * 言語コードを正規化する（例: "ja-JP" -> "ja"）
 * 非言語コードや不正な形式は空文字を返す
 */
function normalizeLangCode(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) return '';
  const code = trimmed.split(/[-_.]/)[0];
  if (!/^[a-z]{2,3}$/.test(code) || INVALID_LANG_CODES.has(code)) {
    return '';
  }
  return code;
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
      const normalized = normalizeLangCode(audioTrack.id);
      if (normalized) return normalized;
    }
    if (audioTrack?.captionTrack?.languageCode) {
      const normalized = normalizeLangCode(audioTrack.captionTrack.languageCode);
      if (normalized) return normalized;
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
        const normalized = normalizeLangCode(track.languageCode);
        if (normalized) return normalized;
      }
    }
    // 1つだけ手動字幕がある場合はそれもヒントとして利用
    if (captionTracks.length === 1 && isObj(captionTracks[0]) && typeof captionTracks[0].languageCode === 'string') {
      const normalized = normalizeLangCode(captionTracks[0].languageCode);
      if (normalized) return normalized;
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
        const normalized = normalizeLangCode(fmt.audioTrack.id);
        if (normalized) return normalized;
      }
    }
  } catch {
    // 無視
  }

  return '';
}

interface WatchFlexyElement extends HTMLElement {
  __data?: { data?: unknown };
  data?: unknown;
}

interface YtAppElement extends HTMLElement {
  __data?: { data?: { response?: unknown } };
  data?: { response?: unknown };
}

/**
 * データツリー内の動画IDが対象 videoId と一致するか確認する
 */
function matchesVideoId(data: unknown, videoId: string): boolean {
  if (!isObj(data)) return false;
  const currentEndpoint = isObj(data.currentVideoEndpoint) ? data.currentVideoEndpoint : null;
  const watchEndpoint =
    currentEndpoint && isObj(currentEndpoint.watchEndpoint) ? currentEndpoint.watchEndpoint : null;
  return typeof watchEndpoint?.videoId === 'string' && watchEndpoint.videoId === videoId;
}

/**
 * 単一のデータツリーから動画チャプター一覧を抽出する
 */
function extractChaptersFromSource(root: unknown, targetVideoId: string): PlayerTimestampItem[] {
  if (!isObj(root)) return [];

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

  // multiMarkersPlayerBarRenderer.markersMap を playerOverlays 配下のみから探索（関連動画の誤混入を防止）
  if (isObj(root.playerOverlays)) {
    const markersMaps = findObjectsByKey(root.playerOverlays, 'markersMap');
    for (const mapVal of markersMaps) {
      if (!Array.isArray(mapVal)) continue;
      for (const entry of mapVal) {
        if (!isObj(entry)) continue;
        const key = typeof entry.key === 'string' ? entry.key : '';
        if (
          key !== 'DESCRIPTION_CHAPTERS' &&
          key !== 'AUTO_CHAPTERS' &&
          !key.includes('CHAPTER')
        ) {
          continue;
        }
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
  }

  // フォールバック: engagementPanels 配下のみの macroMarkersListItemRenderer から抽出
  if (Array.isArray(root.engagementPanels)) {
    const macroItems = findObjectsByKey(root.engagementPanels, 'macroMarkersListItemRenderer');
    for (const item of macroItems) {
      if (!isObj(item)) continue;
      const title = readText(item.title);
      if (!title) continue;

      let seconds: number | null = null;
      const onTap = isObj(item.onTap) ? item.onTap : null;
      const watchEndpoint = onTap && isObj(onTap.watchEndpoint) ? onTap.watchEndpoint : null;
      if (
        typeof watchEndpoint?.videoId === 'string' &&
        watchEndpoint.videoId &&
        targetVideoId &&
        watchEndpoint.videoId !== targetVideoId
      ) {
        continue;
      }
      if (typeof watchEndpoint?.startTimeSeconds === 'number') {
        seconds = watchEndpoint.startTimeSeconds;
      } else {
        const timeDesc = readText(item.timeDescription);
        if (timeDesc) {
          seconds = parseTimeTextToSeconds(timeDesc);
        }
      }
      if (seconds !== null) {
        addChapter(seconds, title);
      }
    }
    if (chapters.length > 0) {
      chapters.sort((a, b) => a.seconds - b.seconds);
      return chapters;
    }
  }

  return chapters;
}

/**
 * ytd-watch-flexy / ytInitialData / ytd-app から動画チャプター一覧を抽出する
 */
function extractChaptersFromData(targetVideoId: string): PlayerTimestampItem[] {
  const candidates: unknown[] = [];

  // 優先1: SPA 遷移後にも更新される ytd-watch-flexy
  const watchFlexy = document.querySelector('ytd-watch-flexy') as WatchFlexyElement | null;
  const flexyData = watchFlexy?.__data?.data ?? watchFlexy?.data;
  if (flexyData) candidates.push(flexyData);

  // 優先2: 初期ロード時の window.ytInitialData
  const win = window as unknown as { ytInitialData?: unknown };
  if (win.ytInitialData) candidates.push(win.ytInitialData);

  // 優先3: ytd-app のレスポンスデータ
  const ytApp = document.querySelector('ytd-app') as YtAppElement | null;
  const appResponse = ytApp?.__data?.data?.response ?? ytApp?.data?.response;
  if (appResponse) candidates.push(appResponse);

  for (const data of candidates) {
    if (targetVideoId && !matchesVideoId(data, targetVideoId)) {
      continue;
    }
    const found = extractChaptersFromSource(data, targetVideoId);
    if (found.length > 0) {
      return found;
    }
  }

  return [];
}

/**
 * 現在の動画メタ情報を取得する
 */
function handleGetVideoMeta(): PlayerVideoMeta {
  const player = getPlayer();
  const win = window as unknown as { ytInitialPlayerResponse?: Record<string, unknown> };
  const videoData = player?.getVideoData?.();
  const urlVideoId = new URLSearchParams(location.search).get('v') ?? '';

  const playerResp = player?.getPlayerResponse?.();
  const initialResp = win.ytInitialPlayerResponse;
  const getRespVideoId = (resp: Record<string, unknown> | undefined): string => {
    const details = isObj(resp?.videoDetails) ? resp?.videoDetails : null;
    return typeof details?.videoId === 'string' ? details.videoId : '';
  };

  // URL の videoId と一致する playerResponse を優先採用する
  let playerResponse: Record<string, unknown> | undefined;
  if (urlVideoId && getRespVideoId(playerResp) === urlVideoId) {
    playerResponse = playerResp;
  } else if (urlVideoId && getRespVideoId(initialResp) === urlVideoId) {
    playerResponse = initialResp;
  } else {
    playerResponse = playerResp ?? initialResp;
  }

  const videoDetails = isObj(playerResponse?.videoDetails) ? playerResponse?.videoDetails : null;

  const videoId =
    videoData?.video_id ??
    (typeof videoDetails?.videoId === 'string' ? videoDetails.videoId : '') ??
    urlVideoId;

  const title =
    videoData?.title?.trim() ||
    (typeof videoDetails?.title === 'string' ? videoDetails.title.trim() : '') ||
    document.title.replace(/\s*-\s*YouTube\s*$/, '').trim();

  const shortDescription =
    typeof videoDetails?.shortDescription === 'string' ? videoDetails.shortDescription : '';

  const duration =
    typeof player?.getDuration === 'function'
      ? Number(player.getDuration() || 0)
      : Number(videoDetails?.lengthSeconds || 0);

  const audioLang = detectAudioLanguage(player, playerResponse);
  const chapters = extractChaptersFromData(videoId);
  const isAdPlaying = Boolean(
    player &&
      (player.classList.contains('ad-showing') || player.classList.contains('ad-interrupting')),
  );

  const channelId =
    typeof videoDetails?.channelId === 'string' ? videoDetails.channelId.trim() : '';
  const channelTitle =
    (typeof videoDetails?.author === 'string' ? videoDetails.author.trim() : '') ||
    (typeof videoData?.author === 'string' ? videoData.author.trim() : '');

  let currentQuality = '';
  let availableQualities: string[] = [];
  try {
    currentQuality = player?.getPlaybackQuality?.() ?? '';
    const rawLevels = player?.getAvailableQualityLevels?.();
    if (Array.isArray(rawLevels)) {
      availableQualities = rawLevels.filter((q): q is string => typeof q === 'string' && q.length > 0);
    }
  } catch {
    // 無視
  }

  return {
    videoId,
    title,
    shortDescription,
    duration: Number.isFinite(duration) ? duration : 0,
    audioLang,
    chapters,
    isAdPlaying,
    channelId,
    channelTitle,
    currentQuality,
    availableQualities,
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

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function getCaptionTracksFromPlayerResponse(player: YtMoviePlayerElement): YtCaptionTrack[] {
  const win = window as unknown as { ytInitialPlayerResponse?: Record<string, unknown> };
  const candidates: Array<Record<string, unknown> | undefined> = [
    player.getPlayerResponse?.(),
    win.ytInitialPlayerResponse,
  ];
  for (const resp of candidates) {
    const captions = isObj(resp?.captions) ? resp?.captions : null;
    const renderer =
      captions && isObj(captions.playerCaptionsTracklistRenderer)
        ? captions.playerCaptionsTracklistRenderer
        : null;
    const rawTracks = renderer && Array.isArray(renderer.captionTracks) ? renderer.captionTracks : [];
    if (rawTracks.length > 0) {
      return rawTracks.filter((t): t is YtCaptionTrack => isObj(t));
    }
  }
  return [];
}

/**
 * captions モジュールをロードして字幕トラック一覧を取得できるまで待機する
 */
async function waitForCaptionTracklist(
  player: YtMoviePlayerElement,
  maxWaitMs = 1200,
): Promise<YtCaptionTrack[]> {
  try {
    player.loadModule?.('captions');
  } catch {
    // 無視
  }

  const deadline = Date.now() + maxWaitMs;
  while (Date.now() <= deadline) {
    try {
      const rawList = player.getOption?.('captions', 'tracklist');
      if (Array.isArray(rawList) && rawList.length > 0) {
        return rawList as YtCaptionTrack[];
      }
    } catch {
      // 無視
    }
    if (Date.now() + 100 > deadline) break;
    await delay(100);
  }

  return getCaptionTracksFromPlayerResponse(player);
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
  } catch {
    // 無視
  }
  return handleGetCaptionState();
}

/**
 * 指定トラックを字幕として適用し、200ms 後に反映確認・必要時のみ再適用する
 */
async function applyCaptionTrack(
  player: YtMoviePlayerElement,
  target: YtCaptionTrack,
  expectedLang: string,
  expectTranslated: boolean,
): Promise<PlayerCaptionState> {
  try {
    player.setOption?.('captions', 'track', target);
  } catch {
    // 無視
  }

  await delay(200);

  const btn = getSubtitlesButton();
  if (btn && !btn.disabled && btn.getAttribute('aria-pressed') !== 'true') {
    btn.click();
  }

  const current = handleGetCaptionState();
  const langMismatch = expectTranslated
    ? !current.isAutoTranslated
    : current.languageCode !== expectedLang && !current.isAutoTranslated;
  if (langMismatch) {
    try {
      player.setOption?.('captions', 'track', target);
    } catch {
      // 無視
    }
  }

  return handleGetCaptionState();
}

/**
 * 字幕をONにし、日本語字幕（なければ日本語自動翻訳）を選択する
 */
async function handleSetSubtitlesJapanese(): Promise<PlayerCaptionState> {
  return handleSetSubtitlesLanguage('ja', false);
}

/**
 * 指定言語（または自動翻訳）で字幕をONにする
 */
async function handleSetSubtitlesLanguage(
  languageCode: string,
  autoTranslate: boolean,
): Promise<PlayerCaptionState> {
  const player = getPlayer();
  if (!player) return handleGetCaptionState();

  const targetLang = normalizeLangCode(languageCode) || 'ja';

  try {
    player.loadModule?.('captions');
  } catch {
    // 無視
  }

  // setOption 後のクリックによる上書きを防ぐため、先に字幕ボタンを ON にする
  const btn = getSubtitlesButton();
  if (btn && !btn.disabled && btn.getAttribute('aria-pressed') !== 'true') {
    btn.click();
  }

  const tracklist = await waitForCaptionTracklist(player, 1200);
  if (tracklist.length === 0) {
    return handleGetCaptionState();
  }

  let target: YtCaptionTrack;
  let expectTranslated = false;

  if (autoTranslate) {
    const base = tracklist.find((t) => t.is_default) ?? tracklist[0];
    target = {
      ...base,
      translationLanguage: {
        languageCode: targetLang,
        languageName: targetLang === 'ja' ? '日本語' : targetLang,
      },
    };
    expectTranslated = true;
  } else {
    const manual = tracklist.find(
      (t) => normalizeLangCode(t.languageCode ?? '') === targetLang && t.kind !== 'asr',
    );
    const asr = tracklist.find(
      (t) => normalizeLangCode(t.languageCode ?? '') === targetLang && t.kind === 'asr',
    );
    if (manual || asr) {
      target = (manual ?? asr)!;
    } else {
      const base = tracklist.find((t) => t.is_default) ?? tracklist[0];
      target = {
        ...base,
        translationLanguage: {
          languageCode: targetLang,
          languageName: targetLang === 'ja' ? '日本語' : targetLang,
        },
      };
      expectTranslated = true;
    }
  }

  return applyCaptionTrack(player, target, targetLang, expectTranslated);
}

const QUALITY_ORDER = [
  'highres',
  'hd2160',
  'hd1440',
  'hd1080',
  'hd720',
  'large',
  'medium',
  'small',
  'tiny',
];

/**
 * 再生画質を設定する（利用不可の場合は近似画質へフォールバック）
 */
function handleSetPlaybackQuality(requested: string): { appliedQuality: string } {
  const player = getPlayer();
  if (!player) return { appliedQuality: '' };

  const target = requested.trim();
  if (!target || target === 'auto') {
    try {
      player.setPlaybackQualityRange?.('tiny', 'highres');
      player.setPlaybackQuality?.('auto');
    } catch {
      // 無視
    }
    return { appliedQuality: 'auto' };
  }

  let levels: string[] = [];
  try {
    const raw = player.getAvailableQualityLevels?.();
    if (Array.isArray(raw)) {
      levels = raw.filter((q): q is string => typeof q === 'string' && q !== 'auto');
    }
  } catch {
    // 無視
  }

  let resolved = target;
  if (levels.length > 0 && !levels.includes(target)) {
    const reqIdx = QUALITY_ORDER.indexOf(target);
    if (reqIdx >= 0) {
      // 希望以下の最も高い画質を優先し、なければ最上位の低画質を選ぶ
      const lower = QUALITY_ORDER.slice(reqIdx + 1).find((q) => levels.includes(q));
      const higher = [...QUALITY_ORDER.slice(0, reqIdx)].reverse().find((q) => levels.includes(q));
      resolved = lower ?? higher ?? levels[0];
    } else {
      resolved = levels[0];
    }
  }

  try {
    player.setPlaybackQualityRange?.(resolved, resolved);
    player.setPlaybackQuality?.(resolved);
  } catch {
    // 無視
  }
  return { appliedQuality: resolved };
}

/**
 * 字幕ON/OFFを切り替える
 */
async function handleToggleSubtitles(): Promise<PlayerCaptionState> {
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

    if (msg.action === 'fetchComments') {
      const targetVideoId =
        typeof msg.videoId === 'string' && msg.videoId
          ? msg.videoId
          : (getPlayer()?.getVideoData?.()?.video_id ?? '');
      void Promise.resolve(fetchVideoCommentsInMain(targetVideoId))
        .then((data) => {
          const response: PlayerBridgeResponse = {
            source: 'kubedeck-player-main',
            requestId: msg.requestId!,
            ok: true,
            data,
          };
          window.postMessage(response, '*');
        })
        .catch((err) => {
          const response: PlayerBridgeResponse = {
            source: 'kubedeck-player-main',
            requestId: msg.requestId!,
            ok: false,
            error: err instanceof Error ? err.message : 'コメント取得に失敗しました。',
          };
          window.postMessage(response, '*');
        });
      return;
    }

    if (
      msg.action === 'setSubtitlesJapanese' ||
      msg.action === 'setSubtitlesLanguage' ||
      msg.action === 'toggleSubtitles'
    ) {
      const promise =
        msg.action === 'setSubtitlesJapanese'
          ? handleSetSubtitlesJapanese()
          : msg.action === 'setSubtitlesLanguage'
            ? handleSetSubtitlesLanguage(
                typeof msg.languageCode === 'string' ? msg.languageCode : 'ja',
                Boolean(msg.autoTranslate),
              )
            : handleToggleSubtitles();
      void Promise.resolve(promise)
        .then((data) => {
          const response: PlayerBridgeResponse = {
            source: 'kubedeck-player-main',
            requestId: msg.requestId!,
            ok: true,
            data,
          };
          window.postMessage(response, '*');
        })
        .catch((err) => {
          const response: PlayerBridgeResponse = {
            source: 'kubedeck-player-main',
            requestId: msg.requestId!,
            ok: false,
            error: err instanceof Error ? err.message : '字幕操作に失敗しました。',
          };
          window.postMessage(response, '*');
        });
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
        case 'setPlaybackQuality':
          data = handleSetPlaybackQuality(typeof msg.quality === 'string' ? msg.quality : 'auto');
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

  // Content Script へ MAIN ワールドブリッジの初期化完了を通知
  document.documentElement.dataset.ytcPlayerMainReady = 'true';
  window.postMessage({ source: 'kubedeck-player-main', type: 'ready' }, '*');
}
