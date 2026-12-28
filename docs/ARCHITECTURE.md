# ARCHITECTURE

`src/` 配下のファイル構成マップ（機能分割・統合整理後）。

## `src/background/`
- `src/background/index.ts`：Background Service Worker エントリ（初期設定・YouTube タブのズーム制御・同期メッセージ受信）
- `src/background/driveSyncService.ts`：Google Drive との設定同期オーケストレーションおよび同期状態管理（push / pull / syncNow / 設定変更 / サインアウト）
- `src/background/googleAuthClient.ts`：OAuth 2.0 認証・トークン管理クライアント（Authorization Code Flow + PKCE / リフレッシュトークン自動更新 / Implicit Flow フォールバック / 先行更新アラーム）
- `src/background/googleDriveClient.ts`：Google Drive API（`appDataFolder`）ファイル検索・ダウンロード・アップロードクライアント
- `src/background/translateService.ts`：Google 翻訳エンドポイントを用いたテキストの日本語翻訳サービス（長文チャンク分割・メモリキャッシュ管理）
- `src/background/aiSuggestService.ts`：Ollama / OpenAI互換 / Gemini 対応の AI 自動フォルダ提案・接続テスト・権限要求サービス
- `src/background/trendsService.ts`：Google Trends 日本の急上昇ワード RSS 取得・XML 解析・3分キャッシュサービス
- `src/background/youtubeTrendingMusicService.ts`：YouTube Data API v3 急上昇動画（音楽カテゴリ: `videoCategoryId=10`）取得サービス（旧）
- `src/background/ytapi.ts`：SAPISIDHASH 認証付き YouTube 内部 API（`youtubei/v1`）クライアント（`playlistIds` / `addVideo` / `removeVideo`）
- `src/background/taService.ts`：音楽の自動登録（急上昇ミュージック・プレイリスト自動同期）本体（`tf-ta-*` 台帳・`youtube-trending.info` / Data API 切替・3時間アラーム・20時間判定）
- `src/background/trendingRankingService.ts`：急上昇ランキング（`youtube-trending.info` 全カテゴリ・過去日キャッシュ／YouTube Data API v3 総合・ジャンル別・クォータ使用量管理）サービス
- `src/background/storageGcService.ts`：ストレージ自動クリーンアップ（GC・1日1回アラーム／起動時チェック）および容量・キー別上位ランキング集計サービス
- `src/background/backupService.ts`：ローカル JSON バックアップ出力・スキーマ検証付きインポート・上書き前スナップショット自動退避・ワンクリックロールバックサービス

