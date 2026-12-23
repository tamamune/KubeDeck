import {
  DEFAULT_SETTINGS,
  ExtensionSettings,
  FloatCommentEndBehavior,
  FloatCommentPosition,
  MiniPlayerCorner,
  PlayerSettings,
  SponsorBlockAction,
  SponsorBlockCategory,
} from '../../shared/types';
import { fetchUserPlaylists, PlaylistSummary } from '../playlistFetcher';
import { getMoviePlayer } from './types';
import { SPONSORBLOCK_CATEGORY_META } from './sponsorBlock';

const SETTINGS_BTN_CLASS = 'ytc-player-settings-btn';
const SETTINGS_POPUP_CLASS = 'ytc-player-settings-popup';

type SectionKey =
  | 'timestamps'
  | 'floatComments'
  | 'subtitleAuto'
  | 'customEndscreen'
  | 'sponsorBlock'
  | 'miniPlayer'
  | 'reminders';

let currentVideoId = '';
let latestSettings: ExtensionSettings = { ...DEFAULT_SETTINGS };
let latestUpdateCallback: ((patch: Partial<ExtensionSettings>) => void) | null = null;

let popupOpen = false;
let toolbarBtn: HTMLButtonElement | null = null;
let popupEl: HTMLElement | null = null;
let outsideClickHandler: ((e: MouseEvent) => void) | null = null;
let keydownHandler: ((e: KeyboardEvent) => void) | null = null;

let userPlaylistsCache: PlaylistSummary[] | null = null;
let userPlaylistsLoading = false;
let lastRenderedSignature = '';

/** 開閉状態を保持するセクション集合（初期表示は一覧性を重視して主要1つのみ展開） */
const openSections = new Set<SectionKey>(['floatComments']);

/**
 * 描画対象の設定状態を表すシグネチャ文字列を生成する
 */
