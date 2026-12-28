/**
 * YouTube DOM セレクタ集中管理 & 障害検知モジュール
 * - 複数候補のフォールバック配列を持たせ、YouTube 側の UI 変更時に影響箇所を即座に特定できるようにする
 * - ヒットしない場合は例外を投げず、内部メモリリングバッファ（最大80件）に警告ログを記録する
 */

/** 診断ログの最大保持件数（リングバッファ） */
const MAX_DIAGNOSTIC_LOGS = 80;

/** 同一セレクタキーの警告重複抑止期間（ms） */
const WARN_DEDUPE_MS = 30_000;

/** 診断ログの1エントリ */
export interface DiagnosticLogEntry {
  timestamp: number;
  level: 'warn' | 'error';
  source: string;
  message: string;
  detail?: string;
}

/** セレクタ適用スコープ */
export type SelectorScope = 'any' | 'watch' | 'home';

/** セレクタ定義の1項目 */
export interface SelectorDefinition {
  label: string;
  scope: SelectorScope;
  selectors: readonly string[];
}

/**
 * 主要 YouTube DOM セレクタの一元定義
 * 先頭が最優先の正規候補、2番目以降がフォールバック候補
 */
export const YT_SELECTORS = {
  playerContainer: {
    label: '動画プレイヤー',
    scope: 'watch',
    selectors: ['#movie_player', '.html5-video-player', 'ytd-player #movie_player'],
  },
  videoElement: {
    label: '動画要素 (video)',
    scope: 'watch',
    selectors: ['video.html5-main-video', '#movie_player video', 'ytd-player video'],
  },
  watchTitle: {
    label: '動画タイトル',
    scope: 'watch',
    selectors: [
      'ytd-watch-metadata h1 yt-formatted-string',
      '#title h1 yt-formatted-string',
      'h1.ytd-watch-metadata',
    ],
  },
  thumbnailCard: {
    label: 'サムネイルカード',
    scope: 'any',
    selectors: [
      'ytd-rich-item-renderer',
      'ytd-video-renderer',
      'ytd-grid-video-renderer',
      'yt-lockup-view-model',
    ],
  },
  feedContainer: {
    label: 'フィードコンテナ',
    scope: 'home',
    selectors: [
      'ytd-rich-grid-renderer #contents',
      'ytd-browse ytd-rich-grid-renderer',
      'ytd-two-column-browse-results-renderer #primary',
    ],
  },
  sidebarGuide: {
    label: '左サイドバー',
    scope: 'any',
    selectors: [
      'ytd-guide-renderer #sections',
      'tp-yt-app-drawer #guide-inner-content',
      '#guide-content',
    ],
  },
  miniSidebar: {
    label: 'ミニサイドバー',
    scope: 'any',
    selectors: ['ytd-mini-guide-renderer #items', 'ytd-mini-guide-renderer'],
  },
  notificationBell: {
    label: '通知ベル',
    scope: 'any',
    selectors: [
      'ytd-notification-topbar-button-renderer',
      '#buttons ytd-notification-topbar-button-renderer',
      'ytd-masthead ytd-notification-topbar-button-renderer',
    ],
  },
  mastheadEnd: {
    label: 'ヘッダー右ボタン群',
    scope: 'any',
    selectors: ['ytd-masthead #end #buttons', '#masthead #buttons'],
  },
  searchInput: {
    label: '検索ボックス',
    scope: 'any',
    selectors: [
      'yt-searchbox input.yt-searchbox-input',
      'ytd-searchbox input#search',
      'input[name="search_query"]',
    ],
  },
  chipBar: {
    label: 'ホームチップバー',
    scope: 'home',
    selectors: [
      'yt-chip-cloud-renderer',
      'ytd-feed-filter-chip-bar-renderer',
      '#chips-wrapper',
    ],
  },
} as const satisfies Record<string, SelectorDefinition>;

/** セレクタキー型 */
export type SelectorKey = keyof typeof YT_SELECTORS;

/** セレクタ疎通チェック結果 */
export interface SelectorHealthResult {
  key: SelectorKey;
  label: string;
  scope: SelectorScope;
  status: 'ok' | 'fallback' | 'ng' | 'skipped';
  matchedSelector: string | null;
  matchedIndex: number;
}

const diagnosticLogs: DiagnosticLogEntry[] = [];
const lastWarnAtByKey = new Map<string, number>();

/**
 * 内部診断リングバッファへ警告・エラーログを記録する
 */
