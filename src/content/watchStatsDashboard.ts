import { loadWatchStats } from '../shared/storage';
import {
  ChannelWatchStat,
  ExtensionSettings,
  WatchStatsStore,
} from '../shared/types';

let selectedPeriod = 'all';

function formatWatchDuration(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}時間${m}分`;
  if (m > 0) return `${m}分`;
  return `${sec}秒`;
}

function getRecent12Months(): string[] {
  const now = new Date();
  const list: string[] = [];
  for (let i = 0; i < 12; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    list.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return list;
}

function normalizeKey(raw: string): string {
  return raw.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
}

function aggregateByPeriod(
  store: WatchStatsStore,
  period: string,
): ChannelWatchStat[] {
  const byCh = new Map<string, ChannelWatchStat>();
  const months = period === 'all' ? Object.keys(store.monthly) : [period];
  for (const ym of months) {
    const chMap = store.monthly[ym];
    if (!chMap) continue;
    for (const [chId, stat] of Object.entries(chMap)) {
      const prev = byCh.get(chId);
      if (prev) {
        prev.totalWatchSec += stat.totalWatchSec;
        prev.videoCount += stat.videoCount;
        prev.completedCount += stat.completedCount;
        if (stat.lastWatchedAt >= prev.lastWatchedAt) {
          prev.lastWatchedAt = stat.lastWatchedAt;
          prev.channelTitle = stat.channelTitle || prev.channelTitle;
        }
      } else {
        byCh.set(chId, { ...stat });
      }
    }
  }
  return Array.from(byCh.values()).sort((a, b) => b.totalWatchSec - a.totalWatchSec);
}

function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function exportJson(store: WatchStatsStore): void {
  downloadTextFile(
    `kubedeck-watch-stats-${selectedPeriod}.json`,
    JSON.stringify(store, null, 2),
    'application/json;charset=utf-8',
  );
}

function exportCsv(stats: ChannelWatchStat[], period: string): void {
  const header = ['channelId', 'channelTitle', 'totalWatchSec', 'videoCount', 'completedCount', 'completionRatePct'];
  const rows = stats.map((s) => {
    const rate = s.videoCount > 0 ? Math.round((s.completedCount / s.videoCount) * 100) : 0;
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    return [esc(s.channelId), esc(s.channelTitle), s.totalWatchSec, s.videoCount, s.completedCount, rate].join(',');
  });
  const csv = `\uFEFF${header.join(',')}\n${rows.join('\n')}`;
  downloadTextFile(`kubedeck-watch-stats-${period}.csv`, csv, 'text/csv;charset=utf-8');
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/**
 * 視聴統計・傾向ダッシュボードを指定要素内に描画する
 */
export function renderWatchStatsDashboard(
  container: HTMLElement,
  settings: ExtensionSettings,
): void {
  container.innerHTML = '';
  const loadingEl = el('div', 'ytc-modal-empty', '視聴統計を読み込んでいます...');
  container.appendChild(loadingEl);

  void loadWatchStats().then((store) => {
    container.innerHTML = '';
    const root = el('div', 'ytc-modal-section-stack');

    // ヘッダー・期間セレクタ・エクスポート
    const headCard = el('section', 'ytc-modal-card');
    const headRow = el('div', 'ytc-modal-card-header-row');
    headRow.appendChild(el('h3', 'ytc-modal-card-title', '視聴統計・傾向ダッシュボード'));

    const controls = el('div', 'ytc-stats-controls');
    const monthSelect = document.createElement('select');
    monthSelect.className = 'ytc-modal-input ytc-stats-select';
    const allOpt = document.createElement('option');
    allOpt.value = 'all';
    allOpt.textContent = '全期間合計';
    allOpt.selected = selectedPeriod === 'all';
    monthSelect.appendChild(allOpt);
    for (const ym of getRecent12Months()) {
      const o = document.createElement('option');
      o.value = ym;
      o.textContent = ym;
      o.selected = selectedPeriod === ym;
      monthSelect.appendChild(o);
    }
    monthSelect.addEventListener('change', () => {
      selectedPeriod = monthSelect.value;
      renderWatchStatsDashboard(container, settings);
    });

    const stats = aggregateByPeriod(store, selectedPeriod);

    const jsonBtn = el('button', 'ytc-modal-btn', 'JSON出力');
    jsonBtn.type = 'button';
    jsonBtn.addEventListener('click', () => exportJson(store));

    const csvBtn = el('button', 'ytc-modal-btn', 'CSV出力');
    csvBtn.type = 'button';
    csvBtn.addEventListener('click', () => exportCsv(stats, selectedPeriod));

    controls.append(monthSelect, jsonBtn, csvBtn);
    headRow.appendChild(controls);
    headCard.appendChild(headRow);

    // 集計計算
    const totalSec = stats.reduce((sum, s) => sum + s.totalWatchSec, 0);
    const totalVideos = stats.reduce((sum, s) => sum + s.videoCount, 0);
    const totalCompleted = stats.reduce((sum, s) => sum + s.completedCount, 0);
    const avgRate = totalVideos > 0 ? Math.round((totalCompleted / totalVideos) * 100) : 0;

    // フォルダ別集計
    const folderTotals = new Map<string, number>();
    const folders = settings.subscriptionFolders.folders;
    for (const s of stats) {
      const candidates = [normalizeKey(`/channel/${s.channelId}`), normalizeKey(s.channelId)];
      const matched = folders.find((f) =>
        f.channelKeys.some((k) => candidates.includes(normalizeKey(k))),
      );
      const label = matched ? matched.name : '未分類';
      folderTotals.set(label, (folderTotals.get(label) ?? 0) + s.totalWatchSec);
    }
    const folderRows = Array.from(folderTotals.entries())
      .map(([name, sec]) => ({ name, sec }))
      .sort((a, b) => b.sec - a.sec);
    const topFolder = folderRows[0]?.name ?? '-';

    // サマリ KPI カード4枚
    const kpiGrid = el('div', 'ytc-stats-kpi-grid');
    for (const kpi of [
      { label: '総視聴時間', value: formatWatchDuration(totalSec) },
      { label: '視聴本数', value: `${totalVideos} 本` },
      { label: '平均完走率', value: `${avgRate}%` },
      { label: '最も見たフォルダ', value: topFolder },
    ]) {
      const card = el('div', 'ytc-stats-kpi-card');
      card.append(el('div', 'ytc-stats-kpi-label', kpi.label), el('div', 'ytc-stats-kpi-value', kpi.value));
      kpiGrid.appendChild(card);
    }
    headCard.appendChild(kpiGrid);
    root.appendChild(headCard);

    // フォルダ別視聴時間バーチャート
    const folderCard = el('section', 'ytc-modal-card');
    folderCard.appendChild(el('h3', 'ytc-modal-card-title', 'フォルダ別視聴時間'));
    if (folderRows.length === 0 || totalSec === 0) {
      folderCard.appendChild(el('div', 'ytc-modal-empty', 'まだ視聴統計データがありません。'));
    } else {
      const maxF = folderRows[0].sec || 1;
      const list = el('div', 'ytc-stats-bar-list');
      for (const fr of folderRows.slice(0, 12)) {
        const pctShare = Math.round((fr.sec / totalSec) * 100);
        const pctWidth = Math.max(2, Math.round((fr.sec / maxF) * 100));
        const row = el('div', 'ytc-stats-bar-row');
        row.appendChild(el('span', 'ytc-stats-bar-name', fr.name));
        const track = el('div', 'ytc-stats-bar-track');
        const fill = el('div', 'ytc-stats-bar-fill');
        fill.style.width = `${pctWidth}%`;
        track.appendChild(fill);
        row.append(track, el('span', 'ytc-stats-bar-val', `${formatWatchDuration(fr.sec)} (${pctShare}%)`));
        list.appendChild(row);
      }
      folderCard.appendChild(list);
    }
    root.appendChild(folderCard);

    // チャンネル別ランキング Top 15
    const chCard = el('section', 'ytc-modal-card');
    chCard.appendChild(el('h3', 'ytc-modal-card-title', 'チャンネル別ランキング Top 15'));
    if (stats.length === 0) {
      chCard.appendChild(el('div', 'ytc-modal-empty', 'まだ視聴統計データがありません。'));
    } else {
      const top15 = stats.slice(0, 15);
      const maxCh = top15[0].totalWatchSec || 1;
      const list = el('div', 'ytc-stats-bar-list');
      top15.forEach((s, idx) => {
        const pctWidth = Math.max(2, Math.round((s.totalWatchSec / maxCh) * 100));
        const rate = s.videoCount > 0 ? Math.round((s.completedCount / s.videoCount) * 100) : 0;
        const row = el('div', 'ytc-stats-bar-row');
        row.appendChild(el('span', 'ytc-stats-bar-name', `${idx + 1}. ${s.channelTitle || s.channelId}`));
        const track = el('div', 'ytc-stats-bar-track');
        const fill = el('div', 'ytc-stats-bar-fill is-ch');
        fill.style.width = `${pctWidth}%`;
        track.appendChild(fill);
        row.append(
          track,
          el('span', 'ytc-stats-bar-val', `${formatWatchDuration(s.totalWatchSec)} / ${s.videoCount}本 / 完走${rate}%`),
        );
        list.appendChild(row);
      });
      chCard.appendChild(list);
    }
    root.appendChild(chCard);

    // 時間帯別バー／ヒートマップ（0時〜23時）
    const hourCard = el('section', 'ytc-modal-card');
    hourCard.appendChild(el('h3', 'ytc-modal-card-title', '時間帯別の視聴傾向（0時〜23時）'));
    const hourValues = Array.from({ length: 24 }, (_, h) => store.hourlyWatchSec[String(h)] ?? 0);
    const maxHour = Math.max(1, ...hourValues);
    const chart = el('div', 'ytc-stats-hour-chart');
    hourValues.forEach((sec, h) => {
      const col = el('div', 'ytc-stats-hour-col');
      const bar = el('div', 'ytc-stats-hour-bar');
      const ratio = sec / maxHour;
      bar.style.height = `${sec > 0 ? Math.max(8, Math.round(ratio * 100)) : 2}%`;
      bar.style.opacity = sec > 0 ? String(0.3 + ratio * 0.7) : '0.15';
      bar.title = `${h}時台: ${formatWatchDuration(sec)}`;
      col.append(bar, el('span', 'ytc-stats-hour-label', String(h)));
      chart.appendChild(col);
    });
    hourCard.appendChild(chart);
    root.appendChild(hourCard);

    container.appendChild(root);
  });
}
