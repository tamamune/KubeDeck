import { PRESET_CHANNEL_NAMES } from '../../shared/presetFolderChannels';
import type {
  AiSuggestPermissionResponse,
  AiTestConnectionResponse,
} from '../../background/aiSuggestService';
import {
  AiFolderSuggestSettings,
  DigestQueuePreset,
} from '../../shared/types';
import { previewCustomNotificationPopup } from '../customNotifications';
import { getCachedSubscribedChannels } from '../subscriptionsFetcher';
import {
  createCard,
  createCollapsibleCard,
  createToggleRow,
  el,
  SettingsTabContext,
} from './helpers';

let aiTestBusy = false;
let aiFetchedModels: string[] = [];
let aiNeedsPermissionOrigin: string | null = null;
let aiStatusMessage: { kind: 'success' | 'error'; text: string } | null = null;

/**
 * タブ2「チャンネル・通知」を構築する
 */
export function buildChannelsNotifTab(ctx: SettingsTabContext): HTMLElement {
  const { settings, updateSettings, rerender } = ctx;
  const container = el('div', 'ytc-modal-stack');

  // 1. 登録チャンネル同期設定
  const sf = settings.subscriptionFolders;
  const syncCard = createCard(
    '登録チャンネル同期',
    'YouTube の登録チャンネル一覧と KubeDeck のフォルダ管理を同期する設定です。',
  );
  syncCard.appendChild(
    createToggleRow(
      'ページ表示時に YouTube と自動同期',
      'チャンネル整理画面を開いたときに最新の登録状況を取り込みます。',
      sf.autoSyncWithYouTube,
      (autoSyncWithYouTube) =>
        updateSettings({ subscriptionFolders: { ...sf, autoSyncWithYouTube } }),
    ),
  );
  syncCard.appendChild(
    createToggleRow(
      '登録解除済みチャンネルを自動削除',
      '同期時に YouTube で登録解除されていたチャンネルをフォルダから外します。',
      sf.removeUnsubscribedOnSync,
      (removeUnsubscribedOnSync) =>
        updateSettings({ subscriptionFolders: { ...sf, removeUnsubscribedOnSync } }),
    ),
  );
  container.appendChild(syncCard);

  // 2. カスタム通知設定
  const cn = settings.customNotifications;
  const notifCard = createCard(
    'カスタム通知',
    '通知ONにしたチャンネルや、指定キーワードを含む新着動画を独自通知パネルに集約します。',
  );
  notifCard.appendChild(
    createToggleRow(
      'カスタム通知機能を有効にする',
      'オフにするとヘッダー未読バッジと独自通知セクションを非表示にします。',
      cn.enabled,
      (enabled) => updateSettings({ customNotifications: { ...cn, enabled } }),
    ),
  );

  // おやすみモード設定
  notifCard.appendChild(
    createToggleRow(
      'おやすみモード（時間帯ミュート）',
      '指定時間帯はポップアップや休憩割り込みを出さず、保留キューにためます。',
      cn.quietHoursEnabled,
      (quietHoursEnabled) =>
        updateSettings({ customNotifications: { ...cn, quietHoursEnabled } }),
    ),
  );
  if (cn.quietHoursEnabled) {
    const qRow = el('div', 'ytc-modal-setting-row');
    qRow.appendChild(el('span', 'ytc-modal-setting-label', 'おやすみ時間帯'));
    const qControls = el('div', 'ytc-notif-time-row');
    const qStart = document.createElement('input');
    qStart.type = 'time';
    qStart.className = 'ytc-modal-input';
    qStart.value = cn.quietHoursStart;
    qStart.addEventListener('change', () => {
      if (qStart.value) {
        updateSettings({ customNotifications: { ...cn, quietHoursStart: qStart.value } });
      }
    });
    const qEnd = document.createElement('input');
    qEnd.type = 'time';
    qEnd.className = 'ytc-modal-input';
    qEnd.value = cn.quietHoursEnd;
    qEnd.addEventListener('change', () => {
      if (qEnd.value) {
        updateSettings({ customNotifications: { ...cn, quietHoursEnd: qEnd.value } });
      }
    });
    qControls.append(qStart, el('span', '', '〜'), qEnd);
    qRow.appendChild(qControls);
    notifCard.appendChild(qRow);
  }

  // ダイジェスト（まとめ）通知設定
  notifCard.appendChild(
    createToggleRow(
      'まとめ通知（ダイジェスト）',
      '指定時刻以降に1日1回、未読通知・保留リマインダーをまとめて表示します。',
      cn.digestEnabled,
      (digestEnabled) =>
        updateSettings({ customNotifications: { ...cn, digestEnabled } }),
    ),
  );
  if (cn.digestEnabled) {
    const dRow = el('div', 'ytc-modal-setting-row');
    dRow.appendChild(el('span', 'ytc-modal-setting-label', 'まとめ通知の時刻'));
    const dInput = document.createElement('input');
    dInput.type = 'time';
    dInput.className = 'ytc-modal-input';
    dInput.value = cn.digestTime;
    dInput.addEventListener('change', () => {
      if (dInput.value) {
        updateSettings({ customNotifications: { ...cn, digestTime: dInput.value } });
      }
    });
    dRow.appendChild(dInput);
    notifCard.appendChild(dRow);
  }

  // 通知テストボタン
  const testRow = el('div', 'ytc-modal-setting-row');
  const testInfo = el('div', 'ytc-modal-setting-info');
  testInfo.append(
    el('div', 'ytc-modal-setting-label', '通知の動作テスト'),
    el(
      'div',
      'ytc-modal-setting-help',
      '右下にポップアップを表示し、そのままヘッダーの新着通知タブと未読バッジに追加します。',
    ),
  );
  const testNotifBtn = el('button', 'ytc-modal-btn', '通知をテスト表示');
  testNotifBtn.type = 'button';
  testNotifBtn.addEventListener('click', () => {
    previewCustomNotificationPopup(settings);
  });
  testRow.append(testInfo, testNotifBtn);
  notifCard.appendChild(testRow);

  // タイトルキーワード通知
  const kwSub = el('div', 'ytc-modal-subblock');
  kwSub.appendChild(el('div', 'ytc-modal-setting-label', 'タイトルキーワード必須通知'));
  const kwInputRow = el('div', 'ytc-modal-input-row');
  const kwInput = document.createElement('input');
  kwInput.type = 'text';
  kwInput.id = 'ytc-modal-notif-kw-input';
  kwInput.className = 'ytc-modal-input';
  kwInput.placeholder = '例: 重大発表 / 歌枠 / コラボ';
  const addKwBtn = el('button', 'ytc-modal-btn is-primary', '追加');
  addKwBtn.type = 'button';

  const submitKw = () => {
    const val = kwInput.value.trim();
    if (!val) return;
    if (cn.keywords.some((k) => k.toLowerCase() === val.toLowerCase())) {
      kwInput.value = '';
      return;
    }
    kwInput.value = '';
    updateSettings({
      customNotifications: { ...cn, keywords: [...cn.keywords, val] },
    });
  };
  addKwBtn.addEventListener('click', submitKw);
  kwInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitKw();
    }
  });
  kwInputRow.append(kwInput, addKwBtn);
  kwSub.appendChild(kwInputRow);

  const kwChips = el('div', 'ytc-ff-chip-list');
  if (cn.keywords.length === 0) {
    kwChips.appendChild(el('span', 'ytc-ff-empty', '登録されたキーワードはありません'));
  } else {
    for (const kw of cn.keywords) {
      const chip = el('span', 'ytc-ff-chip');
      chip.appendChild(el('span', '', kw));
      const rmBtn = el('button', 'ytc-ff-chip-remove', '×');
      rmBtn.type = 'button';
      rmBtn.addEventListener('click', () => {
        updateSettings({
          customNotifications: {
            ...cn,
            keywords: cn.keywords.filter((k) => k !== kw),
          },
        });
      });
      chip.appendChild(rmBtn);
      kwChips.appendChild(chip);
    }
  }
  kwSub.appendChild(kwChips);
  notifCard.appendChild(kwSub);

  // 通知ONチャンネル一覧
  const chSub = el('div', 'ytc-modal-subblock');
  chSub.appendChild(
    el('div', 'ytc-modal-setting-label', `通知ONの登録チャンネル（${cn.channelKeys.length} 件）`),
  );
  if (cn.channelKeys.length === 0) {
    chSub.appendChild(
      el('p', 'ytc-modal-setting-help', 'チャンネル整理画面のベルアイコンから追加できます。'),
    );
  } else {
    const chList = el('div', 'ytc-modal-notif-ch-list');
    const cachedSubs = getCachedSubscribedChannels() ?? [];
    for (const key of cn.channelKeys) {
      const matched = cachedSubs.find(
        (c) =>
          (c.channelId && `/channel/${c.channelId.toLowerCase()}` === key) ||
          c.href.split('?')[0].replace(/\/$/, '').toLowerCase() === key,
      );
      const displayName = matched?.title ?? PRESET_CHANNEL_NAMES[key] ?? key;

      const row = el('div', 'ytc-modal-notif-ch-row');
      row.appendChild(el('span', 'ytc-modal-notif-ch-name', displayName));
      const rmBtn = el('button', 'ytc-modal-btn is-danger', '解除');
      rmBtn.type = 'button';
      rmBtn.addEventListener('click', () => {
        updateSettings({
          customNotifications: {
            ...cn,
            channelKeys: cn.channelKeys.filter((k) => k !== key),
          },
        });
      });
      row.appendChild(rmBtn);
      chList.appendChild(row);
    }
    chSub.appendChild(chList);
  }
  notifCard.appendChild(chSub);
  container.appendChild(notifCard);

  // 3. 消化キュープリセット（折りたたみ）
  const { details: dqDetails, body: dqBody } = createCollapsibleCard(
    `消化キュープリセット（${settings.digestQueuePresets.length} 件）`,
    '「おまかせ・まとめて再生」モーダルの消化キュータブからワンクリック実行できます。',
    false,
  );
  if (settings.digestQueuePresets.length === 0) {
    dqBody.appendChild(
      el('p', 'ytc-modal-setting-help', '保存済みプリセットはありません。'),
    );
  } else {
    for (const preset of settings.digestQueuePresets) {
      const row = el('div', 'ytc-modal-setting-row');
      const info = el('div', 'ytc-modal-setting-info');
      info.append(
        el('div', 'ytc-modal-setting-label', preset.name),
        el(
          'div',
          'ytc-modal-setting-help',
          `直近${preset.publishedWithinHours}時間・最大${preset.maxItems}本・${preset.sortOrder}`,
        ),
      );
      const delBtn = el('button', 'ytc-modal-btn is-danger', '削除');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        updateSettings({
          digestQueuePresets: settings.digestQueuePresets.filter(
            (p: DigestQueuePreset) => p.id !== preset.id,
          ),
        });
      });
      row.append(info, delBtn);
      dqBody.appendChild(row);
    }
  }
  container.appendChild(dqDetails);

  // 5. AI 自動フォルダ提案連携（折りたたみ）
  const ai = settings.aiFolderSuggest;
  const updateAi = (patch: Partial<AiFolderSuggestSettings>) => {
    updateSettings({ aiFolderSuggest: { ...ai, ...patch } });
  };
  const { details: aiDetails, body: aiBody } = createCollapsibleCard(
    'AI 連携（自動フォルダ提案）',
    'Ollama / OpenAI 互換 API / Gemini を使用して未分類チャンネルの分類先を提案します。APIキーは Drive 同期から除外されます。',
    ai.enabled,
  );

  aiBody.appendChild(
    createToggleRow(
      'AI 自動フォルダ提案を有効にする',
      '有効化時に接続先ホストへのアクセス権限を確認します。',
      ai.enabled,
      (wantEnable) => {
        if (!wantEnable) {
          aiStatusMessage = null;
          aiNeedsPermissionOrigin = null;
          updateAi({ enabled: false });
          return;
        }
        void (async () => {
          try {
            const perm = (await chrome.runtime.sendMessage({
              type: 'KUBEDECK_AI_REQUEST_PERMISSION',
              endpointUrl: ai.endpointUrl,
            })) as AiSuggestPermissionResponse | undefined;
            if (perm && perm.granted) {
              aiNeedsPermissionOrigin = null;
              aiStatusMessage = { kind: 'success', text: 'AI連携を有効にしました。' };
              updateAi({ enabled: true });
            } else {
              aiNeedsPermissionOrigin = perm?.needsOptionsGrant
                ? (perm.originPattern ?? null)
                : null;
              aiStatusMessage = {
                kind: 'error',
                text: perm?.error ?? 'ホスト権限が未許可のため有効化できませんでした。',
              };
              rerender();
            }
          } catch (err) {
            aiStatusMessage = {
              kind: 'error',
              text: err instanceof Error ? err.message : '権限確認に失敗しました。',
            };
            rerender();
          }
        })();
      },
    ),
  );

  const aiFields = el('div', 'ytc-ai-settings-grid');

  const provSelect = document.createElement('select');
  provSelect.className = 'ytc-modal-input';
  for (const opt of [
    { value: 'ollama', label: 'Ollama (ローカル)' },
    { value: 'openaiCompatible', label: 'OpenAI互換API' },
    { value: 'gemini', label: 'Gemini API' },
  ] as const) {
    const o = document.createElement('option');
    o.value = opt.value;
    o.textContent = opt.label;
    o.selected = ai.provider === opt.value;
    provSelect.appendChild(o);
  }
  provSelect.addEventListener('change', () => {
    const nextProvider = provSelect.value as AiFolderSuggestSettings['provider'];
    aiFetchedModels = [];
    aiNeedsPermissionOrigin = null;
    aiStatusMessage = null;
    const defaults: Record<
      AiFolderSuggestSettings['provider'],
      { endpointUrl: string; model: string }
    > = {
      ollama: { endpointUrl: 'http://localhost:11434/api/chat', model: 'qwen2.5:14b' },
      openaiCompatible: {
        endpointUrl: 'https://api.openai.com/v1/chat/completions',
        model: 'gpt-4o-mini',
      },
      gemini: {
        endpointUrl: 'https://generativelanguage.googleapis.com/v1beta',
        model: 'gemini-2.0-flash',
      },
    };
    const isKnownDefaultUrl = Object.values(defaults).some((d) => d.endpointUrl === ai.endpointUrl);
    const isKnownDefaultModel = Object.values(defaults).some((d) => d.model === ai.model);
    updateAi({
      provider: nextProvider,
      endpointUrl:
        !ai.endpointUrl || isKnownDefaultUrl ? defaults[nextProvider].endpointUrl : ai.endpointUrl,
      model: !ai.model || isKnownDefaultModel ? defaults[nextProvider].model : ai.model,
    });
  });
  const provWrap = el('label', 'ytc-modal-dq-field');
  provWrap.append(el('span', '', 'プロバイダ'), provSelect);

  const modelInput = document.createElement('input');
  modelInput.id = 'ytc-modal-ai-model-input';
  modelInput.type = 'text';
  modelInput.className = 'ytc-modal-input';
  modelInput.value = ai.model;
  modelInput.placeholder = '例: qwen2.5:14b';
  modelInput.addEventListener('change', () => updateAi({ model: modelInput.value.trim() }));
  const modelWrap = el('label', 'ytc-modal-dq-field');
  modelWrap.append(el('span', '', 'モデル名'), modelInput);

  const epInput = document.createElement('input');
  epInput.id = 'ytc-modal-ai-endpoint-input';
  epInput.type = 'url';
  epInput.className = 'ytc-modal-input';
  epInput.value = ai.endpointUrl;
  epInput.placeholder = 'http://localhost:11434/api/chat';
  epInput.addEventListener('change', () => updateAi({ endpointUrl: epInput.value.trim() }));
  const epWrap = el('label', 'ytc-modal-dq-field ytc-ai-field-wide');
  epWrap.append(el('span', '', 'エンドポイントURL'), epInput);

  const keyInput = document.createElement('input');
  keyInput.id = 'ytc-modal-ai-apikey-input';
  keyInput.type = 'password';
  keyInput.className = 'ytc-modal-input';
  keyInput.value = ai.apiKey ?? '';
  keyInput.placeholder = '（Ollama では通常不要）';
  keyInput.addEventListener('change', () => {
    const trimmed = keyInput.value.trim();
    updateAi({ apiKey: trimmed || undefined });
  });
  const keyWrap = el('label', 'ytc-modal-dq-field ytc-ai-field-wide');
  keyWrap.append(el('span', '', 'APIキー（Drive同期対象外）'), keyInput);

  aiFields.append(provWrap, modelWrap, epWrap, keyWrap);
  aiBody.appendChild(aiFields);

  const aiBtnRow = el('div', 'ytc-modal-input-row');
  const testBtn = el('button', 'ytc-modal-btn is-primary', aiTestBusy ? 'テスト中...' : '接続テスト');
  testBtn.type = 'button';
  testBtn.disabled = aiTestBusy;
  testBtn.addEventListener('click', () => {
    aiTestBusy = true;
    aiStatusMessage = null;
    rerender();
    void (async () => {
      try {
        const res = (await chrome.runtime.sendMessage({
          type: 'KUBEDECK_AI_TEST_CONNECTION',
          settings: ai,
        })) as AiTestConnectionResponse | undefined;
        if (res?.ok) {
          aiFetchedModels = res.models ?? [];
          aiStatusMessage = {
            kind: 'success',
            text:
              aiFetchedModels.length > 0
                ? `接続成功（モデル ${aiFetchedModels.length} 件取得）`
                : '接続に成功しました。',
          };
        } else {
          aiStatusMessage = {
            kind: 'error',
            text: res?.error ?? '接続テストに失敗しました。',
          };
        }
      } catch (err) {
        aiStatusMessage = {
          kind: 'error',
          text: err instanceof Error ? err.message : '接続テストに失敗しました。',
        };
      } finally {
        aiTestBusy = false;
        rerender();
      }
    })();
  });
  aiBtnRow.appendChild(testBtn);
  aiBody.appendChild(aiBtnRow);

  if (aiFetchedModels.length > 0) {
    const modelSel = document.createElement('select');
    modelSel.className = 'ytc-modal-input';
    for (const m of aiFetchedModels) {
      const o = document.createElement('option');
      o.value = m;
      o.textContent = m;
      o.selected = m === ai.model;
      modelSel.appendChild(o);
    }
    modelSel.addEventListener('change', () => updateAi({ model: modelSel.value }));
    aiBody.appendChild(modelSel);
  }

  if (aiNeedsPermissionOrigin) {
    aiBody.appendChild(
      el('p', 'ytc-modal-setting-help', `権限許可が必要なホスト: ${aiNeedsPermissionOrigin}`),
    );
  }
  if (aiStatusMessage) {
    const msg = el('div', `ytc-modal-notice is-${aiStatusMessage.kind}`, aiStatusMessage.text);
    aiBody.appendChild(msg);
  }

  container.appendChild(aiDetails);
  return container;
}
