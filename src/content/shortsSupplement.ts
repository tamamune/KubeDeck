export interface ShortVideoItem {
  videoId: string;
  title: string;
  viewsText: string;
  thumbnailUrl: string;
}

export interface DonorShelfInfo {
  section: HTMLElement;
  container: HTMLElement;
  items: HTMLElement[];
}

let cachedInitialShorts: ShortVideoItem[] | null = null;

/** 移植した純正カードの元の親とセクションを記録する */
const movedItemOrigins = new WeakMap<
  HTMLElement,
  { parent: HTMLElement; section: HTMLElement }
>();

/**
 * 要素からショート動画IDを抽出する
 */
export function getShortVideoId(el: Element): string | null {
  const link = el.querySelector<HTMLAnchorElement>('a[href*="/shorts/"]');
  const match = link?.getAttribute('href')?.match(/\/shorts\/([A-Za-z0-9_-]+)/);
  return match?.[1] ?? null;
}

/**
 * ytInitialData 文字列から JSON オブジェクト文字列を安全に切り出す
 */
function extractJsonObject(text: string, markerIndex: number): string | null {
  const start = text.indexOf('{', markerIndex);
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escape = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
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
        return text.slice(start, i + 1);
      }
    }
  }
  return null;
}

/**
 * accessibilityText から再生回数部分を抽出する
 */
function extractViewsFromAccessibility(text: string): string {
  const match = text.match(/([\d.,]+[万億千KkMmBb]?\s*回視聴|[\d.,]+[KkMmBb]?\s*views?)/i);
  return match?.[1]?.trim() ?? '';
}

/**
 * 再帰的にオブジェクトを走査し、ショート動画アイテムを収集する
 */
function collectFromObject(
  node: unknown,
  seen: Set<string>,
  out: ShortVideoItem[],
): void {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) {
    for (const item of node) {
      collectFromObject(item, seen, out);
    }
    return;
  }

  const obj = node as Record<string, unknown>;

  // 新型: shortsLockupViewModel
  if (obj.shortsLockupViewModel && typeof obj.shortsLockupViewModel === 'object') {
    const vm = obj.shortsLockupViewModel as Record<string, unknown>;
    const onTap = vm.onTap as Record<string, unknown> | undefined;
    const cmd = onTap?.innertubeCommand as Record<string, unknown> | undefined;
    const endpoint = cmd?.reelWatchEndpoint as Record<string, unknown> | undefined;
    let videoId = typeof endpoint?.videoId === 'string' ? endpoint.videoId : '';
    if (!videoId && typeof vm.entityId === 'string') {
      videoId = vm.entityId.replace(/^shorts-shelf-item-/, '');
    }

    if (videoId && !seen.has(videoId)) {
      seen.add(videoId);
      const overlay = vm.overlayMetadata as Record<string, unknown> | undefined;
      const primary = overlay?.primaryText as Record<string, unknown> | undefined;
      const secondary = overlay?.secondaryText as Record<string, unknown> | undefined;
      const thumbObj = vm.thumbnail as Record<string, unknown> | undefined;
      const sources = Array.isArray(thumbObj?.sources)
        ? (thumbObj.sources as Array<Record<string, unknown>>)
        : [];
      const firstThumb = typeof sources[0]?.url === 'string' ? sources[0].url : '';
      const accessibilityText =
        typeof vm.accessibilityText === 'string' ? vm.accessibilityText : '';

      const title =
        (typeof primary?.content === 'string' ? primary.content : '') ||
        accessibilityText ||
        'ショート動画';
      const viewsText =
        (typeof secondary?.content === 'string' ? secondary.content : '') ||
        extractViewsFromAccessibility(accessibilityText);
      const thumbnailUrl = firstThumb || `https://i.ytimg.com/vi/${videoId}/oar2.jpg`;

      out.push({ videoId, title, viewsText, thumbnailUrl });
    }
  }

  // 従来型: reelItemRenderer
  if (obj.reelItemRenderer && typeof obj.reelItemRenderer === 'object') {
    const reel = obj.reelItemRenderer as Record<string, unknown>;
    const videoId = typeof reel.videoId === 'string' ? reel.videoId : '';
    if (videoId && !seen.has(videoId)) {
      seen.add(videoId);
      const headline = reel.headline as Record<string, unknown> | undefined;
      const viewCount = reel.viewCountText as Record<string, unknown> | undefined;
      const thumb = reel.thumbnail as Record<string, unknown> | undefined;
      const thumbs = Array.isArray(thumb?.thumbnails)
        ? (thumb.thumbnails as Array<Record<string, unknown>>)
        : [];
      const firstThumb = typeof thumbs[0]?.url === 'string' ? thumbs[0].url : '';

      const title =
        (typeof headline?.simpleText === 'string' ? headline.simpleText : '') || 'ショート動画';
      const viewsText =
        typeof viewCount?.simpleText === 'string' ? viewCount.simpleText : '';
      const thumbnailUrl = firstThumb || `https://i.ytimg.com/vi/${videoId}/oar2.jpg`;

      out.push({ videoId, title, viewsText, thumbnailUrl });
    }
  }

  for (const val of Object.values(obj)) {
    if (val && typeof val === 'object') {
      collectFromObject(val, seen, out);
    }
  }
}

