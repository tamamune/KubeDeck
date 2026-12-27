/** 急上昇ワードの集計時間範囲（時間単位） */
export type TrendHours = 4 | 24 | 48 | 168;

/** 急上昇ワードのジャンル分類 */
export type TrendCategory =
  | 'all'
  | 'entertainment'
  | 'sports'
  | 'tech'
  | 'business'
  | 'society'
  | 'lifestyle';

/** 急上昇ワードに紐づくニュース項目 */
export interface TrendNewsItem {
  title: string;
  snippet: string;
  url: string;
  picture: string;
  source: string;
}

/** Google 急上昇ワード 1 件のデータ */
export interface TrendEntry {
  title: string;
  approxTraffic: string;
  pubDate: string;
  timestamp: number;
  picture: string;
  pictureSource: string;
  category: Exclude<TrendCategory, 'all'>;
  newsItems: TrendNewsItem[];
}

interface CacheBucket {
  fetchedAt: number;
  items: TrendEntry[];
}

const CACHE_TTL_MS = 3 * 60 * 1000;
const trendCache = new Map<TrendHours, CacheBucket>();

const VALID_HOURS: ReadonlySet<number> = new Set([4, 24, 48, 168]);

/**
 * XML エンティティおよび CDATA をデコードしてプレーン文字列へ変換する
 */
function decodeXmlText(raw: string): string {
  const withoutCdata = raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
  return withoutCdata
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex: string) => {
      const cp = parseInt(hex, 16);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&#(\d+);/g, (_, dec: string) => {
      const cp = parseInt(dec, 10);
      return Number.isFinite(cp) ? String.fromCodePoint(cp) : '';
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .trim();
}

/**
 * XML ブロック内から指定タグのテキストを抽出する
 */
