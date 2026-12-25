import { loadSettings } from '../shared/storage';
import { AiFolderSuggestSettings } from '../shared/types';

const REQUEST_TIMEOUT_MS = 120_000;

export interface AiSuggestFolderInput {
  folderPaths: string[];
  channelName: string;
  channelDescription: string;
  recentVideoTitles: string[];
  tags: string[];
}

export interface AiSuggestFolderResult {
  ok: boolean;
  suggestedFolderPath?: string;
  confidence?: number;
  reason?: string;
  usedFallback?: boolean;
  error?: string;
}

export interface AiSuggestPermissionResponse {
  ok: boolean;
  granted: boolean;
  needsOptionsGrant?: boolean;
  originPattern?: string;
  error?: string;
}

export interface AiTestConnectionResponse {
  ok: boolean;
  latencyMs?: number;
  models?: string[];
  message?: string;
  error?: string;
}

/**
 * エンドポイントURLから Chrome 権限リクエスト用のオリジンパターンを算出する
 */
function toOriginPattern(endpointUrl: string): string | null {
  try {
    const parsed = new URL(endpointUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return `${parsed.protocol}//${parsed.hostname}/*`;
  } catch {
    return null;
  }
}

/**
 * 対象エンドポイントのホスト権限を確認する
 * （Service Worker からは chrome.permissions.request を直接呼べないため、未許可時はオプション画面での許可を案内する）
 */
export async function requestAiEndpointPermission(
  endpointUrl: string,
): Promise<AiSuggestPermissionResponse> {
  const originPattern = toOriginPattern(endpointUrl);
  if (!originPattern) {
    return {
      ok: false,
      granted: false,
      error: '有効な http:// または https:// のエンドポイントURLを入力してください。',
    };
  }

  try {
    const already = await chrome.permissions.contains({ origins: [originPattern] });
    if (already) {
      return { ok: true, granted: true, originPattern };
    }
    return {
      ok: true,
      granted: false,
      needsOptionsGrant: true,
      originPattern,
      error: `このカスタムエンドポイント（${originPattern}）へのアクセス権限が未許可です。オプション画面から許可してください。`,
    };
  } catch (err) {
    return {
      ok: false,
      granted: false,
      originPattern,
      error: err instanceof Error ? err.message : 'ホスト権限の確認に失敗しました。',
    };
  }
}

/**
 * マークダウンコードフェンス除去を含む堅牢なJSON抽出・パース
 */
function extractJsonObject(rawText: string): Record<string, unknown> | null {
  if (!rawText) return null;
  let cleaned = rawText.trim();
  const fenceMatch = cleaned.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenceMatch) {
    cleaned = fenceMatch[1].trim();
  }
  try {
    const parsed: unknown = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // 波括弧範囲の抽出へフォールバック
  }

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace >= 0 && lastBrace > firstBrace) {
    try {
      const slice = cleaned.slice(firstBrace, lastBrace + 1);
      const parsed: unknown = JSON.parse(slice);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * 既存フォルダ一覧に存在しないパスが返された場合に安全なフォールバック解決を行う
 */
function resolveFolderPath(
  rawPath: string,
  folderPaths: string[],
): { path: string; usedFallback: boolean } {
  const candidate = rawPath.trim();
  if (folderPaths.includes(candidate)) {
    return { path: candidate, usedFallback: false };
  }

  const lower = candidate.toLowerCase();
  const exactCi = folderPaths.find((p) => p.toLowerCase() === lower);
  if (exactCi) {
    return { path: exactCi, usedFallback: false };
  }

  const candidateLeaf = candidate.split('/').pop()?.trim().toLowerCase() ?? '';
  if (candidateLeaf) {
    const leafMatch = folderPaths.find((p) => p.split('/').pop()?.trim().toLowerCase() === candidateLeaf);
    if (leafMatch) {
      return { path: leafMatch, usedFallback: true };
    }
    const partial = folderPaths.find(
      (p) => p.toLowerCase().includes(candidateLeaf) || lower.includes(p.toLowerCase()),
    );
    if (partial) {
      return { path: partial, usedFallback: true };
    }
  }

  return { path: folderPaths[0], usedFallback: true };
}

/**
 * 3プロバイダ共通のテキスト生成呼び出し（30秒タイムアウト付き）
 */
async function callAiProvider(
  aiSettings: AiFolderSuggestSettings,
  systemPrompt: string,
  userPrompt: string,
): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const endpoint = aiSettings.endpointUrl.trim();
    const model = aiSettings.model.trim();
    const apiKey = aiSettings.apiKey?.trim() ?? '';

    if (!endpoint) throw new Error('エンドポイントURLが設定されていません。');
    if (!model) throw new Error('モデル名が設定されていません。');

    if (aiSettings.provider === 'ollama') {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          model,
          stream: false,
          format: 'json',
          think: false,
          keep_alive: '10m',
          options: {
            temperature: 0.1,
            num_predict: 200,
          },
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`Ollama API エラー (HTTP ${res.status}): ${body.slice(0, 160)}`);
      }
      const data = (await res.json()) as {
        message?: { content?: string };
        response?: string;
      };
      const text = data.message?.content ?? data.response ?? '';
      if (!text) throw new Error('Ollama から空の応答が返されました。');
      return text;
    }

    if (aiSettings.provider === 'openaiCompatible') {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

      const res = await fetch(endpoint, {
        method: 'POST',
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          model,
          temperature: 0.2,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
      });
      if (!res.ok) {
        const body = await res.text().catch(() => '');
        throw new Error(`OpenAI互換APIエラー (HTTP ${res.status}): ${body.slice(0, 160)}`);
      }
      const data = (await res.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      const text = data.choices?.[0]?.message?.content ?? '';
      if (!text) throw new Error('OpenAI互換APIから空の応答が返されました。');
      return text;
    }

    // Gemini API (generateContent)
    if (!apiKey) {
      throw new Error('Gemini API キーが設定されていません。');
    }
    const baseEndpoint = endpoint.includes(':generateContent')
      ? endpoint
      : `${endpoint.replace(/\/$/, '')}/models/${encodeURIComponent(model)}:generateContent`;
    const separator = baseEndpoint.includes('?') ? '&' : '?';
    const url = `${baseEndpoint}${separator}key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Gemini API エラー (HTTP ${res.status}): ${body.slice(0, 160)}`);
    }
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
    if (!text) throw new Error('Gemini API から空の応答が返されました。');
    return text;
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('AI 推論リクエストがタイムアウトしました（120秒）。');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 各プロバイダから利用可能なモデル名一覧を取得する
 */
