/** 急上昇ワードの集計時間範囲（時間単位） */
export type TrendHours = 4 | 24 | 48 | 168;

/** 急上昇ワードの対象地域コード（全国 'JP' または都道府県 'JP-01'〜'JP-47'） */
export type TrendGeo = string;

export type TrendGeoArea =
  | '全国'
  | '北海道・東北'
  | '関東'
  | '中部'
  | '近畿'
  | '中国・四国'
  | '九州・沖縄';

export interface TrendGeoOption {
  geo: string;
  label: string;
  shortLabel: string;
  area: TrendGeoArea;
}

/** 地域別インタレストのデフォルト表示都道府県（5都府県） */
export const DEFAULT_TRACKED_REGIONS: readonly string[] = [
  'JP-13',
  'JP-27',
  'JP-14',
  'JP-23',
  'JP-40',
];

/** 地域選択肢一覧（日本全国＋47都道府県） */
export const TREND_GEO_OPTIONS: ReadonlyArray<TrendGeoOption> = [
  { geo: 'JP', label: '日本全国', shortLabel: '日本', area: '全国' },
  // 北海道・東北
  { geo: 'JP-01', label: '北海道', shortLabel: '北海道', area: '北海道・東北' },
  { geo: 'JP-02', label: '青森県', shortLabel: '青森', area: '北海道・東北' },
  { geo: 'JP-03', label: '岩手県', shortLabel: '岩手', area: '北海道・東北' },
  { geo: 'JP-04', label: '宮城県', shortLabel: '宮城', area: '北海道・東北' },
  { geo: 'JP-05', label: '秋田県', shortLabel: '秋田', area: '北海道・東北' },
  { geo: 'JP-06', label: '山形県', shortLabel: '山形', area: '北海道・東北' },
  { geo: 'JP-07', label: '福島県', shortLabel: '福島', area: '北海道・東北' },
  // 関東
  { geo: 'JP-08', label: '茨城県', shortLabel: '茨城', area: '関東' },
  { geo: 'JP-09', label: '栃木県', shortLabel: '栃木', area: '関東' },
  { geo: 'JP-10', label: '群馬県', shortLabel: '群馬', area: '関東' },
  { geo: 'JP-11', label: '埼玉県', shortLabel: '埼玉', area: '関東' },
  { geo: 'JP-12', label: '千葉県', shortLabel: '千葉', area: '関東' },
  { geo: 'JP-13', label: '東京都', shortLabel: '東京', area: '関東' },
  { geo: 'JP-14', label: '神奈川県', shortLabel: '神奈川', area: '関東' },
  // 中部
  { geo: 'JP-15', label: '新潟県', shortLabel: '新潟', area: '中部' },
  { geo: 'JP-16', label: '富山県', shortLabel: '富山', area: '中部' },
  { geo: 'JP-17', label: '石川県', shortLabel: '石川', area: '中部' },
  { geo: 'JP-18', label: '福井県', shortLabel: '福井', area: '中部' },
  { geo: 'JP-19', label: '山梨県', shortLabel: '山梨', area: '中部' },
  { geo: 'JP-20', label: '長野県', shortLabel: '長野', area: '中部' },
  { geo: 'JP-21', label: '岐阜県', shortLabel: '岐阜', area: '中部' },
  { geo: 'JP-22', label: '静岡県', shortLabel: '静岡', area: '中部' },
  { geo: 'JP-23', label: '愛知県', shortLabel: '愛知', area: '中部' },
  // 近畿
  { geo: 'JP-24', label: '三重県', shortLabel: '三重', area: '近畿' },
  { geo: 'JP-25', label: '滋賀県', shortLabel: '滋賀', area: '近畿' },
  { geo: 'JP-26', label: '京都府', shortLabel: '京都', area: '近畿' },
  { geo: 'JP-27', label: '大阪府', shortLabel: '大阪', area: '近畿' },
  { geo: 'JP-28', label: '兵庫県', shortLabel: '兵庫', area: '近畿' },
  { geo: 'JP-29', label: '奈良県', shortLabel: '奈良', area: '近畿' },
  { geo: 'JP-30', label: '和歌山県', shortLabel: '和歌山', area: '近畿' },
  // 中国・四国
  { geo: 'JP-31', label: '鳥取県', shortLabel: '鳥取', area: '中国・四国' },
  { geo: 'JP-32', label: '島根県', shortLabel: '島根', area: '中国・四国' },
  { geo: 'JP-33', label: '岡山県', shortLabel: '岡山', area: '中国・四国' },
  { geo: 'JP-34', label: '広島県', shortLabel: '広島', area: '中国・四国' },
  { geo: 'JP-35', label: '山口県', shortLabel: '山口', area: '中国・四国' },
  { geo: 'JP-36', label: '徳島県', shortLabel: '徳島', area: '中国・四国' },
  { geo: 'JP-37', label: '香川県', shortLabel: '香川', area: '中国・四国' },
  { geo: 'JP-38', label: '愛媛県', shortLabel: '愛媛', area: '中国・四国' },
  { geo: 'JP-39', label: '高知県', shortLabel: '高知', area: '中国・四国' },
  // 九州・沖縄
  { geo: 'JP-40', label: '福岡県', shortLabel: '福岡', area: '九州・沖縄' },
  { geo: 'JP-41', label: '佐賀県', shortLabel: '佐賀', area: '九州・沖縄' },
  { geo: 'JP-42', label: '長崎県', shortLabel: '長崎', area: '九州・沖縄' },
  { geo: 'JP-43', label: '熊本県', shortLabel: '熊本', area: '九州・沖縄' },
  { geo: 'JP-44', label: '大分県', shortLabel: '大分', area: '九州・沖縄' },
  { geo: 'JP-45', label: '宮崎県', shortLabel: '宮崎', area: '九州・沖縄' },
  { geo: 'JP-46', label: '鹿児島県', shortLabel: '鹿児島', area: '九州・沖縄' },
  { geo: 'JP-47', label: '沖縄県', shortLabel: '沖縄', area: '九州・沖縄' },
];

