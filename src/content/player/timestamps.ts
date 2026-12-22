import {
  getCachedDescriptionTranslation,
  shouldTranslateToJapanese,
  translateDescriptionToJapanese,
} from '../descriptionTranslator';
import { PlayerSettings } from '../../shared/types';
import { fetchVideoMetaFromMain } from './playerBridge';
import {
  formatSecondsToTime,
  getMainVideo,
  getMoviePlayer,
  parseTimeTextToSeconds,
  PlayerTimestampItem,
} from './types';

const TS_BTN_CLASS = 'ytc-ts-btn';
const TS_POPUP_CLASS = 'ytc-ts-popup';
const TIME_REGEX = /(?:^|[^\d:])((?:\d{1,2}:)?\d{1,2}:\d{2})(?=$|[^\d:])/;
const TIME_GLOBAL_REGEX = /(?:\d{1,2}:)?\d{1,2}:\d{2}/g;

let currentVideoId = '';
let enabled = true;
let commentItems: PlayerTimestampItem[] = [];
let chapterItems: PlayerTimestampItem[] = [];
let popupOpen = false;
let toolbarBtn: HTMLButtonElement | null = null;
let popupEl: HTMLElement | null = null;
let outsideClickHandler: ((e: MouseEvent) => void) | null = null;
let keydownHandler: ((e: KeyboardEvent) => void) | null = null;
let lastMetaFetchVideoId = '';

/**
 * 概要欄テキストからチャプター候補行をフォールバック抽出する
 */
function parseDescriptionChapters(description: string, duration: number): PlayerTimestampItem[] {
  if (!description) return [];
  const lines = description.split(/\r?\n/);
  const items: PlayerTimestampItem[] = [];
  const seen = new Set<number>();

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    const match = line.match(TIME_REGEX);
    if (!match) continue;
    const timeText = match[1];
    const seconds = parseTimeTextToSeconds(timeText);
    if (seconds === null) continue;
    if (duration > 0 && seconds > duration) continue;
    if (seen.has(seconds)) continue;

    let label = line.replace(timeText, '').replace(/^[\s\-–—|:：・]+/, '').replace(/[\s\-–—|:：・]+$/, '').trim();
    if (!label) label = '(チャプター)';
    seen.add(seconds);
    items.push({
      seconds,
      timeText: formatSecondsToTime(seconds),
      label,
      source: 'chapter',
    });
  }

  items.sort((a, b) => a.seconds - b.seconds);
  // 2件以上あり、先頭が 0:00〜0:15 以内のときのみチャプターとみなす
  if (items.length >= 2 && items[0].seconds <= 15) {
    return items;
  }
  return [];
}

/**
 * DOM 上のチャプターパネル（ytd-macro-markers-list-item-renderer）からチャプターを抽出する
 */
