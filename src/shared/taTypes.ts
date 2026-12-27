/** ストレージキー：設定（Google Drive 同期対象） */
export const TA_SET_KEY = 'tf-ta-set';

/** ストレージキー：台帳・履歴（Google Drive 同期対象） */
export const TA_LED_KEY = 'tf-ta-led';

/** ストレージキー：YouTube Data API v3 キー（ローカルのみ・同期対象外） */
export const TA_KEY_KEY = 'tf-ta-key';

/** ストレージキー接頭辞：過去日付スクレイピングキャッシュ（ローカルのみ・同期対象外） */
export const TA_CACHE_PREFIX = 'tf-trdc-';

/** 定期実行アラーム名 */
export const TA_ALARM_NAME = 'tf-ta';

/** 急上昇候補の取得元 */
export type TaSource = 'scrape' | 'api';

/**
 * 音楽自動登録の設定（tf-ta-set）
 */
export interface TaSettings {
  /** 機能の有効/無効（既定: false） */
  on: boolean;
  /** 候補の取得元（既定: 'scrape'） */
  src: TaSource;
  /** 登録先の YouTube 再生リスト ID（既定: ''） */
  pid: string;
  /** 自動登録した動画をリストから外すまでの日数（既定: 30） */
  days: number;
  /** 手動追加動画の削除確認目安日数（既定: 60） */
  ask: number;
}

/**
 * 自動登録動画エントリ
 */
export interface TaAddedEntry {
  /** 登録日時（Unix ms） */
  at: number;
  /** 動画タイトル */
  t: string;
}

/**
 * 音楽自動登録の台帳・履歴（tf-ta-led）
 */
export interface TaLedger {
  /** 自動追加した動画（videoId -> { at, t }） */
  added: Record<string, TaAddedEntry>;
  /** 削除済みとして記録した動画（videoId -> 削除検知日時 ms） */
  removed: Record<string, number>;
  /** 手動追加された動画（videoId -> 初回検知日時 ms） */
  seen: Record<string, number>;
  /** 期限削除の対象外（取り置き）動画（videoId -> 1） */
  keep: Record<string, 1>;
  /** 最終実行試行日時（ms） */
  last: number;
  /** 最終成功日時（ms） */
  lastOk: number;
  /** 最終実行結果のステータスメッセージ */
  msg: string;
}

export const DEFAULT_TA_SETTINGS: TaSettings = {
  on: false,
  src: 'scrape',
  pid: '',
  days: 30,
  ask: 60,
};

export const DEFAULT_TA_LEDGER: TaLedger = {
  added: {},
  removed: {},
  seen: {},
  keep: {},
  last: 0,
  lastOk: 0,
  msg: '',
};

/**
 * TaSettings を安全に正規化する
 */
export function mergeTaSettings(raw: unknown): TaSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_TA_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const src: TaSource = obj.src === 'api' ? 'api' : 'scrape';
  const rawDays = typeof obj.days === 'number' ? obj.days : DEFAULT_TA_SETTINGS.days;
  const rawAsk = typeof obj.ask === 'number' ? obj.ask : DEFAULT_TA_SETTINGS.ask;

  return {
    on: typeof obj.on === 'boolean' ? obj.on : DEFAULT_TA_SETTINGS.on,
    src,
    pid: typeof obj.pid === 'string' ? obj.pid.trim() : DEFAULT_TA_SETTINGS.pid,
    days: Number.isFinite(rawDays) ? Math.min(365, Math.max(1, Math.round(rawDays))) : 30,
    ask: Number.isFinite(rawAsk) ? Math.min(365, Math.max(1, Math.round(rawAsk))) : 60,
  };
}

/**
 * TaLedger を安全に正規化する
 */
export function mergeTaLedger(raw: unknown): TaLedger {
  if (!raw || typeof raw !== 'object') {
    return { added: {}, removed: {}, seen: {}, keep: {}, last: 0, lastOk: 0, msg: '' };
  }
  const obj = raw as Record<string, unknown>;

  const added: Record<string, TaAddedEntry> = {};
  if (obj.added && typeof obj.added === 'object' && !Array.isArray(obj.added)) {
    for (const [id, val] of Object.entries(obj.added as Record<string, unknown>)) {
      if (!id || !val || typeof val !== 'object') continue;
      const e = val as Record<string, unknown>;
      if (typeof e.at === 'number' && Number.isFinite(e.at) && e.at > 0) {
        added[id] = { at: e.at, t: typeof e.t === 'string' ? e.t : '' };
      }
    }
  }

  const removed: Record<string, number> = {};
  if (obj.removed && typeof obj.removed === 'object' && !Array.isArray(obj.removed)) {
    for (const [id, val] of Object.entries(obj.removed as Record<string, unknown>)) {
      if (id && typeof val === 'number' && Number.isFinite(val) && val > 0) {
        removed[id] = val;
      }
    }
  }

  const seen: Record<string, number> = {};
  if (obj.seen && typeof obj.seen === 'object' && !Array.isArray(obj.seen)) {
    for (const [id, val] of Object.entries(obj.seen as Record<string, unknown>)) {
      if (id && typeof val === 'number' && Number.isFinite(val) && val > 0) {
        seen[id] = val;
      }
    }
  }

  const keep: Record<string, 1> = {};
  if (obj.keep && typeof obj.keep === 'object' && !Array.isArray(obj.keep)) {
    for (const [id, val] of Object.entries(obj.keep as Record<string, unknown>)) {
      if (id && val) {
        keep[id] = 1;
      }
    }
  }

  return {
    added,
    removed,
    seen,
    keep,
    last: typeof obj.last === 'number' && Number.isFinite(obj.last) ? obj.last : 0,
    lastOk: typeof obj.lastOk === 'number' && Number.isFinite(obj.lastOk) ? obj.lastOk : 0,
    msg: typeof obj.msg === 'string' ? obj.msg : '',
  };
}
