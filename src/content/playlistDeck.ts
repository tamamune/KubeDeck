import { loadResumeWatchList } from '../shared/storage';
import { ExtensionSettings, ResumeWatchEntry } from '../shared/types';
import {
  CUSTOM_VIEW_RESTORE_EVENT,
  CustomViewHistoryState,
  pushCustomViewHistory,
  replaceCustomViewHistory,
} from './customViewHistory';
import {
  clearActiveDigestQueue,
  getActiveDigestQueueSync,
  removeDigestQueueItem,
  runDigestQueuePreset,
} from './digestQueue';
import { renderResumeWatchCards } from './resumeWatchView';
import { openRandomPlayModal } from './randomPlayModal';
import {
  getTaBadgeInfo,
  openTrendingMusicSettingsModal,
  refreshTaCache,
  toggleTaKeep,
} from './musicTrendingAuto';
import {
  fetchPlaylistVideos,
  fetchUserPlaylists,
  PlaylistSummary,
  PlaylistVideoItem,
} from './playlistFetcher';
import { closeSettingsModal, openSettingsModal } from './settingsModal';
import { parseDurationSeconds } from './smartFolders';
import { closeSubscriptionFoldersPage } from './subscriptionFoldersPage';
import { applyThumbnailEnhancements } from './thumbnailEnhancements';

type PlaylistVideoSortMode =
  | 'default'
  | 'reverse'
  | 'duration_asc'
  | 'duration_desc'
  | 'title_asc';

const PLAYLIST_SORT_OPTIONS: ReadonlyArray<{ value: PlaylistVideoSortMode; label: string }> = [
  { value: 'default', label: 'リスト順' },
  { value: 'reverse', label: '逆順' },
  { value: 'duration_asc', label: '短い順' },
  { value: 'duration_desc', label: '長い順' },
  { value: 'title_asc', label: 'タイトル順' },
];

const playlistSortModes = new Map<string, PlaylistVideoSortMode>();
let draggedVideo: { playlistId: string; videoId: string; setVideoId?: string } | null = null;

const CUSTOM_PAGE_ID = 'ytc-custom-page';
const SAVED_LIBRARY_GROUP_ID = '__ytc_saved_library__';
const CLEAR_PLAYLIST_MODAL_ID = 'ytc-pl-clear-modal';
let activeLibraryPlaylistId: string | null = null;
const SIDEBAR_BTN_CLASS = 'ytc-sidebar-playlists-entry';
const MINI_SIDEBAR_BTN_CLASS = 'ytc-mini-sidebar-playlists-entry';
const SIDEBAR_SETTINGS_BTN_CLASS = 'ytc-sidebar-settings-entry';
const MINI_SIDEBAR_SETTINGS_BTN_CLASS = 'ytc-mini-sidebar-settings-entry';
const SIDEBAR_ACTIVE_CLASS = 'ytc-sidebar-active';
const AUTO_SYNC_COOLDOWN_MS = 5000;

const PLAYLIST_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M22 7H2v1h20V7zm-9 5H2v-1h11v1zm0 4H2v-1h11v1zm2 3v-8l7 4-7 4z"/>
  </svg>
`;

const SETTINGS_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
    <path d="M19.14 12.94c.04-.31.06-.63.06-.94s-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.28 7.28 0 0 0-1.62-.94l-.36-2.54a.49.49 0 0 0-.48-.41h-3.84a.49.49 0 0 0-.48.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.13.22.39.31.6.22l2.39-.96c.5.37 1.03.7 1.62.94l.36 2.54c.04.24.24.41.48.41h3.84c.24 0 .44-.17.48-.41l.36-2.54c.59-.24 1.13-.57 1.62-.94l2.39.96c.22.09.47 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58zM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2z"/>
  </svg>
`;

const MORE_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true">
    <path d="M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z"/>
  </svg>
`;

const COPY_ICON_SVG = `
  <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
    <path d="M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z"/>
  </svg>