const TREND_GEO_MAP = new Map<string, TrendGeoOption>(
  TREND_GEO_OPTIONS.map((opt) => [opt.geo, opt]),
);

/**
 * 有効な地域コード（'JP' または 'JP-01'〜'JP-47'）かを判定する
 */
export function isValidTrendGeo(geo: string): boolean {
  return TREND_GEO_MAP.has(geo);
}

/**
 * 地域コードから都道府県名・地域名ラベルを取得する
 */
export function getTrendGeoLabel(geo: string, short = false): string {
  const opt = TREND_GEO_MAP.get(geo);
  if (!opt) return short ? '日本' : '日本全国';
  return short ? opt.shortLabel : opt.label;
}

/** Google Trends 本家の公式カテゴリ ID（1〜20）→ 内部カテゴリID マップ */
export const GOOGLE_TREND_CATEGORY_ID_MAP: Readonly<Record<number, Exclude<TrendCategory, 'all'>>> = {
  1: 'autos',
  2: 'beauty',
  3: 'business',
  4: 'entertainment',
  5: 'food',
  6: 'games',
  7: 'health',
  8: 'hobbies',
  9: 'jobs_edu',
  10: 'law_gov',
  11: 'other',
  13: 'pets',
  14: 'politics',
  15: 'science',
  16: 'shopping',
  17: 'sports',
  18: 'tech',
  19: 'travel',
  20: 'climate',
};

/**
 * 本家公式カテゴリ ID（配列または単一数値）を内部カテゴリID配列へ変換する
 */
export function mapGoogleCategoryIds(rawIds: unknown): Exclude<TrendCategory, 'all'>[] {
  const list = Array.isArray(rawIds) ? rawIds : typeof rawIds === 'number' ? [rawIds] : [];
  const unique = new Set<Exclude<TrendCategory, 'all'>>();
  for (const id of list) {
    if (typeof id === 'number') {
      const mapped = GOOGLE_TREND_CATEGORY_ID_MAP[id];
      if (mapped) unique.add(mapped);
    }
  }
  return unique.size > 0 ? Array.from(unique) : ['other'];
}

/**
 * 数値の検索ボリュームを表示用文字列へ整形する（例: 50000 → "5万+"）
 */
