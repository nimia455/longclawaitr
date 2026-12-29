import { GoogleGenAI } from '@google/genai';
import { usageTracker } from './usageTracker.ts';

export type SemanticRouteIntent = 'coding' | 'creative' | 'deep_reasoning' | 'general';

export interface SemanticRouteDecision {
  intent: SemanticRouteIntent;
  intentConfidence: number;
  needsWebSearch: boolean;
  webSearchConfidence: number;
  needsComputation: boolean;
  computationConfidence: number;
  complexityScore: number; // 0..3 rubric expectation
}

export interface UrlContextEnrichment {
  urls: string[];
  summary: string;
  sources: Array<{ url: string; title: string }>;
}

export interface VerifiedComputationResult {
  code: string;
  output: string;
  summary: string;
}

export interface GoogleGroundingResult {
  summary: string;
  sources: Array<{ url: string; title: string }>;
  queries: string[];
}

export interface RetrievedProjectPassages {
  passages: Array<{ docName: string; excerpt: string; score: number }>;
  totalDocsSearched: number;
  usedSemanticRag: boolean;
}

export interface CompressedHistoryResult {
  summary: string;
  compressedTurnCount: number;
}

export type SuggestedMemoryCategory = 'profile' | 'preference' | 'work' | 'style' | 'goal';

export interface MemorySuggestionResult {
  text: string;
  category: SuggestedMemoryCategory;
}

const VALID_MEMORY_CATEGORIES = new Set<SuggestedMemoryCategory>([
  'profile',
  'preference',
  'work',
  'style',
  'goal',
]);

// Bounded in-memory LRU cache for gemini-embedding-2 text vectors (avoids re-embedding unchanged memories, doc chunks & chat messages)
const MAX_EMBEDDING_CACHE = 1400;
const embeddingCache = new Map<string, number[]>();

// Bounded short-TTL cache for Google Search Grounding (3 min) & rolling conversation summaries (15 min)
const GROUNDING_CACHE = new Map<string, { expiresAt: number; data: GoogleGroundingResult }>();
const GROUNDING_CACHE_TTL_MS = 3 * 60 * 1000;
const HISTORY_SUMMARY_CACHE = new Map<string, { expiresAt: number; data: CompressedHistoryResult }>();
const HISTORY_SUMMARY_TTL_MS = 15 * 60 * 1000;

function getCachedEmbedding(text: string): number[] | undefined {
  const vec = embeddingCache.get(text);
  if (vec) {
    embeddingCache.delete(text);
    embeddingCache.set(text, vec);
  }
  return vec;
}

function setCachedEmbedding(text: string, vec: number[]): void {
  if (!vec.length) return;
  if (embeddingCache.has(text)) {
    embeddingCache.delete(text);
  } else if (embeddingCache.size >= MAX_EMBEDDING_CACHE) {
    const oldestKey = embeddingCache.keys().next().value;
    if (oldestKey !== undefined) {
      embeddingCache.delete(oldestKey);
    }
  }
  embeddingCache.set(text, vec);
}

function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function withSoftTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeoutPromise]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

/**
 * Fast heuristic pre-detector for prompts where exact Python computation eliminates arithmetic,
 * finance, statistics, combinatorics, date, or character/word counting errors.
 */
export function looksLikeExactComputationPrompt(text: string): boolean {
  const t = text.trim();
  if (t.length < 6 || t.length > 2400) return false;
  // Avoid triggering on pure code-generation requests that happen to mention numbers
  if (/\b(write\s+a\s+(?:react|html|css|app|website|component)|build\s+a\s+(?:landing|dashboard|game)|web\s+sitesi\s+yap|uygulama\s+yap)\b/i.test(t)) {
    return false;
  }
  // Multi-step arithmetic expressions or large numeric calculations
  if (/\d[\d,.]*\s*[\^*/%+\-×÷]\s*\d[\d,.]*(?:\s*[\^*/%+\-×÷]\s*\d)?/.test(t) && /\d{2,}|[\^*/%×÷]/.test(t)) {
    return true;
  }
  // Finance, statistics, combinatorics, exact math, or counting prompts
  if (
    /(?<![\p{L}\p{N}])(compound\s+interest|bileşik\s+faiz|faiz\s+hesap|amortization|mortgage|kredi\s+taksit|irr|npv|cagr|standard\s+deviation|standart\s+sapma|variance|varyans|regression|correlation|korelasyon|probability|olasılık|factorial|faktöriyel|permutation|combination|kombinasyon|permütasyon|prime\s+factors?|asal\s+çarpan|gcd|lcm|ebob|ekok|eigenvalue|determinant|matris|matrix|integral|derivative|türev|solve\s+for|denklemi\s+çöz|how\s+many\s+(?:days|hours|minutes|seconds|letters|characters|words|times)|kaç\s+(?:gün|saat|dakika|harf|karakter|kelime|tane)|percentage\s+(?:change|increase|decrease)|yüzde\s+kaç|kdv\s+hesap|net\s+maaş\s+hesap|calculate\s+exact|hesapla)(?![\p{L}\p{N}])/iu.test(
      t
    )
  ) {
    return true;
  }
  return false;
}

/**
 * Calibrated zero-output-token semantic routing via Gemini Decisions API (`gemini-decision-2` on v1beta).
 * Evaluates intent, live-web requirement, exact Python computation need, and reasoning complexity in a single call.
 * Returns null gracefully if unavailable or if the 1.6s fast-path budget expires.
 */
