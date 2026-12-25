import { ExtensionSettings } from '../shared/types';
import {
  extractVideoMeta,
  isShortsSectionElement,
  shouldHideVideoItem,
  sortVideoItems,
  VideoMetaInfo,
} from './feedFilter';
import {
  buildHomeSmartFolderContext,
  getEffectiveSmartFolders,
} from './smartFolders';
import { getCachedSubscribedChannelLookup } from './subscriptionsFetcher';
import {
  createSupplementShortCard,
  extractShortsFromInitialData,
  getShortVideoId,
  moveNativeShortsToFill,
  resetShortsInitialDataCache,
  restoreExcessMovedShorts,
  restoreMovedShorts,
} from './shortsSupplement';

/**
 * 要素の style.order を必要な場合のみ更新する
 */
function setOrderIfChanged(el: HTMLElement, value: string): void {
  if (el.style.order !== value) {
    el.style.order = value;
  }
}

/**
 * グリッドの実効列数を解決する（標準時は YouTube 側の CSS 変数または要素幅から自動判定）
 */
function resolveEffectiveGridColumns(
  contents: HTMLElement,
  explicitColumns: number,
  sampleVideo?: HTMLElement,
): number {
  if (explicitColumns > 0) {
    return explicitColumns;
  }

  const readColsVar = (el: Element | null): number => {
    if (!el) return 0;
    const raw = getComputedStyle(el).getPropertyValue('--ytd-rich-grid-items-per-row').trim();
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= 2 && parsed <= 12 ? parsed : 0;
  };

  const fromContents = readColsVar(contents);
  if (fromContents > 0) return fromContents;

  const fromGrid = readColsVar(contents.closest('ytd-rich-grid-renderer'));
  if (fromGrid > 0) return fromGrid;

  if (sampleVideo) {
    const contentsWidth = contents.getBoundingClientRect().width;
    const sampleStyle = getComputedStyle(sampleVideo);
    const marginX =
      (Number.parseFloat(sampleStyle.marginLeft) || 0) +
      (Number.parseFloat(sampleStyle.marginRight) || 0);
    const outerWidth = sampleVideo.getBoundingClientRect().width + marginX;
    if (contentsWidth > 0 && outerWidth > 0) {
      const estimated = Math.floor((contentsWidth + 8) / outerWidth);
      if (estimated >= 2 && estimated <= 12) {
        return estimated;
      }
    }
  }

  return 0;
}

/**
 * 通常動画とショート棚等のセクションの並び順（CSS order）およびフィルタ表示を調整する
 */