export function formatTrafficNumber(num: number): string {
  if (!Number.isFinite(num) || num <= 0) return '';
  if (num >= 100_000_000) return `${Math.round(num / 100_000_000)}億+`;
  if (num >= 10_000) return `${Math.round(num / 10_000)}万+`;
  return `${Math.round(num).toLocaleString('ja-JP')}+`;
}

/** 本家 Google Trends 日本語版準拠のカテゴリ分類 */
export type TrendCategory =
  | 'all'
  | 'entertainment'
  | 'games'
  | 'shopping'
  | 'sports'
  | 'tech'
  | 'business'
  | 'food'
  | 'pets'
  | 'beauty'
  | 'health'
  | 'law_gov'
  | 'politics'
  | 'science'
  | 'climate'
  | 'jobs_edu'
  | 'autos'
  | 'hobbies'
  | 'travel'
  | 'other';

/** 急上昇ワードの温度感（5段階ヒートレベル） */
export type TrendHeatLevel = 'blazing' | 'hot' | 'warm' | 'cool' | 'cold';

/** 急上昇ワードの温度情報 */
export interface TrendHeatInfo {
  level: TrendHeatLevel;
  score: number;
  label: string;
  shortLabel: string;
  icon: string;
}

/** カテゴリ選択肢一覧（本家 Google Trends 日本語版と同じ表記） */
export const TREND_CATEGORY_OPTIONS: ReadonlyArray<{
  category: TrendCategory;
  label: string;
}> = [
  { category: 'all', label: 'すべてのカテゴリ' },
  { category: 'entertainment', label: 'エンターテイメント' },
  { category: 'games', label: 'ゲーム' },
  { category: 'shopping', label: 'ショッピング' },
  { category: 'sports', label: 'スポーツ' },
  { category: 'tech', label: 'テクノロジー' },
  { category: 'business', label: 'ビジネス、金融' },
  { category: 'food', label: 'フード、ドリンク' },
  { category: 'pets', label: 'ペット、動物' },
  { category: 'beauty', label: '美容、ファッション' },
  { category: 'health', label: '健康' },
  { category: 'law_gov', label: '法律、政府' },
  { category: 'politics', label: '政治' },
  { category: 'science', label: '科学' },
  { category: 'climate', label: '気候' },
  { category: 'jobs_edu', label: '求人、教育' },
  { category: 'autos', label: '自動車、乗り物' },
  { category: 'hobbies', label: '趣味、余暇' },
  { category: 'travel', label: '旅行、交通' },
  { category: 'other', label: 'その他' },
];

/** カテゴリIDから表示ラベルへのマップ */
export const TREND_CATEGORY_LABEL_MAP: Record<Exclude<TrendCategory, 'all'>, string> =
  Object.fromEntries(
    TREND_CATEGORY_OPTIONS.filter(
      (opt): opt is { category: Exclude<TrendCategory, 'all'>; label: string } =>
        opt.category !== 'all',
    ).map((opt) => [opt.category, opt.label]),
  ) as Record<Exclude<TrendCategory, 'all'>, string>;