export async function classifyRouteWithDecisionsApi(options: {
  v1BetaClient: GoogleGenAI;
  userText: string;
  recentContext?: string;
  timeoutMs?: number;
}): Promise<SemanticRouteDecision | null> {
  const { v1BetaClient, userText, recentContext = '', timeoutMs = 1_600 } = options;
  const cleanText = userText.trim().slice(0, 1800);
  if (!cleanText || cleanText.length < 4) return null;

  const inputBlocks: Array<{ type: 'text'; text: string }> = [];
  if (recentContext.trim()) {
    inputBlocks.push({
      type: 'text',
      text: `Recent conversation context:\n${recentContext.trim().slice(0, 600)}\n\n`,
    });
  }
  inputBlocks.push({
    type: 'text',
    text: `Latest user message:\n${cleanText}`,
  });

  const startedAt = Date.now();
  try {
    const result = await withSoftTimeout(
      v1BetaClient.decisions.create({
        model: 'gemini-decision-2',
        input: inputBlocks,
        questions: {
          intent: {
            type: 'choice',
            instructions:
              'Which specialized assistant mode best fits the latest user message?',
            criteria: {
              coding:
                'Writing, debugging, refactoring, reviewing, or architecting software code, web apps, SQL, APIs, scripts, or interactive HTML/React demos.',
              creative:
                'Creative writing, brainstorming, storytelling, marketing copy, naming, headlines, poetry, scripts, or expressive rewriting.',
              deep_reasoning:
                'Multi-step analytical reasoning, math proofs, logic puzzles, complex trade-off comparisons, strategic decisions, or scientific/technical analysis.',
              general:
                'Everyday Q&A, concise summaries, translations, quick facts, or casual conversation.',
            },
          },
          needs_web_search: {
            type: 'noul',
            instructions:
              'Does answering the latest user message accurately require live web search (current news, prices, weather, sports, recent releases, versions, current leaders, or verifiable real-world facts)?',
            criteria: {
              true_description:
                'Time-sensitive, recent, real-world factual lookup, live prices/news/scores, or library/product version verification.',
              false_description:
                'Self-contained coding, math, creative writing, translation, summarizing pasted text, or casual greeting.',
            },
          },
          needs_computation: {
            type: 'noul',
            instructions:
              'Would executing a quick Python script verify an exact numerical, statistical, financial, algebraic, date/time, combinatorics, or counting answer that could be error-prone by hand?',
            criteria: {
              true_description:
                'Exact multi-step arithmetic, compound interest/loan/tax math, statistics/regression, probability, matrix/algebra solving, exact date span, or counting letters/items.',
              false_description:
                'Open-ended explanation, creative writing, building a UI/website, general advice, live news/weather lookup, or simple trivial 1-step trivia.',
            },
          },
          complexity: {
            type: 'score',
            instructions: 'How much reasoning depth does the latest user message need?',
            criteria: [
              'Trivial or instant: short greeting, simple arithmetic, or one-line lookup.',
              'Light: straightforward explanation, short draft, or quick edit.',
              'Balanced: structured multi-part answer, standard coding task, or thoughtful draft.',
              'Deep: complex debugging, system architecture, formal proof, or nuanced multi-factor analysis.',
            ],
          },
        },
      }),
      timeoutMs,
      'Decisions API routing'
    );

    const intentAns = result.answers?.intent;
    const webAns = result.answers?.needs_web_search;
    const compAns = result.answers?.needs_computation;
    const complexityAns = result.answers?.complexity;

    if (!intentAns || intentAns.type !== 'choice') return null;

    const intentRaw = intentAns.choice;
    const intent: SemanticRouteIntent =
      intentRaw === 'coding' ||
      intentRaw === 'creative' ||
      intentRaw === 'deep_reasoning' ||
      intentRaw === 'general'
        ? intentRaw
        : 'general';

    const needsWebSearch =
      webAns && webAns.type === 'noul' ? webAns.noul >= 0.56 : false;
    const webSearchConfidence =
      webAns && webAns.type === 'noul' ? webAns.confidence : 0.5;
    const needsComputation =
      compAns && compAns.type === 'noul' ? compAns.noul >= 0.66 : false;
    const computationConfidence =
      compAns && compAns.type === 'noul' ? compAns.confidence : 0.5;
    const complexityScore =
      complexityAns && complexityAns.type === 'score' ? complexityAns.score : 1.5;

    usageTracker.recordGeminiUsage({
      endpoint: 'chat',
      modelId: 'gemini-decision-2',
      latencyMs: Date.now() - startedAt,
      ok: true,
      statusCode: 200,
      note: 'semantic-route',
    });

    return {
      intent,
      intentConfidence: intentAns.confidence,
      needsWebSearch,
      webSearchConfidence,
      needsComputation,
      computationConfidence,
      complexityScore,
    };
  } catch {
    return null;
  }
}

/**
 * Ranks personal memories by semantic relevance to the user's current message using `gemini-embedding-2`.
 * Always preserves up to the first 6 items (pinned/highest priority) and ranks the rest by cosine similarity.
 * Falls back cleanly to the original order on timeout or when memory count is already small.
 */
