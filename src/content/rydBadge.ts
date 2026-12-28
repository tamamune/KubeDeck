/** 警告表示とする低評価率の閾値（%） */
export const RYD_WARN = 30;
/** キャッシュの有効期限（24時間） */
export const RYD_TTL = 86_400_000;
/** 最大同時リクエスト数 */
const RYD_MAX_CONCURRENCY = 3;
/** キャッシュ保持上限件数 */
const RYD_CACHE_MAX = 3000;
/** キャッシュ保存デバウンス（ms） */
const RYD_SAVE_DEBOUNCE_MS = 2000;
/** DOM 監視デバウンス（ms） */
const RYD_SCAN_DEBOUNCE_MS = 150;
/** 初回スキャン遅延（ms） */
const RYD_INITIAL_DELAY_MS = 500;
/** IntersectionObserver 余白 */
const RYD_ROOT_MARGIN = '200px';

/** localStorage キー：オン/オフ設定（"on" 既定 / "off"） */
export const RYD_SETTING_KEY = 'tf-ryd';
/** localStorage キー：推定値キャッシュ（ローカルのみ・同期対象外） */
const RYD_CACHE_KEY = 'tf-ryd-cache';

type RydCacheEntry = [rate: number, timestamp: number];
type RydCacheMap = Record<string, RydCacheEntry>;

const YT_CARD_SELECTORS = [
  'ytd-rich-item-renderer:not([is-slim-media])',
  'ytd-video-renderer',
  'ytd-compact-video-renderer',
  'ytd-grid-video-renderer',
  'ytd-playlist-video-renderer',
  'yt-lockup-view-model',
  '#ytc-sub-weekly-view .ytc-sw-card',
  '#ytc-sub-folder-feed-page .ytc-sff-card',
  '#ytc-custom-page .ytc-pl-card',
  '#main .c[data-v]',
].join(', ');

let rydOn = true;
let rydCache: RydCacheMap = {};
const rydQ: string[] = [];
const rydBusy = new Set<string>();
let rydSaveTimer: number | null = null;
let rydScanTimer: number | null = null;
let rydIO: IntersectionObserver | null = null;
let rydObserver: MutationObserver | null = null;
let rydInitialized = false;

/**
 * localStorage から設定とキャッシュを読み込む
 */
function loadRydState(): void {
  try {
    rydOn = localStorage.getItem(RYD_SETTING_KEY) !== 'off';
  } catch {
    rydOn = true;
  }

  try {
    const raw = localStorage.getItem(RYD_CACHE_KEY);
    if (!raw) {
      rydCache = {};
      return;
    }
    const parsed = JSON.parse(raw) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const next: RydCacheMap = {};
      for (const [id, entry] of Object.entries(parsed as Record<string, unknown>)) {
        if (
          Array.isArray(entry) &&
          entry.length >= 2 &&
          typeof entry[0] === 'number' &&
          typeof entry[1] === 'number'
        ) {
          next[id] = [entry[0], entry[1]];
        }
      }
      rydCache = next;
    }
  } catch {
    rydCache = {};
  }
}

/**
 * キャッシュを 2000ms デバウンスで保存する（取得時刻降順で先頭 3000 件のみ保持）
 */
function rydSave(): void {
  if (rydSaveTimer !== null) {
    window.clearTimeout(rydSaveTimer);
  }
  rydSaveTimer = window.setTimeout(() => {
    rydSaveTimer = null;
    try {
      const entries = Object.entries(rydCache);
      entries.sort((a, b) => b[1][1] - a[1][1]);
      const trimmed = entries.slice(0, RYD_CACHE_MAX);
      const nextObj: RydCacheMap = {};
      for (const [id, val] of trimmed) {
        nextObj[id] = val;
      }
      rydCache = nextObj;
      localStorage.setItem(RYD_CACHE_KEY, JSON.stringify(nextObj));
    } catch {
      // 容量超過・プライベートモード等は無視
    }
  }, RYD_SAVE_DEBOUNCE_MS);
}

/**
 * 現在の RYD 有効状態を返す
 */
export function isRydEnabled(): boolean {
  try {
    return localStorage.getItem(RYD_SETTING_KEY) !== 'off';
  } catch {
    return rydOn;
  }
}

/**
 * 低評価率に応じたバッジ HTML を生成する（仕様書準拠）
 */
function rydHtml(rate: number): string {
  const formatted = rate < 10 ? rate.toFixed(1) : String(Math.round(rate));
  if (rate >= RYD_WARN) {
    return `<span class="dl warn ytc-ryd-badge" title="低評価の割合(Return YouTube Dislike の推定) ・ 30%以上なので注意">⚠ 👎 ${formatted}%</span>`;
  }
  return `<span class="dl ytc-ryd-badge" title="低評価の割合(Return YouTube Dislike の推定)">👎 ${formatted}%</span>`;
}

