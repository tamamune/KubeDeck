import {
  BackupPreviewResult,
  BackupSnapshotMeta,
  KubeDeckBackupEnvelope,
  validateAndPreviewBackup,
} from '../../shared/backupTypes';
import { loadResumeWatchList, loadWatchStats } from '../../shared/storage';
import { ExtensionSettings } from '../../shared/types';
import { createCard, el, formatDateTime } from './helpers';

export interface BackupSectionDeps {
  settings: ExtensionSettings;
  onSetNotice: (next: { kind: 'success' | 'warning' | 'error'; text: string } | null) => void;
  onRerender: () => void;
}

// モジュール内状態（モーダルが開いている間のプレビュー・スナップショット表示用）
let snapshotMeta: BackupSnapshotMeta | null = null;
let snapshotLoaded = false;
let busy = false;
let pendingRawPayload: unknown = null;
let pendingPreview: Extract<BackupPreviewResult, { ok: true }> | null = null;
let pendingFileName = '';

function formatReason(reason: BackupSnapshotMeta['reason']): string {
  return reason === 'drive-pull' ? 'Drive同期の上書き前' : 'ローカルインポート前';
}

function sendRuntimeMessage<T>(msg: Record<string, unknown>): Promise<T> {
  return new Promise((resolve, reject) => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      reject(new Error('拡張機能バックグラウンドに接続できませんでした。'));
      return;
    }
    chrome.runtime.sendMessage(msg, (response: T) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message ?? '通信エラーが発生しました。'));
        return;
      }
      resolve(response);
    });
  });
}

