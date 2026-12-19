/**
 * 拡張機能の設定データ（動画・ショートの列数のみ）
 */
export interface ExtensionSettings {
  /** ホーム等の動画グリッド列数（0の場合はYouTube標準） */
  gridColumns: number;
  /** ショート動画グリッド列数（0の場合はYouTube標準） */
  shortsColumns: number;
}

/**
 * 初期設定値
 */
export const DEFAULT_SETTINGS: ExtensionSettings = {
  gridColumns: 0,
  shortsColumns: 0,
};
