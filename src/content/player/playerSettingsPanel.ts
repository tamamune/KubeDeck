import {
  DEFAULT_SETTINGS,
  ExtensionSettings,
  PlayerSettings,
} from '../../shared/types';
import { openSettingsModal } from '../settingsModal';
import { resumeAudioEnhancer, updateAudioEnhancer } from './audioEnhancer';
import { openDocumentPip } from './documentPip';
import { applyFloatCommentsLiveConfig } from './floatComments';
import {
  applyManualPlaybackRate,
  buildProfileFromCurrentState,
  getActiveProfileContext,
  resolveChannelPlaybackRate,
} from './playerProfileManager';
import {
  isCurrentVideoResumePinned,
  toggleCurrentVideoResumePin,
} from './resumeWatchManager';
import { getSubtitleAutoState, toggleSubtitlesManual } from './subtitleAuto';
import { getMainVideo, getMoviePlayer } from './types';

const SETTINGS_BTN_CLASS = 'ytc-player-settings-btn';
const SETTINGS_POPUP_CLASS = 'ytc-player-settings-popup';

let currentVideoId = '';
let latestSettings: ExtensionSettings = { ...DEFAULT_SETTINGS };
let latestUpdateCallback: ((patch: Partial<ExtensionSettings>) => void) | null = null;

let popupOpen = false;
let toolbarBtn: HTMLButtonElement | null = null;
let popupEl: HTMLElement | null = null;
let outsideClickHandler: ((e: MouseEvent) => void) | null = null;
let keydownHandler: ((e: KeyboardEvent) => void) | null = null;
let lastRenderedSignature = '';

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

function formatFloatSpeed(v: number): string {
  return Math.round(v * 100) % 10 === 0 ? v.toFixed(1) : v.toFixed(2);
}

function isRangeSliderFocusedInPopup(): boolean {
  const active = document.activeElement;
  return Boolean(
    popupEl &&
      active instanceof HTMLInputElement &&
      active.type === 'range' &&
      popupEl.contains(active),
  );
}

function updatePlayerSettings(patch: Partial<PlayerSettings>): void {
  if (!latestUpdateCallback) return;
  latestUpdateCallback({
    player: {
      ...latestSettings.player,
      ...patch,
    },
  });
}

function buildRenderSignature(settings: ExtensionSettings): string {
  const ctx = getActiveProfileContext();
  const sub = getSubtitleAutoState();
  const chRate = resolveChannelPlaybackRate(settings, ctx.channelId, ctx.channelKey) ?? null;
  return JSON.stringify({
    p: {
      fc: settings.player.floatComments.enabled,
      fcSize: settings.player.floatComments.fontSize,
      fcSpeed: settings.player.floatComments.scrollSpeed,
      ts: settings.player.timestampsEnabled,
      sb: settings.player.sponsorBlock.enabled,
      mp: settings.player.miniPlayer.enabled,
      dpip: settings.player.documentPip.enabled,
      ae: settings.player.audioEnhancer.enabled,
      aeNight: settings.player.audioEnhancer.nightMode,
      aeBoost: settings.player.audioEnhancer.boostPercent,
    },
    sub,
    chRate,
    profile: ctx.matchedLabel,
    channelId: ctx.channelId,
    folderId: ctx.folderId,
    pinned: currentVideoId ? isCurrentVideoResumePinned(currentVideoId) : false,
  });
}

function createQuickToggleRow(
  label: string,
  checked: boolean,
  onChange: (next: boolean) => void,
): HTMLElement {
  const row = el('label', 'ytc-qm-toggle-row');
  const text = el('span', 'ytc-qm-toggle-label', label);
  const switchWrap = el('span', 'ytc-qm-switch');
  const input = document.createElement('input');
  input.type = 'checkbox';
  input.checked = checked;
  input.addEventListener('change', () => onChange(input.checked));
  const track = el('span', 'ytc-qm-switch-track');
  switchWrap.append(input, track);
  row.append(text, switchWrap);
  return row;
}

/**
 * 視聴中クイック設定ポップアップを描画する
 * （詳細な全プレイヤー設定は中央設定モーダルの「プレイヤー」タブへ集約）
 */