function buildRenderSignature(settings: ExtensionSettings): string {
  return JSON.stringify({
    player: settings.player,
    quickAddPlaylistTitle: settings.quickAddPlaylistTitle,
    playlistsCount: userPlaylistsCache?.length ?? -1,
  });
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
 * プレイヤー設定を部分更新する
 */
function updatePlayerSettings(patch: Partial<PlayerSettings>): void {
  if (!latestUpdateCallback) return;
  latestUpdateCallback({
    player: {
      ...latestSettings.player,
      ...patch,
    },
  });
}

/**
 * カスタムおすすめ動画の選出元フォルダ用に再生リスト一覧を読み込む
 */
async function loadPlaylistsIfNeeded(): Promise<void> {
  if (userPlaylistsLoading || userPlaylistsCache !== null) return;
  userPlaylistsLoading = true;
  try {
    userPlaylistsCache = await fetchUserPlaylists();
  } catch {
    userPlaylistsCache = [];
  } finally {
    userPlaylistsLoading = false;
    if (popupOpen) {
      renderPopupContent();
    }
  }
}

/**
 * ON/OFF トグル行を作成する
 */
function createToggleRow(
  label: string,
  desc: string,
  checked: boolean,
  onChange: (next: boolean) => void,
): HTMLElement {
  const row = el('div', 'ytc-player-setting-row');
  const meta = el('div', 'ytc-player-setting-meta');
  meta.append(
    el('div', 'ytc-player-setting-label', label),
    el('div', 'ytc-player-setting-desc', desc),
  );

  const toggle = el('label', 'ytc-player-switch');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = checked;
  input.addEventListener('change', () => onChange(input.checked));
  const slider = el('span', 'ytc-player-switch-slider');
  toggle.append(input, slider);

  row.append(meta, toggle);
  return row;
}

/**
 * 折りたたみ可能な設定セクションを作成する
 */
function createSection(
  key: SectionKey,
  title: string,
  isEnabled: boolean,
): { details: HTMLDetailsElement; body: HTMLElement } {
  const details = document.createElement('details');
  details.className = 'ytc-ps-section';
  details.open = openSections.has(key);
  details.addEventListener('toggle', () => {
    if (details.open) {
      openSections.add(key);
    } else {
      openSections.delete(key);
    }
  });

  const summary = el('summary', 'ytc-ps-summary');
  const titleSpan = el('span', 'ytc-ps-summary-title', title);
  const badge = el('span', `ytc-ps-badge ${isEnabled ? 'is-on' : 'is-off'}`, isEnabled ? 'ON' : 'OFF');
  summary.append(titleSpan, badge);

  const body = el('div', 'ytc-ps-section-body');
  details.append(summary, body);
  return { details, body };
}

/**
 * ポップアップ内の設定UI全体を描画する
 */
function renderPopupContent(): void {
  if (!popupEl) return;

  // 入力欄にフォーカス中は値がリセットされないよう再描画をスキップ
  const activeEl = document.activeElement as HTMLElement | null;
  if (
    activeEl &&
    popupEl.contains(activeEl) &&
    (activeEl.tagName === 'INPUT' && (activeEl as HTMLInputElement).type !== 'checkbox')
  ) {
    return;
  }

  lastRenderedSignature = buildRenderSignature(latestSettings);
  const prevScrollTop = popupEl.querySelector<HTMLElement>('.ytc-ps-body')?.scrollTop ?? 0;
  const p = latestSettings.player;

  popupEl.innerHTML = '';

  // ヘッダー
  const header = el('div', 'ytc-ps-header');
  header.appendChild(el('span', 'ytc-ps-title', 'プレイヤー設定'));
  const closeBtn = el('button', 'ytc-ps-close-btn', '×');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'プレイヤー設定を閉じる');
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closePopup();
  });
  header.appendChild(closeBtn);
  popupEl.appendChild(header);

  // スクロール可能な本文
  const bodyWrap = el('div', 'ytc-ps-body');

  // 1. タイムスタンプ＆チャプター
  {
    const { details, body } = createSection('timestamps', 'タイムスタンプ＆チャプター', p.timestampsEnabled);
    body.appendChild(
      createToggleRow(
        'ツールバーまとめ表示',
        'コメント欄のタイムスタンプとチャプターを件数表示し、一覧からジャンプ可能にします。',
        p.timestampsEnabled,
        (next) => updatePlayerSettings({ timestampsEnabled: next }),
      ),
    );
    bodyWrap.appendChild(details);
  }

  // 2. 透明フロートコメント
  {
    const { details, body } = createSection('floatComments', '透明フロートコメント', p.floatComments.enabled);
    body.appendChild(
      createToggleRow(
        '透明フロートコメントを表示',
        '再生中にコメントを下から上へスクロール表示します（ドラッグで自由配置）。',
        p.floatComments.enabled,
        (next) => updatePlayerSettings({ floatComments: { ...p.floatComments, enabled: next } }),
      ),
    );

    const grid = el('div', 'ytc-player-grid');

    // 配置
    const posWrap = el('label', 'ytc-player-field');
    posWrap.appendChild(el('span', 'ytc-player-field-label', '配置'));
    const posSelect = document.createElement('select');
    posSelect.className = 'ytc-ps-select';
    for (const opt of [
      { value: 'left', label: '左' },
      { value: 'right', label: '右' },
      { value: 'manual', label: '手動（ドラッグ位置）' },
    ] as const) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      o.selected = p.floatComments.position === opt.value;
      posSelect.appendChild(o);
    }
    posSelect.addEventListener('change', () => {
      updatePlayerSettings({
        floatComments: { ...p.floatComments, position: posSelect.value as FloatCommentPosition },
      });
    });
    posWrap.appendChild(posSelect);
    grid.appendChild(posWrap);

    // 終了時の挙動
    const endWrap = el('label', 'ytc-player-field');
    endWrap.appendChild(el('span', 'ytc-player-field-label', '終了時の挙動'));
    const endSelect = document.createElement('select');
    endSelect.className = 'ytc-ps-select';
    for (const opt of [
      { value: 'loop', label: 'ループ' },
      { value: 'hide', label: '消す' },
    ] as const) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      o.selected = p.floatComments.endBehavior === opt.value;
      endSelect.appendChild(o);
    }
    endSelect.addEventListener('change', () => {
      updatePlayerSettings({
        floatComments: { ...p.floatComments, endBehavior: endSelect.value as FloatCommentEndBehavior },
      });
    });
    endWrap.appendChild(endSelect);
    grid.appendChild(endWrap);

    // 文字サイズ
    const fontWrap = el('label', 'ytc-player-field');
    const fontLabel = el('span', 'ytc-player-field-label', `文字サイズ: ${p.floatComments.fontSize}px`);
    const fontRange = document.createElement('input');
    fontRange.type = 'range';
    fontRange.min = '10';
    fontRange.max = '24';
    fontRange.step = '1';
    fontRange.value = String(p.floatComments.fontSize);
    fontRange.addEventListener('input', () => {
      fontLabel.textContent = `文字サイズ: ${fontRange.value}px`;
    });
    fontRange.addEventListener('change', () => {
      updatePlayerSettings({
        floatComments: { ...p.floatComments, fontSize: Number(fontRange.value) },
      });
    });
    fontWrap.append(fontLabel, fontRange);
    grid.appendChild(fontWrap);

    // スクロール速度
    const speedWrap = el('label', 'ytc-player-field');
    const formatSpeed = (v: number) => (v === 0 ? '停止' : `${v.toFixed(1)}倍`);
    const speedLabel = el('span', 'ytc-player-field-label', `スクロール速度: ${formatSpeed(p.floatComments.scrollSpeed)}`);
    const speedRange = document.createElement('input');
    speedRange.type = 'range';
    speedRange.min = '0';
    speedRange.max = '3';
    speedRange.step = '0.2';
    speedRange.value = String(p.floatComments.scrollSpeed);
    speedRange.addEventListener('input', () => {
      speedLabel.textContent = `スクロール速度: ${formatSpeed(Number(speedRange.value))}`;
    });
    speedRange.addEventListener('change', () => {
      updatePlayerSettings({
        floatComments: { ...p.floatComments, scrollSpeed: Number(speedRange.value) },
      });
    });
    speedWrap.append(speedLabel, speedRange);
    grid.appendChild(speedWrap);

    body.appendChild(grid);
    bodyWrap.appendChild(details);
  }

  // 3. 言語判定＆字幕自動操作
  {
    const { details, body } = createSection('subtitleAuto', '言語判定＆字幕自動操作（日 / 外）', p.subtitleAuto.enabled);
    body.appendChild(
      createToggleRow(
        '自動で字幕を切り替え',
        '日本語動画は字幕OFF、外国語動画は字幕ON＋日本語（自動翻訳含む）を自動選択します。',
        p.subtitleAuto.enabled,
        (next) => updatePlayerSettings({ subtitleAuto: { enabled: next } }),
      ),
    );
    bodyWrap.appendChild(details);
  }

  // 4. カスタムおすすめ動画
  {
    const { details, body } = createSection('customEndscreen', 'カスタムおすすめ動画（4枚横並び）', p.customEndscreen.enabled);
    body.appendChild(
      createToggleRow(
        'YouTube標準のおすすめを置き換える',
        '1枚目は再生リストの次動画、2〜4枚目は指定フォルダからランダム表示します。',
        p.customEndscreen.enabled,
        (next) => updatePlayerSettings({ customEndscreen: { ...p.customEndscreen, enabled: next } }),
      ),
    );

    const grid = el('div', 'ytc-player-grid');
    const secWrap = el('label', 'ytc-player-field');
    const secLabel = el('span', 'ytc-player-field-label', `表示: 終了 ${p.customEndscreen.showBeforeEndSeconds} 秒前`);
    const secRange = document.createElement('input');
    secRange.type = 'range';
    secRange.min = '5';
    secRange.max = '60';
    secRange.step = '1';
    secRange.value = String(p.customEndscreen.showBeforeEndSeconds);
    secRange.addEventListener('input', () => {
      secLabel.textContent = `表示: 終了 ${secRange.value} 秒前`;
    });
    secRange.addEventListener('change', () => {
      updatePlayerSettings({
        customEndscreen: { ...p.customEndscreen, showBeforeEndSeconds: Number(secRange.value) },
      });
    });
    secWrap.append(secLabel, secRange);
    grid.appendChild(secWrap);

    const plWrap = el('label', 'ytc-player-field');
    plWrap.appendChild(el('span', 'ytc-player-field-label', '選出元フォルダ'));
    const plSelect = document.createElement('select');
    plSelect.className = 'ytc-ps-select';
    const defaultOpt = document.createElement('option');
    defaultOpt.value = '';
    defaultOpt.textContent = latestSettings.quickAddPlaylistTitle
      ? `後で見る設定と同じ（${latestSettings.quickAddPlaylistTitle}）`
      : '後で見る設定と同じ（WL）';
    defaultOpt.selected = !p.customEndscreen.folderPlaylistId;
    plSelect.appendChild(defaultOpt);

    if (userPlaylistsCache) {
      for (const pl of userPlaylistsCache) {
        const o = document.createElement('option');
        o.value = pl.id;
        o.textContent = `${pl.title}${pl.countText ? ` (${pl.countText})` : ''}`;
        o.selected = p.customEndscreen.folderPlaylistId === pl.id;
        plSelect.appendChild(o);
      }
    } else if (p.customEndscreen.folderPlaylistId) {
      const o = document.createElement('option');
      o.value = p.customEndscreen.folderPlaylistId;
      o.textContent = p.customEndscreen.folderPlaylistTitle || p.customEndscreen.folderPlaylistId;
      o.selected = true;
      plSelect.appendChild(o);
    }
    plSelect.addEventListener('change', () => {
      const found = userPlaylistsCache?.find((x) => x.id === plSelect.value);
      updatePlayerSettings({
        customEndscreen: {
          ...p.customEndscreen,
          folderPlaylistId: plSelect.value,
          folderPlaylistTitle: found?.title ?? '',
        },
      });
    });
    plWrap.appendChild(plSelect);
    grid.appendChild(plWrap);

    body.appendChild(grid);
    bodyWrap.appendChild(details);
  }

  // 5. SponsorBlock
  {
    const { details, body } = createSection('sponsorBlock', 'SponsorBlock', p.sponsorBlock.enabled);
    body.appendChild(
      createToggleRow(
        'SponsorBlock を有効にする',
        'スポンサー・イントロ等をスキップ／ミュートします。',
        p.sponsorBlock.enabled,
        (next) => updatePlayerSettings({ sponsorBlock: { ...p.sponsorBlock, enabled: next } }),
      ),
    );
    body.appendChild(
      createToggleRow(
        'スキップ通知トーストを表示',
        '自動スキップ時に「元に戻す」通知を表示します。',
        p.sponsorBlock.showNotice,
        (next) => updatePlayerSettings({ sponsorBlock: { ...p.sponsorBlock, showNotice: next } }),
      ),
    );
    body.appendChild(
      createToggleRow(
        'シークバー上に色バーを表示',
        '対象区間を再生バー上に色分け表示します。',
        p.sponsorBlock.showBarOverlay,
        (next) => updatePlayerSettings({ sponsorBlock: { ...p.sponsorBlock, showBarOverlay: next } }),
      ),
    );

    const sbGrid = el('div', 'ytc-player-grid');
    const sbKeys = Object.keys(SPONSORBLOCK_CATEGORY_META) as SponsorBlockCategory[];
    for (const cat of sbKeys) {
      const meta = SPONSORBLOCK_CATEGORY_META[cat];
      const field = el('label', 'ytc-player-field');
      const lbl = el('span', 'ytc-player-field-label ytc-sb-field-label');
      const dot = el('span', 'ytc-sb-dot');
      dot.style.backgroundColor = meta.color;
      lbl.append(dot, document.createTextNode(meta.label));

      const select = document.createElement('select');
      select.className = 'ytc-ps-select';
      for (const opt of [
        { value: 'skip', label: '自動スキップ' },
        { value: 'manual', label: '手動ボタン' },
        { value: 'mute', label: 'ミュート' },
        { value: 'ignore', label: '無視' },
      ] as const) {
        const o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        o.selected = p.sponsorBlock.categories[cat] === opt.value;
        select.appendChild(o);
      }
      select.addEventListener('change', () => {
        updatePlayerSettings({
          sponsorBlock: {
            ...p.sponsorBlock,
            categories: {
              ...p.sponsorBlock.categories,
              [cat]: select.value as SponsorBlockAction,
            },
          },
        });
      });

      field.append(lbl, select);
      sbGrid.appendChild(field);
    }
    body.appendChild(sbGrid);
    bodyWrap.appendChild(details);
  }

  // 6. スクロール追従ミニプレイヤー
  {
    const { details, body } = createSection('miniPlayer', 'スクロール追従ミニプレイヤー', p.miniPlayer.enabled);
    body.appendChild(
      createToggleRow(
        'ミニプレイヤーを自動表示',
        '下にスクロールするとカスタムミニプレイヤーを表示します。',
        p.miniPlayer.enabled,
        (next) => updatePlayerSettings({ miniPlayer: { ...p.miniPlayer, enabled: next } }),
      ),
    );
    const mpGrid = el('div', 'ytc-player-grid');
    const cornerWrap = el('label', 'ytc-player-field');
    cornerWrap.appendChild(el('span', 'ytc-player-field-label', '初期配置隅'));
    const cornerSelect = document.createElement('select');
    cornerSelect.className = 'ytc-ps-select';
    for (const opt of [
      { value: 'bottom-right', label: '右下' },
      { value: 'bottom-left', label: '左下' },
      { value: 'top-right', label: '右上' },
      { value: 'top-left', label: '左上' },
    ] as const) {
      const o = document.createElement('option');
      o.value = opt.value;
      o.textContent = opt.label;
      o.selected = p.miniPlayer.corner === opt.value;
      cornerSelect.appendChild(o);
    }
    cornerSelect.addEventListener('change', () => {
      updatePlayerSettings({
        miniPlayer: { ...p.miniPlayer, corner: cornerSelect.value as MiniPlayerCorner },
      });
    });
    cornerWrap.appendChild(cornerSelect);
    mpGrid.appendChild(cornerWrap);

    const widthWrap = el('label', 'ytc-player-field');
    const widthLabel = el('span', 'ytc-player-field-label', `横幅: ${p.miniPlayer.width}px`);
    const widthRange = document.createElement('input');
    widthRange.type = 'range';
    widthRange.min = '280';
    widthRange.max = '560';
    widthRange.step = '16';
    widthRange.value = String(p.miniPlayer.width);
    widthRange.addEventListener('input', () => {
      widthLabel.textContent = `横幅: ${widthRange.value}px`;
    });
    widthRange.addEventListener('change', () => {
      updatePlayerSettings({
        miniPlayer: { ...p.miniPlayer, width: Number(widthRange.value) },
      });
    });
    widthWrap.append(widthLabel, widthRange);
    mpGrid.appendChild(widthWrap);

    body.appendChild(mpGrid);
    bodyWrap.appendChild(details);
  }

  // 7. 視聴管理・リマインダー
  {
    const anyReminder = p.bedtimeReminder.enabled || p.breakReminder.enabled;
    const { details, body } = createSection('reminders', '視聴管理・リマインダー', anyReminder);

    body.appendChild(
      createToggleRow(
        '就寝時間リマインダー',
        '指定時間帯に動画を一時停止してお知らせします。',
        p.bedtimeReminder.enabled,
        (next) => updatePlayerSettings({ bedtimeReminder: { ...p.bedtimeReminder, enabled: next } }),
      ),
    );
    const bedGrid = el('div', 'ytc-player-grid');
    const startWrap = el('label', 'ytc-player-field');
    startWrap.appendChild(el('span', 'ytc-player-field-label', '開始時刻'));
    const startInput = document.createElement('input');
    startInput.type = 'time';
    startInput.className = 'ytc-ps-input';
    startInput.value = p.bedtimeReminder.startTime;
    startInput.addEventListener('change', () => {
      if (startInput.value) {
        updatePlayerSettings({ bedtimeReminder: { ...p.bedtimeReminder, startTime: startInput.value } });
      }
    });
    startWrap.appendChild(startInput);
    bedGrid.appendChild(startWrap);

    const endTimeWrap = el('label', 'ytc-player-field');
    endTimeWrap.appendChild(el('span', 'ytc-player-field-label', '終了時刻'));
    const endInput = document.createElement('input');
    endInput.type = 'time';
    endInput.className = 'ytc-ps-input';
    endInput.value = p.bedtimeReminder.endTime;
    endInput.addEventListener('change', () => {
      if (endInput.value) {
        updatePlayerSettings({ bedtimeReminder: { ...p.bedtimeReminder, endTime: endInput.value } });
      }
    });
    endTimeWrap.appendChild(endInput);
    bedGrid.appendChild(endTimeWrap);
    body.appendChild(bedGrid);

    body.appendChild(
      createToggleRow(
        '休憩リマインダー',
        '連続再生時間に達すると休憩を促します。',
        p.breakReminder.enabled,
        (next) => updatePlayerSettings({ breakReminder: { ...p.breakReminder, enabled: next } }),
      ),
    );
    const breakGrid = el('div', 'ytc-player-grid');
    const intervalWrap = el('label', 'ytc-player-field');
    intervalWrap.appendChild(el('span', 'ytc-player-field-label', '連続再生時間（分）'));
    const intervalInput = document.createElement('input');
    intervalInput.type = 'number';
    intervalInput.min = '5';
    intervalInput.max = '240';
    intervalInput.step = '5';
    intervalInput.className = 'ytc-ps-input';
    intervalInput.value = String(p.breakReminder.intervalMinutes);
    intervalInput.addEventListener('change', () => {
      const val = Math.min(240, Math.max(5, Math.round(Number(intervalInput.value) || 60)));
      updatePlayerSettings({ breakReminder: { ...p.breakReminder, intervalMinutes: val } });
    });
    intervalWrap.appendChild(intervalInput);
    breakGrid.appendChild(intervalWrap);
    body.appendChild(breakGrid);

    bodyWrap.appendChild(details);
  }

  popupEl.appendChild(bodyWrap);
  bodyWrap.scrollTop = prevScrollTop;
}