const CATEGORY_KEYWORDS: ReadonlyArray<{
  category: Exclude<TrendCategory, 'all'>;
  keywords: string[];
}> = [
  {
    category: 'sports',
    keywords: [
      '野球', 'プロ野球', 'mlb', 'メジャー', '大谷', '高校野球', '甲子園', 'wbc',
      'サッカー', 'jリーグ', '日本代表', 'ワールドカップ', 'プレミアリーグ',
      'マンチェスター', 'ニューカッスル', 'リバプール', 'アーセナル', 'チェルシー',
      'トッテナム', 'バルセロナ', 'レアル', 'バイエルン', 'ドルトムント', 'パリsg',
      'セリエa', 'ブンデス', 'ラ・リーガ', 'チャンピオンズリーグ', 'europa', 'dazn',
      'fc', 'gk', 'fw', 'mf', 'df', 'ゴール', 'リーグ', '得点', '試合', '選手', '監督',
      '移籍', '契約', 'ドラフト', 'ホームラン', '優勝', '駅伝', 'マラソン',
      'テニス', 'ゴルフ', 'バスケ', 'nba', 'bリーグ', 'バレー', 'vリーグ', 'ラグビー',
      '大相撲', '相撲', '競馬', '有馬記念', 'ダービー', '競輪', '競艇', 'ボートレース',
      'ボクシング', '総合格闘技', '格闘技', 'rizin', 'ufc', 'wwe', 'プロレス',
      'f1', '陸上', '水泳', 'フィギュア', 'スケート', 'オリンピック', 'パラリンピック',
      'スポーツ', 'スポニチ', '日刊スポーツ', 'サンスポ', 'number', 'ゲキサカ', 'サッカーキング',
    ],
  },
  {
    category: 'games',
    keywords: [
      'ゲーム', '任天堂', 'nintendo', 'switch', 'ps5', 'ps4', 'xbox', 'steam', 'epic',
      'ポケモン', 'ポケットモンスター', 'モンハン', 'モンスターハンター', 'ドラクエ',
      'ドラゴンクエスト', 'ファイナルファンタジー', 'ff14', 'ff16', 'ゼルダ', 'マリオ',
      'スプラトゥーン', 'スマブラ', 'カービィ', '原神', '崩壊', 'スターレイル', 'ゼンゼロ',
      'マイクラ', 'マインクラフト', 'フォートナイト', 'apex', 'valorant', 'lol',
      'ブルアカ', 'ブルーアーカイブ', 'ウマ娘', 'fgo', 'パズドラ', 'モンスト', 'グラブル',
      'プロセカ', 'シャドバ', '遊戯王', 'デュエマ', 'ポケカ', 'tcg', 'eスポーツ', 'esports',
      'ファミ通', '4gamer', '電ファミニコ', 'gamewith', 'ゲームウィズ', 'rpg', 'fps',
    ],
  },
  {
    category: 'entertainment',
    keywords: [
      '映画', 'ドラマ', 'アニメ', '声優', '漫画', 'コミック', 'ラノベ', '小説',
      'ライブ', 'コンサート', 'フェス', 'ツアー', 'アルバム', '新曲', 'シングル', 'mv',
      '歌', '歌手', 'バンド', 'アイドル', 'ジャニーズ', 'staro', '乃木坂', '櫻坂', '日向坂',
      'ハロプロ', 'akb', 'k-pop', 'bts', 'twice', '俳優', '女優', 'タレント', '芸人', 'お笑い',
      'youtuber', 'vtuber', 'にじさんじ', 'ホロライブ', '配信者',
      '結婚', '熱愛', '離婚', '妊娠', '出産', '卒業', '脱退', '引退', '訃報',
      '芸能', 'エンタメ', '紅白', '視聴率', 'バラエティ', 'テレビ番組', '大河', '朝ドラ',
      'netflix', 'prime video', 'disney+', 'hulu', 'u-next', 'tver', '舞台', 'ミュージカル',
      '写真集', 'グラビア', 'モデル', 'オリコン', 'ナタリー', 'シネマトゥデイ', 'モデルプレス',
      'ビルボード', 'billboard', 'リアルサウンド', 'ザテレビジョン',
    ],
  },
  {
    category: 'tech',
    keywords: [
      'ai', '人工知能', 'chatgpt', 'openai', 'gemini', 'claude', 'llm', 'copilot',
      'google', 'apple', 'iphone', 'ipad', 'mac', 'macbook', 'ios', 'android', 'pixel',
      'windows', 'microsoft', 'sony', 'panasonic', 'samsung', 'galaxy', 'xiaomi',
      'スマホ', 'pc', 'パソコン', 'ノートpc', 'gpu', 'cpu', 'nvidia', 'amd', 'intel', '半導体',
      'アプリ', 'ソフトウェア', 'アップデート', 'os', '通信障害', '障害', 'メンテナンス',
      'サイバー', 'セキュリティ', '脆弱性', 'ハッキング', 'vpn', 'クラウド', 'aws', 'github',
      'テクノロジー', 'テック', 'ロボット', 'ドローン', 'vr', 'ar', 'xr',
      'itmedia', 'impress', 'gizmodo', 'ascii', 'engadget', 'cnet', 'gigazine',
    ],
  },
  {
    category: 'business',
    keywords: [
      '株価', '日経平均', '日経', 'topix', 'nyダウ', 'nasdaq', 's&p', '株式', '上場', 'ipo',
      '為替', '円安', '円高', 'ドル', 'ユーロ', '決算', '売上', '利益', '赤字', '黒字',
      '投資', 'nisa', 'ideco', '仮想通貨', '暗号資産', 'ビットコイン', 'イーサリアム',
      '金利', '日銀', 'frb', 'インフレ', 'デフレ', '物価', '値上げ', '値下げ', '景気',
      '企業', '会社', '買収', 'm&a', '提携', '倒産', '破産', 'リストラ', '給料', '賃上げ', 'ボーナス',
      '税金', '確定申告', '控除', '経済', 'ビジネス', '金融', '銀行', '証券', '保険', 'クレカ',
      '日経新聞', 'ロイター', 'ブルームバーグ', '東洋経済', 'ダイヤモンド', '財経',
    ],
  },
  {
    category: 'shopping',
    keywords: [
      'amazon', 'アマゾン', '楽天', 'yahooショッピング', 'メルカリ', 'セール', '初売り',
      'ブラックフライデー', 'プライムデー', '福袋', 'ポイント', '還元', 'クーポン',
      '予約', '発売日', '再販', '限定', 'コラボ', '完売', '売り切れ', '抽選', '定価',
      '通販', 'ec', '店舗', 'イオン', 'ドンキ', 'ニトリ', '無印', 'costco', 'コストコ',
      'ショッピング', '買い物', '雑貨', '家電', '新作', '新商品',
    ],
  },
  {
    category: 'food',
    keywords: [
      'グルメ', 'レシピ', '料理', 'ラーメン', '寿司', '焼肉', 'カレー', 'パスタ', 'うどん', 'そば',
      'スイーツ', 'ケーキ', 'アイス', 'チョコ', 'パン', 'カフェ', 'コーヒー', '紅茶', '抹茶',
      '酒', 'ビール', 'ワイン', '日本酒', 'ウイスキー', '居酒屋', 'ドリンク', 'ジュース',
      'スタバ', 'スターバックス', 'マクドナルド', 'マック', 'ケンタッキー', 'ミスド', 'モス',
      '吉野家', 'すき家', '松屋', 'サイゼリヤ', 'スシロー', 'くら寿司', 'はま寿司',
      'セブン', 'ファミマ', 'ローソン', 'コンビニ', '食品', '飲食', 'フード', '食べ放題',
    ],
  },
  {
    category: 'pets',
    keywords: [
      '犬', '猫', 'ネコ', 'イヌ', 'ペット', '動物', '動物園', '水族館', 'パンダ', 'イルカ',
      'ペンギン', 'ハムスター', 'うさぎ', 'インコ', '鳥', '保護犬', '保護猫', 'トリミング',
      'キャットフード', 'ドッグフード', '動物病院', '獣医', '野生', 'クマ', '熊', '鹿', '猿',
    ],
  },
  {
    category: 'beauty',
    keywords: [
      '美容', 'コスメ', 'メイク', 'スキンケア', 'リップ', 'ファンデ', '化粧水', '美容液',
      'ネイル', 'ヘアスタイル', '美容室', '香水', '脱毛', '美白', 'アンチエイジング',
      'ファッション', 'コーデ', 'ユニクロ', 'uniqlo', 'gu', 'zara', 'しまむら', 'スニーカー',
      'バッグ', 'ブランド', 'ジュエリー', 'アパレル', '雑誌', 'トレンド服', '着こなし',
    ],
  },
  {
    category: 'health',
    keywords: [
      '健康', '医療', '病院', '治療', '手術', '薬', 'ワクチン', '感染', 'インフルエンザ', 'コロナ',
      '発熱', '風邪', '花粉症', 'アレルギー', 'がん', '癌', '糖尿病', '高血圧', 'うつ', 'メンタル',
      '睡眠', 'ダイエット', '筋トレ', 'ストレッチ', 'ヨガ', '栄養', 'ビタミン', 'サプリ',
      '体調', '病気', '症状', '医師', '厚生労働省', '介護', '救急', '健康診断',
    ],
  },
  {
    category: 'law_gov',
    keywords: [
      '事件', '事故', '逮捕', '容疑', '起訴', '裁判', '判決', '殺人', '詐欺', '強盗', '窃盗',
      '横領', '暴行', '警察', '検察', '弁護士', '法律', '法改正', '条例', '規制', '罰則',
      '火災', '火事', '捜査', '消防', '自治体', '役所', '省庁', '政府', '行政', '国税庁',
      '著作権', '個人情報', '訴訟', '和解', '懲役', '罰金',
    ],
  },
  {
    category: 'politics',
    keywords: [
      '政治', '選挙', '総選挙', '衆院選', '参院選', '都知事選', '首相', '総理', '大臣', '国会',
      '法案', '与党', '野党', '自民党', '立憲', '維新', '公明', '国民民主', '共産', 'れいわ',
      '大統領', 'トランプ', 'バイデン', '外交', '首脳会談', '戦争', '紛争', '軍事', '防衛',
      '国際', '国連', '内閣', '支持率', '政策', '予算', '増税', '減税', '年金', '福祉',
    ],
  },
  {
    category: 'science',
    keywords: [
      '科学', '研究', '論文', '実験', '発見', '開発', '物理', '化学', '生物', '数学', '医学',
      '宇宙', 'ロケット', 'nasa', 'jaxa', 'spacex', '衛星', '月', '火星', '銀河', 'ブラックホール',
      '流星群', '彗星', '日食', '月食', '天文', '恐竜', '化石', '遺伝子', 'dna', 'ノーベル賞',
      '量子', '核融合', '再生医療', 'ips細胞',
    ],
  },
  {
    category: 'climate',
    keywords: [
      '天気', '気象', '予報', '気温', '猛暑', '熱中症', '寒波', '大雪', '積雪', '雪',
      '台風', '大雨', '豪雨', '線状降水帯', '洪水', '警報', '注意報', '雷', '竜巻',
      '地震', '震度', '津波', '噴火', '火山', '災害', '避難', '気候', '温暖化', '桜', '開花',
      '紅葉', '梅雨', '黄砂', 'pm2.5', 'ウェザーニュース', '日本気象協会',
    ],
  },
  {
    category: 'jobs_edu',
    keywords: [
      '求人', '転職', '就職', '就活', '採用', '新卒', 'アルバイト', 'バイト', '副業', '在宅ワーク',
      'リモートワーク', '年収', '給与', 'キャリア', '資格', '試験', '合格', '受験', '共通テスト',
      '高校', '大学', '中学', '小学校', '学校', '先生', '教師', '教育', '授業', '塾', '奨学金',
      '卒業式', '入学式', '子育て', '育児', '保育園', '幼稚園', 'インターン',
    ],
  },
  {
    category: 'autos',
    keywords: [
      '車', '自動車', '新車', '中古車', 'トヨタ', 'ホンダ', '日産', 'マツダ', 'スバル', 'スズキ',
      'ダイハツ', 'レクサス', 'テスラ', 'bmw', 'ベンツ', 'ポルシェ', 'フェラーリ', 'suv', '軽自動車',
      'ev', '電気自動車', 'ハイブリッド', '自動運転', 'バイク', 'オートバイ', '高速道路', '渋滞',
      '車検', '免許', 'タイヤ', 'ガソリン', 'リコール', 'モーターショー', '交通',
    ],
  },
  {
    category: 'hobbies',
    keywords: [
      '趣味', '余暇', 'キャンプ', 'アウトドア', '登山', '釣り', 'カメラ', '写真', 'プラモデル',
      'ガンプラ', '模型', 'フィギュア', 'ぬいぐるみ', 'カプセルトイ', 'ガチャ', 'diy', '園芸',
      '手芸', '読書', '美術館', '博物館', '展覧会', '展示会', '占い', '将棋', '囲碁', '麻雀',
      'パチンコ', 'パチスロ', 'ボウリング', 'カラオケ', 'サウナ', '温泉',
    ],
  },
  {
    category: 'travel',
    keywords: [
      '旅行', '観光', 'ホテル', '旅館', '宿泊', 'ツアー', 'リゾート', '海外旅行', '国内旅行',
      '飛行機', '航空', 'ana', 'jal', 'lcc', '空港', '成田', '羽田', '関空', 'パスポート',
      '新幹線', '電車', '鉄道', 'jr', '地下鉄', 'バス', '運休', '遅延', 'ダイヤ', '切符', 'suica',
      'ディズニー', 'usj', '万博', 'テーマパーク', '北海道', '沖縄', '京都', '箱根', '熱海', '軽井沢',
      'インバウンド', '出国', '入国', 'クルーズ',
    ],
  },
];