`;

let activeMenuPopup: HTMLElement | null = null;
let activeMenuAnchorBtn: HTMLElement | null = null;

let deckOpen = false;
let latestSettings: ExtensionSettings | null = null;
let latestUpdateCallback: ((patch: Partial<ExtensionSettings>) => void) | null = null;

let playlistsCache: PlaylistSummary[] | null = null;
let playlistsLoading = false;
let playlistsError: string | null = null;
let lastSyncedAt = 0;
let syncListenersAttached = false;

const videosCache = new Map<string, PlaylistVideoItem[]>();
const videosLoading = new Set<string>();
const videosError = new Map<string, string>();

let draggedPlaylistId: string | null = null;
let lastRenderedStructureKey = '';

/**
 * 再生リスト構成（順序・開閉状態）の比較キーを生成する
 */
function getDeckStructureKey(settings: ExtensionSettings): string {
  return JSON.stringify({
    order: settings.playlistOrder,
    collapsed: settings.collapsedPlaylists,
  });
}

/**
 * ヘッダー内の列数表示ボタンだけを部分更新する（全再描画によるプレビュー破壊を防止）
 */
function updateDeckColumnIndicator(gridColumns: number): void {
  const colVal = document.querySelector<HTMLButtonElement>('[data-ytc-deck-col-val]');
  if (!colVal) return;
  colVal.classList.toggle('ytc-tool-active', gridColumns > 0);
  colVal.textContent = gridColumns > 0 ? `${gridColumns}列` : '標準';
}

/**
 * 動画列数の増減ステップ計算（tagBar.ts と同一仕様）
 */
function stepColumnValue(current: number, delta: -1 | 1): number {
  if (current === 0) {
    return delta > 0 ? 4 : 3;
  }
  const next = current + delta;
  if (next < 2 || next > 8) {
    return 0;
  }
  return next;
}

/**
 * ネイティブプレビュー停止イベントを発火する
 */
function dispatchTerminatePreview(): void {
  const host = document.querySelector<HTMLElement>('ytd-app') ?? document.body;
  host?.dispatchEvent(
    new CustomEvent('yt-action', {
      bubbles: true,
      cancelable: false,
      composed: true,
      detail: {
        actionName: 'yt-terminate-video-preview-action',
        optionalAction: false,
        args: null,
        returnValue: [],
      },
    }),
  );
}

/**
 * settings.playlistOrder に従って再生リスト配列を並び替える
 */
function getOrderedPlaylists(
  playlists: PlaylistSummary[],
  order: string[],
): PlaylistSummary[] {
  if (order.length === 0) return [...playlists];
  const byId = new Map(playlists.map((pl) => [pl.id, pl]));
  const result: PlaylistSummary[] = [];
  const used = new Set<string>();

  for (const id of order) {
    const item = byId.get(id);
    if (item && !used.has(id)) {
      result.push(item);
      used.add(id);
    }
  }
  for (const item of playlists) {
    if (!used.has(item.id)) {
      result.push(item);
      used.add(item.id);
    }
  }
  return result;
}

/**
 * 再生リストが閉じているかを判定する（初回未設定時は先頭のみ開く）
 */
function isPlaylistCollapsed(
  playlistId: string,
  index: number,
  collapsedMap: Record<string, boolean>,
): boolean {
  if (typeof collapsedMap[playlistId] === 'boolean') {
    return collapsedMap[playlistId];
  }
  if (Object.keys(collapsedMap).length === 0) {
    return index !== 0;
  }
  return true;
}

/**
 * サイドバーボタンのアクティブ表示を更新する
 */
function updateSidebarActiveState(): void {
  document
    .querySelectorAll<HTMLElement>(`.${SIDEBAR_BTN_CLASS}, .${MINI_SIDEBAR_BTN_CLASS}`)
    .forEach((btn) => {
      btn.classList.toggle(SIDEBAR_ACTIVE_CLASS, deckOpen);
      btn.setAttribute('aria-current', deckOpen ? 'page' : 'false');
    });
}

/**
 * 指定再生リストの動画を必要に応じて遅延取得する
 */
async function ensureVideosLoaded(playlistId: string): Promise<void> {
  if (videosCache.has(playlistId) || videosLoading.has(playlistId)) {
    return;
  }
  videosLoading.add(playlistId);
  videosError.delete(playlistId);
  renderDeck();

  try {
    const items = await fetchPlaylistVideos(playlistId);
    videosCache.set(playlistId, items);
  } catch (err) {
    videosError.set(
      playlistId,
      err instanceof Error ? err.message : '動画一覧の取得に失敗しました',
    );
  } finally {
    videosLoading.delete(playlistId);
    if (deckOpen) {
      renderDeck();
    }
  }
}

/**
 * ヘッダー内の更新ボタンの表示状態だけを部分更新する
 */
function updateRefreshButtonState(): void {
  const btn = document.querySelector<HTMLButtonElement>('[data-ytc-deck-refresh]');
  if (!btn) return;
  btn.disabled = playlistsLoading;
  btn.textContent = playlistsLoading ? '同期中...' : '更新';
}

/**
 * 再生リスト一覧を取得し、YouTube 側の最新状態と同期する
 * （キャッシュがある場合は既存表示を維持したままバックグラウンドで差分更新する）
 */
async function loadPlaylists(force = false): Promise<void> {
  if (playlistsLoading) return;

  const isInitial = playlistsCache === null;
  playlistsLoading = true;
  playlistsError = null;
  if (force) {
    videosCache.clear();
    videosError.clear();
  }

  if (isInitial || force) {
    renderDeck();
  } else {
    updateRefreshButtonState();
  }

  try {
    const prev = playlistsCache;
    const next = await fetchUserPlaylists();
    lastSyncedAt = Date.now();

    let hasDiff = isInitial || force;
    if (prev !== null) {
      const prevById = new Map(prev.map((pl) => [pl.id, pl]));
      if (prev.length !== next.length) {
        hasDiff = true;
      }
      for (const pl of next) {
        const old = prevById.get(pl.id);
        if (!old || old.title !== pl.title || old.countText !== pl.countText) {
          hasDiff = true;
          if (old && old.countText !== pl.countText) {
            videosCache.delete(pl.id);
          }
        }
      }
      const nextIds = new Set(next.map((pl) => pl.id));
      for (const old of prev) {
        if (!nextIds.has(old.id)) {
          hasDiff = true;
          videosCache.delete(old.id);
        }
      }
    }

    playlistsCache = next;
    playlistsLoading = false;

    if (deckOpen) {
      if (hasDiff) {
        renderDeck();
      } else {
        updateRefreshButtonState();
      }
    }
  } catch (err) {
    playlistsLoading = false;
    playlistsError =
      err instanceof Error ? err.message : '再生リスト一覧の取得に失敗しました';
    if (deckOpen) {
      if (isInitial || force) {
        renderDeck();
      } else {
        updateRefreshButtonState();
      }
    }
  }
}

/**
 * 開いている動画メニューポップアップを閉じる
 */
function closeVideoMenu(): void {
  if (activeMenuPopup) {
    activeMenuPopup.remove();
    activeMenuPopup = null;
  }
  activeMenuAnchorBtn = null;
}

/**
 * 各再生リストヘッダーの動画件数ラベルだけを部分更新する
 */
function updatePlaylistCountLabels(playlists: PlaylistSummary[]): void {
  for (const pl of playlists) {
    const section = document.querySelector<HTMLElement>(
      `.ytc-pl-section[data-playlist-id="${CSS.escape(pl.id)}"]`,
    );
    const countEl = section?.querySelector<HTMLElement>('.ytc-pl-count');
    if (countEl && countEl.textContent !== pl.countText) {
      countEl.textContent = pl.countText;
    }
  }
}

/**
 * 展開中の再生リストDOMへ動画カードを1枚だけ追加する（全再描画しない）
 */
function appendVideoCardInPlace(playlistId: string, item: PlaylistVideoItem): void {
  const section = document.querySelector<HTMLElement>(
    `.ytc-pl-section[data-playlist-id="${CSS.escape(playlistId)}"]`,
  );
  if (!section) return;
  const body = section.querySelector<HTMLElement>('.ytc-pl-body');
  if (!body) return;

  let grid = body.querySelector<HTMLElement>('.ytc-pl-grid');
  if (!grid) {
    body.innerHTML = '';
    grid = document.createElement('div');
    grid.className = 'ytc-pl-grid';
    body.appendChild(grid);
  }

  const existing = grid.querySelector<HTMLElement>(
    `.ytc-pl-card[data-ytc-video-id="${CSS.escape(item.videoId)}"]`,
  );
  if (!existing) {
    grid.appendChild(createVideoCard(item));
  }
}

/**
 * 展開中の再生リストDOMから動画カードを1枚だけ削除する（全再描画しない）
 */
const CARD_REMOVAL_DELAY_MS = 1000;
const pendingRemovalTimers = new Map<string, number>();

function getRemovalTimerKey(playlistId: string, videoId: string): string {
  return `${playlistId}:${videoId}`;
}

/**
 * 予約済みの動画カード削除をキャンセルする（1秒以内に再登録された場合）
 */
function cancelScheduledVideoCardRemoval(playlistId: string, videoId: string): void {
  const key = getRemovalTimerKey(playlistId, videoId);
  const timerId = pendingRemovalTimers.get(key);
  if (timerId !== undefined) {
    window.clearTimeout(timerId);
    pendingRemovalTimers.delete(key);
  }
}

/**
 * 1秒後にキャッシュと表示DOMから動画カードを削除するよう予約する
 */
function scheduleVideoCardRemoval(playlistId: string, videoId: string): void {
  cancelScheduledVideoCardRemoval(playlistId, videoId);
  const key = getRemovalTimerKey(playlistId, videoId);
  const timerId = window.setTimeout(() => {
    pendingRemovalTimers.delete(key);
    const currentList = videosCache.get(playlistId);
    if (currentList) {
      videosCache.set(
        playlistId,
        currentList.filter((v) => v.videoId !== videoId),
      );
    }
    if (deckOpen) {
      dispatchTerminatePreview();
      removeVideoCardInPlace(playlistId, videoId);
    }
  }, CARD_REMOVAL_DELAY_MS);
  pendingRemovalTimers.set(key, timerId);
}

function removeVideoCardInPlace(playlistId: string, videoId: string): void {
  const section = document.querySelector<HTMLElement>(
    `.ytc-pl-section[data-playlist-id="${CSS.escape(playlistId)}"]`,
  );
  if (!section) return;

  const card = section.querySelector<HTMLElement>(
    `.ytc-pl-card[data-ytc-video-id="${CSS.escape(videoId)}"]`,
  );
  if (card) {
    card.remove();
  }

  const body = section.querySelector<HTMLElement>('.ytc-pl-body');
  const grid = body?.querySelector<HTMLElement>('.ytc-pl-grid');
  if (body && grid && grid.children.length === 0) {
    body.innerHTML = '';
    const empty = document.createElement('div');
    empty.className = 'ytc-deck-status';
    empty.textContent = '表示できる動画がありません。';
    body.appendChild(empty);
  }
}

/**
 * 動画カードの三点リーダーメニュー（チェックボックス付き再生リスト一覧）を開く
 */
function openVideoMenu(anchorBtn: HTMLElement, video: PlaylistVideoItem): void {
  if (activeMenuAnchorBtn === anchorBtn && activeMenuPopup) {
    closeVideoMenu();
    return;
  }
  closeVideoMenu();
  dispatchTerminatePreview();

  const popup = document.createElement('div');
  popup.className = 'ytc-pl-menu-popup';
  popup.setAttribute('role', 'menu');

  const sectionTitle = document.createElement('div');
  sectionTitle.className = 'ytc-pl-menu-section-title';
  sectionTitle.textContent = '再生リストに保存';
  popup.appendChild(sectionTitle);

  const checklist = document.createElement('div');
  checklist.className = 'ytc-pl-menu-checklist';

  const editablePlaylists = getOrderedPlaylists(
    playlistsCache ?? [],
    latestSettings?.playlistOrder ?? [],
  ).filter((pl) => pl.id !== 'LL');

  for (const pl of editablePlaylists) {
    const label = document.createElement('label');
    label.className = 'ytc-pl-menu-check-item';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'ytc-pl-menu-checkbox';

    const cached = videosCache.get(pl.id);
    const initiallyChecked =
      pl.id === video.playlistId ||
      (cached ? cached.some((v) => v.videoId === video.videoId) : false);
    checkbox.checked = initiallyChecked;

    let userTouched = false;

    const titleSpan = document.createElement('span');
    titleSpan.className = 'ytc-pl-menu-check-title';
    titleSpan.textContent = pl.title;
    titleSpan.title = pl.title;

    checkbox.addEventListener('change', () => {
      userTouched = true;
      const checked = checkbox.checked;
      const currentList = videosCache.get(pl.id);

      if (checked) {
        if (currentList && !currentList.some((v) => v.videoId === video.videoId)) {
          const addedItem: PlaylistVideoItem = {
            ...video,
            playlistId: pl.id,
            setVideoId: undefined,
            index: currentList.length + 1,
            watchUrl: `/watch?v=${encodeURIComponent(video.videoId)}&list=${encodeURIComponent(pl.id)}&index=${currentList.length + 1}`,
          };
          videosCache.set(pl.id, [...currentList, addedItem]);
          appendVideoCardInPlace(pl.id, addedItem);
        }
        window.dispatchEvent(
          new CustomEvent('ytc-add-to-playlist', {
            detail: { playlistId: pl.id, videoId: video.videoId },
          }),
        );
      } else {
        const targetItem = currentList?.find((v) => v.videoId === video.videoId);
        const setVideoId =
          pl.id === video.playlistId ? (video.setVideoId ?? targetItem?.setVideoId) : targetItem?.setVideoId;

        if (setVideoId) {
          window.dispatchEvent(
            new CustomEvent('ytc-remove-from-playlist', {
              detail: {
                playlistId: pl.id,
                videoId: video.videoId,
                setVideoId,
              },
            }),
          );
        } else {
          void fetchPlaylistVideos(pl.id)
            .then((items) => {
              const resolvedSetVideoId = items.find((v) => v.videoId === video.videoId)?.setVideoId;
              window.dispatchEvent(
                new CustomEvent('ytc-remove-from-playlist', {
                  detail: {
                    playlistId: pl.id,
                    videoId: video.videoId,
                    setVideoId: resolvedSetVideoId,
                  },
                }),
              );
            })
            .catch(() => {
              window.dispatchEvent(
                new CustomEvent('ytc-remove-from-playlist', {
                  detail: {
                    playlistId: pl.id,
                    videoId: video.videoId,
                  },
                }),
              );
            });
        }
      }
    });

    label.appendChild(checkbox);
    label.appendChild(titleSpan);
    checklist.appendChild(label);

    // 未読み込みの再生リストは裏で取得してチェック状態を自動同期する
    if (!cached && pl.id !== video.playlistId) {
      void fetchPlaylistVideos(pl.id)
        .then((items) => {
          videosCache.set(pl.id, items);
          if (activeMenuPopup === popup && !userTouched) {
            checkbox.checked = items.some((v) => v.videoId === video.videoId);
          }
        })
        .catch(() => {
          // 取得失敗時はそのままユーザー操作に委ねる
        });
    }
  }

  popup.appendChild(checklist);

  const divider = document.createElement('div');
  divider.className = 'ytc-pl-menu-divider';
  popup.appendChild(divider);

  const copyBtn = document.createElement('button');
  copyBtn.type = 'button';
  copyBtn.className = 'ytc-pl-menu-item';
  copyBtn.setAttribute('role', 'menuitem');
  copyBtn.innerHTML = `<span class="ytc-pl-menu-icon">${COPY_ICON_SVG}</span><span>動画のリンクをコピー</span>`;
  copyBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    closeVideoMenu();
    const url = `https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}`;
    void navigator.clipboard?.writeText(url);
  });
  popup.appendChild(copyBtn);

  document.body.appendChild(popup);

  // ボタン付近に表示しつつ、画面外にはみ出さないよう補正
  const btnRect = anchorBtn.getBoundingClientRect();
  const popupRect = popup.getBoundingClientRect();
  const margin = 8;
  let left = btnRect.right - popupRect.width;
  if (left < margin) {
    left = btnRect.left;
  }
  if (left + popupRect.width > window.innerWidth - margin) {
    left = window.innerWidth - popupRect.width - margin;
  }
  let top = btnRect.bottom + 4;
  if (top + popupRect.height > window.innerHeight - margin) {
    top = Math.max(margin, btnRect.top - popupRect.height - 4);
  }
  popup.style.left = `${Math.round(left)}px`;
  popup.style.top = `${Math.round(top)}px`;

  activeMenuPopup = popup;
  activeMenuAnchorBtn = anchorBtn;
}

/**
 * タブ復帰・フォーカス時・再生リスト編集完了時に自動同期するリスナーを登録する
 */
function ensureSyncListeners(): void {
  if (syncListenersAttached) return;
  syncListenersAttached = true;

  window.addEventListener(CUSTOM_VIEW_RESTORE_EVENT, (e) => {
    const detail = (e as CustomEvent<CustomViewHistoryState | null>).detail;
    if (detail?.type === 'playlist-deck') {
      openPlaylistDeck({
        fromHistory: true,
        activeLibraryPlaylistId: detail.activeLibraryPlaylistId,
      });
    } else if (detail === null) {
      closePlaylistDeck();
    }
  });

  const tryAutoSync = () => {
    if (!deckOpen) return;
    if (Date.now() - lastSyncedAt < AUTO_SYNC_COOLDOWN_MS) return;
    void loadPlaylists(false);
  };

  window.addEventListener('focus', tryAutoSync);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) {
      tryAutoSync();
    }
  });

  window.addEventListener('ytc-add-to-playlist', (e) => {
    const detail = (e as CustomEvent<{ playlistId?: string; videoId?: string } | undefined>).detail;
    if (!detail?.playlistId || !detail.videoId) return;
    cancelScheduledVideoCardRemoval(detail.playlistId, detail.videoId);
  });

  window.addEventListener('ytc-remove-from-playlist', (e) => {
    const detail = (e as CustomEvent<{ playlistId?: string; videoId?: string } | undefined>).detail;
    if (!detail?.playlistId || !detail.videoId) return;
    scheduleVideoCardRemoval(detail.playlistId, detail.videoId);
  });

  window.addEventListener('ytc-playlist-mutated', (e) => {
    if (!deckOpen) return;
    const customEvent = e as CustomEvent<{ playlistId?: string } | undefined>;
    const changedPlaylistId = customEvent.detail?.playlistId;

    // 画面を切り替えず裏でヘッダー件数とキャッシュだけを最新化する
    void fetchUserPlaylists()
      .then((next) => {
        lastSyncedAt = Date.now();
        const prev = playlistsCache;
        playlistsCache = next;

        const structureChanged =
          !prev ||
          prev.length !== next.length ||
          prev.some((old) => !next.some((pl) => pl.id === old.id)) ||
          next.some((pl) => {
            const old = prev.find((p) => p.id === pl.id);
            return !old || old.title !== pl.title;
          });

        if (deckOpen) {
          if (structureChanged) {
            renderDeck();
          } else {
            updatePlaylistCountLabels(next);
          }
        }
      })
      .catch(() => {
        // バックグラウンド同期の失敗は無視して現在の表示を維持
      });

    if (changedPlaylistId) {
      void fetchPlaylistVideos(changedPlaylistId)
        .then((items) => {
          videosCache.set(changedPlaylistId, items);
        })
        .catch(() => {
          // キャッシュ更新失敗時は現在の表示を維持
        });
    }
  });

  document.addEventListener('click', (e) => {
    if (!activeMenuPopup) return;
    const target = e.target as Node | null;
    if (
      target &&
      (activeMenuPopup.contains(target) || activeMenuAnchorBtn?.contains(target))
    ) {
      return;
    }
    closeVideoMenu();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && activeMenuPopup) {
      closeVideoMenu();
    }
  });

  window.addEventListener(
    'scroll',
    () => {
      if (activeMenuPopup) {
        closeVideoMenu();
      }
    },
    { passive: true },
  );
}

/**
 * 並び順を保存して再描画する
 */
function saveOrder(nextIds: string[]): void {
  if (!latestUpdateCallback) return;
  if (latestSettings) {
    latestSettings = { ...latestSettings, playlistOrder: nextIds };
  }
  latestUpdateCallback({ playlistOrder: nextIds });
  renderDeck();
}

/**
 * 指定再生リストの開閉状態マップを保存して再描画する
 */
function saveCollapsedMap(nextMap: Record<string, boolean>): void {
  if (!latestUpdateCallback) return;
  if (latestSettings) {
    latestSettings = { ...latestSettings, collapsedPlaylists: nextMap };
  }
  latestUpdateCallback({ collapsedPlaylists: nextMap });
  renderDeck();
}

/**
 * 再生リストを隣接要素と入れ替える
 */
function movePlaylistByOffset(ordered: PlaylistSummary[], index: number, delta: -1 | 1): void {
  const targetIndex = index + delta;
  if (targetIndex < 0 || targetIndex >= ordered.length) return;
  const ids = ordered.map((pl) => pl.id);
  const [moved] = ids.splice(index, 1);
  ids.splice(targetIndex, 0, moved);
  saveOrder(ids);
}

/**
 * ドラッグ＆ドロップで再生リストを任意位置へ移動する
 */
function movePlaylistToId(ordered: PlaylistSummary[], sourceId: string, targetId: string): void {
  if (sourceId === targetId) return;
  const ids = ordered.map((pl) => pl.id);
  const fromIdx = ids.indexOf(sourceId);
  const toIdx = ids.indexOf(targetId);
  if (fromIdx === -1 || toIdx === -1) return;
  const [moved] = ids.splice(fromIdx, 1);
  ids.splice(toIdx, 0, moved);
  saveOrder(ids);
}

/**
 * #ytc-custom-page コンテナを取得または作成する
 */
function ensureCustomPageContainer(): HTMLElement | null {
  let page = document.getElementById(CUSTOM_PAGE_ID);
  if (page) return page;

  const host =
    document.querySelector<HTMLElement>('ytd-page-manager') ??
    document.querySelector<HTMLElement>('ytd-app');
  if (!host) return null;

  page = document.createElement('div');
  page.id = CUSTOM_PAGE_ID;
  host.appendChild(page);
  return page;
}

/**
 * 再生リスト内動画を指定のソートモードで並び替える
 */
function sortPlaylistVideos(
  items: PlaylistVideoItem[],
  mode: PlaylistVideoSortMode,
): PlaylistVideoItem[] {
  if (mode === 'default') return items;
  const copy = [...items];
  if (mode === 'reverse') {
    copy.reverse();
    return copy;
  }
  if (mode === 'duration_asc' || mode === 'duration_desc') {
    const dir = mode === 'duration_asc' ? 1 : -1;
    copy.sort((a, b) => {
      const da = parseDurationSeconds(a.durationText ?? '');
      const db = parseDurationSeconds(b.durationText ?? '');
      if (da === null && db === null) return 0;
      if (da === null) return 1;
      if (db === null) return -1;
      return (da - db) * dir;
    });
    return copy;
  }
  copy.sort((a, b) => a.title.localeCompare(b.title, 'ja'));
  return copy;
}

/**
 * 対象再生リストの動画グリッドのみを再描画する
 */
function rerenderPlaylistGrid(playlistId: string): void {
  const section = document.querySelector<HTMLElement>(
    `.ytc-pl-section[data-playlist-id="${CSS.escape(playlistId)}"]`,
  );
  if (!section) return;
  const body = section.querySelector<HTMLElement>('.ytc-pl-body');
  const cached = videosCache.get(playlistId);
  if (!body || !cached) return;

  const sortMode = playlistSortModes.get(playlistId) ?? 'default';
  const sorted = sortPlaylistVideos(cached, sortMode);

  body.innerHTML = '';
  if (sorted.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'ytc-deck-status';
    empty.textContent = '表示できる動画がありません。';
    body.appendChild(empty);
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'ytc-pl-grid';
  const isMusic = isMusicPlaylistId(playlistId);
  for (const video of sorted) {
    grid.appendChild(createVideoCard(video, isMusic));
  }
  body.appendChild(grid);

  if (latestSettings) {
    applyThumbnailEnhancements(latestSettings, undefined, body);
  }
}

/**
 * 同一再生リスト内で動画をドラッグ＆ドロップ移動し、YouTube 本体へ反映する
 */
function moveVideoInPlaylist(
  playlistId: string,
  sourceVideoId: string,
  targetVideoId: string,
): void {
  if (sourceVideoId === targetVideoId) return;
  const currentList = videosCache.get(playlistId);
  if (!currentList) return;

  const fromIdx = currentList.findIndex((v) => v.videoId === sourceVideoId);
  const toIdx = currentList.findIndex((v) => v.videoId === targetVideoId);
  if (fromIdx === -1 || toIdx === -1) return;

  const next = [...currentList];
  const [moved] = next.splice(fromIdx, 1);
  next.splice(toIdx, 0, moved);

  const reindexed = next.map((item, idx) => ({
    ...item,
    index: idx + 1,
    watchUrl: `/watch?v=${encodeURIComponent(item.videoId)}&list=${encodeURIComponent(playlistId)}&index=${idx + 1}`,
  }));
  videosCache.set(playlistId, reindexed);
  rerenderPlaylistGrid(playlistId);

  const movedIndex = reindexed.findIndex((v) => v.videoId === sourceVideoId);
  const movedItem = reindexed[movedIndex];
  const prevItem = movedIndex > 0 ? reindexed[movedIndex - 1] : undefined;

  const dispatchMove = (setVideoId?: string, predecessorSetVideoId?: string) => {
    if (!setVideoId) return;
    window.dispatchEvent(
      new CustomEvent('ytc-move-in-playlist', {
        detail: {
          playlistId,
          videoId: sourceVideoId,
          setVideoId,
          predecessorSetVideoId,
        },
      }),
    );
  };

  const hasSetId = Boolean(movedItem?.setVideoId);
  const hasPrevSetId = movedIndex === 0 || Boolean(prevItem?.setVideoId);
  if (hasSetId && hasPrevSetId) {
    dispatchMove(movedItem?.setVideoId, prevItem?.setVideoId);
    return;
  }

  void fetchPlaylistVideos(playlistId)
    .then((items) => {
      const byVideoId = new Map(items.map((v) => [v.videoId, v.setVideoId]));
      const resolvedSetId = movedItem?.setVideoId ?? byVideoId.get(sourceVideoId);
      const resolvedPrevSetId =
        prevItem ? (prevItem.setVideoId ?? byVideoId.get(prevItem.videoId)) : undefined;
      dispatchMove(resolvedSetId, resolvedPrevSetId);
    })
    .catch(() => {
      // 補完取得失敗時はローカル表示順を維持
    });
}

/**
 * 指定の再生リストが自作「音楽」再生リストかどうかを判定する
 */
function isMusicPlaylistId(playlistId: string): boolean {
  const pl = playlistsCache?.find((p) => p.id === playlistId);
  return Boolean(pl && !pl.isSavedLibrary && pl.title.includes('音楽'));
}

/**
 * 音楽再生リスト表示時に tf-ta-set / tf-ta-led キャッシュを更新する
 */
function ensureAddedAtEntriesForMusicVideos(_videos: PlaylistVideoItem[]): void {
  void refreshTaCache();
}

/**
 * 動画カードの取り置き（keep）状態を Background 経由でトグルして再描画する
 */
function togglePinMusicVideo(playlistId: string, videoId: string): void {
  void toggleTaKeep(videoId).then(() => {
    rerenderPlaylistGrid(playlistId);
  });
}

/**
 * 動画カード要素を生成する
 */
function createVideoCard(video: PlaylistVideoItem, isMusicPlaylist = false): HTMLElement {
  const card = document.createElement('article');
  card.className = 'ytc-pl-card';
  card.dataset.ytcVideoId = video.videoId;
  card.dataset.ytcPlaylistId = video.playlistId;
  card.dataset.ytcVideoIndex = String(video.index);
  card.dataset.ytcVideoTitle = video.title;
  if (video.channelName) card.dataset.ytcChannelName = video.channelName;
  if (video.channelUrl) card.dataset.ytcChannelUrl = video.channelUrl;
  if (video.channelId) card.dataset.ytcChannelId = video.channelId;

  const sortMode = playlistSortModes.get(video.playlistId) ?? 'default';
  card.draggable = sortMode === 'default';

  card.addEventListener('dragstart', (e) => {
    if ((playlistSortModes.get(video.playlistId) ?? 'default') !== 'default') {
      e.preventDefault();
      return;
    }
    e.stopPropagation();
    dispatchTerminatePreview();
    draggedVideo = {
      playlistId: video.playlistId,
      videoId: video.videoId,
      setVideoId: video.setVideoId,
    };
    card.classList.add('ytc-pl-card-dragging');
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', `video:${video.playlistId}:${video.videoId}`);
    }
  });

  card.addEventListener('dragend', () => {
    draggedVideo = null;
    document
      .querySelectorAll('.ytc-pl-card-dragging, .ytc-pl-card-drag-over')
      .forEach((el) => el.classList.remove('ytc-pl-card-dragging', 'ytc-pl-card-drag-over'));
  });

  card.addEventListener('dragover', (e) => {
    if (!draggedVideo) return;
    if (
      draggedVideo.playlistId !== video.playlistId ||
      draggedVideo.videoId === video.videoId
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (e.dataTransfer) {
      e.dataTransfer.dropEffect = 'move';
    }
    card.classList.add('ytc-pl-card-drag-over');
  });

  card.addEventListener('dragleave', (e) => {
    if (!card.contains(e.relatedTarget as Node | null)) {
      card.classList.remove('ytc-pl-card-drag-over');
    }
  });

  card.addEventListener('drop', (e) => {
    if (!draggedVideo) return;
    if (
      draggedVideo.playlistId !== video.playlistId ||
      draggedVideo.videoId === video.videoId
    ) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    card.classList.remove('ytc-pl-card-drag-over');
    const sourceVideoId = draggedVideo.videoId;
    draggedVideo = null;
    moveVideoInPlaylist(video.playlistId, sourceVideoId, video.videoId);
  });

  const thumbLink = document.createElement('a');
  thumbLink.className = 'ytc-pl-thumb';
  thumbLink.href = video.watchUrl;
  thumbLink.setAttribute('aria-label', video.title);

  const img = document.createElement('img');
  img.src = video.thumbnailUrl;
  img.alt = video.title;
  img.loading = 'lazy';
  thumbLink.appendChild(img);

  if (video.durationText) {
    const duration = document.createElement('span');
    duration.className = 'ytc-pl-duration';
    duration.textContent = video.durationText;
    thumbLink.appendChild(duration);
  }

  // 音楽再生リストの動画には「残り日数／取り置き」バッジと取り置きボタンを表示
  if (isMusicPlaylist) {
    const info = getTaBadgeInfo(video.videoId);
    const isPinned = Boolean(info?.isPinned);

    if (info) {
      const retBadge = document.createElement('span');
      retBadge.className = 'ytc-pl-retention-badge';
      if (info.isPinned) {
        retBadge.classList.add('is-pinned');
      } else if (info.isUrgent) {
        retBadge.classList.add('is-urgent');
      }
      retBadge.textContent = info.label;
      thumbLink.appendChild(retBadge);
    }

    const pinBtn = document.createElement('button');
    pinBtn.type = 'button';
    pinBtn.className = 'ytc-pl-pin-btn';
    if (isPinned) {
      pinBtn.classList.add('is-pinned');
    }
    pinBtn.textContent = isPinned ? '📌' : '📍';
    pinBtn.title = isPinned
      ? '取り置きを解除（自動削除対象に戻す）'
      : '取り置き（自動削除・全削除から保護）';
    pinBtn.setAttribute('aria-label', pinBtn.title);
    pinBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      togglePinMusicVideo(video.playlistId, video.videoId);
    });
    thumbLink.appendChild(pinBtn);
  }

  const meta = document.createElement('div');
  meta.className = 'ytc-pl-meta';

  const metaText = document.createElement('div');
  metaText.className = 'ytc-pl-meta-text';

  const titleLink = document.createElement('a');
  titleLink.className = 'ytc-pl-card-title';
  titleLink.href = video.watchUrl;
  titleLink.textContent = video.title;
  titleLink.title = video.title;
  metaText.appendChild(titleLink);

  if (video.channelName) {
    const channel = document.createElement('div');
    channel.className = 'ytc-pl-card-sub';
    channel.textContent = video.channelName;
    metaText.appendChild(channel);
  }

  if (video.metaText) {
    const info = document.createElement('div');
    info.className = 'ytc-pl-card-sub';
    info.textContent = video.metaText;
    metaText.appendChild(info);
  }

  const menuBtn = document.createElement('button');
  menuBtn.type = 'button';
  menuBtn.className = 'ytc-pl-menu-btn';
  menuBtn.title = 'メニュー';
  menuBtn.setAttribute('aria-label', '動画メニューを開く');
  menuBtn.innerHTML = MORE_ICON_SVG;
  menuBtn.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    openVideoMenu(menuBtn, video);
  });

  meta.appendChild(metaText);
  meta.appendChild(menuBtn);

  card.appendChild(thumbLink);
  card.appendChild(meta);
  return card;
}

/**
 * カスタム再生リスト画面全体を描画する
 */
/**
 * 指定した再生リスト内の全動画を Background の YTA（SAPISIDHASH）経由で一括削除する
 */
async function clearPlaylistAllVideos(
  playlistId: string,
  keepPinned: boolean,
  onProgress: (text: string) => void,
): Promise<number> {
  onProgress('Background（YouTube 内部 API）で全削除を実行しています...');
  const res = (await chrome.runtime.sendMessage({
    tf: 'ta-clear',
    pid: playlistId,
    keepPinned,
  })) as { ok?: boolean; removed?: number; remaining?: number; msg?: string } | undefined;

  if (!res?.ok) {
    throw new Error(res?.msg || '再生リストの全削除に失敗しました。');
  }

  await refreshTaCache();
  videosCache.delete(playlistId);
  videosError.delete(playlistId);
  const remainingCount = typeof res.remaining === 'number' ? res.remaining : 0;
  if (playlistsCache) {
    playlistsCache = playlistsCache.map((p) =>
      p.id === playlistId ? { ...p, countText: `${remainingCount} 本の動画` } : p,
    );
  }
  return typeof res.removed === 'number' ? res.removed : 0;
}

/**
 * 再生リスト全削除の確認ポップアップを表示する
 */
function openClearPlaylistConfirmModal(pl: PlaylistSummary): void {
  const existing = document.getElementById(CLEAR_PLAYLIST_MODAL_ID);
  if (existing) existing.remove();

  let busy = false;

  const backdrop = document.createElement('div');
  backdrop.id = CLEAR_PLAYLIST_MODAL_ID;
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');

  const card = document.createElement('div');
  card.className = 'ytc-pl-clear-card';

  const heading = document.createElement('h3');
  heading.className = 'ytc-pl-clear-title';
  heading.textContent = '再生リストを空にしますか？';

  const desc = document.createElement('p');
  desc.className = 'ytc-pl-clear-desc';
  const countInfo = pl.countText ? `（${pl.countText}）` : '';
  desc.textContent = `「${pl.title}」${countInfo}内の動画を削除します。この操作は元に戻せません。`;

  const keepPinnedRow = document.createElement('label');
  keepPinnedRow.className = 'ytc-tm-toggle';
  const keepPinnedLabel = document.createElement('span');
  keepPinnedLabel.textContent = 'ピン留めした動画は削除せず残す';
  const keepPinnedInput = document.createElement('input');
  keepPinnedInput.type = 'checkbox';
  keepPinnedInput.checked = true;
  keepPinnedRow.append(keepPinnedLabel, keepPinnedInput);

  const status = document.createElement('p');
  status.className = 'ytc-pl-clear-status';
  status.hidden = true;

  const actions = document.createElement('div');
  actions.className = 'ytc-pl-clear-actions';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'ytc-pl-clear-cancel-btn';
  cancelBtn.textContent = '削除しない';

  const confirmBtn = document.createElement('button');
  confirmBtn.type = 'button';
  confirmBtn.className = 'ytc-pl-clear-confirm-btn';
  confirmBtn.textContent = '本当に削除する';

  const closeModal = () => {
    if (busy) return;
    window.removeEventListener('keydown', onKeyDown);
    backdrop.remove();
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      closeModal();
    }
  };

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) closeModal();
  });
  cancelBtn.addEventListener('click', closeModal);

  confirmBtn.addEventListener('click', () => {
    if (busy) return;
    busy = true;
    cancelBtn.disabled = true;
    confirmBtn.disabled = true;
    confirmBtn.textContent = '削除中...';
    status.hidden = false;
    status.classList.remove('is-error');
    status.textContent = '再生リストの動画を確認しています...';

    void clearPlaylistAllVideos(pl.id, keepPinnedInput.checked, (text) => {
      status.textContent = text;
    })
      .then(() => {
        busy = false;
        window.removeEventListener('keydown', onKeyDown);
        backdrop.remove();
        renderDeck();
      })
      .catch((err) => {
        busy = false;
        cancelBtn.disabled = false;
        confirmBtn.disabled = false;
        confirmBtn.textContent = '本当に削除する';
        status.classList.add('is-error');
        status.textContent =
          err instanceof Error ? err.message : '全削除中にエラーが発生しました。';
      });
  });

  actions.append(cancelBtn, confirmBtn);
  card.append(heading, desc, keepPinnedRow, status, actions);
  backdrop.appendChild(card);
  window.addEventListener('keydown', onKeyDown);
  document.body.appendChild(backdrop);
}

function renderDeck(): void {
  if (!deckOpen) return;
  const page = ensureCustomPageContainer();
  if (!page) return;

  const prevScrollY = window.scrollY;
  const settings = latestSettings;
  const gridColumns = settings?.gridColumns ?? 0;
  const collapsedMap = settings?.collapsedPlaylists ?? {};

  page.innerHTML = '';

  // 上部ヘッダー
  const header = document.createElement('div');
  header.className = 'ytc-deck-header';

  const heading = document.createElement('h1');
  heading.className = 'ytc-deck-title';
  heading.textContent = '再生リスト';
  header.appendChild(heading);

  const actions = document.createElement('div');
  actions.className = 'ytc-deck-actions';

  // 列数調整ツール
  const colGroup = document.createElement('div');
  colGroup.className = 'ytc-tool-group';
  colGroup.title = '動画サムネイルの1行あたり表示数（中央クリックで標準に戻す）';

  const colLabel = document.createElement('span');
  colLabel.className = 'ytc-tool-label';
  colLabel.textContent = '動画';

  const colDec = document.createElement('button');
  colDec.type = 'button';
  colDec.className = 'ytc-tool-btn';
  colDec.textContent = '−';
  colDec.setAttribute('aria-label', '動画列数を減らす');
  colDec.addEventListener('click', () => {
    const current = latestSettings?.gridColumns ?? 0;
    latestUpdateCallback?.({ gridColumns: stepColumnValue(current, -1) });
  });

  const colVal = document.createElement('button');
  colVal.type = 'button';
  colVal.className = 'ytc-tool-val';
  colVal.dataset.ytcDeckColVal = 'true';
  colVal.classList.toggle('ytc-tool-active', gridColumns > 0);
  colVal.textContent = gridColumns > 0 ? `${gridColumns}列` : '標準';
  colVal.title = 'クリックで標準に戻す';
  colVal.addEventListener('click', () => {
    latestUpdateCallback?.({ gridColumns: 0 });
  });

  const colInc = document.createElement('button');
  colInc.type = 'button';
  colInc.className = 'ytc-tool-btn';
  colInc.textContent = '＋';
  colInc.setAttribute('aria-label', '動画列数を増やす');
  colInc.addEventListener('click', () => {
    const current = latestSettings?.gridColumns ?? 0;
    latestUpdateCallback?.({ gridColumns: stepColumnValue(current, 1) });
  });

  colGroup.append(colLabel, colDec, colVal, colInc);
  actions.appendChild(colGroup);

  const expandAllBtn = document.createElement('button');
  expandAllBtn.type = 'button';
  expandAllBtn.className = 'ytc-deck-btn';
  expandAllBtn.textContent = 'すべて開く';
  expandAllBtn.addEventListener('click', () => {
    if (!playlistsCache) return;
    const nextMap: Record<string, boolean> = {};
    for (const pl of playlistsCache) {
      nextMap[pl.id] = false;
    }
    saveCollapsedMap(nextMap);
  });

  const collapseAllBtn = document.createElement('button');
  collapseAllBtn.type = 'button';
  collapseAllBtn.className = 'ytc-deck-btn';
  collapseAllBtn.textContent = 'すべて閉じる';
  collapseAllBtn.addEventListener('click', () => {
    if (!playlistsCache) return;
    dispatchTerminatePreview();
    const nextMap: Record<string, boolean> = {};
    for (const pl of playlistsCache) {
      nextMap[pl.id] = true;
    }
    saveCollapsedMap(nextMap);
  });

  const refreshBtn = document.createElement('button');
  refreshBtn.type = 'button';
  refreshBtn.className = 'ytc-deck-btn';
  refreshBtn.dataset.ytcDeckRefresh = 'true';
  refreshBtn.disabled = playlistsLoading;
  refreshBtn.textContent = playlistsLoading ? '同期中...' : '更新';
  refreshBtn.addEventListener('click', () => {
    dispatchTerminatePreview();
    void loadPlaylists(true);
  });

  const randomDigestBtn = document.createElement('button');
  randomDigestBtn.type = 'button';
  randomDigestBtn.className = 'ytc-deck-btn';
  randomDigestBtn.textContent = 'おまかせ・消化キュー';
  randomDigestBtn.addEventListener('click', () => {
    if (latestSettings && latestUpdateCallback) {
      openRandomPlayModal(latestSettings, latestUpdateCallback, { initialMode: 'digest' });
    }
  });

  actions.append(randomDigestBtn, expandAllBtn, collapseAllBtn, refreshBtn);
  header.appendChild(actions);
  page.appendChild(header);

  // 視聴中（続きから再生）セクション（項目がある時のみ表示）
  const resumeHost = document.createElement('section');
  resumeHost.className = 'ytc-dq-card ytc-resume-deck-section';
  resumeHost.style.display = 'none';
  page.appendChild(resumeHost);
  const paintResumeSection = (entries: ResumeWatchEntry[]) => {
    if (entries.length === 0) {
      resumeHost.style.display = 'none';
      resumeHost.innerHTML = '';
      return;
    }
    resumeHost.style.display = '';
    resumeHost.innerHTML = '';
    const rHead = document.createElement('div');
    rHead.className = 'ytc-dq-card-head';
    const rTitle = document.createElement('span');
    rTitle.className = 'ytc-dq-card-title';
    rTitle.textContent = `視聴中（続きから再生・${entries.length} 件）`;
    rHead.appendChild(rTitle);
    const rBody = document.createElement('div');
    resumeHost.append(rHead, rBody);
    renderResumeWatchCards(rBody, entries, paintResumeSection);
  };
  void loadResumeWatchList().then(paintResumeSection);

  // 消化キュープリセットボタンバー
  if (settings && settings.digestQueuePresets.length > 0) {
    const presetBar = document.createElement('div');
    presetBar.className = 'ytc-dq-preset-bar';
    const label = document.createElement('span');
    label.className = 'ytc-dq-preset-label';
    label.textContent = '消化キュー:';
    presetBar.appendChild(label);
    for (const preset of settings.digestQueuePresets) {
      const pBtn = document.createElement('button');
      pBtn.type = 'button';
      pBtn.className = 'ytc-dq-preset-btn';
      pBtn.textContent = `▶ ${preset.name}`;
      pBtn.addEventListener('click', () => {
        if (latestSettings) {
          void runDigestQueuePreset(preset, latestSettings);
        }
      });
      presetBar.appendChild(pBtn);
    }
    page.appendChild(presetBar);
  }

  // アクティブな一時消化キュー（仮プレイリスト）表示
  const activeQueue = getActiveDigestQueueSync();
  if (activeQueue && activeQueue.items.length > 0) {
    const qCard = document.createElement('section');
    qCard.className = 'ytc-dq-card';

    const qHead = document.createElement('div');
    qHead.className = 'ytc-dq-card-head';
    const doneCount = activeQueue.items.filter((i) => i.completed).length;
    const qTitle = document.createElement('span');
    qTitle.className = 'ytc-dq-card-title';
    qTitle.textContent = `${activeQueue.title}（${doneCount} / ${activeQueue.items.length} 完了）`;

    const qClear = document.createElement('button');
    qClear.type = 'button';
    qClear.className = 'ytc-deck-btn';
    qClear.textContent = 'キューをクリア';
    qClear.addEventListener('click', () => {
      void clearActiveDigestQueue().then(() => renderDeck());
    });
    qHead.append(qTitle, qClear);
    qCard.appendChild(qHead);

    const qList = document.createElement('div');
    qList.className = 'ytc-dq-list';
    for (const item of activeQueue.items) {
      const row = document.createElement('div');
      row.className = `ytc-dq-item${item.completed ? ' is-completed' : ''}`;

      const check = document.createElement('span');
      check.className = 'ytc-dq-check';
      check.textContent = item.completed ? '✓' : '○';

      const link = document.createElement('a');
      link.className = 'ytc-dq-link';
      link.href = `/watch?v=${encodeURIComponent(item.videoId)}&ytc_queue=1`;
      link.textContent = item.title;

      const meta = document.createElement('span');
      meta.className = 'ytc-dq-meta';
      meta.textContent = `${item.channelName}${item.durationText ? ` ・ ${item.durationText}` : ''}`;

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'ytc-dq-del';
      delBtn.textContent = '×';
      delBtn.title = 'キューから削除';
      delBtn.addEventListener('click', () => {
        void removeDigestQueueItem(item.videoId).then(() => renderDeck());
      });

      row.append(check, link, meta, delBtn);
      qList.appendChild(row);
    }
    qCard.appendChild(qList);
    page.appendChild(qCard);
  }

  // 読み込み中 / エラー / 空状態
  if (playlistsLoading && !playlistsCache) {
    const status = document.createElement('div');
    status.className = 'ytc-deck-status';
    status.textContent = '再生リストを読み込んでいます...';
    page.appendChild(status);
    return;
  }

  if (playlistsError && !playlistsCache) {
    const errorBox = document.createElement('div');
    errorBox.className = 'ytc-deck-status ytc-deck-error';
    const msg = document.createElement('span');
    msg.textContent = playlistsError;
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'ytc-deck-btn';
    retry.textContent = '再試行';
    retry.addEventListener('click', () => void loadPlaylists(true));
    errorBox.append(msg, retry);
    page.appendChild(errorBox);
    return;
  }

  const ordered = getOrderedPlaylists(playlistsCache ?? [], settings?.playlistOrder ?? []);
  if (ordered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'ytc-deck-status';
    empty.textContent = '再生リストが見つかりませんでした。';
    page.appendChild(empty);
    return;
  }

  const ownPlaylists = ordered.filter((pl) => !pl.isSavedLibrary);
  const savedLibraryPlaylists = ordered.filter((pl) => Boolean(pl.isSavedLibrary));

  const listWrap = document.createElement('div');
  listWrap.className = 'ytc-pl-list';

  const buildPlaylistSection = (
    pl: PlaylistSummary,
    index: number,
    siblings: PlaylistSummary[],
    isLibraryChild: boolean,
    forceExpanded = false,
  ): HTMLElement => {
    const collapsed = forceExpanded
      ? false
      : isLibraryChild
        ? collapsedMap[pl.id] ?? true
        : isPlaylistCollapsed(pl.id, index, collapsedMap);

    const section = document.createElement('section');
    section.className = 'ytc-pl-section';
    if (isLibraryChild) {
      section.classList.add('ytc-pl-library-child');
    }
    section.dataset.playlistId = pl.id;
    section.classList.toggle('ytc-pl-collapsed', collapsed);

    // 横長・文字だけのヘッダーバー
    const plHeader = document.createElement('div');
    plHeader.className = 'ytc-pl-header';
    plHeader.draggable = true;

    plHeader.addEventListener('dragstart', (e) => {
      draggedPlaylistId = pl.id;
      section.classList.add('ytc-pl-dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', pl.id);
      }
    });

    plHeader.addEventListener('dragend', () => {
      draggedPlaylistId = null;
      listWrap
        .querySelectorAll('.ytc-pl-dragging, .ytc-pl-drag-over')
        .forEach((el) => el.classList.remove('ytc-pl-dragging', 'ytc-pl-drag-over'));
    });

    section.addEventListener('dragover', (e) => {
      if (draggedVideo) return;
      if (!draggedPlaylistId || draggedPlaylistId === pl.id) return;
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'move';
      }
      section.classList.add('ytc-pl-drag-over');
    });

    section.addEventListener('dragleave', (e) => {
      if (!section.contains(e.relatedTarget as Node | null)) {
        section.classList.remove('ytc-pl-drag-over');
      }
    });

    section.addEventListener('drop', (e) => {
      if (draggedVideo) return;
      e.preventDefault();
      section.classList.remove('ytc-pl-drag-over');
      const sourceId = draggedPlaylistId ?? e.dataTransfer?.getData('text/plain');
      draggedPlaylistId = null;
      if (sourceId && sourceId !== pl.id) {
        movePlaylistToId(ordered, sourceId, pl.id);
      }
    });

    const dragHandle = document.createElement('span');
    dragHandle.className = 'ytc-pl-drag-handle';
    dragHandle.textContent = '⋮⋮';
    dragHandle.title = 'ドラッグして順番を変更';

    const chevron = document.createElement('span');
    chevron.className = 'ytc-pl-chevron';
    chevron.textContent = collapsed ? '▶' : '▼';

    const title = document.createElement('span');
    title.className = 'ytc-pl-title';
    title.textContent = pl.title;

    const count = document.createElement('span');
    count.className = 'ytc-pl-count';
    count.textContent = pl.countText;

    const controls = document.createElement('div');
    controls.className = 'ytc-pl-controls';

    const sortSelect = document.createElement('select');
    sortSelect.className = 'ytc-pl-sort-select';
    sortSelect.title = '再生リスト内の表示順（リスト順のときドラッグ＆ドロップで並び替え可）';
    sortSelect.setAttribute('aria-label', `${pl.title} の並び替え`);
    const currentSortMode = playlistSortModes.get(pl.id) ?? 'default';
    for (const opt of PLAYLIST_SORT_OPTIONS) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      o.selected = opt.value === currentSortMode;
      sortSelect.appendChild(o);
    }
    sortSelect.addEventListener('mousedown', (e) => e.stopPropagation());
    sortSelect.addEventListener('click', (e) => e.stopPropagation());
    sortSelect.addEventListener('change', (e) => {
      e.stopPropagation();
      playlistSortModes.set(pl.id, sortSelect.value as PlaylistVideoSortMode);
      rerenderPlaylistGrid(pl.id);
    });

    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'ytc-pl-ctrl-btn';
    upBtn.textContent = '↑';
    upBtn.title = '上へ移動';
    upBtn.disabled = index === 0;
    upBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      movePlaylistByOffset(siblings, index, -1);
    });

    const downBtn = document.createElement('button');
    downBtn.type = 'button';
    downBtn.className = 'ytc-pl-ctrl-btn';
    downBtn.textContent = '↓';
    downBtn.title = '下へ移動';
    downBtn.disabled = index === siblings.length - 1;
    downBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      movePlaylistByOffset(siblings, index, 1);
    });

    const openLink = document.createElement('a');
    openLink.className = 'ytc-pl-ctrl-btn ytc-pl-open-link';
    openLink.href = pl.url;
    openLink.textContent = '↗';
    openLink.title = '元の再生リストページを開く';
    openLink.addEventListener('click', (e) => {
      e.stopPropagation();
    });

    controls.append(sortSelect);
    if (!isLibraryChild && pl.title.includes('音楽')) {
      const trendingBtn = document.createElement('button');
      trendingBtn.type = 'button';
      trendingBtn.className = 'ytc-pl-ctrl-btn ytc-pl-trending-btn';
      trendingBtn.textContent = '急上昇設定';
      trendingBtn.title = 'YouTube 急上昇音楽の自動追加・30日後自動削除設定';
      trendingBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        void openTrendingMusicSettingsModal(pl.id, (pid) => {
          videosCache.delete(pid);
          void ensureVideosLoaded(pid);
        });
      });
      controls.appendChild(trendingBtn);

      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'ytc-pl-ctrl-btn ytc-pl-clear-btn';
      clearBtn.textContent = '全削除';
      clearBtn.title = `「${pl.title}」内の動画をすべて削除して空にする`;
      clearBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openClearPlaylistConfirmModal(pl);
      });
      controls.appendChild(clearBtn);
    }
    controls.append(upBtn, downBtn, openLink);
    plHeader.append(dragHandle, chevron, title, count, controls);

    plHeader.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('button, a, select')) return;
      if (!collapsed) {
        dispatchTerminatePreview();
      }
      const nextMap: Record<string, boolean> = {
        ...collapsedMap,
        [pl.id]: !collapsed,
      };
      // 初回トグル時に他項目の現在のデフォルト開閉状態を確定させておく
      if (Object.keys(collapsedMap).length === 0) {
        ownPlaylists.forEach((other, idx) => {
          if (other.id !== pl.id) {
            nextMap[other.id] = idx !== 0;
          }
        });
      }
      saveCollapsedMap(nextMap);
    });

    section.appendChild(plHeader);

    // 蛇腹の中身（サムネイル一覧）
    if (!collapsed) {
      const body = document.createElement('div');
      body.className = 'ytc-pl-body';

      const err = videosError.get(pl.id);
      const cached = videosCache.get(pl.id);

      if (err) {
        const errBox = document.createElement('div');
        errBox.className = 'ytc-deck-status ytc-deck-error';
        const msg = document.createElement('span');
        msg.textContent = err;
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.className = 'ytc-deck-btn';
        retry.textContent = '再試行';
        retry.addEventListener('click', () => {
          videosError.delete(pl.id);
          void ensureVideosLoaded(pl.id);
        });
        errBox.append(msg, retry);
        body.appendChild(errBox);
      } else if (videosLoading.has(pl.id) || !cached) {
        const loading = document.createElement('div');
        loading.className = 'ytc-deck-status';
        loading.textContent = '動画を読み込んでいます...';
        body.appendChild(loading);
        void ensureVideosLoaded(pl.id);
      } else if (cached.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'ytc-deck-status';
        empty.textContent = '表示できる動画がありません。';
        body.appendChild(empty);
      } else {
        const isMusicPl = !isLibraryChild && pl.title.includes('音楽');
        if (isMusicPl) {
          ensureAddedAtEntriesForMusicVideos(cached);
        }
        const grid = document.createElement('div');
        grid.className = 'ytc-pl-grid';
        const sortedVideos = sortPlaylistVideos(cached, playlistSortModes.get(pl.id) ?? 'default');
        for (const video of sortedVideos) {
          grid.appendChild(createVideoCard(video, isMusicPl));
        }
        body.appendChild(grid);
      }

      section.appendChild(body);
    }

    return section;
  };

  ownPlaylists.forEach((pl, index) => {
    listWrap.appendChild(buildPlaylistSection(pl, index, ownPlaylists, false));
  });

  // ライブラリに保存された再生リストは「ライブラリ」1つの蛇腹グループにまとめる
  if (savedLibraryPlaylists.length > 0) {
    const groupCollapsed = collapsedMap[SAVED_LIBRARY_GROUP_ID] ?? true;
    const groupSection = document.createElement('section');
    groupSection.className = 'ytc-pl-section ytc-pl-library-group';
    groupSection.dataset.playlistId = SAVED_LIBRARY_GROUP_ID;
    groupSection.classList.toggle('ytc-pl-collapsed', groupCollapsed);

    const groupHeader = document.createElement('div');
    groupHeader.className = 'ytc-pl-header';

    const chevron = document.createElement('span');
    chevron.className = 'ytc-pl-chevron';
    chevron.textContent = groupCollapsed ? '▶' : '▼';

    const title = document.createElement('span');
    title.className = 'ytc-pl-title';
    title.textContent = 'ライブラリ';

    const count = document.createElement('span');
    count.className = 'ytc-pl-count';
    count.textContent = `${savedLibraryPlaylists.length} 件の再生リスト`;

    groupHeader.append(chevron, title, count);
    groupHeader.addEventListener('click', () => {
      if (!groupCollapsed) {
        dispatchTerminatePreview();
      }
      saveCollapsedMap({
        ...collapsedMap,
        [SAVED_LIBRARY_GROUP_ID]: !groupCollapsed,
      });
    });

    groupSection.appendChild(groupHeader);

    if (!groupCollapsed) {
      const groupBody = document.createElement('div');
      groupBody.className = 'ytc-pl-body ytc-pl-library-body';

      // サムネイルカードグリッドでライブラリ一覧を表示
      const libGrid = document.createElement('div');
      libGrid.className = 'ytc-pl-library-grid';

      savedLibraryPlaylists.forEach((pl) => {
        const isSelected = activeLibraryPlaylistId === pl.id;
        const card = document.createElement('div');
        card.className = 'ytc-pl-library-card';
        if (isSelected) {
          card.classList.add('is-active');
        }
        card.addEventListener('click', (e) => {
          if ((e.target as HTMLElement).closest('a')) return;
          if (activeLibraryPlaylistId && activeLibraryPlaylistId !== pl.id) {
            dispatchTerminatePreview();
          }
          activeLibraryPlaylistId = activeLibraryPlaylistId === pl.id ? null : pl.id;
          replaceCustomViewHistory({
            type: 'playlist-deck',
            activeLibraryPlaylistId,
          });
          renderDeck();
        });

        const thumbWrap = document.createElement('div');
        thumbWrap.className = 'ytc-pl-library-thumb-wrap';
        if (pl.thumbnailUrl) {
          const img = document.createElement('img');
          img.className = 'ytc-pl-library-thumb';
          img.src = pl.thumbnailUrl;
          img.alt = '';
          img.loading = 'lazy';
          thumbWrap.appendChild(img);
        }
        if (pl.countText) {
          const badge = document.createElement('span');
          badge.className = 'ytc-pl-library-badge';
          badge.textContent = pl.countText;
          thumbWrap.appendChild(badge);
        }

        const footer = document.createElement('div');
        footer.className = 'ytc-pl-library-card-footer';

        const cardTitle = document.createElement('span');
        cardTitle.className = 'ytc-pl-library-card-title';
        cardTitle.textContent = pl.title;

        const openLink = document.createElement('a');
        openLink.className = 'ytc-pl-ctrl-btn ytc-pl-open-link';
        openLink.href = pl.url;
        openLink.textContent = '↗';
        openLink.title = '元の再生リストページを開く';
        openLink.addEventListener('click', (e) => e.stopPropagation());

        footer.append(cardTitle, openLink);
        card.append(thumbWrap, footer);
        libGrid.appendChild(card);
      });

      groupBody.appendChild(libGrid);

      // 選択中のライブラリ再生リストの動画一覧を下部に展開表示
      const selectedIdx = activeLibraryPlaylistId
        ? savedLibraryPlaylists.findIndex((p) => p.id === activeLibraryPlaylistId)
        : -1;
      if (selectedIdx >= 0) {
        const selectedPl = savedLibraryPlaylists[selectedIdx];
        groupBody.appendChild(
          buildPlaylistSection(selectedPl, selectedIdx, savedLibraryPlaylists, true, true),
        );
      }

      groupSection.appendChild(groupBody);
    }

    listWrap.appendChild(groupSection);
  }

  page.appendChild(listWrap);
  if (settings) {
    lastRenderedStructureKey = getDeckStructureKey(settings);
    applyThumbnailEnhancements(settings);
  }
  if (window.scrollY !== prevScrollY) {
    window.scrollTo(0, prevScrollY);
  }
}

/**
 * カスタム再生リスト画面を開く
 */
function openPlaylistDeck(options?: {
  fromHistory?: boolean;
  activeLibraryPlaylistId?: string | null;
}): void {
  window.dispatchEvent(new CustomEvent('ytc-close-folder-feed'));
  closeSettingsModal();
  closeSubscriptionFoldersPage();

  const prevLibId = activeLibraryPlaylistId;
  if (options?.fromHistory && options.activeLibraryPlaylistId !== undefined) {
    activeLibraryPlaylistId = options.activeLibraryPlaylistId;
  } else if (!options?.fromHistory) {
    pushCustomViewHistory({
      type: 'playlist-deck',
      activeLibraryPlaylistId,
    });
  }

  const wasOpen = deckOpen;
  deckOpen = true;
  document.documentElement.dataset.ytcPlaylistDeckOpen = 'true';
  updateSidebarActiveState();
  const page = ensureCustomPageContainer();
  if (page) {
    page.style.display = 'block';
  }
  window.scrollTo({ top: 0 });
  if (!wasOpen) {
    if (playlistsCache !== null) {
      renderDeck();
    }
    void loadPlaylists(false);
  } else if (options?.fromHistory && prevLibId !== activeLibraryPlaylistId) {
    renderDeck();
  }
}

/**
 * カスタム再生リスト画面を閉じる
 */
export function closePlaylistDeck(): void {
  closeVideoMenu();
  if (!deckOpen && !document.documentElement.dataset.ytcPlaylistDeckOpen) return;
  deckOpen = false;
  delete document.documentElement.dataset.ytcPlaylistDeckOpen;
  dispatchTerminatePreview();
  const page = document.getElementById(CUSTOM_PAGE_ID);
  if (page) {
    page.style.display = 'none';
  }
  updateSidebarActiveState();
}

/**
 * 設定モーダル（一般設定 / Google Drive 同期タブ）を現在画面の中央に開く
 */
function openSettingsPage(): void {
  openSettingsModal('general');
}

/**
 * 左サイドバー（展開・ミニ）に「再生リスト」「設定」ボタンを1つずつ挿入する
 */
function ensureSidebarButtons(): void {
  // 展開サイドバー
  const guideItems = document.querySelector<HTMLElement>(
    'ytd-guide-renderer #sections > ytd-guide-section-renderer:first-of-type > #items',
  );
  if (guideItems) {
    let playlistBtn = guideItems.querySelector<HTMLElement>(`.${SIDEBAR_BTN_CLASS}`);
    if (!playlistBtn) {
      playlistBtn = document.createElement('button');
      (playlistBtn as HTMLButtonElement).type = 'button';
      playlistBtn.className = SIDEBAR_BTN_CLASS;
      playlistBtn.innerHTML = `<span class="ytc-sidebar-icon">${PLAYLIST_ICON_SVG}</span><span class="ytc-sidebar-label">再生リスト</span>`;
      playlistBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openPlaylistDeck();
      });
      guideItems.appendChild(playlistBtn);
    }

    if (!guideItems.querySelector(`.${SIDEBAR_SETTINGS_BTN_CLASS}`)) {
      const settingsBtn = document.createElement('button');
      settingsBtn.type = 'button';
      settingsBtn.className = SIDEBAR_SETTINGS_BTN_CLASS;
      settingsBtn.title = '設定（Google Drive 同期）';
      settingsBtn.innerHTML = `<span class="ytc-sidebar-icon">${SETTINGS_ICON_SVG}</span><span class="ytc-sidebar-label">設定</span>`;
      settingsBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openSettingsPage();
      });
      const subsSection = guideItems.querySelector<HTMLElement>('#ytc-sidebar-subs-section');
      if (subsSection) {
        subsSection.insertAdjacentElement('afterend', settingsBtn);
      } else {
        playlistBtn.insertAdjacentElement('afterend', settingsBtn);
      }
    }
  }

  // ミニサイドバー
  const miniItems = document.querySelector<HTMLElement>('ytd-mini-guide-renderer #items');
  if (miniItems) {
    let miniPlaylistBtn = miniItems.querySelector<HTMLElement>(`.${MINI_SIDEBAR_BTN_CLASS}`);
    if (!miniPlaylistBtn) {
      miniPlaylistBtn = document.createElement('button');
      (miniPlaylistBtn as HTMLButtonElement).type = 'button';
      miniPlaylistBtn.className = MINI_SIDEBAR_BTN_CLASS;
      miniPlaylistBtn.title = '再生リスト';
      miniPlaylistBtn.innerHTML = `<span class="ytc-sidebar-icon">${PLAYLIST_ICON_SVG}</span><span class="ytc-mini-sidebar-label">再生リスト</span>`;
      miniPlaylistBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openPlaylistDeck();
      });
      miniItems.appendChild(miniPlaylistBtn);
    }

    if (!miniItems.querySelector(`.${MINI_SIDEBAR_SETTINGS_BTN_CLASS}`)) {
      const miniSettingsBtn = document.createElement('button');
      miniSettingsBtn.type = 'button';
      miniSettingsBtn.className = MINI_SIDEBAR_SETTINGS_BTN_CLASS;
      miniSettingsBtn.title = '設定（Google Drive 同期）';
      miniSettingsBtn.innerHTML = `<span class="ytc-sidebar-icon">${SETTINGS_ICON_SVG}</span><span class="ytc-mini-sidebar-label">設定</span>`;
      miniSettingsBtn.addEventListener('click', (e) => {
        e.preventDefault();
        e.stopPropagation();
        openSettingsPage();
      });
      miniPlaylistBtn.insertAdjacentElement('afterend', miniSettingsBtn);
    }
  }

  updateSidebarActiveState();
}

/**
 * 左サイドバーボタンの挿入およびカスタム再生リスト画面の同期を行う
 */
export function applyPlaylistDeck(
  settings: ExtensionSettings,
  onUpdateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  latestSettings = settings;
  latestUpdateCallback = onUpdateSettings;
  ensureSyncListeners();
  ensureSidebarButtons();
  if (!deckOpen) return;

  const nextKey = getDeckStructureKey(settings);
  if (nextKey !== lastRenderedStructureKey) {
    renderDeck();
  } else {
    updateDeckColumnIndicator(settings.gridColumns);
  }
}