/**
 * ページ内 <script> の ytInitialData からショート動画候補を抽出する（キャッシュ付き）
 */
export function extractShortsFromInitialData(): ShortVideoItem[] {
  if (cachedInitialShorts !== null) {
    return cachedInitialShorts;
  }

  const results: ShortVideoItem[] = [];
  const seen = new Set<string>();

  try {
    const scripts = document.querySelectorAll('script');
    for (const script of scripts) {
      const text = script.textContent ?? '';
      if (!text.includes('ytInitialData')) continue;

      const idx = text.indexOf('ytInitialData');
      const eqIdx = text.indexOf('=', idx);
      if (eqIdx === -1) continue;

      const jsonStr = extractJsonObject(text, eqIdx);
      if (!jsonStr) continue;

      const parsed = JSON.parse(jsonStr) as unknown;
      collectFromObject(parsed, seen, results);
      if (results.length > 0) break;
    }
  } catch {
    // パース失敗時は空配列のままフォールバックする
  }

  if (results.length > 0) {
    cachedInitialShorts = results;
  }
  return results;
}

/**
 * ページ内の別ショート棚から本物の純正ショートカードを移植して不足分を埋める
 */
export function moveNativeShortsToFill(
  targetContainer: HTMLElement,
  donorShelves: DonorShelfInfo[],
  needed: number,
  usedIds: Set<string>,
): number {
  let movedCount = 0;

  for (const donor of donorShelves) {
    if (movedCount >= needed) break;
    if (donor.container === targetContainer) continue;

    for (const item of donor.items) {
      if (movedCount >= needed) break;
      if (item.parentElement !== donor.container) continue;
      if (item.dataset.ytcMovedShort === 'true') continue;
      if (item.classList.contains('ytc-supplement-short')) continue;

      const videoId = getShortVideoId(item);
      if (videoId && usedIds.has(videoId)) continue;
      if (videoId) usedIds.add(videoId);

      if (!movedItemOrigins.has(item)) {
        movedItemOrigins.set(item, {
          parent: donor.container,
          section: donor.section,
        });
      }

      if (item.hasAttribute('hidden')) {
        item.dataset.ytcHadHidden = 'true';
        item.removeAttribute('hidden');
      }
      item.dataset.ytcMovedShort = 'true';
      item.dataset.ytcShortsShow = 'true';
      delete item.dataset.ytcShortsHide;

      targetContainer.appendChild(item);
      movedCount++;
    }

    // 移動元の棚に純正アイテムが残っていなければ空棚として一時非表示にする
    const remaining = Array.from(donor.container.children).filter(
      (el) =>
        !el.classList.contains('ytc-supplement-short') &&
        el.querySelector('a[href*="/shorts/"]') !== null,
    );
    if (remaining.length === 0) {
      donor.section.dataset.ytcEmptyDonorShelf = 'true';
    }
  }

  return movedCount;
}

/**
 * 移植した純正ショートカードが keepCount を超えている場合、末尾の超過分だけ元の棚へ返却する
 */