/**
 * タイトルおよび関連ニュース文字列から本家準拠のカテゴリを推定する
 */
export function classifyTrendCategory(
  title: string,
  newsItems: Array<{ title: string; snippet: string; source: string }>,
): Exclude<TrendCategory, 'all'> {
  const lowerTitle = title.toLowerCase();
  const combined = [
    lowerTitle,
    ...newsItems.map((n) => `${n.title} ${n.snippet} ${n.source}`.toLowerCase()),
  ].join(' ');

  let bestCategory: Exclude<TrendCategory, 'all'> = 'other';
  let bestScore = 0;

  for (const group of CATEGORY_KEYWORDS) {
    let score = 0;
    for (const kw of group.keywords) {
      if (combined.includes(kw)) {
        // キーワードがタイトル本体に含まれる場合は重みを高くする
        score += lowerTitle.includes(kw) ? 3 : 1;
      }
    }
    if (score > bestScore) {
      bestScore = score;
      bestCategory = group.category;
    }
  }

  return bestCategory;
}

/**
 * approxTraffic 文字列（例："10万+"、"50000+"、"200+"、"10K+"）を数値化する
 */
export function parseApproxTraffic(approxTraffic: string): number {
  if (!approxTraffic) return 0;
  const cleaned = approxTraffic.replace(/[,+\s]/g, '').toUpperCase();
  const match = cleaned.match(/^(\d+(?:\.\d+)?)(万|億|K|M)?/);
  if (!match) return 0;
  const base = parseFloat(match[1]);
  if (!Number.isFinite(base)) return 0;
  const unit = match[2];
  if (unit === '億') return base * 100_000_000;
  if (unit === '万') return base * 10_000;
  if (unit === 'M') return base * 1_000_000;
  if (unit === 'K') return base * 1_000;
  return base;
}