export async function rankPersonalMemoriesSemantically(options: {
  client: GoogleGenAI;
  queryText: string;
  memories: string[];
  maxMemories?: number;
  timeoutMs?: number;
}): Promise<string[]> {
  const { client, queryText, memories, maxMemories = 20, timeoutMs = 1_500 } = options;
  if (memories.length <= 8) return memories;
  const cleanQuery = queryText.trim().slice(0, 1200);
  if (cleanQuery.length < 4) return memories.slice(0, maxMemories);

  try {
    const missingTexts: string[] = [];
    for (const mem of memories) {
      if (!getCachedEmbedding(mem)) {
        missingTexts.push(mem);
      }
    }

    const toEmbed = [cleanQuery, ...missingTexts.slice(0, 32)];
    const startedAt = Date.now();
    const res = await withSoftTimeout(
      client.models.embedContent({
        model: 'gemini-embedding-2',
        contents: toEmbed,
      }),
      timeoutMs,
      'Embedding memory rank'
    );

    const embeddings = res.embeddings || [];
    const queryVec = embeddings[0]?.values;
    if (!Array.isArray(queryVec) || queryVec.length === 0) {
      return memories.slice(0, maxMemories);
    }

    for (let i = 1; i < toEmbed.length; i++) {
      const vec = embeddings[i]?.values;
      if (Array.isArray(vec) && vec.length > 0) {
        setCachedEmbedding(toEmbed[i], vec);
      }
    }

    usageTracker.recordGeminiUsage({
      endpoint: 'chat',
      modelId: 'gemini-embedding-2',
      latencyMs: Date.now() - startedAt,
      ok: true,
      statusCode: 200,
      note: 'memory-rank',
    });

    // Preserve top 4 items (pinned memories arrive sorted first from client) and semantically rank the rest
    const alwaysKeep = memories.slice(0, 4);
    const rest = memories.slice(4);
    const scored = rest.map((text, idx) => {
      const vec = getCachedEmbedding(text);
      const sim = vec ? cosineSimilarity(queryVec, vec) : 0;
      return { text, sim, idx };
    });
    scored.sort((a, b) => (b.sim !== a.sim ? b.sim - a.sim : a.idx - b.idx));

    const remainingSlots = Math.max(0, maxMemories - alwaysKeep.length);
    return [...alwaysKeep, ...scored.slice(0, remainingSlots).map((s) => s.text)];
  } catch {
    return memories.slice(0, maxMemories);
  }
}

function isSafePublicHttpUrl(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    const host = parsed.hostname.toLowerCase();
    if (
      !host ||
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host === '::1' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      /^10\./.test(host) ||
      /^192\.168\./.test(host) ||
      /^169\.254\./.test(host) ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function extractPublicUrls(text: string, maxUrls = 3): string[] {
  const matches = text.match(/https?:\/\/[^\s<>"')\]}]+/gi) || [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;:!?]+$/, '');
    const safe = isSafePublicHttpUrl(cleaned);
    if (safe && !seen.has(safe)) {
      seen.add(safe);
      out.push(safe);
      if (out.length >= maxUrls) break;
    }
  }
  return out;
}

/**
 * Fetches grounded webpage context for pasted URLs via the Interactions API (`url_context` tool on `gemini-helium`).
 */
export async function fetchUrlContextEnrichment(options: {
  client: GoogleGenAI;
  urls: string[];
  userQuestion: string;
  lang: 'en' | 'tr';
  timeoutMs?: number;
}): Promise<UrlContextEnrichment | null> {
  const { client, urls, userQuestion, lang, timeoutMs = 10_000 } = options;
  if (!urls.length) return null;

  const urlList = urls.map((u) => `- ${u}`).join('\n');
  const prompt =
    lang === 'en'
      ? `Read the following URL(s) and extract the exact factual details, key sections, numbers, code snippets, or main arguments needed to answer the user's request accurately. Be concise and factual (max 500 words). Never invent details not present on the page.\n\nURLs:\n${urlList}\n\nUser request:\n${userQuestion.slice(0, 800)}`
      : `Aşağıdaki URL'leri oku ve kullanıcının isteğini doğru yanıtlamak için gereken kesin bilgileri, ana başlıkları, sayıları veya temel noktaları özlü biçimde çıkar (en fazla 500 kelime). Sayfada olmayan hiçbir bilgiyi uydurma.\n\nURL'ler:\n${urlList}\n\nKullanıcı isteği:\n${userQuestion.slice(0, 800)}`;

  const startedAt = Date.now();
  try {
    const interaction = await withSoftTimeout(
      client.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        tools: [{ type: 'url_context' }],
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
      timeoutMs,
      'URL Context'
    );

    const summary = (interaction.output_text || '').trim().slice(0, 4500);
    if (!summary) return null;

    const sourcesMap = new Map<string, { url: string; title: string }>();
    for (const step of interaction.steps ?? []) {
      if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url) {
                const safe = isSafePublicHttpUrl(ann.url);
                if (safe && !sourcesMap.has(safe)) {
                  sourcesMap.set(safe, {
                    url: safe,
                    title: (ann.title || new URL(safe).hostname).slice(0, 120),
                  });
                }
              }
            }
          }
        }
      }
    }

    for (const u of urls) {
      if (!sourcesMap.has(u)) {
        try {
          sourcesMap.set(u, { url: u, title: new URL(u).hostname.replace(/^www\./, '') });
        } catch {}
      }
    }

    usageTracker.recordGeminiUsage({
      endpoint: 'chat',
      modelId: 'gemini-helium',
      latencyMs: Date.now() - startedAt,
      ok: true,
      statusCode: 200,
      note: 'url-context',
    });

    return {
      urls,
      summary,
      sources: Array.from(sourcesMap.values()),
    };
  } catch {
    return null;
  }
}

