import type { AuthHealthInfo } from '../../background/googleAuthClient';
import type { StorageGcResult, StorageHealthReport } from '../../background/storageGcService';
import {
  STORAGE_GC_RETENTION_OPTIONS,
  StorageGcRetentionDays,
} from '../../shared/types';
import { getLazyStyleStatus } from '../lazyStyles';
import {
  clearDiagnosticLogs,
  getDiagnosticLogs,
  runSelectorHealthCheck,
  SelectorHealthResult,
} from '../selectors';
import { createCard, createSelectRow, el, formatDateTime, SettingsTabContext } from './helpers';

/** バックグラウンドから取得するヘルスチェック情報（秘匿情報は一切含めない） */
export interface HealthCheckReport {
  storage: StorageHealthReport;
  auth: AuthHealthInfo;
  sync: {
    status: string;
    lastSyncedAt: number | null;
    localUpdatedAt: number;
    remoteUpdatedAt: number | null;
    lastError: string | null;
    hasManifestOAuth: boolean;
    hasCustomClientId: boolean;
    autoSyncEnabled: boolean;
  };
}

export interface HealthCheckTabDeps {
  report: HealthCheckReport | null;
  loading: boolean;
  gcBusy: boolean;
  notice: { kind: 'success' | 'warning' | 'error'; text: string } | null;
  onRefreshReport: () => void;
  onRunGcNow: (retentionDays: StorageGcRetentionDays) => void;
  onSetNotice: (next: { kind: 'success' | 'warning' | 'error'; text: string } | null) => void;
}

const RETENTION_OPTIONS: ReadonlyArray<{ value: string; label: string }> =
  STORAGE_GC_RETENTION_OPTIONS.map((days) => ({
    value: String(days),
    label: days === 0 ? '無制限（自動削除しない）' : `${days}日`,
  }));

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function getSelectorStatusMeta(status: SelectorHealthResult['status']): {
  label: string;
  cls: string;
} {
  switch (status) {
    case 'ok':
      return { label: 'OK', cls: 'is-ok' };
    case 'fallback':
      return { label: 'フォールバック', cls: 'is-warn' };
    case 'ng':
      return { label: 'NG', cls: 'is-ng' };
    case 'skipped':
    default:
      return { label: '対象外', cls: 'is-skip' };
  }
}

function getSyncStatusText(status: string): string {
  switch (status) {
    case 'synced':
      return '同期済み';
    case 'syncing':
      return '同期中';
    case 'conflict':
      return '日時差あり';
    case 'error':
      return 'エラー';
    case 'unconfigured':
      return 'OAuth 未設定';
    default:
      return '待機中';
  }
}

function buildDiagnosticPayload(report: HealthCheckReport | null) {
  const version =
    typeof chrome !== 'undefined' && chrome.runtime?.getManifest
      ? chrome.runtime.getManifest().version
      : 'unknown';
  const selectors = runSelectorHealthCheck();
  const lazyStyles = getLazyStyleStatus();
  const logs = getDiagnosticLogs();

  return {
    generatedAt: new Date().toISOString(),
    extensionVersion: version,
    page: {
      host: location.hostname,
      path: location.pathname,
    },
    storage: report?.storage ?? null,
    sync: report?.sync ?? null,
    auth: report?.auth ?? null,
    lazyStyles,
    selectors,
    recentLogs: logs.slice(0, 50).map((item) => ({
      time: new Date(item.timestamp).toISOString(),
      level: item.level,
      source: item.source,
      message: item.message,
      detail: item.detail ?? null,
    })),
  };
}