## `src/content/`
- `src/content/index.ts`：Content Script エントリポイント（設定読み込み・監視・各機能モジュールの初期化と適用）
- `src/content/selectors.ts`：主要 YouTube DOM セレクタの集中管理・フォールバック取得ヘルパー・疎通チェック・診断ログ用メモリリングバッファ（最大80件）
- `src/content/lazyStyles.ts`：専用画面・モーダル向け CSS（`04-subscriptions-hub.css`, `06-modals.css`）を初回表示時のみ動的注入するローダー
- `src/content/layout.ts`：動画・ショートグリッドの列数調整、フィルタ・ソート適用、ショート補完など全体レイアウト制御
- `src/content/feedFilter.ts`：動画メタデータ抽出およびホーム／フィード動画のフィルタリング・並び替えロジック
- `src/content/feedCardControls.ts`：フィードカード単位のワンクリック非表示・視聴済みマーク・24時間一時ミュート・ネタバレぼかし・ホバー自動再生プレビュー無効化制御
- `src/content/tagBar.ts`：チップバー下にホーム向け「スマートフォルダ」ドロップダウン（左）と「並び替え・表示/フィルタ（列数調整・スマートフォルダ優先制御を内包）」（右）を追加する統合ツールバー UI
- `src/content/shortsSupplement.ts`：ショート棚の不足カードを初期データや他シェルフから補完する処理
- `src/content/dummyThumbnails.ts`：動画・ショート等のサムネイル画像をダミー画像に差し替える機能
- `src/content/thumbnailEnhancements.ts`：サムネイルへの再生リストクイック追加ボタン、外周 L 字登録ステータスライン、フォルダバッジ付与機能
- `src/content/rydBadge.ts`：動画カードのサムネイル上に Return YouTube Dislike 推定低評価率バッジ（30%以上警告・3並列キュー・24時間/3000件キャッシュ）を表示するモジュール
- `src/content/sidebarCustomize.ts`：左サイドバーのカスタマイズ（マイページ非表示・登録チャンネルボタンの独自イベント化）
- `src/content/accountMyPageMenu.ts`：ヘッダーのアカウント内カスタムメニュー UI（マイページ・その他）
- `src/content/customNotifications.ts`：登録チャンネル新着動画を用いた独自カスタム通知セクションと未読バッジ管理
- `src/content/customViewHistory.ts`：再生リストデッキ・登録チャンネル整理・フォルダ別フィードのブラウザ履歴（`history.state`）管理と戻る操作時の復元制御
- `src/content/playlistDeck.ts`：再生リスト一覧・詳細・視聴中（続きから再生）・消化キューを表示するカスタム再生リストデッキ画面およびサイドバー入口
- `src/content/playlistFetcher.ts`：YouTube ページデータ等からのユーザー再生リストおよび再生リスト内動画の取得処理
- `src/content/playlistPreviewMain.ts`：MAIN ワールドで動作する再生リスト動画のネイティブホバープレビュー制御
- `src/content/subscriptionsFetcher.ts`：登録チャンネル一覧・チャンネル別／全体の新着動画を取得・キャッシュする処理
- `src/content/subscriptionChannelPreview.ts`：フォルダ管理画面の右側に表示するチャンネル詳細プレビュー（説明欄・動画／ショート／ライブ配信の新着4件）
- `src/content/subscriptionFoldersPage.ts`：登録チャンネルの階層フォルダ作成・編集・チャンネル割り当てを行う管理ページ（AIフォルダ提案・棚卸しアシスタント切替を含む）
- `src/content/channelAuditView.ts`：休止検知・長期未視聴・未分類チャンネルの棚卸しアシスタント（動画・ショート・配信の3種別スキャン・固定グリッド一覧・一括移動／通知OFF／解除確認リンク）
- `src/content/watchStatsDashboard.ts`：月別・フォルダ別・チャンネルTop15・時間帯別の視聴統計ダッシュボード（JSON/CSVエクスポート対応）
- `src/content/resumeWatchView.ts`：長尺動画の視聴中リスト（続きから再生）のカード一覧描画ヘルパー（再生リストデッキ上部セクションで使用）
- `src/content/smartFolders.ts`：条件ベースの動的スマートフォルダ（組み込み4種・ホーム向け同期判定・5分間評価キャッシュ・作成／編集モーダル）
- `src/content/aiFolderSuggestModal.ts`：未分類チャンネルの AI フォルダ提案レビュー・手動調整・一括適用モーダル
- `src/content/subscriptionFolderFeedPage.ts`：選択フォルダ（「すべて」「未分類」「各フォルダ」）の新着動画フィード画面
- `src/content/subscriptionSidebarTree.ts`：左サイドバー内に登録チャンネルのクイック行（すべて／未分類／チャンネル整理）とフォルダ階層ツリーを描画するモジュール
- `src/content/subscriptionWeeklyView.ts`：ホーム画面でスマートフォルダ選択時に、登録チャンネル過去7日間の日付別アコーディオン＆動画グリッドビューを描画するモジュール
- `src/content/trendingMusicHomeView.ts`：ホーム画面で「急上昇ミュージック」スマートフォルダ選択時に、音楽再生リストの楽曲一覧を描画するモジュール
- `src/content/trendingRankingHomeView.ts`：ホーム画面で急上昇ランキング（`youtube-trending.info` / YouTube Data API）選択時に、1番からのナンバリング・ジャンル切替・過去日さかのぼり・API利用枠表示を行うモジュール
- `src/content/liveScheduleView.ts`：配信中・配信予定・プレミア公開の番組表ビューと開始5分前通知バナー表示
- `src/content/randomPlayModal.ts`：「おまかせ・まとめて再生」統合モーダル（1本ランダム抽選 / まとめて消化キュー連続再生の2モード切替）
- `src/content/digestQueue.ts`：フォルダ横断「ワンクリック消化キュー（仮プレイリスト）」生成・連続自動再生・完了管理
- `src/content/settingsModal.ts`：YouTube 画面中央に表示する全設定一元化モーダル（6タブ構成のシェルと状態同期）
- `src/content/videoTagCollector.ts`：視聴中動画のハッシュタグおよび動画タグを収集して設定へ保存するモジュール
- `src/content/randomTagSearch.ts`：検索ボックスのサジェスト先頭欄へ「タグ検索（1個／2個／3個）」ランダム検索ボタンを表示するモジュール（2個以上は `|` でOR検索）
- `src/content/descriptionTranslator.ts`：説明欄テキストの日本語翻訳判定および Background 経由での翻訳取得・キャッシュ／重複リクエスト抑止モジュール
- `src/content/musicDock.tsx`：ミュージックプレイヤーのマウント制御（モバイルは全画面、デスクトップは下部ミニプレイヤー＋左サイドバー「ミュージック」ボタン）
- `src/content/mobilePivotBar.ts`：`m.youtube.com` 専用カスタム下部ナビゲーションバー（閉じた状態：ホーム／ショート／再生リスト／ミュージック／開閉ボタン、展開時上段：マイページ／KubeDeckの設定）
- `src/content/mobileYouPageSettings.ts`：`m.youtube.com` マイページ（`/feed/you`）のユーザー名横に KubeDeck 設定ボタンを追加するモジュール
- `src/content/googleTrendsView.ts`：デスクトップ版左サイドバー「急上昇」ボタン＆時間／ジャンル切替・サムネ付きニュース表示モーダル
- `src/content/musicTrendingAuto.ts`：再生リスト「音楽」向け YouTube 急上昇音楽の1日1回自動追加・30日後自動削除・ピン留め・残り日数表示ロジック
- `src/content/music/MusicDockApp.tsx`：モバイル全画面向けの統合ミュージックプレイヤーアプリ（再生・再生リスト・キュー・ライブラリ）
- `src/content/music/DesktopMiniPlayer.tsx`：デスクトップ版専用の下部ツールバー型ミニプレイヤー（音声再生特化・通常 `/watch` 遷移・キュー／再生リストドロワー）
- `src/content/music/useDesktopAudioPlayer.ts`：デスクトップ版で同一オリジン `/watch` 隠し iframe（`musicPreviewMain.ts`）と連携し埋め込み制限を回避して音声再生するフック
- `src/content/music/ExtensionPlaylistsView.tsx`：KubeDeck 既存の `playlistFetcher` を利用する再生リスト・楽曲一覧ビュー
- `src/content/music/useEmbedYouTubePlayer.ts`：MAIN ワールドのネイティブプレビュー（`musicPreviewMain.ts`）と連携して再生制御するフック
- `src/content/music/musicPreviewMain.ts`：MAIN ワールドで動作し、デスクトップは `yt-open-video-preview-action`、モバイルは `/youtubei/v1/player` 経由で動画プレビューを生成するモジュール

