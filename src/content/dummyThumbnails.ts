const DUMMY_THUMB_SELECTORS = [
  'ytd-thumbnail img',
  'yt-thumbnail-view-model img',
  'yt-collection-thumbnail-view-model img',
  'yt-lockup-view-model yt-image img',
  'ytd-playlist-thumbnail img',
  'ytd-moving-thumbnail-renderer img',
  'ytm-shorts-lockup-view-model img',
  'ytm-shorts-lockup-view-model-v2 img',
  '.ytc-supplement-short img',
  '#ytc-custom-page .ytc-pl-thumb img',
  '#ytc-sub-weekly-view .ytc-sw-thumb img',
].join(', ');

const AVATAR_EXCLUDE_SELECTORS =
  '#avatar, yt-avatar-shape, #author-thumbnail, .ytc-account-subs-avatar';

const DUMMY_PALETTES: ReadonlyArray<{ bg1: string; bg2: string; accent: string }> = [
  { bg1: '#1e293b', bg2: '#0f172a', accent: '#60a5fa' },
  { bg1: '#1f2937', bg2: '#111827', accent: '#34d399' },
  { bg1: '#27272a', bg2: '#18181b', accent: '#f59e0b' },
  { bg1: '#2e1065', bg2: '#1e1b4b', accent: '#a78bfa' },
  { bg1: '#3f1d2e', bg2: '#1f1218', accent: '#f472b6' },
  { bg1: '#164e63', bg2: '#083344', accent: '#22d3ee' },
];

const svgCache = new Map<string, string>();

let dummyEnabled = false;
let attrObserver: MutationObserver | null = null;
let loadCaptureHandler: ((e: Event) => void) | null = null;
let scrollHandler: (() => void) | null = null;
let scrollRafId: number | null = null;

/**
 * 文字列から決定的なハッシュ値を計算する
 */
function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

/**
 * ダミーサムネイル用の SVG データ URI を生成してキャッシュする
 */
