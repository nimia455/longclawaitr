// Server-side DeepSeek API fallback provider (OpenAI-compatible SSE + non-stream)
// Reads keys strictly from process.env (DEEPSEEK_API_KEY, DEEPSEEK_API_KEY_2, DEEPSEEK_API_KEY_3, DEEPSEEK_API_KEYS).
// Translates Gemini-shaped contents/config into DeepSeek messages and yields Gemini-compatible stream chunks
// so Turn 1 chat, grounded web-search synthesis, continuations, and non-stream completions fail over seamlessly.

const DEEPSEEK_API_URL = 'https://api.deepseek.com/chat/completions';
const ALLOWED_DEEPSEEK_MODELS = new Set(['deepseek-chat', 'deepseek-reasoner']);

const deepSeekCooldownUntil = new Map<string, number>();

function isPlaceholderDeepSeekKey(raw: string): boolean {
  const trimmed = raw.trim();
  return (
    !trimmed ||
    trimmed.startsWith('MY_DEEPSEEK_API_KEY') ||
    trimmed === 'YOUR_DEEPSEEK_API_KEY'
  );
}

export function getConfiguredDeepSeekKeys(): string[] {
  const candidates = [
    process.env.DEEPSEEK_API_KEY,
    process.env.DEEPSEEK_API_KEY_2,
    process.env.DEEPSEEK_API_KEY_3,
    ...(process.env.DEEPSEEK_API_KEYS ? process.env.DEEPSEEK_API_KEYS.split(',') : []),
  ];

  const seen = new Set<string>();
  const keys: string[] = [];
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (isPlaceholderDeepSeekKey(trimmed) || seen.has(trimmed)) continue;
    seen.add(trimmed);
    keys.push(trimmed);
  }
  return keys;
}

function getOrderedDeepSeekKeys(): string[] {
  const keys = getConfiguredDeepSeekKeys();
  const now = Date.now();
  const healthy = keys.filter((k) => (deepSeekCooldownUntil.get(k) || 0) <= now);
  const cooling = keys.filter((k) => (deepSeekCooldownUntil.get(k) || 0) > now);
  return [...healthy, ...cooling];
}

function markDeepSeekKeyFailure(apiKey: string, status: number) {
  const cooldownMs =
    status === 401 || status === 402 || status === 403
      ? 5 * 60_000
      : status === 429
        ? 15_000
        : status === 503 || status === 504
          ? 6_000
          : 4_000;
  deepSeekCooldownUntil.set(apiKey, Date.now() + cooldownMs);
}

function markDeepSeekKeySuccess(apiKey: string) {
  deepSeekCooldownUntil.delete(apiKey);
}

export function resolveDeepSeekModel(): string {
  const envModel = String(process.env.DEEPSEEK_MODEL || '').trim();
  if (ALLOWED_DEEPSEEK_MODELS.has(envModel)) {
    return envModel;
  }
  return 'deepseek-chat';
}

type OpenAiMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

function extractSystemInstruction(raw: unknown): string {
  if (typeof raw === 'string') return raw.trim();
  if (raw && typeof raw === 'object') {
    const parts = (raw as { parts?: Array<{ text?: unknown }> }).parts;
    if (Array.isArray(parts)) {
      return parts
        .map((p) => (typeof p?.text === 'string' ? p.text : ''))
        .filter(Boolean)
        .join('\n')
        .trim();
    }
  }
  return '';
}

