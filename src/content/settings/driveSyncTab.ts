import {
  DRIVE_SYNC_FILE_NAME,
  DRIVE_SYNC_SCOPE,
  DriveSyncStatus,
  EXCLUDED_DATA_CATALOG,
  formatTimestampDiff,
  hasTimestampConflict,
  SYNCABLE_SETTINGS_CATALOG,
  SyncMessageRequest,
  SyncStatusSnapshot,
} from '../../shared/syncTypes';
import { ExtensionSettings } from '../../shared/types';
import { buildBackupSection } from './backupSection';
import {
  createCard,
  createCollapsibleCard,
  createToggleRow,
  el,
  formatDateTime,
} from './helpers';

export interface DriveSyncTabDeps {
  settings: ExtensionSettings;
  snapshot: SyncStatusSnapshot | null;
  busy: boolean;
  notice: { kind: 'success' | 'warning' | 'error'; text: string } | null;
  clientIdDraft: string;
  clientSecretDraft: string;
  onChangeClientId: (val: string) => void;
  onChangeClientSecret: (val: string) => void;
  onRunAction: (request: SyncMessageRequest, successFallback?: string) => Promise<void>;
  onSetNotice: (notice: { kind: 'success' | 'warning' | 'error'; text: string } | null) => void;
  onRerender: () => void;
}

function getStatusLabel(status: DriveSyncStatus): string {
  switch (status) {
    case 'synced':
      return '同期済み';
    case 'syncing':
      return '同期中...';
    case 'conflict':
      return '要確認（日時差あり）';
    case 'error':
      return 'エラー';
    case 'unconfigured':
      return 'OAuth 未設定';
    case 'idle':
    default:
      return '待機中';
  }
}

/**
 * タブ5「データ・同期」を構築する
 */
