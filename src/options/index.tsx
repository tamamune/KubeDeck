import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  DRIVE_SYNC_FILE_NAME,
  DRIVE_SYNC_SCOPE,
  DriveSyncStatus,
  EXCLUDED_DATA_CATALOG,
  formatTimestampDiff,
  hasTimestampConflict,
  SYNCABLE_SETTINGS_CATALOG,
  SyncMessageRequest,
  SyncMessageResponse,
  SyncStatusSnapshot,
} from '../shared/syncTypes';
import { subscribeDriveSyncState, subscribeSettings } from '../shared/storage';
import { ExtensionSettings } from '../shared/types';

/**
 * Background Service Worker へメッセージを送信する
 */
function sendSyncMessage(request: SyncMessageRequest): Promise<SyncMessageResponse> {
  return new Promise((resolve) => {
    chrome.runtime.sendMessage(request, (response: SyncMessageResponse | undefined) => {
      if (chrome.runtime.lastError) {
        resolve({
          ok: false,
          error: chrome.runtime.lastError.message ?? '拡張機能バックグラウンドとの通信に失敗しました。',
        });
        return;
      }
      resolve(
        response ?? {
          ok: false,
          error: 'バックグラウンドからの応答が空でした。',
        },
      );
    });
  });
}

/**
 * 同期ステータスの日本語ラベルを返す
 */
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
 * タイムスタンプを日本語日時表記に変換する
 */
function formatDateTime(timestamp: number | null): string {
  if (!timestamp || timestamp <= 0) return 'まだありません';
  return new Date(timestamp).toLocaleString('ja-JP');
}

/**
 * 各設定キーの現在値をユーザー向け文字列へ変換する
 */
function formatSettingPreview(key: string, settings: ExtensionSettings): string {
  switch (key) {
    case 'gridColumns':
      return settings.gridColumns > 0 ? `${settings.gridColumns} 列` : '標準';
    case 'shortsColumns':
      return settings.shortsColumns > 0 ? `${settings.shortsColumns} 列` : '標準';
    case 'playlistOrder':
      return `${settings.playlistOrder.length} 件登録`;
    case 'collapsedPlaylists': {
      const entries = Object.entries(settings.collapsedPlaylists);
      const closedCount = entries.filter(([, closed]) => closed).length;
      return `${entries.length} 件記録（閉: ${closedCount}）`;
    }
    case 'dummyThumbnails':
      return settings.dummyThumbnails ? 'オン' : 'オフ';
    case 'feedFilter': {
      const f = settings.feedFilter;
      const ngCount = f.mutedKeywords.length + f.mutedChannels.length;
      const toggles =
        (f.liveFilter !== 'all' ? 1 : 0) +
        (f.subscriptionFilter !== 'all' ? 1 : 0) +
        (f.hideWatched ? 1 : 0) +
        (f.hideShortsShelf ? 1 : 0) +
        (f.hideMixes ? 1 : 0) +
        (f.hideMembersOnly ? 1 : 0);
      return `並び: ${f.sortMode} / フィルタ: ${toggles}件 / NG: ${ngCount}件`;
    }
    case 'collapsedSubscriptionDates': {
      const entries = Object.entries(settings.collapsedSubscriptionDates);
      const closedCount = entries.filter(([, closed]) => closed).length;
      return `${entries.length} 日記録（閉: ${closedCount}）`;
    }
    case 'subscriptionFolders': {
      const sf = settings.subscriptionFolders;
      const assigned = sf.folders.reduce((sum, f) => sum + f.channelKeys.length, 0);
      return `${sf.folders.length} フォルダ（${assigned} 件分類）`;
    }
    case 'quickAddPlaylistId':
      if (!settings.quickAddPlaylistEnabled) return 'ボタン非表示';
      return settings.quickAddPlaylistTitle || settings.quickAddPlaylistId || '未選択';
    case 'showSubscriptionStatusLine':
      return settings.showSubscriptionStatusLine ? '表示' : '非表示';
    case 'tagCollection':
      return `${settings.tagCollection.tags.length} / ${settings.tagCollection.maxEntries} 件`;
    case 'customNotifications': {
      const cn = settings.customNotifications;
      if (!cn.enabled) return 'オフ';
      return `チャンネル ${cn.channelKeys.length} 件 / キーワード ${cn.keywords.length} 件`;
    }
    case 'hideCreateButton':
      return settings.hideCreateButton ? '非表示' : '表示';
    default:
      return '-';
  }
}