function formatMarkdownReport(payload: ReturnType<typeof buildDiagnosticPayload>): string {
  const lines: string[] = [
    '# KubeDeck 診断レポート',
    `- 出力日時: ${payload.generatedAt}`,
    `- 拡張機能バージョン: ${payload.extensionVersion}`,
    `- 対象ページ: ${payload.page.host}${payload.page.path}`,
    '',
    '## ストレージ使用量',
  ];

  if (payload.storage) {
    const pct = ((payload.storage.totalBytes / payload.storage.quotaBytes) * 100).toFixed(1);
    lines.push(
      `- 総使用量: ${formatBytes(payload.storage.totalBytes)} / ${formatBytes(payload.storage.quotaBytes)} (${pct}%)`,
      `- キー数: ${payload.storage.keyCount}`,
      '- 上位キー:',
      ...payload.storage.topKeys
        .slice(0, 8)
        .map((k) => `  - \`${k.key}\` (${k.label}): ${formatBytes(k.bytes)}`),
    );
    if (payload.storage.lastGc) {
      lines.push(
        `- 最終GC: ${new Date(payload.storage.lastGc.runAt).toLocaleString('ja-JP')} (削除 ${payload.storage.lastGc.removedItems}件 / 約${formatBytes(payload.storage.lastGc.freedBytesApprox)})`,
      );
    }
  } else {
    lines.push('- 未取得');
  }

  lines.push('', '## Google Drive 同期 & 認証状態');
  if (payload.sync && payload.auth) {
    lines.push(
      `- 同期状態: ${getSyncStatusText(payload.sync.status)}`,
      `- 最終同期: ${formatDateTime(payload.sync.lastSyncedAt)}`,
      `- エラー: ${payload.sync.lastError ?? 'なし'}`,
      `- アクセストークン: ${payload.auth.hasAccessToken ? '有効' : '未保持/期限切れ'}`,
      `- リフレッシュトークン: ${payload.auth.hasRefreshToken ? '保持あり' : 'なし'}`,
      `- 認証方式: ${payload.auth.authMode}`,
    );
  } else {
    lines.push('- 未取得');
  }

  lines.push('', '## 遅延CSS状態');
  for (const s of payload.lazyStyles) {
    lines.push(`- ${s.label}: ${s.injected ? '注入済み' : '未注入'} (${formatBytes(s.bytes)})`);
  }

  lines.push('', '## YouTube セレクタ疎通チェック');
  for (const s of payload.selectors) {
    const meta = getSelectorStatusMeta(s.status);
    lines.push(
      `- [${meta.label}] ${s.label} (\`${s.key}\`)${s.matchedSelector ? ` → \`${s.matchedSelector}\`` : ''}`,
    );
  }

  lines.push('', `## 直近の内部エラー・警告ログ (${payload.recentLogs.length}件)`);
  if (payload.recentLogs.length === 0) {
    lines.push('- なし');
  } else {
    for (const log of payload.recentLogs.slice(0, 20)) {
      lines.push(`- [${log.level}] ${log.time} (${log.source}): ${log.message}`);
    }
  }

  return lines.join('\n');
}

function formatLastGcSummary(lastGc: StorageGcResult | null): string {
  if (!lastGc) return 'まだ実行されていません';
  const base = `${formatDateTime(lastGc.runAt)}（削除 ${lastGc.removedItems}件 / 約 ${formatBytes(lastGc.freedBytesApprox)} 解放）`;
  return lastGc.details.length > 0 ? `${base} — ${lastGc.details.join(' / ')}` : base;
}

/**
 * 設定モーダル「ヘルスチェック」タブを構築する
 */
export function buildHealthCheckTab(
  ctx: SettingsTabContext,
  deps: HealthCheckTabDeps,
): HTMLElement {
  const container = el('div', 'ytc-modal-stack');
  const { report, loading, gcBusy, notice } = deps;

  if (notice) {
    container.appendChild(el('div', `ytc-modal-notice is-${notice.kind}`, notice.text));
  }

  // 1. ストレージ使用量 & 自動クリーンアップ（GC）
  const storageCard = createCard(
    'ストレージ使用量 & 自動クリーンアップ',
    'chrome.storage.local の肥大化状況を確認し、古いキャッシュや履歴を自動整理します。',
  );
  const currentRetention = ctx.settings.storageGc?.retentionDays ?? 90;

  if (loading && !report) {
    storageCard.appendChild(el('p', 'ytc-modal-card-desc', '診断情報を読み込んでいます...'));
  } else if (report?.storage) {
    const st = report.storage;
    const ratio = Math.min(100, Math.round((st.totalBytes / st.quotaBytes) * 1000) / 10);

    const summary = el('div', 'ytc-hc-storage-summary');
    summary.append(
      el('strong', '', `${formatBytes(st.totalBytes)} / ${formatBytes(st.quotaBytes)} (${ratio}%)`),
      el('span', 'ytc-hc-muted', `キー数: ${st.keyCount}`),
    );
    storageCard.appendChild(summary);

    const bar = el('div', 'ytc-hc-progress-bar');
    const fill = el('div', `ytc-hc-progress-fill${ratio >= 80 ? ' is-warn' : ''}`);
    fill.style.width = `${Math.max(1, ratio)}%`;
    bar.appendChild(fill);
    storageCard.appendChild(bar);

    const rankList = el('div', 'ytc-hc-list');
    for (const item of st.topKeys.slice(0, 8)) {
      const row = el('div', 'ytc-hc-row');
      const left = el('div', 'ytc-hc-row-main');
      left.append(
        el('span', 'ytc-hc-row-title', item.label),
        el('span', 'ytc-hc-row-sub', item.key),
      );
      row.append(left, el('span', 'ytc-hc-row-value', formatBytes(item.bytes)));
      rankList.appendChild(row);
    }
    storageCard.appendChild(rankList);

    storageCard.appendChild(
      createSelectRow({
        label: '自動クリーンアップ保持期間',
        help: '1日1回・起動時に保持期間を超えた古い履歴やキャッシュを整理します（ピン留め項目は保護）',
        value: String(currentRetention),
        options: RETENTION_OPTIONS,
        onChange: (val) => {
          const parsed = Number(val) as StorageGcRetentionDays;
          ctx.updateSettings({ storageGc: { retentionDays: parsed } });
          ctx.rerender();
        },
      }),
    );

    const gcInfo = el('div', 'ytc-hc-row-sub', `最終実行: ${formatLastGcSummary(st.lastGc)}`);
    gcInfo.style.marginTop = '8px';
    storageCard.appendChild(gcInfo);
  }

  const storageActions = el('div', 'ytc-hc-actions');
  const gcBtn = el(
    'button',
    'ytc-modal-btn is-primary',
    gcBusy ? 'クリーンアップ実行中...' : '今すぐクリーンアップ実行',
  );
  gcBtn.type = 'button';
  gcBtn.disabled = gcBusy;
  gcBtn.addEventListener('click', () => deps.onRunGcNow(currentRetention));

  const refreshBtn = el('button', 'ytc-modal-btn', loading ? '更新中...' : '診断情報を再取得');
  refreshBtn.type = 'button';
  refreshBtn.disabled = loading;
  refreshBtn.addEventListener('click', () => deps.onRefreshReport());
  storageActions.append(gcBtn, refreshBtn);
  storageCard.appendChild(storageActions);
  container.appendChild(storageCard);

  // 2. Google Drive 同期 & 認証状態
  const syncCard = createCard(
    'Google Drive 同期 & トークン状態',
    '認証トークン文字列やクライアントシークレットは診断表示・レポートには含まれません。',
  );
  if (report) {
    const syncList = el('div', 'ytc-hc-list');
    const addKv = (label: string, value: string, badgeCls?: string) => {
      const row = el('div', 'ytc-hc-row');
      row.appendChild(el('span', 'ytc-hc-row-title', label));
      row.appendChild(el('span', badgeCls ? `ytc-hc-badge ${badgeCls}` : 'ytc-hc-row-value', value));
      syncList.appendChild(row);
    };
    const isSyncErr = report.sync.status === 'error' || Boolean(report.sync.lastError);
    addKv(
      '同期ステータス',
      getSyncStatusText(report.sync.status),
      isSyncErr ? 'is-ng' : report.sync.status === 'synced' ? 'is-ok' : 'is-skip',
    );
    addKv('最終同期日時', formatDateTime(report.sync.lastSyncedAt));
    addKv('直近エラー', report.sync.lastError ?? 'なし', report.sync.lastError ? 'is-ng' : 'is-ok');
    addKv(
      'アクセストークン',
      report.auth.hasAccessToken ? '有効' : '未保持 / 期限切れ',
      report.auth.hasAccessToken ? 'is-ok' : 'is-warn',
    );
    addKv(
      'リフレッシュトークン',
      report.auth.hasRefreshToken ? '保持あり（自動更新可）' : 'なし',
      report.auth.hasRefreshToken ? 'is-ok' : 'is-skip',
    );
    if (report.auth.expiresAt) {
      addKv('トークン有効期限', formatDateTime(report.auth.expiresAt));
    }
    syncCard.appendChild(syncList);
  } else {
    syncCard.appendChild(el('p', 'ytc-modal-card-desc', '同期状態を読み込んでいます...'));
  }
  container.appendChild(syncCard);

  // 3. YouTube セレクタ疎通チェック
  const selCard = createCard(
    'YouTube セレクタ疎通チェック',
    `現在のページ（${location.pathname}）で主要 DOM セレクタが取得できるかを検証します。`,
  );
  const selResults = runSelectorHealthCheck();
  const selList = el('div', 'ytc-hc-list');
  for (const res of selResults) {
    const meta = getSelectorStatusMeta(res.status);
    const row = el('div', 'ytc-hc-row');
    const left = el('div', 'ytc-hc-row-main');
    left.append(
      el('span', 'ytc-hc-row-title', `${res.label} (${res.key})`),
      el('span', 'ytc-hc-row-sub', res.matchedSelector ?? `スコープ: ${res.scope}`),
    );
    row.append(left, el('span', `ytc-hc-badge ${meta.cls}`, meta.label));
    selList.appendChild(row);
  }
  selCard.appendChild(selList);

  const selActions = el('div', 'ytc-hc-actions');
  const recheckBtn = el('button', 'ytc-modal-btn', '再チェック');
  recheckBtn.type = 'button';
  recheckBtn.addEventListener('click', () => ctx.rerender());
  selActions.appendChild(recheckBtn);
  selCard.appendChild(selActions);
  container.appendChild(selCard);

  // 4. 直近の内部エラー・警告ログ & 診断レポート出力
  const logs = getDiagnosticLogs();
  const logCard = createCard(
    '直近の内部エラー・警告ログ & 診断レポート',
    'Antigravity 等へそのまま貼り付けられる形式で診断レポートをコピーできます（秘匿情報は除外）。',
  );

  const copyActions = el('div', 'ytc-hc-actions');
  const copyMdBtn = el('button', 'ytc-modal-btn is-primary', '診断レポートをコピー (Markdown)');
  copyMdBtn.type = 'button';
  copyMdBtn.addEventListener('click', () => {
    const text = formatMarkdownReport(buildDiagnosticPayload(report));
    void navigator.clipboard
      .writeText(text)
      .then(() => deps.onSetNotice({ kind: 'success', text: '診断レポート（Markdown）をコピーしました。' }))
      .catch(() => deps.onSetNotice({ kind: 'error', text: 'クリップボードへのコピーに失敗しました。' }));
  });

  const copyJsonBtn = el('button', 'ytc-modal-btn', 'JSONでコピー');
  copyJsonBtn.type = 'button';
  copyJsonBtn.addEventListener('click', () => {
    const text = JSON.stringify(buildDiagnosticPayload(report), null, 2);
    void navigator.clipboard
      .writeText(text)
      .then(() => deps.onSetNotice({ kind: 'success', text: '診断レポート（JSON）をコピーしました。' }))
      .catch(() => deps.onSetNotice({ kind: 'error', text: 'クリップボードへのコピーに失敗しました。' }));
  });

  const clearLogBtn = el('button', 'ytc-modal-btn', 'ログをクリア');
  clearLogBtn.type = 'button';
  clearLogBtn.disabled = logs.length === 0;
  clearLogBtn.addEventListener('click', () => {
    clearDiagnosticLogs();
    deps.onSetNotice({ kind: 'success', text: '内部診断ログをクリアしました。' });
  });

  copyActions.append(copyMdBtn, copyJsonBtn, clearLogBtn);
  logCard.appendChild(copyActions);

  const logBox = el('div', 'ytc-hc-log-box');
  if (logs.length === 0) {
    logBox.appendChild(el('div', 'ytc-hc-row-sub', '記録されているエラー・警告ログはありません。'));
  } else {
    for (const item of logs.slice(0, 30)) {
      const line = el('div', `ytc-hc-log-item is-${item.level}`);
      const time = new Date(item.timestamp).toLocaleTimeString('ja-JP');
      line.append(
        el('span', 'ytc-hc-log-head', `[${item.level.toUpperCase()}] ${time} (${item.source})`),
        el('span', 'ytc-hc-log-msg', item.message),
      );
      logBox.appendChild(line);
    }
  }
  logCard.appendChild(logBox);
  container.appendChild(logCard);

  return container;
}