export function recordDiagnosticLog(entry: Omit<DiagnosticLogEntry, 'timestamp'>): void {
  diagnosticLogs.push({
    timestamp: Date.now(),
    level: entry.level,
    source: entry.source,
    message: entry.message,
    detail: entry.detail,
  });
  if (diagnosticLogs.length > MAX_DIAGNOSTIC_LOGS) {
    diagnosticLogs.splice(0, diagnosticLogs.length - MAX_DIAGNOSTIC_LOGS);
  }
}

/**
 * 記録済みの診断ログ一覧を取得する（新しい順のコピー）
 */
export function getDiagnosticLogs(): DiagnosticLogEntry[] {
  return [...diagnosticLogs].reverse();
}

/**
 * 診断ログをすべて消去する
 */
export function clearDiagnosticLogs(): void {
  diagnosticLogs.length = 0;
  lastWarnAtByKey.clear();
}

/**
 * 同一キーの警告を一定時間重複抑止しつつ記録する
 */
function recordSelectorMiss(key: SelectorKey, mode: 'one' | 'all'): void {
  const now = Date.now();
  const dedupeKey = `${mode}:${key}`;
  const lastAt = lastWarnAtByKey.get(dedupeKey) ?? 0;
  if (now - lastAt < WARN_DEDUPE_MS) return;
  lastWarnAtByKey.set(dedupeKey, now);

  const def = YT_SELECTORS[key];
  recordDiagnosticLog({
    level: 'warn',
    source: 'selectors',
    message: `セレクタ未検出: ${def.label} (${key})`,
    detail: `試行候補: ${def.selectors.join(' | ')}`,
  });
}

/**
 * フォールバック配列を使って単一要素を安全に取得する
 */
export function querySelectorWithFallback<T extends Element = HTMLElement>(
  key: SelectorKey,
  root: ParentNode = document,
  options?: { silent?: boolean },
): T | null {
  const def = YT_SELECTORS[key];
  for (const selector of def.selectors) {
    try {
      const found = root.querySelector<T>(selector);
      if (found) return found;
    } catch (err) {
      if (!options?.silent) {
        recordDiagnosticLog({
          level: 'error',
          source: 'selectors',
          message: `セレクタ構文エラー: ${key}`,
          detail: `${selector} (${err instanceof Error ? err.message : String(err)})`,
        });
      }
    }
  }
  if (!options?.silent) {
    recordSelectorMiss(key, 'one');
  }
  return null;
}

/**
 * フォールバック配列を使って複数要素を安全に取得する
 */
export function querySelectorAllWithFallback<T extends Element = HTMLElement>(
  key: SelectorKey,
  root: ParentNode = document,
  options?: { silent?: boolean },
): T[] {
  const def = YT_SELECTORS[key];
  for (const selector of def.selectors) {
    try {
      const found = root.querySelectorAll<T>(selector);
      if (found.length > 0) return Array.from(found);
    } catch (err) {
      if (!options?.silent) {
        recordDiagnosticLog({
          level: 'error',
          source: 'selectors',
          message: `セレクタ構文エラー: ${key}`,
          detail: `${selector} (${err instanceof Error ? err.message : String(err)})`,
        });
      }
    }
  }
  if (!options?.silent) {
    recordSelectorMiss(key, 'all');
  }
  return [];
}

/**
 * 現在のパスからページスコープを判定する
 */
function detectCurrentScope(): 'watch' | 'home' | 'other' {
  const pathname = typeof location !== 'undefined' ? location.pathname : '';
  if (pathname === '/watch') return 'watch';
  if (pathname === '/' || pathname === '') return 'home';
  return 'other';
}

/**
 * 主要 YouTube セレクタの疎通チェックを実行する
 */
export function runSelectorHealthCheck(root: ParentNode = document): SelectorHealthResult[] {
  const currentScope = detectCurrentScope();
  const keys = Object.keys(YT_SELECTORS) as SelectorKey[];

  return keys.map((key) => {
    const def = YT_SELECTORS[key];
    if (def.scope !== 'any' && def.scope !== currentScope) {
      return {
        key,
        label: def.label,
        scope: def.scope,
        status: 'skipped',
        matchedSelector: null,
        matchedIndex: -1,
      };
    }

    for (let i = 0; i < def.selectors.length; i++) {
      const selector = def.selectors[i];
      try {
        if (root.querySelector(selector)) {
          return {
            key,
            label: def.label,
            scope: def.scope,
            status: i === 0 ? 'ok' : 'fallback',
            matchedSelector: selector,
            matchedIndex: i,
          };
        }
      } catch {
        // 個別セレクタの例外は握りつぶし次候補へ
      }
    }

    return {
      key,
      label: def.label,
      scope: def.scope,
      status: 'ng',
      matchedSelector: null,
      matchedIndex: -1,
    };
  });
}