/**
 * Transcribes pre-recorded audio with the dedicated `gemini-3.5-transcribe` model via Interactions API (v1beta).
 */
export async function transcribeWithGeminiTranscribe(options: {
  audioClient: GoogleGenAI;
  audioBase64: string;
  mimeType: string;
  lang: 'en' | 'tr';
  timeoutMs?: number;
}): Promise<string> {
  const { audioClient, audioBase64, mimeType, lang, timeoutMs = 15_000 } = options;
  const instruction =
    lang === 'en'
      ? 'Transcribe the spoken words accurately in the exact language spoken (preserving natural punctuation). Output ONLY the transcribed text. If there is only silence or background noise, return an empty string.'
      : 'Konuşulan sözleri konuşulduğu dilde doğru noktalama ile yazıya dök. SADECE konuşulan metni yaz. Konuşma yoksa boş metin döndür.';

  const startedAt = Date.now();
  const interaction = await withSoftTimeout(
    audioClient.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: mimeType,
        },
        {
          type: 'text',
          text: instruction,
        },
      ],
      store: false,
    }),
    timeoutMs,
    'Transcribe (gemini-3.5-transcribe)'
  );

  usageTracker.recordGeminiUsage({
    endpoint: 'transcribe',
    modelId: 'gemini-3.5-transcribe',
    latencyMs: Date.now() - startedAt,
    ok: true,
    statusCode: 200,
  });

  return (interaction.output_text || '').trim();
}

/**
 * Detects whether a user's message contains a durable personal fact or preference worth offering
 * as a 1-click "Save to Personal Memory?" suggestion via `ai.interactions.create` structured JSON.
 */
export async function suggestPersonalMemory(options: {
  client: GoogleGenAI;
  userMessage: string;
  existingMemories: string[];
  lang: 'en' | 'tr';
  timeoutMs?: number;
}): Promise<MemorySuggestionResult | null> {
  const { client, userMessage, existingMemories, lang, timeoutMs = 8_000 } = options;
  const cleanMsg = userMessage.trim().slice(0, 1400);
  if (cleanMsg.length < 16) return null;

  const existingList = existingMemories
    .slice(0, 40)
    .map((m) => `- ${m.slice(0, 200)}`)
    .join('\n');

  const systemInstruction =
    lang === 'en'
      ? `You detect whether a user's message reveals ONE durable, reusable personal fact or preference about themselves (such as their name, role/profession, preferred programming stack/tools, communication/style preference, ongoing project, location/timezone, or long-term goal) that would be genuinely useful to remember in future chats.
STRICT RULES:
- Set shouldSave=false for one-off tasks, questions, pasted code/articles, temporary feelings, greetings, or sensitive secrets (passwords, API keys, addresses, phone numbers, financial/medical info).
- Set shouldSave=false if the fact is already covered by Existing Memories.
- If shouldSave=true, write a crisp, neutral third-person or concise fact in English (max 140 chars, e.g. "Prefers concise TypeScript answers with Tailwind CSS").`
      : `Kullanıcının mesajında gelecekteki sohbetlerde işe yarayacak KALICI ve tekrar kullanılabilir TEK bir kişisel bilgi veya tercih olup olmadığını tespit et (ör. adı, mesleği/rolü, tercih ettiği yazılım/araçlar, anlatım üslubu tercihi, üzerinde çalıştığı proje veya uzun vadeli hedefi).
KESİN KURALLAR:
- Tek seferlik görevler, normal sorular, yapıştırılmış kod/metinler, anlık durumlar, selamlaşmalar veya hassas bilgiler (şifre, API anahtarı, adres, telefon, banka/sağlık bilgisi) için shouldSave=false döndür.
- Bilgi Mevcut Hafızalar içinde zaten varsa shouldSave=false döndür.
- shouldSave=true ise kısa, sade ve doğal Türkçe bir hafıza cümlesi yaz (en fazla 140 karakter, ör. "TypeScript ve Tailwind CSS ile kısa, net kod örneklerini tercih ediyor").`;

  const inputText = existingList
    ? `Existing Memories:\n${existingList}\n\nUser message:\n${cleanMsg}`
    : `User message:\n${cleanMsg}`;

  const startedAt = Date.now();
  try {
    const interaction = await withSoftTimeout(
      client.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: systemInstruction,
        input: inputText,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              shouldSave: { type: 'boolean' },
              memoryText: { type: 'string' },
              category: {
                type: 'string',
                enum: ['profile', 'preference', 'work', 'style', 'goal'],
              },
            },
            required: ['shouldSave', 'memoryText', 'category'],
          },
        },
      }),
      timeoutMs,
      'Memory suggestion'
    );

    usageTracker.recordGeminiUsage({
      endpoint: 'chat',
      modelId: 'gemini-3.5-flash-lite',
      latencyMs: Date.now() - startedAt,
      ok: true,
      statusCode: 200,
      note: 'memory-suggest',
    });

    const raw = (interaction.output_text || '').trim();
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      shouldSave?: boolean;
      memoryText?: string;
      category?: string;
    };
    if (!parsed.shouldSave) return null;

    const text =
      typeof parsed.memoryText === 'string'
        ? parsed.memoryText.trim().replace(/\s+/g, ' ').slice(0, 180)
        : '';
    if (text.length < 6) return null;

    // Duplicate guard (case-insensitive containment)
    const lowerText = text.toLowerCase();
    if (
      existingMemories.some((m) => {
        const lm = m.trim().toLowerCase();
        return lm === lowerText || lm.includes(lowerText) || lowerText.includes(lm);
      })
    ) {
      return null;
    }

    const category: SuggestedMemoryCategory = VALID_MEMORY_CATEGORIES.has(
      parsed.category as SuggestedMemoryCategory
    )
      ? (parsed.category as SuggestedMemoryCategory)
      : 'preference';

    return { text, category };
  } catch {
    return null;
  }
}

