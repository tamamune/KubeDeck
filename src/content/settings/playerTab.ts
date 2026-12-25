import {
  FloatCommentEndBehavior,
  FloatCommentPosition,
  MiniPlayerCorner,
  PlayerSettings,
  SponsorBlockAction,
  SponsorBlockCategory,
} from '../../shared/types';
import { SPONSORBLOCK_CATEGORY_META } from '../player/sponsorBlock';
import { PlaylistSummary } from '../playlistFetcher';
import {
  createCard,
  createCollapsibleCard,
  createSelectRow,
  createToggleRow,
  el,
  SettingsTabContext,
} from './helpers';

export interface PlayerTabState {
  playlists: PlaylistSummary[] | null;
  playlistsLoading: boolean;
}

/**
 * タブ3「プレイヤー」を構築する
 * （これまでプレイヤー右下ポップアップに閉じ込められていた全設定を集約）
 */
export function buildPlayerTab(
  ctx: SettingsTabContext,
  state: PlayerTabState,
): HTMLElement {
  const { settings, updateSettings } = ctx;
  const p = settings.player;
  const updatePlayer = (patch: Partial<PlayerSettings>) => {
    updateSettings({ player: { ...p, ...patch } });
  };

  const container = el('div', 'ytc-modal-stack');

  // 1. コメント・字幕・チャプター
  const commCard = createCard('コメント・字幕・チャプター');
  commCard.appendChild(
    createToggleRow(
      '透明フロートコメントを表示',
      '動画上にコメントを半透明で自動スクロール表示します。',
      p.floatComments.enabled,
      (enabled) => updatePlayer({ floatComments: { ...p.floatComments, enabled } }),
    ),
  );
  if (p.floatComments.enabled) {
    commCard.appendChild(
      createSelectRow<FloatCommentPosition>({
        label: 'フロートコメント配置',
        value: p.floatComments.position,
        options: [
          { value: 'left', label: '左寄せ' },
          { value: 'right', label: '右寄せ' },
          { value: 'manual', label: '手動ドラッグ位置' },
        ],
        onChange: (position) =>
          updatePlayer({ floatComments: { ...p.floatComments, position } }),
      }),
    );
    commCard.appendChild(
      createSelectRow<FloatCommentEndBehavior>({
        label: 'スクロール終了後の動作',
        value: p.floatComments.endBehavior,
        options: [
          { value: 'loop', label: '先頭からループ' },
          { value: 'hide', label: '非表示にする' },
        ],
        onChange: (endBehavior) =>
          updatePlayer({ floatComments: { ...p.floatComments, endBehavior } }),
      }),
    );
  }
  commCard.appendChild(
    createToggleRow(
      '音声・タイトルの言語判定＆字幕自動操作',
      '日本語動画は字幕OFF、外国語動画は日本語字幕を自動で試みます。',
      p.subtitleAuto.enabled,
      (enabled) => updatePlayer({ subtitleAuto: { ...p.subtitleAuto, enabled } }),
    ),
  );
  commCard.appendChild(
    createToggleRow(
      'タイムスタンプ＆チャプター抽出',
      'コメント欄のタイムスタンプとチャプターをまとめ、プレイヤー右下にボタンを表示します。',
      p.timestampsEnabled,
      (timestampsEnabled) => updatePlayer({ timestampsEnabled }),
    ),
  );
  container.appendChild(commCard);

  // 2. ミニプレイヤー・PiP
  const miniCard = createCard(
    'ミニプレイヤー・PiP',
    'スクロール追従ミニプレイヤーと高機能ミニ窓（Document PiP）を設定します。',
  );
  miniCard.appendChild(
    createToggleRow(
      'スクロール追従ミニプレイヤー（Canvas）',
      '視聴ページを下にスクロールした際に動画プレビューを画面隅に表示します。',
      p.miniPlayer.enabled,
      (enabled) => updatePlayer({ miniPlayer: { ...p.miniPlayer, enabled } }),
    ),
  );
  if (p.miniPlayer.enabled) {
    miniCard.appendChild(
      createSelectRow<MiniPlayerCorner>({
        label: '初期表示位置',
        value: p.miniPlayer.corner,
        options: [
          { value: 'bottom-right', label: '右下' },
          { value: 'bottom-left', label: '左下' },
          { value: 'top-right', label: '右上' },
          { value: 'top-left', label: '左上' },
        ],
        onChange: (corner) => updatePlayer({ miniPlayer: { ...p.miniPlayer, corner } }),
      }),
    );
    const widthRow = el('div', 'ytc-modal-setting-row');
    widthRow.appendChild(el('div', 'ytc-modal-setting-label', `横幅（${p.miniPlayer.width}px）`));
    const widthSlider = document.createElement('input');
    widthSlider.type = 'range';
    widthSlider.min = '280';
    widthSlider.max = '560';
    widthSlider.step = '16';
    widthSlider.value = String(p.miniPlayer.width);
    widthSlider.addEventListener('change', () => {
      updatePlayer({
        miniPlayer: { ...p.miniPlayer, width: Number(widthSlider.value) || 384 },
      });
    });
    widthRow.appendChild(widthSlider);
    miniCard.appendChild(widthRow);
  }
  miniCard.appendChild(
    createToggleRow(
      '高機能ミニ窓（Document PiP）を有効化',
      'プレイヤーのクイック設定メニューから別ウィンドウで再生できます。',
      p.documentPip.enabled,
      (enabled) => updatePlayer({ documentPip: { ...p.documentPip, enabled } }),
    ),
  );
  if (p.documentPip.enabled) {
    miniCard.appendChild(
      createToggleRow(
        'PiP 内でもフロートコメントを表示',
        '',
        p.documentPip.showFloatCommentsInPip,
        (showFloatCommentsInPip) =>
          updatePlayer({ documentPip: { ...p.documentPip, showFloatCommentsInPip } }),
      ),
    );
    miniCard.appendChild(
      createToggleRow(
        'PiP 下部に操作バーを表示',
        '',
        p.documentPip.showControlsBar,
        (showControlsBar) =>
          updatePlayer({ documentPip: { ...p.documentPip, showControlsBar } }),
      ),
    );
  }
  container.appendChild(miniCard);

  // 3. SponsorBlock
  const sbCard = createCard('SponsorBlock');
  sbCard.appendChild(
    createToggleRow(
      'SponsorBlock を有効にする',
      'スポンサー区間や自己紹介などのスキップ・ミュートを行います。',
      p.sponsorBlock.enabled,
      (enabled) => updatePlayer({ sponsorBlock: { ...p.sponsorBlock, enabled } }),
    ),
  );
  if (p.sponsorBlock.enabled) {
    sbCard.appendChild(
      createToggleRow(
        'スキップ時に通知トーストを表示',
        '',
        p.sponsorBlock.showNotice,
        (showNotice) => updatePlayer({ sponsorBlock: { ...p.sponsorBlock, showNotice } }),
      ),
    );
    sbCard.appendChild(
      createToggleRow(
        'シークバー上に区間カラーを表示',
        '',
        p.sponsorBlock.showBarOverlay,
        (showBarOverlay) =>
          updatePlayer({ sponsorBlock: { ...p.sponsorBlock, showBarOverlay } }),
      ),
    );

    const { details: sbCatDetails, body: sbCatBody } = createCollapsibleCard(
      'カテゴリ別アクション（詳細）',
      undefined,
      false,
    );
    (Object.keys(SPONSORBLOCK_CATEGORY_META) as SponsorBlockCategory[]).forEach((cat) => {
      const meta = SPONSORBLOCK_CATEGORY_META[cat];
      sbCatBody.appendChild(
        createSelectRow<SponsorBlockAction>({
          label: meta.label,
          value: p.sponsorBlock.categories[cat],
          options: [
            { value: 'skip', label: '自動スキップ' },
            { value: 'manual', label: '手動ボタン表示' },
            { value: 'mute', label: 'ミュート' },
            { value: 'ignore', label: '無視' },
          ],
          onChange: (action) =>
            updatePlayer({
              sponsorBlock: {
                ...p.sponsorBlock,
                categories: { ...p.sponsorBlock.categories, [cat]: action },
              },
            }),
        }),
      );
    });
    sbCard.appendChild(sbCatDetails);
  }
  container.appendChild(sbCard);

  // 4. 再生支援（カスタム終了画面・続きから再生・次パート検知）
  const assistCard = createCard('再生支援');
  assistCard.appendChild(
    createToggleRow(
      'カスタムおすすめ終了画面（4枚横並び）',
      '標準おすすめカードを非表示にし、次動画と指定フォルダの動画を横並びで表示します。',
      p.customEndscreen.enabled,
      (enabled) => updatePlayer({ customEndscreen: { ...p.customEndscreen, enabled } }),
    ),
  );
  if (p.customEndscreen.enabled) {
    const srcRow = el('div', 'ytc-modal-setting-row');
    srcRow.appendChild(el('div', 'ytc-modal-setting-label', 'ランダム選出元の再生リスト'));
    const plSel = document.createElement('select');
    plSel.className = 'ytc-modal-input';
    plSel.style.minWidth = '180px';
    const defOpt = document.createElement('option');
    defOpt.value = '';
    defOpt.textContent = state.playlistsLoading ? '読み込み中...' : '「後で見る」を使用';
    defOpt.selected = !p.customEndscreen.folderPlaylistId;
    plSel.appendChild(defOpt);
    if (state.playlists) {
      for (const pl of state.playlists) {
        const o = document.createElement('option');
        o.value = pl.id;
        o.textContent = pl.title;
        o.selected = pl.id === p.customEndscreen.folderPlaylistId;
        plSel.appendChild(o);
      }
    }
    plSel.addEventListener('change', () => {
      const id = plSel.value;
      const found = state.playlists?.find((pl) => pl.id === id);
      updatePlayer({
        customEndscreen: {
          ...p.customEndscreen,
          folderPlaylistId: id,
          folderPlaylistTitle: found?.title ?? '',
        },
      });
    });
    srcRow.appendChild(plSel);
    assistCard.appendChild(srcRow);
  }

  assistCard.appendChild(
    createToggleRow(
      '長尺動画の続きから再生（視聴中リスト）',
      '再生位置を自動記録し、再生リストデッキ上部からすぐ再開できます。',
      p.resumeWatch.enabled,
      (enabled) => updatePlayer({ resumeWatch: { ...p.resumeWatch, enabled } }),
    ),
  );
  if (p.resumeWatch.enabled) {
    assistCard.appendChild(
      createSelectRow<string>({
        label: '自動記録する最小動画尺',
        value: String(p.resumeWatch.minDurationSec),
        options: [
          { value: '900', label: '15分以上' },
          { value: '1800', label: '30分以上' },
          { value: '3600', label: '60分以上' },
        ],
        onChange: (val) =>
          updatePlayer({
            resumeWatch: { ...p.resumeWatch, minDurationSec: Number(val) || 1800 },
          }),
      }),
    );
    assistCard.appendChild(
      createToggleRow(
        '動画を開いたときに自動で続きへシーク',
        '',
        p.resumeWatch.autoSeekOnOpen,
        (autoSeekOnOpen) => updatePlayer({ resumeWatch: { ...p.resumeWatch, autoSeekOnOpen } }),
      ),
    );
  }

  assistCard.appendChild(
    createToggleRow(
      'シリーズ動画の次パート自動検知',
      '終了画面に次のパート候補を表示します。',
      p.nextPartDetector.enabled,
      (enabled) => updatePlayer({ nextPartDetector: { ...p.nextPartDetector, enabled } }),
    ),
  );
  container.appendChild(assistCard);

  // 5. 音声・リマインダー
  const audioCard = createCard('音声・リマインダー');
  audioCard.appendChild(
    createToggleRow(
      'Web Audio 音声エンハンサー',
      '音量ノーマライズやナイトモード、音量ブーストを有効にします。',
      p.audioEnhancer.enabled,
      (enabled) => updatePlayer({ audioEnhancer: { ...p.audioEnhancer, enabled } }),
    ),
  );
  if (p.audioEnhancer.enabled) {
    audioCard.appendChild(
      createToggleRow(
        '音量ノーマライズ',
        '',
        p.audioEnhancer.normalizeEnabled,
        (normalizeEnabled) =>
          updatePlayer({ audioEnhancer: { ...p.audioEnhancer, normalizeEnabled } }),
      ),
    );
    audioCard.appendChild(
      createToggleRow(
        'ナイトモード（大音量を圧縮）',
        '',
        p.audioEnhancer.nightMode,
        (nightMode) => updatePlayer({ audioEnhancer: { ...p.audioEnhancer, nightMode } }),
      ),
    );
  }
  audioCard.appendChild(
    createToggleRow(
      '就寝時間リマインダー',
      `指定時間帯（${p.bedtimeReminder.startTime}〜${p.bedtimeReminder.endTime}）にオーバーレイで通知します。`,
      p.bedtimeReminder.enabled,
      (enabled) => updatePlayer({ bedtimeReminder: { ...p.bedtimeReminder, enabled } }),
    ),
  );
  // 就寝時間帯の指定
  const bedtimeRow = el('div', 'ytc-modal-setting-row');
  const bedtimeInfo = el('div', 'ytc-modal-setting-info');
  bedtimeInfo.append(
    el('div', 'ytc-modal-setting-label', '就寝時間帯'),
    el('div', 'ytc-modal-setting-help', '日跨ぎ（例: 23:30 〜 05:00）にも対応しています。'),
  );
  const bedtimeRange = el('div', 'ytc-modal-time-range');
  const startInput = document.createElement('input');
  startInput.type = 'time';
  startInput.className = 'ytc-modal-input ytc-modal-time-input';
  startInput.value = p.bedtimeReminder.startTime;
  startInput.setAttribute('aria-label', '就寝開始時刻');
  startInput.addEventListener('change', () => {
    if (!startInput.value) return;
    updatePlayer({ bedtimeReminder: { ...p.bedtimeReminder, startTime: startInput.value } });
  });
  const endInput = document.createElement('input');
  endInput.type = 'time';
  endInput.className = 'ytc-modal-input ytc-modal-time-input';
  endInput.value = p.bedtimeReminder.endTime;
  endInput.setAttribute('aria-label', '就寝終了時刻');
  endInput.addEventListener('change', () => {
    if (!endInput.value) return;
    updatePlayer({ bedtimeReminder: { ...p.bedtimeReminder, endTime: endInput.value } });
  });
  bedtimeRange.append(startInput, el('span', 'ytc-modal-setting-help', '〜'), endInput);
  bedtimeRow.append(bedtimeInfo, bedtimeRange);
  audioCard.appendChild(bedtimeRow);

  audioCard.appendChild(
    createToggleRow(
      '休憩リマインダー',
      `連続視聴 ${p.breakReminder.intervalMinutes} 分ごとに休憩を促します。`,
      p.breakReminder.enabled,
      (enabled) => updatePlayer({ breakReminder: { ...p.breakReminder, enabled } }),
    ),
  );
  // 休憩間隔の選択
  const breakRow = el('div', 'ytc-modal-setting-row');
  const breakInfo = el('div', 'ytc-modal-setting-info');
  breakInfo.append(el('div', 'ytc-modal-setting-label', '休憩までの連続視聴時間'));
  const breakSelect = document.createElement('select');
  breakSelect.className = 'ytc-modal-input';
  breakSelect.setAttribute('aria-label', '休憩リマインダーの間隔');
  const breakOptions = Array.from(
    new Set([15, 30, 45, 60, 90, 120, 180, p.breakReminder.intervalMinutes]),
  ).sort((a, b) => a - b);
  for (const mins of breakOptions) {
    const o = document.createElement('option');
    o.value = String(mins);
    o.textContent = mins >= 60 && mins % 60 === 0 ? `${mins} 分（${mins / 60} 時間）` : `${mins} 分`;
    o.selected = p.breakReminder.intervalMinutes === mins;
    breakSelect.appendChild(o);
  }
  breakSelect.addEventListener('change', () => {
    const nextMins = Number(breakSelect.value);
    if (!Number.isFinite(nextMins) || nextMins <= 0) return;
    updatePlayer({ breakReminder: { ...p.breakReminder, intervalMinutes: nextMins } });
  });
  breakRow.append(breakInfo, breakSelect);
  audioCard.appendChild(breakRow);
  container.appendChild(audioCard);

  // 6. 保存済み自動プロファイル一覧（折りたたみ）
  if (p.autoProfiles.length > 0) {
    const { details: profDetails, body: profBody } = createCollapsibleCard(
      `保存済み自動プロファイル（${p.autoProfiles.length} 件）`,
      '各チャンネル・フォルダのクイック設定から保存した再生設定です。',
      false,
    );
    for (const prof of p.autoProfiles) {
      const row = el('div', 'ytc-modal-setting-row');
      const info = el('div', 'ytc-modal-setting-info');
      const typeLabel = prof.targetType === 'channel' ? 'チャンネル' : 'フォルダ';
      info.append(
        el('div', 'ytc-modal-setting-label', `${typeLabel}: ${prof.targetId}`),
        el(
          'div',
          'ytc-modal-setting-help',
          `速度: ${prof.playbackRate ?? '標準'}x / 字幕: ${prof.subtitleMode ?? 'inherit'}`,
        ),
      );
      const delBtn = el('button', 'ytc-modal-btn is-danger', '削除');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        updatePlayer({ autoProfiles: p.autoProfiles.filter((item) => item.id !== prof.id) });
      });
      row.append(info, delBtn);
      profBody.appendChild(row);
    }
    container.appendChild(profDetails);
  }

  return container;
}