function rebalanceGridOrder(settings: ExtensionSettings): void {
  const { gridColumns, feedFilter } = settings;
  const root = document.documentElement;
  const subscribedLookup = getCachedSubscribedChannelLookup();

  const activeSmartFolder = feedFilter.activeSmartFolderId
    ? getEffectiveSmartFolders(settings).find(
        (f) => f.id === feedFilter.activeSmartFolderId && f.enabled,
      ) ?? null
    : null;
  const smartContext = activeSmartFolder
    ? buildHomeSmartFolderContext(activeSmartFolder, settings)
    : null;

  const contentsList = document.querySelectorAll<HTMLElement>(
    'ytd-rich-grid-renderer > #contents.ytd-rich-grid-renderer',
  );

  let anyReordered = false;

  contentsList.forEach((contents) => {
    const isHomeGrid = Boolean(contents.closest('ytd-browse[page-subtype="home"]'));
    const directChildren = Array.from(contents.children) as HTMLElement[];
    const items: HTMLElement[] = [];
    for (const child of directChildren) {
      const tag = child.tagName.toLowerCase();
      if (tag === 'ytd-rich-grid-row') {
        child
          .querySelectorAll<HTMLElement>(':scope > #contents > ytd-rich-item-renderer, :scope > ytd-rich-item-renderer')
          .forEach((item) => items.push(item));
      } else {
        items.push(child);
      }
    }

    // ホーム画面以外（チャンネルの動画・ショート・ライブタブ等）ではホーム用フィルタ・並び替えを適用しない
    if (!isHomeGrid) {
      for (const child of items) {
        delete child.dataset.ytcFilteredOut;
        setOrderIfChanged(child, '');
      }
      return;
    }

    const firstVideo = items.find(
      (child) => child.tagName.toLowerCase() === 'ytd-rich-item-renderer',
    );
    const effectiveColumns = resolveEffectiveGridColumns(contents, gridColumns, firstVideo);
    if (effectiveColumns >= 2) {
      root.style.setProperty('--ytc-effective-grid-columns', String(effectiveColumns));
    }

    const shouldReorder = effectiveColumns >= 2 || feedFilter.sortMode !== 'default';
    if (shouldReorder) {
      anyReordered = true;
    }

    const visibleVideos: Array<{ el: HTMLElement; meta: VideoMetaInfo; index: number }> = [];
    const sections: Array<{ el: HTMLElement; targetVideoOffset: number }> = [];
    const continuations: HTMLElement[] = [];
    const others: HTMLElement[] = [];

    for (const child of items) {
      const tag = child.tagName.toLowerCase();
      if (tag === 'ytd-rich-item-renderer') {
        const meta = extractVideoMeta(child);
        const hide = shouldHideVideoItem(meta, feedFilter, subscribedLookup, smartContext);
        if (hide) {
          child.dataset.ytcFilteredOut = 'true';
          setOrderIfChanged(child, '');
        } else {
          delete child.dataset.ytcFilteredOut;
          visibleVideos.push({ el: child, meta, index: visibleVideos.length });
        }
      } else if (tag === 'ytd-rich-section-renderer') {
        const hideShelf =
          (feedFilter.hideShortsShelf || Boolean(activeSmartFolder?.params.excludeShorts)) &&
          isShortsSectionElement(child);
        if (hideShelf) {
          child.dataset.ytcFilteredOut = 'true';
          setOrderIfChanged(child, '');
        } else {
          delete child.dataset.ytcFilteredOut;
          const aligned =
            effectiveColumns >= 2
              ? Math.ceil(visibleVideos.length / effectiveColumns) * effectiveColumns
              : visibleVideos.length;
          sections.push({ el: child, targetVideoOffset: aligned });
        }
      } else if (tag === 'ytd-continuation-item-renderer') {
        continuations.push(child);
      } else {
        others.push(child);
      }
    }

    if (!shouldReorder) {
      for (const child of items) {
        setOrderIfChanged(child, '');
      }
      return;
    }

    if (visibleVideos.length === 0) {
      return;
    }

    const orderedVideos = sortVideoItems(visibleVideos, feedFilter);
    let orderCounter = 1;
    let sectionIdx = 0;

    for (let i = 0; i < orderedVideos.length; i++) {
      // 並び替え時はショート棚などのセクションを動画一覧の後ろへ回す
      if (feedFilter.sortMode === 'default') {
        while (
          sectionIdx < sections.length &&
          sections[sectionIdx].targetVideoOffset <= i
        ) {
          setOrderIfChanged(sections[sectionIdx].el, String(orderCounter++));
          sectionIdx++;
        }
      }
      setOrderIfChanged(orderedVideos[i].el, String(orderCounter++));
    }

    while (sectionIdx < sections.length) {
      setOrderIfChanged(sections[sectionIdx].el, String(orderCounter++));
      sectionIdx++;
    }

    for (const other of others) {
      setOrderIfChanged(other, String(orderCounter++));
    }

    for (const cont of continuations) {
      setOrderIfChanged(cont, '999999');
    }
  });

  if (anyReordered) {
    root.dataset.ytcReordered = 'true';
  } else {
    delete root.dataset.ytcReordered;
  }
}

interface ShortsShelfInfo {
  section: HTMLElement;
  shelf: HTMLElement;
  container: HTMLElement;
  items: HTMLElement[];
  isExpanded: boolean;
  inSearch: boolean;
}

/**
 * 要素内のユニークな /shorts/<id> 動画リンク数を数える
 */
function countUniqueShortIds(el: Element): number {
  const ids = new Set<string>();
  el.querySelectorAll<HTMLAnchorElement>('a[href*="/shorts/"]').forEach((a) => {
    const match = a.getAttribute('href')?.match(/\/shorts\/([A-Za-z0-9_-]+)/);
    if (match?.[1]) {
      ids.add(match[1]);
    }
  });
  return ids.size;
}