export function buildDriveSyncTab(deps: DriveSyncTabDeps): HTMLElement {
  const container = el('div', 'ytc-modal-stack');
  const { snapshot, busy, notice } = deps;

  if (!snapshot) {
    const loadingCard = createCard('Google Drive 同期', '同期状態を読み込んでいます...');
    container.appendChild(loadingCard);
    return container;
  }

  const state = snapshot.state;
  const hasConflict = hasTimestampConflict(
    state.localUpdatedAt,
    state.remoteUpdatedAt,
  );
  const effectiveStatus: DriveSyncStatus =
    busy ? 'syncing' : hasConflict && state.status === 'synced' ? 'conflict' : state.status;

  // 1. 同期ステータス＆操作カード
  const statusCard = el('section', 'ytc-modal-card');
  const statusHead = el('div', 'ytc-modal-status-head');
  statusHead.appendChild(el('h3', 'ytc-modal-card-title', '同期ステータスと操作'));
  statusHead.appendChild(
    el('span', `ytc-modal-status-badge is-${effectiveStatus}`, getStatusLabel(effectiveStatus)),
  );
  statusCard.appendChild(statusHead);

  if (notice) {
    statusCard.appendChild(el('div', `ytc-modal-notice is-${notice.kind}`, notice.text));
  }
  if (state.lastError) {
    statusCard.appendChild(el('div', 'ytc-modal-notice is-error', state.lastError));
  }

  const remoteTs = state.remoteUpdatedAt;
  const localTs = state.localUpdatedAt;
  let newerSide: 'remote' | 'local' | 'same' | 'none' = 'none';
  if (remoteTs !== null && localTs > 0) {
    const diff = remoteTs - localTs;
    if (Math.abs(diff) < 60_000) {
      newerSide = 'same';
    } else {
      newerSide = diff > 0 ? 'remote' : 'local';
    }
  } else if (remoteTs === null && localTs > 0) {
    newerSide = 'local';
  } else if (remoteTs !== null && localTs <= 0) {
    newerSide = 'remote';
  }

  const tsGrid = el('div', 'ytc-modal-ts-grid');
  const addTsBox = (
    label: string,
    ts: number | null,
    side: 'remote' | 'local',
    btnLabel: string,
    onClick: () => void,
  ) => {
    const isNewer = newerSide === side;
    const isOlder = (newerSide === 'remote' || newerSide === 'local') && !isNewer;
    const isSame = newerSide === 'same';

    const box = el('div', `ytc-modal-ts-box${isNewer ? ' is-newer' : ''}`);
    const head = el('div', 'ytc-modal-ts-head');
    head.appendChild(el('div', 'ytc-modal-ts-label', label));
    if (isNewer) {
      head.appendChild(el('span', 'ytc-modal-ts-badge is-newer', '最新'));
    } else if (isOlder) {
      head.appendChild(el('span', 'ytc-modal-ts-badge is-older', '古い'));
    } else if (isSame) {
      head.appendChild(el('span', 'ytc-modal-ts-badge is-same', '同じ'));
    }

    box.append(head, el('div', 'ytc-modal-ts-value', formatDateTime(ts)));
    const btn = el('button', 'ytc-modal-btn', btnLabel);
    btn.type = 'button';
    btn.disabled = busy;
    btn.addEventListener('click', onClick);
    box.appendChild(btn);
    tsGrid.appendChild(box);
  };
  addTsBox('Google Drive 最終更新', remoteTs, 'remote', 'Drive から復元', () => {
    void deps.onRunAction({ type: 'KUBEDECK_SYNC_PULL' }, 'Google Drive から設定を復元しました。');
  });
  addTsBox('ローカル最終更新', localTs, 'local', 'Drive に保存', () => {
    void deps.onRunAction({ type: 'KUBEDECK_SYNC_PUSH' }, 'ローカル設定を Google Drive に保存しました。');
  });
  statusCard.appendChild(tsGrid);

  if (remoteTs !== null && (newerSide === 'local' || newerSide === 'remote')) {
    const absDiff = formatTimestampDiff(Math.abs(remoteTs - localTs));
    const guideText =
      newerSide === 'local'
        ? `ローカルの方が ${absDiff} 新しいです（「Drive に保存」で Google Drive へ反映できます）。`
        : `Google Drive の方が ${absDiff} 新しいです（「Drive から復元」でローカルへ反映できます）。`;
    statusCard.appendChild(el('p', 'ytc-modal-card-desc', guideText));
  } else if (hasConflict && remoteTs !== null) {
    statusCard.appendChild(
      el(
        'p',
        'ytc-modal-card-desc',
        `更新日時の差: ${formatTimestampDiff(remoteTs - localTs)}。上のボタンでどちらを優先するか選択してください。`,
      ),
    );
  }

  const actionRow = el('div', 'ytc-modal-input-row');
  const syncNowBtn = el('button', 'ytc-modal-btn is-primary', busy ? '同期中...' : '今すぐ同期');
  syncNowBtn.type = 'button';
  syncNowBtn.disabled = busy;
  syncNowBtn.addEventListener('click', () => {
    void deps.onRunAction({ type: 'KUBEDECK_SYNC_NOW', interactive: true }, '同期が完了しました。');
  });

  const signOutBtn = el('button', 'ytc-modal-btn is-danger', 'サインアウト');
  signOutBtn.type = 'button';
  signOutBtn.disabled = busy || !snapshot.hasRefreshToken;
  signOutBtn.addEventListener('click', () => {
    void deps.onRunAction({ type: 'KUBEDECK_SYNC_SIGN_OUT' }, 'Google Drive からサインアウトしました。');
  });
  actionRow.append(syncNowBtn, signOutBtn);
  statusCard.appendChild(actionRow);

  statusCard.appendChild(
    createToggleRow(
      '設定変更時に自動で同期する',
      'ファイル名: ' + DRIVE_SYNC_FILE_NAME,
      state.autoSync,
      (autoSync) => {
        void deps.onRunAction({
          type: 'KUBEDECK_SYNC_UPDATE_CONFIG',
          patch: { autoSync },
        });
      },
    ),
  );
  container.appendChild(statusCard);

  // 2. 同期対象／除外データ（折りたたみ）
  const { details: targetDetails, body: targetBody } = createCollapsibleCard(
    '同期する設定・しないデータ',
    'Drive 同期の範囲を確認できます。',
    false,
  );
  const buildScopeSection = (
    title: string,
    items: ReadonlyArray<{ label: string; description: string }>,
    kind: 'included' | 'excluded',
  ): HTMLElement => {
    const section = el('div', 'ytc-sync-scope-section');
    const head = el('div', `ytc-sync-scope-head is-${kind}`);
    head.append(
      el('span', '', title),
      el('span', 'ytc-sync-scope-count', `${items.length} 件`),
    );
    section.appendChild(head);

    const grid = el('div', 'ytc-sync-scope-grid');
    const mark = kind === 'included' ? '✓' : '−';
    for (const item of items) {
      const card = el('div', `ytc-sync-scope-item is-${kind}`);
      const itemHead = el('div', 'ytc-sync-scope-item-head');
      itemHead.append(
        el('span', 'ytc-sync-scope-icon', mark),
        el('span', 'ytc-sync-scope-title', item.label),
      );
      card.append(itemHead, el('p', 'ytc-sync-scope-desc', item.description));
      grid.appendChild(card);
    }
    section.appendChild(grid);
    return section;
  };

  targetBody.append(
    buildScopeSection('同期する設定', SYNCABLE_SETTINGS_CATALOG, 'included'),
    buildScopeSection('同期しないデータ（端末ローカル専用）', EXCLUDED_DATA_CATALOG, 'excluded'),
  );
  container.appendChild(targetDetails);

  // 3. OAuth 2.0 接続設定（折りたたみ）
  const { details: oauthDetails, body: oauthBody } = createCollapsibleCard(
    'OAuth 2.0 接続設定',
    `Google Drive のアプリ専用領域（${DRIVE_SYNC_SCOPE}）のみにアクセスします。`,
    !snapshot.hasManifestOAuth && state.customClientId.trim().length === 0,
  );

  const clientField = el('div', 'ytc-modal-field');
  clientField.appendChild(el('label', 'ytc-modal-field-label', 'クライアント ID'));
  const clientRow = el('div', 'ytc-modal-input-row');
  const clientInput = document.createElement('input');
  clientInput.type = 'text';
  clientInput.id = 'ytc-modal-client-id-input';
  clientInput.className = 'ytc-modal-input';
  clientInput.placeholder = '1234567890-xxxx.apps.googleusercontent.com';
  clientInput.value = deps.clientIdDraft;
  clientInput.disabled = busy;
  clientInput.addEventListener('input', () => deps.onChangeClientId(clientInput.value));

  const saveClientBtn = el('button', 'ytc-modal-btn is-primary', '保存');
  saveClientBtn.type = 'button';
  saveClientBtn.disabled = busy;
  saveClientBtn.addEventListener('click', () => {
    void deps.onRunAction(
      {
        type: 'KUBEDECK_SYNC_UPDATE_CONFIG',
        patch: {
          customClientId: deps.clientIdDraft,
          customClientSecret: deps.clientSecretDraft,
        },
      },
      'OAuth 2.0 接続設定を保存しました。',
    );
  });
  clientRow.append(clientInput, saveClientBtn);
  clientField.appendChild(clientRow);
  oauthBody.appendChild(clientField);

  const secretField = el('div', 'ytc-modal-field');
  secretField.appendChild(el('label', 'ytc-modal-field-label', 'クライアント シークレット（自動再接続用）'));
  const secretInput = document.createElement('input');
  secretInput.type = 'password';
  secretInput.id = 'ytc-modal-client-secret-input';
  secretInput.className = 'ytc-modal-input';
  secretInput.placeholder = 'GOCSPX-xxxxxxxxxxxxxxxxxxxx';
  secretInput.autocomplete = 'off';
  secretInput.value = deps.clientSecretDraft;
  secretInput.disabled = busy;
  secretInput.addEventListener('input', () => deps.onChangeClientSecret(secretInput.value));
  secretField.appendChild(secretInput);
  oauthBody.appendChild(secretField);

  const redirectField = el('div', 'ytc-modal-field');
  redirectField.appendChild(el('span', 'ytc-modal-field-label', '承認済みリダイレクト URI'));
  const redirectRow = el('div', 'ytc-modal-input-row');
  const redirectInput = document.createElement('input');
  redirectInput.type = 'text';
  redirectInput.className = 'ytc-modal-input';
  redirectInput.value = snapshot.redirectUri;
  redirectInput.readOnly = true;
  const copyBtn = el('button', 'ytc-modal-btn', 'コピー');
  copyBtn.type = 'button';
  copyBtn.addEventListener('click', () => {
    void navigator.clipboard
      .writeText(snapshot.redirectUri)
      .then(() => {
        deps.onSetNotice({ kind: 'success', text: 'リダイレクト URI をコピーしました。' });
      })
      .catch(() => {
        deps.onSetNotice({ kind: 'error', text: 'コピーに失敗しました。' });
      });
  });
  redirectRow.append(redirectInput, copyBtn);
  redirectField.appendChild(redirectRow);
  oauthBody.appendChild(redirectField);

  container.appendChild(oauthDetails);
  container.appendChild(
    buildBackupSection({
      settings: deps.settings,
      onSetNotice: deps.onSetNotice,
      onRerender: deps.onRerender,
    }),
  );
  return container;
}
