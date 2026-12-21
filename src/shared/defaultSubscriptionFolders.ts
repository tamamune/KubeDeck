import { PRESET_FOLDER_CHANNELS } from './presetFolderChannels';
import { SubscriptionFolder } from './types';

/** 既定フォルダ構成プリセットのバージョン */
export const PRESET_SUBSCRIPTION_FOLDERS_VERSION = 2;

interface PresetFolderNode {
  id: string;
  name: string;
  children?: PresetFolderNode[];
}

/**
 * 添付スプレッドシート準拠の登録チャンネルフォルダ階層（大分類・中分類・小分類）
 */
const PRESET_FOLDER_TREE: ReadonlyArray<PresetFolderNode> = [
  {
    id: 'pf_entertainment',
    name: 'エンタメ・バラエティ',
    children: [
      { id: 'pf_entertainment_vlog', name: 'Vlog・雑談' },
      { id: 'pf_entertainment_comedy', name: 'お笑い・漫才' },
      { id: 'pf_entertainment_other', name: 'エンタメ・その他' },
    ],
  },
  {
    id: 'pf_horror',
    name: 'ホラー・怪談・オカルト',
    children: [
      { id: 'pf_horror_psychic', name: '心霊現象' },
      { id: 'pf_horror_urban_legend', name: '都市伝説' },
      { id: 'pf_horror_kaidan', name: '怪談' },
    ],
  },
  {
    id: 'pf_anime_movie',
    name: 'アニメ・漫画・映画・ドラマ',
    children: [
      { id: 'pf_anime_manga', name: 'アニメ・漫画' },
      { id: 'pf_movie_drama', name: '映画・ドラマ' },
    ],
  },
  {
    id: 'pf_music',
    name: '音楽・MV',
    children: [
      { id: 'pf_music_jp', name: '国内アーティスト' },
      { id: 'pf_music_idol', name: 'アイドル' },
      { id: 'pf_music_kpop_global', name: 'K-POP・海外アーティスト' },
      { id: 'pf_music_cover', name: 'カバー・演奏・オリジナル' },
      { id: 'pf_music_other', name: '音楽・その他' },
    ],
  },
  {
    id: 'pf_game',
    name: 'ゲーム・実況',
    children: [
      { id: 'pf_game_pc_news', name: 'PC ゲーム・ニュース' },
      { id: 'pf_game_retro', name: 'レトロゲーム・アーケード・ハードウェア' },
      { id: 'pf_game_play_review', name: 'ゲーム実況・レビュー' },
      { id: 'pf_game_other', name: 'ゲーム・その他' },
    ],
  },
  {
    id: 'pf_tech',
    name: 'テクノロジー・IT・ガジェット',
    children: [
      { id: 'pf_tech_pc', name: 'PC総合' },
      { id: 'pf_tech_gadget', name: 'ガジェット' },
      { id: 'pf_tech_electronics', name: '電子工作' },
      { id: 'pf_tech_ai_prog', name: 'AI ツール・プログラミング' },
    ],
  },
  {
    id: 'pf_diy_pet',
    name: 'DIY・ハンドメイド・ペット',
    children: [
      { id: 'pf_diy_repair', name: '電子機器・家電修理' },
      { id: 'pf_diy_3dprint', name: '3D プリンタ・自作ガジェット' },
      { id: 'pf_diy_gardening', name: '園芸・観葉植物' },
      { id: 'pf_diy_aquarium', name: 'アクアリウム' },
    ],
  },
  {
    id: 'pf_lifestyle',
    name: 'ライフスタイル・Vlog・暮らし',
    children: [
      { id: 'pf_lifestyle_daily', name: '日常・Vlog・生活記録' },
    ],
  },
  {
    id: 'pf_food',
    name: '料理・グルメ・食レポ・大食い',
    children: [
      { id: 'pf_food_cooking', name: '料理・グルメ' },
      { id: 'pf_food_report', name: '食レポ' },
      { id: 'pf_food_oogui', name: '大食い' },
      { id: 'pf_food_street', name: 'ストリートフード' },
    ],
  },
  {
    id: 'pf_travel',
    name: '旅行・キャンプ・地域情報',
    children: [
      { id: 'pf_travel_trip', name: '旅行・観光・旅日記' },
      { id: 'pf_travel_camp', name: 'キャンプ・車中泊' },
      {
        id: 'pf_travel_hokkaido',
        name: '北海道',
        children: [
          { id: 'pf_travel_hokkaido_sapporo', name: '札幌' },
          { id: 'pf_travel_hokkaido_hakodate', name: '函館' },
        ],
      },
      { id: 'pf_travel_okinawa', name: '沖縄' },
      { id: 'pf_travel_jp_other', name: '国内地域・その他' },
      { id: 'pf_travel_usa', name: 'アメリカ' },
      { id: 'pf_travel_china', name: '中国' },
      { id: 'pf_travel_korea', name: '韓国' },
      { id: 'pf_travel_overseas_other', name: '国外地域・その他' },
    ],
  },
  { id: 'pf_vehicle', name: '車・バイク・乗り物' },
  { id: 'pf_news', name: 'ニュース・雑学' },
  {
    id: 'pf_other_official',
    name: 'その他・公式・企業',
    children: [
      { id: 'pf_other_company', name: '企業公式' },
    ],
  },
  {
    id: 'pf_ava',
    name: 'AVA',
    children: [
      { id: 'pf_ava_sports', name: 'スポーツ・フィットネス' },
      { id: 'pf_ava_model', name: 'モデル・グラビア' },
      { id: 'pf_ava_apparel', name: '衣類・アパレルレビュー' },
      { id: 'pf_ava_vlog', name: 'Vlog・雑談' },
    ],
  },
];