/**
 * 検索規模と経過時間から「熱い〜冷たい」の温度感（0〜100・5段階）を算出する
 */
export function computeTrendHeat(approxTraffic: string, timestamp: number): TrendHeatInfo {
  const traffic = parseApproxTraffic(approxTraffic);

  // 検索規模スコア（最大70点、対数スケール）
  let trafficScore = 0;
  if (traffic >= 100_000) trafficScore = 70;
  else if (traffic >= 50_000) trafficScore = 62;
  else if (traffic >= 20_000) trafficScore = 54;
  else if (traffic >= 10_000) trafficScore = 46;
  else if (traffic >= 5_000) trafficScore = 38;
  else if (traffic >= 2_000) trafficScore = 30;
  else if (traffic >= 1_000) trafficScore = 24;
  else if (traffic >= 500) trafficScore = 18;
  else if (traffic >= 200) trafficScore = 12;
  else if (traffic > 0) trafficScore = 8;

  // 新着鮮度スコア（最大30点）
  let recencyScore = 10;
  if (timestamp && Number.isFinite(timestamp)) {
    const ageHours = Math.max(0, (Date.now() - timestamp) / 3_600_000);
    if (ageHours <= 1) recencyScore = 30;
    else if (ageHours <= 3) recencyScore = 24;
    else if (ageHours <= 6) recencyScore = 18;
    else if (ageHours <= 12) recencyScore = 12;
    else if (ageHours <= 24) recencyScore = 7;
    else if (ageHours <= 48) recencyScore = 3;
    else recencyScore = 0;
  }

  const score = Math.max(0, Math.min(100, Math.round(trafficScore + recencyScore)));

  if (score >= 80) {
    return { level: 'blazing', score, label: '激熱', shortLabel: '激熱', icon: '🔥' };
  }
  if (score >= 60) {
    return { level: 'hot', score, label: '熱い', shortLabel: '熱い', icon: '🟠' };
  }
  if (score >= 40) {
    return { level: 'warm', score, label: '注目', shortLabel: '注目', icon: '🟡' };
  }
  if (score >= 22) {
    return { level: 'cool', score, label: 'やや落ち着き', shortLabel: '落ち着き', icon: '🩵' };
  }
  return { level: 'cold', score, label: '冷め気味', shortLabel: '冷め気味', icon: '❄️' };
}

