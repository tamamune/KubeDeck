# Google Drive 設定同期の設計・優先要件

## 最優先要件（記録事項）

> **YouTube で共有している再生リスト（中身）や視聴履歴以外の、KubeDeck 独自のすべての設定を Google Drive で共有する。**

### 今後の開発ルール
- 今後 KubeDeck に新しい設定項目（表示設定、レイアウト、フィルタ、UI の開閉状態、並び順、ショートカットなど）を追加する場合は、**必ず `ExtensionSettings`（`src/shared/types.ts`）に含め、Google Drive 同期の対象にすること**。
- 新規設定項目を追加した際は、`src/shared/syncTypes.ts` の `SYNCABLE_SETTINGS_CATALOG` にもユーザー向けの日本語説明を追加すること。
- YouTube 側ですでに同期・管理されているデータ（再生リスト内の動画一覧、視聴履歴、アカウント情報など）および端末固有の一時状態（リロード待機タブ ID、認証トークンなど）は同期対象から除外すること。

---

## 共有する設定一覧

以下の KubeDeck 独自設定は、Google Drive のアプリ専用領域（`appDataFolder`）に保存され、同じ Google アカウントを使う別端末・別プロファイル間で共有されます。

| 設定キー | 項目名 | 内容 |
| --- | --- | --- |
| `gridColumns` | 通常動画の列数 | ホーム画面や検索結果などに表示する通常動画グリッドの1行あたり列数（`0` は YouTube 標準）。 |
| `shortsColumns` | ショート動画の列数 | ショート動画グリッドの1行あたり列数（`0` は YouTube 標準）。 |
| `playlistOrder` | 再生リストの表示順 | KubeDeck の「再生リスト」デッキ内でユーザーが並び替えた再生リスト ID の順序。 |
| `collapsedPlaylists` | 再生リストの開閉状態 | 各再生リストカードを蛇腹（アコーディオン）で閉じているか開いているかの状態。 |
| `dummyThumbnails` | ダミーサムネイル表示（テスト） | 動画・ショート動画のサムネイルをテスト用のダミー画像に置き換える切り替え設定。 |
| `feedFilter` | 並び替え・フィルタ・NGミュート | ホーム等の並び替えモード、登録チャンネルの有無フィルタ、視聴済み/ショート棚/ミックス/メンバー限定/ライブのフィルタ、NG キーワード・NG チャンネル。 |
| `collapsedSubscriptionDates` | 登録チャンネル日付の開閉状態 | 登録チャンネル（過去7日間）タイムラインの各日付セクションを閉じているか開いているかの状態（14日超の古い日付は自動掃除）。 |
| `subscriptionFolders` | 登録チャンネルのフォルダ分け・同期設定 | フォルダ一覧、チャンネル割り当て、YouTube との自動同期・登録解除時の自動削除設定。 |
| `quickAddPlaylistId` | 再生リスト直接登録設定 | サムネイル左下の直接登録ボタン表示 ON/OFF と、登録先再生リストの指定（`quickAddPlaylistEnabled` / `quickAddPlaylistTitle` 含む）。 |
| `showSubscriptionStatusLine` | 登録／未登録ライン表示 | サムネイル外側の右〜下に緑（登録済み）／オレンジ（未登録）の L 字ラインを表示する ON/OFF 設定。 |
| `tagCollection` | 動画タグ・ハッシュタグ管理 | 動画再生時に取得した概要欄 `#ハッシュタグ`、バックタグ（`keywords`）、ピン留め状態、自動取得 ON/OFF。 |
| `hideCreateButton` | 「＋ 作成」ボタンの非表示 | YouTube ヘッダー右上の「＋ 作成」ボタンを非表示にする ON/OFF 設定。 |

※ 今後追加される KubeDeck 独自設定も、上記原則に基づきすべてこの同期対象に含まれます。

---

## 共有しないデータ一覧

以下のデータは Google Drive には保存・共有されません。