function buildFileName(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `kubedeck-backup-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
}

function refreshSnapshotMeta(onRerender: () => void): void {
  void sendRuntimeMessage<{ ok: boolean; meta: BackupSnapshotMeta | null }>({
    type: 'KUBEDECK_BACKUP_GET_SNAPSHOT',
  })
    .then((res) => {
      snapshotMeta = res?.meta ?? null;
      snapshotLoaded = true;
      onRerender();
    })
    .catch(() => {
      snapshotLoaded = true;
    });
}

function downloadJson(data: unknown, fileName: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * ローカルバックアップ（エクスポート／検証付きインポート／直前世代ロールバック）カードを構築する
 */
export function buildBackupSection(deps: BackupSectionDeps): HTMLElement {
  if (!snapshotLoaded) {
    refreshSnapshotMeta(deps.onRerender);
  }

  const card = createCard(
    'ローカルバックアップ & ロールバック',
    '設定・フォルダ構造・スマートフォルダ・タグ・視聴統計・プロファイル・ショートカットを1つの JSON に保存／復元します（APIキー等の秘匿情報は含みません）。',
  );

  const actions = el('div', 'ytc-hc-actions');

  // 1. エクスポートボタン
  const exportBtn = el(
    'button',
    'ytc-modal-btn is-primary',
    busy ? '処理中...' : 'JSON エクスポート',
  );
  exportBtn.type = 'button';
  exportBtn.disabled = busy;
  exportBtn.addEventListener('click', () => {
    busy = true;
    deps.onRerender();
    void sendRuntimeMessage<{ ok: boolean; envelope?: KubeDeckBackupEnvelope; error?: string }>({
      type: 'KUBEDECK_BACKUP_EXPORT',
    })
      .then((res) => {
        if (!res?.ok || !res.envelope) {
          deps.onSetNotice({ kind: 'error', text: res?.error ?? 'エクスポートに失敗しました。' });
          return;
        }
        downloadJson(res.envelope, buildFileName());
        deps.onSetNotice({ kind: 'success', text: 'バックアップ JSON をダウンロードしました。' });
      })
      .catch((err: unknown) => {
        deps.onSetNotice({
          kind: 'error',
          text: err instanceof Error ? err.message : 'エクスポートに失敗しました。',
        });
      })
      .finally(() => {
        busy = false;
        deps.onRerender();
      });
  });

  // 2. インポート用ファイル選択
  const fileInput = document.createElement('input');
  fileInput.type = 'file';
  fileInput.accept = '.json,application/json';
  fileInput.style.display = 'none';
  fileInput.addEventListener('change', () => {
    const file = fileInput.files?.[0];
    fileInput.value = '';
    if (!file) return;
    void (async () => {
      try {
        const text = await file.text();
        const parsed: unknown = JSON.parse(text);
        const [watchStats, resumeWatchList] = await Promise.all([
          loadWatchStats(),
          loadResumeWatchList(),
        ]);
        const preview = validateAndPreviewBackup(parsed, {
          settings: deps.settings,
          watchStats,
          resumeWatchList,
        });
        if (!preview.ok) {
          pendingRawPayload = null;
          pendingPreview = null;
          pendingFileName = '';
          deps.onSetNotice({ kind: 'error', text: preview.error });
          return;
        }
        pendingRawPayload = parsed;
        pendingPreview = preview;
        pendingFileName = file.name;
        deps.onSetNotice(null);
      } catch {
        pendingRawPayload = null;
        pendingPreview = null;
        pendingFileName = '';
        deps.onSetNotice({ kind: 'error', text: 'JSON ファイルの解析に失敗しました。' });
      } finally {
        deps.onRerender();
      }
    })();
  });

  const importSelectBtn = el('button', 'ytc-modal-btn', 'JSON ファイルを選択してインポート');
  importSelectBtn.type = 'button';
  importSelectBtn.disabled = busy;
  importSelectBtn.addEventListener('click', () => fileInput.click());

  actions.append(exportBtn, importSelectBtn, fileInput);
  card.appendChild(actions);

  // 3. インポート差分プレビュー
  if (pendingPreview) {
    const box = el('div', 'ytc-backup-preview');
    box.appendChild(
      el(
        'div',
        'ytc-backup-preview-title',
        `インポート確認: ${pendingFileName}（スキーマ v${pendingPreview.schemaVersion}）`,
      ),
    );
    if (pendingPreview.exportedAt > 0) {
      box.appendChild(
        el('div', 'ytc-hc-row-sub', `出力日時: ${formatDateTime(pendingPreview.exportedAt)}`),
      );
    }
    for (const w of pendingPreview.warnings) {
      box.appendChild(el('div', 'ytc-modal-notice is-warning', w));
    }

    const rows: Array<{ label: string; cur: number; next: number }> = [
      { label: 'フォルダ', cur: pendingPreview.current.folders, next: pendingPreview.incoming.folders },
      { label: 'スマートフォルダ', cur: pendingPreview.current.smartFolders, next: pendingPreview.incoming.smartFolders },
      { label: '収集タグ', cur: pendingPreview.current.tags, next: pendingPreview.incoming.tags },
      { label: 'プレイヤープロファイル', cur: pendingPreview.current.profiles, next: pendingPreview.incoming.profiles },
      { label: 'ショートカット', cur: pendingPreview.current.shortcuts, next: pendingPreview.incoming.shortcuts },
      { label: '視聴統計（月数）', cur: pendingPreview.current.watchStatsMonths, next: pendingPreview.incoming.watchStatsMonths },
      { label: '続きから再生', cur: pendingPreview.current.resumeItems, next: pendingPreview.incoming.resumeItems },
    ];

    const table = el('div', 'ytc-backup-diff-grid');
    for (const r of rows) {
      const diff = r.next - r.cur;
      const diffText = diff === 0 ? '±0' : diff > 0 ? `+${diff}` : String(diff);
      const row = el('div', 'ytc-backup-diff-row');
      row.append(
        el('span', 'ytc-hc-row-title', r.label),
        el('span', 'ytc-hc-row-value', `${r.cur} → ${r.next} (${diffText})`),
      );
      table.appendChild(row);
    }
    box.appendChild(table);

    const previewActions = el('div', 'ytc-hc-actions');
    const confirmBtn = el('button', 'ytc-modal-btn is-primary', 'この内容でインポートを実行');
    confirmBtn.type = 'button';
    confirmBtn.disabled = busy;
    confirmBtn.addEventListener('click', () => {
      if (!pendingRawPayload) return;
      busy = true;
      deps.onRerender();
      void sendRuntimeMessage<{
        ok: boolean;
        message?: string;
        error?: string;
        snapshotMeta?: BackupSnapshotMeta;
      }>({
        type: 'KUBEDECK_BACKUP_IMPORT',
        payload: pendingRawPayload,
      })
        .then((res) => {
          if (!res?.ok) {
            deps.onSetNotice({ kind: 'error', text: res?.error ?? 'インポートに失敗しました。' });
            return;
          }
          if (res.snapshotMeta) snapshotMeta = res.snapshotMeta;
          pendingRawPayload = null;
          pendingPreview = null;
          pendingFileName = '';
          deps.onSetNotice({
            kind: 'success',
            text: res.message ?? 'バックアップをインポートしました。',
          });
        })
        .catch((err: unknown) => {
          deps.onSetNotice({
            kind: 'error',
            text: err instanceof Error ? err.message : 'インポートに失敗しました。',
          });
        })
        .finally(() => {
          busy = false;
          deps.onRerender();
        });
    });

    const cancelBtn = el('button', 'ytc-modal-btn', 'キャンセル');
    cancelBtn.type = 'button';
    cancelBtn.addEventListener('click', () => {
      pendingRawPayload = null;
      pendingPreview = null;
      pendingFileName = '';
      deps.onRerender();
    });

    previewActions.append(confirmBtn, cancelBtn);
    box.appendChild(previewActions);
    card.appendChild(box);
  }

  // 4. 直前世代ロールバック領域
  const snapBox = el('div', 'ytc-backup-snapshot-row');
  if (snapshotMeta) {
    const info = el('div', 'ytc-hc-row-main');
    info.append(
      el('span', 'ytc-hc-row-title', `直前世代スナップショット: ${formatReason(snapshotMeta.reason)}`),
      el(
        'span',
        'ytc-hc-row-sub',
        `${formatDateTime(snapshotMeta.createdAt)}（フォルダ ${snapshotMeta.counts.folders} / タグ ${snapshotMeta.counts.tags} / 統計 ${snapshotMeta.counts.watchStatsMonths}か月）`,
      ),
    );
    const rollbackBtn = el('button', 'ytc-modal-btn is-danger', '直前の状態に戻す');
    rollbackBtn.type = 'button';
    rollbackBtn.disabled = busy;
    rollbackBtn.addEventListener('click', () => {
      busy = true;
      deps.onRerender();
      void sendRuntimeMessage<{ ok: boolean; message?: string; error?: string }>({
        type: 'KUBEDECK_BACKUP_ROLLBACK',
      })
        .then((res) => {
          if (!res?.ok) {
            deps.onSetNotice({ kind: 'error', text: res?.error ?? 'ロールバックに失敗しました。' });
            return;
          }
          deps.onSetNotice({
            kind: 'success',
            text: res.message ?? '直前の状態へロールバックしました。',
          });
        })
        .catch((err: unknown) => {
          deps.onSetNotice({
            kind: 'error',
            text: err instanceof Error ? err.message : 'ロールバックに失敗しました。',
          });
        })
        .finally(() => {
          busy = false;
          deps.onRerender();
        });
    });
    snapBox.append(info, rollbackBtn);
  } else {
    snapBox.appendChild(
      el(
        'span',
        'ytc-hc-row-sub',
        'ロールバック用スナップショット: まだありません（Drive同期やインポートの上書き前に自動作成されます）',
      ),
    );
  }
  card.appendChild(snapBox);

  return card;
}