function extractTextFromCodeResult(result: unknown): string {
  if (typeof result === 'string') return result.trim();
  if (Array.isArray(result)) {
    const chunks: string[] = [];
    for (const item of result) {
      if (typeof item === 'string') {
        chunks.push(item);
      } else if (item && typeof item === 'object' && 'text' in item && typeof (item as { text?: unknown }).text === 'string') {
        chunks.push((item as { text: string }).text);
      }
    }
    return chunks.join('\n').trim();
  }
  return '';
}

/**
 * Executes sandboxed server-side Python via Gemini Interactions API (`code_execution` tool on `gemini-helium`)
 * to mathematically verify exact arithmetic, finance, statistics, combinatorics, dates, and counting.
 * Returns null gracefully if Python did not run or if the soft timeout expires.
 */
export async function runVerifiedCodeExecution(options: {
  client: GoogleGenAI;
  userText: string;
  recentContext?: string;
  lang: 'en' | 'tr';
  timeoutMs?: number;
}): Promise<VerifiedComputationResult | null> {
  const { client, userText, recentContext = '', lang, timeoutMs = 9_500 } = options;
  const cleanText = userText.trim().slice(0, 1800);
  if (cleanText.length < 5) return null;

  const contextSection = recentContext.trim()
    ? `Recent context:\n${recentContext.trim().slice(0, 600)}\n\n`
    : '';

  const prompt =
    lang === 'en'
      ? `${contextSection}Write and run concise Python code to compute and verify the exact numerical, mathematical, statistical, financial, date, or counting answer to the user's request below. Print clear, labeled results in stdout, then summarize the verified exact numbers concisely (max 140 words).\n\nUser request:\n${cleanText}`
      : `${contextSection}Kullanıcının aşağıdaki isteğindeki sayısal, matematiksel, istatistiksel, finansal, tarih veya sayım sonucunu kesin olarak doğrulamak için kısa ve net Python kodu yazıp çalıştır. Sonuçları stdout'ta etiketli biçimde yazdır, ardından doğrulanmış kesin değerleri kısaca özetle (en fazla 140 kelime).\n\nKullanıcı isteği:\n${cleanText}`;

  const startedAt = Date.now();
  try {
    const interaction = await withSoftTimeout(
      client.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        tools: [{ type: 'code_execution' }],
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
      timeoutMs,
      'Code Execution'
    );

    const executedCodeBlocks: string[] = [];
    const outputBlocks: string[] = [];
    let sawError = false;

    for (const step of interaction.steps ?? []) {
      const stepType = (step as { type?: string }).type;
      if (stepType === 'code_execution_call') {
        const args = (step as { arguments?: { code?: unknown } }).arguments;
        if (typeof args?.code === 'string' && args.code.trim()) {
          executedCodeBlocks.push(args.code.trim());
        }
      } else if (stepType === 'code_execution_result') {
        const rawRes = (step as { result?: unknown; is_error?: boolean }).result;
        const isErr = Boolean((step as { is_error?: boolean }).is_error);
        const text = extractTextFromCodeResult(rawRes);
        if (isErr) {
          sawError = true;
        } else if (text) {
          sawError = false;
          outputBlocks.push(text);
        }
      }
    }

    const code = executedCodeBlocks.join('\n\n# ---\n').slice(0, 3500);
    const output = outputBlocks.join('\n').slice(0, 2200);
    const summary = (interaction.output_text || '').trim().slice(0, 1600);

    if (!code || (!output && sawError)) {
      return null;
    }

    usageTracker.recordGeminiUsage({
      endpoint: 'chat',
      modelId: 'gemini-helium',
      latencyMs: Date.now() - startedAt,
      ok: true,
      statusCode: 200,
      note: 'code-execution',
    });

    return {
      code,
      output: output || summary.slice(0, 400),
      summary: summary || output,
    };
  } catch {
    return null;
  }
}

/**
 * Native Google Search Grounding via Interactions API (`google_search` tool on `gemini-helium`).
 * Returns a fresh verified factual briefing + real `url_citation` source URLs with a 3-minute cache.
 */