function extractChaptersFromDom(duration: number): PlayerTimestampItem[] {
  const nodes = document.querySelectorAll<HTMLElement>(
    'ytd-macro-markers-list-item-renderer, ytd-macro-markers-list-renderer #contents a',
  );
  const items: PlayerTimestampItem[] = [];
  const seen = new Set<string>();

  nodes.forEach((node) => {
    const titleEl = node.querySelector<HTMLElement>('h4.macro-markers, #details h4, #title');
    const timeEl = node.querySelector<HTMLElement>('#time, .macro-markers-time');
    const title = titleEl?.textContent?.trim() ?? '';
    const timeText = timeEl?.textContent?.trim() ?? '';
    if (!title || !timeText) return;
    const seconds = parseTimeTextToSeconds(timeText);
    if (seconds === null) return;
    if (duration > 0 && seconds > duration) return;
    const key = `${seconds}:${title}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push({
      seconds,
      timeText: formatSecondsToTime(seconds),
      label: title,
      source: 'chapter',
    });
  });

  items.sort((a, b) => a.seconds - b.seconds);
  return items;
}

/**
 * コメント欄からタイムスタンプ付きコメントを抽出する
 */
function extractCommentTimestamps(duration: number): PlayerTimestampItem[] {
  const threads = document.querySelectorAll<HTMLElement>(
    'ytd-comment-thread-renderer, ytd-comment-view-model',
  );
  const items: PlayerTimestampItem[] = [];
  const seen = new Set<string>();

  const pushItem = (seconds: number, rawLabel: string): void => {
    if (!Number.isFinite(seconds) || seconds < 0) return;
    if (duration > 0 && seconds > duration) return;
    const sec = Math.floor(seconds);
    const cleaned = rawLabel
      .replace(/^[\s\-–—|:：・()\[\]]+/, '')
      .replace(/[\s\-–—|:：・]+$/, '')
      .replace(/\s+/g, ' ')
      .trim();
    const label = cleaned.length > 0 ? cleaned.slice(0, 80) : '(コメント)';
    const key = `${sec}:${label.slice(0, 40)}`;
    if (seen.has(key)) return;
    seen.add(key);
    items.push({
      seconds: sec,
      timeText: formatSecondsToTime(sec),
      label,
      source: 'comment',
    });
  };

  threads.forEach((thread) => {
    const textEl = thread.querySelector<HTMLElement>('#content-text');
    if (!textEl) return;
    const fullText = textEl.innerText || textEl.textContent || '';
    if (!fullText || !TIME_GLOBAL_REGEX.test(fullText)) return;
    TIME_GLOBAL_REGEX.lastIndex = 0;

    const lines = fullText.split(/\r?\n/);
    let foundInLines = false;
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      TIME_GLOBAL_REGEX.lastIndex = 0;
      const matches = [...trimmed.matchAll(TIME_GLOBAL_REGEX)];
      if (matches.length === 0) continue;

      for (let i = 0; i < matches.length; i++) {
        const m = matches[i];
        const timeStr = m[0];
        const sec = parseTimeTextToSeconds(timeStr);
        if (sec === null) continue;
        // 同行に複数タイムスタンプがある場合は次のタイムスタンプまでの間をラベルにする
        if (matches.length === 1) {
          const withoutTime = trimmed.replace(timeStr, '').trim();
          const label = withoutTime || lines.find((l) => l.trim() && !TIME_REGEX.test(l.trim())) || '';
          pushItem(sec, label);
          foundInLines = true;
        } else {
          const startIdx = (m.index ?? 0) + timeStr.length;
          const endIdx = i + 1 < matches.length ? (matches[i + 1].index ?? trimmed.length) : trimmed.length;
          const segText = trimmed.slice(startIdx, endIdx).trim();
          pushItem(sec, segText);
          foundInLines = true;
        }
      }
    }

    // 念のため <a> リンクの &t= からも補完
    if (!foundInLines) {
      const links = textEl.querySelectorAll<HTMLAnchorElement>('a[href*="t="]');
      links.forEach((a) => {
        const labelTime = a.textContent?.trim() ?? '';
        const sec = parseTimeTextToSeconds(labelTime);
        if (sec === null) return;
        const label = fullText.replace(labelTime, '').trim();
        pushItem(sec, label);
      });
    }
  });

  items.sort((a, b) => a.seconds - b.seconds);
  return items;
}

/**
 * ツールバーボタンを挿入または更新する
 */
function ensureToolbarButton(): HTMLButtonElement | null {
  const rightControls = document.querySelector<HTMLElement>('#movie_player .ytp-right-controls');
  if (!rightControls) return null;

  if (toolbarBtn && toolbarBtn.isConnected && rightControls.contains(toolbarBtn)) {
    return toolbarBtn;
  }

  const existing = rightControls.querySelector<HTMLButtonElement>(`.${TS_BTN_CLASS}`);
  if (existing) {
    toolbarBtn = existing;
    return existing;
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ytp-button ${TS_BTN_CLASS}`;
  btn.title = 'タイムスタンプ・チャプター一覧';
  btn.setAttribute('aria-label', 'タイムスタンプ・チャプター一覧');
  btn.style.display = 'none';
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePopup();
  });

  rightControls.insertBefore(btn, rightControls.firstChild);
  toolbarBtn = btn;
  return btn;
}

function updateToolbarButton(): void {
  const btn = ensureToolbarButton();
  if (!btn) return;
  const total = commentItems.length + chapterItems.length;
  if (!enabled || total === 0) {
    btn.style.display = 'none';
    if (popupOpen) closePopup();
    return;
  }
  btn.style.display = 'inline-flex';
  btn.textContent = `⏱ ${total}`;
  btn.classList.toggle('is-active', popupOpen);
  btn.title = `コメント ${commentItems.length}件 / チャプター ${chapterItems.length}件`;
}

function closePopup(): void {
  popupOpen = false;
  if (popupEl) {
    popupEl.remove();
    popupEl = null;
  }
  if (outsideClickHandler) {
    document.removeEventListener('mousedown', outsideClickHandler, true);
    outsideClickHandler = null;
  }
  if (keydownHandler) {
    document.removeEventListener('keydown', keydownHandler, true);
    keydownHandler = null;
  }
  toolbarBtn?.classList.remove('is-active');
}