/**
 * カード要素から videoId を抽出する
 */
function extractVideoId(card: HTMLElement): string | null {
  if (card.dataset.v) return card.dataset.v;
  if (card.dataset.ytcVideoId) return card.dataset.ytcVideoId;

  const shortLink = card.querySelector<HTMLAnchorElement>('a[href*="/shorts/"]');
  if (shortLink) {
    const match = (shortLink.getAttribute('href') ?? '').match(/\/shorts\/([A-Za-z0-9_-]{11})/);
    if (match) return match[1];
  }

  const link = card.querySelector<HTMLAnchorElement>('a[href*="/watch"]');
  if (!link) return null;
  try {
    const url = new URL(link.getAttribute('href') ?? '', location.origin);
    return url.searchParams.get('v');
  } catch {
    return null;
  }
}

/**
 * カード要素からサムネイル描画先要素（.th / ytd-thumbnail 等）を取得する
 */
function getThumbElement(card: HTMLElement): HTMLElement | null {
  if (card.matches('#main .c[data-v]')) {
    return card.querySelector<HTMLElement>(':scope > .th');
  }
  if (card.classList.contains('ytc-sw-card')) {
    return card.querySelector<HTMLElement>('.ytc-sw-thumb');
  }
  if (card.classList.contains('ytc-sff-card')) {
    return card.querySelector<HTMLElement>('.ytc-sff-thumb');
  }
  if (card.classList.contains('ytc-pl-card')) {
    return card.querySelector<HTMLElement>('.ytc-pl-thumb');
  }
  return (
    card.querySelector<HTMLElement>('ytd-thumbnail') ??
    card.querySelector<HTMLElement>('yt-thumbnail-view-model') ??
    card.querySelector<HTMLElement>('a.yt-lockup-view-model__content-image') ??
    card.querySelector<HTMLElement>('a.yt-lockup-view-model-wiz__content-image')
  );
}

/**
 * 指定サムネイル要素に低評価率バッジを描画（同一内容の場合は維持）する
 */
function rydPaint(th: HTMLElement, id: string): void {
  const existing = th.querySelector<HTMLElement>(':scope > .dl');

  if (!rydOn) {
    if (existing) existing.remove();
    return;
  }
  const cached = rydCache[id];
  if (!cached) {
    if (existing) existing.remove();
    return;
  }
  const rate = cached[0];
  if (rate < 0) {
    if (existing) existing.remove();
    return;
  }

  const formatted = rate < 10 ? rate.toFixed(1) : String(Math.round(rate));
  const isWarn = rate >= RYD_WARN;
  const expectedText = isWarn ? `⚠ 👎 ${formatted}%` : `👎 ${formatted}%`;
  if (
    existing &&
    existing.classList.contains('warn') === isWarn &&
    existing.textContent === expectedText
  ) {
    return;
  }

  if (existing) existing.remove();
  th.insertAdjacentHTML('beforeend', rydHtml(rate));
}

/**
 * 同一動画IDを持つ画面内の全カードにバッジを反映する
 */
function rydPaintId(id: string): void {
  if (!rydOn) return;
  const safeId = CSS.escape(id);
  document
    .querySelectorAll<HTMLElement>(`[data-ryd-vid="${safeId}"]`)
    .forEach((th) => rydPaint(th, id));
}

/**
 * Background 経由で Return YouTube Dislike API から低評価率を取得する
 */
async function rydFetch(id: string): Promise<number> {
  try {
    const res = (await chrome.runtime.sendMessage({
      type: 'KUBEDECK_RYD_FETCH',
      videoId: id,
    })) as { ok?: boolean; rate?: number } | undefined;
    if (res?.ok && typeof res.rate === 'number' && Number.isFinite(res.rate)) {
      return res.rate;
    }
    return -1;
  } catch {
    return -1;
  }
}

/**
 * キューから最大 3 並列で API 取得を実行する
 */
function rydPump(): void {
  while (rydOn && rydQ.length > 0 && rydBusy.size < RYD_MAX_CONCURRENCY) {
    const id = rydQ.shift();
    if (!id || rydBusy.has(id)) continue;

    rydBusy.add(id);
    void rydFetch(id)
      .then((rate) => {
        rydCache[id] = [rate, Date.now()];
        rydSave();
        rydPaintId(id);
      })
      .finally(() => {
        rydBusy.delete(id);
        rydPump();
      });
  }
}

/**
 * 対象要素を IntersectionObserver で監視開始する
 */
