import { PRESET_CHANNEL_NAMES } from '../../shared/presetFolderChannels';
import { loadWatchStats } from '../../shared/storage';
import { PlayerAutoProfile, PlayerSettings } from '../../shared/types';
import {
  getCachedSubscribedChannels,
  loadSubscribedChannels,
  SubscribedChannelItem,
} from '../subscriptionsFetcher';
import { createCollapsibleCard, el, SettingsTabContext } from './helpers';

const PLAYBACK_RATE_PRESETS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];

const QUALITY_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: '', label: '自動（指定なし）' },
  { value: 'highres', label: '4K以上 (highres)' },
  { value: 'hd2160', label: '2160p (hd2160)' },
  { value: 'hd1440', label: '1440p (hd1440)' },
  { value: 'hd1080', label: '1080p (hd1080)' },
  { value: 'hd720', label: '720p (hd720)' },
  { value: 'large', label: '480p (large)' },
  { value: 'medium', label: '360p (medium)' },
];

const SUBTITLE_MODE_OPTIONS: ReadonlyArray<{
  value: NonNullable<PlayerAutoProfile['subtitleMode']>;
  label: string;
}> = [
  { value: 'inherit', label: '自動判定に従う' },
  { value: 'on', label: '字幕 ON' },
  { value: 'off', label: '字幕 OFF' },
  { value: 'autoTranslate', label: '自動翻訳' },
];

let profilesSectionOpen = false;
let editingProfileId: string | null = null;
let subsLoadAttempted = false;
let watchStatsLoadAttempted = false;
let watchStatsNameMap: Map<string, string> | null = null;

function normalizeKey(raw: string): string {
  return raw.split('?')[0].replace(/\/$/, '').trim().toLowerCase();
}

function findSubscribedChannel(
  subs: SubscribedChannelItem[],
  targetId: string,
): SubscribedChannelItem | undefined {
  const idLower = targetId.trim().toLowerCase();
  const pathLower = idLower.startsWith('/')
    ? normalizeKey(idLower)
    : idLower.startsWith('@')
      ? `/${idLower}`
      : `/channel/${idLower}`;

  return subs.find((c) => {
    const cId = c.channelId?.trim().toLowerCase();
    const cHref = normalizeKey(c.href);
    return (cId && cId === idLower) || cHref === pathLower || cHref === normalizeKey(idLower);
  });
}

function resolveChannelDisplay(
  prof: PlayerAutoProfile,
  subs: SubscribedChannelItem[],
): { name: string; url: string } {
  const idLower = prof.targetId.trim().toLowerCase();
  const channelPathLower = idLower.startsWith('/')
    ? normalizeKey(idLower)
    : idLower.startsWith('@')
      ? `/${idLower}`
      : `/channel/${idLower}`;
  const matched = findSubscribedChannel(subs, prof.targetId);

  const name =
    prof.targetName?.trim() ||
    matched?.title?.trim() ||
    PRESET_CHANNEL_NAMES[channelPathLower] ||
    PRESET_CHANNEL_NAMES[idLower] ||
    watchStatsNameMap?.get(idLower) ||
    prof.targetId;

  let url = '';
  const rawSavedUrl = prof.targetUrl?.trim() ?? '';
  if (rawSavedUrl && (rawSavedUrl.startsWith('/') || rawSavedUrl.startsWith('https://'))) {
    url = rawSavedUrl;
  } else if (matched?.href) {
    url = matched.href;
  } else if (prof.targetId.startsWith('/')) {
    url = prof.targetId;
  } else if (prof.targetId.startsWith('@')) {
    url = `/${prof.targetId}`;
  } else {
    url = `/channel/${encodeURIComponent(prof.targetId)}`;
  }

  return { name, url };
}

function formatProfileSummary(prof: PlayerAutoProfile): string {
  const parts: string[] = [];
  parts.push(`速度: ${prof.playbackRate !== undefined ? `${prof.playbackRate}x` : '標準'}`);
  if (prof.preferredQuality && prof.preferredQuality !== 'auto') {
    parts.push(`画質: ${prof.preferredQuality}`);
  }
  const subMode = prof.subtitleMode ?? 'inherit';
  if (subMode === 'on') {
    parts.push(`字幕: ON(${prof.subtitleLang || 'ja'})`);
  } else if (subMode === 'off') {
    parts.push('字幕: OFF');
  } else if (subMode === 'autoTranslate') {
    parts.push(`字幕: 自動翻訳(${prof.subtitleLang || 'ja'})`);
  } else {
    parts.push('字幕: 自動判定');
  }
  if (prof.autoTranslateDescription) {
    parts.push('概要欄翻訳: ON');
  }
  if (typeof prof.audioGainOffsetDb === 'number' && prof.audioGainOffsetDb !== 0) {
    const sign = prof.audioGainOffsetDb > 0 ? '+' : '';
    parts.push(`音量補正: ${sign}${prof.audioGainOffsetDb}dB`);
  }
  return parts.join(' / ');
}