export function restoreExcessMovedShorts(
  targetContainer: HTMLElement,
  keepCount: number,
): void {
  const movedItems = Array.from(
    targetContainer.querySelectorAll<HTMLElement>(':scope > [data-ytc-moved-short="true"]'),
  );
  if (movedItems.length <= keepCount) return;

  const excess = movedItems.slice(keepCount);
  for (const item of excess) {
    const origin = movedItemOrigins.get(item);
    delete item.dataset.ytcMovedShort;
    delete item.dataset.ytcShortsShow;
    delete item.dataset.ytcShortsHide;
    if (item.dataset.ytcHadHidden === 'true') {
      item.setAttribute('hidden', '');
      delete item.dataset.ytcHadHidden;
    }

    if (origin && origin.parent.isConnected) {
      origin.parent.appendChild(item);
      delete origin.section.dataset.ytcEmptyDonorShelf;
    }
    movedItemOrigins.delete(item);
  }
}

/**
 * 移植した純正ショートカードを元の棚へ返却する
 */
export function restoreMovedShorts(targetContainer?: HTMLElement): void {
  const scope: ParentNode = targetContainer ?? document;
  scope.querySelectorAll<HTMLElement>('[data-ytc-moved-short="true"]').forEach((item) => {
    const origin = movedItemOrigins.get(item);
    delete item.dataset.ytcMovedShort;
    delete item.dataset.ytcShortsShow;
    delete item.dataset.ytcShortsHide;
    if (item.dataset.ytcHadHidden === 'true') {
      item.setAttribute('hidden', '');
      delete item.dataset.ytcHadHidden;
    }

    if (origin && origin.parent.isConnected) {
      origin.parent.appendChild(item);
      delete origin.section.dataset.ytcEmptyDonorShelf;
    }
    movedItemOrigins.delete(item);
  });

  if (!targetContainer) {
    document
      .querySelectorAll<HTMLElement>('[data-ytc-empty-donor-shelf]')
      .forEach((section) => {
        delete section.dataset.ytcEmptyDonorShelf;
      });
  }
}

/**
 * YouTube純正ショートカードと見た目・操作感を合わせた補完カードを生成する
 */
export function createSupplementShortCard(item: ShortVideoItem): HTMLElement {
  const card = document.createElement('div');
  card.className = 'ytc-supplement-short';
  card.dataset.ytcShortsShow = 'true';
  card.dataset.ytcVideoId = item.videoId;

  const link = document.createElement('a');
  link.className = 'ytc-supplement-short-link';
  link.href = `/shorts/${item.videoId}`;

  const thumbWrap = document.createElement('div');
  thumbWrap.className = 'ytc-supplement-short-thumb';

  const img = document.createElement('img');
  img.loading = 'lazy';
  img.alt = item.title;
  img.src = item.thumbnailUrl;
  img.addEventListener(
    'error',
    () => {
      if (!img.dataset.ytcFallback) {
        img.dataset.ytcFallback = '1';
        img.src = `https://i.ytimg.com/vi/${item.videoId}/hqdefault.jpg`;
      }
    },
    { once: true },
  );
  thumbWrap.appendChild(img);

  const meta = document.createElement('div');
  meta.className = 'ytc-supplement-short-meta';

  const textCol = document.createElement('div');
  textCol.className = 'ytc-supplement-short-text';

  const titleEl = document.createElement('div');
  titleEl.className = 'ytc-supplement-short-title';
  titleEl.textContent = item.title;
  textCol.appendChild(titleEl);

  if (item.viewsText) {
    const viewsEl = document.createElement('div');
    viewsEl.className = 'ytc-supplement-short-views';
    viewsEl.textContent = item.viewsText;
    textCol.appendChild(viewsEl);
  }

  const menuBtn = document.createElement('button');
  menuBtn.type = 'button';
  menuBtn.className = 'ytc-supplement-short-menu';
  menuBtn.title = 'ショート動画のリンクをコピー';
  menuBtn.setAttribute('aria-label', 'ショート動画のリンクをコピー');
  menuBtn.innerHTML =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/></svg>';
  menuBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const url = `${location.origin}/shorts/${item.videoId}`;
    void navigator.clipboard?.writeText(url).then(() => {
      menuBtn.dataset.ytcCopied = 'true';
      window.setTimeout(() => {
        delete menuBtn.dataset.ytcCopied;
      }, 1500);
    });
  });

  meta.appendChild(textCol);
  meta.appendChild(menuBtn);

  link.appendChild(thumbWrap);
  link.appendChild(meta);
  card.appendChild(link);
  return card;
}

/**
 * SPA遷移時にキャッシュをリセットする
 */
export function resetShortsInitialDataCache(): void {
  cachedInitialShorts = null;
}