function buildDeepSeekMessages(params: any): OpenAiMessage[] {
  const messages: OpenAiMessage[] = [];
  const systemText = extractSystemInstruction(params?.config?.systemInstruction);
  if (systemText) {
    messages.push({ role: 'system', content: systemText });
  }

  const contents = params?.contents;
  if (typeof contents === 'string' && contents.trim()) {
    messages.push({ role: 'user', content: contents.trim() });
    return messages;
  }

  if (Array.isArray(contents)) {
    for (const entry of contents) {
      if (typeof entry === 'string' && entry.trim()) {
        messages.push({ role: 'user', content: entry.trim() });
        continue;
      }
      const rawRole = String(entry?.role || 'user').toLowerCase();
      const role: 'user' | 'assistant' = rawRole === 'model' || rawRole === 'assistant' ? 'assistant' : 'user';
      const parts = Array.isArray(entry?.parts) ? entry.parts : [];
      const textChunks: string[] = [];
      let hadImage = false;
      for (const part of parts) {
        if (typeof part === 'string' && part.trim()) {
          textChunks.push(part);
        } else if (typeof part?.text === 'string' && part.text.length > 0) {
          textChunks.push(part.text);
        } else if (part?.inlineData?.data) {
          hadImage = true;
        }
      }
      let combined = textChunks.join('\n').trim();
      if (!combined && hadImage) {
        combined = '[User attached an image]';
      }
      if (!combined) continue;

      const prev = messages[messages.length - 1];
      if (prev && prev.role === role) {
        prev.content = `${prev.content}\n\n${combined}`;
      } else {
        messages.push({ role, content: combined });
      }
    }
  }

  // DeepSeek expects at least one user message
  if (!messages.some((m) => m.role === 'user')) {
    messages.push({ role: 'user', content: 'Hello' });
  }

  return messages;
}

function toGeminiChunk(options: {
  text?: string;
  thought?: string;
  usage?: { prompt_tokens?: number; completion_tokens?: number; total_tokens?: number } | null;
}) {
  const parts: Array<{ text: string; thought?: boolean }> = [];
  if (options.thought) {
    parts.push({ text: options.thought, thought: true });
  }
  if (options.text) {
    parts.push({ text: options.text });
  }
  const chunk: any = {
    candidates: parts.length > 0 ? [{ content: { role: 'model', parts } }] : [],
    ...(options.text ? { text: options.text } : {}),
  };
  if (options.usage) {
    chunk.usageMetadata = {
      promptTokenCount: Number(options.usage.prompt_tokens) || 0,
      candidatesTokenCount: Number(options.usage.completion_tokens) || 0,
      totalTokenCount: Number(options.usage.total_tokens) || 0,
    };
  }
  return chunk;
}

function buildDeepSeekRequestBody(params: any, model: string, stream: boolean) {
  const messages = buildDeepSeekMessages(params);
  const body: Record<string, unknown> = {
    model,
    messages,
    stream,
  };
  if (stream) {
    body.stream_options = { include_usage: true };
  }
  if (params?.config?.responseMimeType === 'application/json') {
    body.response_format = { type: 'json_object' };
  }
  const maxOutputTokens = Number(params?.config?.maxOutputTokens);
  if (Number.isFinite(maxOutputTokens) && maxOutputTokens > 0) {
    body.max_tokens = Math.min(8192, Math.max(64, Math.floor(maxOutputTokens)));
  } else {
    // Generous default ceiling so complete apps, multi-file code, and structured answers never truncate mid-block
    body.max_tokens = 8192;
  }
  if (model !== 'deepseek-reasoner') {
    const sysText = messages[0]?.role === 'system' ? messages[0].content : '';
    const isCodingFocused =
      /ULTRACODE|VISIONDEPTH|PRINCIPAL SOFTWARE ENGINEERING|KODLAMA VE YAZILIM MÜHENDİSLİĞİ/i.test(
        sysText
      );
    body.temperature = isCodingFocused ? 0.3 : 0.65;
  }
  return body;
}

async function parseDeepSeekError(res: Response): Promise<Error & { status?: number }> {
  let detail = `DeepSeek API HTTP ${res.status}`;
  try {
    const text = await res.text();
    if (text) {
      const parsed = JSON.parse(text);
      const msg = parsed?.error?.message || parsed?.message;
      if (typeof msg === 'string' && msg.trim()) {
        detail = msg.trim();
      }
    }
  } catch {}
  const err: Error & { status?: number } = new Error(detail);
  err.status = res.status;
  return err;
}