## `src/content/settings/`
- `src/content/settings/helpers.ts`：設定モーダル各タブ共通のUIビルダー（カード・折りたたみカード・トグル行・ステッパー行・セレクト行・日時フォーマット）
- `src/content/settings/feedDisplayTab.ts`：タブ1「表示・フィード」（グリッド列数、ヘッダー作成ボタン非表示、ノイズ非表示、スマートフォルダ管理、サムネイル補助・L字ライン、開発テスト用ダミーサムネイル）
- `src/content/settings/channelsNotifTab.ts`：タブ2「チャンネル・通知」（登録チャンネル同期、カスタム通知、消化キュープリセット、AI連携設定）
- `src/content/settings/playerTab.ts`：タブ3「プレイヤー」（フロートコメント、自動字幕、タイムスタンプ、Canvasミニプレイヤー、Document PiP、SponsorBlock、カスタム終了画面、続きから再生、次パート検知、音声エンハンサー、リマインダー）
- `src/content/settings/playerProfilesSection.ts`：設定モーダル内の保存済み自動プロファイル一覧（チャンネル名解決・別タブリンク・インライン編集・削除）
- `src/content/settings/tagsStatsTab.ts`：タブ4「タグ・統計」（収集タグ管理・動画タグ自動収集設定／視聴統計ダッシュボードのサブタブ切替）
- `src/content/settings/driveSyncTab.ts`：タブ5「データ・同期」（Google Drive 同期ステータス・復元/保存・同期範囲確認・OAuth 2.0 接続設定・ローカルバックアップ統合）
- `src/content/settings/backupSection.ts`：ローカル JSON エクスポート／差分プレビュー付きインポート／直前世代ロールバック UI セクション
- `src/content/settings/shortcutsSection.ts`：プレイヤー統合キーボードショートカット一覧・変更・初期化・競合警告 UI セクション
- `src/content/settings/healthCheckTab.ts`：タブ6「ヘルスチェック」（ストレージ容量＆GC設定・Drive同期/トークン状態・セレクタ疎通チェック・内部ログ＆診断レポートコピー）