function OptionsApp(): React.JSX.Element {
  const [snapshot, setSnapshot] = useState<SyncStatusSnapshot | null>(null);
  const [clientIdDraft, setClientIdDraft] = useState('');
  const [clientSecretDraft, setClientSecretDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'success' | 'warning' | 'error'; text: string } | null>(null);

  const refreshStatus = useCallback(async () => {
    const res = await sendSyncMessage({ type: 'KUBEDECK_SYNC_GET_STATUS' });
    if (res.ok && res.snapshot) {
      setSnapshot(res.snapshot);
      setClientIdDraft(res.snapshot.state.customClientId);
      setClientSecretDraft(res.snapshot.state.customClientSecret);

      const hasOAuth =
        res.snapshot.hasManifestOAuth || res.snapshot.state.customClientId.trim().length > 0;
      if (hasOAuth) {
        // 表示時点の Google Drive 側タイムスタンプを非対話で取得して更新する
        const refreshed = await sendSyncMessage({
          type: 'KUBEDECK_SYNC_REFRESH_REMOTE',
          interactive: false,
        });
        if (refreshed.ok && refreshed.snapshot) {
          setSnapshot(refreshed.snapshot);
          setClientIdDraft(refreshed.snapshot.state.customClientId);
          setClientSecretDraft(refreshed.snapshot.state.customClientSecret);
        }
      }
    } else if (res.error) {
      setNotice({ kind: 'error', text: res.error });
    }
  }, []);

  useEffect(() => {
    void refreshStatus();

    const unsubState = subscribeDriveSyncState((nextState) => {
      setSnapshot((prev) => (prev ? { ...prev, state: nextState } : prev));
    });
    const unsubSettings = subscribeSettings((nextSettings) => {
      setSnapshot((prev) => (prev ? { ...prev, settings: nextSettings } : prev));
    });

    return () => {
      unsubState();
      unsubSettings();
    };
  }, [refreshStatus]);

  const runAction = async (
    request: SyncMessageRequest,
    fallbackSuccess?: string,
  ): Promise<void> => {
    setBusy(true);
    setNotice(null);
    try {
      const res = await sendSyncMessage(request);
      if (res.snapshot) {
        setSnapshot(res.snapshot);
        setClientIdDraft(res.snapshot.state.customClientId);
        setClientSecretDraft(res.snapshot.state.customClientSecret);
      }
      if (res.ok) {
        const text = res.message ?? fallbackSuccess;
        if (text) {
          setNotice({ kind: res.conflictDetected ? 'warning' : 'success', text });
        }
      } else {
        setNotice({
          kind: 'error',
          text: res.error ?? '処理に失敗しました。',
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCopyRedirectUri = async (): Promise<void> => {
    if (!snapshot?.redirectUri) return;
    try {
      await navigator.clipboard.writeText(snapshot.redirectUri);
      setNotice({ kind: 'success', text: 'リダイレクト URI をクリップボードにコピーしました。' });
    } catch {
      setNotice({ kind: 'error', text: 'コピーに失敗しました。手動で選択してコピーしてください。' });
    }
  };

  if (!snapshot) {
    return (
      <main className="options-container">
        <p className="options-subtitle">読み込み中...</p>
      </main>
    );
  }

  const { state, settings, redirectUri, hasManifestOAuth } = snapshot;
  const hasOAuthConfigured = hasManifestOAuth || state.customClientId.trim().length > 0;
  const conflict = hasTimestampConflict(state.localUpdatedAt, state.remoteUpdatedAt);
  const hasBothTimestamps =
    state.localUpdatedAt > 0 && state.remoteUpdatedAt !== null && state.remoteUpdatedAt > 0;
  const isRemoteNewer =
    hasBothTimestamps && (state.remoteUpdatedAt as number) > state.localUpdatedAt;
  const isLocalNewer =
    hasBothTimestamps && state.localUpdatedAt > (state.remoteUpdatedAt as number);

  return (
    <main className="options-container">
      <header className="options-header">
        <div>
          <h1 className="options-title">KubeDeck — Google Drive 同期設定</h1>
          <p className="options-subtitle">
            YouTube 側で共有される再生リストの中身・視聴履歴以外の KubeDeck 設定をすべて Google Drive で共有します。
          </p>
        </div>
        <span className={`status-badge status-${state.status}`}>
          {getStatusLabel(state.status)}
        </span>
      </header>

      {notice && (
        <div className={`message-banner ${notice.kind}`} role="status">
          {notice.text}
        </div>
      )}

      {state.lastError && !notice && (
        <div className="message-banner error" role="alert">
          直近のエラー: {state.lastError}
        </div>
      )}

      <section className="card">
        <h2>同期ステータスと操作</h2>
        {/* Google Drive とローカルのタイムスタンプ比較および1時間以上誤差時の操作を1つのパネルに統合 */}
        <div className={`timestamp-panel${conflict ? ' is-conflict' : ''}`}>
          {conflict && state.remoteUpdatedAt !== null && (
            <div className="conflict-header" role="alert">
              <div className="conflict-title">
                タイムスタンプに1時間以上の差があります（差: 約{' '}
                {formatTimestampDiff(Math.abs(state.remoteUpdatedAt - state.localUpdatedAt))}）
              </div>
              <div className="conflict-desc">
                {state.remoteUpdatedAt > state.localUpdatedAt
                  ? 'Google Drive 側のデータの方が新しいです。どちらのデータを採用するか選択してください。'
                  : 'ローカル側のデータの方が新しいです。どちらのデータを採用するか選択してください。'}
              </div>
            </div>
          )}

          <div className="timestamp-columns">
            <div className={`timestamp-col${isRemoteNewer ? ' is-newer' : ''}`}>
              <div className="timestamp-col-head">
                <span className="timestamp-label">Google Drive 最終更新</span>
                {isRemoteNewer && <span className="newer-badge">新しい</span>}
              </div>
              <div className="timestamp-value">{formatDateTime(state.remoteUpdatedAt)}</div>
              {conflict && (
                <button
                  type="button"
                  className={`btn timestamp-btn${isRemoteNewer ? ' btn-primary' : ''}`}
                  disabled={busy || !hasOAuthConfigured}
                  onClick={() => {
                    void runAction({ type: 'KUBEDECK_SYNC_PULL', interactive: true });
                  }}
                >
                  Google Drive からダウンロード
                </button>
              )}
            </div>

            <div className={`timestamp-col${isLocalNewer ? ' is-newer' : ''}`}>
              <div className="timestamp-col-head">
                <span className="timestamp-label">ローカル最終更新</span>
                {isLocalNewer && <span className="newer-badge">新しい</span>}
              </div>
              <div className="timestamp-value">{formatDateTime(state.localUpdatedAt)}</div>
              {conflict && (
                <button
                  type="button"
                  className={`btn timestamp-btn${isLocalNewer ? ' btn-primary' : ''}`}
                  disabled={busy || !hasOAuthConfigured}
                  onClick={() => {
                    void runAction({ type: 'KUBEDECK_SYNC_PUSH', interactive: true });
                  }}
                >
                  ローカルからアップロード
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="meta-grid">
          <div className="meta-item">
            <span className="meta-label">最終同期日時</span>
            <span className="meta-value">{formatDateTime(state.lastSyncedAt)}</span>
          </div>
          <div className="meta-item">
            <span className="meta-label">Drive 上の保存先</span>
            <span className="meta-value">
              アプリ専用領域 / <code>{DRIVE_SYNC_FILE_NAME}</code>
            </span>
          </div>
        </div>

        <label className="toggle-row">
          <div>
            <div className="toggle-title">Google Drive 同期を有効にする</div>
            <div className="toggle-help">
              同じ Google アカウントを使う別端末・別プロファイルと KubeDeck 設定を共有します。
            </div>
          </div>
          <input
            type="checkbox"
            checked={state.enabled}
            disabled={busy}
            onChange={(e) => {
              void runAction({
                type: 'KUBEDECK_SYNC_UPDATE_CONFIG',
                patch: { enabled: e.target.checked },
              });
            }}
          />
        </label>

        <label className="toggle-row">
          <div>
            <div className="toggle-title">設定変更時に自動同期する</div>
            <div className="toggle-help">
              列数や再生リストの並び順・開閉状態を変更すると、3秒後に自動で Google Drive へ保存します。
            </div>
          </div>
          <input
            type="checkbox"
            checked={state.autoSync}
            disabled={busy || !state.enabled}
            onChange={(e) => {
              void runAction({
                type: 'KUBEDECK_SYNC_UPDATE_CONFIG',
                patch: { autoSync: e.target.checked },
              });
            }}
          />
        </label>

        <div className="button-row">
          <button
            type="button"
            className="btn btn-primary"
            disabled={busy || !hasOAuthConfigured}
            onClick={() => {
              void runAction({ type: 'KUBEDECK_SYNC_NOW', interactive: true });
            }}
          >
            今すぐ同期
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy || !hasOAuthConfigured}
            onClick={() => {
              void runAction({ type: 'KUBEDECK_SYNC_PUSH', interactive: true });
            }}
          >
            ローカル設定を Drive に保存
          </button>
          <button
            type="button"
            className="btn"
            disabled={busy || !hasOAuthConfigured}
            onClick={() => {
              void runAction({ type: 'KUBEDECK_SYNC_PULL', interactive: true });
            }}
          >
            Drive から設定を復元
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            onClick={() => {
              void runAction({ type: 'KUBEDECK_SYNC_SIGN_OUT' });
            }}
          >
            連携解除
          </button>
        </div>
      </section>

      <section className="card">
        <h2>Google Drive で共有する設定</h2>
        <p className="card-description">
          以下は現在のローカル設定値と、Google Drive に保存・共有される内容の説明です。
        </p>
        <ul className="catalog-list">
          {SYNCABLE_SETTINGS_CATALOG.map((item) => (
            <li key={item.key} className="catalog-item">
              <div className="catalog-item-header">
                <span className="catalog-item-title">{item.label}</span>
                <span className="catalog-item-value">
                  {formatSettingPreview(item.key, settings)}
                </span>
              </div>
              <p className="catalog-item-desc">{item.description}</p>
            </li>
          ))}
        </ul>
        <div className="policy-note">
          <strong>開発ポリシー：</strong>今後 KubeDeck に新しい独自設定を追加する場合も、YouTube 側で共有される再生リスト中身や視聴履歴を除き、すべてこの同期対象に含めます。
        </div>
      </section>

      <section className="card">
        <h2>Google Drive で共有しないデータ</h2>
        <p className="card-description">
          以下のデータは Google Drive には送信・保存されません。
        </p>
        <ul className="catalog-list">
          {EXCLUDED_DATA_CATALOG.map((item) => (
            <li key={item.key} className="catalog-item">
              <div className="catalog-item-header">
                <span className="catalog-item-title">{item.label}</span>
              </div>
              <p className="catalog-item-desc">{item.description}</p>
            </li>
          ))}
        </ul>
      </section>

      {/* 普段使わないためデフォルト折りたたみ・最下部に配置 */}
      <details className="card card-collapsible">
        <summary className="card-summary">
          <h2>OAuth 2.0 接続設定</h2>
          <span className="card-chevron" aria-hidden="true">▾</span>
        </summary>
        <div className="card-collapsible-body">
          {hasManifestOAuth ? (
            <p className="card-description">
              <code>manifest.json</code> の <code>oauth2.client_id</code> が設定されているため、Chrome 拡張機能の標準認証（<code>getAuthToken</code>）を使用します。
            </p>
          ) : (
            <>
              <p className="card-description">
                Google Drive のアプリ専用領域（<code>{DRIVE_SYNC_SCOPE}</code>）のみにアクセスします。マイドライブ内の通常ファイルには一切アクセスしません。
              </p>
              <div className="field-group">
                <label className="field-label" htmlFor="kubedeck-client-id">
                  OAuth 2.0 クライアント ID（ウェブアプリケーション）
                </label>
                <div className="input-row">
                  <input
                    id="kubedeck-client-id"
                    type="text"
                    className="text-input"
                    placeholder="1234567890-xxxx.apps.googleusercontent.com"
                    value={clientIdDraft}
                    disabled={busy}
                    onChange={(e) => setClientIdDraft(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={busy}
                    onClick={() => {
                      void runAction(
                        {
                          type: 'KUBEDECK_SYNC_UPDATE_CONFIG',
                          patch: {
                            customClientId: clientIdDraft,
                            customClientSecret: clientSecretDraft,
                          },
                        },
                        'OAuth 2.0 接続設定を保存しました。',
                      );
                    }}
                  >
                    保存
                  </button>
                </div>
              </div>

              <div className="field-group">
                <label className="field-label" htmlFor="kubedeck-client-secret">
                  OAuth 2.0 クライアント シークレット（再起動後の自動再接続に推奨）
                </label>
                <div className="input-row">
                  <input
                    id="kubedeck-client-secret"
                    type="password"
                    className="text-input"
                    placeholder="GOCSPX-xxxxxxxxxxxxxxxxxxxx"
                    value={clientSecretDraft}
                    disabled={busy}
                    autoComplete="off"
                    onChange={(e) => setClientSecretDraft(e.target.value)}
                  />
                </div>
                <p className="card-description">
                  {snapshot.hasRefreshToken
                    ? '自動再接続（リフレッシュトークン）: 有効'
                    : state.customClientSecret.trim().length > 0
                      ? '自動再接続（リフレッシュトークン）: 未取得（「今すぐ同期」を実行すると有効になります）'
                      : '自動再接続（リフレッシュトークン）: 未設定（クライアント シークレットを入力するとブラウザ再起動後も接続が維持されます）'}
                </p>
              </div>

              <div className="field-group">
                <span className="field-label">承認済みリダイレクト URI</span>
                <div className="input-row">
                  <input
                    type="text"
                    className="text-input"
                    value={redirectUri}
                    readOnly
                  />
                  <button
                    type="button"
                    className="btn"
                    onClick={() => {
                      void handleCopyRedirectUri();
                    }}
                  >
                    コピー
                  </button>
                </div>
              </div>

              <ol className="setup-steps">
                <li>Google Cloud Console で <strong>Google Drive API</strong> を有効にします。</li>
                <li>OAuth 同意画面でスコープ <code>{DRIVE_SYNC_SCOPE}</code> を追加します。</li>
                <li>「ウェブアプリケーション」の OAuth クライアント ID を作成し、上のリダイレクト URI を登録します。</li>
                <li>発行されたクライアント ID とクライアント シークレットを貼り付けて「保存」を押し、「Google Drive 同期を有効にする」をオンにして「今すぐ同期」を実行します（リフレッシュトークンが保存され、再起動後も自動で再接続されます）。</li>
              </ol>
            </>
          )}
        </div>
      </details>
    </main>
  );
}

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <React.StrictMode>
      <OptionsApp />
    </React.StrictMode>,
  );
}