const SHARE_PALETTE = ['#1a73e8', '#0f9d58', '#f29900', '#9333ea'] as const;
const OTHER_SHARE_COLOR = '#64748b';

export interface CategoryShareEntry {
  category: Exclude<TrendCategory, 'all'>;
  label: string;
  count: number;
  percent: number;
  color: string;
}

/**
 * 実データの上位カテゴリ（最大4カテゴリ＋残り「その他」）の構成比を算出する
 */
export function summarizeCategoryShare(
  items: ReadonlyArray<{ category: Exclude<TrendCategory, 'all'> }>,
): CategoryShareEntry[] {
  const total = items.length;
  if (total === 0) return [];

  const counts = new Map<Exclude<TrendCategory, 'all'>, number>();
  for (const item of items) {
    counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
  }

  const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  const top = sorted.slice(0, 4);
  const rest = sorted.slice(4);
  const restCount = rest.reduce((sum, [, c]) => sum + c, 0);

  const result: CategoryShareEntry[] = top.map(([category, count], idx) => ({
    category,
    label: TREND_CATEGORY_LABEL_MAP[category] ?? category,
    count,
    percent: Math.round((count / total) * 100),
    color: SHARE_PALETTE[idx] ?? OTHER_SHARE_COLOR,
  }));

  if (restCount > 0) {
    result.push({
      category: 'other',
      label: 'その他',
      count: restCount,
      percent: Math.round((restCount / total) * 100),
      color: OTHER_SHARE_COLOR,
    });
  }

  return result;
}