/**
 * ボトムアップ方式でページ内のすべてのショート棚コンテナとアイテムを自動検出する
 */
function collectShortsShelves(): ShortsShelfInfo[] {
  if (location.pathname.startsWith('/shorts')) {
    return [];
  }

  const candidates = new Set<HTMLElement>();

  document
    .querySelectorAll<HTMLAnchorElement>('a[href*="/shorts/"]')
    .forEach((link) => {
      // 検索結果の個別動画カード（ytd-video-renderer）や左メニュー、通知パネル、ショート再生画面等は除外
      if (
        link.closest(
          'ytd-video-renderer, ytd-mini-guide-renderer, ytd-guide-renderer, ytd-multi-page-menu-renderer, ytd-notification-renderer, tp-yt-iron-dropdown, ytd-popup-container, #ytc-custom-page, ytd-shorts, ytd-reel-video-renderer, #shorts-container, #shorts-inner-container, ytd-browse[hidden]',
        )
      ) {
        return;
      }

      let cur: HTMLElement | null = link.parentElement;
      while (cur && cur !== document.body) {
        if (countUniqueShortIds(cur) >= 2) {
          candidates.add(cur);
          break;
        }
        cur = cur.parentElement;
      }
    });

  // 他の候補コンテナを内包する外側のコンテナは除外し、最も内側のコンテナのみ残す
  const innerContainers = Array.from(candidates).filter((c) => {
    for (const other of candidates) {
      if (other !== c && c.contains(other)) {
        return false;
      }
    }
    return true;
  });

  const results: ShortsShelfInfo[] = [];

  for (const container of innerContainers) {
    // 通常動画リンクを含む混在コンテナ（ニュースのトピックセクション等）はショート棚から除外する
    const hasRegularVideo = Array.from(container.children).some(
      (el) => el instanceof HTMLElement && el.querySelector('a[href*="/watch"]') !== null,
    );
    if (hasRegularVideo) continue;

    const items = Array.from(container.children).filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement &&
        !el.classList.contains('ytc-supplement-short') &&
        el.dataset.ytcMovedShort !== 'true' &&
        el.querySelector('a[href*="/shorts/"]') !== null,
    );
    if (items.length < 2) continue;

    const section =
      container.closest<HTMLElement>(
        'ytd-rich-section-renderer, ytd-reel-shelf-renderer, ytd-shelf-renderer, grid-shelf-view-model',
      ) ??
      container.parentElement ??
      container;
    const shelf =
      section.querySelector<HTMLElement>('ytd-rich-shelf-renderer, grid-shelf-view-model') ??
      section;
    const inSearch = section.closest('ytd-search') !== null;

    const hasShowLessBtn =
      section.querySelector(
        'button[aria-label*="一部を表示"], button[aria-label*="Show less"], button[aria-label*="折りたたむ"]',
      ) !== null;
    const hasShowMoreBtn =
      section.querySelector(
        'button[aria-label*="もっと見る"], button[aria-label*="すべて表示"], button[aria-label*="Show more"]',
      ) !== null;

    const isExpanded =
      shelf.hasAttribute('is-expanded') ||
      section.hasAttribute('is-expanded') ||
      hasShowLessBtn ||
      (inSearch && items.length > 5 && !hasShowMoreBtn);

    results.push({
      section,
      shelf,
      container,
      items,
      isExpanded,
      inSearch,
    });
  }

  return results;
}

/**
 * ショート棚の列数と表示個数を適用する
 */
