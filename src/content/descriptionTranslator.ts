import type { TranslateTextRequest, TranslateTextResponse } from '../background/translateService';

/** 説明欄の翻訳結果 */
export interface DescriptionTranslationResult {
  translatedText: string;
  isTranslated: boolean;
}

/** コンテンツスクリプト側キャッシュ（原文trim -> 翻訳結果） */
const translationCache = new Map<string, DescriptionTranslationResult>();

/** 進行中のリクエストを重複抑止するマップ */
const inFlightRequests = new Map<string, Promise<DescriptionTranslationResult>>();

/**
 * テキストが日本語以外（翻訳対象）かどうかを判定する
 * URL・メールアドレス・数字・記号を除いた実質文字に対するひらがな／カタカナ比率で判定する
 */
export function shouldTranslateToJapanese(text: string): boolean {
  const cleaned = text
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, ' ');

  const letters = cleaned.match(/\p{L}/gu);
  if (!letters || letters.length < 2) {
    return false;
  }

  const kanaMatches = cleaned.match(/[\u3040-\u309F\u30A0-\u30FF]/g);
  const kanaCount = kanaMatches ? kanaMatches.length : 0;

  // 仮名が3文字以上、または実質文字数の15%以上を占める場合は日本語とみなす
  if (kanaCount >= 3 || kanaCount / letters.length >= 0.15) {
    return false;
  }

  return true;
}

/**
 * キャッシュ済みの翻訳結果を同期的に取得する（未キャッシュ時は null）
 */
export function getCachedDescriptionTranslation(text: string): DescriptionTranslationResult | null {
  const key = text.trim();
  if (!key) return null;
  return translationCache.get(key) ?? null;
}

/**
 * 説明欄のテキストを日本語へ翻訳する
 * - 既に日本語または翻訳不要な場合は原文のまま返す
 * - 失敗時はキャッシュせず原文にフォールバックする
 */
export async function translateDescriptionToJapanese(
  text: string,
): Promise<DescriptionTranslationResult> {
  const key = text.trim();
  if (!key) {
    return { translatedText: text, isTranslated: false };
  }

  const cached = translationCache.get(key);
  if (cached) {
    return cached;
  }

  if (!shouldTranslateToJapanese(key)) {
    return { translatedText: text, isTranslated: false };
  }

  const existing = inFlightRequests.get(key);
  if (existing) {
    return existing;
  }

  const requestPromise = (async (): Promise<DescriptionTranslationResult> => {
    try {
      const request: TranslateTextRequest = {
        type: 'KUBEDECK_TRANSLATE_TEXT',
        text: key,
      };
      const response = (await chrome.runtime.sendMessage(request)) as
        | TranslateTextResponse
        | undefined;

      if (!response || !response.ok) {
        return { translatedText: text, isTranslated: false };
      }

      if (response.detectedLang === 'ja') {
        const result: DescriptionTranslationResult = {
          translatedText: text,
          isTranslated: false,
        };
        translationCache.set(key, result);
        return result;
      }

      const translatedTrimmed = response.translatedText.trim();
      if (translatedTrimmed && translatedTrimmed !== key) {
        const result: DescriptionTranslationResult = {
          translatedText: response.translatedText,
          isTranslated: true,
        };
        translationCache.set(key, result);
        return result;
      }

      return { translatedText: text, isTranslated: false };
    } catch {
      // 通信エラー時はキャッシュせず原文を返す
      return { translatedText: text, isTranslated: false };
    } finally {
      inFlightRequests.delete(key);
    }
  })();

  inFlightRequests.set(key, requestPromise);
  return requestPromise;
}