function ensureChannelNameCaches(ctx: SettingsTabContext): void {
  if (getCachedSubscribedChannels() === null && !subsLoadAttempted) {
    subsLoadAttempted = true;
    void loadSubscribedChannels()
      .then(() => {
        ctx.rerender();
      })
      .catch(() => {
        // 取得失敗時はフォールバック表示を維持
      });
  }

  if (watchStatsNameMap === null && !watchStatsLoadAttempted) {
    watchStatsLoadAttempted = true;
    void loadWatchStats()
      .then((store) => {
        const map = new Map<string, string>();
        for (const monthData of Object.values(store.monthly)) {
          for (const [channelId, stat] of Object.entries(monthData)) {
            const title = stat.channelTitle?.trim();
            if (title) {
              map.set(channelId.trim().toLowerCase(), title);
            }
          }
        }
        watchStatsNameMap = map;
        if (map.size > 0) {
          ctx.rerender();
        }
      })
      .catch(() => {
        watchStatsNameMap = new Map();
      });
  }
}

function buildProfileEditor(
  prof: PlayerAutoProfile,
  resolvedName: string,
  onSave: (next: PlayerAutoProfile) => void,
  onCancel: () => void,
): HTMLElement {
  const editor = el('div', 'ytc-modal-profile-editor');
  const grid = el('div', 'ytc-modal-profile-editor-grid');
  const safeId = prof.id.replace(/[^a-zA-Z0-9_-]/g, '_');

  // 表示名（チャンネルのみ）
  let nameInput: HTMLInputElement | null = null;
  if (prof.targetType === 'channel') {
    const field = el('label', 'ytc-modal-profile-field is-wide');
    field.appendChild(el('span', 'ytc-modal-profile-field-label', '表示名（空欄で自動取得名を使用）'));
    nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.id = `ytc-modal-profile-name-${safeId}`;
    nameInput.className = 'ytc-modal-input';
    nameInput.value = prof.targetName ?? '';
    nameInput.placeholder = resolvedName;
    field.appendChild(nameInput);
    grid.appendChild(field);
  }

  // 再生速度
  const rateField = el('label', 'ytc-modal-profile-field');
  rateField.appendChild(el('span', 'ytc-modal-profile-field-label', '再生速度'));
  const rateSelect = document.createElement('select');
  rateSelect.id = `ytc-modal-profile-rate-${safeId}`;
  rateSelect.className = 'ytc-modal-input';
  const defaultRateOpt = document.createElement('option');
  defaultRateOpt.value = '';
  defaultRateOpt.textContent = '標準（指定なし）';
  defaultRateOpt.selected = prof.playbackRate === undefined;
  rateSelect.appendChild(defaultRateOpt);
  const rateValues = Array.from(
    new Set(
      prof.playbackRate !== undefined
        ? [...PLAYBACK_RATE_PRESETS, prof.playbackRate]
        : PLAYBACK_RATE_PRESETS,
    ),
  ).sort((a, b) => a - b);
  for (const r of rateValues) {
    const opt = document.createElement('option');
    opt.value = String(r);
    opt.textContent = `${r}x`;
    opt.selected = prof.playbackRate === r;
    rateSelect.appendChild(opt);
  }
  rateField.appendChild(rateSelect);
  grid.appendChild(rateField);

  // 字幕モード
  const subField = el('label', 'ytc-modal-profile-field');
  subField.appendChild(el('span', 'ytc-modal-profile-field-label', '字幕モード'));
  const subSelect = document.createElement('select');
  subSelect.id = `ytc-modal-profile-submode-${safeId}`;
  subSelect.className = 'ytc-modal-input';
  const currentSubMode = prof.subtitleMode ?? 'inherit';
  for (const optDef of SUBTITLE_MODE_OPTIONS) {
    const opt = document.createElement('option');
    opt.value = optDef.value;
    opt.textContent = optDef.label;
    opt.selected = currentSubMode === optDef.value;
    subSelect.appendChild(opt);
  }
  subField.appendChild(subSelect);
  grid.appendChild(subField);

  // 字幕言語
  const langField = el('label', 'ytc-modal-profile-field');
  langField.appendChild(el('span', 'ytc-modal-profile-field-label', '字幕言語（例: ja, en）'));
  const langInput = document.createElement('input');
  langInput.type = 'text';
  langInput.id = `ytc-modal-profile-sublang-${safeId}`;
  langInput.className = 'ytc-modal-input';
  langInput.value = prof.subtitleLang ?? '';
  langInput.placeholder = 'ja';
  const syncLangDisabled = () => {
    langInput.disabled = subSelect.value !== 'on' && subSelect.value !== 'autoTranslate';
  };
  syncLangDisabled();
  subSelect.addEventListener('change', syncLangDisabled);
  langField.appendChild(langInput);
  grid.appendChild(langField);

  // 画質固定
  const qualityField = el('label', 'ytc-modal-profile-field');
  qualityField.appendChild(el('span', 'ytc-modal-profile-field-label', '画質固定'));
  const qualitySelect = document.createElement('select');
  qualitySelect.id = `ytc-modal-profile-quality-${safeId}`;
  qualitySelect.className = 'ytc-modal-input';
  const currentQuality =
    prof.preferredQuality && prof.preferredQuality !== 'auto' ? prof.preferredQuality : '';
  const hasPresetQuality = QUALITY_OPTIONS.some((q) => q.value === currentQuality);
  for (const q of QUALITY_OPTIONS) {
    const opt = document.createElement('option');
    opt.value = q.value;
    opt.textContent = q.label;
    opt.selected = currentQuality === q.value;
    qualitySelect.appendChild(opt);
  }
  if (currentQuality && !hasPresetQuality) {
    const customOpt = document.createElement('option');
    customOpt.value = currentQuality;
    customOpt.textContent = currentQuality;
    customOpt.selected = true;
    qualitySelect.appendChild(customOpt);
  }
  qualityField.appendChild(qualitySelect);
  grid.appendChild(qualityField);

  // 音量補正 dB
  const gainField = el('label', 'ytc-modal-profile-field');
  gainField.appendChild(el('span', 'ytc-modal-profile-field-label', '音量補正 (dB: -12〜12)'));
  const gainInput = document.createElement('input');
  gainInput.type = 'number';
  gainInput.id = `ytc-modal-profile-gain-${safeId}`;
  gainInput.className = 'ytc-modal-input';
  gainInput.min = '-12';
  gainInput.max = '12';
  gainInput.step = '0.5';
  gainInput.value = prof.audioGainOffsetDb !== undefined ? String(prof.audioGainOffsetDb) : '';
  gainInput.placeholder = '0';
  gainField.appendChild(gainInput);
  grid.appendChild(gainField);

  editor.appendChild(grid);

  // 概要欄自動翻訳
  const transLabel = el('label', 'ytc-modal-profile-check');
  const transCheck = document.createElement('input');
  transCheck.type = 'checkbox';
  transCheck.id = `ytc-modal-profile-trans-${safeId}`;
  transCheck.className = 'ytc-modal-checkbox';
  transCheck.checked = Boolean(prof.autoTranslateDescription);
  transLabel.append(transCheck, el('span', undefined, '概要欄を自動で日本語翻訳する'));
  editor.appendChild(transLabel);

  // 保存・キャンセルボタン
  const actions = el('div', 'ytc-modal-profile-editor-actions');
  const cancelBtn = el('button', 'ytc-modal-btn', 'キャンセル');
  cancelBtn.type = 'button';
  cancelBtn.addEventListener('click', onCancel);

  const saveBtn = el('button', 'ytc-modal-btn is-primary', '保存');
  saveBtn.type = 'button';
  saveBtn.addEventListener('click', () => {
    const next: PlayerAutoProfile = {
      id: prof.id,
      targetType: prof.targetType,
      targetId: prof.targetId,
    };

    if (prof.targetType === 'channel') {
      const trimmedName = nameInput?.value.trim() ?? '';
      if (trimmedName) next.targetName = trimmedName;
      if (prof.targetUrl) next.targetUrl = prof.targetUrl;
    } else if (prof.targetName) {
      next.targetName = prof.targetName;
    }

    if (rateSelect.value) {
      const parsedRate = Number(rateSelect.value);
      if (Number.isFinite(parsedRate)) {
        next.playbackRate = Math.round(Math.min(4, Math.max(0.25, parsedRate)) * 100) / 100;
      }
    }

    if (qualitySelect.value) {
      next.preferredQuality = qualitySelect.value;
    }

    const nextSubMode = subSelect.value as NonNullable<PlayerAutoProfile['subtitleMode']>;
    next.subtitleMode = nextSubMode;
    if (nextSubMode === 'on' || nextSubMode === 'autoTranslate') {
      const trimmedLang = langInput.value.trim().toLowerCase();
      next.subtitleLang = trimmedLang || 'ja';
    }

    next.autoTranslateDescription = transCheck.checked;

    const rawGain = gainInput.value.trim();
    if (rawGain !== '') {
      const parsedGain = Number(rawGain);
      if (Number.isFinite(parsedGain) && parsedGain !== 0) {
        next.audioGainOffsetDb = Math.round(Math.min(12, Math.max(-12, parsedGain)) * 10) / 10;
      }
    }

    onSave(next);
  });

  actions.append(cancelBtn, saveBtn);
  editor.appendChild(actions);
  return editor;
}

