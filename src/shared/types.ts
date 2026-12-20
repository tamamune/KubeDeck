/**
 * 拡張機能の設定データ（動画・ショートの列数、再生リスト順序・開閉状態）
 */
export interface ExtensionSettings {
  /** ホーム等の動画グリッド列数（0の場合はYouTube標準） */
  gridColumns: number;
  /** ショート動画グリッド列数（0の場合はYouTube標準） */
  shortsColumns: number;
  /** 再生リストの表示順（playlistIdの配列） */
  playlistOrder: string[];
  /** 再生リストごとの蛇腹閉じ状態（true=閉じ、false=開き） */
  collapsedPlaylists: Record<string, boolean>;
}

/**
 * 初期設定値
 */
export const DEFAULT_SETTINGS: ExtensionSettings = {
  gridColumns: 0,
  shortsColumns: 0,
  playlistOrder: [],
  collapsedPlaylists: {},
};