/**
 * ツールバーボタンを生成・取得する
 */
function ensureToolbarButton(): HTMLButtonElement | null {
  const rightControls = document.querySelector<HTMLElement>('#movie_player .ytp-right-controls');
  if (!rightControls) return null;

  if (toolbarBtn && toolbarBtn.isConnected && rightControls.contains(toolbarBtn)) {
    return toolbarBtn;
  }

  const existing = rightControls.querySelector<HTMLButtonElement>(`.${SETTINGS_BTN_CLASS}`);
  if (existing) {
    toolbarBtn = existing;
    return existing;
  }

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `ytp-button ${SETTINGS_BTN_CLASS}`;
  btn.title = 'KubeDeck プレイヤー設定';
  btn.setAttribute('aria-label', 'KubeDeck プレイヤー設定');
  btn.innerHTML =
    '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<line x1="4" y1="6" x2="20" y2="6"></line>' +
    '<circle cx="9" cy="6" r="2" fill="currentColor"></circle>' +
    '<line x1="4" y1="12" x2="20" y2="12"></line>' +
    '<circle cx="15" cy="12" r="2" fill="currentColor"></circle>' +
    '<line x1="4" y1="18" x2="20" y2="18"></line>' +
    '<circle cx="11" cy="18" r="2" fill="currentColor"></circle>' +
    '</svg>';

  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePopup();
  });

  // 表示順: コメント＆チャプター → 外国語日本語 → ツール
  const subBtn = rightControls.querySelector('.ytc-sub-lang-btn');
  const tsBtn = rightControls.querySelector('.ytc-ts-btn');
  if (subBtn) {
    rightControls.insertBefore(btn, subBtn.nextSibling);
  } else if (tsBtn) {
    rightControls.insertBefore(btn, tsBtn.nextSibling);
  } else {
    rightControls.insertBefore(btn, rightControls.firstChild);
  }
  toolbarBtn = btn;
  return btn;
}

