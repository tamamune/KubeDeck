import { ExtensionSettings } from '../shared/types';
import { extractVideoMeta } from './feedFilter';

const CARD_SELECTOR = [
  'ytd-rich-item-renderer',
  'ytd-video-renderer',
  'ytd-grid-video-renderer',
  'yt-lockup-view-model',
].join(', ');

const ACTIONS_BAR_CLASS = 'ytc-feed-card-actions';
const SPOILER_COVER_CLASS = 'ytc-spoiler-cover';
const TEMP_MUTE_24H_MS = 24 * 60 * 60 * 1000;

let latestSettings: ExtensionSettings | null = null;
let latestUpdateCallback: ((patch: Partial<ExtensionSettings>) => void) | null = null;

function findThumbHost(card: HTMLElement): HTMLElement | null {
  return card.querySelector<HTMLElement>(
    'ytd-thumbnail, yt-thumbnail-view-model, #thumbnail',
  );
}

function addHiddenVideoId(videoId: string): void {
  if (!latestSettings || !latestUpdateCallback || !videoId) return;
  const ff = latestSettings.feedFilter;
  if (ff.hiddenVideoIds.includes(videoId)) return;
  latestUpdateCallback({
    feedFilter: {
      ...ff,
      hiddenVideoIds: [...ff.hiddenVideoIds, videoId].slice(-500),
    },
  });
}

function toggleMarkedWatchedVideoId(videoId: string): void {
  if (!latestSettings || !latestUpdateCallback || !videoId) return;
  const ff = latestSettings.feedFilter;
  const exists = ff.markedWatchedVideoIds.includes(videoId);
  const next = exists
    ? ff.markedWatchedVideoIds.filter((id) => id !== videoId)
    : [...ff.markedWatchedVideoIds, videoId].slice(-500);
  latestUpdateCallback({
    feedFilter: {
      ...ff,
      markedWatchedVideoIds: next,
    },
  });
}

function addTempMuteChannel24h(channelName: string): void {
  if (!latestSettings || !latestUpdateCallback || !channelName) return;
  const ff = latestSettings.feedFilter;
  const trimmed = channelName.trim();
  if (!trimmed) return;
  const now = Date.now();
  const filtered = ff.temporaryMutes.filter(
    (m) => m.expiresAt > now && !(m.kind === 'channel' && m.value.toLowerCase() === trimmed.toLowerCase()),
  );
  latestUpdateCallback({
    feedFilter: {
      ...ff,
      temporaryMutes: [
        ...filtered,
        {
          id: `ch_${now}`,
          kind: 'channel' as const,
          value: trimmed,
          expiresAt: now + TEMP_MUTE_24H_MS,
        },
      ].slice(-100),
    },
  });
}

function matchesSpoilerKeyword(title: string, keywords: string[]): string | null {
  if (!title || keywords.length === 0) return null;
  const lower = title.toLowerCase();
  for (const kw of keywords) {
    if (kw && lower.includes(kw.toLowerCase())) {
      return kw;
    }
  }
  return null;
}

function ensureActionBar(
  card: HTMLElement,
  thumbHost: HTMLElement,
  videoId: string,
  channelName: string,
  isMarkedWatched: boolean,
): void {
  let bar = card.querySelector<HTMLElement>(`.${ACTIONS_BAR_CLASS}`);
  if (!bar) {
    bar = document.createElement('div');
    bar.className = ACTIONS_BAR_CLASS;
    bar.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
    });

    const hideBtn = document.createElement('button');
    hideBtn.type = 'button';
    hideBtn.className = 'ytc-feed-card-act-btn';
    hideBtn.dataset.ytcAct = 'hide';
    hideBtn.title = 'この動画を非表示';
    hideBtn.textContent = '✕';
    hideBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const vid = bar?.dataset.ytcVideoId ?? '';
      if (vid) addHiddenVideoId(vid);
    });

    const watchedBtn = document.createElement('button');
    watchedBtn.type = 'button';
    watchedBtn.className = 'ytc-feed-card-act-btn';
    watchedBtn.dataset.ytcAct = 'watched';
    watchedBtn.title = '視聴済みマークを切り替え';
    watchedBtn.textContent = '✓';
    watchedBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const vid = bar?.dataset.ytcVideoId ?? '';
      if (vid) toggleMarkedWatchedVideoId(vid);
    });

    const muteBtn = document.createElement('button');
    muteBtn.type = 'button';
    muteBtn.className = 'ytc-feed-card-act-btn';
    muteBtn.dataset.ytcAct = 'mute24h';
    muteBtn.title = 'このチャンネルを24時間一時ミュート';
    muteBtn.textContent = '🔇';
    muteBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const ch = bar?.dataset.ytcChannel ?? '';
      if (ch) addTempMuteChannel24h(ch);
    });

    bar.append(hideBtn, watchedBtn, muteBtn);
    if (getComputedStyle(thumbHost).position === 'static') {
      thumbHost.style.position = 'relative';
    }
    thumbHost.appendChild(bar);
  }

  bar.dataset.ytcVideoId = videoId;
  bar.dataset.ytcChannel = channelName;

  const watchedBtn = bar.querySelector<HTMLButtonElement>('[data-ytc-act="watched"]');
  if (watchedBtn) {
    watchedBtn.classList.toggle('is-active', isMarkedWatched);
  }
  const muteBtn = bar.querySelector<HTMLButtonElement>('[data-ytc-act="mute24h"]');
  if (muteBtn) {
    muteBtn.style.display = channelName ? '' : 'none';
  }
}