async function* iterateDeepSeekSse(body: ReadableStream<Uint8Array>): AsyncGenerator<any, void, unknown> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        buffer += decoder.decode();
      } else {
        buffer += decoder.decode(value, { stream: true });
      }

      let newlineIdx: number;
      while ((newlineIdx = buffer.indexOf('\n')) >= 0) {
        const rawLine = buffer.slice(0, newlineIdx).trim();
        buffer = buffer.slice(newlineIdx + 1);
        if (!rawLine || rawLine.startsWith(':') || !rawLine.startsWith('data:')) continue;
        const payload = rawLine.slice(5).trim();
        if (!payload || payload === '[DONE]') {
          if (payload === '[DONE]') return;
          continue;
        }
        try {
          const parsed = JSON.parse(payload);
          const delta = parsed?.choices?.[0]?.delta;
          const content = typeof delta?.content === 'string' ? delta.content : '';
          const reasoning =
            typeof delta?.reasoning_content === 'string' ? delta.reasoning_content : '';
          const usage = parsed?.usage || null;
          if (content || reasoning || usage) {
            yield toGeminiChunk({
              ...(content ? { text: content } : {}),
              ...(reasoning ? { thought: reasoning } : {}),
              ...(usage ? { usage } : {}),
            });
          }
        } catch {
          // Skip malformed partial SSE lines
        }
      }

      if (done) break;
    }
  } finally {
    try {
      await reader.cancel();
    } catch {}
  }
}

function deepSeekChunkHasText(chunk: any): boolean {
  if (typeof chunk?.text === 'string' && chunk.text.length > 0) return true;
  const parts = chunk?.candidates?.[0]?.content?.parts;
  return Array.isArray(parts) && parts.some((p: any) => typeof p?.text === 'string' && p.text.length > 0);
}

async function executeDeepSeekStreamAttempt(
  apiKey: string,
  params: any,
  timeoutMs: number
) {
  const model = resolveDeepSeekModel();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(buildDeepSeekRequestBody(params, model, true)),
      signal: controller.signal,
    });
  } catch (err: any) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      const timeoutErr: any = new Error('DeepSeek stream timed out');
      timeoutErr.status = 504;
      throw timeoutErr;
    }
    throw err;
  }

  clearTimeout(timer);

  if (!res.ok || !res.body) {
    throw await parseDeepSeekError(res);
  }

  const generator = iterateDeepSeekSse(res.body);
  const iterator = generator[Symbol.asyncIterator]();
  const initialChunks: any[] = [];
  let sawText = false;

  const peekDeadline = Date.now() + Math.max(4_000, timeoutMs);
  for (let peek = 0; peek < 200; peek++) {
    const waitMs = Math.max(1_000, peekDeadline - Date.now());
    const nextChunk = await new Promise<IteratorResult<any>>((resolve, reject) => {
      const t = setTimeout(() => {
        const err: any = new Error('DeepSeek stream startup timed out');
        err.status = 504;
        reject(err);
      }, waitMs);
      iterator.next().then(
        (v) => {
          clearTimeout(t);
          resolve(v);
        },
        (e) => {
          clearTimeout(t);
          reject(e);
        }
      );
    });
    if (nextChunk.done) break;
    if (nextChunk.value) {
      initialChunks.push(nextChunk.value);
      if (deepSeekChunkHasText(nextChunk.value)) {
        sawText = true;
        break;
      }
    }
  }

  if (!sawText) {
    await iterator.return?.(undefined).catch(() => {});
    const emptyErr: any = new Error('DeepSeek returned an empty stream.');
    emptyErr.status = 502;
    throw emptyErr;
  }

  return {
    iterator,
    initialChunks,
    model,
  };
}

