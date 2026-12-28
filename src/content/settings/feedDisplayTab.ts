import { FeedFilterSettings } from '../../shared/types';
import { previewCustomNotificationPopup } from '../customNotifications';
import { previewWatchReminder } from '../player/watchReminders';
import { PlaylistSummary } from '../playlistFetcher';
import { isRydEnabled } from '../rydBadge';
import { getEffectiveSmartFolders, openSmartFolderEditorModal } from '../smartFolders';
import {
  createCard,
  createCollapsibleCard,
  createSelectRow,
  createStepperRow,
  createToggleRow,
  el,
  SettingsTabContext,
  stepColumnValue,
} from './helpers';

export interface FeedDisplayTabState {
  playlists: PlaylistSummary[] | null;
  playlistsLoading: boolean;
  playlistsError: string | null;
  onReloadPlaylists: (force: boolean) => void;
}

/**
 * タブ1「表示・フィード」を構築する
 */
export function buildFeedDisplayTab(
  ctx: SettingsTabContext,
  state: FeedDisplayTabState,
): HTMLElement {
  const { settings, updateSettings } = ctx;
  const container = el('div', 'ytc-modal-stack');

  // 1. グリッド・画面表示
  const layoutCard = createCard(
    'グリッド・画面表示',
    '動画・ショートの列数とヘッダー要素の表示を調整します。',
  );
  layoutCard.appendChild(
    createStepperRow({
      label: '動画グリッド列数',
      help: 'ホーム・検索・再生リストの1行あたり動画数（中央クリックで標準）',
      displayValue: settings.gridColumns > 0 ? `${settings.gridColumns} 列` : '標準',
      isActive: settings.gridColumns > 0,
      onDec: () =>
        updateSettings({ gridColumns: stepColumnValue(settings.gridColumns, -1, 2, 8, 4, 3) }),
      onReset: () => updateSettings({ gridColumns: 0 }),
      onInc: () =>
        updateSettings({ gridColumns: stepColumnValue(settings.gridColumns, 1, 2, 8, 4, 3) }),
    }),
  );
  layoutCard.appendChild(
    createStepperRow({
      label: 'ショートグリッド列数',
      help: 'ショート棚の1行あたり表示数（中央クリックで標準）',
      displayValue: settings.shortsColumns > 0 ? `${settings.shortsColumns} 列` : '標準',
      isActive: settings.shortsColumns > 0,
      onDec: () =>
        updateSettings({
          shortsColumns: stepColumnValue(settings.shortsColumns, -1, 2, 10, 6, 5),
        }),
      onReset: () => updateSettings({ shortsColumns: 0 }),
      onInc: () =>
        updateSettings({
          shortsColumns: stepColumnValue(settings.shortsColumns, 1, 2, 10, 6, 5),
        }),
    }),
  );
  layoutCard.appendChild(
    createToggleRow(
      'ヘッダーの「＋ 作成」ボタンを非表示にする',
      'YouTube 画面右上の作成ボタンを隠してヘッダーをすっきりさせます。',
      settings.hideCreateButton,
      (hideCreateButton) => updateSettings({ hideCreateButton }),
    ),
  );
  layoutCard.appendChild(
    createSelectRow<'play' | 'pause'>({
      label: '動画タブを開いたときの動作',
      help: '新しいタブやURL直開きで動画ページを開いた際、自動再生するか一時停止したままにするかを選びます。',
      value: settings.pauseVideoOnTabOpen ? 'pause' : 'play',
      options: [
        { value: 'play', label: '再生する（標準）' },
        { value: 'pause', label: '停止したままにする' },
      ],
      onChange: (val) => updateSettings({ pauseVideoOnTabOpen: val === 'pause' }),
    }),
  );
  // Return YouTube Dislike 低評価率バッジ切替（仕様書準拠 id="set-ryd"）
  const rydRow = createSelectRow<'on' | 'off'>({
    label: '低評価率バッジ表示（RYD）',
    help: '動画カードのサムネイル上に Return YouTube Dislike の推定低評価率（30%以上は警告表示）を表示します。',
    value: isRydEnabled() ? 'on' : 'off',
    options: [
      { value: 'on', label: '表示する（既定）' },
      { value: 'off', label: '表示しない' },
    ],
    onChange: () => {
      // 実際の切替・保存・再スキャンは document の change リスナー（#set-ryd）で一元処理
    },
  });
  const rydSelect = rydRow.querySelector<HTMLSelectElement>('select');
  if (rydSelect) {
    rydSelect.id = 'set-ryd';
  }
  layoutCard.appendChild(rydRow);
  container.appendChild(layoutCard);

  // 2. フィードノイズ非表示
  const noiseCard = createCard(
    'フィードノイズ非表示',
    'ホーム等のフィードから非表示にする項目を選択します（タグバーの「表示・フィルタ」と連動）。',
  );
  const updateFilter = (patch: Partial<FeedFilterSettings>) => {
    updateSettings({ feedFilter: { ...settings.feedFilter, ...patch } });
  };
  const ff = settings.feedFilter;
  noiseCard.appendChild(
    createToggleRow('視聴済み動画を隠す', '', ff.hideWatched, (hideWatched) =>
      updateFilter({ hideWatched }),
    ),
  );
  noiseCard.appendChild(
    createToggleRow('ショート棚を隠す', '', ff.hideShortsShelf, (hideShortsShelf) =>
      updateFilter({ hideShortsShelf }),
    ),
  );
  noiseCard.appendChild(
    createToggleRow('ミックスリストを隠す', '', ff.hideMixes, (hideMixes) =>
      updateFilter({ hideMixes }),
    ),
  );
  noiseCard.appendChild(
    createToggleRow('メンバー限定動画を隠す', '', ff.hideMembersOnly, (hideMembersOnly) =>
      updateFilter({ hideMembersOnly }),
    ),
  );
  noiseCard.appendChild(
    createToggleRow(
      'ホバー自動再生プレビューを無効化（軽量化）',
      'フィード上のサムネイルにマウスを乗せた際の動画プレビュー再生を停止します。',
      ff.disableHoverPreview,
      (disableHoverPreview) => updateFilter({ disableHoverPreview }),
    ),
  );

  // スポイラー（ネタバレ）ぼかしキーワード
  const spoilerBlock = el('div', 'ytc-modal-subblock');
  spoilerBlock.appendChild(
    el('div', 'ytc-modal-setting-label', `スポイラー（ネタバレ）ぼかしキーワード（${ff.spoilerKeywords.length}件）`),
  );
  const spRow = el('div', 'ytc-modal-input-row');
  const spInput = document.createElement('input');
  spInput.type = 'text';
  spInput.className = 'ytc-modal-input';
  spInput.placeholder = '例: 最終回, ラスボス, ネタバレ';
  const spAddBtn = el('button', 'ytc-modal-btn', '追加');
  spAddBtn.type = 'button';
  spAddBtn.addEventListener('click', () => {
    const val = spInput.value.trim();
    if (!val) return;
    if (!ff.spoilerKeywords.some((k) => k.toLowerCase() === val.toLowerCase())) {
      updateFilter({ spoilerKeywords: [...ff.spoilerKeywords, val] });
    }
    spInput.value = '';
  });
  spRow.append(spInput, spAddBtn);
  spoilerBlock.appendChild(spRow);
  if (ff.spoilerKeywords.length > 0) {
    const chipWrap = el('div', 'ytc-hc-actions');
    for (const kw of ff.spoilerKeywords) {
      const chip = el('button', 'ytc-modal-btn', `${kw} ×`);
      chip.type = 'button';
      chip.addEventListener('click', () => {
        updateFilter({ spoilerKeywords: ff.spoilerKeywords.filter((k) => k !== kw) });
      });
      chipWrap.appendChild(chip);
    }
    spoilerBlock.appendChild(chipWrap);
  }
  noiseCard.appendChild(spoilerBlock);

  // 一時ミュート（期限付き）
  const activeMutes = ff.temporaryMutes.filter((m) => m.expiresAt > Date.now());
  const tmBlock = el('div', 'ytc-modal-subblock');
  tmBlock.appendChild(
    el('div', 'ytc-modal-setting-label', `一時ミュート・期限付き（${activeMutes.length}件）`),
  );
  const tmRow = el('div', 'ytc-modal-input-row');
  const tmKind = document.createElement('select');
  tmKind.className = 'ytc-modal-input';
  tmKind.innerHTML = '<option value="channel">チャンネル</option><option value="keyword">キーワード</option>';
  const tmValue = document.createElement('input');
  tmValue.type = 'text';
  tmValue.className = 'ytc-modal-input';
  tmValue.placeholder = '名前またはキーワード';
  const tmDur = document.createElement('select');
  tmDur.className = 'ytc-modal-input';
  tmDur.innerHTML = '<option value="24">24時間</option><option value="168">7日間</option>';
  const tmAddBtn = el('button', 'ytc-modal-btn', '追加');
  tmAddBtn.type = 'button';
  tmAddBtn.addEventListener('click', () => {
    const value = tmValue.value.trim();
    if (!value) return;
    const kind: 'channel' | 'keyword' = tmKind.value === 'keyword' ? 'keyword' : 'channel';
    const hours = Number(tmDur.value) === 168 ? 168 : 24;
    const expiresAt = Date.now() + hours * 3600 * 1000;
    updateFilter({
      temporaryMutes: [
        ...activeMutes.filter(
          (m) => !(m.kind === kind && m.value.toLowerCase() === value.toLowerCase()),
        ),
        { id: `${kind}_${Date.now()}`, kind, value, expiresAt },
      ].slice(-100),
    });
    tmValue.value = '';
  });
  tmRow.append(tmKind, tmValue, tmDur, tmAddBtn);
  tmBlock.appendChild(tmRow);
  if (activeMutes.length > 0) {
    const list = el('div', 'ytc-hc-list');
    for (const m of activeMutes) {
      const r = el('div', 'ytc-hc-row');
      const remainHours = Math.max(1, Math.ceil((m.expiresAt - Date.now()) / 3600000));
      r.append(
        el(
          'span',
          'ytc-hc-row-title',
          `[${m.kind === 'channel' ? 'CH' : 'KW'}] ${m.value}（残り約${remainHours}時間）`,
        ),
      );
      const rmBtn = el('button', 'ytc-modal-btn', '解除');
      rmBtn.type = 'button';
      rmBtn.addEventListener('click', () => {
        updateFilter({ temporaryMutes: ff.temporaryMutes.filter((x) => x.id !== m.id) });
      });
      r.appendChild(rmBtn);
      list.appendChild(r);
    }
    tmBlock.appendChild(list);
  }
  noiseCard.appendChild(tmBlock);

  // ワンクリック非表示 / 視聴済みマークのリセット
  if (ff.hiddenVideoIds.length > 0 || ff.markedWatchedVideoIds.length > 0) {
    const resetRow = el('div', 'ytc-hc-actions');
    if (ff.hiddenVideoIds.length > 0) {
      const clearHiddenBtn = el(
        'button',
        'ytc-modal-btn',
        `非表示動画を全解除 (${ff.hiddenVideoIds.length}件)`,
      );
      clearHiddenBtn.type = 'button';
      clearHiddenBtn.addEventListener('click', () => updateFilter({ hiddenVideoIds: [] }));
      resetRow.appendChild(clearHiddenBtn);
    }
    if (ff.markedWatchedVideoIds.length > 0) {
      const clearWatchedBtn = el(
        'button',
        'ytc-modal-btn',
        `視聴済みマークを全解除 (${ff.markedWatchedVideoIds.length}件)`,
      );
      clearWatchedBtn.type = 'button';
      clearWatchedBtn.addEventListener('click', () => updateFilter({ markedWatchedVideoIds: [] }));
      resetRow.appendChild(clearWatchedBtn);
    }
    noiseCard.appendChild(resetRow);
  }
  container.appendChild(noiseCard);

  // 3. スマートフォルダ（一般設定へ移設）
  const smfCard = createCard(
    'スマートフォルダ',
    'ホーム画面の「スマートフォルダ」メニューに表示する自動抽出フォルダの有効／無効と条件を管理します。',
  );
  const addSmfBtn = el('button', 'ytc-modal-btn is-primary', '＋ 新規スマートフォルダ');
  addSmfBtn.type = 'button';
  addSmfBtn.addEventListener('click', () => {
    openSmartFolderEditorModal(settings, updateSettings, '__new__');
  });
  smfCard.appendChild(addSmfBtn);

  const smfList = el('div', 'ytc-modal-subblock');
  const smfItems = getEffectiveSmartFolders(settings);
  smfItems.forEach((smf, idx) => {
    const row = el('div', 'ytc-modal-setting-row');
    const info = el('div', 'ytc-modal-setting-info');
    info.appendChild(el('div', 'ytc-modal-setting-label', `${smf.icon} ${smf.name}`));
    const right = el('div', 'ytc-modal-input-row');

    const moveOrder = (delta: -1 | 1) => {
      const targetIdx = idx + delta;
      if (targetIdx < 0 || targetIdx >= smfItems.length) return;
      const nextList = [...smfItems];
      [nextList[idx], nextList[targetIdx]] = [nextList[targetIdx], nextList[idx]];
      updateSettings({ smartFolders: nextList });
    };

    const upBtn = el('button', 'ytc-modal-btn', '↑');
    upBtn.type = 'button';
    upBtn.title = '上へ移動';
    upBtn.disabled = idx === 0;
    upBtn.addEventListener('click', () => moveOrder(-1));

    const downBtn = el('button', 'ytc-modal-btn', '↓');
    downBtn.type = 'button';
    downBtn.title = '下へ移動';
    downBtn.disabled = idx === smfItems.length - 1;
    downBtn.addEventListener('click', () => moveOrder(1));

    const editBtn = el('button', 'ytc-modal-btn', '編集');
    editBtn.type = 'button';
    editBtn.addEventListener('click', () => {
      openSmartFolderEditorModal(settings, updateSettings, smf.id);
    });

    const check = document.createElement('input');
    check.type = 'checkbox';
    check.className = 'ytc-modal-checkbox';
    check.checked = smf.enabled;
    check.addEventListener('change', () => {
      const currentList = getEffectiveSmartFolders(settings);
      const nextList = currentList.map((item) =>
        item.id === smf.id ? { ...item, enabled: check.checked } : item,
      );
      updateSettings({ smartFolders: nextList });
    });

    right.append(upBtn, downBtn, editBtn, check);
    row.append(info, right);
    smfList.appendChild(row);
  });
  smfCard.appendChild(smfList);
  container.appendChild(smfCard);

  // 4. サムネイル・再生リスト補助
  const thumbCard = createCard(
    'サムネイル・再生リスト補助',
    'サムネイル左下の「後で見る」追加ボタンと、外側の登録ステータスラインを設定します。',
  );
  thumbCard.appendChild(
    createToggleRow(
      '左下に「後で見る」ボタンを表示',
      'ワンクリックで指定の再生リストに動画を追加します。',
      settings.quickAddPlaylistEnabled,
      (quickAddPlaylistEnabled) => updateSettings({ quickAddPlaylistEnabled }),
    ),
  );

  // 追加先再生リスト選択
  const targetRow = el('div', 'ytc-modal-setting-row');
  const targetInfo = el('div', 'ytc-modal-setting-info');
  targetInfo.append(
    el('div', 'ytc-modal-setting-label', '追加先の再生リスト'),
    el(
      'div',
      'ytc-modal-setting-help',
      state.playlistsError
        ? state.playlistsError
        : settings.quickAddPlaylistTitle
          ? `現在: ${settings.quickAddPlaylistTitle}`
          : '未選択',
    ),
  );
  const selectWrap = el('div', 'ytc-modal-input-row');
  const plSelect = document.createElement('select');
  plSelect.className = 'ytc-modal-input';
  plSelect.style.minWidth = '180px';
  plSelect.disabled = state.playlistsLoading;

  const emptyOpt = document.createElement('option');
  emptyOpt.value = '';
  emptyOpt.textContent = state.playlistsLoading ? '読み込み中...' : '再生リストを選択...';
  plSelect.appendChild(emptyOpt);

  if (state.playlists) {
    for (const pl of state.playlists) {
      const opt = document.createElement('option');
      opt.value = pl.id;
      opt.textContent = pl.title;
      opt.selected = pl.id === settings.quickAddPlaylistId;
      plSelect.appendChild(opt);
    }
  } else if (settings.quickAddPlaylistId) {
    const savedOpt = document.createElement('option');
    savedOpt.value = settings.quickAddPlaylistId;
    savedOpt.textContent = settings.quickAddPlaylistTitle || settings.quickAddPlaylistId;
    savedOpt.selected = true;
    plSelect.appendChild(savedOpt);
  }
  plSelect.addEventListener('change', () => {
    const id = plSelect.value;
    const matched = state.playlists?.find((p) => p.id === id);
    updateSettings({
      quickAddPlaylistId: id,
      quickAddPlaylistTitle: matched?.title ?? '',
    });
  });

  const reloadBtn = el('button', 'ytc-modal-btn', state.playlistsLoading ? '...' : '再読込');
  reloadBtn.type = 'button';
  reloadBtn.disabled = state.playlistsLoading;
  reloadBtn.addEventListener('click', () => state.onReloadPlaylists(true));

  selectWrap.append(plSelect, reloadBtn);
  targetRow.append(targetInfo, selectWrap);
  thumbCard.appendChild(targetRow);

  // 外周のL字登録ステータスライン（ユーザー指定により維持）
  thumbCard.appendChild(
    createToggleRow(
      'サムネイル外側に登録／未登録ラインを表示',
      '右側〜下側に 緑（登録チャンネル） / オレンジ（未登録チャンネル）のL字ラインを表示します。',
      settings.showSubscriptionStatusLine,
      (showSubscriptionStatusLine) => updateSettings({ showSubscriptionStatusLine }),
    ),
  );
  container.appendChild(thumbCard);

  // 4. 開発・テスト（折りたたみ・ダミーサムネイル維持）
  const { details: testDetails, body: testBody } = createCollapsibleCard(
    '開発・テスト機能',
    'レイアウト検証用のオプションです。通常利用時はオフのままにしてください。',
    settings.dummyThumbnails,
  );
  testBody.appendChild(
    createToggleRow(
      'サムネイルをダミー画像に置き換える',
      'オンにすると動画・ショートのサムネイルを軽量なプレースホルダー画像に差し替えます。',
      settings.dummyThumbnails,
      (dummyThumbnails) => updateSettings({ dummyThumbnails }),
    ),
  );

  // リマインダー＆新着通知ポップアップのテストボタン
  const previewRow = el('div', 'ytc-modal-setting-row');
  const previewInfo = el('div', 'ytc-modal-setting-info');
  previewInfo.append(
    el('div', 'ytc-modal-setting-label', '通知・リマインダー表示テスト'),
    el(
      'div',
      'ytc-modal-setting-help',
      '就寝／休憩リマインダーや右下の未読新着通知ポップアップを即時に確認できます。',
    ),
  );
  previewRow.appendChild(previewInfo);
  testBody.appendChild(previewRow);

  const previewBtnRow = el('div', 'ytc-modal-btn-row');
  const bedtimeTestBtn = el('button', 'ytc-modal-btn', '就寝時間リマインダーをテスト');
  bedtimeTestBtn.type = 'button';
  bedtimeTestBtn.addEventListener('click', () => {
    previewWatchReminder('bedtime', settings.player);
  });

  const breakTestBtn = el('button', 'ytc-modal-btn', '休憩リマインダーをテスト');
  breakTestBtn.type = 'button';
  breakTestBtn.addEventListener('click', () => {
    previewWatchReminder('break', settings.player);
  });

  const notifTestBtn = el('button', 'ytc-modal-btn', '新着通知ポップアップをテスト');
  notifTestBtn.type = 'button';
  notifTestBtn.addEventListener('click', () => {
    previewCustomNotificationPopup(settings);
  });

  previewBtnRow.append(bedtimeTestBtn, breakTestBtn, notifTestBtn);
  testBody.appendChild(previewBtnRow);
  container.appendChild(testDetails);

  return container;
}