## `src/content/styles/`
- `src/content/styles/00-tokens.css`：KubeDeck 共通デザイントークン（ライト／ダーク自動追従）・上部共通タブバー・スリム化タグバー／クイックメニュー／設定モーダル5タブ拡張・ボタン形状統一スタイル
- `src/content/styles/01-grid-and-tagbar.css`：動画・ショート列数調整、検索・再生リストグリッド、タグバー・フィルタポップオーバー
- `src/content/styles/02-sidebar-and-menus.css`：左サイドバー、アカウントメニュー、カスタム通知パネル
- `src/content/styles/03-playlists-and-thumbs.css`：再生リストデッキ、視聴中カード、消化キュー、サムネイル補助（クイック追加・L字枠線・フォルダバッジ・ダミーサムネイル）
- `src/content/styles/04-subscriptions-hub.css`：登録チャンネル画面（過去7日間・フォルダ整理・フォルダフィード・ライブ番組表・棚卸しアシスタント）※遅延注入対象
- `src/content/styles/05-player.css`：プレイヤー拡張UI（クイック設定ボタン・ポップアップ、タイムスタンプ、フロートコメント、カスタム終了画面、SponsorBlock、Canvasミニプレイヤー、Document PiP、リマインダー）
- `src/content/styles/06-modals.css`：設定モーダル、ヘルスチェックタブ、タグ管理、視聴統計、おまかせ・消化キュー統合モーダル、AIフォルダ提案モーダル、スマートフォルダ編集モーダル ※遅延注入対象
- `src/content/styles/07-music-dock.css`：ホーム画面右側ミュージックプレイヤードック（CD回転・スワイプ・動画切替・ドロワー）スタイル