export async function runNativeGoogleSearchGrounding(options: {
  client: GoogleGenAI;
  query: string;
  recentContext?: string;
  lang: 'en' | 'tr';
  nowIso?: string;
  timeoutMs?: number;
}): Promise<GoogleGroundingResult | null> {
  const { client, query, recentContext = '', lang, nowIso = '', timeoutMs = 7_500 } = options;
  const cleanQuery = query.trim().slice(0, 700);
  if (cleanQuery.length < 4) return null;

  const cacheKey = `${lang}|${cleanQuery.toLowerCase()}`;
  const cached = GROUNDING_CACHE.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  const timeLine = nowIso ? `Current server time (UTC): ${nowIso}\n` : '';
  const ctxLine = recentContext.trim()
    ? `Recent chat context:\n${recentContext.trim().slice(0, 350)}\n\n`
    : '';
  const prompt =
    lang === 'en'
      ? `${timeLine}${ctxLine}Use Google Search to verify the latest accurate real-world facts, dates, prices, versions, scores, or developments needed to answer the user's question below. Return a dense, factual briefing (max 320 words) with exact dates and figures. Never invent unverified claims.\n\nUser question:\n${cleanQuery}`
      : `${timeLine}${ctxLine}Kullanıcının aşağıdaki sorusunu doğru yanıtlamak için Google Arama ile en güncel ve doğrulanmış bilgileri, tarihleri, fiyatları, sürümleri veya gelişmeleri kontrol et. Kesin tarih ve rakamlarla yoğun, olgusal bir özet ver (en fazla 320 kelime). Doğrulanmamış bilgi uydurma.\n\nKullanıcı sorusu:\n${cleanQuery}`;

  const startedAt = Date.now();
  try {
    const interaction = await withSoftTimeout(
      client.interactions.create({
        model: 'gemini-helium',
        input: prompt,
        tools: [{ type: 'google_search' }],
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
      timeoutMs,
      'Google Search Grounding'
    );

    const summary = (interaction.output_text || '').trim().slice(0, 3200);
    if (!summary) return null;

    const sourcesMap = new Map<string, { url: string; title: string }>();
    const queriesSet = new Set<string>();

    for (const step of interaction.steps ?? []) {
      const stepType = (step as { type?: string }).type;
      if (stepType === 'google_search_call') {
        const qList = (step as { arguments?: { queries?: unknown } }).arguments?.queries;
        if (Array.isArray(qList)) {
          for (const q of qList) {
            if (typeof q === 'string' && q.trim()) {
              queriesSet.add(q.trim().slice(0, 140));
            }
          }
        }
      } else if (step.type === 'model_output') {
        for (const block of step.content ?? []) {
          if (block.type === 'text') {
            for (const ann of block.annotations ?? []) {
              if (ann.type === 'url_citation' && ann.url) {
                const safe = isSafePublicHttpUrl(ann.url);
                if (safe && !sourcesMap.has(safe)) {
                  let fallbackTitle = safe;
                  try {
                    fallbackTitle = new URL(safe).hostname.replace(/^www\./, '');
                  } catch {}
                  sourcesMap.set(safe, {
                    url: safe,
                    title: (ann.title || fallbackTitle).slice(0, 140),
                  });
                }
              }
            }
          }
        }
      }
    }

    const result: GoogleGroundingResult = {
      summary,
      sources: Array.from(sourcesMap.values()).slice(0, 10),
      queries: Array.from(queriesSet).slice(0, 4),
    };

    usageTracker.recordGeminiUsage({
      endpoint: 'chat',
      modelId: 'gemini-helium',
      latencyMs: Date.now() - startedAt,
      ok: true,
      statusCode: 200,
      note: 'google-grounding',
    });

    GROUNDING_CACHE.set(cacheKey, {
      expiresAt: Date.now() + GROUNDING_CACHE_TTL_MS,
      data: result,
    });
    if (GROUNDING_CACHE.size > 100) {
      const oldest = GROUNDING_CACHE.keys().next().value;
      if (oldest) GROUNDING_CACHE.delete(oldest);
    }

    return result;
  } catch {
    return null;
  }
}

function splitDocIntoChunks(docName: string, content: string, chunkChars = 950): Array<{ docName: string; text: string; order: number }> {
  const clean = content.replace(/\r\n/g, '\n').trim();
  if (!clean) return [];
  if (clean.length <= chunkChars) {
    return [{ docName, text: clean, order: 0 }];
  }

  const paragraphs = clean.split(/\n{2,}/);
  const chunks: Array<{ docName: string; text: string; order: number }> = [];
  let current = '';
  let order = 0;

  const pushCurrent = () => {
    const trimmed = current.trim();
    if (trimmed) {
      chunks.push({ docName, text: trimmed.slice(0, chunkChars + 220), order });
      order += 1;
    }
    current = '';
  };

  for (const para of paragraphs) {
    const p = para.trim();
    if (!p) continue;
    if (p.length > chunkChars) {
      if (current) pushCurrent();
      for (let i = 0; i < p.length; i += chunkChars - 140) {
        const slice = p.slice(i, i + chunkChars).trim();
        if (slice) {
          chunks.push({ docName, text: slice, order });
          order += 1;
        }
        if (i + chunkChars >= p.length) break;
      }
      continue;
    }
    if ((current.length + p.length + 2) > chunkChars && current) {
      pushCurrent();
    }
    current = current ? `${current}\n\n${p}` : p;
  }
  if (current) pushCurrent();
  return chunks;
}

/**
 * Semantic chunk-level RAG for Project Workspaces using `gemini-embedding-2`.
 * Activates when combined project docs are long (> 3,500 chars) so Longclaw focuses on the exact passages
 * relevant to the user's question instead of blindly truncating documents.
 */
export async function rankProjectDocChunksSemantically(options: {
  client: GoogleGenAI;
  queryText: string;
  docs: Array<{ name: string; content: string }>;
  maxPassages?: number;
  timeoutMs?: number;
}): Promise<RetrievedProjectPassages | null> {
  const { client, queryText, docs, maxPassages = 8, timeoutMs = 1_800 } = options;
  const cleanQuery = queryText.trim().slice(0, 1000);
  if (!docs.length || cleanQuery.length < 4) return null;

  const totalChars = docs.reduce((sum, d) => sum + d.content.length, 0);
  if (totalChars <= 3_500) {
    return null; // Small docs already fit verbatim in the prompt with zero loss
  }

  const allChunks: Array<{ docName: string; text: string; order: number; cacheKey: string }> = [];
  for (const doc of docs) {
    const parts = splitDocIntoChunks(doc.name, doc.content, 950);
    for (const part of parts) {
      allChunks.push({
        ...part,
        cacheKey: `pdoc:${part.docName}:${part.text}`,
      });
      if (allChunks.length >= 42) break;
    }
    if (allChunks.length >= 42) break;
  }

  if (allChunks.length <= maxPassages) return null;

  try {
    const missingChunks: Array<{ cacheKey: string; text: string }> = [];
    for (const ch of allChunks) {
      if (!getCachedEmbedding(ch.cacheKey)) {
        missingChunks.push({
          cacheKey: ch.cacheKey,
          text: `[${ch.docName}]\n${ch.text}`.slice(0, 1200),
        });
      }
    }

    const batchToEmbed = missingChunks.slice(0, 32);
    const contents = [cleanQuery, ...batchToEmbed.map((m) => m.text)];
    const startedAt = Date.now();
    const res = await withSoftTimeout(
      client.models.embedContent({
        model: 'gemini-embedding-2',
        contents,
      }),
      timeoutMs,
      'Project RAG embeddings'
    );

    const embeddings = res.embeddings || [];
    const queryVec = embeddings[0]?.values;
    if (!Array.isArray(queryVec) || queryVec.length === 0) return null;

    for (let i = 0; i < batchToEmbed.length; i++) {
      const vec = embeddings[i + 1]?.values;
      if (Array.isArray(vec) && vec.length > 0) {
        setCachedEmbedding(batchToEmbed[i].cacheKey, vec);
      }
    }

    usageTracker.recordGeminiUsage({
      endpoint: 'chat',
      modelId: 'gemini-embedding-2',
      latencyMs: Date.now() - startedAt,
      ok: true,
      statusCode: 200,
      note: 'project-rag',
    });

    const scored = allChunks.map((ch) => {
      const vec = getCachedEmbedding(ch.cacheKey);
      const score = vec ? cosineSimilarity(queryVec, vec) : 0;
      return { ...ch, score };
    });

    scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.order - b.order));
    const top = scored
      .slice(0, maxPassages)
      .sort((a, b) => (a.docName === b.docName ? a.order - b.order : b.score - a.score));

    return {
      passages: top.map((t) => ({
        docName: t.docName,
        excerpt: t.text,
        score: Number(t.score.toFixed(3)),
      })),
      totalDocsSearched: docs.length,
      usedSemanticRag: true,
    };
  } catch {
    return null;
  }
}