function applyShortsShelfLayout(shortsColumns: number): void {
  const root = document.documentElement;
  const isShortsPage = location.pathname.startsWith('/shorts');
  const isHomePage = location.pathname === '/' || location.pathname === '/feed/home';
  const shelves = isShortsPage ? [] : collectShortsShelves();

  if (shortsColumns > 0 && !isShortsPage) {
    root.dataset.ytcCustomShortsGrid = 'true';
    root.style.setProperty('--ytc-shorts-columns', String(shortsColumns));
    document.querySelectorAll<HTMLElement>('ytd-rich-grid-renderer').forEach((grid) => {
      grid.style.setProperty('--ytd-rich-grid-slim-items-per-row', String(shortsColumns));
    });

    shelves.forEach(({ section, shelf, container, items, isExpanded, inSearch }, shelfIndex) => {
      if (section.dataset.ytcEmptyDonorShelf === 'true') {
        return;
      }

      if (shelf.dataset.ytcShortsShelf !== 'true') {
        shelf.dataset.ytcShortsShelf = 'true';
      }
      if (container.dataset.ytcShortsContainer !== 'true') {
        container.dataset.ytcShortsContainer = 'true';
      }
      const hlist = container.closest<HTMLElement>('yt-horizontal-list-renderer');
      if (hlist && hlist.dataset.ytcShortsHlist !== 'true') {
        hlist.dataset.ytcShortsHlist = 'true';
      }

      const effectiveShortsColumns =
        inSearch && !isExpanded && items.length > 0
          ? Math.min(shortsColumns, items.length)
          : shortsColumns;
      container.style.setProperty('--ytc-shorts-columns', String(effectiveShortsColumns));
      shelf.style.setProperty('--ytd-rich-grid-items-per-row', String(effectiveShortsColumns));
      shelf.style.setProperty('--ytd-rich-grid-slim-items-per-row', String(effectiveShortsColumns));

      // 純正1枚目の画像比率を計測して補完カードの縦横比を完全一致させる
      const firstImg = items[0]?.querySelector<HTMLImageElement>('img');
      if (firstImg) {
        const rect = firstImg.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          container.style.setProperty(
            '--ytc-short-aspect',
            `${rect.width.toFixed(2)} / ${rect.height.toFixed(2)}`,
          );
        }
      }

      // ホーム画面のみ、6個目以降を表示したいのにDOM上にアイテムが足りない場合は展開ボタンを1回押す
      if (isHomePage && !inSearch && items.length < shortsColumns && section.dataset.ytcAutoExpanded !== 'true') {
        const expandBtn = section.querySelector<HTMLButtonElement>(
          [
            '#show-more-button button',
            'ytd-button-renderer#more-button button',
            'button[aria-label*="もっと見る"]',
            'button[aria-label*="すべて表示"]',
            'button[aria-label*="Show more"]',
            'button[aria-label*="View all"]',
          ].join(', '),
        );
        if (expandBtn) {
          section.dataset.ytcAutoExpanded = 'true';
          const prevScrollY = window.scrollY;
          expandBtn.click();
          expandBtn.blur();
          if (window.scrollY !== prevScrollY) {
            window.scrollTo(0, prevScrollY);
          }
        }
      }

      items.forEach((item, index) => {
        const shouldShow = isExpanded || index < shortsColumns;
        if (shouldShow) {
          if (item.hasAttribute('hidden')) {
            item.dataset.ytcHadHidden = 'true';
            item.removeAttribute('hidden');
          }
          if (item.dataset.ytcShortsShow !== 'true') {
            item.dataset.ytcShortsShow = 'true';
          }
          if (item.dataset.ytcShortsHide !== undefined) {
            delete item.dataset.ytcShortsHide;
          }
        } else {
          if (item.dataset.ytcShortsHide !== 'true') {
            item.dataset.ytcShortsHide = 'true';
          }
          if (item.dataset.ytcShortsShow !== undefined) {
            delete item.dataset.ytcShortsShow;
          }
        }
      });

      // 検索結果内では他棚からの移植や補完を行わず、そのままのアイテムを指定列数グリッドで表示する
      if (inSearch) {
        return;
      }

      // ホーム画面：不足分を「後ろのショート棚からの純正移植」→「ytInitialData補完」の順で埋める
      const totalNeeded = isExpanded ? 0 : Math.max(0, shortsColumns - items.length);
      restoreExcessMovedShorts(container, totalNeeded);

      const currentMoved = Array.from(
        container.querySelectorAll<HTMLElement>(':scope > [data-ytc-moved-short="true"]'),
      );
      const usedIds = new Set<string>();
      [...items, ...currentMoved].forEach((item) => {
        const vid = getShortVideoId(item);
        if (vid) usedIds.add(vid);
      });

      const stillNeeded = Math.max(0, totalNeeded - currentMoved.length);
      if (stillNeeded > 0) {
        const donorShelves = shelves
          .slice(shelfIndex + 1)
          .filter((s) => !s.inSearch && s.section.dataset.ytcEmptyDonorShelf !== 'true');
        moveNativeShortsToFill(container, donorShelves, stillNeeded, usedIds);
      }

      const afterMovedCount = container.querySelectorAll(
        ':scope > [data-ytc-moved-short="true"]',
      ).length;
      const remainingNeeded = Math.max(0, totalNeeded - afterMovedCount);
      const existingSupplements = Array.from(
        container.querySelectorAll<HTMLElement>(':scope > .ytc-supplement-short'),
      );

      if (existingSupplements.length !== remainingNeeded) {
        existingSupplements.forEach((el) => el.remove());

        if (remainingNeeded > 0) {
          const candidates = extractShortsFromInitialData();
          let added = 0;
          for (const candidate of candidates) {
            if (added >= remainingNeeded) break;
            if (usedIds.has(candidate.videoId)) continue;
            usedIds.add(candidate.videoId);
            container.appendChild(createSupplementShortCard(candidate));
            added++;
          }
        }
      }
    });
  } else {
    restoreMovedShorts();
    document.querySelectorAll('.ytc-supplement-short').forEach((el) => el.remove());
    delete root.dataset.ytcCustomShortsGrid;
    root.style.removeProperty('--ytc-shorts-columns');
    document.querySelectorAll<HTMLElement>('ytd-rich-grid-renderer').forEach((grid) => {
      grid.style.removeProperty('--ytd-rich-grid-slim-items-per-row');
    });

    document.querySelectorAll<HTMLElement>('[data-ytc-shorts-shelf]').forEach((shelf) => {
      delete shelf.dataset.ytcShortsShelf;
      shelf.style.removeProperty('--ytd-rich-grid-items-per-row');
      shelf.style.removeProperty('--ytd-rich-grid-slim-items-per-row');
    });
    document.querySelectorAll<HTMLElement>('[data-ytc-auto-expanded]').forEach((section) => {
      delete section.dataset.ytcAutoExpanded;
    });
    document
      .querySelectorAll<HTMLElement>('[data-ytc-shorts-hlist]')
      .forEach((hlist) => {
        delete hlist.dataset.ytcShortsHlist;
      });
    document
      .querySelectorAll<HTMLElement>('[data-ytc-shorts-container]')
      .forEach((container) => {
        delete container.dataset.ytcShortsContainer;
        container.style.removeProperty('--ytc-shorts-columns');
      });
    document
      .querySelectorAll<HTMLElement>(
        '[data-ytc-shorts-show], [data-ytc-shorts-hide], [data-ytc-had-hidden]',
      )
      .forEach((item) => {
        delete item.dataset.ytcShortsShow;
        delete item.dataset.ytcShortsHide;
        if (item.dataset.ytcHadHidden === 'true') {
          item.setAttribute('hidden', '');
          delete item.dataset.ytcHadHidden;
        }
      });
  }
}