function renderSection(
  container: HTMLElement,
  heading: string,
  items: PlayerTimestampItem[],
): void {
  if (items.length === 0) return;

  const header = document.createElement('div');
  header.className = 'ytc-ts-section-header';
  header.textContent = heading;
  container.appendChild(header);

  for (const item of items) {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'ytc-ts-row';
    row.title = item.label;

    const timeSpan = document.createElement('span');
    timeSpan.className = 'ytc-ts-time';
    timeSpan.textContent = item.timeText;

    const labelSpan = document.createElement('span');
    labelSpan.className = 'ytc-ts-label';

    const cached = getCachedDescriptionTranslation(item.label);
    labelSpan.textContent = cached?.isTranslated ? cached.translatedText : item.label;

    row.append(timeSpan, labelSpan);
    row.addEventListener('click', (e) => {
      e.stopPropagation();
      const video = getMainVideo();
      if (video) {
        video.currentTime = item.seconds;
      }
      closePopup();
    });

    container.appendChild(row);

    // 外国語ラベルを自動日本語翻訳
    if (!cached && shouldTranslateToJapanese(item.label)) {
      void translateDescriptionToJapanese(item.label).then((res) => {
        if (!res.isTranslated || !labelSpan.isConnected) return;
        labelSpan.textContent = res.translatedText;
        row.title = `原文: ${item.label}`;
      });
    }
  }
}

function openPopup(): void {
  const player = getMoviePlayer();
  if (!player) return;
  const total = commentItems.length + chapterItems.length;
  if (total === 0) return;

  closePopup();
  popupOpen = true;

  const popup = document.createElement('div');
  popup.className = TS_POPUP_CLASS;
  popup.addEventListener('click', (e) => e.stopPropagation());
  popup.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });

  renderSection(popup, '--コメント----------', commentItems);
  renderSection(popup, '--チャプター-------', chapterItems);

  const footer = document.createElement('div');
  footer.className = 'ytc-ts-footer-line';
  footer.textContent = '---------------------';
  popup.appendChild(footer);

  player.appendChild(popup);
  popupEl = popup;
  toolbarBtn?.classList.add('is-active');

  outsideClickHandler = (e: MouseEvent) => {
    const target = e.target as Node | null;
    if (!target) return;
    if (popupEl?.contains(target) || toolbarBtn?.contains(target)) return;
    closePopup();
  };
  keydownHandler = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      closePopup();
    }
  };
  document.addEventListener('mousedown', outsideClickHandler, true);
  document.addEventListener('keydown', keydownHandler, true);
}

function togglePopup(): void {
  if (popupOpen) {
    closePopup();
  } else {
    openPopup();
  }
}

/**
 * 動画メタ情報（チャプター）とコメント欄タイムスタンプを更新する
 */
export function updateTimestamps(videoId: string, playerSettings: PlayerSettings): void {
  enabled = playerSettings.timestampsEnabled;
  if (!videoId) {
    resetTimestamps();
    return;
  }

  if (videoId !== currentVideoId) {
    currentVideoId = videoId;
    commentItems = [];
    chapterItems = [];
    lastMetaFetchVideoId = '';
    closePopup();
  }

  if (!enabled) {
    updateToolbarButton();
    return;
  }

  const video = getMainVideo();
  const duration = video && Number.isFinite(video.duration) ? video.duration : 0;

  if (lastMetaFetchVideoId !== videoId) {
    lastMetaFetchVideoId = videoId;
    void fetchVideoMetaFromMain().then((meta) => {
      if (!meta || currentVideoId !== videoId) return;
      if (meta.chapters.length > 0) {
        chapterItems = meta.chapters;
      } else {
        const fromDom = extractChaptersFromDom(meta.duration || duration);
        chapterItems =
          fromDom.length > 0
            ? fromDom
            : parseDescriptionChapters(meta.shortDescription, meta.duration || duration);
      }
      updateToolbarButton();
    });
  } else if (chapterItems.length === 0) {
    const fromDom = extractChaptersFromDom(duration);
    if (fromDom.length > 0) {
      chapterItems = fromDom;
    }
  }

  commentItems = extractCommentTimestamps(duration);
  updateToolbarButton();
}

export function resetTimestamps(): void {
  currentVideoId = '';
  lastMetaFetchVideoId = '';
  commentItems = [];
  chapterItems = [];
  closePopup();
  if (toolbarBtn) {
    toolbarBtn.style.display = 'none';
  }
}