export interface HeatDistributionEntry {
  level: TrendHeatLevel;
  icon: string;
  label: string;
  count: number;
  score: number;
  topKeywords: string;
}

const HEAT_BUCKETS: ReadonlyArray<{ level: TrendHeatLevel; icon: string; label: string }> = [
  { level: 'blazing', icon: '🔥', label: '激熱' },
  { level: 'hot', icon: '🟠', label: '熱い' },
  { level: 'warm', icon: '🟡', label: '注目' },
  { level: 'cool', icon: '🩵', label: '落ち着き' },
  { level: 'cold', icon: '❄️', label: '冷め気味' },
];

/**
 * 5段階温度（激熱〜冷め気味）の件数分布・最大比バー幅・代表キーワードを算出する
 */
export function summarizeHeatDistribution(
  items: ReadonlyArray<{ title: string; approxTraffic: string; timestamp: number }>,
): HeatDistributionEntry[] {
  const buckets = new Map<TrendHeatLevel, Array<{ title: string; score: number }>>();
  for (const b of HEAT_BUCKETS) {
    buckets.set(b.level, []);
  }

  for (const item of items) {
    const heat = computeTrendHeat(item.approxTraffic, item.timestamp);
    buckets.get(heat.level)?.push({ title: item.title, score: heat.score });
  }

  let maxCount = 0;
  for (const list of buckets.values()) {
    if (list.length > maxCount) maxCount = list.length;
  }

  return HEAT_BUCKETS.map((b) => {
    const list = (buckets.get(b.level) ?? []).sort((a, c) => c.score - a.score);
    const topKeywords = list
      .slice(0, 2)
      .map((x) => x.title)
      .join(' / ');
    const score = maxCount > 0 ? Math.round((list.length / maxCount) * 100) : 0;
    return {
      level: b.level,
      icon: b.icon,
      label: b.label,
      count: list.length,
      score,
      topKeywords,
    };
  });
}