/**
 * 動画・ショートの列数設定をページに適用する
 */
export function applyLayoutSettings(settings: ExtensionSettings): void {
  const root = document.documentElement;

  // 検索結果・再生リストの列数は指定値（0=標準時は4列）に連動させる
  const resolvedColumns = String(settings.gridColumns > 0 ? settings.gridColumns : 4);
  root.style.setProperty('--ytc-search-columns', resolvedColumns);
  root.style.setProperty('--ytc-playlist-columns', resolvedColumns);

  if (settings.gridColumns > 0) {
    root.dataset.ytcCustomGrid = 'true';
    root.style.setProperty('--ytc-grid-columns', String(settings.gridColumns));
    document.querySelectorAll<HTMLElement>('ytd-rich-grid-renderer').forEach((grid) => {
      grid.style.setProperty('--ytd-rich-grid-items-per-row', String(settings.gridColumns));
    });
  } else {
    delete root.dataset.ytcCustomGrid;
    root.style.removeProperty('--ytc-grid-columns');
    document.querySelectorAll<HTMLElement>('ytd-rich-grid-renderer').forEach((grid) => {
      grid.style.removeProperty('--ytd-rich-grid-items-per-row');
    });
  }
  rebalanceGridOrder(settings);

  applyShortsShelfLayout(settings.shortsColumns);
}

/**
 * ページ遷移時にショートキャッシュをリセットする
 */
export function resetLayoutNavigationState(): void {
  resetShortsInitialDataCache();
}