function ensureIntersectionObserver(): IntersectionObserver | null {
  if (typeof IntersectionObserver === 'undefined') return null;
  if (rydIO) return rydIO;

  rydIO = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const th = entry.target as HTMLElement;
        rydIO?.unobserve(th);

        if (!rydOn) continue;
        const id = th.dataset.rydVid ?? '';
        if (!id) continue;

        const cached = rydCache[id];
        if (cached && Date.now() - cached[1] < RYD_TTL) {
          rydPaint(th, id);
          continue;
        }

        if (!rydQ.includes(id) && !rydBusy.has(id)) {
          rydQ.push(id);
          rydPump();
        }
      }
    },
    { rootMargin: RYD_ROOT_MARGIN },
  );

  return rydIO;
}

/**
 * 画面内の動画カードをスキャンして低評価率バッジ監視に登録する
 */
export function rydScan(): void {
  if (!rydOn) return;
  const io = ensureIntersectionObserver();
  if (!io) return;

  const root = document.getElementById('main') ?? document.body;
  if (!root) return;

  const cards = root.querySelectorAll<HTMLElement>(YT_CARD_SELECTORS);
  cards.forEach((card) => {
    if (
      card.matches('yt-lockup-view-model') &&
      card.parentElement?.closest(
        'ytd-rich-item-renderer, ytd-video-renderer, ytd-compact-video-renderer, ytd-grid-video-renderer, ytd-playlist-video-renderer',
      )
    ) {
      return;
    }

    const th = getThumbElement(card);
    if (!th || th.dataset.ryd === '1') return;

    const id = extractVideoId(card);
    if (!id) return;

    th.dataset.ryd = '1';
    th.dataset.rydVid = id;

    // 有効期限内のキャッシュがある場合は IntersectionObserver を待たず即時描画する
    const cached = rydCache[id];
    if (cached && Date.now() - cached[1] < RYD_TTL) {
      rydPaint(th, id);
      return;
    }

    io.observe(th);
  });
}

/**
 * 全バッジ・監視属性を除去する（設定 OFF 時・再描画時）
 */
function clearAllRydBadges(): void {
  document.querySelectorAll('.th > .dl, .ytc-ryd-badge').forEach((el) => el.remove());
  document.querySelectorAll<HTMLElement>('[data-ryd]').forEach((el) => {
    delete el.dataset.ryd;
    delete el.dataset.rydVid;
    rydIO?.unobserve(el);
  });
}

/**
 * DOM 監視（MutationObserver）を開始する
 */
function startRydObserver(): void {
  if (rydObserver) return;
  const observeTarget = document.getElementById('main') ?? document.body;
  if (!observeTarget) return;

  rydObserver = new MutationObserver((mutations) => {
    if (!rydOn) return;
    const hasAdded = mutations.some((m) => m.addedNodes.length > 0);
    if (hasAdded) {
      scheduleRydScan();
    }
  });
  rydObserver.observe(observeTarget, { childList: true, subtree: true });
}

/**
 * DOM 監視（MutationObserver）と保留中タイマーを完全に停止する
 */
function stopRydObserver(): void {
  if (rydScanTimer !== null) {
    window.clearTimeout(rydScanTimer);
    rydScanTimer = null;
  }
  if (rydObserver) {
    rydObserver.disconnect();
    rydObserver = null;
  }
}

/**
 * RYD オン/オフ設定を更新し、監視状態と画面のバッジを再適用する
 */
export function setRydEnabled(enabled: boolean): void {
  rydOn = enabled;
  try {
    localStorage.setItem(RYD_SETTING_KEY, enabled ? 'on' : 'off');
  } catch {
    // 無視
  }
  clearAllRydBadges();
  if (rydOn) {
    startRydObserver();
    rydScan();
  } else {
    stopRydObserver();
  }
}

/**
 * 150ms デバウンス付きでスキャンをスケジュールする
 */
function scheduleRydScan(): void {
  if (!rydOn) return;
  if (rydScanTimer !== null) {
    window.clearTimeout(rydScanTimer);
  }
  rydScanTimer = window.setTimeout(() => {
    rydScanTimer = null;
    rydScan();
  }, RYD_SCAN_DEBOUNCE_MS);
}

/**
 * Return YouTube Dislike 低評価率バッジ機能を初期化する
 * OFF の場合は MutationObserver・初回スキャンを起動しない
 */
export function initRydBadges(): void {
  if (rydInitialized) return;
  rydInitialized = true;

  loadRydState();

  // 設定変更 UI（id="set-ryd"）の change イベントを監視
  document.addEventListener('change', (e) => {
    const target = e.target as HTMLSelectElement | HTMLInputElement | null;
    if (!target || target.id !== 'set-ryd') return;
    setRydEnabled(target.value !== 'off');
  });

  if (rydOn) {
    // 初回スキャン遅延（500ms）
    window.setTimeout(() => {
      if (rydOn) rydScan();
    }, RYD_INITIAL_DELAY_MS);
    startRydObserver();
  }

  window.addEventListener('yt-navigate-finish', () => {
    if (rydOn) scheduleRydScan();
  });
}