/**
 * 設定モーダル内「保存済み自動プロファイル一覧」セクションを構築する
 */
export function buildPlayerProfilesSection(ctx: SettingsTabContext): HTMLElement | null {
  const { settings, updateSettings, rerender } = ctx;
  const p = settings.player;
  if (p.autoProfiles.length === 0) {
    return null;
  }

  ensureChannelNameCaches(ctx);
  const subs = getCachedSubscribedChannels() ?? [];

  const updatePlayer = (patch: Partial<PlayerSettings>) => {
    updateSettings({ player: { ...p, ...patch } });
  };

  const { details: profDetails, body: profBody } = createCollapsibleCard(
    `保存済み自動プロファイル（${p.autoProfiles.length} 件）`,
    '各チャンネル・フォルダのクイック設定から保存した再生設定です。チャンネル名をクリックすると別タブで開けます。',
    profilesSectionOpen || editingProfileId !== null,
  );
  profDetails.addEventListener('toggle', () => {
    profilesSectionOpen = profDetails.open;
  });

  for (const prof of p.autoProfiles) {
    const item = el('div', 'ytc-modal-profile-item');
    const row = el('div', 'ytc-modal-setting-row');
    const info = el('div', 'ytc-modal-setting-info');

    const labelEl = el('div', 'ytc-modal-setting-label');
    let resolvedName = prof.targetId;
    if (prof.targetType === 'channel') {
      const resolved = resolveChannelDisplay(prof, subs);
      resolvedName = resolved.name;
      labelEl.append('チャンネル: ');
      const link = document.createElement('a');
      link.className = 'ytc-modal-profile-link';
      link.href = resolved.url;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = `${resolved.name} ↗`;
      link.title = `チャンネルを開く（ID: ${prof.targetId}）`;
      labelEl.appendChild(link);
    } else {
      const folderName =
        settings.subscriptionFolders.folders.find((f) => f.id === prof.targetId)?.name ??
        prof.targetName ??
        prof.targetId;
      resolvedName = folderName;
      labelEl.textContent = `フォルダ: ${folderName}`;
    }

    info.append(labelEl, el('div', 'ytc-modal-setting-help', formatProfileSummary(prof)));

    const isEditing = editingProfileId === prof.id;
    const actions = el('div', 'ytc-modal-profile-actions');
    const editBtn = el('button', 'ytc-modal-btn', isEditing ? '閉じる' : '編集');
    editBtn.type = 'button';
    editBtn.addEventListener('click', () => {
      profilesSectionOpen = true;
      editingProfileId = isEditing ? null : prof.id;
      rerender();
    });

    const delBtn = el('button', 'ytc-modal-btn is-danger', '削除');
    delBtn.type = 'button';
    delBtn.addEventListener('click', () => {
      if (editingProfileId === prof.id) {
        editingProfileId = null;
      }
      updatePlayer({ autoProfiles: p.autoProfiles.filter((itemProf) => itemProf.id !== prof.id) });
    });

    actions.append(editBtn, delBtn);
    row.append(info, actions);
    item.appendChild(row);

    if (isEditing) {
      item.appendChild(
        buildProfileEditor(
          prof,
          resolvedName,
          (nextProfile) => {
            editingProfileId = null;
            updatePlayer({
              autoProfiles: p.autoProfiles.map((orig) => (orig.id === prof.id ? nextProfile : orig)),
            });
          },
          () => {
            editingProfileId = null;
            rerender();
          },
        ),
      );
    }

    profBody.appendChild(item);
  }

  return profDetails;
}