function renderPopupContent(): void {
  if (!popupEl) return;

  lastRenderedSignature = buildRenderSignature(latestSettings);
  const p = latestSettings.player;
  const subState = getSubtitleAutoState();
  const profileCtx = getActiveProfileContext();

  popupEl.innerHTML = '';

  // ヘッダー
  const header = el('div', 'ytc-ps-header');
  header.appendChild(el('span', 'ytc-ps-title', 'KubeDeck クイック設定'));
  const closeBtn = el('button', 'ytc-ps-close-btn', '×');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', '閉じる');
  closeBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    closePopup();
  });
  header.appendChild(closeBtn);
  popupEl.appendChild(header);

  const body = el('div', 'ytc-ps-body ytc-qm-body');

  // 最上部クイックアクションバー（PiP / 字幕切替 / 位置ピン留め）
  const quickBar = el('div', 'ytc-qm-action-bar');

  if (p.documentPip.enabled) {
    const pipBtn = el('button', 'ytc-qm-action-btn', 'ミニ窓 (PiP)');
    pipBtn.type = 'button';
    pipBtn.addEventListener('click', () => {
      closePopup();
      openDocumentPip();
    });
    quickBar.appendChild(pipBtn);
  }

  const langTag =
    subState.detectedLang === 'ja' ? '日' : subState.detectedLang === 'foreign' ? '外' : '？';
  const subBtn = el(
    'button',
    `ytc-qm-action-btn${subState.captionsOn ? ' is-active' : ''}`,
    `字幕: ${langTag} (${subState.captionsOn ? 'ON' : 'OFF'})`,
  );
  subBtn.type = 'button';
  subBtn.addEventListener('click', () => {
    void toggleSubtitlesManual().then(() => {
      if (popupOpen) renderPopupContent();
    });
  });
  quickBar.appendChild(subBtn);

  if (currentVideoId) {
    const pinned = isCurrentVideoResumePinned(currentVideoId);
    const pinBtn = el(
      'button',
      `ytc-qm-action-btn${pinned ? ' is-active' : ''}`,
      pinned ? 'ピン留め中' : '位置ピン留め',
    );
    pinBtn.type = 'button';
    pinBtn.title = '動画尺に関係なく再生位置を記録して続きから再開します';
    pinBtn.addEventListener('click', () => {
      void toggleCurrentVideoResumePin(currentVideoId, latestSettings).then(() => {
        if (popupOpen) renderPopupContent();
      });
    });
    quickBar.appendChild(pinBtn);
  }

  body.appendChild(quickBar);

  const chTargetId = profileCtx.channelId || profileCtx.channelKey;

  // 1. チャンネル再生速度カード（プロファイルとは独立管理）
  const SPEED_PRESETS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
  const savedChRate = resolveChannelPlaybackRate(
    latestSettings,
    profileCtx.channelId,
    profileCtx.channelKey,
  );
  const currentRate = savedChRate ?? getMainVideo()?.playbackRate ?? 1;
  const speedBox = el('div', 'ytc-qm-card ytc-qm-ch-speed-box');

  const speedHead = el('div', 'ytc-qm-card-head');
  speedHead.appendChild(el('span', 'ytc-qm-card-title', 'チャンネル再生速度'));
  speedHead.appendChild(
    el(
      'span',
      `ytc-ps-profile-badge ${savedChRate !== undefined ? 'is-channel' : 'is-default'}`,
      savedChRate !== undefined
        ? `${savedChRate % 1 === 0 ? savedChRate.toFixed(1) : savedChRate}x`
        : '標準',
    ),
  );
  if (savedChRate !== undefined) {
    const clearRateBtn = el('button', 'ytc-ps-action-btn is-danger ytc-qm-head-clear', '解除');
    clearRateBtn.type = 'button';
    clearRateBtn.addEventListener('click', () => {
      const nextMap = { ...latestSettings.player.channelPlaybackRates };
      if (profileCtx.channelId) delete nextMap[profileCtx.channelId.trim().toLowerCase()];
      if (profileCtx.channelKey) {
        delete nextMap[profileCtx.channelKey.split('?')[0].replace(/\/$/, '').trim().toLowerCase()];
      }
      applyManualPlaybackRate(1);
      updatePlayerSettings({ channelPlaybackRates: nextMap });
    });
    speedHead.appendChild(clearRateBtn);
  }
  speedBox.appendChild(speedHead);

  const speedBtnGroup = el('div', 'ytc-qm-segmented');
  for (const rate of SPEED_PRESETS) {
    const isActive = Math.abs(currentRate - rate) < 0.02;
    const rateLabel = rate % 1 === 0 ? `${rate.toFixed(1)}x` : `${rate}x`;
    const btn = el('button', `ytc-qm-speed-btn${isActive ? ' is-active' : ''}`, rateLabel);
    btn.type = 'button';
    btn.title = chTargetId
      ? `再生速度を ${rateLabel} に変更し、このチャンネルへ保存`
      : `再生速度を ${rateLabel} に変更`;
    btn.addEventListener('click', () => {
      applyManualPlaybackRate(rate);
      if (chTargetId) {
        const normKey = chTargetId.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
        updatePlayerSettings({
          channelPlaybackRates: {
            ...latestSettings.player.channelPlaybackRates,
            [normKey]: rate,
          },
        });
      } else if (popupOpen) {
        renderPopupContent();
      }
    });
    speedBtnGroup.appendChild(btn);
  }
  speedBox.appendChild(speedBtnGroup);
  body.appendChild(speedBox);

  // 2. 機能トグルカード
  const list = el('div', 'ytc-qm-card ytc-qm-list');

  // 透明フロートコメント
  list.appendChild(
    createQuickToggleRow('透明フロートコメント', p.floatComments.enabled, (checked) => {
      updatePlayerSettings({ floatComments: { ...p.floatComments, enabled: checked } });
    }),
  );
  if (p.floatComments.enabled) {
    const slidersGrid = el('div', 'ytc-qm-sliders-grid');

    const sizeField = el('div', 'ytc-qm-slider-field');
    const sizeHead = el('div', 'ytc-qm-slider-head');
    const sizeVal = el('span', 'ytc-qm-slider-val', `${p.floatComments.fontSize}px`);
    sizeHead.append(el('span', 'ytc-qm-sub-label', '文字サイズ'), sizeVal);
    const sizeSlider = document.createElement('input');
    sizeSlider.type = 'range';
    sizeSlider.min = '10';
    sizeSlider.max = '24';
    sizeSlider.value = String(p.floatComments.fontSize);
    sizeSlider.className = 'ytc-qm-slider';
    sizeSlider.addEventListener('input', () => {
      const nextSize = Number(sizeSlider.value) || 14;
      sizeVal.textContent = `${nextSize}px`;
      applyFloatCommentsLiveConfig({ fontSize: nextSize });
    });
    sizeSlider.addEventListener('change', () => {
      const nextSize = Number(sizeSlider.value) || 14;
      applyFloatCommentsLiveConfig({ fontSize: nextSize });
      updatePlayerSettings({
        floatComments: { ...latestSettings.player.floatComments, fontSize: nextSize },
      });
    });
    sizeField.append(sizeHead, sizeSlider);

    const speedField = el('div', 'ytc-qm-slider-field');
    const speedHeadEl = el('div', 'ytc-qm-slider-head');
    const speedVal = el('span', 'ytc-qm-slider-val', formatFloatSpeed(p.floatComments.scrollSpeed));
    speedHeadEl.append(el('span', 'ytc-qm-sub-label', '流れ速度'), speedVal);
    const speedSlider = document.createElement('input');
    speedSlider.type = 'range';
    speedSlider.min = '0';
    speedSlider.max = '3';
    speedSlider.step = '0.25';
    speedSlider.value = String(p.floatComments.scrollSpeed);
    speedSlider.className = 'ytc-qm-slider';
    speedSlider.addEventListener('input', () => {
      const nextSpeed = Number(speedSlider.value);
      speedVal.textContent = formatFloatSpeed(nextSpeed);
      applyFloatCommentsLiveConfig({ scrollSpeed: nextSpeed });
    });
    speedSlider.addEventListener('change', () => {
      const nextSpeed = Number(speedSlider.value);
      applyFloatCommentsLiveConfig({ scrollSpeed: nextSpeed });
      updatePlayerSettings({
        floatComments: { ...latestSettings.player.floatComments, scrollSpeed: nextSpeed },
      });
    });
    speedField.append(speedHeadEl, speedSlider);

    slidersGrid.append(sizeField, speedField);
    list.appendChild(slidersGrid);
  }

  // 音声エンハンサー
  list.appendChild(
    createQuickToggleRow('音声エンハンサー', p.audioEnhancer.enabled, (checked) => {
      if (checked) resumeAudioEnhancer();
      const nextAe = { ...p.audioEnhancer, enabled: checked };
      updatePlayerSettings({ audioEnhancer: nextAe });
      updateAudioEnhancer(currentVideoId, nextAe, profileCtx.channelId);
    }),
  );
  if (p.audioEnhancer.enabled) {
    const aeSub = el('div', 'ytc-qm-ae-row');
    const nightLabel = el('label', 'ytc-qm-inline-check');
    const nightCb = document.createElement('input');
    nightCb.type = 'checkbox';
    nightCb.checked = p.audioEnhancer.nightMode;
    nightCb.addEventListener('change', () => {
      const nextAe = { ...p.audioEnhancer, nightMode: nightCb.checked };
      updatePlayerSettings({ audioEnhancer: nextAe });
      updateAudioEnhancer(currentVideoId, nextAe, profileCtx.channelId);
    });
    nightLabel.append(nightCb, el('span', '', 'ナイト'));

    const boostField = el('div', 'ytc-qm-slider-field ytc-qm-ae-boost');
    const boostHead = el('div', 'ytc-qm-slider-head');
    const boostVal = el('span', 'ytc-qm-slider-val', `${p.audioEnhancer.boostPercent}%`);
    boostHead.append(el('span', 'ytc-qm-sub-label', 'ブースト'), boostVal);
    const boostSlider = document.createElement('input');
    boostSlider.type = 'range';
    boostSlider.min = '100';
    boostSlider.max = '300';
    boostSlider.step = '10';
    boostSlider.value = String(p.audioEnhancer.boostPercent);
    boostSlider.className = 'ytc-qm-slider';
    boostSlider.addEventListener('input', () => {
      boostVal.textContent = `${boostSlider.value}%`;
    });
    boostSlider.addEventListener('change', () => {
      const nextAe = { ...p.audioEnhancer, boostPercent: Number(boostSlider.value) || 100 };
      updatePlayerSettings({ audioEnhancer: nextAe });
      updateAudioEnhancer(currentVideoId, nextAe, profileCtx.channelId);
    });
    boostField.append(boostHead, boostSlider);
    aeSub.append(nightLabel, boostField);
    list.appendChild(aeSub);
  }

  // SponsorBlock
  list.appendChild(
    createQuickToggleRow('SponsorBlock 自動スキップ', p.sponsorBlock.enabled, (checked) => {
      updatePlayerSettings({ sponsorBlock: { ...p.sponsorBlock, enabled: checked } });
    }),
  );

  // スクロール追従ミニプレイヤー
  list.appendChild(
    createQuickToggleRow('スクロール追従ミニプレイヤー', p.miniPlayer.enabled, (checked) => {
      updatePlayerSettings({ miniPlayer: { ...p.miniPlayer, enabled: checked } });
    }),
  );

  // タイムスタンプ＆チャプター
  list.appendChild(
    createQuickToggleRow('タイムスタンプ＆チャプター', p.timestampsEnabled, (checked) => {
      updatePlayerSettings({ timestampsEnabled: checked });
    }),
  );

  body.appendChild(list);

  // 3. プロファイルカード（最下部へ配置）
  const profBox = el('div', 'ytc-qm-card ytc-qm-profile-box');
  const profHead = el('div', 'ytc-qm-card-head');
  profHead.appendChild(el('span', 'ytc-qm-card-title', 'プロファイル'));
  profHead.appendChild(
    el(
      'span',
      `ytc-ps-profile-badge is-${profileCtx.matchedSource}`,
      profileCtx.matchedLabel,
    ),
  );
  if (profileCtx.matchedProfile) {
    const delBtn = el('button', 'ytc-ps-action-btn is-danger ytc-qm-head-clear', '解除');
    delBtn.type = 'button';
    const mpId = profileCtx.matchedProfile.id;
    delBtn.addEventListener('click', () => {
      updatePlayerSettings({
        autoProfiles: p.autoProfiles.filter((item) => item.id !== mpId),
      });
    });
    profHead.appendChild(delBtn);
  }
  profBox.appendChild(profHead);

  if (profileCtx.matchedProfile) {
    const mp = profileCtx.matchedProfile;
    const summaryParts: string[] = [];
    if (mp.playbackRate !== undefined) {
      summaryParts.push(`速度 ${mp.playbackRate}x`);
    }
    if (mp.preferredQuality && mp.preferredQuality !== 'auto') {
      summaryParts.push(`画質 ${mp.preferredQuality}`);
    }
    if (mp.subtitleMode && mp.subtitleMode !== 'inherit') {
      const subLabel =
        mp.subtitleMode === 'off'
          ? '字幕OFF'
          : mp.subtitleMode === 'autoTranslate'
            ? `字幕自動翻訳(${mp.subtitleLang || 'ja'})`
            : `字幕ON(${mp.subtitleLang || 'ja'})`;
      summaryParts.push(subLabel);
    }
    if (mp.autoTranslateDescription) {
      summaryParts.push('概要欄翻訳');
    }
    if (typeof mp.audioGainOffsetDb === 'number' && mp.audioGainOffsetDb !== 0) {
      summaryParts.push(`音量 ${mp.audioGainOffsetDb > 0 ? '+' : ''}${mp.audioGainOffsetDb}dB`);
    }
    if (summaryParts.length > 0) {
      profBox.appendChild(el('div', 'ytc-qm-profile-summary', summaryParts.join(' / ')));
    }
  }

  const profBtns = el('div', 'ytc-qm-profile-btns');
  if (chTargetId) {
    const saveChBtn = el('button', 'ytc-ps-action-btn is-primary', 'このCHに保存');
    saveChBtn.type = 'button';
    saveChBtn.addEventListener('click', () => {
      void buildProfileFromCurrentState('channel', chTargetId, latestSettings).then((nextProfile) => {
        const others = p.autoProfiles.filter(
          (item) => !(item.targetType === 'channel' && item.targetId === chTargetId),
        );
        updatePlayerSettings({ autoProfiles: [...others, nextProfile] });
      });
    });
    profBtns.appendChild(saveChBtn);
  }

  if (profileCtx.folderId) {
    const saveFolderBtn = el(
      'button',
      'ytc-ps-action-btn',
      `フォルダ「${profileCtx.folderName}」に保存`,
    );
    saveFolderBtn.type = 'button';
    saveFolderBtn.title = `フォルダ「${profileCtx.folderName}」の標準設定として保存`;
    saveFolderBtn.addEventListener('click', () => {
      void buildProfileFromCurrentState('folder', profileCtx.folderId, latestSettings).then(
        (nextProfile) => {
          const others = p.autoProfiles.filter(
            (item) => !(item.targetType === 'folder' && item.targetId === profileCtx.folderId),
          );
          updatePlayerSettings({ autoProfiles: [...others, nextProfile] });
        },
      );
    });
    profBtns.appendChild(saveFolderBtn);
  }

  if (profBtns.childElementCount > 0) {
    profBox.appendChild(profBtns);
  }
  body.appendChild(profBox);

  // フッター（全詳細設定モーダルを開く）
  const footer = el('div', 'ytc-qm-footer');
  const openAllBtn = el('button', 'ytc-qm-open-all-btn', 'すべてのプレイヤー詳細設定を開く');
  openAllBtn.type = 'button';
  openAllBtn.addEventListener('click', () => {
    closePopup();
    openSettingsModal('player');
  });
  footer.appendChild(openAllBtn);

  popupEl.append(body, footer);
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
  btn.title = 'KubeDeck クイック設定';
  btn.setAttribute('aria-label', 'KubeDeck クイック設定');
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

  const tsBtn = rightControls.querySelector('.ytc-ts-btn');
  if (tsBtn) {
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
  popup.addEventListener('click', (e) => e.stopPropagation());
  popup.addEventListener('dblclick', (e) => e.stopPropagation());
  popup.addEventListener('pointerdown', (e) => e.stopPropagation());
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
 * 視聴ページのクイック設定ボタンおよびポップアップを更新する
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

  if (popupOpen && !isRangeSliderFocusedInPopup()) {
    const nextSig = buildRenderSignature(settings);
    if (nextSig !== lastRenderedSignature) {
      renderPopupContent();
    }
  }
}

/**
 * プロファイル状態変化など外部からポップアップ再描画を要求する
 */
export function refreshPlayerSettingsPanel(): void {
  if (!popupOpen || isRangeSliderFocusedInPopup()) return;
  const nextSig = buildRenderSignature(latestSettings);
  if (nextSig !== lastRenderedSignature) {
    renderPopupContent();
  }
}

/**
 * クイック設定ボタンをリセット・非表示化する
 */
export function resetPlayerSettingsPanel(): void {
  currentVideoId = '';
  closePopup();
  if (toolbarBtn) {
    toolbarBtn.style.display = 'none';
  }
}
