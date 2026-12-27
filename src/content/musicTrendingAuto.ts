import {
  DEFAULT_TA_LEDGER,
  DEFAULT_TA_SETTINGS,
  mergeTaLedger,
  mergeTaSettings,
  TA_KEY_KEY,
  TA_LED_KEY,
  TA_SET_KEY,
  type TaLedger,
  type TaSettings,
  type TaSource,
} from '../shared/taTypes';

const SETTINGS_MODAL_ID = 'ytc-trending-music-modal';
const DAY_MS = 24 * 60 * 60 * 1000;

let cachedSet: TaSettings = { ...DEFAULT_TA_SETTINGS };
let cachedLed: TaLedger = { ...DEFAULT_TA_LEDGER };

export function getCachedTaState(): { set: TaSettings; led: TaLedger } {
  return { set: cachedSet, led: cachedLed };
}

/**
 * chrome.storage.local から tf-ta-set / tf-ta-led を読み込んでキャッシュ更新する
 */
export async function refreshTaCache(): Promise<{ set: TaSettings; led: TaLedger }> {
  const res = await chrome.storage.local.get([TA_SET_KEY, TA_LED_KEY]);
  cachedSet = mergeTaSettings(res[TA_SET_KEY]);
  cachedLed = mergeTaLedger(res[TA_LED_KEY]);
  return { set: cachedSet, led: cachedLed };
}

/**
 * サムネイル表示用の残り日数・取り置き（ピン留め）情報を返す
 */
export function getTaBadgeInfo(videoId: string): {
  isPinned: boolean;
  label: string;
  isUrgent: boolean;
} | null {
  if (cachedLed.keep[videoId]) {
    return { isPinned: true, label: '📌 取り置き', isUrgent: false };
  }

  const added = cachedLed.added[videoId];
  if (added) {
    const expireAt = added.at + cachedSet.days * DAY_MS;
    const remainingDays = Math.max(0, Math.ceil((expireAt - Date.now()) / DAY_MS));
    return {
      isPinned: false,
      label: remainingDays === 0 ? '本日削除' : `あと ${remainingDays} 日`,
      isUrgent: remainingDays <= 3,
    };
  }

  const seenAt = cachedLed.seen[videoId];
  if (seenAt) {
    const elapsedDays = Math.floor((Date.now() - seenAt) / DAY_MS);
    if (elapsedDays >= cachedSet.ask) {
      return {
        isPinned: false,
        label: `確認目安 ${elapsedDays}日`,
        isUrgent: true,
      };
    }
  }

  return null;
}

/**
 * 指定動画の取り置きフラグを Background へ送信して更新する（{ tf: "ta-keep", id, on }）
 */
export async function toggleTaKeep(videoId: string): Promise<boolean> {
  const nextOn = !cachedLed.keep[videoId];
  const res = (await chrome.runtime.sendMessage({
    tf: 'ta-keep',
    id: videoId,
    on: nextOn,
  })) as { ok?: boolean } | undefined;
  if (res?.ok) {
    if (nextOn) {
      cachedLed.keep[videoId] = 1;
    } else {
      delete cachedLed.keep[videoId];
    }
  }
  return Boolean(res?.ok);
}

/**
 * 音楽自動登録（tf-ta-*）の設定モーダルを開く
 */