/**
 * 既存フォルダの階層パス（例: "エンタメ・バラエティ > Vlog・雑談"）を構築する
 */
function buildFolderPath(
  folder: SubscriptionFolder,
  byId: Map<string, SubscriptionFolder>,
): string {
  const parts: string[] = [folder.name.trim()];
  const visited = new Set<string>([folder.id]);
  let cursor: string | null = folder.parentId ?? null;
  while (cursor && !visited.has(cursor)) {
    visited.add(cursor);
    const parent = byId.get(cursor);
    if (!parent) break;
    parts.unshift(parent.name.trim());
    cursor = parent.parentId ?? null;
  }
  return parts.join(' > ');
}

/**
 * 既存のチャンネル割り当て・独自フォルダを維持したまま既定のフォルダ構成（全56フォルダ）を適用する
 */
export function applyPresetSubscriptionFolders(
  existingFolders: SubscriptionFolder[],
): SubscriptionFolder[] {
  const existingById = new Map(existingFolders.map((f) => [f.id, f]));
  const existingByPath = new Map<string, SubscriptionFolder>();
  for (const f of existingFolders) {
    existingByPath.set(buildFolderPath(f, existingById), f);
  }

  const usedExistingIds = new Set<string>();
  const result: SubscriptionFolder[] = [];

  const flatten = (
    nodes: ReadonlyArray<PresetFolderNode>,
    parentId: string | null,
    parentPath: string,
  ) => {
    for (const node of nodes) {
      const fullPath = parentPath ? `${parentPath} > ${node.name}` : node.name;
      const matched = existingById.get(node.id) ?? existingByPath.get(fullPath);
      if (matched) {
        usedExistingIds.add(matched.id);
      }

      result.push({
        id: node.id,
        name: node.name,
        parentId,
        channelKeys: matched ? [...matched.channelKeys] : [],
        collapsed: matched ? matched.collapsed : true,
      });

      if (node.children && node.children.length > 0) {
        flatten(node.children, node.id, fullPath);
      }
    }
  };

  flatten(PRESET_FOLDER_TREE, null, '');

  // プリセットに存在しないユーザー独自フォルダは削除せず末尾に残す
  const idRemap = new Map<string, string>();
  const pathToPresetId = new Map<string, string>();
  const resultById = new Map(result.map((f) => [f.id, f]));
  for (const f of result) {
    pathToPresetId.set(buildFolderPath(f, resultById), f.id);
  }
  for (const old of existingFolders) {
    if (usedExistingIds.has(old.id)) {
      const mappedId = pathToPresetId.get(buildFolderPath(old, existingById));
      if (mappedId) {
        idRemap.set(old.id, mappedId);
      }
    }
  }

  // 既存の全フォルダで既に割り当て済みのチャンネルキーを収集（別フォルダへの重複登録を防止）
  const alreadyAssignedKeys = new Set<string>();
  for (const f of result) {
    for (const k of f.channelKeys) {
      alreadyAssignedKeys.add(k);
    }
  }
  for (const old of existingFolders) {
    if (usedExistingIds.has(old.id)) continue;
    for (const k of old.channelKeys) {
      alreadyAssignedKeys.add(k);
    }
  }

  // プリセットのチャンネル割り当てをマージ（既存割り当てを優先しつつ未登録分のみ追加）
  for (const folder of result) {
    const presetKeys = PRESET_FOLDER_CHANNELS[folder.id];
    if (!presetKeys || presetKeys.length === 0) continue;
    for (const key of presetKeys) {
      if (alreadyAssignedKeys.has(key)) continue;
      folder.channelKeys.push(key);
      alreadyAssignedKeys.add(key);
    }
  }

  for (const old of existingFolders) {
    if (usedExistingIds.has(old.id)) continue;
    const remappedParent = old.parentId ? (idRemap.get(old.parentId) ?? old.parentId) : null;
    result.push({
      ...old,
      parentId: remappedParent,
    });
  }

  return result;
}
