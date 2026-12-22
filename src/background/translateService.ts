/** 翻訳リクエストメッセージ */
export interface TranslateTextRequest {
  type: 'KUBEDECK_TRANSLATE_TEXT';
  text: string;
}

/** 翻訳レスポンスメッセージ */
export type TranslateTextResponse =
  | {
      ok: true;
      translatedText: string;
      detectedLang: string;
    }
  | {
      ok: false;
      error: string;
    };

interface TranslationCacheEntry {
  translatedText: string;
  detectedLang: string;
}

/** 翻訳エンドポイント（Google翻訳非公式エンドポイント） */
const TRANSLATE_ENDPOINT =
  'https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=ja&dt=t';

/** キャッシュ保持上限件数 */
const MAX_CACHE_ENTRIES = 200;

/** 1チャンクあたりの最大文字数 */
const MAX_CHUNK_LENGTH = 3500;

/** 分割時の最大チャンク数 */
const MAX_CHUNKS = 5;

/** メモリキャッシュ（入力テキスト -> 翻訳結果） */
const translationCache = new Map<string, TranslationCacheEntry>();

/**
 * キャッシュへ保存し、上限を超えた場合は最も古いエントリを削除する
 */
function setCache(key: string, entry: TranslationCacheEntry): void {
  if (translationCache.has(key)) {
    translationCache.delete(key);
  }
  translationCache.set(key, entry);
  while (translationCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = translationCache.keys().next().value;
    if (oldestKey === undefined) break;
    translationCache.delete(oldestKey);
  }
}

/**
 * 長文を改行優先で指定文字数以内のチャンクに分割する
 */
function splitIntoChunks(text: string): string[] {
  if (text.length <= MAX_CHUNK_LENGTH) {
    return [text];
  }

  const chunks: string[] = [];
  let remaining = text;

  while (remaining.length > 0 && chunks.length < MAX_CHUNKS) {
    if (remaining.length <= MAX_CHUNK_LENGTH) {
      chunks.push(remaining);
      break;
    }

    // 上限内で最後の改行位置を探す
    const slice = remaining.slice(0, MAX_CHUNK_LENGTH);
    const lastNewline = slice.lastIndexOf('\n');
    const splitAt = lastNewline > MAX_CHUNK_LENGTH / 2 ? lastNewline + 1 : MAX_CHUNK_LENGTH;

    chunks.push(remaining.slice(0, splitAt));
    remaining = remaining.slice(splitAt);
  }

  return chunks;
}

/**
 * 単一チャンクをGoogle翻訳エンドポイントで日本語へ翻訳する
 */
async function translateChunk(chunk: string): Promise<TranslationCacheEntry> {
  const response = await fetch(TRANSLATE_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8',
    },
    body: `q=${encodeURIComponent(chunk)}`,
  });

  if (!response.ok) {
    throw new Error(`翻訳APIエラー (HTTP ${response.status})`);
  }

  const data: unknown = await response.json();
  if (!Array.isArray(data)) {
    throw new Error('翻訳APIのレスポンス形式が不正です');
  }

  const segments = Array.isArray(data[0]) ? data[0] : [];
  let translatedText = '';
  for (const segment of segments) {
    if (Array.isArray(segment) && typeof segment[0] === 'string') {
      translatedText += segment[0];
    }
  }

  const detectedLang = typeof data[2] === 'string' ? data[2] : '';
  return { translatedText, detectedLang };
}

/**
 * テキストを日本語へ翻訳する（キャッシュ・長文チャンク分割対応）
 */
export async function translateTextToJapanese(text: string): Promise<TranslateTextResponse> {
  const trimmed = text.trim();
  if (!trimmed) {
    return { ok: true, translatedText: '', detectedLang: '' };
  }

  const cached = translationCache.get(trimmed);
  if (cached) {
    return {
      ok: true,
      translatedText: cached.translatedText,
      detectedLang: cached.detectedLang,
    };
  }

  try {
    const chunks = splitIntoChunks(trimmed);
    const translatedParts: string[] = [];
    let detectedLang = '';

    for (const chunk of chunks) {
      const result = await translateChunk(chunk);
      translatedParts.push(result.translatedText);
      if (!detectedLang && result.detectedLang) {
        detectedLang = result.detectedLang;
      }
    }

    const translatedText = translatedParts.join('');
    const entry: TranslationCacheEntry = { translatedText, detectedLang };
    setCache(trimmed, entry);

    return {
      ok: true,
      translatedText: entry.translatedText,
      detectedLang: entry.detectedLang,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '翻訳処理に失敗しました。',
    };
  }
}