function ensureSpoilerCover(card: HTMLElement, thumbHost: HTMLElement, matchedKw: string): void {
  card.dataset.ytcSpoilerBlur = 'true';
  if (card.dataset.ytcSpoilerRevealed === 'true') return;

  let cover = thumbHost.querySelector<HTMLButtonElement>(`.${SPOILER_COVER_CLASS}`);
  if (!cover) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = SPOILER_COVER_CLASS;
    btn.textContent = `ネタバレ防止（${matchedKw}）\nクリックで表示`;
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      card.dataset.ytcSpoilerRevealed = 'true';
      btn.remove();
    });
    if (getComputedStyle(thumbHost).position === 'static') {
      thumbHost.style.position = 'relative';
    }
    thumbHost.appendChild(btn);
    cover = btn;
  }
}

/**
 * フィードカード単位のワンクリック非表示・視聴済みマーク・24h一時ミュート・ネタバレぼかし・ホバープレビュー抑止を適用する
 */
export function applyFeedCardControls(
  settings: ExtensionSettings,
  updateSettings: (patch: Partial<ExtensionSettings>) => void,
  root: ParentNode = document,
): void {
  latestSettings = settings;
  latestUpdateCallback = updateSettings;

  const ff = settings.feedFilter;
  if (ff.disableHoverPreview) {
    document.documentElement.dataset.ytcDisableHoverPreview = 'true';
  } else {
    delete document.documentElement.dataset.ytcDisableHoverPreview;
  }

  const watchedSet = new Set(ff.markedWatchedVideoIds);
  const spoilerKeywords = ff.spoilerKeywords;
  const hasSpoilerKeywords = spoilerKeywords.length > 0;

  const cards = root.querySelectorAll<HTMLElement>(CARD_SELECTOR);
  cards.forEach((card) => {
    // 二重適用を防止（親カード内の yt-lockup-view-model はスキップ）
    if (
      card.matches('yt-lockup-view-model') &&
      card.parentElement?.closest('ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer')
    ) {
      return;
    }

    const meta = extractVideoMeta(card);
    if (!meta.videoId) return;

    const isMarkedWatched = watchedSet.has(meta.videoId);
    if (isMarkedWatched) {
      card.dataset.ytcMarkedWatched = 'true';
    } else if (card.dataset.ytcMarkedWatched) {
      delete card.dataset.ytcMarkedWatched;
    }

    const thumbHost = findThumbHost(card);
    if (!thumbHost) return;

    ensureActionBar(card, thumbHost, meta.videoId, meta.channel, isMarkedWatched);

    if (hasSpoilerKeywords) {
      const hit = matchesSpoilerKeyword(meta.title, spoilerKeywords);
      if (hit) {
        ensureSpoilerCover(card, thumbHost, hit);
      } else {
        delete card.dataset.ytcSpoilerBlur;
        thumbHost.querySelector(`.${SPOILER_COVER_CLASS}`)?.remove();
      }
    } else if (card.dataset.ytcSpoilerBlur) {
      delete card.dataset.ytcSpoilerBlur;
      delete card.dataset.ytcSpoilerRevealed;
      thumbHost.querySelector(`.${SPOILER_COVER_CLASS}`)?.remove();
    }
  });
}