function closePopup(): void {
  popupOpen = false;
  lastRenderedSignature = '';
  if (popupEl) {
    popupEl.remove();
    popupEl = null;
  }
  toolbarBtn?.classList.remove('is-active');
  if (outsideClickHandler) {
    document.removeEventListener('mousedown', outsideClickHandler, true);
    outsideClickHandler = null;
  }
  if (keydownHandler) {
    document.removeEventListener('keydown', keydownHandler, true);
    keydownHandler = null;
  }
}

function openPopup(): void {
  const player = getMoviePlayer();
  if (!player) return;

  closePopup();
  popupOpen = true;

  const popup = document.createElement('div');
  popup.className = SETTINGS_POPUP_CLASS;
  // プレイヤーのクリック・スクロール・キーボード操作との競合を防止
  popup.addEventListener('click', (e) => e.stopPropagation());
  popup.addEventListener('dblclick', (e) => e.stopPropagation());
  popup.addEventListener('mousedown', (e) => e.stopPropagation());
  popup.addEventListener('wheel', (e) => e.stopPropagation(), { passive: true });
  popup.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closePopup();
      return;
    }
    e.stopPropagation();
  });

  player.appendChild(popup);
  popupEl = popup;
  toolbarBtn?.classList.add('is-active');

  renderPopupContent();
  void loadPlaylistsIfNeeded();

  outsideClickHandler = (e: MouseEvent) => {
    const target = e.target as Node | null;
    if (!target) return;
    if (popupEl?.contains(target) || toolbarBtn?.contains(target)) return;
    closePopup();
  };
  keydownHandler = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      closePopup();
    }
  };
  document.addEventListener('mousedown', outsideClickHandler, true);
  document.addEventListener('keydown', keydownHandler, true);
}

function togglePopup(): void {
  if (popupOpen) {
    closePopup();
  } else {
    openPopup();
  }
}

/**
 * 視聴ページのプレイヤー設定ツールボタンおよびポップアップを更新する
 */
export function updatePlayerSettingsPanel(
  videoId: string,
  settings: ExtensionSettings,
  updateSettings: (patch: Partial<ExtensionSettings>) => void,
): void {
  latestSettings = settings;
  latestUpdateCallback = updateSettings;

  if (!videoId) {
    resetPlayerSettingsPanel();
    return;
  }

  if (videoId !== currentVideoId) {
    currentVideoId = videoId;
    closePopup();
  }

  const btn = ensureToolbarButton();
  if (btn) {
    btn.style.display = 'inline-flex';
  }

  if (popupOpen) {
    const nextSig = buildRenderSignature(settings);
    if (nextSig !== lastRenderedSignature) {
      renderPopupContent();
    }
  }
}

/**
 * プレイヤー設定ツールをリセット・非表示化する
 */
export function resetPlayerSettingsPanel(): void {
  currentVideoId = '';
  closePopup();
  if (toolbarBtn) {
    toolbarBtn.style.display = 'none';
  }
}