## `src/content/player/`
- `src/content/player/index.ts`：視聴ページのプレイヤー拡張機能群を統合管理するエントリ
- `src/content/player/types.ts`：プレイヤー機能共通の型・時刻変換・DOM取得ヘルパー
- `src/content/player/playerMainBridge.ts`：MAIN ワールドで動作し、YouTube プレイヤー内部 API（字幕・音声トラック・チャプター）を仲介するブリッジ
- `src/content/player/playerBridge.ts`：Content Script から MAIN ワールドブリッジを呼び出す通信ラッパー
- `src/content/player/timestamps.ts`：コメント欄タイムスタンプ＆動画チャプターの抽出・ツールバー件数表示・一覧ポップアップ（自動翻訳・ジャンプ）
- `src/content/player/floatComments.ts`：透明フロートコメント（自動スクロール・ホバー/広告/一時停止時停止・@ハンドル名解決・自動翻訳・ドラッグ配置）
- `src/content/player/subtitleAuto.ts`：音声トラック・タイトル・コメントからの言語判定（日 / 外）と字幕自動操作（状態取得・手動切替APIをクイック設定へ提供）
- `src/content/player/customEndscreen.ts`：YouTube 標準おすすめ動画の非表示化と、再生リスト次動画＋フォルダ内ランダム4枚横並びのカスタムおすすめ表示
- `src/content/player/sponsorBlock.ts`：SponsorBlock API 連携（シークバー色表示・自動スキップ・手動スキップボタン・ミュート・元に戻す通知）
- `src/content/player/miniPlayer.ts`：スクロール追従 Canvas ミニプレイヤー（4隅配置・ドラッグ移動・クリック再生/一時停止・下部シークバー）
- `src/content/player/documentPip.ts`：Document Picture-in-Picture 高機能ミニ窓（DOM移動＆確実復帰・速度/キュー/ナイト/コメント操作バー、クイック設定から起動）
- `src/content/player/watchReminders.ts`：就寝時間リマインダー・休憩リマインダーの監視とオーバーレイ表示（おやすみ時間帯の抑止・保留カウント連携対応）
- `src/content/player/keyboardShortcuts.ts`：再生速度・Document PiP・フロートコメント・ミニプレイヤー切替のキーボードショートカット一元管理・YouTube 標準キー競合検知
- `src/content/player/endTimeDisplay.ts`：現在の再生速度・シーク・一時停止に追従する終了予定時刻（時計ベース）バッジ表示モジュール
- `src/content/player/watchStatsTracker.ts`：視聴統計（月別×チャンネル別・時間帯別・完了率・最終視聴日時）の実再生秒数計測・差分保存モジュール
- `src/content/player/resumeWatchManager.ts`：長尺動画・対象フォルダ・ピン留め動画の再生位置自動保存・完了消去・自動シーク再開モジュール
- `src/content/player/audioEnhancer.ts`：Web Audio API による音量ノーマライズ・ナイトモード・ブースト・チャンネル別音量補正モジュール
- `src/content/player/playerProfileManager.ts`：チャンネル／フォルダ別のプレイヤー自動プロファイル解決・適用モジュール
- `src/content/player/playerSettingsPanel.ts`：YouTube プレイヤー右下ツールバーに埋め込む軽量「KubeDeck クイック設定」ポップアップ（PiP起動・字幕切替・位置ピン留め・主要トグル・全設定リンク）
- `src/content/player/watchFolderButton.ts`：視聴ページ（`/watch`）およびチャンネルページのアクション行に埋め込むフォルダ登録ボタン・複数選択／新規作成ポップオーバー
- `src/content/player/autoPauseOnOpen.ts`：新しいタブやURL直開きで動画ページを開いた際の自動再生抑止（手動操作で解除）
- `src/content/player/commentFetcherMain.ts`：MAIN ワールドで YouTube 内部 API（`/youtubei/v1/next`）から視聴動画のコメント一覧を取得するモジュール

