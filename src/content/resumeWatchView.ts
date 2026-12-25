import { saveResumeWatchList } from '../shared/storage';
import { ResumeWatchEntry } from '../shared/types';
import { formatSecondsToTime } from './player/types';

function formatRemaining(entry: ResumeWatchEntry): string {
  if (entry.durationSec <= 0) {
    return `${formatSecondsToTime(entry.currentTimeSec)} まで視聴`;
  }
  const rem = Math.max(0, entry.durationSec - entry.currentTimeSec);
  return `残り ${formatSecondsToTime(rem)}`;
}

/**
 * 視聴中リストのカード一覧を指定コンテナに描画する（再生リストデッキ上部セクション用）
 */
export function renderResumeWatchCards(
  container: HTMLElement,
  entries: ResumeWatchEntry[],
  onListChanged: (next: ResumeWatchEntry[]) => void,
): void {
  container.innerHTML = '';
  if (entries.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'ytc-resume-empty';
    empty.textContent =
      '視聴中（途中まで見た）動画はまだありません。30分以上の長尺動画やピン留めした動画が自動で記録されます。';
    container.appendChild(empty);
    return;
  }

  const grid = document.createElement('div');
  grid.className = 'ytc-resume-grid';

  for (const entry of entries) {
    const pct =
      entry.durationSec > 0
        ? Math.min(100, Math.max(0, Math.round((entry.currentTimeSec / entry.durationSec) * 100)))
        : 0;

    const card = document.createElement('article');
    card.className = 'ytc-resume-card';

    const thumbLink = document.createElement('a');
    thumbLink.className = 'ytc-resume-thumb';
    thumbLink.href = `/watch?v=${encodeURIComponent(entry.videoId)}`;

    const img = document.createElement('img');
    img.src = entry.thumbnailUrl || `https://i.ytimg.com/vi/${entry.videoId}/hqdefault.jpg`;
    img.alt = entry.title;
    img.loading = 'lazy';
    thumbLink.appendChild(img);

    const timeBadge = document.createElement('span');
    timeBadge.className = 'ytc-resume-time-badge';
    timeBadge.textContent =
      entry.durationSec > 0
        ? `${formatSecondsToTime(entry.currentTimeSec)} / ${formatSecondsToTime(entry.durationSec)}`
        : formatSecondsToTime(entry.currentTimeSec);
    thumbLink.appendChild(timeBadge);

    if (entry.pinned) {
      const pinBadge = document.createElement('span');
      pinBadge.className = 'ytc-resume-pin-badge';
      pinBadge.textContent = 'PIN';
      thumbLink.appendChild(pinBadge);
    }

    const barTrack = document.createElement('div');
    barTrack.className = 'ytc-resume-bar-track';
    const barFill = document.createElement('div');
    barFill.className = 'ytc-resume-bar-fill';
    barFill.style.width = `${pct}%`;
    barTrack.appendChild(barFill);
    thumbLink.appendChild(barTrack);

    const body = document.createElement('div');
    body.className = 'ytc-resume-body';

    const titleLink = document.createElement('a');
    titleLink.className = 'ytc-resume-title';
    titleLink.href = `/watch?v=${encodeURIComponent(entry.videoId)}`;
    titleLink.textContent = entry.title;

    const meta = document.createElement('div');
    meta.className = 'ytc-resume-meta';
    meta.textContent = `${entry.channelTitle ? `${entry.channelTitle} ・ ` : ''}${formatRemaining(entry)}`;

    const foot = document.createElement('div');
    foot.className = 'ytc-resume-foot';
    const pctText = document.createElement('span');
    pctText.className = 'ytc-resume-pct';
    pctText.textContent = `${pct}%`;

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'ytc-resume-del-btn';
    delBtn.textContent = '削除';
    delBtn.addEventListener('click', () => {
      const next = entries.filter((item) => item.videoId !== entry.videoId);
      void saveResumeWatchList(next).then((saved) => onListChanged(saved));
    });

    foot.append(pctText, delBtn);
    body.append(titleLink, meta, foot);
    card.append(thumbLink, body);
    grid.appendChild(card);
  }

  container.appendChild(grid);
}