/**
 * Compresses older conversation turns beyond the active verbatim window into a crisp, high-signal
 * rolling memory digest using `gemini-3.5-flash-lite` (cached in memory for 0ms repeat hits).
 */
export async function compressDroppedConversationTurns(options: {
  client: GoogleGenAI;
  olderMessages: Array<{ role?: string; content?: string }>;
  lang: 'en' | 'tr';
  timeoutMs?: number;
}): Promise<CompressedHistoryResult | null> {
  const { client, olderMessages, lang, timeoutMs = 2_800 } = options;
  if (olderMessages.length < 4) return null;

  const firstText = String(olderMessages[0]?.content || '').slice(0, 80);
  const lastText = String(olderMessages[olderMessages.length - 1]?.content || '').slice(0, 80);
  const cacheKey = `${lang}|${olderMessages.length}|${firstText}|${lastText}`;
  const cached = HISTORY_SUMMARY_CACHE.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) {
    return cached.data;
  }

  const transcript = olderMessages
    .slice(-40)
    .map((m) => {
      const speaker = m?.role === 'assistant' || m?.role === 'model' ? 'Assistant' : 'User';
      const body = String(m?.content || '').replace(/\s+/g, ' ').trim().slice(0, 380);
      return body ? `${speaker}: ${body}` : '';
    })
    .filter(Boolean)
    .join('\n')
    .slice(0, 9_500);

  if (transcript.length < 180) return null;

  const systemInstruction =
    lang === 'en'
      ? 'Compress the earlier part of a conversation into a compact, high-signal memory digest (5-8 crisp bullet points, max 220 words). Preserve user goals, key decisions, constraints, names, file paths, code symbols, and facts established so the assistant never forgets them. Omit filler and pleasantries.'
      : 'Bir sohbetin daha eski kısmını yoğun, yüksek sinyalli bir hafıza özetine sıkıştır (5-8 kısa madde, en fazla 220 kelime). Kullanıcı hedeflerini, alınan kararları, kısıtları, isimleri, dosya yollarını, kod sembollerini ve kesin bilgileri koru. Gereksiz sohbet cümlelerini çıkar.';

  const startedAt = Date.now();
  try {
    const interaction = await withSoftTimeout(
      client.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction: systemInstruction,
        input: `Earlier conversation turns to compress:\n${transcript}`,
        store: false,
      }),
      timeoutMs,
      'Rolling history compression'
    );

    const summary = (interaction.output_text || '').trim().slice(0, 1800);
    if (!summary) return null;

    usageTracker.recordGeminiUsage({
      endpoint: 'chat',
      modelId: 'gemini-3.5-flash-lite',
      latencyMs: Date.now() - startedAt,
      ok: true,
      statusCode: 200,
      note: 'history-compress',
    });

    const result: CompressedHistoryResult = {
      summary,
      compressedTurnCount: olderMessages.length,
    };

    HISTORY_SUMMARY_CACHE.set(cacheKey, {
      expiresAt: Date.now() + HISTORY_SUMMARY_TTL_MS,
      data: result,
    });
    if (HISTORY_SUMMARY_CACHE.size > 80) {
      const oldest = HISTORY_SUMMARY_CACHE.keys().next().value;
      if (oldest) HISTORY_SUMMARY_CACHE.delete(oldest);
    }

    return result;
  } catch {
    return null;
  }
}