## `src/shared/`
- `src/shared/types.ts`：拡張機能全体の設定・フィルタ・フォルダ・タグ収集などの共通型定義とデフォルト値
- `src/shared/syncTypes.ts`：Google Drive 同期用の定数・エンベロープ・メッセージ・ステータス型定義
- `src/shared/backupTypes.ts`：ローカル JSON バックアップのスキーマ定義・件数サマリー抽出・バージョン検証＆差分プレビュー関数
- `src/shared/storage.ts`：`chrome.storage` を使った設定・Google Drive 同期状態の読み書き・購読・マージ処理
- `src/shared/defaultSubscriptionFolders.ts`：既定の登録チャンネル階層フォルダ構成プリセットと適用ロジック
- `src/shared/presetFolderChannels.ts`：CSV 分類結果から自動生成されたプリセットフォルダ別のチャンネル割り当てデータ
- `src/shared/musicPlayerTypes.ts`：Android 対応ミュージックプレイヤーの共通型定義・デフォルト値・正規化関数
- `src/shared/taTypes.ts`：音楽の自動登録（`tf-ta-set` / `tf-ta-led` / `tf-ta-key` / `tf-trdc-*`）の型・既定値・正規化関数
- `src/shared/trendMeta.ts`：Google 急上昇ワードの本家準拠カテゴリ定義・自動分類・5段階温度感（熱い〜冷たい）算出ヘルパー

## `src/music/`（Android / PWA 対応ミュージックプレイヤー）
- `src/music/index.html`：PWA エントリ HTML（モバイル viewport・manifest 参照）
- `src/music/main.tsx`：React マウント・Service Worker 登録
- `src/music/App.tsx`：下部固定ナビゲーション・ミニプレイヤーバー・各ビュー統合
- `src/music/public/manifest.webmanifest`：PWA マニフェスト
- `src/music/public/icon.svg`：CD モチーフのアプリアイコン
- `src/music/public/sw.js`：最小限のパススルー Service Worker
- `src/music/services/googleWebAuth.ts`：Web / Android 向け Google OAuth 2.0 認証クライアント（PKCE / Implicit 対応）
- `src/music/services/youtubeApi.ts`：YouTube Data API v3 再生リスト・楽曲一覧取得サービス
- `src/music/services/driveSync.ts`：KubeDeck 本体と共通の `appDataFolder/kubedeck-settings.json` への統合同期サービス
- `src/music/hooks/useMusicSettings.ts`：プレイヤー設定の永続化・お気に入り管理・Drive 自動同期フック
- `src/music/hooks/useMobileResumeSync.ts`：モバイル側アプリ内プレイヤーの再生位置・完了履歴を Google Drive 経由で PC 側へ逆同期するフック
- `src/music/hooks/useMusicQueue.ts`：再生キュー管理フック（追加・削除・並び替え・シャッフル・リピート）
- `src/music/hooks/useYouTubePlayer.ts`：YouTube IFrame Player API・MediaSession 連携フック
- `src/music/components/CdDiscView.tsx`：回転 CD ディスク表示・スワイプ曲切り替え・動画シームレス切替ビュー
- `src/music/components/PlayerSettingsSheet.tsx`：プレイヤー画面上から開けるボトムシート型設定パネル
- `src/music/components/PlayerView.tsx`：メイン再生画面（CD/動画切替・シーク・再生操作・キュー導線）
- `src/music/components/PlaylistsView.tsx`：YouTube 再生リスト一覧および再生リスト詳細画面
- `src/music/components/QueueView.tsx`：再生キュー一覧・並び替え・削除画面
- `src/music/components/LibraryView.tsx`：ライブラリ画面（表示／非表示切替対応・お気に入り曲一覧・PC引き継ぎセクション統合）
- `src/music/components/HandoffSection.tsx`：Drive 同期経由で PC 側の「途中から再生（?t=秒数）」と「引き継ぎキュー」を一覧表示・起動するコンポーネント
- `src/music/components/SettingsView.tsx`：Google ログイン・Drive 同期・プレイヤー設定画面
- `src/music/styles/music.css`：モバイル向けダーク／ライト対応スタイルシート