| 対象データ | 除外する理由 |
| --- | --- |
| YouTube 側の再生リスト本体・中身（動画一覧・タイトル・件数） | YouTube アカウント側ですでに同期・管理されているため。 |
| YouTube の視聴履歴 | YouTube アカウント側ですでに同期・管理されているため。 |
| リロード待機タブ ID（`ytc_pending_reload_tab_id`） | 拡張機能リロード直後に該当ブラウザのタブを再読み込みするための一時的な端末固有情報のため。 |
| 同期状態・認証トークン（`ytc_drive_sync_state` など） | 各端末ごとの最終同期時刻・エラー状態・OAuth クライアント設定であり、端末ローカルで管理すべき情報のため。 |

---

## 技術仕様

- **使用 API**: Google Drive API v3
- **保存領域**: `appDataFolder`（アプリ専用フォルダ）
  - 通常のマイドライブにはファイルが表示されず、ユーザーが誤って削除・移動するリスクを防げます。
- **使用スコープ**: `https://www.googleapis.com/auth/drive.appdata` のみ
  - KubeDeck 自身が作成したアプリ専用データにしかアクセスできません。マイドライブ内の写真・文書などには一切アクセスしません。
- **保存ファイル名**: `kubedeck-settings.json`
- **データ形式 (`DriveSyncEnvelope`)**:
  ```json
  {
    "schemaVersion": 1,
    "app": "KubeDeck",
    "updatedAt": 1700000000000,
    "settings": {
      "gridColumns": 0,
      "shortsColumns": 0,
      "playlistOrder": [],
      "collapsedPlaylists": {}
    }
  }
  ```
- **同期方式**:
  - **自動同期（デバウンス）**: 同期が有効かつ「自動同期」オンの場合、ローカル設定の変更から 3 秒後に自動で Google Drive へアップロードします。
  - **双方向同期（今すぐ同期）**: リモートとローカルの更新日時（`updatedAt`）を比較し、新しい方を優先して同期します。リモートにファイルがなければ初回アップロードを行います。
  - **手動操作**: 「ローカル設定を Drive に保存（Push）」「Drive から設定を復元（Pull）」をオプション画面からいつでも実行できます。

---

## Google Cloud OAuth 2.0 セットアップ手順

KubeDeck は **2通りの認証方式（ハイブリッド認証）** に対応しています。どちらか一方を設定すれば利用できます。

### 方法 A：オプション画面にカスタムクライアント ID を入力する（推奨・開発時向け）

`manifest.json` を書き換えずに設定でき、`chrome.identity.launchWebAuthFlow` で認証します。

1. [Google Cloud Console](https://console.cloud.google.com/) でプロジェクトを作成（または既存プロジェクトを選択）します。
2. **「API とサービス」→「ライブラリ」** から **Google Drive API** を有効にします。
3. **「OAuth 同意画面」** を設定し、テストユーザーに自分の Google アカウントを追加します。
   - スコープに `https://www.googleapis.com/auth/drive.appdata` を追加してください。
4. **「認証情報」→「認証情報を作成」→「OAuth クライアント ID」** を開きます。
   - アプリケーションの種類で **「ウェブ アプリケーション」** を選択します。
   - **「承認済みのリダイレクト URI」** に、KubeDeck のオプション画面に表示されているリダイレクト URI（`https://<拡張機能ID>.chromiumapp.org/`）をそのまま登録します。
5. 発行された **クライアント ID** をコピーし、KubeDeck のオプション画面の「OAuth 2.0 クライアント ID」欄に貼り付けて保存します。
6. 「Google Drive 同期を有効にする」をオンにして、「今すぐ同期」または「ローカル設定を Drive に保存」をクリックします。

### 方法 B：`public/manifest.json` に `oauth2` を追記する（Chrome 拡張機能公式方式）

`chrome.identity.getAuthToken` を使用して認証します（よりシームレスな自動更新が可能です）。

1. Google Cloud Console で Google Drive API と OAuth 同意画面を有効にします。
2. **「認証情報」→「OAuth クライアント ID」** で種類を **「Chrome 拡張機能」** にし、拡張機能の **アイテム ID** を指定して作成します。
3. `public/manifest.json` に以下を追加し、`npm run build` を実行して拡張機能を再読み込みします。
   ```json
   "oauth2": {
     "client_id": "YOUR_CLIENT_ID.apps.googleusercontent.com",
     "scopes": [
       "https://www.googleapis.com/auth/drive.appdata"
     ]
   }
   ```
4. オプション画面で「Google Drive 同期を有効にする」をオンにして同期を実行します。