async function fetchAvailableModels(
  aiSettings: AiFolderSuggestSettings,
): Promise<string[]> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  try {
    const endpoint = aiSettings.endpointUrl.trim();
    const apiKey = aiSettings.apiKey?.trim() ?? '';
    if (!endpoint) throw new Error('エンドポイントURLが設定されていません。');

    if (aiSettings.provider === 'ollama') {
      const origin = new URL(endpoint).origin;
      const res = await fetch(`${origin}/api/tags`, {
        method: 'GET',
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`Ollama モデル一覧取得エラー (HTTP ${res.status})`);
      }
      const data = (await res.json()) as { models?: Array<{ name?: string }> };
      const names = (data.models ?? [])
        .map((m) => (typeof m.name === 'string' ? m.name.trim() : ''))
        .filter(Boolean);
      return Array.from(new Set(names));
    }

    if (aiSettings.provider === 'openaiCompatible') {
      const modelsUrl = endpoint.includes('/chat/completions')
        ? endpoint.replace(/\/chat\/completions(?:\?.*)?$/, '/models')
        : `${endpoint.replace(/\/$/, '')}/models`;
      const headers: Record<string, string> = {};
      if (apiKey) headers.Authorization = `Bearer ${apiKey}`;

      const res = await fetch(modelsUrl, {
        method: 'GET',
        headers,
        signal: controller.signal,
      });
      if (!res.ok) {
        throw new Error(`OpenAI互換 /models 取得エラー (HTTP ${res.status})`);
      }
      const data = (await res.json()) as { data?: Array<{ id?: string }> };
      const ids = (data.data ?? [])
        .map((m) => (typeof m.id === 'string' ? m.id.trim() : ''))
        .filter(Boolean);
      return Array.from(new Set(ids));
    }

    // Gemini API
    if (!apiKey) {
      throw new Error('Gemini API キーが設定されていません。');
    }
    const base = endpoint.includes(':generateContent')
      ? endpoint.replace(/\/models\/.*$/, '')
      : endpoint.replace(/\/$/, '');
    const sep = base.includes('?') ? '&' : '?';
    const res = await fetch(`${base}/models${sep}key=${encodeURIComponent(apiKey)}`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) {
      const body = await res.text().catch(() => '');
      throw new Error(`Gemini モデル一覧取得エラー (HTTP ${res.status}): ${body.slice(0, 140)}`);
    }
    const data = (await res.json()) as {
      models?: Array<{ name?: string; supportedGenerationMethods?: string[] }>;
    };
    const names = (data.models ?? [])
      .filter(
        (m) =>
          !Array.isArray(m.supportedGenerationMethods) ||
          m.supportedGenerationMethods.includes('generateContent'),
      )
      .map((m) => (typeof m.name === 'string' ? m.name.replace(/^models\//, '').trim() : ''))
      .filter(Boolean);
    return Array.from(new Set(names));
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error('モデル一覧の取得がタイムアウトしました（120秒）。');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * AI プロバイダーへの接続テスト＆利用可能モデル名一覧の自動取得を実行する
 */
export async function testAiConnection(
  overrideSettings?: AiFolderSuggestSettings,
): Promise<AiTestConnectionResponse> {
  const startedAt = Date.now();
  try {
    const stored = await loadSettings();
    const target: AiFolderSuggestSettings = overrideSettings
      ? {
          ...stored.aiFolderSuggest,
          ...overrideSettings,
          apiKey:
            overrideSettings.apiKey !== undefined && overrideSettings.apiKey !== ''
              ? overrideSettings.apiKey
              : stored.aiFolderSuggest.apiKey,
        }
      : stored.aiFolderSuggest;

    // 1. まずモデル一覧取得を試みる
    try {
      const models = await fetchAvailableModels(target);
      const latencyMs = Date.now() - startedAt;
      if (models.length > 0) {
        return {
          ok: true,
          latencyMs,
          models,
          message: `接続に成功しました（${models.length}件のモデルを取得 / ${latencyMs} ms）`,
        };
      }
      return {
        ok: true,
        latencyMs,
        models: [],
        message: `接続に成功しましたがモデルが見つかりませんでした（${latencyMs} ms）`,
      };
    } catch (listErr) {
      // OpenAI互換で /models 非対応の場合は軽量チャット接続テストにフォールバック
      if (target.provider !== 'openaiCompatible') {
        throw listErr;
      }
    }

    await callAiProvider(target, 'Return only JSON.', 'Respond with {"ok": true}.');
    const latencyMs = Date.now() - startedAt;
    return {
      ok: true,
      latencyMs,
      models: [],
      message: `接続に成功しました（${latencyMs} ms）`,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : '接続テストに失敗しました。',
    };
  }
}

/**
 * チャンネル情報から最適な既存フォルダを AI で推論する
 */
export async function suggestChannelFolder(
  input: AiSuggestFolderInput,
): Promise<AiSuggestFolderResult> {
  const settings = await loadSettings();
  const ai = settings.aiFolderSuggest;

  // 無効時は一切ネットワーク通信を行わない
  if (!ai.enabled) {
    return {
      ok: false,
      error: 'AI 連携が無効になっています。設定画面の「一般設定」で有効にしてください。',
    };
  }

  if (!Array.isArray(input.folderPaths) || input.folderPaths.length === 0) {
    return {
      ok: false,
      error: '既存フォルダが1つも作成されていません。',
    };
  }

  const maxTitles = Math.max(1, ai.maxVideosPerChannel || 3);
  const descTrimmed = (input.channelDescription || '').slice(0, 300);
  const titles = (input.recentVideoTitles || []).slice(0, maxTitles);
  const tags = (input.tags || []).slice(0, 15);

  const systemPrompt = [
    'You are a YouTube channel classifier for KubeDeck.',
    'Choose the single best existing folder path from the provided list.',
    'Respond ONLY with a valid JSON object matching this exact schema:',
    '{"suggestedFolderPath": "existing folder path", "confidence": 0.85, "reason": "brief Japanese reason"}',
  ].join('\n');

  const userPrompt = [
    '【既存フォルダパス一覧】',
    ...input.folderPaths.map((p) => `- ${p}`),
    '',
    `【チャンネル名】${input.channelName}`,
    `【チャンネル概要文】${descTrimmed || '（なし）'}`,
    `【直近動画タイトル】${titles.length > 0 ? titles.join(' / ') : '（なし）'}`,
    `【タグ】${tags.length > 0 ? tags.join(', ') : '（なし）'}`,
  ].join('\n');

  try {
    const rawResponse = await callAiProvider(ai, systemPrompt, userPrompt);
    const json = extractJsonObject(rawResponse);
    if (!json) {
      return {
        ok: true,
        suggestedFolderPath: input.folderPaths[0],
        confidence: 0.2,
        reason: 'AI 応答の JSON 解析に失敗したため候補先頭を仮設定しました。',
        usedFallback: true,
      };
    }

    const rawPath = typeof json.suggestedFolderPath === 'string' ? json.suggestedFolderPath : '';
    const resolved = resolveFolderPath(rawPath, input.folderPaths);
    const rawConf = typeof json.confidence === 'number' && Number.isFinite(json.confidence)
      ? Math.min(1, Math.max(0, json.confidence))
      : 0.5;
    const confidence = resolved.usedFallback ? Math.min(rawConf, 0.45) : rawConf;
    const reason =
      typeof json.reason === 'string' && json.reason.trim()
        ? json.reason.trim()
        : resolved.usedFallback
          ? '既存フォルダとの完全一致が得られなかったため近似フォルダを提案しました。'
          : 'チャンネル内容から最適なフォルダを判定しました。';

    return {
      ok: true,
      suggestedFolderPath: resolved.path,
      confidence,
      reason,
      usedFallback: resolved.usedFallback,
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'AI 分類推論に失敗しました。',
    };
  }
}