function getDummySvgDataUri(isShort: boolean, paletteIndex: number): string {
  const safeIdx = paletteIndex % DUMMY_PALETTES.length;
  const cacheKey = `${isShort ? 'short' : 'video'}_${safeIdx}`;
  const cached = svgCache.get(cacheKey);
  if (cached) return cached;

  const { bg1, bg2, accent } = DUMMY_PALETTES[safeIdx];
  const width = isShort ? 360 : 640;
  const height = isShort ? 640 : 360;
  const cx = width / 2;
  const cy = height / 2 - 14;
  const r = isShort ? 44 : 42;
  const labelY = cy + r + (isShort ? 44 : 38);
  const subLabelY = labelY + 26;

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">`,
    `<defs><linearGradient id="g" x1="0%" y1="0%" x2="100%" y2="100%">`,
    `<stop offset="0%" stop-color="${bg1}"/>`,
    `<stop offset="100%" stop-color="${bg2}"/>`,
    `</linearGradient></defs>`,
    `<rect width="${width}" height="${height}" fill="url(#g)"/>`,
    `<rect x="16" y="16" width="${width - 32}" height="${height - 32}" rx="14" fill="none" stroke="${accent}" stroke-opacity="0.28" stroke-width="2" stroke-dasharray="8 8"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${accent}" fill-opacity="0.18" stroke="${accent}" stroke-opacity="0.65" stroke-width="2"/>`,
    `<polygon points="${cx - 10},${cy - 14} ${cx - 10},${cy + 14} ${cx + 16},${cy}" fill="${accent}"/>`,
    `<text x="${cx}" y="${labelY}" text-anchor="middle" fill="#f1f5f9" font-family="Arial,sans-serif" font-size="${isShort ? 28 : 26}" font-weight="700" letter-spacing="4">DUMMY</text>`,
    `<text x="${cx}" y="${subLabelY}" text-anchor="middle" fill="#94a3b8" font-family="Arial,sans-serif" font-size="16" font-weight="600">${isShort ? 'SHORTS THUMBNAIL' : 'VIDEO THUMBNAIL'}</text>`,
    `</svg>`,
  ].join('');

  const uri = `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
  svgCache.set(cacheKey, uri);
  return uri;
}

/**
 * 対象 img がショート動画サムネイルかどうかを判定する
 */
function isShortThumbnail(img: HTMLImageElement): boolean {
  if (
    img.closest(
      'ytm-shorts-lockup-view-model, ytm-shorts-lockup-view-model-v2, .ytc-supplement-short',
    )
  ) {
    return true;
  }
  const rect = img.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 && rect.height > rect.width * 1.15;
}

/**
 * 対象ノードが差し替え対象のサムネイル img 要素かを判定する
 */
function isTargetThumbnailImage(node: Node | null): node is HTMLImageElement {
  if (!(node instanceof HTMLImageElement)) return false;
  if (node.closest(AVATAR_EXCLUDE_SELECTORS)) return false;
  if (node.matches(DUMMY_THUMB_SELECTORS)) return true;

  const src = node.getAttribute('src') ?? '';
  return src.includes('ytimg.com');
}

/**
 * 個別のサムネイル img をダミー SVG データ URI に差し替える
 */
function replaceImageWithDummy(img: HTMLImageElement, fallbackSeed: string): void {
  if (img.closest(AVATAR_EXCLUDE_SELECTORS)) return;

  const currentSrc = img.getAttribute('src') ?? '';
  if (currentSrc.startsWith('data:image/svg+xml') && img.dataset.ytcDummyApplied === 'true') {
    return;
  }

  // 元画像を記録（YouTube が遅延読み込みで src を書き換えた場合も最新値を保持する）
  if (!currentSrc.startsWith('data:image/svg+xml')) {
    img.dataset.ytcOrigSrc = currentSrc;
  }
  const currentSrcset = img.getAttribute('srcset');
  if (currentSrcset) {
    img.dataset.ytcOrigSrcset = currentSrcset;
    img.removeAttribute('srcset');
  }

  const seedSource = img.dataset.ytcOrigSrc || fallbackSeed;
  const paletteIndex = hashString(seedSource);
  img.src = getDummySvgDataUri(isShortThumbnail(img), paletteIndex);
  img.dataset.ytcDummyApplied = 'true';
}

/**
 * 画面内のすべての対象サムネイルを走査してダミー画像へ差し替える
 */
function sweepAllThumbnails(): void {
  if (!dummyEnabled) return;
  const images = document.querySelectorAll<HTMLImageElement>(DUMMY_THUMB_SELECTORS);
  images.forEach((img, index) => {
    replaceImageWithDummy(img, String(index));
  });

  // セレクタ外の ytimg.com サムネイル（アバター除外）も取りこぼさない
  document.querySelectorAll<HTMLImageElement>('img[src*="ytimg.com"]').forEach((img, index) => {
    if (!img.closest(AVATAR_EXCLUDE_SELECTORS)) {
      replaceImageWithDummy(img, `ytimg_${index}`);
    }
  });
}

/**
 * ダミー表示 ON 中に遅延読み込み・スクロールを監視するウォッチャーを開始する
 */
function startDummyWatchers(): void {
  if (!attrObserver) {
    attrObserver = new MutationObserver((mutations) => {
      if (!dummyEnabled) return;
      for (const mutation of mutations) {
        if (mutation.type === 'attributes') {
          if (isTargetThumbnailImage(mutation.target)) {
            replaceImageWithDummy(mutation.target, mutation.target.alt || 'attr');
          }
          continue;
        }
        if (mutation.type === 'childList') {
          for (const node of mutation.addedNodes) {
            if (isTargetThumbnailImage(node)) {
              replaceImageWithDummy(node, node.alt || 'added');
            } else if (node instanceof Element) {
              node.querySelectorAll<HTMLImageElement>(DUMMY_THUMB_SELECTORS).forEach((img, i) => {
                replaceImageWithDummy(img, `child_${i}`);
              });
              node.querySelectorAll<HTMLImageElement>('img[src*="ytimg.com"]').forEach((img, i) => {
                if (!img.closest(AVATAR_EXCLUDE_SELECTORS)) {
                  replaceImageWithDummy(img, `child_ytimg_${i}`);
                }
              });
            }
          }
        }
      }
    });

    if (document.body) {
      attrObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['src', 'srcset'],
      });
    }
  }

  if (!loadCaptureHandler) {
    loadCaptureHandler = (e: Event) => {
      if (!dummyEnabled) return;
      const target = e.target as Node | null;
      if (isTargetThumbnailImage(target)) {
        replaceImageWithDummy(target, target.alt || 'load');
      }
    };
    document.addEventListener('load', loadCaptureHandler, true);
  }

  if (!scrollHandler) {
    scrollHandler = () => {
      if (!dummyEnabled || scrollRafId !== null) return;
      scrollRafId = requestAnimationFrame(() => {
        scrollRafId = null;
        sweepAllThumbnails();
      });
    };
    window.addEventListener('scroll', scrollHandler, { passive: true });
  }
}

/**
 * 監視ウォッチャーをすべて解除する（OFF 時の負荷ゼロ）
 */
function stopDummyWatchers(): void {
  if (attrObserver) {
    attrObserver.disconnect();
    attrObserver = null;
  }
  if (loadCaptureHandler) {
    document.removeEventListener('load', loadCaptureHandler, true);
    loadCaptureHandler = null;
  }
  if (scrollHandler) {
    window.removeEventListener('scroll', scrollHandler);
    scrollHandler = null;
  }
  if (scrollRafId !== null) {
    cancelAnimationFrame(scrollRafId);
    scrollRafId = null;
  }
}

/**
 * ダミーサムネイル表示（テスト機能）を YouTube 画面に適用／解除する
 */
export function applyDummyThumbnails(enabled: boolean): void {
  dummyEnabled = enabled;
  document.documentElement.dataset.ytcDummyThumbnails = enabled ? 'true' : 'false';

  if (!enabled) {
    stopDummyWatchers();
    document
      .querySelectorAll<HTMLImageElement>('img[data-ytc-dummy-applied="true"]')
      .forEach((img) => {
        if ('ytcOrigSrc' in img.dataset) {
          img.src = img.dataset.ytcOrigSrc ?? '';
          delete img.dataset.ytcOrigSrc;
        }
        if ('ytcOrigSrcset' in img.dataset) {
          const origSrcset = img.dataset.ytcOrigSrcset;
          if (origSrcset) {
            img.setAttribute('srcset', origSrcset);
          }
          delete img.dataset.ytcOrigSrcset;
        }
        delete img.dataset.ytcDummyApplied;
      });
    return;
  }

  startDummyWatchers();
  sweepAllThumbnails();
}