async function executeDeepSeekNonStreamAttempt(
  apiKey: string,
  params: any,
  timeoutMs: number
) {
  const model = resolveDeepSeekModel();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  let res: Response;
  try {
    res = await fetch(DEEPSEEK_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(buildDeepSeekRequestBody(params, model, false)),
      signal: controller.signal,
    });
  } catch (err: any) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      const timeoutErr: any = new Error('DeepSeek request timed out');
      timeoutErr.status = 504;
      throw timeoutErr;
    }
    throw err;
  }

  clearTimeout(timer);

  if (!res.ok) {
    throw await parseDeepSeekError(res);
  }

  const data: any = await res.json();
  const message = data?.choices?.[0]?.message;
  const content = typeof message?.content === 'string' ? message.content : '';
  const reasoning =
    typeof message?.reasoning_content === 'string' ? message.reasoning_content : '';
  if (!content.trim() && !reasoning.trim()) {
    const emptyErr: any = new Error('DeepSeek returned an empty response.');
    emptyErr.status = 502;
    throw emptyErr;
  }

  const chunk = toGeminiChunk({
    ...(content ? { text: content } : {}),
    ...(reasoning ? { thought: reasoning } : {}),
    ...(data?.usage ? { usage: data.usage } : {}),
  });

  const emptyIterator: AsyncIterator<any> = {
    async next() {
      return { value: undefined, done: true };
    },
  };

  return {
    iterator: emptyIterator,
    initialChunks: [chunk],
    model,
    response: chunk,
  };
}

export async function tryDeepSeekStreamFallback(
  params: any,
  options?: { deadlineMs?: number }
): Promise<{ iterator: AsyncIterator<any>; initialChunks: any[]; model: string }> {
  const keys = getOrderedDeepSeekKeys();
  if (keys.length === 0) {
    const err: any = new Error('DeepSeek API key is not configured.');
    err.status = 503;
    throw err;
  }

  const deadlineMs = options?.deadlineMs ?? Date.now() + 30_000;
  const remainingMs = () => Math.max(0, deadlineMs - Date.now());
  let lastError: any = null;

  for (const apiKey of keys) {
    if (remainingMs() < 4_000) break;
    try {
      const result = await executeDeepSeekStreamAttempt(
        apiKey,
        params,
        Math.min(18_000, Math.max(4_000, remainingMs() - 1_200))
      );
      markDeepSeekKeySuccess(apiKey);
      return result;
    } catch (streamErr: any) {
      lastError = streamErr;
      const status = Number(streamErr?.status) || 500;
      markDeepSeekKeyFailure(apiKey, status);
      if (status === 401 || status === 402 || status === 403) {
        continue;
      }
      // If SSE streaming hiccuped and budget remains, retry once with non-streaming completion
      if (remainingMs() >= 5_500) {
        try {
          const nonStream = await executeDeepSeekNonStreamAttempt(
            apiKey,
            params,
            Math.min(16_000, Math.max(4_000, remainingMs() - 1_000))
          );
          markDeepSeekKeySuccess(apiKey);
          return {
            iterator: nonStream.iterator,
            initialChunks: nonStream.initialChunks,
            model: nonStream.model,
          };
        } catch (nonStreamErr: any) {
          lastError = nonStreamErr;
          markDeepSeekKeyFailure(apiKey, Number(nonStreamErr?.status) || 500);
        }
      }
    }
  }

  throw lastError || new Error('DeepSeek fallback failed.');
}

export async function tryDeepSeekGenerateFallback(
  params: any,
  timeoutMs = 16_000
): Promise<any> {
  const keys = getOrderedDeepSeekKeys();
  if (keys.length === 0) {
    const err: any = new Error('DeepSeek API key is not configured.');
    err.status = 503;
    throw err;
  }

  let lastError: any = null;
  for (const apiKey of keys) {
    try {
      const result = await executeDeepSeekNonStreamAttempt(apiKey, params, timeoutMs);
      markDeepSeekKeySuccess(apiKey);
      return result.response;
    } catch (err: any) {
      lastError = err;
      markDeepSeekKeyFailure(apiKey, Number(err?.status) || 500);
    }
  }

  throw lastError || new Error('DeepSeek generate fallback failed.');
}