function extractTag(block: string, tagName: string): string {
  const escaped = tagName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)</${escaped}>`, 'i');
  const match = block.match(re);
  return match ? decodeXmlText(match[1]) : '';
}

const CATEGORY_KEYWORDS: Array<{
  category: Exclude<TrendCategory, 'all'>;
  keywords: string[];
}> = [
  {
    category: 'sports',
    keywords: [
      '野球', 'プロ野球', 'mlb', 'メジャー', '大谷', 'サッカー', 'jリーグ', '日本代表', 'ワールドカップ',
      'テニス', 'ゴルフ', 'バスケ', 'nba', 'バレー', 'ラグビー', '大相撲', '相撲', '競馬', '競輪',
      'ボックス', 'ボクシング', '総合格闘技', 'f1', '陸上', '水泳', 'フィギュア', 'スケート',
      'オリンピック', 'パラリンピック', '優勝', 'ホームラン', '得点', '試合', '選手', '監督', '移籍',
      '契約', 'ドラフト', '甲子園', '駅伝', 'スポーツ', 'スポニチ', '日刊スポーツ', 'サンスポ', 'number',
    ],
  },
  {
    category: 'entertainment',
    keywords: [
      '映画', 'ドラマ', 'アニメ', '声優', '漫画', 'コミック', 'ライブ', 'コンサート', 'フェス',
      'ツアー', 'アルバム', '新曲', 'シングル', 'mv', '歌', '歌手', 'アイドル', 'ジャニーズ', '乃木坂',
      '櫻坂', '日向坂', 'ハロプロ', 'akb', 'k-pop', '俳優', '女優', 'タレント', '芸人', 'お笑い',
      '結婚', '熱愛', '離婚', '妊娠', '出産', '卒業', '脱退', '芸能', '紅白', '放送', '視聴率',
      'netflix', 'prime video', 'disney', '舞台', '写真集', 'モデル', 'テレビ', '番組', 'エンタメ',
      'オリコン', 'ナタリー', 'シネマトゥデイ', 'モデルプレス', 'ビルボード', 'billboard',
    ],
  },
  {
    category: 'tech',
    keywords: [
      'ai', '人工知能', 'chatgpt', 'openai', 'gemini', 'claude', 'google', 'apple', 'iphone', 'ipad',
      'mac', 'android', 'pixel', 'windows', 'microsoft', 'sony', 'nintendo', '任天堂', 'switch',
      'ps5', 'xbox', 'steam', 'ゲーム', 'アプリ', 'スマホ', '半導体', 'nvidia', 'ソフト', 'アップデート',
      '障害', 'サイバー', 'セキュリティ', 'it', 'テック', 'テクノロジー', 'ロボット', '宇宙', 'ロケット',
      'nasa', 'jaxa', '科学', '研究', 'itmedia', 'impress', 'gizmodo', '4gamer', 'ファミ通', '電ファミニコ',
    ],
  },
  {
    category: 'business',
    keywords: [
      '株価', '日経', 'nyダウ', '為替', '円安', '円高', 'ドル', '株式', '上場', '決算', '売上', '利益',
      '投資', 'nisa', '仮想通貨', 'ビットコイン', '金利', '日銀', 'インフレ', '物価', '値上げ',
      '企業', '会社', '買収', '提携', '倒産', '破産', '雇用', '給料', '賃上げ', '税金', '減税', '増税',
      '経済', 'ビジネス', '金融', '銀行', '日経新聞', 'ロイター', 'ブルームバーグ', '東洋経済', 'ダイヤモンド',
    ],
  },
  {
    category: 'lifestyle',
    keywords: [
      'グルメ', 'レシピ', '料理', 'ラーメン', 'スイーツ', 'カフェ', 'スタバ', 'マクドナルド', 'マック',
      'セブン', 'ファミマ', 'ローソン', 'コンビニ', '限定', '発売', '新商品', 'ファッション', 'ユニクロ',
      'gu', 'コスメ', '美容', 'メイク', '旅行', '観光', 'ホテル', '温泉', '健康', '医療', '睡眠',
      'ダイエット', 'ペット', '猫', '犬', '天気', '桜', '紅葉', 'クリスマス', '正月', '福袋', 'イベント',
      '子育て', '教育', '学校', '受験', '資格', '占い', '生活', 'ライフスタイル',
    ],
  },
  {
    category: 'society',
    keywords: [
      '事件', '事故', '逮捕', '容疑', '裁判', '判決', '殺人', '詐欺', '火災', '火事', '地震', '津波',
      '台風', '大雨', '警報', '避難', '災害', '政治', '選挙', '首相', '大臣', '政府', '国会', '法案',
      '自治体', '外交', '国際', '戦争', '紛争', '警察', '消防', '交通', '運休', '遅延', '社会', 'ニュース',
      'nhk', '朝日新聞', '毎日新聞', '読売新聞', '産経', '共同通信', '時事通信', 'fnn', 'ann', 'tbs',
    ],
  },
];

/**
 * タイトルおよび関連ニュース文字列から急上昇ワードのジャンルを推定する
 */
function classifyTrendCategory(title: string, newsItems: TrendNewsItem[]): Exclude<TrendCategory, 'all'> {
  const combined = [
    title,
    ...newsItems.map((n) => `${n.title} ${n.snippet} ${n.source}`),
  ]
    .join(' ')
    .toLowerCase();

  let bestCategory: Exclude<TrendCategory, 'all'> = 'society';
  let bestScore = 0;

  for (const group of CATEGORY_KEYWORDS) {
    let score = 0;
    for (const kw of group.keywords) {
      if (combined.includes(kw)) {
        // キーワードがタイトル本体に含まれる場合は重みを高くする
        score += title.toLowerCase().includes(kw) ? 3 : 1;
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
 * Google Trends RSS XML を TrendEntry 配列にパースする
 */
function parseTrendsRss(xml: string): TrendEntry[] {
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  const entries: TrendEntry[] = [];

  for (const itemXml of itemMatches) {
    const title = extractTag(itemXml, 'title');
    if (!title) continue;

    const approxTraffic = extractTag(itemXml, 'ht:approx_traffic');
    const pubDate = extractTag(itemXml, 'pubDate');
    const parsedTime = pubDate ? Date.parse(pubDate) : NaN;
    const timestamp = Number.isFinite(parsedTime) ? parsedTime : 0;
    const picture = extractTag(itemXml, 'ht:picture');
    const pictureSource = extractTag(itemXml, 'ht:picture_source');

    const newsMatches = itemXml.match(/<ht:news_item>[\s\S]*?<\/ht:news_item>/gi) ?? [];
    const newsItems: TrendNewsItem[] = [];
    for (const newsXml of newsMatches) {
      const newsTitle = extractTag(newsXml, 'ht:news_item_title');
      const newsUrl = extractTag(newsXml, 'ht:news_item_url');
      if (!newsTitle || !newsUrl) continue;
      newsItems.push({
        title: newsTitle,
        snippet: extractTag(newsXml, 'ht:news_item_snippet'),
        url: newsUrl,
        picture: extractTag(newsXml, 'ht:news_item_picture'),
        source: extractTag(newsXml, 'ht:news_item_source'),
      });
    }

    entries.push({
      title,
      approxTraffic,
      pubDate,
      timestamp,
      picture,
      pictureSource,
      category: classifyTrendCategory(title, newsItems),
      newsItems,
    });
  }

  return entries;
}

/**
 * Google Trends の急上昇ワード（日本）を取得する（3分間メモリキャッシュ付き）
 */
export async function fetchGoogleTrends(
  rawHours: number,
  forceRefresh = false,
): Promise<TrendEntry[]> {
  const hours: TrendHours = VALID_HOURS.has(rawHours) ? (rawHours as TrendHours) : 24;
  const cached = trendCache.get(hours);
  if (!forceRefresh && cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
    return cached.items;
  }

  const url = `https://trends.google.com/trending/rss?geo=JP&hours=${hours}`;
  const res = await fetch(url, {
    method: 'GET',
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`Google 急上昇ワードの取得に失敗しました [HTTP ${res.status}]`);
  }

  const xml = await res.text();
  const items = parseTrendsRss(xml);
  trendCache.set(hours, { fetchedAt: Date.now(), items });
  return items;
}
