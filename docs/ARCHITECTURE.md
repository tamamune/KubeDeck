# ARCHITECTURE

`src/` 配下のファイル構成マップ（全 48 ファイル）。

## `src/background/`
- `src/background/index.ts`：Background Service Worker エントリ（初期設定・YouTube タブのズーム制御・同期メッセージ受信）
- `src/background/driveSyncService.ts`：Google Drive との設定同期オーケストレーションおよび同期状態管理（push / pull / syncNow / 設定変更 / サインアウト）
- `src/background/googleAuthClient.ts`：OAuth 2.0 認証・トークン管理クライアント（Authorization Code Flow + PKCE / リフレッシュトークン自動更新 / Implicit Flow フォールバック / 先行更新アラーム）
- `src/background/googleDriveClient.ts`：Google Drive API（`appDataFolder`）ファイル検索・ダウンロード・アップロードクライアント
- `src/background/translateService.ts`：Google 翻訳エンドポイントを用いたテキストの日本語翻訳サービス（長文チャンク分割・メモリキャッシュ管理）

## `src/content/`
- `src/content/index.ts`：Content Script エントリポイント（設定読み込み・監視・各機能モジュールの初期化と適用）
- `src/content/content.css`：コンテンツスクリプト全体のスタイルシート（動画・ショート列数調整およびカスタム UI 装飾）
- `src/content/layout.ts`：動画・ショートグリッドの列数調整、フィルタ・ソート適用、ショート補完など全体レイアウト制御
- `src/content/feedFilter.ts`：動画メタデータ抽出およびホーム／フィード動画のフィルタリング・並び替えロジック
- `src/content/tagBar.ts`：チップバーに列数調整・並び替え・フィルタポップオーバーを追加するツールバー UI
- `src/content/shortsSupplement.ts`：ショート棚の不足カードを初期データや他シェルフから補完する処理
- `src/content/dummyThumbnails.ts`：動画・ショート等のサムネイル画像をダミー画像に差し替える機能
- `src/content/thumbnailEnhancements.ts`：サムネイルへの再生リストクイック追加ボタンおよびフォルダバッジ付与機能
- `src/content/sidebarCustomize.ts`：左サイドバーのカスタマイズ（マイページ非表示・登録チャンネルボタンの独自イベント化）
- `src/content/accountMyPageMenu.ts`：ヘッダーのアカウント・マイページ・登録チャンネル・その他カスタムメニュー UI
- `src/content/customNotifications.ts`：登録チャンネル新着動画を用いた独自カスタム通知セクションと未読バッジ管理
- `src/content/playlistDeck.ts`：再生リスト一覧・詳細を表示するカスタム再生リストデッキ画面およびサイドバー入口
- `src/content/playlistFetcher.ts`：YouTube ページデータ等からのユーザー再生リストおよび再生リスト内動画の取得処理
- `src/content/playlistPreviewMain.ts`：MAIN ワールドで動作する再生リスト動画のネイティブホバープレビュー制御
- `src/content/subscriptionsFetcher.ts`：登録チャンネル一覧・チャンネル別／全体の新着動画を取得・キャッシュする処理
- `src/content/subscriptionChannelPreview.ts`：フォルダ管理画面の右側に表示するチャンネル詳細プレビュー（説明欄・動画／ショート／ライブ配信の新着4件）
- `src/content/subscriptionFoldersPage.ts`：登録チャンネルの階層フォルダ作成・編集・チャンネル割り当てを行う管理ページ
- `src/content/subscriptionFolderFeedPage.ts`：選択した登録チャンネルフォルダ内の動画一覧を表示する専用フィードページ
- `src/content/subscriptionSidebarTree.ts`：左サイドバー内に登録チャンネルのフォルダ階層ツリーを描画するモジュール
- `src/content/subscriptionWeeklyView.ts`：登録チャンネルの新着動画を日付ごとにまとめて表示する週間ビュー UI
- `src/content/settingsModal.ts`：YouTube 画面上に表示する拡張機能の設定モーダル UI（各種カスタマイズ・Drive 同期設定）
- `src/content/videoTagCollector.ts`：視聴中動画のハッシュタグおよび動画タグを収集して設定へ保存するモジュール
- `src/content/descriptionTranslator.ts`：説明欄テキストの日本語翻訳判定および Background 経由での翻訳取得・キャッシュ／重複リクエスト抑止モジュール

## `src/content/player/`
- `src/content/player/index.ts`：視聴ページのプレイヤー拡張機能群を統合管理するエントリ
- `src/content/player/types.ts`：プレイヤー機能共通の型・時刻変換・DOM取得ヘルパー
- `src/content/player/playerMainBridge.ts`：MAIN ワールドで動作し、YouTube プレイヤー内部 API（字幕・音声トラック・チャプター）を仲介するブリッジ
- `src/content/player/playerBridge.ts`：Content Script から MAIN ワールドブリッジを呼び出す通信ラッパー
- `src/content/player/timestamps.ts`：コメント欄タイムスタンプ＆動画チャプターの抽出・ツールバー件数表示・一覧ポップアップ（自動翻訳・ジャンプ）
- `src/content/player/floatComments.ts`：透明フロートコメント（自動スクロール・ホバー/広告/一時停止時停止・@ハンドル名解決・自動翻訳・ドラッグ配置）
- `src/content/player/subtitleAuto.ts`：音声トラック・タイトル・コメントからの言語判定（日 / 外）と字幕自動操作
- `src/content/player/customEndscreen.ts`：YouTube 標準おすすめ動画の非表示化と、再生リスト次動画＋フォルダ内ランダム4枚横並びのカスタムおすすめ表示
- `src/content/player/sponsorBlock.ts`：SponsorBlock API 連携（シークバー色表示・自動スキップ・手動スキップボタン・ミュート・元に戻す通知）
- `src/content/player/miniPlayer.ts`：スクロール追従 Canvas ミニプレイヤー（4隅配置・ドラッグ移動・クリック再生/一時停止・下部シークバー）
- `src/content/player/watchReminders.ts`：就寝時間リマインダー・休憩リマインダーの監視とオーバーレイ表示
- `src/content/player/playerSettingsPanel.ts`：YouTube プレイヤー右下ツールバーに埋め込む全プレイヤー設定ポップアップパネル UI
- `src/content/player/commentFetcherMain.ts`：MAIN ワールドで YouTube 内部 API（`/youtubei/v1/next`）から視聴動画のコメント一覧を取得するモジュール

## `src/options/`
- `src/options/index.tsx`：拡張機能オプション画面（Google Drive 同期設定・同期対象確認等）の React エントリ
- `src/options/options.css`：オプション画面（ダークテーマ UI）のスタイルシート

## `src/shared/`
- `src/shared/types.ts`：拡張機能全体の設定・フィルタ・フォルダ・タグ収集などの共通型定義とデフォルト値
- `src/shared/syncTypes.ts`：Google Drive 同期用の定数・エンベロープ・メッセージ・ステータス型定義
- `src/shared/storage.ts`：`chrome.storage` を使った設定・Google Drive 同期状態の読み書き・購読・マージ処理
- `src/shared/defaultSubscriptionFolders.ts`：既定の登録チャンネル階層フォルダ構成プリセットと適用ロジック
- `src/shared/presetFolderChannels.ts`：CSV 分類結果から自動生成されたプリセットフォルダ別のチャンネル割り当てデータ