export async function openTrendingMusicSettingsModal(
  defaultPlaylistId: string,
  onSynced?: (playlistId: string) => void,
): Promise<void> {
  const existing = document.getElementById(SETTINGS_MODAL_ID);
  if (existing) existing.remove();

  const stored = await chrome.storage.local.get([TA_SET_KEY, TA_LED_KEY, TA_KEY_KEY]);
  const set = mergeTaSettings(stored[TA_SET_KEY]);
  const led = mergeTaLedger(stored[TA_LED_KEY]);
  const apiKey = typeof stored[TA_KEY_KEY] === 'string' ? stored[TA_KEY_KEY] : '';
  cachedSet = set;
  cachedLed = led;

  const backdrop = document.createElement('div');
  backdrop.id = SETTINGS_MODAL_ID;
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');

  const card = document.createElement('div');
  card.className = 'ytc-tm-card';

  const title = document.createElement('h3');
  title.className = 'ytc-tm-title';
  title.textContent = '音楽の自動登録（急上昇ミュージック同期）';

  const desc = document.createElement('p');
  desc.className = 'ytc-tm-desc';
  desc.textContent =
    '日本の急上昇動画（Musicカテゴリ）を定期取得し、指定再生リストへ自動登録・期限削除します。手動削除した動画は再登録しません。';

  // 有効/無効
  const enabledRow = document.createElement('label');
  enabledRow.className = 'ytc-tm-toggle';
  const enabledText = document.createElement('span');
  enabledText.textContent = '自動同期を有効にする（3時間ごと確認 / 20時間間隔）';
  const enabledInput = document.createElement('input');
  enabledInput.type = 'checkbox';
  enabledInput.checked = set.on;
  enabledRow.append(enabledText, enabledInput);

  // 取得元 src
  const srcGroup = document.createElement('label');
  srcGroup.className = 'ytc-tm-field';
  srcGroup.innerHTML = '<span>取得元（src）</span>';
  const srcSelect = document.createElement('select');
  srcSelect.style.cssText =
    'padding:8px 10px;border-radius:9px;border:1px solid rgba(128,128,128,0.35);background:rgba(128,128,128,0.1);color:inherit;font-size:1.35rem;';
  srcSelect.innerHTML =
    '<option value="scrape">スクレイピング（youtube-trending.info・既定）</option><option value="api">YouTube Data API v3（APIキー必要）</option>';
  srcSelect.value = set.src;
  srcGroup.appendChild(srcSelect);

  // 登録先 pid
  const pidGroup = document.createElement('label');
  pidGroup.className = 'ytc-tm-field';
  pidGroup.innerHTML = '<span>登録先再生リスト ID（pid）</span>';
  const pidInput = document.createElement('input');
  pidInput.type = 'text';
  pidInput.value = set.pid || defaultPlaylistId;
  pidInput.placeholder = 'PL...';
  pidGroup.appendChild(pidInput);

  // APIキー（ローカル専用・同期対象外）
  const apiGroup = document.createElement('label');
  apiGroup.className = 'ytc-tm-field';
  apiGroup.innerHTML = '<span>YouTube Data API v3 キー（ローカル専用・Drive非同期）</span>';
  const apiInput = document.createElement('input');
  apiInput.type = 'password';
  apiInput.value = apiKey;
  apiInput.placeholder = 'AIzaSy...（取得元が api のとき使用）';
  apiGroup.appendChild(apiInput);

  // 自動削除日数 days
  const daysGroup = document.createElement('label');
  daysGroup.className = 'ytc-tm-field';
  daysGroup.innerHTML = '<span>自動登録動画を削除するまでの日数（days・既定 30）</span>';
  const daysInput = document.createElement('input');
  daysInput.type = 'number';
  daysInput.min = '1';
  daysInput.max = '365';
  daysInput.value = String(set.days);
  daysGroup.appendChild(daysInput);

  // 手動追加動画の確認目安日数 ask
  const askGroup = document.createElement('label');
  askGroup.className = 'ytc-tm-field';
  askGroup.innerHTML = '<span>手動追加動画の削除確認目安日数（ask・既定 60）</span>';
  const askInput = document.createElement('input');
  askInput.type = 'number';
  askInput.min = '1';
  askInput.max = '365';
  askInput.value = String(set.ask);
  askGroup.appendChild(askInput);

  const meta = document.createElement('p');
  meta.className = 'ytc-tm-meta';
  const lastOkText = led.lastOk ? new Date(led.lastOk).toLocaleString('ja-JP') : '未成功';
  meta.textContent = `最終成功: ${lastOkText} ／ 自動登録: ${Object.keys(led.added).length}件 ／ 取り置き: ${Object.keys(led.keep).length}件 ／ 削除済履歴: ${Object.keys(led.removed).length}件`;

  const status = document.createElement('p');
  status.className = 'ytc-tm-status';
  if (led.msg) {
    status.textContent = `前回結果: ${led.msg}`;
  } else {
    status.hidden = true;
  }

  const actions = document.createElement('div');
  actions.className = 'ytc-tm-actions';

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'ytc-pl-clear-cancel-btn';
  closeBtn.textContent = '閉じる';
  closeBtn.addEventListener('click', () => backdrop.remove());

  const runNowBtn = document.createElement('button');
  runNowBtn.type = 'button';
  runNowBtn.className = 'ytc-pl-clear-cancel-btn';
  runNowBtn.textContent = '今すぐ同期';

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'ytc-tm-save-btn';
  saveBtn.textContent = '保存';

  const saveForm = async (): Promise<TaSettings> => {
    const nextSet: TaSettings = mergeTaSettings({
      on: enabledInput.checked,
      src: (srcSelect.value === 'api' ? 'api' : 'scrape') as TaSource,
      pid: pidInput.value.trim(),
      days: Number(daysInput.value) || 30,
      ask: Number(askInput.value) || 60,
    });
    await chrome.storage.local.set({
      [TA_SET_KEY]: nextSet,
      [TA_KEY_KEY]: apiInput.value.trim(),
    });
    cachedSet = nextSet;
    return nextSet;
  };

  saveBtn.addEventListener('click', () => {
    void saveForm().then(() => {
      status.hidden = false;
      status.classList.remove('is-error');
      status.textContent = '設定を保存しました（tf-ta-set / tf-ta-key）。';
    });
  });

  runNowBtn.addEventListener('click', () => {
    runNowBtn.disabled = true;
    saveBtn.disabled = true;
    status.hidden = false;
    status.classList.remove('is-error');
    status.textContent = '急上昇ミュージックの差分同期を実行しています...';

    void saveForm()
      .then(async (savedSet) => {
        const res = (await chrome.runtime.sendMessage({ tf: 'ta-run' })) as
          | { ok?: boolean; msg?: string }
          | undefined;
        await refreshTaCache();
        if (!res?.ok) {
          throw new Error(res?.msg || '同期に失敗しました。');
        }
        status.textContent = res.msg || '同期が完了しました。';
        if (savedSet.pid) onSynced?.(savedSet.pid);
      })
      .catch((err) => {
        status.classList.add('is-error');
        status.textContent = err instanceof Error ? err.message : '同期エラーが発生しました。';
      })
      .finally(() => {
        runNowBtn.disabled = false;
        saveBtn.disabled = false;
      });
  });

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.remove();
  });

  actions.append(closeBtn, runNowBtn, saveBtn);
  card.append(
    title,
    desc,
    enabledRow,
    srcGroup,
    pidGroup,
    apiGroup,
    daysGroup,
    askGroup,
    meta,
    status,
    actions,
  );
  backdrop.appendChild(card);
  document.body.appendChild(backdrop);
}