export interface SemanticChatSearchCandidate {
  chatId: string;
  messageId: string;
  role: 'user' | 'assistant';
  chatTitle: string;
  text: string;
}

export interface SemanticChatSearchHit {
  chatId: string;
  messageId: string;
  score: number;
  matchType: 'semantic' | 'hybrid';
}

/**
 * Semantic cross-chat search using `gemini-embedding-2` with LRU caching and light lexical boosting.
 * Finds conceptually relevant past answers & prompts across all conversations even when exact keywords differ.
 */
export async function searchChatMessagesSemantically(options: {
  client: GoogleGenAI;
  query: string;
  candidates: SemanticChatSearchCandidate[];
  maxResults?: number;
  timeoutMs?: number;
}): Promise<SemanticChatSearchHit[]> {
  const { client, query, candidates, maxResults = 8, timeoutMs = 4_200 } = options;
  const cleanQuery = query.trim().slice(0, 300);
  if (cleanQuery.length < 3 || candidates.length === 0) return [];

  const capped = candidates.slice(0, 80);
  const queryTerms = cleanQuery
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 2)
    .slice(0, 8);

  const keyFor = (c: SemanticChatSearchCandidate) =>
    `cmsg:${c.chatId}:${c.messageId}:${c.text.slice(0, 120)}`;

  const missing: Array<{ key: string; embedText: string }> = [];
  for (const c of capped) {
    const k = keyFor(c);
    if (!getCachedEmbedding(k)) {
      const embedText = `[${c.chatTitle.slice(0, 80)}] (${c.role}): ${c.text.slice(0, 560)}`;
      missing.push({ key: k, embedText });
    }
  }

  const startedAt = Date.now();
  try {
    // Batch embed query + up to 48 uncached messages in the first request (and a 2nd batch if needed)
    const firstBatch = missing.slice(0, 48);
    const secondBatch = missing.slice(48, 80);

    const [res1, res2] = await Promise.all([
      withSoftTimeout(
        client.models.embedContent({
          model: 'gemini-embedding-2',
          contents: [cleanQuery, ...firstBatch.map((m) => m.embedText)],
        }),
        timeoutMs,
        'Cross-chat semantic search'
      ),
      secondBatch.length > 0
        ? withSoftTimeout(
            client.models.embedContent({
              model: 'gemini-embedding-2',
              contents: secondBatch.map((m) => m.embedText),
            }),
            timeoutMs,
            'Cross-chat semantic search batch 2'
          ).catch(() => null)
        : Promise.resolve(null),
    ]);

    const embeddings1 = res1.embeddings || [];
    const queryVec = embeddings1[0]?.values;
    if (!Array.isArray(queryVec) || queryVec.length === 0) return [];

    for (let i = 0; i < firstBatch.length; i++) {
      const vec = embeddings1[i + 1]?.values;
      if (Array.isArray(vec) && vec.length > 0) {
        setCachedEmbedding(firstBatch[i].key, vec);
      }
    }
    if (res2?.embeddings) {
      for (let i = 0; i < secondBatch.length; i++) {
        const vec = res2.embeddings[i]?.values;
        if (Array.isArray(vec) && vec.length > 0) {
          setCachedEmbedding(secondBatch[i].key, vec);
        }
      }
    }

    usageTracker.recordGeminiUsage({
      endpoint: 'chat',
      modelId: 'gemini-embedding-2',
      latencyMs: Date.now() - startedAt,
      ok: true,
      statusCode: 200,
      note: 'cross-chat-search',
    });

    const scored: Array<SemanticChatSearchHit & { chatId: string }> = [];
    for (const c of capped) {
      const vec = getCachedEmbedding(keyFor(c));
      if (!vec) continue;
      const sem = cosineSimilarity(queryVec, vec);
      const haystack = `${c.chatTitle} ${c.text}`.toLowerCase();
      let termHits = 0;
      for (const term of queryTerms) {
        if (haystack.includes(term)) termHits += 1;
      }
      const lexicalRatio = queryTerms.length > 0 ? termHits / queryTerms.length : 0;
      // Modest lexical bonus rewards exact concept+word alignment while allowing pure conceptual matches through
      const combined = sem + lexicalRatio * 0.14;
      if (sem >= 0.44 || combined >= 0.54) {
        scored.push({
          chatId: c.chatId,
          messageId: c.messageId,
          score: Number(Math.min(0.99, combined).toFixed(3)),
          matchType: lexicalRatio >= 0.5 ? 'hybrid' : 'semantic',
        });
      }
    }

    scored.sort((a, b) => b.score - a.score);

    // Keep at most 2 top messages per chat so one long thread doesn't monopolize all slots
    const perChatCount = new Map<string, number>();
    const results: SemanticChatSearchHit[] = [];
    for (const hit of scored) {
      const count = perChatCount.get(hit.chatId) || 0;
      if (count >= 2) continue;
      perChatCount.set(hit.chatId, count + 1);
      results.push(hit);
      if (results.length >= maxResults) break;
    }

    return results;
  } catch {
    return [];
  }
}
