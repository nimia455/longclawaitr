import express, { NextFunction, Request, Response } from 'express';
import dotenv from 'dotenv';
import { FunctionDeclaration, GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  buildTrainedChatSystemPrompt,
  buildTrainedVoiceSystemPrompt,
  formatModelMemoriesBlock,
} from './longclawTraining.ts';
import {
  executeLiveWebSearch,
  shouldQuickSearchForVoice,
  WebSearchResponse,
} from './webSearch.ts';
import { runOSAgentLoop, OSVirtualFile } from './osAgent.ts';
import {
  RecentApiEvent,
  UsageMetadataLike,
  usageTracker,
} from './usageTracker.ts';
import path from 'path';
import { fileURLToPath } from 'url';
import { registerGitHubRoutes } from './githubRoutes.ts';
import {
  createAndroidProjectZip,
  getAndroidProjectSummary,
  sanitizeAndroidAppUrl,
  sanitizeAndroidPackageId,
} from './androidPackager.ts';

if (!process.env.VERCEL) {
  dotenv.config({ override: true });
}

const app = express();
const serverStartedAt = Date.now();

app.disable('x-powered-by');
app.set('trust proxy', 1);

// Production-safe response headers (intentionally omits X-Frame-Options to preserve iframe embeds)
app.use((req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(self), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (req.secure || req.headers['x-forwarded-proto'] === 'https') {
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  }
  next();
});

// Redact any accidental credential/key patterns before writing error messages to server logs
function sanitizeForLog(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  return raw
    .replace(/AIza[0-9A-Za-z_-]{16,}/g, '[REDACTED_KEY]')
    .replace(/(?:sk|ghp|ya29|xoxb)-[0-9A-Za-z._-]{12,}/g, '[REDACTED_TOKEN]')
    .replace(/cfut_[0-9A-Za-z._-]{12,}/g, '[REDACTED_TOKEN]')
    .replace(/Bearer\s+[0-9A-Za-z._~+/=-]+/gi, 'Bearer [REDACTED]')
    .replace(/([?&](?:key|api_key|token|access_token)=)[^&\s]+/gi, '$1[REDACTED]')
    .slice(0, 500);
}

// Safe CORS for longclaw.vercel.app, this Vercel project's deployments, GitHub Pages, and explicitly allowed origins
function normalizeConfiguredOrigin(raw: string): string {
  let cleaned = raw.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  cleaned = cleaned.replace(/\/+$/, '');
  if (!cleaned) return '';
  if (!/^https?:\/\//i.test(cleaned)) {
    const isLocal = /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleaned);
    cleaned = `${isLocal ? 'http' : 'https'}://${cleaned}`;
  }
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

const configuredAllowedOrigins = new Set(
  (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map(normalizeConfiguredOrigin)
    .filter(Boolean)
);

const ALLOWED_EXACT_HOSTNAMES = new Set(
  [
    'longclaw.vercel.app',
    process.env.VERCEL_URL,
    process.env.VERCEL_BRANCH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL,
  ]
    .filter((h): h is string => typeof h === 'string' && h.trim().length > 0)
    .map((h) => h.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '').toLowerCase())
);

function isAllowedCorsOrigin(origin: string): boolean {
  const normalized = origin.trim().replace(/\/+$/, '');
  if (!normalized) return false;
  if (configuredAllowedOrigins.has(normalized)) return true;
  try {
    const parsed = new URL(normalized);
    const hostname = parsed.hostname.toLowerCase();
    if (parsed.protocol === 'https:' && ALLOWED_EXACT_HOSTNAMES.has(hostname)) {
      return true;
    }
    if (parsed.protocol === 'https:' && hostname.endsWith('.github.io')) {
      return true;
    }
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (hostname === 'localhost' || hostname === '127.0.0.1')
    ) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

// Collapse accidental duplicate /api/api/... prefixes from misconfigured client base URLs
app.use((req: Request, _res: Response, next: NextFunction) => {
  if (req.url.startsWith('/api/api/')) {
    req.url = req.url.slice(4);
  }
  next();
});

app.use('/api', (req: Request, res: Response, next: NextFunction) => {
  res.setHeader('Cache-Control', 'no-store');
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
  if (origin && isAllowedCorsOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Expose-Headers', 'Retry-After');
  }
  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }
  next();
});

app.use(express.json({ limit: '15mb' }));

// Lightweight in-memory sliding-window rate limiter per client IP + route bucket
const rateLimitBuckets = new Map<string, number[]>();

// Rely on Express trust proxy (configured above) instead of spoofable raw X-Forwarded-For headers
function getClientIp(req: Request): string {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

function createRateLimiter(bucket: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const now = Date.now();
    const key = `${bucket}:${getClientIp(req)}`;
    const recent = (rateLimitBuckets.get(key) || []).filter((ts) => now - ts < windowMs);

    if (recent.length >= maxRequests) {
      const retryAfterSec = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
      const uiLang = resolveUiLang(req.body);
      res.setHeader('Retry-After', String(retryAfterSec));
      return res.status(429).json({
        error:
          uiLang === 'en'
            ? `Too many requests right now. Please wait ${retryAfterSec} seconds and try again.`
            : `Çok fazla istek gönderildi. Lütfen ${retryAfterSec} saniye bekleyip tekrar dene.`,
      });
    }

    recent.push(now);
    rateLimitBuckets.set(key, recent);

    // Prevent unbounded growth on long-running servers
    if (rateLimitBuckets.size > 4000) {
      for (const [k, timestamps] of rateLimitBuckets.entries()) {
        if (timestamps.length === 0 || now - timestamps[timestamps.length - 1] > windowMs) {
          rateLimitBuckets.delete(k);
        }
      }
    }

    next();
  };
}

const chatRateLimit = createRateLimiter('chat', 40, 60_000);
const imageRateLimit = createRateLimiter('image', 12, 60_000);
const titleRateLimit = createRateLimiter('title', 40, 60_000);
const workspaceRateLimit = createRateLimiter('workspace', 25, 60_000);
const proxyRateLimit = createRateLimiter('proxy', 60, 60_000);
const transcribeRateLimit = createRateLimiter('transcribe', 20, 60_000);
const voiceChatRateLimit = createRateLimiter('voice-chat', 30, 60_000);
const ttsRateLimit = createRateLimiter('tts', 30, 60_000);
const osAgentRateLimit = createRateLimiter('os-agent', 20, 60_000);
const usageResetRateLimit = createRateLimiter('usage-reset', 10, 60_000);
const teachModelRateLimit = createRateLimiter('teach-model', 30, 60_000);

function sanitizeIncomingModelMemories(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    const str =
      typeof item === 'string'
        ? item
        : item && typeof item === 'object' && typeof (item as { text?: unknown }).text === 'string'
          ? (item as { text: string }).text
          : '';
    const cleaned = str.trim().replace(/\s+/g, ' ').slice(0, 300);
    if (cleaned) out.push(cleaned);
    if (out.length >= 50) break;
  }
  return out;
}

// Multi-key unpaid Gemini client pool (supports up to 3 fallback keys: GEMINI_API_KEY, GEMINI_API_KEY_2, GEMINI_API_KEY_3)
const clientPool = new Map<string, GoogleGenAI>();
const ttsClientPool = new Map<string, GoogleGenAI>();
const keyModelCooldownUntil = new Map<string, number>();
let preferredKeyIndex = 0;

function cooldownKey(apiKey: string, model: string): string {
  return `${apiKey}::${model}`;
}

function isPlaceholderKey(val: string): boolean {
  const trimmed = val.trim();
  return !trimmed || trimmed.startsWith('MY_GEMINI_API_KEY');
}

function getConfiguredApiKeys(): string[] {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    ...(process.env.GEMINI_API_KEYS ? process.env.GEMINI_API_KEYS.split(',') : []),
  ];

  const seen = new Set<string>();
  const keys: string[] = [];
  for (const raw of candidates) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (isPlaceholderKey(trimmed) || seen.has(trimmed)) continue;
    seen.add(trimmed);
    keys.push(trimmed);
  }
  return keys;
}

function getOrderedApiKeys(model: string): { healthy: string[]; all: string[] } {
  const keys = getConfiguredApiKeys();
  if (keys.length === 0) return { healthy: [], all: [] };

  const now = Date.now();
  const rotated: string[] = [];
  for (let offset = 0; offset < keys.length; offset++) {
    rotated.push(keys[(preferredKeyIndex + offset) % keys.length]);
  }

  const healthy = rotated.filter(
    (k) => (keyModelCooldownUntil.get(cooldownKey(k, model)) || 0) <= now
  );
  const coolingDown = rotated.filter(
    (k) => (keyModelCooldownUntil.get(cooldownKey(k, model)) || 0) > now
  );
  return { healthy, all: [...healthy, ...coolingDown] };
}

function getGeminiClient(apiKey: string): GoogleGenAI {
  let client = clientPool.get(apiKey);
  if (!client) {
    client = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    clientPool.set(apiKey, client);
  }
  return client;
}

function getGeminiTtsClient(apiKey: string): GoogleGenAI {
  let client = ttsClientPool.get(apiKey);
  if (!client) {
    client = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
    ttsClientPool.set(apiKey, client);
  }
  return client;
}

function markKeySuccess(apiKey: string, model: string) {
  keyModelCooldownUntil.delete(cooldownKey(apiKey, model));
  usageTracker.clearModelCooldown(model);
  const keys = getConfiguredApiKeys();
  const idx = keys.indexOf(apiKey);
  if (idx >= 0) {
    preferredKeyIndex = idx;
  }
}

function markKeyFailure(apiKey: string, model: string, err: any) {
  const status = Number(err?.status || err?.code) || 500;
  const rawMsg = String(err?.message || '').toUpperCase();
  const isAuthError =
    status === 401 ||
    status === 403 ||
    rawMsg.includes('API_KEY_INVALID') ||
    rawMsg.includes('PERMISSION_DENIED');
  const isRateLimit =
    status === 429 ||
    rawMsg.includes('RESOURCE_EXHAUSTED') ||
    rawMsg.includes('QUOTA');
  const singleKey = getConfiguredApiKeys().length <= 1;
  const cooldownMs = isAuthError
    ? singleKey
      ? 20_000
      : 120_000
    : isRateLimit
      ? 25_000
      : status === 503 || status === 504
        ? 10_000
        : 5_000;
  const untilMs = Date.now() + cooldownMs;
  keyModelCooldownUntil.set(cooldownKey(apiKey, model), untilMs);
  if (isRateLimit) {
    usageTracker.markModelCooldown(model, untilMs, false);
  }
}

// Supported Longclaw model aliases -> underlying Gemini models
const DEFAULT_PUBLIC_MODEL = 'longclaw-clawing-1.3-pro';
const DEFAULT_BACKEND_MODEL = 'gemini-4-hydrogen';

const PUBLIC_TO_BACKEND_MODEL: Record<string, string> = {
  'longclaw-ultracode-1.1': 'gemini-4-hydrogen',
  'longclaw-ultracode-1': 'gemini-4-hydrogen',
  'longclaw-clawing-1.3-ultra': 'gemini-4-hydrogen',
  'longclaw-clawing-1.3-pro': 'gemini-4-hydrogen',
  'longclaw-clawing-1.3-low': 'gemini-4-hydrogen',
  'longclaw-clawing-1.2-ultra': 'gemini-4-hydrogen',
  'longclaw-clawing-1.2-pro': 'gemini-4-hydrogen',
  'longclaw-clawing-1.1-ultra': 'gemini-4-hydrogen',
  'longclaw-clawing-1.1-pro': 'gemini-4-hydrogen',
  'longclaw-clawing-1-pro': 'gemini-4-hydrogen',
  'longclaw-clawing-1.1': 'gemini-4-hydrogen',
  'longclaw-clawing-1.1-low': 'gemini-3.1-flash-lite',
};

function isUltraCodePublicModel(modelId: string): boolean {
  return modelId === 'longclaw-ultracode-1.1' || modelId === 'longclaw-ultracode-1';
}

function resolvePublicModel(requestedModel: unknown): string {
  if (requestedModel === 'longclaw-auto') {
    return 'longclaw-auto';
  }
  if (requestedModel === 'longclaw-clawing-1-low') {
    return 'longclaw-clawing-1.1-low';
  }
  if (requestedModel === 'longclaw-clawing-1') {
    return 'longclaw-clawing-1.1';
  }
  if (typeof requestedModel === 'string' && requestedModel in PUBLIC_TO_BACKEND_MODEL) {
    return requestedModel;
  }
  return DEFAULT_PUBLIC_MODEL;
}

type EffortTier = 'instant' | 'light' | 'balanced' | 'deep' | 'vision';

interface SilentRoutePlan {
  tier: EffortTier;
  primaryModel: string;
  fallbackModels: string[];
  includeThoughts: boolean;
  routedPublicModel: string;
  autoSwitched: boolean;
  needsWebSearch: boolean;
}

const TRIVIAL_CHAT_PATTERN =
  /^(merhaba+|selam+|selamlar|slm|mrb|günaydın|tünaydın|iyi\s*(akşamlar|geceler|günler)|nasılsın\??|naber\??|ne\s*haber\??|teşekkür(ler| ederim)?|sağ\s*ol|eyvallah|tamam|ok(ay)?|peki|evet|hayır|görüşürüz|hoşça\s*kal|hi+|hello+|hey+|yo+|sup\??|good\s*(morning|afternoon|evening|night)|how\s*are\s*you\??|thanks?(\s*you)?|bye|goodbye|yes|no|sure|hangi\s*modelsin\??|what\s*model\s*are\s*you\??|sen\s*kimsin(?:[\s,]+hangi\s*modelsin)?\??|who\s*are\s*you(?:[\s,]+(?:and\s+)?what\s*model(?:\s*are\s*you)?)?\??|test|deneme)[!.\s?]*$/i;

// Direct simple arithmetic / quick calculation (e.g. "1+1", "1+1 kaç eder?", "what is 25 * 4?", "100 / 5")
const SIMPLE_ARITHMETIC_PATTERN =
  /^(?:(?:what(?:'s|\s+is)|calculate|hesapla)\s+)?[\d.,]+(?:\s*(?:\+|-|\*|x|×|\/|÷|\^|%|artı|eksi|çarpı|bölü|plus|minus|times|divided\s+by)\s*[\d.,]+)+(?:\s*(?:=|kaç(?:tır|\s+eder|\s+yapar)?|nedir|eder|equals?))?[?\s!.=]*$/i;

// Live / real-time & factual web lookup cues that should always have search_web enabled
const LIVE_WEB_SEARCH_PATTERN =
  /(?<!\p{L})(?:weather|hava\s+(?:durumu|nasıl)|forecast|sıcaklık|news|haber|haberler|gündem|son\s+dakika|today|bugün|yesterday|dün|tomorrow|yarın|tonight|bu\s+akşam|şu\s+an|şu\s+anki|şimdi|şimdiki|current|currently|güncel|latest|newest|son\s+sürüm|en\s+son|yeni\s+çıkan|çıktı\s+mı|yayınlandı\s+mı|price|cost|worth|fiyat|fiyatı|ne\s+kadar|kaç\s+tl|kaç\s+lira|kaç\s+dolar|dolar|euro|sterlin|altın|gram\s+altın|asgari\s+ücret|emekli\s+maaşı|minimum\s+wage|bitcoin|btc|eth|sol|crypto|kripto|stock|hisse|borsa|enflasyon|faiz|merkez\s+bankası|score|skor|skoru|maç|match|standings|puan\s+durumu|lig|şampiyon|şampiyonu|teknik\s+direktör|teknik\s+direktörü|hoca|kadro|transfer|gol|release\s+date|çıkış\s+tarihi|released|launched|president|cumhurbaşkanı|başbakan|prime\s+minister|bakan|başkan|belediye\s+başkanı|vali|ceo|founder|owner|sahibi|kurucusu|coach|manager|who\s+is|who\s+was|who\s+won|when\s+did|where\s+is|what\s+happened|is\s+[\w\s]{1,24}\s+out|kimdir|kim\s+kazandı|kim\s+aldı|ne\s+oldu|son\s+durum|seçim|election|nüfus|nüfusu|population|version|sürüm|sürümü|versiyon|update|güncelleme|changelog|docs|documentation|film|dizi|oyun|trailer|fragman|oscar|nobel|world\s+cup|dünya\s+kupası|euro\s+20|olympics|olimpiyat|2024|2025|2026|2027|search|araştır|webde\s+ara|internetten\s+bak|doğrula|verify|fact\s+check)(?!\p{L})/iu;

// Broad factual question signals (even short queries like "X kim?", "Y kaç?", "Z nerede?")
const FACTUAL_QUESTION_PATTERN =
  /\?|(?<!\p{L})(?:kim|kimdir|nedir|nerede|neresi|ne\s+zaman|kaç|kaçıncı|hangi|hangisi|neden|nasıl|var\s+mı|mı|mi|mu|mü|who|what|when|where|which|how\s+much|how\s+many|did|does|is\s+there|are\s+there|tell\s+me\s+about|hakkında\s+bilgi)(?!\p{L})/iu;

// Workspace / connector / scheduling intent cues that must ALWAYS receive the full Longclaw product system prompt
const WORKSPACE_INTENT_PATTERN =
  /(?<!\p{L})(?:gmail|e-?posta[\p{L}\p{N}_]*|mail(?:ler|im|in|i)?[\p{L}\p{N}_]*|inbox|takvim[\p{L}\p{N}_]*|calendar|google\s*drive|drive[\p{L}\p{N}_]*|google\s*docs|döküman[\p{L}\p{N}_]*|görevler[\p{L}\p{N}_]*|tasks|github|repo[\p{L}\p{N}_]*|bağlayıcı[\p{L}\p{N}_]*|connectors?|zamanla[\p{L}\p{N}_]*|scheduled\s+chats?|slash\s+komut[\p{L}\p{N}_]*|longclaw)(?!\p{L})/iu;

// Inline interactive widget cues that need the full system prompt (to emit ```longclaw-widget blocks)
const INTERACTIVE_WIDGET_PATTERN =
  /(?<!\p{L})(?:chess|satranç|pomodoro|timer|kronometre|zamanlayıcı|calculator|hesap\s+makinesi|to-?do|yapılacaklar|checklist|world\s*clock|dünya\s+saat|sketch|çizim\s+tahtası|whiteboard|tic-?tac-?toe|xox|2048|memory\s*(?:game|match)|hafıza\s+oyunu|flashcards?|çalışma\s+kart|color\s+palette|renk\s+paleti|takvim\s+aç|open\s+calendar|not\s+defteri)(?!\p{L})/iu;

const DEEP_EFFORT_PATTERNS: RegExp[] = [
  /```/,
  /(?<!\p{L})(?:architecture|mimari|system\s+design|sistem\s+tasarımı|microservices|distributed)(?!\p{L})/iu,
  /(?<!\p{L})(?:debug|hata\s*ayıkla|stack\s*trace|traceback|exception|segfault|deadlock|race\s+condition|root\s+cause|kök\s+neden)(?!\p{L})/iu,
  /(?<!\p{L})(?:algorithm|algoritma|dynamic\s+programming|time\s+complexity|big\s*o|optimize|refactor|compiler|derleyici)(?!\p{L})/iu,
  /(?<!\p{L})(?:proof|prove|kanıtla|kanıt|ispat|theorem|teorem|integral|türev|derivative|differential|eigenvalue|matrix|matris|probability|olasılık)(?!\p{L})/iu,
  /(?<!\p{L})(?:compare|karşılaştır|trade-?offs?|pros\s+and\s+cons|step\s+by\s+step|adım\s+adım|in-?depth|comprehensive|detaylı|kapsamlı|analyze|analiz|derinlemesine)(?!\p{L})/iu,
  /(?<!\p{L})(?:security\s+audit|güvenlik\s+denetimi|cryptography|encryption|kubernetes|terraform|concurrency|async)(?!\p{L})/iu,
  /(?<!\p{L})(?:quantum|kuantum|relativity|görelilik|thermodynamics|termodinamik|philosophy|felsefe|calculus|linear\s+algebra|lineer\s+cebir)(?!\p{L})/iu,
  /(?<!\p{L})(?:how\s+many\s+(?:times|letters|words)|kaç\s+(?:tane|kez|harf)|riddle|puzzle|bulmaca|mantık\s+sorusu)(?!\p{L})/iu,
];

const CODING_EFFORT_PATTERN =
  /(?<!\p{L})(?:typescript|javascript|python|rust|golang|java|c\+\+|c#|swift|kotlin|react|nextjs|next\.js|vue|svelte|html|css|tailwind|svg|api|rest\s+api|graphql|sql|regex|docker|json|yaml|bash|shell|function|fonksiyon|component|bileşen|class|sınıf|hook|script|betik|kod|code|coding|kodla|app|uygulama|website|web\s*sitesi|game|oyun|dashboard|chart|grafik|diagram|diyagram|flowchart|interactive|etkileşimli|shader|canvas|mermaid|bug|hata\s+var|compile|derle)(?!\p{L})/iu;

const BUILD_ACTION_PATTERN =
  /(?<!\p{L})(?:write|build|create|design|implement|fix|generate|make|code|refactor|debug|yaz|oluştur|tasarla|yap|düzelt|geliştir|kodla)(?!\p{L})/iu;

const MEDIUM_EFFORT_PATTERN =
  /(?<!\p{L})(?:explain|açıkla|anlat|why|neden|niçin|how|nasıl|summarize|özetle|translate|çevir|email|e-posta|mail|draft|taslak|rewrite|yeniden\s+yaz|improve|plan|strateji|strategy|essay|makale|article|report|rapor|ideas|fikir|brainstorm|difference|fark|solve|çöz|slash|komut|commands?|story|hikaye|şiir|poem)(?!\p{L})/iu;

function assessSilentRoutePlan(options: {
  messages: Array<{ role?: string; content?: string; images?: unknown[] }>;
  depth: string;
  publicModel: string;
  hasAttachedImages: boolean;
  hasWorkspaceContext: boolean;
  autoSwitchModel?: boolean;
}): SilentRoutePlan {
  const {
    messages,
    depth,
    publicModel,
    hasAttachedImages,
    hasWorkspaceContext,
    autoSwitchModel = true,
  } = options;
  const lastUser = [...messages].reverse().find((m) => m.role !== 'assistant');
  const text = (lastUser?.content || '').trim();
  const words = text ? text.split(/\s+/).filter(Boolean).length : 0;
  const lineCount = text ? text.split('\n').length : 0;
  const questionMarks = (text.match(/\?/g) || []).length;

  const isTrivialChat = !text || TRIVIAL_CHAT_PATTERN.test(text);
  const isSimpleArithmetic = Boolean(text) && SIMPLE_ARITHMETIC_PATTERN.test(text);
  const hasLiveWebCue = Boolean(text) && LIVE_WEB_SEARCH_PATTERN.test(text);
  const hasFactualQuestionCue =
    Boolean(text) && !isTrivialChat && !isSimpleArithmetic && FACTUAL_QUESTION_PATTERN.test(text);
  const hasWorkspaceIntentCue = Boolean(text) && WORKSPACE_INTENT_PATTERN.test(text);
  const hasWidgetCue = Boolean(text) && INTERACTIVE_WIDGET_PATTERN.test(text);
  const hasCodingCue = Boolean(text) && (CODING_EFFORT_PATTERN.test(text) || /```/.test(text));
  const hasBuildAction = Boolean(text) && BUILD_ACTION_PATTERN.test(text);
  const hasMediumCue = Boolean(text) && MEDIUM_EFFORT_PATTERN.test(text);

  let deepHits = 0;
  for (const pattern of DEEP_EFFORT_PATTERNS) {
    if (pattern.test(text)) {
      deepHits += 1;
    }
  }

  // VisionDepth: Exclusive to UltraCode models — locks the AI into pure coding-mind cognition
  // without dropping down to the instant lite shortcut.
  const isVisionDepthActive =
    depth === 'vision' && !autoSwitchModel && isUltraCodePublicModel(publicModel);
  if (isVisionDepthActive) {
    const visionNeedsWebSearch =
      !hasWorkspaceContext && hasLiveWebCue && !isSimpleArithmetic && !isTrivialChat;
    return buildSilentRoutePlan('vision', 'vision', {
      routedPublicModel: publicModel,
      autoSwitched: false,
      needsWebSearch: visionNeedsWebSearch,
    });
  }

  // Clamp 'vision' to 'deep' if somehow sent for a non-UltraCode model
  const normalizedDepth = depth === 'vision' ? 'deep' : depth;

  // 0. Fast-path guarantee: simple math ("1+1"), greetings, and trivial checks ALWAYS execute
  // instantaneously on gemini-3.1-flash-lite with zero thinking and zero web-search tool overhead,
  // regardless of previous coding turns, UltraCode selection, or deep mode.
  if (!hasAttachedImages && !hasWorkspaceContext && (isTrivialChat || isSimpleArithmetic)) {
    const routedPublicModel = autoSwitchModel ? 'longclaw-clawing-1.3-low' : publicModel;
    return buildSilentRoutePlan('instant', 'fast', {
      routedPublicModel,
      autoSwitched: autoSwitchModel && routedPublicModel !== publicModel,
      needsWebSearch: false,
    });
  }

  // 1. Prompt length & structural density
  let score = 0;
  if (text.length >= 1200 || lineCount >= 12) {
    score += 4;
  } else if (text.length >= 450 || lineCount >= 6) {
    score += 3;
  } else if (text.length >= 160 || words >= 28) {
    score += 2;
  } else if (text.length >= 65 || words >= 12) {
    score += 1;
  }

  if (questionMarks >= 2) {
    score += 1;
  }

  // 2. Deep reasoning / math / debugging / architecture cues
  score += Math.min(5, deepHits * 2);

  // 3. Coding & building cues
  if (hasCodingCue) {
    score += hasBuildAction ? 4 : 3;
  }

  // 4. Everyday synthesis / writing / explanation / widget / live-web cues
  if (hasMediumCue) {
    score += 2;
  }
  if (hasLiveWebCue) {
    score += 2;
  }
  if (hasWidgetCue) {
    score += 2;
  }

  // 5. Multimodal & connected workspace context
  if (hasAttachedImages) {
    score += 4;
  }
  if (hasWorkspaceContext) {
    score += 3;
  }

  // 6. Conversation continuity: only elevate short follow-ups that actually refer back to code
  let priorHasCode = false;
  if (messages.length > 2) {
    const recentPrior = messages.slice(-6, -1);
    priorHasCode = recentPrior.some((m) => String(m?.content || '').includes('```'));
    const looksLikeFollowUp =
      /\b(bunu|şunu|onu|değiştir|düzelt|ekle|güncelle|devam|ayrıca|aynı|this|that|it|fix|update|change|add|continue|above|previous)\b/i.test(
        text
      );
    if (priorHasCode && looksLikeFollowUp) {
      score += 2;
    }
  }

  const intrinsicScore = score;

  // Short direct non-factual prompts with zero deep/coding/web/factual/workspace/widget/image signals stay instant & snappy!
  if (
    !hasAttachedImages &&
    !hasWorkspaceContext &&
    !hasWorkspaceIntentCue &&
    !hasCodingCue &&
    !hasLiveWebCue &&
    !hasFactualQuestionCue &&
    !hasWidgetCue &&
    deepHits === 0 &&
    intrinsicScore <= 1 &&
    text.length < 80 &&
    words <= 12
  ) {
    const routedPublicModel = autoSwitchModel ? 'longclaw-clawing-1.3-low' : publicModel;
    return buildSilentRoutePlan('instant', 'fast', {
      routedPublicModel,
      autoSwitched: autoSwitchModel && routedPublicModel !== publicModel,
      needsWebSearch: false,
    });
  }

  // 7. Gentle bias from user's depth preference (never inflating simple prompts)
  if (normalizedDepth === 'deep' && intrinsicScore >= 3) {
    score += 2;
  } else if (normalizedDepth === 'fast') {
    score -= 2;
  }

  // Choose the best public Longclaw model by reading the request when autoSwitchModel is enabled
  let routedPublicModel = publicModel;
  if (autoSwitchModel) {
    if (
      (hasCodingCue && (hasBuildAction || /```/.test(text) || deepHits > 0 || words >= 4)) ||
      (priorHasCode &&
        hasBuildAction &&
        /\b(code|kod|bug|hata|function|fonksiyon|component|bileşen|ekle|düzelt|fix|update)\b/i.test(
          text
        ))
    ) {
      routedPublicModel = 'longclaw-ultracode-1.1';
    } else if (
      deepHits >= 2 ||
      (deepHits >= 1 && (text.length >= 70 || words >= 10 || normalizedDepth === 'deep')) ||
      intrinsicScore >= 6 ||
      (normalizedDepth === 'deep' && intrinsicScore >= 4)
    ) {
      routedPublicModel = 'longclaw-clawing-1.3-ultra';
    } else if (intrinsicScore <= 1 && !hasAttachedImages && !hasWorkspaceContext) {
      routedPublicModel = 'longclaw-clawing-1.3-low';
    } else {
      routedPublicModel = 'longclaw-clawing-1.3-pro';
    }
  } else {
    // Manual model lock: apply 1.3 & UltraCode cognitive headroom bias
    if (publicModel === 'longclaw-ultracode-1.1' || publicModel === 'longclaw-clawing-1.3-ultra') {
      score += 3;
    } else if (publicModel === 'longclaw-ultracode-1') {
      score += 2;
    } else if (publicModel === 'longclaw-clawing-1.3-pro' || publicModel.includes('ultra')) {
      score += 1;
    } else if (publicModel.includes('low')) {
      score -= 1;
    }
  }

  let tier: EffortTier;
  if (score <= 1) {
    tier = 'instant';
  } else if (score <= 3) {
    tier = 'light';
  } else if (score <= 6) {
    tier = 'balanced';
  } else {
    tier = 'deep';
  }

  if (routedPublicModel === 'longclaw-clawing-1.1-low' && !hasAttachedImages && !hasWorkspaceContext) {
    tier = hasLiveWebCue || hasFactualQuestionCue || hasWorkspaceIntentCue ? 'light' : 'instant';
  } else if (routedPublicModel === 'longclaw-clawing-1.3-low' && !hasAttachedImages && !hasWorkspaceContext) {
    // 1.3 Low runs on next-gen gemini-4-hydrogen (light) for factual/live/real/workspace queries so it gets the full prompt & search
    tier = intrinsicScore <= 1 && !hasLiveWebCue && !hasFactualQuestionCue && !hasWorkspaceIntentCue ? 'instant' : 'light';
  } else if (routedPublicModel === 'longclaw-ultracode-1.1') {
    if (tier === 'instant' || tier === 'light') {
      tier = 'balanced';
    }
    if (
      (deepHits >= 1 || text.length >= 160 || hasCodingCue || normalizedDepth === 'deep') &&
      normalizedDepth !== 'fast' &&
      score >= 5
    ) {
      tier = 'deep';
    }
  } else if (routedPublicModel === 'longclaw-clawing-1.3-ultra') {
    if (tier === 'instant' || tier === 'light') {
      tier = 'balanced';
    }
    if (
      (deepHits >= 1 || text.length >= 120 || intrinsicScore >= 4 || normalizedDepth === 'deep') &&
      normalizedDepth !== 'fast'
    ) {
      tier = 'deep';
    }
  } else if (routedPublicModel === 'longclaw-clawing-1.3-pro') {
    if (tier === 'instant') {
      tier = hasLiveWebCue || hasFactualQuestionCue ? 'light' : 'balanced';
    }
    if (
      (deepHits >= 1 || intrinsicScore >= 5 || normalizedDepth === 'deep') &&
      normalizedDepth !== 'fast'
    ) {
      tier = 'deep';
    }
  } else if (routedPublicModel === 'longclaw-ultracode-1') {
    if (tier === 'instant' || tier === 'light') {
      tier = 'balanced';
    }
    if (
      (deepHits >= 1 || text.length >= 300 || normalizedDepth === 'deep') &&
      normalizedDepth !== 'fast' &&
      score >= 6
    ) {
      tier = 'deep';
    }
  } else if (routedPublicModel.includes('ultra')) {
    if (deepHits >= 1 || intrinsicScore >= 5 || normalizedDepth === 'deep') {
      tier = 'deep';
    } else if (tier === 'instant') {
      tier = 'balanced';
    }
  } else if (
    (hasAttachedImages ||
      hasWorkspaceContext ||
      hasWorkspaceIntentCue ||
      hasCodingCue ||
      hasLiveWebCue ||
      hasFactualQuestionCue ||
      hasWidgetCue) &&
    tier === 'instant'
  ) {
    tier = hasLiveWebCue || hasFactualQuestionCue || hasWorkspaceIntentCue ? 'light' : 'balanced';
  }

  // Attach search_web generously for any live, factual, or external-lookup query (including short factual questions and coding version/doc lookups)
  const needsWebSearch =
    !hasWorkspaceContext &&
    !hasWorkspaceIntentCue &&
    !isSimpleArithmetic &&
    !isTrivialChat &&
    tier !== 'instant' &&
    (hasLiveWebCue || hasFactualQuestionCue || !hasCodingCue || /\b(latest|version|release|docs|api|sdk|library|package|npm|error|changelog|sürüm|güncel)\b/i.test(text));

  return buildSilentRoutePlan(tier, normalizedDepth, {
    routedPublicModel,
    autoSwitched: autoSwitchModel && routedPublicModel !== publicModel,
    needsWebSearch,
  });
}

function buildSilentRoutePlan(
  tier: EffortTier,
  depth: string,
  meta: { routedPublicModel: string; autoSwitched: boolean; needsWebSearch: boolean }
): SilentRoutePlan {
  switch (tier) {
    case 'instant':
      return {
        tier,
        primaryModel: 'gemini-3.1-flash-lite',
        fallbackModels: ['gemini-4-hydrogen'],
        includeThoughts: false,
        ...meta,
      };
    case 'light':
      return {
        tier,
        primaryModel: 'gemini-4-hydrogen',
        fallbackModels: ['gemini-3.1-flash-lite'],
        includeThoughts: false,
        ...meta,
      };
    case 'balanced':
      return {
        tier,
        primaryModel: 'gemini-4-hydrogen',
        fallbackModels: ['gemini-3.1-flash-lite'],
        includeThoughts:
          (meta.routedPublicModel === 'longclaw-ultracode-1.1' ||
            meta.routedPublicModel === 'longclaw-clawing-1.3-ultra') &&
          depth !== 'fast',
        ...meta,
      };
    case 'deep':
      return {
        tier,
        primaryModel: 'gemini-4-hydrogen',
        fallbackModels: ['gemini-3.1-flash-lite'],
        includeThoughts:
          depth === 'deep' ||
          meta.routedPublicModel.includes('ultra') ||
          meta.routedPublicModel === 'longclaw-clawing-1.3-pro',
        ...meta,
      };
    case 'vision':
      return {
        tier,
        primaryModel: 'gemini-4-hydrogen',
        fallbackModels: ['gemini-3.1-flash-lite'],
        includeThoughts: true,
        ...meta,
      };
  }
}

function resolveThinkingForModel(
  backendModel: string,
  tier: EffortTier,
  includeThoughts: boolean,
  publicModel?: string
): { level: ThinkingLevel; includeThoughts: boolean } | null {
  const isLiteModel = backendModel.includes('flash-lite');

  // gemini-3.1-flash-lite streams fastest when thinkingConfig is omitted; never set includeThoughts: true on flash-lite.
  if (isLiteModel) {
    if (tier === 'deep' || tier === 'vision') {
      return {
        level: ThinkingLevel.LOW,
        includeThoughts: false,
      };
    }
    return null;
  }

  // VisionDepth (exclusive to UltraCode models):
  // UltraCode 1.1 unlocks maximum XHIGH coding cognition; UltraCode 1 uses HIGH.
  if (tier === 'vision') {
    return {
      level: publicModel === 'longclaw-ultracode-1.1' ? ThinkingLevel.XHIGH : ThinkingLevel.HIGH,
      includeThoughts: true,
    };
  }

  // Deep tier:
  // - Clawing 1.3 Ultra unlocks maximum XHIGH frontier reasoning depth (vs 1.2 Ultra's MEDIUM).
  // - Clawing 1.3 Pro & UltraCode 1.1 run at HIGH reasoning depth with transparent thought synthesis.
  // - Legacy 1.2 / 1.1 models run at MEDIUM.
  if (tier === 'deep') {
    if (publicModel === 'longclaw-clawing-1.3-ultra') {
      return {
        level: ThinkingLevel.XHIGH,
        includeThoughts: true,
      };
    }
    if (publicModel === 'longclaw-ultracode-1.1' || publicModel === 'longclaw-clawing-1.3-pro') {
      return {
        level: ThinkingLevel.HIGH,
        includeThoughts: true,
      };
    }
    return {
      level: ThinkingLevel.MEDIUM,
      includeThoughts,
    };
  }

  // Balanced tier:
  // - Clawing 1.3 Ultra runs at HIGH reasoning depth even on balanced queries.
  // - Clawing 1.3 Pro & UltraCode 1.1 run at MEDIUM (vs 1.2 Pro's LOW) for dramatically sharper first-try accuracy.
  if (tier === 'balanced') {
    if (publicModel === 'longclaw-clawing-1.3-ultra') {
      return {
        level: ThinkingLevel.HIGH,
        includeThoughts,
      };
    }
    if (publicModel === 'longclaw-ultracode-1.1' || publicModel === 'longclaw-clawing-1.3-pro') {
      return {
        level: ThinkingLevel.MEDIUM,
        includeThoughts,
      };
    }
  }

  // Light tier: Clawing 1.3 Ultra maintains MEDIUM reasoning precision
  if (tier === 'light' && publicModel === 'longclaw-clawing-1.3-ultra') {
    return {
      level: ThinkingLevel.MEDIUM,
      includeThoughts: false,
    };
  }

  return {
    level: ThinkingLevel.LOW,
    includeThoughts: false,
  };
}

function resolveUiLang(body: any): 'en' | 'tr' {
  const raw = body?.lang ?? body?.language ?? body?.uiLang;
  return raw === 'en' ? 'en' : 'tr';
}


function formatGeminiError(err: any, lang: 'en' | 'tr' = 'tr'): { status: number; message: string } {
  const isEn = lang === 'en';
  const rawMsg =
    err?.message || String(err || (isEn ? 'An unknown error occurred.' : 'Bilinmeyen bir hata oluştu.'));
  const status = Number(err?.status || err?.code) || 500;
  const upper = rawMsg.toUpperCase();

  if (status === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('QUOTA')) {
    return {
      status: 429,
      message: isEn
        ? 'Longclaw is seeing high demand right now. Please wait a few seconds and try again.'
        : 'Longclaw şu anda yüksek talep görüyor. Lütfen birkaç saniye bekleyip tekrar dene.',
    };
  }

  if (status === 503 || status === 504 || upper.includes('UNAVAILABLE') || upper.includes('OVERLOADED')) {
    return {
      status: status === 504 ? 504 : 503,
      message: isEn
        ? 'The AI service is temporarily busy. Please try again in a few seconds.'
        : 'Yapay zekâ servisi şu anda geçici olarak yoğun. Lütfen birkaç saniye sonra tekrar dene.',
    };
  }

  if (
    status === 401 ||
    status === 403 ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('PERMISSION_DENIED') ||
    (status === 400 && (upper.includes('API KEY') || upper.includes('API_KEY')))
  ) {
    return {
      status: status === 400 ? 400 : 403,
      message: isEn
        ? 'The AI backend credentials are currently unavailable. Please try again shortly.'
        : 'Yapay zekâ servisi kimlik doğrulaması şu an kullanılamıyor. Lütfen kısa süre sonra tekrar dene.',
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    message: isEn
      ? 'Something went wrong while generating a reply. Please try again.'
      : 'Yanıt oluşturulurken beklenmeyen bir sorun oluştu. Lütfen tekrar dene.',
  };
}

const FAST_LITE_MODEL = 'gemini-3.1-flash-lite';
const FALLBACK_UNPAID_MODEL = 'gemini-4-hydrogen';
const FALLBACK_MODEL_CHAIN = [
  'gemini-4-hydrogen',
  'gemini-3.1-flash-lite',
];

function buildModelAttemptParams(
  params: any,
  targetModel: string,
  tier: EffortTier,
  includeThoughts: boolean
) {
  const thinking = resolveThinkingForModel(targetModel, tier, includeThoughts);
  const nextConfig: any = { ...(params?.config || {}) };
  if (thinking) {
    nextConfig.thinkingConfig = {
      thinkingLevel: thinking.level,
      includeThoughts: thinking.includeThoughts,
    };
  } else {
    delete nextConfig.thinkingConfig;
  }
  return {
    ...params,
    model: targetModel,
    config: nextConfig,
  };
}

function buildFailoverAttempts(
  params: any,
  tier: EffortTier = 'instant',
  includeThoughts = false,
  customFallbacks?: string[]
): any[] {
  const primaryModel = String(params?.model || DEFAULT_BACKEND_MODEL);
  const attempts: any[] = [params];
  const seen = new Set<string>([primaryModel]);
  const chain = customFallbacks && customFallbacks.length > 0 ? customFallbacks : FALLBACK_MODEL_CHAIN;

  for (const fallbackModel of chain) {
    if (seen.has(fallbackModel)) continue;
    seen.add(fallbackModel);
    attempts.push(buildModelAttemptParams(params, fallbackModel, tier, includeThoughts));
  }
  return attempts;
}

function isRetryableUpstreamError(err: any): boolean {
  const status = Number(err?.status || err?.code) || 500;
  const upper = String(err?.message || '').toUpperCase();
  return (
    status === 404 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504 ||
    upper.includes('NOT_FOUND') ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('OVERLOADED')
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  // Prevent unhandled rejection if the underlying promise rejects after timeout
  promise.catch(() => {});
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err: any = new Error(`${label} zaman aşımına uğradı`);
      err.status = 504;
      reject(err);
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

const SEARCH_WEB_DECLARATION: FunctionDeclaration = {
  name: 'search_web',
  description:
    'Search the live web to verify ANY factual, current, or post-training information before answering: people, current titles/coaches/CEOs/politicians, news, weather, exchange rates, crypto/stock/gold prices, sports scores/rosters, product or software releases/versions, dates, statistics, or anything you are not 100% certain about. You can call search_web multiple times in parallel (up to 5 queries) with complementary terms (including the current year when relevant) to cross-verify facts and prevent hallucinations.',
  parameters: {
    type: Type.OBJECT,
    properties: {
      query: {
        type: Type.STRING,
        description:
          'Concise, targeted search query in the most relevant language (e.g., "Galatasaray teknik direktörü 2026", "Istanbul weather today", "Bitcoin price USD", "latest iPhone model 2026").',
      },
      topic: {
        type: Type.STRING,
        description: 'Optional topic hint: "general", "news", "weather", or "finance".',
      },
    },
    required: ['query'],
  },
};

function chunkHasAnyText(chunk: any): boolean {
  if (!chunk) return false;
  if (typeof chunk.text === 'string' && chunk.text.length > 0) return true;
  const parts = chunk?.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    return parts.some((p: any) => typeof p?.text === 'string' && p.text.length > 0);
  }
  return false;
}

function chunkHasAnySignal(chunk: any): boolean {
  if (chunkHasAnyText(chunk)) return true;
  const parts = chunk?.candidates?.[0]?.content?.parts;
  if (Array.isArray(parts)) {
    return parts.some((p: any) => Boolean(p?.functionCall?.name));
  }
  return false;
}

function parseRetryAfterMs(err: any, fallbackMs: number): number {
  const msg = String(err?.message || '');
  const secMatch = msg.match(/retry\s*(?:in|after)\s*(\d+(?:\.\d+)?)\s*s/i);
  if (secMatch) {
    const parsed = Math.ceil(Number(secMatch[1]) * 1000);
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.min(4_500, Math.max(800, parsed));
    }
  }
  return fallbackMs;
}

function hasInlineDataInContents(contents: any): boolean {
  if (!Array.isArray(contents)) return false;
  return contents.some(
    (entry: any) =>
      Array.isArray(entry?.parts) &&
      entry.parts.some((part: any) => Boolean(part?.inlineData?.data))
  );
}

async function executeStreamAttempt(client: GoogleGenAI, attemptParams: any) {
  const modelName = String(attemptParams?.model || '');
  if (modelName.includes('flash-lite') && hasInlineDataInContents(attemptParams?.contents)) {
    // gemini-3.1-flash-lite stalls on generateContentStream with inlineData images,
    // whereas generateContent returns the full multimodal response in ~1.2s.
    const nextConfig = { ...(attemptParams?.config || {}) };
    delete nextConfig.thinkingConfig;
    delete nextConfig.tools;
    const response = await client.models.generateContent({
      ...attemptParams,
      config: nextConfig,
    });
    if (!chunkHasAnySignal(response)) {
      const emptyErr: any = new Error('Model returned an empty response.');
      emptyErr.status = 502;
      throw emptyErr;
    }
    const emptyIterator: AsyncIterator<any> = {
      async next() {
        return { value: undefined, done: true };
      },
    };
    return {
      iterator: emptyIterator,
      initialChunks: [response],
      model: modelName,
    };
  }

  const stream = await client.models.generateContentStream(attemptParams);
  const iterator = stream[Symbol.asyncIterator]();
  const initialChunks: any[] = [];
  let sawSignal = false;

  // Peek up to 40 startup chunks so metadata-only / thought-signature-only frames never falsely fail
  for (let peek = 0; peek < 40; peek++) {
    const resChunk = await iterator.next();
    if (resChunk.done) {
      break;
    }
    if (resChunk.value) {
      initialChunks.push(resChunk.value);
      if (chunkHasAnySignal(resChunk.value)) {
        sawSignal = true;
        break;
      }
    }
  }

  if (initialChunks.length === 0 || !sawSignal) {
    // If stream ended with zero text and zero function calls, trigger clean retry/failover
    const tail = initialChunks.length > 0 ? await iterator.next() : { done: true, value: undefined };
    if (!tail.done && tail.value) {
      initialChunks.push(tail.value);
      if (chunkHasAnySignal(tail.value)) {
        return { iterator, initialChunks, model: modelName };
      }
    }
    if (!initialChunks.some(chunkHasAnySignal)) {
      const emptyErr: any = new Error('Model returned an empty stream.');
      emptyErr.status = 502;
      throw emptyErr;
    }
  }

  return { iterator, initialChunks, model: modelName };
}

async function generateStreamWithFailover(params: any, routePlan: SilentRoutePlan) {
  const configuredKeys = getConfiguredApiKeys();
  if (configuredKeys.length === 0) {
    throw new Error('AI backend service is not configured.');
  }

  const attempts = buildFailoverAttempts(
    params,
    routePlan.tier,
    routePlan.includeThoughts,
    routePlan.fallbackModels
  );

  let lastError: any = null;

  for (let pass = 0; pass < attempts.length; pass++) {
    const attemptParams = attempts[pass];
    const hasNextModelPass = pass < attempts.length - 1;
    const { healthy, all } = getOrderedApiKeys(attemptParams.model);

    // If all keys are already cooling down for the primary model and a fast fallback model exists, skip straight to fallback
    if (hasNextModelPass && healthy.length === 0) {
      continue;
    }

    const passKeys = hasNextModelPass ? healthy : all;

    for (let i = 0; i < passKeys.length; i++) {
      const apiKey = passKeys[i];
      const client = getGeminiClient(apiKey);
      const hasFallbackRemaining = hasNextModelPass || i < passKeys.length - 1;
      const isXHighThinking =
        attemptParams?.config?.thinkingConfig?.thinkingLevel === ThinkingLevel.XHIGH;

      // Keep primary startup timeouts crisp when a fast fallback model is queued so temporary 503 demand spikes never freeze the user
      const firstChunkTimeoutMs = isXHighThinking
        ? 15_000
        : hasNextModelPass
          ? routePlan.tier === 'vision'
            ? 16_000
            : routePlan.tier === 'deep'
              ? 15_000
              : routePlan.tier === 'balanced'
                ? 11_000
                : routePlan.tier === 'light'
                  ? 8_000
                  : 7_500
          : hasFallbackRemaining
            ? 18_000
            : 28_000;

      // On the final fallback pass, try up to 3 times; when a fast fallback model is queued, fail over on the first stall
      const maxKeyTries = !hasNextModelPass ? 3 : 1;
      for (let retry = 0; retry < maxKeyTries; retry++) {
        const attemptStartedAt = Date.now();
        try {
          const result = await withTimeout(
            executeStreamAttempt(client, attemptParams),
            firstChunkTimeoutMs,
            `Stream (${attemptParams.model})`
          );
          markKeySuccess(apiKey, attemptParams.model);
          return result;
        } catch (err: any) {
          lastError = err;
          const elapsedMs = Date.now() - attemptStartedAt;
          const status = Number(err?.status || err?.code) || 500;
          const upperMsg = String(err?.message || '').toUpperCase();
          const isRateLimitErr = status === 429 || upperMsg.includes('RESOURCE_EXHAUSTED');
          const isOverloadOrTimeout =
            status === 503 ||
            status === 504 ||
            status === 502 ||
            upperMsg.includes('UNAVAILABLE') ||
            upperMsg.includes('OVERLOADED');
          const isTransientErr = isOverloadOrTimeout || status === 500;

          // Step down thinking level on 400 (unsupported level) OR on 503/504/502 when XHIGH/HIGH stalls under load
          if (
            attemptParams?.config?.thinkingConfig &&
            (status === 400 ||
              (isOverloadOrTimeout &&
                (attemptParams.config.thinkingConfig.thinkingLevel === ThinkingLevel.XHIGH ||
                  attemptParams.config.thinkingConfig.thinkingLevel === ThinkingLevel.HIGH)))
          ) {
            const currentLevel = attemptParams.config.thinkingConfig.thinkingLevel;
            const fallbackLevels: ThinkingLevel[] =
              currentLevel === ThinkingLevel.XHIGH
                ? [ThinkingLevel.HIGH, ThinkingLevel.LOW]
                : currentLevel === ThinkingLevel.HIGH
                  ? status === 400
                    ? [ThinkingLevel.MEDIUM, ThinkingLevel.LOW]
                    : [ThinkingLevel.LOW]
                  : [ThinkingLevel.LOW];
            for (const stepLevel of fallbackLevels) {
              if (stepLevel === currentLevel) continue;
              try {
                const steppedConfig = {
                  ...attemptParams.config,
                  thinkingConfig: {
                    thinkingLevel: stepLevel,
                    includeThoughts:
                      stepLevel !== ThinkingLevel.LOW &&
                      Boolean(attemptParams.config.thinkingConfig.includeThoughts),
                  },
                };
                const steppedResult = await withTimeout(
                  executeStreamAttempt(client, { ...attemptParams, config: steppedConfig }),
                  stepLevel === ThinkingLevel.HIGH ? 12_000 : 8_000,
                  `Stream stepdown (${attemptParams.model}:${stepLevel})`
                );
                markKeySuccess(apiKey, attemptParams.model);
                return steppedResult;
              } catch (steppedErr: any) {
                lastError = steppedErr;
              }
            }
          }

          // If an upstream model rejects tool declarations with 400, gracefully retry without tools
          if (status === 400 && attemptParams?.config?.tools) {
            try {
              const strippedConfig = { ...attemptParams.config };
              delete strippedConfig.tools;
              const strippedResult = await withTimeout(
                executeStreamAttempt(client, { ...attemptParams, config: strippedConfig }),
                firstChunkTimeoutMs,
                `Stream no-tools (${attemptParams.model})`
              );
              markKeySuccess(apiKey, attemptParams.model);
              return strippedResult;
            } catch (strippedErr: any) {
              lastError = strippedErr;
            }
          }

          if (retry + 1 < maxKeyTries) {
            // On primary model when a fast fallback model exists, only quick-retry fast transient errors (< 7s)
            if (isTransientErr && (!hasNextModelPass || (status !== 504 && elapsedMs < 7_000))) {
              const backoffMs = (retry + 1) * 550 + Math.floor(Math.random() * 300);
              await new Promise((r) => setTimeout(r, backoffMs));
              continue;
            }
            if (isRateLimitErr && !hasNextModelPass) {
              const defaultBackoff = (retry + 1) * 1400 + Math.floor(Math.random() * 500);
              const backoffMs = parseRetryAfterMs(err, defaultBackoff);
              await new Promise((r) => setTimeout(r, backoffMs));
              continue;
            }
          }
          markKeyFailure(apiKey, attemptParams.model, err);
          console.log(
            `[Longclaw] Key slot #${i + 1} (${attemptParams.model}) returned ${err?.status || err?.code || 'ERR'}, trying next fallback...`
          );
          break;
        }
      }

      if (hasNextModelPass && Number(lastError?.status) === 504) {
        break;
      }
    }

    if (lastError && !isRetryableUpstreamError(lastError)) {
      break;
    }
  }

  // Final cross-model recovery: if all passes failed on 429/503/504, make one clean fast-lite attempt without tools/thinking
  const lastStatus = Number(lastError?.status || lastError?.code) || 500;
  const lastUpper = String(lastError?.message || '').toUpperCase();
  if (
    lastStatus === 429 ||
    lastStatus === 502 ||
    lastStatus === 503 ||
    lastStatus === 504 ||
    lastUpper.includes('RESOURCE_EXHAUSTED') ||
    lastUpper.includes('UNAVAILABLE') ||
    lastUpper.includes('OVERLOADED')
  ) {
    const recoveryKey = getConfiguredApiKeys()[0];
    if (recoveryKey) {
      await new Promise((r) =>
        setTimeout(r, lastStatus === 429 ? parseRetryAfterMs(lastError, 1_800) : 900)
      );
      try {
        const client = getGeminiClient(recoveryKey);
        const strippedConfig = { ...(params?.config || {}) };
        delete strippedConfig.thinkingConfig;
        delete strippedConfig.tools;
        const recovered = await withTimeout(
          executeStreamAttempt(client, {
            ...params,
            model: FAST_LITE_MODEL,
            config: strippedConfig,
          }),
          24_000,
          `Stream final recovery (${FAST_LITE_MODEL})`
        );
        markKeySuccess(recoveryKey, FAST_LITE_MODEL);
        return recovered;
      } catch (recoveryErr: any) {
        lastError = recoveryErr;
      }
    }
  }

  throw lastError || new Error('AI backend request failed.');
}

async function generateContentWithFailover(
  params: any,
  timeoutMs = 15_000,
  customFallbacks?: string[],
  usageEndpoint: RecentApiEvent['endpoint'] = 'chat'
) {
  const configuredKeys = getConfiguredApiKeys();
  if (configuredKeys.length === 0) {
    throw new Error('AI backend service is not configured.');
  }

  const attempts = buildFailoverAttempts(params, 'instant', false, customFallbacks);

  let lastError: any = null;

  for (let pass = 0; pass < attempts.length; pass++) {
    const attemptParams = attempts[pass];
    const hasNextModelPass = pass < attempts.length - 1;
    const { healthy, all } = getOrderedApiKeys(attemptParams.model);

    if (hasNextModelPass && healthy.length === 0) {
      continue;
    }

    const passKeys = hasNextModelPass ? healthy : all;
    const effectiveTimeoutMs = hasNextModelPass ? Math.min(timeoutMs, 15_000) : timeoutMs;

    for (let i = 0; i < passKeys.length; i++) {
      const apiKey = passKeys[i];
      const client = getGeminiClient(apiKey);
      const maxKeyTries = !hasNextModelPass ? 3 : pass === 0 && passKeys.length === 1 ? 2 : 1;

      for (let retry = 0; retry < maxKeyTries; retry++) {
        const startedAt = Date.now();
        try {
          const response = await withTimeout(
            client.models.generateContent(attemptParams),
            effectiveTimeoutMs,
            `Generate (${attemptParams.model})`
          );
          markKeySuccess(apiKey, attemptParams.model);
          usageTracker.recordGeminiUsage({
            endpoint: usageEndpoint,
            modelId: String(attemptParams.model || ''),
            usageMetadata: (response as any)?.usageMetadata,
            latencyMs: Date.now() - startedAt,
            ok: true,
            statusCode: 200,
          });
          return response;
        } catch (err: any) {
          lastError = err;
          const status = Number(err?.status || err?.code) || 500;
          const upperMsg = String(err?.message || '').toUpperCase();
          const isRateLimitErr = status === 429 || upperMsg.includes('RESOURCE_EXHAUSTED');
          if (retry + 1 < maxKeyTries) {
            if (status === 503 || status === 502) {
              await new Promise((r) => setTimeout(r, 450 + Math.floor(Math.random() * 250)));
              continue;
            }
            if (isRateLimitErr && !hasNextModelPass) {
              const backoffMs = (retry + 1) * 1250 + Math.floor(Math.random() * 450);
              await new Promise((r) => setTimeout(r, backoffMs));
              continue;
            }
          }
          markKeyFailure(apiKey, attemptParams.model, err);
          if (!hasNextModelPass && i === passKeys.length - 1) {
            usageTracker.recordGeminiUsage({
              endpoint: usageEndpoint,
              modelId: String(attemptParams.model || ''),
              usageMetadata: null,
              latencyMs: Date.now() - startedAt,
              ok: false,
              statusCode: status,
            });
          }
          break;
        }
      }

      if (hasNextModelPass && Number(lastError?.status) === 504) {
        break;
      }
    }

    if (lastError && !isRetryableUpstreamError(lastError)) {
      break;
    }
  }

  throw lastError || new Error('AI backend request failed.');
}

// Minimal healthcheck endpoint (omits internal backend configuration details)
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    appName: 'Longclaw',
    version: '1.3.0',
    uptimeSeconds: Math.floor((Date.now() - serverStartedAt) / 1000),
  });
});

function buildUsageSnapshotForRequest(req: Request) {
  const now = Date.now();
  const keys = getConfiguredApiKeys();
  const clientIp = getClientIp(req);
  const imgUntil = imageCooldownUntilByIp.get(clientIp) || 0;
  const imageCooldownRemainingSec =
    imgUntil > now ? Math.max(1, Math.ceil((imgUntil - now) / 1000)) : 0;

  return usageTracker.getSnapshot({
    geminiConfigured: keys.length > 0,
    cloudflareConfigured: Boolean(getCloudflareImageConfig()),
    keyCooldownByModel: (modelId: string) => {
      if (keys.length === 0) return 0;
      // Only report key-level cooldown when ALL configured keys for that model are cooling down
      let minUntil = Infinity;
      for (const k of keys) {
        const until = keyModelCooldownUntil.get(cooldownKey(k, modelId)) || 0;
        if (until <= now) return 0;
        if (until < minUntil) minUntil = until;
      }
      return Number.isFinite(minUntil) ? minUntil : 0;
    },
    imageCooldownRemainingSec,
    imageCooldownIntervalSec: Math.round(IMAGE_COOLDOWN_MS / 1000),
  });
}

// Real-time API usage & quota snapshot
app.get('/api/usage', (req: Request, res: Response) => {
  res.json(buildUsageSnapshotForRequest(req));
});

// Live Server-Sent Events stream for real-time Settings usage panel updates
app.get('/api/usage/stream', (req: Request, res: Response) => {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  if (!process.env.VERCEL) {
    res.setHeader('Connection', 'keep-alive');
  }
  res.flushHeaders?.();

  let closed = false;
  res.write('retry: 3000\n\n');
  const sendSnapshot = () => {
    if (closed || res.writableEnded) return;
    try {
      res.write(`data: ${JSON.stringify(buildUsageSnapshotForRequest(req))}\n\n`);
    } catch {
      closed = true;
    }
  };

  sendSnapshot();
  const unsubscribe = usageTracker.subscribe(sendSnapshot);
  // Periodic 2s tick keeps live cooldown countdowns & 1-minute RPM windows accurate
  const ticker = setInterval(sendSnapshot, 2_000);
  // On Vercel serverless (maxDuration 60s), close cleanly at 48s so EventSource reconnects without a 504
  const maxStreamTimer = process.env.VERCEL
    ? setTimeout(() => cleanup(), 48_000)
    : null;

  const cleanup = () => {
    if (closed) return;
    closed = true;
    clearInterval(ticker);
    if (maxStreamTimer) clearTimeout(maxStreamTimer);
    unsubscribe();
    if (!res.writableEnded) {
      res.end();
    }
  };

  res.on('close', cleanup);
  req.on('close', cleanup);
});

// Reset local session usage counters (preserves live upstream cooldown/exhaustion state)
app.post('/api/usage/reset', usageResetRateLimit, (req: Request, res: Response) => {
  usageTracker.resetSessionCounters();
  res.json(buildUsageSnapshotForRequest(req));
});

// Stream Gemini Chat completion
app.post('/api/chat', chatRateLimit, async (req: Request, res: Response) => {
  const uiLang = resolveUiLang(req.body);
  try {
    const {
      messages,
      depth = 'mid',
      mode = 'chat',
      model,
      autoSwitchModel,
      nowIso,
      timeZone,
      gmailConnected = false,
      gmailContext = [],
      workspaceContext = {},
      modelMemories = [],
    } = req.body || {};
    const safeModelMemories = sanitizeIncomingModelMemories(modelMemories);

    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({
        error:
          uiLang === 'en'
            ? 'Messages must be a non-empty list.'
            : 'Mesaj listesi geçerli ve dolu olmalıdır.',
      });
    }

    const trimmedMessages = messages.slice(-60);
    const calEvents = Array.isArray(workspaceContext?.calendar) ? workspaceContext.calendar : [];
    const driveFiles = Array.isArray(workspaceContext?.drive) ? workspaceContext.drive : [];
    const docItems = Array.isArray(workspaceContext?.docs) ? workspaceContext.docs : [];
    const taskItems = Array.isArray(workspaceContext?.tasks) ? workspaceContext.tasks : [];
    const githubRepos = Array.isArray(workspaceContext?.github) ? workspaceContext.github : [];

    const hasGmailContext = Array.isArray(gmailContext) && gmailContext.length > 0;
    const hasAttachedImages = trimmedMessages.some(
      (m: any) => Array.isArray(m?.images) && m.images.length > 0
    );
    const hasWorkspaceContext =
      hasGmailContext ||
      calEvents.length > 0 ||
      driveFiles.length > 0 ||
      docItems.length > 0 ||
      taskItems.length > 0 ||
      githubRepos.length > 0;
    const resolvedInputModel = resolvePublicModel(model);
    const isAutoSelected =
      resolvedInputModel === 'longclaw-auto' || autoSwitchModel === true;
    const basePublicModel =
      resolvedInputModel === 'longclaw-auto' ? DEFAULT_PUBLIC_MODEL : resolvedInputModel;
    const routePlan = assessSilentRoutePlan({
      messages: trimmedMessages,
      depth,
      publicModel: basePublicModel,
      hasAttachedImages,
      hasWorkspaceContext,
      autoSwitchModel: isAutoSelected,
    });
    const effectivePublicModel = routePlan.routedPublicModel;
    const selectedModel = routePlan.primaryModel;

    if (getConfiguredApiKeys().length === 0) {
      return res.status(503).json({
        error:
          uiLang === 'en'
            ? 'The AI service is not configured right now. Please try again later.'
            : 'Yapay zekâ servisi şu anda yapılandırılmamış. Lütfen daha sonra tekrar dene.',
      });
    }

    let workspaceContextBlock = '';
    if (hasGmailContext) {
      const formattedEmails = gmailContext
        .slice(0, 10)
        .map((m: any, idx: number) => {
          const from = String(m?.from || '').slice(0, 160);
          const subject = String(m?.subject || '(No subject)').slice(0, 200);
          const date = String(m?.date || '').slice(0, 80);
          const status = m?.unread ? '[UNREAD] ' : '';
          const bodyText = String(m?.body || m?.snippet || '').slice(0, 1200);
          return `${idx + 1}. ${status}From: ${from}\n   Date: ${date}\n   Subject: ${subject}\n   Body: ${bodyText}`;
        })
        .join('\n\n');
      workspaceContextBlock += `Recent emails fetched with user permission from Gmail:\n${formattedEmails}\n\nBase your answer strictly on this real email data; never invent email details.`;
    }
    if (calEvents.length > 0) {
      const formattedEvents = calEvents
        .slice(0, 10)
        .map((ev: any, idx: number) => {
          const summary = String(ev?.summary || '(Untitled)').slice(0, 180);
          const start = String(ev?.start || '').slice(0, 60);
          const end = String(ev?.end || '').slice(0, 60);
          const loc = ev?.location ? ` · Location: ${String(ev.location).slice(0, 120)}` : '';
          const desc = ev?.description ? `\n   Notes: ${String(ev.description).slice(0, 300)}` : '';
          return `${idx + 1}. ${summary} (${start}${end ? ` → ${end}` : ''})${loc}${desc}`;
        })
        .join('\n');
      workspaceContextBlock += `\n\nUpcoming Google Calendar events fetched with user permission:\n${formattedEvents}`;
    }
    if (driveFiles.length > 0) {
      const formattedDrive = driveFiles
        .slice(0, 12)
        .map((f: any, idx: number) => {
          const name = String(f?.name || 'File').slice(0, 160);
          const type = String(f?.mimeType || '').slice(0, 80);
          const mod = String(f?.modifiedTime || '').slice(0, 40);
          return `${idx + 1}. ${name} (${type}, modified: ${mod})`;
        })
        .join('\n');
      workspaceContextBlock += `\n\nRecent Google Drive files fetched with user permission:\n${formattedDrive}`;
    }
    if (docItems.length > 0) {
      const formattedDocs = docItems
        .slice(0, 5)
        .map((d: any, idx: number) => {
          const name = String(d?.name || 'Document').slice(0, 160);
          const excerpt = String(d?.excerpt || d?.content || '').slice(0, 1500);
          return `${idx + 1}. ${name}${excerpt ? `\n   Content:\n   ${excerpt}` : ''}`;
        })
        .join('\n\n');
      workspaceContextBlock += `\n\nGoogle Docs fetched with user permission:\n${formattedDocs}`;
    }
    if (taskItems.length > 0) {
      const formattedTasks = taskItems
        .slice(0, 15)
        .map((tk: any, idx: number) => {
          const done = tk?.status === 'completed' ? '[DONE]' : '[OPEN]';
          const title = String(tk?.title || '').slice(0, 180);
          const due = tk?.due ? ` · Due: ${String(tk.due).slice(0, 30)}` : '';
          const notes = tk?.notes ? ` — ${String(tk.notes).slice(0, 200)}` : '';
          return `${idx + 1}. ${done} ${title}${due}${notes}`;
        })
        .join('\n');
      workspaceContextBlock += `\n\nGoogle Tasks fetched with user permission:\n${formattedTasks}`;
    }
    if (githubRepos.length > 0) {
      const formattedRepos = githubRepos
        .slice(0, 15)
        .map((r: any, idx: number) => {
          const fullName = String(r?.fullName || r?.name || 'repo').slice(0, 140);
          const vis = r?.private ? 'private' : 'public';
          const langLabel = r?.language ? ` · ${String(r.language).slice(0, 40)}` : '';
          const stars = typeof r?.stargazersCount === 'number' ? ` · ★${r.stargazersCount}` : '';
          const issues = typeof r?.openIssuesCount === 'number' ? ` · ${r.openIssuesCount} open issues` : '';
          const desc = r?.description ? `\n   ${String(r.description).slice(0, 220)}` : '';
          const url = r?.htmlUrl ? `\n   URL: ${String(r.htmlUrl).slice(0, 200)}` : '';
          return `${idx + 1}. ${fullName} (${vis}${langLabel}${stars}${issues})${desc}${url}`;
        })
        .join('\n');
      workspaceContextBlock += `\n\nGitHub repositories fetched with user permission:\n${formattedRepos}\n\nBase any repository answers strictly on this real GitHub data.`;
    }

    const safeDepthForPrompt =
      depth === 'vision' && !isUltraCodePublicModel(effectivePublicModel) ? 'deep' : depth;

    const systemPrompt = buildTrainedChatSystemPrompt({
      publicModel: effectivePublicModel,
      lang: uiLang,
      depth: safeDepthForPrompt,
      mode,
      tier: routePlan.tier,
      nowIso,
      timeZone,
      gmailConnected: Boolean(gmailConnected),
      workspaceContextBlock: workspaceContextBlock.trim(),
      modelMemories: safeModelMemories,
    });

    // Format and sanitize multimodal contents (text + inline image data) for @google/genai.
    // Enforces strictly alternating user/model roles starting with 'user' and drops synthetic client error bubbles.
    const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
    type ContentPart = { text: string } | { inlineData: { mimeType: string; data: string } };
    const rawContents: Array<{ role: 'user' | 'model'; parts: ContentPart[] }> = [];

    for (const m of trimmedMessages as Array<{
      role?: string;
      content?: string;
      images?: Array<{ mimeType?: string; dataUrl?: string }>;
    }>) {
      const role: 'user' | 'model' = m?.role === 'assistant' || m?.role === 'model' ? 'model' : 'user';
      const parts: ContentPart[] = [];

      if (Array.isArray(m?.images) && m.images.length > 0) {
        for (const img of m.images.slice(0, 4)) {
          const raw = typeof img === 'string' ? img : String(img?.dataUrl || '');
          const match = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=]+)$/);
          if (match) {
            const mimeType = match[1].toLowerCase();
            const data = match[2];
            if (ALLOWED_IMAGE_MIMES.has(mimeType) && data.length > 32) {
              parts.push({ inlineData: { mimeType, data } });
            }
          }
        }
      }

      const textContent = String(m?.content || '').trim().slice(0, 32_000);
      // Skip synthetic error bubbles from prior failed requests so they never pollute multi-turn context
      if (
        role === 'model' &&
        parts.length === 0 &&
        /^(?:⚠️|\[?(?:Hata|Error)\]?:|I couldn['’]t respond right now:|Şu an yanıt veremedim:)/i.test(
          textContent
        )
      ) {
        continue;
      }

      if (textContent) {
        parts.push({ text: textContent });
      } else if (parts.length > 0) {
        parts.push({
          text:
            uiLang === 'en'
              ? 'Please examine this image and help me with it.'
              : 'Lütfen bu görseli incele ve açıkla.',
        });
      } else {
        continue;
      }

      rawContents.push({ role, parts });
    }

    // Strip any leading model turns and merge adjacent same-role turns so Gemini never rejects role ordering
    const contents: Array<{ role: 'user' | 'model'; parts: ContentPart[] }> = [];
    for (const item of rawContents) {
      if (contents.length === 0 && item.role === 'model') {
        continue;
      }
      const prev = contents[contents.length - 1];
      if (prev && prev.role === item.role) {
        prev.parts = [...prev.parts, ...item.parts];
      } else {
        contents.push({ role: item.role, parts: [...item.parts] });
      }
    }

    if (contents.length === 0) {
      return res.status(400).json({
        error:
          uiLang === 'en'
            ? 'Please enter a message before sending.'
            : 'Göndermeden önce bir mesaj yaz.',
      });
    }

    // Silently apply model-appropriate thinking effort for the routed tier
    const effort = resolveThinkingForModel(
      selectedModel,
      routePlan.tier,
      routePlan.includeThoughts,
      effectivePublicModel
    );

    const enableAutoWebSearch = routePlan.needsWebSearch;

    const config: any = {
      systemInstruction: systemPrompt,
      ...(enableAutoWebSearch
        ? {
            tools: [{ functionDeclarations: [SEARCH_WEB_DECLARATION] }],
          }
        : {}),
      ...(effort
        ? {
            thinkingConfig: {
              thinkingLevel: effort.level,
              includeThoughts: effort.includeThoughts,
            },
          }
        : {}),
    };

    let clientClosed = false;
    // Listen on `res` close (NOT `req` close, which fires on Node 18+/22+ right after POST body read completes!)
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    // Flush NDJSON streaming headers + meta + 8s heartbeat IMMEDIATELY before upstream Gemini calls
    // so reverse proxies (Cloud Run, browsers) never drop long thinking or failover turns for idle silence.
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('X-Accel-Buffering', 'no');
    if (!process.env.VERCEL) {
      res.setHeader('Connection', 'keep-alive');
    }
    res.flushHeaders?.();

    res.write(
      JSON.stringify({
        t: 'meta',
        model: effectivePublicModel,
        tier: routePlan.tier,
        autoSwitched: routePlan.autoSwitched,
      }) + '\n'
    );

    // Lightweight keep-alive heartbeat prevents idle proxy drops during long deep-thinking, failover, or search intervals
    const heartbeatTimer = setInterval(() => {
      if (!clientClosed && !res.writableEnded) {
        try {
          res.write(JSON.stringify({ t: 'hb' }) + '\n');
        } catch {}
      }
    }, 8_000);

    let emittedAnyAnswerText = false;
    let emittedAnswerText = '';
    let activeTurnUsage: UsageMetadataLike | null = null;
    const pendingSearchCalls: Array<{
      id?: string;
      name: string;
      query: string;
      topic?: 'general' | 'news' | 'weather' | 'finance';
    }> = [];

    const writeChunk = (chunk: any, captureToolCalls: boolean) => {
      if (chunk?.usageMetadata) {
        activeTurnUsage = chunk.usageMetadata;
      }
      if (clientClosed || res.writableEnded) return;
      const candidate = chunk?.candidates?.[0];
      const parts = candidate?.content?.parts || [];
      let emittedFromParts = false;

      for (const part of parts) {
        if (captureToolCalls) {
          if (part?.functionCall?.name === 'search_web') {
            const rawQuery = String(part.functionCall.args?.query || '').trim();
            const rawTopic = String(part.functionCall.args?.topic || 'general').toLowerCase();
            const topic: 'general' | 'news' | 'weather' | 'finance' =
              rawTopic === 'news' || rawTopic === 'weather' || rawTopic === 'finance'
                ? rawTopic
                : 'general';
            if (rawQuery) {
              pendingSearchCalls.push({
                ...(part.functionCall.id ? { id: String(part.functionCall.id) } : {}),
                name: 'search_web',
                query: rawQuery,
                topic,
              });
            }
            continue;
          }
        }
        if (!part?.text) continue;
        if ((part as any).thought) {
          res.write(JSON.stringify({ t: 'th', x: part.text }) + '\n');
        } else {
          emittedFromParts = true;
          emittedAnyAnswerText = true;
          emittedAnswerText += part.text;
          res.write(JSON.stringify({ t: 'tx', x: part.text }) + '\n');
        }
      }

      // Fallback if chunk.text is populated outside parts (only when not a tool-call chunk)
      if (!emittedFromParts && pendingSearchCalls.length === 0 && chunk?.text) {
        emittedAnyAnswerText = true;
        emittedAnswerText += chunk.text;
        res.write(JSON.stringify({ t: 'tx', x: chunk.text }) + '\n');
      }
    };

    let activeIterator: AsyncIterator<any> | null = null;

    // Seamless continuation helper: if an upstream stream drops mid-answer (e.g. 503 after 15k chars of code),
    // finish the remaining tail cleanly on the fast reliable model without discarding already-streamed output.
    const continueInterruptedStream = async (sysInstruction: string) => {
      if (clientClosed || res.writableEnded || !emittedAnswerText.trim()) return;
      const tailExcerpt = emittedAnswerText.slice(-6_000);
      const continuationContents: Array<{ role: 'user' | 'model'; parts: ContentPart[] }> = [
        ...contents,
        { role: 'model', parts: [{ text: tailExcerpt }] },
        {
          role: 'user',
          parts: [
            {
              text:
                uiLang === 'en'
                  ? 'Continue immediately from the exact character where your previous response stopped. Do not repeat any text already written, and close any open code blocks or tags cleanly. If the response was already complete, return nothing.'
                  : 'Önceki yanıtın tam olarak kaldığı karakterden itibaren devam et. Daha önce yazılan hiçbir şeyi tekrar etme; açık kalan kod bloklarını veya etiketleri düzgünce kapat. Yanıt zaten tamamlandıysa hiçbir şey yazma.',
            },
          ],
        },
      ];
      try {
        const contPlan: SilentRoutePlan = {
          tier: 'instant',
          primaryModel: FAST_LITE_MODEL,
          fallbackModels: [FALLBACK_UNPAID_MODEL],
          includeThoughts: false,
          routedPublicModel: effectivePublicModel,
          autoSwitched: routePlan.autoSwitched,
          needsWebSearch: false,
        };
        const contStream = await generateStreamWithFailover(
          {
            model: FAST_LITE_MODEL,
            contents: continuationContents,
            config: { systemInstruction: sysInstruction },
          },
          contPlan
        );
        activeIterator = contStream.iterator;
        for (const cChunk of contStream.initialChunks) {
          if (clientClosed || res.writableEnded) break;
          writeChunk(cChunk, false);
        }
        while (!clientClosed && !res.writableEnded) {
          const cNext = await withTimeout(
            contStream.iterator.next(),
            30_000,
            `Stream continuation (${contStream.model})`
          );
          if (cNext.done || clientClosed || res.writableEnded) break;
          if (cNext.value) writeChunk(cNext.value, false);
        }
      } catch (contErr: any) {
        console.log('[Longclaw] Mid-stream continuation skipped:', sanitizeForLog(contErr));
      }
    };

    try {
      const turn1StartedAt = Date.now();
      const {
        iterator,
        initialChunks,
        model: turn1ResolvedModel,
      } = await generateStreamWithFailover(
        {
          model: selectedModel,
          contents,
          config,
        },
        routePlan
      );
      activeIterator = iterator;

      let turn1MidStreamError: any = null;
      try {
        for (const initialChunk of initialChunks) {
          if (clientClosed || res.writableEnded) break;
          writeChunk(initialChunk, true);
        }

        while (!clientClosed && !res.writableEnded) {
          const next = await withTimeout(
            iterator.next(),
            45_000,
            `Stream chunk (${turn1ResolvedModel})`
          );
          if (next.done || clientClosed || res.writableEnded) {
            break;
          }
          if (next.value) writeChunk(next.value, true);
        }
      } catch (streamErr: any) {
        turn1MidStreamError = streamErr;
        console.log(
          `[Longclaw] Turn 1 stream interrupted on ${turn1ResolvedModel} (emitted=${emittedAnswerText.length}): ${sanitizeForLog(streamErr)}`
        );
        const primaryKey = getConfiguredApiKeys()[0];
        if (primaryKey) {
          markKeyFailure(primaryKey, turn1ResolvedModel, streamErr);
        }
      }

      usageTracker.recordGeminiUsage({
        endpoint: 'chat',
        modelId: turn1ResolvedModel,
        publicModel: effectivePublicModel,
        usageMetadata: activeTurnUsage,
        latencyMs: Date.now() - turn1StartedAt,
        ok: !turn1MidStreamError,
        statusCode: turn1MidStreamError ? Number(turn1MidStreamError?.status || 503) : 200,
      });
      activeTurnUsage = null;

      // If Turn 1 dropped mid-stream AFTER already streaming answer text, seamlessly continue on fast model
      if (turn1MidStreamError && emittedAnyAnswerText && !clientClosed && !res.writableEnded) {
        pendingSearchCalls.length = 0;
        await continueInterruptedStream(systemPrompt);
      }

      // Autonomous Multi-Round Web Search (up to 2 rounds, up to 5 parallel queries per round):
      // Fetches live results, emits verified source links, allows a follow-up verification search if needed,
      // and streams a fast, strictly grounded reply that overrides stale pre-training memory.
      if (!clientClosed && !res.writableEnded && pendingSearchCalls.length > 0 && !turn1MidStreamError) {
        const allSearchResponses: WebSearchResponse[] = [];
        const allExecutedQueries = new Set<string>();
        const seenUrls = new Set<string>();
        const uiSources: Array<{ url: string; title: string }> = [];
        const MAX_SEARCH_ROUNDS = 2;

        const runGroundedSynthesisTurn = async (
          targetModel: string,
          targetPlan: SilentRoutePlan,
          targetConfig: any,
          allowFollowUpSearch: boolean
        ) => {
          const turnStartedAt = Date.now();
          activeTurnUsage = null;
          const turnStream = await generateStreamWithFailover(
            {
              model: targetModel,
              contents,
              config: targetConfig,
            },
            targetPlan
          );

          activeIterator = turnStream.iterator;

          let turnErr: any = null;
          try {
            for (const chunkN of turnStream.initialChunks) {
              if (clientClosed || res.writableEnded) break;
              writeChunk(chunkN, allowFollowUpSearch);
            }

            while (!clientClosed && !res.writableEnded) {
              const nextN = await withTimeout(
                turnStream.iterator.next(),
                35_000,
                `Stream chunk grounded (${turnStream.model})`
              );
              if (nextN.done || clientClosed || res.writableEnded) {
                break;
              }
              if (nextN.value) writeChunk(nextN.value, allowFollowUpSearch);
            }
          } catch (errN: any) {
            turnErr = errN;
            console.log(
              `[Longclaw] Grounded stream interrupted on ${turnStream.model} (emitted=${emittedAnswerText.length}): ${sanitizeForLog(errN)}`
            );
          }

          usageTracker.recordGeminiUsage({
            endpoint: 'chat',
            modelId: turnStream.model,
            publicModel: effectivePublicModel,
            usageMetadata: activeTurnUsage,
            latencyMs: Date.now() - turnStartedAt,
            ok: !turnErr,
            statusCode: turnErr ? Number(turnErr?.status || 503) : 200,
          });
          activeTurnUsage = null;

          if (turnErr && emittedAnyAnswerText && !clientClosed && !res.writableEnded) {
            await continueInterruptedStream(String(targetConfig?.systemInstruction || systemPrompt));
          }
        };

        let lastGroundedInstruction = systemPrompt;

        for (let round = 1; round <= MAX_SEARCH_ROUNDS; round++) {
          if (clientClosed || res.writableEnded || pendingSearchCalls.length === 0) break;

          const roundCalls = pendingSearchCalls
            .splice(0, pendingSearchCalls.length)
            .filter((c) => {
              const key = c.query.trim().toLowerCase();
              if (!key || allExecutedQueries.has(key)) return false;
              allExecutedQueries.add(key);
              return true;
            })
            .slice(0, 5);

          if (roundCalls.length === 0) break;

          const roundQueries = roundCalls.map((c) => c.query);
          // Notify UI immediately so it shows live "Searching the web…" feedback for each round
          res.write(JSON.stringify({ t: 'ws', q: roundQueries }) + '\n');

          const roundResponses: WebSearchResponse[] = await Promise.all(
            roundCalls.map((call) =>
              executeLiveWebSearch(call.query, {
                lang: uiLang,
                topic: call.topic,
              }).catch(() => ({ query: call.query, results: [] }))
            )
          );

          allSearchResponses.push(...roundResponses);

          for (const sr of roundResponses) {
            for (const item of sr.results) {
              const norm = item.url.replace(/#.*$/, '').replace(/\/+$/, '').toLowerCase();
              if (seenUrls.has(norm)) continue;
              seenUrls.add(norm);
              uiSources.push({ url: item.url, title: item.title });
              if (uiSources.length >= 12) break;
            }
            if (uiSources.length >= 12) break;
          }

          if (!clientClosed && !res.writableEnded) {
            res.write(
              JSON.stringify({
                t: 'src',
                sources: uiSources,
                searches: Array.from(allExecutedQueries),
              }) + '\n'
            );
          }

          const groundedBlock = allSearchResponses
            .map((sr) => {
              const lines = sr.results
                .map(
                  (r, i) =>
                    `${i + 1}. ${r.title} (${r.url})${r.publishedAt ? ` [${r.publishedAt}]` : ''}\n   ${r.snippet}`
                )
                .join('\n');
              return `Web search query: "${sr.query}"${sr.liveSummary ? `\nLive verified data: ${sr.liveSummary}` : ''}\n${lines || 'No results returned.'}`;
            })
            .join('\n\n');

          const canFollowUp = round < MAX_SEARCH_ROUNDS;
          const groundingDirective = canFollowUp
            ? 'LIVE WEB SEARCH RESULTS (fetched right now — PRIMARY SOURCE OF TRUTH):\n' +
              'HARD ANTI-HALLUCINATION RULES:\n' +
              '(1) Base EVERY number, name, price, wage, score, role, version, and date STRICTLY on the live results below — NEVER substitute or blend an older year\'s figure from pre-training memory (e.g., never give a 2024/2025 number when asked about 2026!).\n' +
              '(2) If the exact requested fact/figure IS clearly stated in the live results below, answer immediately, accurately, and concisely in the user\'s language without calling search_web again.\n' +
              '(3) If the exact requested number/name/date is NOT explicitly stated in the snippets below (e.g. only general news headlines appeared), DO NOT GUESS from memory — call `search_web` one more time with a sharper factual query (e.g. adding exact keywords like "net", "brüt", "official", "tablo", or English equivalent).\n' +
              '(4) Never fabricate unverified details.'
            : 'LIVE WEB SEARCH RESULTS (final verification round — PRIMARY SOURCE OF TRUTH — do NOT call tools again):\n' +
              'HARD ANTI-HALLUCINATION RULES:\n' +
              '(1) Synthesize the answer directly and accurately in the user\'s language STRICTLY from the live verified results below.\n' +
              '(2) FORBIDDEN: Never pull an outdated figure/person/date from pre-training memory to fill gaps or override live results.\n' +
              '(3) If a specific number or detail is still NOT explicitly confirmed in any of the live sources below, clearly tell the user what the live sources confirm and honestly note that the exact missing figure could not be verified — NEVER invent or guess.';

          lastGroundedInstruction = `${systemPrompt}\n\n${groundingDirective}\n\n${groundedBlock}`;

          // Keep grounded synthesis fast & accurate: cap thinking at MEDIUM for 1.3 Ultra / UltraCode 1.1 and LOW for others
          // so answers stream in ~2-4s without hanging or timing out after web search completes.
          const groundedTier: EffortTier =
            effectivePublicModel === 'longclaw-clawing-1.3-ultra' ||
            effectivePublicModel === 'longclaw-ultracode-1.1'
              ? 'balanced'
              : 'light';
          const turn2Fallbacks = FALLBACK_MODEL_CHAIN.filter((m) => m !== turn1ResolvedModel);
          const turn2RoutePlan: SilentRoutePlan = {
            ...routePlan,
            tier: groundedTier,
            primaryModel: turn1ResolvedModel,
            fallbackModels: turn2Fallbacks,
            includeThoughts: false,
          };
          const turn2ThinkingLevel =
            turn1ResolvedModel.includes('flash-lite')
              ? null
              : effectivePublicModel === 'longclaw-clawing-1.3-ultra' ||
                  effectivePublicModel === 'longclaw-ultracode-1.1'
                ? ThinkingLevel.MEDIUM
                : ThinkingLevel.LOW;
          const turn2Config: any = {
            systemInstruction: lastGroundedInstruction,
            ...(canFollowUp
              ? {
                  tools: [{ functionDeclarations: [SEARCH_WEB_DECLARATION] }],
                }
              : {}),
            ...(turn2ThinkingLevel
              ? {
                  thinkingConfig: {
                    thinkingLevel: turn2ThinkingLevel,
                    includeThoughts: false,
                  },
                }
              : {}),
          };

          await runGroundedSynthesisTurn(turn1ResolvedModel, turn2RoutePlan, turn2Config, canFollowUp);

          // If the model already streamed the grounded answer (no follow-up search requested), we're done!
          if (emittedAnyAnswerText || pendingSearchCalls.length === 0) {
            break;
          }
        }

        // Safety net: if grounded synthesis emitted 0 answer tokens, recover immediately on fast model with all live facts
        if (!clientClosed && !res.writableEnded && !emittedAnyAnswerText) {
          const recoveryPlan: SilentRoutePlan = {
            tier: 'instant',
            primaryModel: FAST_LITE_MODEL,
            fallbackModels: [FALLBACK_UNPAID_MODEL],
            includeThoughts: false,
            routedPublicModel: effectivePublicModel,
            autoSwitched: routePlan.autoSwitched,
            needsWebSearch: false,
          };
          await runGroundedSynthesisTurn(
            FAST_LITE_MODEL,
            recoveryPlan,
            {
              systemInstruction: lastGroundedInstruction,
            },
            false
          );
        }
      } else if (!clientClosed && !res.writableEnded && !emittedAnyAnswerText) {
        // Turn 1 safety net: if a thinking model produced thoughts/metadata with 0 answer tokens OR dropped mid-thinking (e.g. 503),
        // recover seamlessly using fast-lite (or stepped-down hydrogen) inside the exact same stream!
        const recoveryStartedAt = Date.now();
        activeTurnUsage = null;
        const recoveryPrimary =
          turn1MidStreamError && turn1ResolvedModel === FALLBACK_UNPAID_MODEL
            ? FAST_LITE_MODEL
            : FALLBACK_UNPAID_MODEL;
        const recoverySecondary =
          recoveryPrimary === FAST_LITE_MODEL ? FALLBACK_UNPAID_MODEL : FAST_LITE_MODEL;
        const recoveryPlan: SilentRoutePlan = {
          tier: recoveryPrimary === FAST_LITE_MODEL ? 'instant' : 'light',
          primaryModel: recoveryPrimary,
          fallbackModels: [recoverySecondary],
          includeThoughts: false,
          routedPublicModel: effectivePublicModel,
          autoSwitched: routePlan.autoSwitched,
          needsWebSearch: false,
        };
        const recoveryConfig: any = {
          systemInstruction: systemPrompt,
          ...(recoveryPrimary === FALLBACK_UNPAID_MODEL
            ? {
                thinkingConfig: {
                  thinkingLevel: ThinkingLevel.LOW,
                  includeThoughts: false,
                },
              }
            : {}),
        };
        const recoveryStream = await generateStreamWithFailover(
          {
            model: recoveryPrimary,
            contents,
            config: recoveryConfig,
          },
          recoveryPlan
        );
        activeIterator = recoveryStream.iterator;
        let recoveryErr: any = null;
        try {
          for (const rChunk of recoveryStream.initialChunks) {
            if (clientClosed || res.writableEnded) break;
            writeChunk(rChunk, false);
          }
          while (!clientClosed && !res.writableEnded) {
            const rNext = await withTimeout(
              recoveryStream.iterator.next(),
              35_000,
              `Stream recovery (${recoveryStream.model})`
            );
            if (rNext.done || clientClosed || res.writableEnded) break;
            if (rNext.value) writeChunk(rNext.value, false);
          }
        } catch (rErr: any) {
          recoveryErr = rErr;
          console.log(
            `[Longclaw] Recovery stream interrupted on ${recoveryStream.model}: ${sanitizeForLog(rErr)}`
          );
          if (emittedAnyAnswerText && !clientClosed && !res.writableEnded) {
            await continueInterruptedStream(systemPrompt);
          }
        }
        usageTracker.recordGeminiUsage({
          endpoint: 'chat',
          modelId: recoveryStream.model,
          publicModel: effectivePublicModel,
          usageMetadata: activeTurnUsage,
          latencyMs: Date.now() - recoveryStartedAt,
          ok: !recoveryErr,
          statusCode: recoveryErr ? Number(recoveryErr?.status || 503) : 200,
        });
        activeTurnUsage = null;
      }

      if (!clientClosed && !res.writableEnded && !emittedAnyAnswerText) {
        res.write(
          JSON.stringify({
            t: 'err',
            x:
              uiLang === 'en'
                ? 'The model returned an empty reply. Please try sending your message again.'
                : 'Model boş bir yanıt döndürdü. Lütfen mesajını tekrar gönder.',
          }) + '\n'
        );
      }
    } finally {
      clearInterval(heartbeatTimer);
    }

    if (clientClosed) {
      await activeIterator?.return?.(undefined).catch(() => {});
    }

    if (!res.writableEnded) {
      res.end();
    }
  } catch (err: any) {
    console.error('Gemini Chat error:', sanitizeForLog(err));
    const formatted = formatGeminiError(err, uiLang);
    if (res.writableEnded) return;
    if (res.headersSent) {
      res.write(JSON.stringify({ t: 'err', x: formatted.message }) + '\n');
      res.end();
    } else {
      res.status(formatted.status).json({ error: formatted.message });
    }
  }
});

function buildLocalFallbackTitle(raw: string, fallbackDefault: string, uiLang: 'en' | 'tr' = 'en'): string {
  let cleaned = String(raw || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^["'“”’.\s]+|["'“”’.\s]+$/g, '')
    .replace(
      /^(?:(?:hey|hi|hello|please|can you|could you|would you|help me|i want to|i need to|merhaba|selam|lütfen|bana)\s+)+/iu,
      ''
    )
    .replace(/[?!.:;,]+$/g, '')
    .trim();
  if (!cleaned) {
    cleaned = String(raw || '')
      .replace(/\s+/g, ' ')
      .replace(/^["'“”’.\s]+|["'“”’.\s]+$/g, '')
      .trim();
  }
  if (!cleaned) return fallbackDefault;

  // Locale-aware first-letter capitalization so sidebar titles always look crisp
  const firstChar = cleaned.charAt(0);
  const capitalized =
    (uiLang === 'tr' ? firstChar.toLocaleUpperCase('tr-TR') : firstChar.toUpperCase()) +
    cleaned.slice(1);

  if (capitalized.length <= 40) return capitalized;
  const sliced = capitalized.slice(0, 40);
  const lastSpace = sliced.lastIndexOf(' ');
  return (lastSpace > 16 ? sliced.slice(0, lastSpace) : sliced).replace(/[,:;-]+$/g, '').trim();
}

// Auto-title chat endpoint (zero-API instant local title generation to preserve API key quota)
app.post('/api/name-chat', titleRateLimit, (req: Request, res: Response) => {
  const uiLang = resolveUiLang(req.body);
  const fallbackDefault = uiLang === 'en' ? 'New chat' : 'Yeni sohbet';
  const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const resolvedUserMessage = String(
    req.body?.userMessage ??
      rawMessages.find((m: any) => m?.role !== 'assistant')?.content ??
      ''
  ).trim();
  const localTitle = buildLocalFallbackTitle(resolvedUserMessage, fallbackDefault, uiLang);
  return res.json({ title: localTitle });
});

const serverImageCache = new Map<string, { buffer: Buffer; contentType: string }>();

function cacheServerImage(url: string, data: { buffer: Buffer; contentType: string }) {
  serverImageCache.set(url, data);
  if (serverImageCache.size > 40) {
    const oldest = serverImageCache.keys().next().value;
    if (oldest) serverImageCache.delete(oldest);
  }
}

const MAX_PROXY_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB cap

function isAllowedPollinationsUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'image.pollinations.ai' &&
      !parsed.port &&
      !parsed.username &&
      !parsed.password &&
      parsed.pathname.startsWith('/prompt/') &&
      !parsed.pathname.includes('..')
    ) {
      return parsed;
    }
  } catch {}
  return null;
}

class PollinationsRateLimitError extends Error {
  retryAfterSeconds: number;
  constructor(message: string, retryAfterSeconds: number) {
    super(message);
    this.name = 'PollinationsRateLimitError';
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

async function fetchPollinationsImage(
  imageUrl: string,
  timeoutMs = 35_000
): Promise<{ buffer: Buffer; contentType: string }> {
  const validatedInitial = isAllowedPollinationsUrl(imageUrl);
  if (!validatedInitial) {
    throw new Error('Disallowed image URL');
  }

  const normalizedInitial = validatedInitial.toString();
  const cached = serverImageCache.get(normalizedInitial);
  if (cached) return cached;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let currentUrl = normalizedInitial;
    let res: globalThis.Response | null = null;

    // Manually validate every redirect hop against the strict host allowlist (blocks redirect SSRF)
    for (let hop = 0; hop < 3; hop++) {
      res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          Accept: 'image/jpeg,image/png,image/webp,image/*',
        },
      });
      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location');
        if (!location) {
          throw new Error('Image service redirect missing target.');
        }
        const nextResolved = new URL(location, currentUrl).toString();
        const validatedNext = isAllowedPollinationsUrl(nextResolved);
        if (!validatedNext) {
          throw new Error('Blocked disallowed image redirect target.');
        }
        currentUrl = validatedNext.toString();
        continue;
      }
      break;
    }

    if (!res) {
      throw new Error('Image service returned no response.');
    }
    if (res.status === 402 || res.status === 429) {
      const headerRetryRaw = res.headers.get('retry-after');
      let retryAfterSeconds = 0;
      if (headerRetryRaw) {
        const asNum = Number(headerRetryRaw);
        if (Number.isFinite(asNum) && asNum > 0) {
          retryAfterSeconds = Math.ceil(asNum);
        } else {
          const asDate = Date.parse(headerRetryRaw);
          if (Number.isFinite(asDate)) {
            retryAfterSeconds = Math.max(1, Math.ceil((asDate - Date.now()) / 1000));
          }
        }
      }
      if (!retryAfterSeconds) {
        const bodyText = await res.text().catch(() => '');
        const retryMatch = bodyText.match(/retry\s+after\s+(\d+)\s*s/i);
        retryAfterSeconds = retryMatch ? Math.max(1, Number(retryMatch[1])) : 12;
      }
      throw new PollinationsRateLimitError(
        `Rate limit reached; retry after ${retryAfterSeconds}s`,
        retryAfterSeconds
      );
    }
    if (!res.ok) {
      throw new Error(`Image service returned HTTP ${res.status}`);
    }
    const contentType = (res.headers.get('content-type') || 'image/jpeg').split(';')[0].trim();
    if (!contentType.startsWith('image/')) {
      throw new Error(`Unexpected response type from image service: ${contentType}`);
    }
    const declaredLength = Number(res.headers.get('content-length') || 0);
    if (declaredLength > MAX_PROXY_IMAGE_BYTES) {
      throw new Error('Generated image exceeded maximum allowed size.');
    }
    const arrayBuffer = await res.arrayBuffer();
    if (arrayBuffer.byteLength > MAX_PROXY_IMAGE_BYTES) {
      throw new Error('Generated image exceeded maximum allowed size.');
    }
    const buffer = Buffer.from(arrayBuffer);
    if (buffer.length < 1024) {
      throw new Error('Generated image payload was unexpectedly small.');
    }
    const result = { buffer, contentType };
    cacheServerImage(normalizedInitial, result);
    return result;
  } finally {
    clearTimeout(timer);
  }
}

// Same-origin proxy strictly limited to Pollinations generated image URLs (with in-memory LRU cache)
app.get('/api/image-proxy', proxyRateLimit, async (req: Request, res: Response) => {
  const rawUrl = String(req.query.url || '').trim();
  const parsed = isAllowedPollinationsUrl(rawUrl);
  if (!parsed) {
    return res.status(400).json({ error: 'Invalid image URL' });
  }
  try {
    const { buffer, contentType } = await fetchPollinationsImage(parsed.toString(), 35_000);
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(buffer);
  } catch (err: any) {
    console.error('Image proxy error:', sanitizeForLog(err));
    return res.status(err instanceof PollinationsRateLimitError ? 429 : 502).json({
      error: 'Could not load generated image.',
    });
  }
});

const ALLOWED_CLOUDFLARE_IMAGE_MODELS = new Set([
  '@cf/black-forest-labs/flux-1-schnell',
  '@cf/black-forest-labs/flux-2-dev',
  '@cf/bytedance/stable-diffusion-xl-lightning',
  '@cf/stabilityai/stable-diffusion-xl-base-1.0',
  '@cf/lykon/dreamshaper-8-lcm',
]);

const DEFAULT_CLOUDFLARE_IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';
const IMAGE_COOLDOWN_MS = 30_000;
const imageCooldownUntilByIp = new Map<string, number>();

function stripWrappingQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function extractCloudflareAccountId(raw: string): string {
  const cleaned = stripWrappingQuotes(raw);
  if (!cleaned) return '';
  if (/^[a-f0-9]{16,64}$/i.test(cleaned)) {
    return cleaned;
  }
  // Recover standard 32-char hex Cloudflare Account ID if pasted with surrounding label, URL, or whitespace
  const hexMatch = cleaned.match(/(?:^|[^a-f0-9])([a-f0-9]{32})(?:$|[^a-f0-9])/i);
  return hexMatch ? hexMatch[1] : '';
}

function getCloudflareImageConfig(): {
  accountId: string;
  apiToken: string;
  model: string;
} | null {
  const accountId = extractCloudflareAccountId(process.env.CLOUDFLARE_ACCOUNT_ID || '');
  const apiToken = stripWrappingQuotes(process.env.CLOUDFLARE_API_TOKEN || '')
    .replace(/^Bearer\s+/i, '')
    .trim();
  if (!accountId || !apiToken) return null;

  const requestedModel = stripWrappingQuotes(process.env.CLOUDFLARE_IMAGE_MODEL || '');
  const model = ALLOWED_CLOUDFLARE_IMAGE_MODELS.has(requestedModel)
    ? requestedModel
    : DEFAULT_CLOUDFLARE_IMAGE_MODEL;

  return { accountId, apiToken, model };
}

interface ReferenceImageInput {
  buffer: Buffer;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  base64: string;
}

const MAX_REFERENCE_IMAGES = 4;
const MAX_SINGLE_REFERENCE_IMAGE_BYTES = 2 * 1024 * 1024; // 2 MB per image
const MAX_TOTAL_REFERENCE_IMAGE_BYTES = 6 * 1024 * 1024; // 6 MB total

function parseReferenceImages(raw: unknown): ReferenceImageInput[] {
  if (!Array.isArray(raw) || raw.length === 0) return [];
  const results: ReferenceImageInput[] = [];
  let totalBytes = 0;

  for (const item of raw.slice(0, MAX_REFERENCE_IMAGES)) {
    if (typeof item !== 'string') continue;
    const match = item
      .trim()
      .match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
    if (!match) continue;

    const rawMime = match[1].toLowerCase();
    const mimeType: 'image/jpeg' | 'image/png' | 'image/webp' =
      rawMime === 'image/png'
        ? 'image/png'
        : rawMime === 'image/webp'
          ? 'image/webp'
          : 'image/jpeg';
    const cleanBase64 = match[2].replace(/\s+/g, '');
    if (!cleanBase64 || cleanBase64.length > Math.ceil((MAX_SINGLE_REFERENCE_IMAGE_BYTES * 4) / 3) + 16) {
      continue;
    }

    const buffer = Buffer.from(cleanBase64, 'base64');
    if (buffer.length < 128 || buffer.length > MAX_SINGLE_REFERENCE_IMAGE_BYTES) {
      continue;
    }
    if (totalBytes + buffer.length > MAX_TOTAL_REFERENCE_IMAGE_BYTES) {
      break;
    }
    totalBytes += buffer.length;
    results.push({ buffer, mimeType, base64: cleanBase64 });
  }

  return results;
}

async function callCloudflareImageModel(options: {
  accountId: string;
  apiToken: string;
  model: string;
  prompt: string;
  width: number;
  height: number;
  timeoutMs: number;
  inputImages?: ReferenceImageInput[];
}): Promise<{ buffer: Buffer; contentType: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Math.max(3_000, options.timeoutMs));
  try {
    const endpoint = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(options.accountId)}/ai/run/${options.model}`;
    const isFlux2Multipart = options.model.startsWith('@cf/black-forest-labs/flux-2');
    const isFlux1 = options.model.startsWith('@cf/black-forest-labs/flux-1');
    const hasInputImages = Array.isArray(options.inputImages) && options.inputImages.length > 0;

    let res: globalThis.Response;
    if (isFlux2Multipart) {
      // @cf/black-forest-labs/flux-2-dev requires multipart/form-data for both text-to-image and image-to-image editing
      const form = new FormData();
      form.append('prompt', options.prompt.slice(0, 2000));
      form.append('width', String(options.width));
      form.append('height', String(options.height));
      form.append('steps', hasInputImages ? '14' : '10');

      if (hasInputImages) {
        options.inputImages!.slice(0, MAX_REFERENCE_IMAGES).forEach((img, idx) => {
          const ext = img.mimeType === 'image/png' ? 'png' : img.mimeType === 'image/webp' ? 'webp' : 'jpg';
          const blob = new Blob([new Uint8Array(img.buffer)], { type: img.mimeType });
          form.append(`input_image_${idx}`, blob, `input_image_${idx}.${ext}`);
        });
      }

      res = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${options.apiToken}`,
          Accept: 'application/json, image/png, image/jpeg, image/webp',
        },
        body: form,
      });
    } else {
      const bodyPayload: Record<string, unknown> = isFlux1
        ? {
            prompt: options.prompt.slice(0, 2000),
            steps: 4,
          }
        : {
            prompt: options.prompt.slice(0, 2000),
            width: options.width,
            height: options.height,
          };

      res = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${options.apiToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json, image/png, image/jpeg, image/webp',
        },
        body: JSON.stringify(bodyPayload),
      });
    }

    if (!res.ok) {
      const errSnippet = (await res.text().catch(() => '')).slice(0, 240);
      const err: any = new Error(
        `Cloudflare Workers AI (${options.model}) returned HTTP ${res.status}: ${errSnippet}`
      );
      err.status = res.status;
      throw err;
    }

    const rawContentType = (res.headers.get('content-type') || '')
      .split(';')[0]
      .trim()
      .toLowerCase();

    if (rawContentType.startsWith('image/')) {
      const declaredLength = Number(res.headers.get('content-length') || 0);
      if (declaredLength > MAX_PROXY_IMAGE_BYTES) {
        throw new Error('Cloudflare image exceeded maximum allowed size.');
      }
      const arr = await res.arrayBuffer();
      if (arr.byteLength > MAX_PROXY_IMAGE_BYTES) {
        throw new Error('Cloudflare image exceeded maximum allowed size.');
      }
      const buffer = Buffer.from(arr);
      if (buffer.length < 1024) {
        throw new Error('Cloudflare returned an unexpectedly small image.');
      }
      return { buffer, contentType: rawContentType };
    }

    // FLUX models return JSON: { result: { image: "<base64>" }, success: true } (or top-level { image: "<base64>" })
    const json = (await res.json()) as {
      success?: boolean;
      image?: string;
      result?: { image?: string };
      errors?: Array<{ message?: string }>;
    };
    const rawImage =
      typeof json?.result?.image === 'string'
        ? json.result.image.trim()
        : typeof json?.image === 'string'
          ? json.image.trim()
          : '';
    const b64 = rawImage.replace(/^data:image\/[a-zA-Z0-9.+-]+;base64,/i, '').trim();
    if (!b64) {
      const msg = json?.errors?.[0]?.message || 'Cloudflare response did not contain image data.';
      throw new Error(msg);
    }

    const buffer = Buffer.from(b64, 'base64');
    if (buffer.length < 1024 || buffer.length > MAX_PROXY_IMAGE_BYTES) {
      throw new Error('Cloudflare base64 image payload size out of bounds.');
    }

    // Detect JPEG vs PNG vs WebP magic bytes cleanly
    const isPng =
      buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    const isWebp =
      buffer[0] === 0x52 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x46 &&
      buffer[8] === 0x57 &&
      buffer[9] === 0x45;
    const contentType = isPng ? 'image/png' : isWebp ? 'image/webp' : 'image/jpeg';

    return { buffer, contentType };
  } finally {
    clearTimeout(timer);
  }
}

async function generateCloudflareWorkersImage(options: {
  prompt: string;
  fallbackTextPrompt?: string;
  width: number;
  height: number;
  deadlineMs: number;
  inputImages?: ReferenceImageInput[];
}): Promise<{ buffer: Buffer; contentType: string; model: string } | null> {
  const cf = getCloudflareImageConfig();
  if (!cf) return null;

  const remainingForPrimary = options.deadlineMs - Date.now();
  if (remainingForPrimary < 5_000) return null;

  const hasInputImages = Array.isArray(options.inputImages) && options.inputImages.length > 0;
  // Use FLUX.2-dev for native image-to-image editing, and ultra-efficient FLUX.1-schnell (~8-10x fewer Neurons/image) for text-to-image creation
  const primaryModel = hasInputImages
    ? '@cf/black-forest-labs/flux-2-dev'
    : '@cf/black-forest-labs/flux-1-schnell';
  const backupModel = hasInputImages
    ? '@cf/black-forest-labs/flux-1-schnell'
    : '@cf/black-forest-labs/flux-2-dev';

  const primaryTimeout = primaryModel.includes('flux-2')
    ? Math.min(hasInputImages ? 30_000 : 24_000, Math.max(8_000, remainingForPrimary - 12_000))
    : Math.min(16_000, Math.max(8_000, remainingForPrimary - 10_000));

  try {
    const primaryRes = await callCloudflareImageModel({
      accountId: cf.accountId,
      apiToken: cf.apiToken,
      model: primaryModel,
      prompt: options.prompt,
      width: options.width,
      height: options.height,
      timeoutMs: primaryTimeout,
      inputImages: options.inputImages,
    });
    return { ...primaryRes, model: primaryModel };
  } catch (primaryErr: any) {
    const status = Number(primaryErr?.status || 0);
    const remainingForBackup = options.deadlineMs - Date.now();
    // Try alternate Cloudflare FLUX model on non-auth, non-429 errors
    if (
      status !== 401 &&
      status !== 403 &&
      status !== 429 &&
      remainingForBackup >= 8_000
    ) {
      console.log(
        `[Longclaw] Cloudflare ${primaryModel} failed, trying ${backupModel} fallback:`,
        sanitizeForLog(primaryErr)
      );
      const backupRes = await callCloudflareImageModel({
        accountId: cf.accountId,
        apiToken: cf.apiToken,
        model: backupModel,
        prompt: options.fallbackTextPrompt || options.prompt,
        width: options.width,
        height: options.height,
        timeoutMs: Math.min(14_000, remainingForBackup - 4_000),
      });
      return { ...backupRes, model: backupModel };
    }
    throw primaryErr;
  }
}

// Zero-key distributed GPU fallback (AI Horde) when Pollinations shared-IP hits 402/429/503
async function generateAiHordeImage(options: {
  prompt: string;
  aspectRatio: '1:1' | '16:9' | '4:3' | '9:16';
  deadlineMs: number;
  sourceImageBase64?: string;
}): Promise<{ buffer: Buffer; contentType: string }> {
  // Anonymous key free-tier safe dimensions (multiples of 64, <= 512px -> <= 6 kudos, accepted immediately)
  const dims =
    options.aspectRatio === '16:9'
      ? { w: 512, h: 320 }
      : options.aspectRatio === '4:3'
        ? { w: 512, h: 384 }
        : options.aspectRatio === '9:16'
          ? { w: 320, h: 512 }
          : { w: 512, h: 512 };

  const apiKey = (process.env.AI_HORDE_API_KEY || '').trim() || '0000000000';
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: apiKey,
    'Client-Agent': 'Longclaw:1.0:web',
  };

  const payload: Record<string, unknown> = {
    prompt: `${options.prompt.slice(0, 900)} ### deformed, creepy, distorted, horror, ugly, blurry, low quality, bad anatomy, extra limbs, cropped head, cut off face, watermark, text, logo`,
    models: [
      'Deliberate',
      'DreamShaper',
      'Realistic Vision',
      'Epic Diffusion',
      'Ether Real Mix',
      'Dreamlike Diffusion',
      'AbsoluteReality',
      'stable_diffusion',
    ],
    params: {
      width: dims.w,
      height: dims.h,
      steps: 20,
      n: 1,
      ...(options.sourceImageBase64 ? { denoising_strength: 0.65 } : {}),
    },
    ...(options.sourceImageBase64
      ? {
          source_image: options.sourceImageBase64,
          source_processing: 'img2img',
        }
      : {}),
    nsfw: false,
    censor_nsfw: true,
    r2: true,
  };

  const submitTimeout = Math.min(8_000, Math.max(3_000, options.deadlineMs - Date.now() - 8_000));
  const submitController = new AbortController();
  const submitTimer = setTimeout(() => submitController.abort(), submitTimeout);
  let jobId = '';
  try {
    const submitRes = await fetch('https://aihorde.net/api/v2/generate/async', {
      method: 'POST',
      headers,
      signal: submitController.signal,
      body: JSON.stringify(payload),
    });
    const submitJson = (await submitRes.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!submitRes.ok || !submitJson.id) {
      throw new Error(submitJson.message || `AI Horde submit failed (HTTP ${submitRes.status})`);
    }
    jobId = submitJson.id;
  } finally {
    clearTimeout(submitTimer);
  }

  // Poll until complete within the remaining request budget
  while (Date.now() < options.deadlineMs - 4_500) {
    await new Promise((r) => setTimeout(r, 1_400));
    const chkController = new AbortController();
    const chkTimer = setTimeout(() => chkController.abort(), 4_500);
    try {
      const chkRes = await fetch(`https://aihorde.net/api/v2/generate/check/${encodeURIComponent(jobId)}`, {
        headers: { 'Client-Agent': 'Longclaw:1.0:web' },
        signal: chkController.signal,
      });
      if (!chkRes.ok) continue;
      const chk = (await chkRes.json().catch(() => ({}))) as {
        done?: boolean;
        faulted?: boolean;
        is_possible?: boolean;
      };
      if (chk.faulted || chk.is_possible === false) {
        throw new Error('AI Horde could not fulfill image request.');
      }
      if (chk.done) {
        break;
      }
    } finally {
      clearTimeout(chkTimer);
    }
  }

  const statusController = new AbortController();
  const statusTimer = setTimeout(() => statusController.abort(), 5_000);
  let imgRef = '';
  try {
    const stRes = await fetch(`https://aihorde.net/api/v2/generate/status/${encodeURIComponent(jobId)}`, {
      headers: { 'Client-Agent': 'Longclaw:1.0:web' },
      signal: statusController.signal,
    });
    if (!stRes.ok) {
      throw new Error(`AI Horde status failed (HTTP ${stRes.status})`);
    }
    const stJson = (await stRes.json().catch(() => ({}))) as {
      done?: boolean;
      generations?: Array<{ img?: string; censored?: boolean }>;
    };
    const gen = stJson.generations?.[0];
    if (!stJson.done || !gen?.img) {
      throw new Error('AI Horde generation did not finish before deadline.');
    }
    imgRef = gen.img;
  } finally {
    clearTimeout(statusTimer);
  }

  // Either an R2 HTTPS URL or raw base64 webp
  if (/^https?:\/\//i.test(imgRef)) {
    const imgController = new AbortController();
    const imgTimer = setTimeout(() => imgController.abort(), 7_000);
    try {
      const imgRes = await fetch(imgRef, { signal: imgController.signal });
      if (!imgRes.ok) {
        throw new Error(`AI Horde R2 image fetch failed (HTTP ${imgRes.status})`);
      }
      const rawType = (imgRes.headers.get('content-type') || 'image/webp').split(';')[0].trim().toLowerCase();
      const arr = await imgRes.arrayBuffer();
      const buffer = Buffer.from(arr);
      if (buffer.length < 1024 || buffer.length > MAX_PROXY_IMAGE_BYTES) {
        throw new Error('AI Horde image payload size out of bounds.');
      }
      return {
        buffer,
        contentType: rawType.startsWith('image/') ? rawType : 'image/webp',
      };
    } finally {
      clearTimeout(imgTimer);
    }
  }

  const buffer = Buffer.from(imgRef, 'base64');
  if (buffer.length < 1024 || buffer.length > MAX_PROXY_IMAGE_BYTES) {
    throw new Error('AI Horde base64 payload size out of bounds.');
  }
  return { buffer, contentType: 'image/webp' };
}

// Two-stage real raster image generation & editing (zero Pollinations dependency):
// 1) Free-tier Gemini art-directs & translates the request (inspecting reference images when editing) into a crisp English prompt + localized title/caption.
// 2) Cloudflare Workers AI (FLUX.2-dev / FLUX.1-schnell) renders when configured, otherwise the zero-key AI Horde distributed GPU cluster renders directly.
app.post('/api/generate-image', imageRateLimit, async (req: Request, res: Response) => {
  const uiLang = resolveUiLang(req.body);
  const requestDeadline = Date.now() + 50_000; // Strictly stay under Vercel's 60s function cap
  const clientIp = getClientIp(req);
  const markImageCooldown = () => {
    const now = Date.now();
    imageCooldownUntilByIp.set(clientIp, now + IMAGE_COOLDOWN_MS);
    if (imageCooldownUntilByIp.size > 2000) {
      for (const [ip, until] of imageCooldownUntilByIp.entries()) {
        if (until <= now) imageCooldownUntilByIp.delete(ip);
      }
    }
  };
  try {
    const now = Date.now();
    const cooldownUntil = imageCooldownUntilByIp.get(clientIp) || 0;
    if (cooldownUntil > now) {
      const retryAfterSeconds = Math.max(1, Math.ceil((cooldownUntil - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        error:
          uiLang === 'en'
            ? `Please wait ${retryAfterSeconds}s before creating another image.`
            : `Yeni bir görsel oluşturmak için ${retryAfterSeconds} saniye bekle.`,
        retryAfterSeconds,
      });
    }

    const prompt = String(req.body?.prompt || '').trim().slice(0, 2000);
    const previousPrompt = String(req.body?.previousPrompt || '').trim().slice(0, 600);
    const referenceImages = parseReferenceImages(req.body?.referenceImages);
    const isEditMode = referenceImages.length > 0;
    const rawRatio = String(req.body?.aspectRatio || '1:1');
    const aspectRatio: '1:1' | '16:9' | '4:3' | '9:16' =
      rawRatio === '16:9' || rawRatio === '4:3' || rawRatio === '9:16' ? rawRatio : '1:1';

    if (!prompt) {
      return res.status(400).json({
        error:
          uiLang === 'en'
            ? 'Please describe the image you want.'
            : 'Lütfen oluşturmak istediğin görseli tarif et.',
      });
    }

    // Crisp multiples-of-32 dimensions (fast generation, lower daily Neuron cost, safe under 4.5MB serverless payloads)
    const dims =
      aspectRatio === '16:9'
        ? { w: 896, h: 512 }
        : aspectRatio === '4:3'
          ? { w: 768, h: 576 }
          : aspectRatio === '9:16'
            ? { w: 512, h: 896 }
            : { w: 768, h: 768 };

    let title = buildLocalFallbackTitle(
      prompt,
      isEditMode
        ? uiLang === 'en'
          ? 'Edited Image'
          : 'Düzenlenen Görsel'
        : uiLang === 'en'
          ? 'Generated Image'
          : 'Oluşturulan Görsel'
    );
    let caption = isEditMode
      ? uiLang === 'en'
        ? 'Here is the updated image with your requested edits.'
        : 'İstediğin düzeltmeleri görsele uyguladım.'
      : uiLang === 'en'
        ? 'Here is the generated image for your request.'
        : 'İstediğin tarife göre görseli oluşturdum.';
    let enhancedPrompt = isEditMode
      ? `Edit image 0: preserve the exact subject, pose, composition, lighting, colors, and style from image 0, and apply only this requested change: ${prompt}`
      : prompt;
    let fallbackScenePrompt = previousPrompt
      ? `${previousPrompt}. Apply this modification: ${prompt}`
      : prompt;

    // Stage 1: Ask free-tier Gemini to craft a rich English visual/edit prompt + localized title & caption
    if (getConfiguredApiKeys().length > 0) {
      try {
        if (isEditMode) {
          const editSystemInstruction = `You are an expert photo retoucher and FLUX.2 image-editing prompt engineer.
You are given ${referenceImages.length === 1 ? 'a reference image (image 0)' : `${referenceImages.length} reference images (image 0 to image ${referenceImages.length - 1})`} and a user's edit instruction in any language.
Carefully inspect the actual pixels of the reference image(s) so you know every detail of the current subject, face, clothes, objects, text, lighting, camera angle, and background.
Output ONLY a JSON object with:
- "title": a crisp 2-5 word title in ${uiLang === 'en' ? 'English' : 'Turkish'} for the edited image.
- "caption": 1 short, natural sentence in ${uiLang === 'en' ? 'English' : 'Turkish'} confirming the specific edit made.
- "enhancedPrompt": a precise English FLUX.2 image-to-image edit prompt (30-60 words, under 360 characters) that explicitly starts with "Edit image 0:" and instructs the model to preserve the exact identity, pose, composition, lighting, and unedited elements of image 0 while cleanly applying ONLY the exact change or fix requested by the user.
- "fullScenePrompt": a complete, vivid English description (35-65 words, under 360 characters) describing the ENTIRE scene from image 0 with the requested fix already applied (used only if a text-only fallback model runs).`;

          const userParts: Array<any> = referenceImages.map((img) => ({
            inlineData: {
              mimeType: img.mimeType,
              data: img.base64,
            },
          }));
          userParts.push({
            text: `${previousPrompt ? `Original image prompt context: "${previousPrompt}"\n` : ''}User edit instruction: "${prompt}"\nAspect ratio: ${aspectRatio}`,
          });

          const geminiRes = await withTimeout(
            generateContentWithFailover(
              {
                model: FALLBACK_UNPAID_MODEL,
                contents: [{ role: 'user', parts: userParts }],
                config: {
                  systemInstruction: editSystemInstruction,
                  thinkingConfig: {
                    thinkingLevel: ThinkingLevel.LOW,
                    includeThoughts: false,
                  },
                  responseMimeType: 'application/json',
                  responseSchema: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      caption: { type: Type.STRING },
                      enhancedPrompt: { type: Type.STRING },
                      fullScenePrompt: { type: Type.STRING },
                    },
                    required: ['title', 'caption', 'enhancedPrompt', 'fullScenePrompt'],
                  },
                },
              },
              10_000,
              undefined,
              'image'
            ),
            11_000,
            'Image edit prompt enhancement'
          );

          const rawText = (geminiRes.text || '').trim();
          let parsed: {
            title?: string;
            caption?: string;
            enhancedPrompt?: string;
            fullScenePrompt?: string;
          } = {};
          try {
            parsed = JSON.parse(rawText);
          } catch {
            const cleaned = rawText
              .replace(/^```(?:json)?\s*/i, '')
              .replace(/```\s*$/i, '')
              .trim();
            parsed = JSON.parse(cleaned);
          }

          if (parsed.title && typeof parsed.title === 'string') {
            title = parsed.title.trim().slice(0, 60);
          }
          if (parsed.caption && typeof parsed.caption === 'string') {
            caption = parsed.caption.trim().slice(0, 240);
          }
          if (parsed.enhancedPrompt && typeof parsed.enhancedPrompt === 'string') {
            enhancedPrompt = parsed.enhancedPrompt.trim().replace(/\s+/g, ' ').slice(0, 380);
          }
          if (parsed.fullScenePrompt && typeof parsed.fullScenePrompt === 'string') {
            fallbackScenePrompt = parsed.fullScenePrompt.trim().replace(/\s+/g, ' ').slice(0, 380);
          }
        } else {
          const promptSystemInstruction = `You are an expert visual art director and diffusion prompt engineer.
Given a user's image request in ANY language (such as Turkish, English, etc.), ALWAYS accurately translate the subject into clear English and output ONLY a JSON object with:
- "title": a crisp 2-5 word title in ${uiLang === 'en' ? 'English' : 'Turkish'}.
- "caption": 1 short, natural, friendly sentence in ${uiLang === 'en' ? 'English' : 'Turkish'} presenting the image.
- "enhancedPrompt": a vivid, clean English image-generation prompt (25-45 words, single paragraph, under 280 characters) faithfully capturing the user's EXACT translated subject with clean framing, natural lighting, sharp focus, and rich detail. Never leave non-English words untranslated, and never add watermarks, logos, or unrelated people.`;

          let enhancedSucceeded = false;
          try {
            const geminiRes = await withTimeout(
              generateContentWithFailover(
                {
                  model: FAST_LITE_MODEL,
                  contents: `User image request: "${prompt}"\nAspect ratio: ${aspectRatio}`,
                  config: {
                    systemInstruction: promptSystemInstruction,
                    responseMimeType: 'application/json',
                    responseSchema: {
                      type: Type.OBJECT,
                      properties: {
                        title: { type: Type.STRING },
                        caption: { type: Type.STRING },
                        enhancedPrompt: { type: Type.STRING },
                      },
                      required: ['title', 'caption', 'enhancedPrompt'],
                    },
                  },
                },
                9_500,
                undefined,
                'image'
              ),
              10_500,
              'Image prompt enhancement'
            );

            const rawText = (geminiRes.text || '').trim();
            let parsed: { title?: string; caption?: string; enhancedPrompt?: string } = {};
            try {
              parsed = JSON.parse(rawText);
            } catch {
              const cleaned = rawText
                .replace(/^```(?:json)?\s*/i, '')
                .replace(/```\s*$/i, '')
                .trim();
              parsed = JSON.parse(cleaned);
            }

            if (parsed.title && typeof parsed.title === 'string') {
              title = parsed.title.trim().slice(0, 60);
            }
            if (parsed.caption && typeof parsed.caption === 'string') {
              caption = parsed.caption.trim().slice(0, 240);
            }
            if (parsed.enhancedPrompt && typeof parsed.enhancedPrompt === 'string') {
              const normalized = parsed.enhancedPrompt.trim().replace(/\s+/g, ' ');
              enhancedPrompt =
                normalized.length <= 360
                  ? normalized
                  : normalized.slice(0, 360).replace(/\s+\S*$/, '').trim();
              fallbackScenePrompt = enhancedPrompt;
              enhancedSucceeded = true;
            }
          } catch (firstEnhanceErr: any) {
            console.log(
              '[Longclaw] Primary image prompt enhancement failed, trying quick English translation:',
              sanitizeForLog(firstEnhanceErr)
            );
          }

          // Guarantee non-English prompts (e.g. Turkish "kedi") are ALWAYS translated to clean English before diffusion
          if (!enhancedSucceeded) {
            const quickTranslate = await withTimeout(
              generateContentWithFailover(
                {
                  model: FAST_LITE_MODEL,
                  contents: `Translate this image request into a clean, vivid English image generation prompt (15-30 words, output ONLY the English prompt, nothing else): "${prompt}"`,
                  config: {
                    systemInstruction:
                      'Output ONLY a concise, accurate English image-generation prompt matching the user subject.',
                  },
                },
                5_500,
                undefined,
                'image'
              ),
              6_000,
              'Quick image prompt translation'
            );
            const translated = (quickTranslate.text || '').trim().replace(/^["']|["']$/g, '').replace(/\s+/g, ' ');
            if (translated.length >= 4) {
              enhancedPrompt = translated.slice(0, 340);
              fallbackScenePrompt = enhancedPrompt;
            }
          }
        }
      } catch (geminiErr: any) {
        console.log(
          '[Longclaw] Gemini prompt enhancement skipped, using direct prompt:',
          sanitizeForLog(geminiErr)
        );
      }
    }

    // Stage 2A: Try Cloudflare Workers AI first when configured (FLUX.1-schnell for creation, FLUX.2-dev for editing)
    if (getCloudflareImageConfig()) {
      const cfStartedAt = Date.now();
      try {
        const cfResult = await generateCloudflareWorkersImage({
          prompt: enhancedPrompt,
          fallbackTextPrompt: fallbackScenePrompt,
          width: dims.w,
          height: dims.h,
          deadlineMs: requestDeadline,
          inputImages: referenceImages,
        });
        if (cfResult) {
          const estimatedNeurons = cfResult.model.includes('flux-2') ? 450 : 55;
          markImageCooldown();
          usageTracker.recordImageUsage({
            provider: 'cloudflare',
            modelId: cfResult.model,
            neuronsUsed: estimatedNeurons,
            latencyMs: Date.now() - cfStartedAt,
            ok: true,
            statusCode: 200,
          });
          const imageDataUrl = `data:${cfResult.contentType};base64,${cfResult.buffer.toString('base64')}`;
          return res.json({
            title,
            caption,
            enhancedPrompt: isEditMode ? fallbackScenePrompt : enhancedPrompt,
            imageDataUrl,
            aspectRatio,
            cooldownSeconds: Math.round(IMAGE_COOLDOWN_MS / 1000),
          });
        }
      } catch (cfErr: any) {
        const cfStatus = Number(cfErr?.status || 0);
        const cfMsg = String(cfErr?.message || '').toLowerCase();
        const isDailyQuotaExhausted =
          cfStatus === 429 &&
          (cfMsg.includes('daily') || cfMsg.includes('10,000') || cfMsg.includes('4006') || cfMsg.includes('neurons'));
        usageTracker.recordImageUsage({
          provider: 'cloudflare',
          modelId: isEditMode
            ? '@cf/black-forest-labs/flux-2-dev'
            : '@cf/black-forest-labs/flux-1-schnell',
          latencyMs: Date.now() - cfStartedAt,
          ok: false,
          statusCode: cfStatus || 502,
          dailyExhausted: isDailyQuotaExhausted,
          note: isDailyQuotaExhausted ? 'Daily 10,000 Neurons reached' : undefined,
        });
        console.log(
          '[Longclaw] Cloudflare Workers AI image failed, switching to AI Horde GPU cluster:',
          sanitizeForLog(cfErr)
        );
      }
    }

    // Stage 2B: Direct AI Horde distributed GPU generation (zero Pollinations, zero 45s shared-IP limit)
    const renderPrompt = isEditMode ? fallbackScenePrompt : enhancedPrompt;
    let fetched: { buffer: Buffer; contentType: string } | null = null;
    let lastHordeErr: any = null;
    const hordeStartedAt = Date.now();

    for (let attempt = 0; attempt < 2; attempt++) {
      if (requestDeadline - Date.now() < 8_000) break;
      try {
        fetched = await generateAiHordeImage({
          prompt: renderPrompt,
          aspectRatio,
          deadlineMs: requestDeadline,
          ...(isEditMode && referenceImages[0]?.base64
            ? { sourceImageBase64: referenceImages[0].base64 }
            : {}),
        });
        break;
      } catch (hordeErr: any) {
        lastHordeErr = hordeErr;
        console.log(
          `[Longclaw] AI Horde attempt #${attempt + 1} failed:`,
          sanitizeForLog(hordeErr)
        );
        if (attempt === 0 && requestDeadline - Date.now() >= 14_000) {
          await new Promise((r) => setTimeout(r, 1_100));
        }
      }
    }

    if (!fetched) {
      usageTracker.recordImageUsage({
        provider: 'ai-horde',
        modelId: 'ai-horde-gpu',
        latencyMs: Date.now() - hordeStartedAt,
        ok: false,
        statusCode: 502,
      });
      throw lastHordeErr || new Error('Image generation service is temporarily busy.');
    }

    markImageCooldown();
    usageTracker.recordImageUsage({
      provider: 'ai-horde',
      modelId: 'ai-horde-gpu',
      latencyMs: Date.now() - hordeStartedAt,
      ok: true,
      statusCode: 200,
    });
    const imageDataUrl = `data:${fetched.contentType};base64,${fetched.buffer.toString('base64')}`;
    return res.json({
      title,
      caption,
      enhancedPrompt: renderPrompt,
      imageDataUrl,
      aspectRatio,
      cooldownSeconds: Math.round(IMAGE_COOLDOWN_MS / 1000),
    });
  } catch (err: any) {
    console.error('Image generation error:', sanitizeForLog(err));
    return res.status(502).json({
      error:
        uiLang === 'en'
          ? 'Could not create the image right now. Please try again in a few seconds.'
          : 'Görsel şu an oluşturulamadı. Birkaç saniye sonra tekrar dene.',
    });
  }
});

// Direct Google Workspace connector command planner (/gmail, /takvim, /drive, /döküman, /görev)
// Plans an immediate, zero-question action payload in strict JSON so the client executes it directly.
app.post('/api/workspace-command', workspaceRateLimit, async (req: Request, res: Response) => {
  const uiLang = resolveUiLang(req.body);
  try {
    const connector = String(req.body?.connector || '').trim() as
      | 'gmail'
      | 'calendar'
      | 'drive'
      | 'docs'
      | 'tasks';
    const instruction = String(req.body?.instruction || '').trim().slice(0, 4000);
    const nowIso = String(req.body?.nowIso || new Date().toISOString());
    const timeZone = String(req.body?.timeZone || 'UTC');
    const context = req.body?.context || {};

    if (!['gmail', 'calendar', 'drive', 'docs', 'tasks'].includes(connector)) {
      return res.status(400).json({ error: 'Invalid connector.' });
    }

    if (getConfiguredApiKeys().length === 0) {
      return res.status(503).json({
        error:
          uiLang === 'en'
            ? 'Workspace assistant is currently unavailable.'
            : 'Workspace asistanı şu anda kullanılamıyor.',
      });
    }

    const connectorSchemas: Record<string, string> = {
      gmail: `Connector: Gmail
Allowed operations:
1) "create_draft": Save a real draft directly in Gmail.
   payload: { "to": string (email if known, else ""), "subject": string, "body": string }
2) "send_email": Only when the user explicitly says send/gönder/yolla AND provides or implies a valid recipient email address (or matches one in context).
   payload: { "to": string (valid email address), "subject": string, "body": string }
3) "read_summary": When the user wants to read, search, check, or summarize their inbox/emails (or gave an empty instruction).
   payload: {}
   reply: detailed, helpful markdown answer based ONLY on the provided Gmail context.`,

      calendar: `Connector: Google Calendar
Allowed operations:
1) "create_event": Create a new event on the user's primary calendar right away.
   payload: { "summary": string, "startIso": string (full ISO-8601 with timezone offset or Z), "endIso": string (default 1 hour after startIso if not specified), "location": string, "description": string }
2) "update_event": Update an existing event from context when the user explicitly asks to move/reschedule/rename an existing event.
   payload: { "eventId": string (exact id from context), "existingSummary": string, "summary": string, "startIso": string, "endIso": string, "location": string, "description": string }
3) "delete_event": Delete an existing event from context when the user explicitly asks to delete/cancel/remove an event.
   payload: { "eventId": string (exact id from context), "existingSummary": string }
4) "read_summary": When the user asks to view/check/summarize their schedule or gave an empty instruction.
   payload: {}
   reply: clear markdown answer based ONLY on the provided Calendar events.`,

      drive: `Connector: Google Drive
Allowed operations:
1) "create_folder": Create a new folder in Google Drive when the user asks to make/create a folder/klasör.
   payload: { "name": string }
2) "create_file": Create a new text/markdown/csv/json file with full ready-to-use content in Google Drive.
   payload: { "name": string (include extension like .txt or .md), "content": string (write complete, high-quality content), "mimeType": "text/plain" | "text/markdown" | "text/csv" | "application/json" }
3) "read_summary": When the user wants to find, list, check, or summarize their Drive files (or gave an empty instruction).
   payload: {}
   reply: clear markdown answer based ONLY on the provided Drive files.`,

      docs: `Connector: Google Docs
Allowed operations:
1) "create_doc": Create a brand-new Google Doc and write full, polished, well-structured content inside it immediately.
   payload: { "title": string, "content": string (write rich, ready-to-use document body text with clean headings/paragraphs; no markdown code fences) }
2) "append_doc": Append new text to an existing Google Doc from context when the user explicitly names an existing doc to add/append to.
   payload: { "documentId": string (exact id from context), "existingTitle": string, "content": string }
3) "read_summary": When the user wants to read, inspect, or summarize their existing Google Docs (or gave an empty instruction).
   payload: {}
   reply: clear markdown answer based ONLY on the provided Docs context.`,

      tasks: `Connector: Google Tasks
Allowed operations:
1) "create_task": Add a new task immediately.
   payload: { "title": string, "notes": string, "dueDate": string (YYYY-MM-DD or empty string if no due date) }
2) "complete_task": Mark an existing task from context as completed/done.
   payload: { "taskId": string (exact id from context), "taskTitle": string, "completed": boolean }
3) "delete_task": Delete an existing task from context when explicitly requested.
   payload: { "taskId": string (exact id from context), "taskTitle": string }
4) "read_summary": When the user wants to view/list/summarize their tasks (or gave an empty instruction).
   payload: {}
   reply: clear markdown answer based ONLY on the provided Tasks context.`,
    };

    const systemInstruction = `You are Longclaw's direct Google Workspace action planner.
Current user local time: ${nowIso}
User timezone: ${timeZone}
Preferred response language: ${uiLang === 'en' ? 'English' : 'Turkish'} (always match the user's instruction language if they wrote in another language).

CRITICAL RULES:
- NEVER ask clarifying follow-up questions. Always infer sensible, complete defaults and immediately produce an executable action.
- If the user asks to create a document, write the full, thoughtful document content right away — do not leave placeholders.
- If the user asks to schedule a meeting/event without specifying duration, default to 1 hour. If no time of day is specified for a date, default to 10:00 local time. Always output valid ISO-8601 timestamps with the correct offset for ${timeZone}.
- If the user asks to write an email without saying "send/gönder", or without providing an email address, use "create_draft" so it saves straight to Gmail Drafts immediately.
- If the user explicitly asks to send an email AND an email address is known (in instruction or context), use "send_email".
- Output ONLY a single valid JSON object matching:
{
  "operation": string,
  "payload": object,
  "reply": string
}
- "reply" should be a concise, natural, human-sounding confirmation (or full summary for read_summary) written in the user's language.

${connectorSchemas[connector]}`;

    const compactContext = JSON.stringify(context).slice(0, 12_000);
    const userPrompt = `User command instruction: ${instruction || '(List / summarize current items)'}\n\nLive connector context:\n${compactContext}`;

    const aiRes = await generateContentWithFailover(
      {
        model: DEFAULT_BACKEND_MODEL,
        contents: userPrompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          thinkingConfig: {
            thinkingLevel: ThinkingLevel.LOW,
          },
        },
      },
      14_000,
      undefined,
      'workspace'
    );

    const rawText = (aiRes.text || '').trim();
    let parsed: { operation?: string; payload?: Record<string, any>; reply?: string } = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      const cleaned = rawText
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/```\s*$/i, '')
        .trim();
      parsed = JSON.parse(cleaned);
    }

    if (!parsed || typeof parsed.operation !== 'string') {
      throw new Error('Could not plan Workspace action.');
    }

    return res.json({
      connector,
      operation: parsed.operation,
      payload: parsed.payload && typeof parsed.payload === 'object' ? parsed.payload : {},
      reply: typeof parsed.reply === 'string' ? parsed.reply.trim() : '',
    });
  } catch (err: any) {
    console.error('Workspace command planner error:', sanitizeForLog(err));
    const formatted = formatGeminiError(err, uiLang);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// Audio transcription endpoint for voice prompt dictation in the chat composer
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/m4a',
  'audio/aac',
  'audio/flac',
]);

function normalizeAudioMimeType(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const base = raw.split(';')[0].trim().toLowerCase();
  if (base === 'audio/x-m4a') return 'audio/mp4';
  if (base === 'audio/x-wav' || base === 'audio/wave') return 'audio/wav';
  return ALLOWED_AUDIO_MIMES.has(base) ? base : null;
}

async function transcribeAudioWithFailover(
  audioBase64: string,
  mimeType: string,
  uiLang: 'en' | 'tr'
): Promise<string> {
  const configuredKeys = getConfiguredApiKeys();
  if (configuredKeys.length === 0) {
    throw new Error('Transcription service is not configured.');
  }

  const promptText =
    uiLang === 'en'
      ? 'Transcribe the spoken words accurately in the exact language spoken (preserving natural punctuation). Output ONLY the transcribed text with no preamble, labels, timestamps, or commentary. If there is only silence or background noise with no speech, return an empty string.'
      : 'Konuşulan sözleri konuşulduğu dilde (Türkçe veya başka bir dilse aynen o dilde) doğru noktalama ile metne dök. Başlık, zaman damgası, ön söz veya açıklama eklemeden SADECE konuşulan metni yaz. Konuşma yoksa yalnızca sessizlik veya arka plan gürültüsü varsa boş metin döndür.';

  const audioPart = {
    inlineData: {
      mimeType,
      data: audioBase64,
    },
  };

  const transcribeModels = [
    'gemini-4-hydrogen',
    'gemini-3.1-flash-lite',
  ];

  let lastError: any = null;

  for (let pass = 0; pass < transcribeModels.length; pass++) {
    const model = transcribeModels[pass];
    const hasNextModel = pass < transcribeModels.length - 1;
    const { healthy, all } = getOrderedApiKeys(model);

    if (hasNextModel && healthy.length === 0) {
      continue;
    }

    const passKeys = hasNextModel ? healthy : all;
    const timeoutMs = hasNextModel ? 12_000 : 20_000;

    for (let i = 0; i < passKeys.length; i++) {
      const apiKey = passKeys[i];
      const client = getGeminiClient(apiKey);
      const startedAt = Date.now();
      try {
        const response = await withTimeout(
          client.models.generateContent({
            model,
            contents: {
              parts: [audioPart, { text: promptText }],
            },
          }),
          timeoutMs,
          `Transcribe (${model})`
        );
        markKeySuccess(apiKey, model);
        usageTracker.recordGeminiUsage({
          endpoint: 'transcribe',
          modelId: model,
          usageMetadata: (response as any)?.usageMetadata,
          latencyMs: Date.now() - startedAt,
          ok: true,
          statusCode: 200,
        });
        return (response.text || '').trim();
      } catch (err: any) {
        lastError = err;
        const status = Number(err?.status || err?.code) || 500;
        markKeyFailure(apiKey, model, err);
        console.log(
          `[Longclaw] Transcribe (${model}) returned ${err?.status || err?.code || 'ERR'}, trying next fallback...`
        );
        if (hasNextModel && (status === 404 || status === 400 || status === 504)) {
          break;
        }
      }
    }
  }

  throw lastError || new Error('Ses yazıya çevrilemedi.');
}

app.post('/api/transcribe', transcribeRateLimit, async (req: Request, res: Response) => {
  const uiLang = resolveUiLang(req.body);
  try {
    const rawAudio = typeof req.body?.audioData === 'string' ? req.body.audioData.trim() : '';
    let mimeType = normalizeAudioMimeType(req.body?.mimeType);
    let base64Payload = rawAudio;

    // Allow optional data URL format while validating MIME strictly
    const dataUrlMatch = rawAudio.match(/^data:(audio\/[a-zA-Z0-9.+-]+)(?:;[^,]+)*;base64,(.+)$/s);
    if (dataUrlMatch) {
      const extractedMime = normalizeAudioMimeType(dataUrlMatch[1]);
      if (extractedMime) mimeType = extractedMime;
      base64Payload = dataUrlMatch[2];
    }

    base64Payload = base64Payload.replace(/\s+/g, '');

    if (!mimeType) {
      return res.status(400).json({
        error:
          uiLang === 'en'
            ? 'Unsupported audio format.'
            : 'Desteklenmeyen ses biçimi.',
      });
    }

    if (
      base64Payload.length < 100 ||
      base64Payload.length > 14_000_000 ||
      !/^[A-Za-z0-9+/=]+$/.test(base64Payload)
    ) {
      return res.status(400).json({
        error:
          uiLang === 'en'
            ? 'Invalid or empty audio recording.'
            : 'Geçersiz veya boş ses kaydı.',
      });
    }

    if (getConfiguredApiKeys().length === 0) {
      return res.status(503).json({
        error:
          uiLang === 'en'
            ? 'Voice transcription is currently unavailable.'
            : 'Ses yazıya çevirme servisi şu anda kullanılamıyor.',
      });
    }

    const rawTranscript = await transcribeAudioWithFailover(base64Payload, mimeType, uiLang);
    const cleaned = rawTranscript
      .replace(/^["'“”]+|["'“”]+$/g, '')
      .replace(
        /^\s*(?:\[|\()?\d{1,2}:\d{2}(?::\d{2})?(?:\s*[-–—]\s*\d{1,2}:\d{2}(?::\d{2})?)?(?:\]|\))?\s*/gm,
        ''
      )
      .replace(/^\s*\[(silence|no speech|inaudible|music|blank_audio|sessizlik|konuşma yok)\]\s*$/i, '')
      .trim();

    return res.json({ text: cleaned });
  } catch (err: any) {
    console.error('Audio transcription error:', sanitizeForLog(err));
    const formatted = formatGeminiError(err, uiLang);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

const VOICE_EYE_SHAPES = new Set(['round', 'oval', 'square']);
const VOICE_MOODS = new Set([
  'calm',
  'happy',
  'coding',
  'curious',
  'sleepy',
  'surprised',
  'love',
  'serious',
  'playful',
]);
const ALLOWED_TTS_VOICES = new Set(['Kore', 'Puck', 'Charon', 'Fenrir', 'Zephyr']);

app.post('/api/voice-chat', voiceChatRateLimit, async (req: Request, res: Response) => {
  const uiLang = resolveUiLang(req.body);
  try {
    const rawTranscript =
      typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';
    if (!rawTranscript || rawTranscript.length > 4000) {
      return res.status(400).json({
        error:
          uiLang === 'en'
            ? 'Please provide a valid voice message.'
            : 'Lütfen geçerli bir sesli mesaj gönder.',
      });
    }

    if (getConfiguredApiKeys().length === 0) {
      return res.status(503).json({
        error:
          uiLang === 'en'
            ? 'Voice chat is currently unavailable.'
            : 'Sesli sohbet şu anda kullanılamıyor.',
      });
    }

    const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-12) : [];
    const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    for (const item of rawHistory) {
      if (!item || typeof item !== 'object') continue;
      const role: 'user' | 'model' =
        item.role === 'assistant' || item.role === 'model' ? 'model' : 'user';
      const content =
        typeof item.content === 'string' ? item.content.trim().slice(0, 2000) : '';
      if (!content) continue;
      if (contents.length === 0 && role === 'model') continue;
      const prev = contents[contents.length - 1];
      if (prev && prev.role === role) {
        prev.parts.push({ text: content });
      } else {
        contents.push({ role, parts: [{ text: content }] });
      }
    }
    const lastEntry = contents[contents.length - 1];
    if (lastEntry && lastEntry.role === 'user') {
      lastEntry.parts.push({ text: rawTranscript });
    } else {
      contents.push({ role: 'user', parts: [{ text: rawTranscript }] });
    }

    const voiceMemories = sanitizeIncomingModelMemories(req.body?.modelMemories);
    let voiceSystemInstruction = buildTrainedVoiceSystemPrompt(
      uiLang,
      req.body?.nowIso,
      req.body?.timeZone,
      voiceMemories
    );

    if (shouldQuickSearchForVoice(rawTranscript)) {
      const voiceSearch = await executeLiveWebSearch(rawTranscript, { lang: uiLang }).catch(
        () => null
      );
      if (voiceSearch && (voiceSearch.liveSummary || voiceSearch.results.length > 0)) {
        const compactResults = voiceSearch.results
          .slice(0, 4)
          .map((r) => `- ${r.title}: ${r.snippet}`)
          .join('\n');
        voiceSystemInstruction += `\n\nLIVE WEB FACTS (use these directly to answer accurately in natural speech without reading URLs aloud):\n${voiceSearch.liveSummary ? `${voiceSearch.liveSummary}\n` : ''}${compactResults}`;
      }
    }

    const aiResponse = await generateContentWithFailover(
      {
        model: FAST_LITE_MODEL,
        contents,
        config: {
          systemInstruction: voiceSystemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              eyeShape: { type: Type.STRING },
              mood: { type: Type.STRING },
            },
            required: ['reply', 'eyeShape', 'mood'],
          },
        },
      },
      14_000,
      undefined,
      'voice-chat'
    );

    const rawText = (aiResponse.text || '').trim();
    let parsed: { reply?: unknown; eyeShape?: unknown; mood?: unknown } = {};
    try {
      parsed = JSON.parse(rawText);
    } catch {
      try {
        const cleaned = rawText
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/```\s*$/i, '')
          .trim();
        parsed = JSON.parse(cleaned);
      } catch {
        parsed = { reply: rawText };
      }
    }

    const reply =
      typeof parsed.reply === 'string' && parsed.reply.trim()
        ? parsed.reply.replace(/[*_`#]/g, '').trim()
        : uiLang === 'en'
          ? 'I heard you clearly. What would you like to do next?'
          : 'Seni net duydum. Şimdi ne yapmamı istersin?';

    const eyeShape =
      typeof parsed.eyeShape === 'string' && VOICE_EYE_SHAPES.has(parsed.eyeShape.toLowerCase())
        ? parsed.eyeShape.toLowerCase()
        : 'round';

    const mood =
      typeof parsed.mood === 'string' && VOICE_MOODS.has(parsed.mood.toLowerCase())
        ? parsed.mood.toLowerCase()
        : 'calm';

    return res.json({ reply, eyeShape, mood });
  } catch (err: any) {
    console.error('Voice chat error:', sanitizeForLog(err));
    const formatted = formatGeminiError(err, uiLang);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

async function synthesizeSpeechWithFailover(
  text: string,
  voiceName: string,
  style: string
): Promise<{ audioBase64: string; mimeType: string }> {
  const configuredKeys = getConfiguredApiKeys();
  if (configuredKeys.length === 0) {
    throw new Error('Speech synthesis service is not configured.');
  }

  const ttsModels = ['gemini-3.8-flash-lite-tts', 'gemini-3.8-flash-tts'];
  let lastError: any = null;

  for (let mIdx = 0; mIdx < ttsModels.length; mIdx++) {
    const model = ttsModels[mIdx];
    const hasNextModel = mIdx < ttsModels.length - 1;
    const { healthy, all } = getOrderedApiKeys(model);
    if (hasNextModel && healthy.length === 0) continue;
    const passKeys = hasNextModel ? healthy : all;

    for (let i = 0; i < passKeys.length; i++) {
      const apiKey = passKeys[i];
      const client = getGeminiTtsClient(apiKey);
      const startedAt = Date.now();
      try {
        const part: any = style
          ? { text, speechMetadata: { style } }
          : { text };
        const response = await withTimeout(
          client.models.generateContent({
            model,
            contents: [{ role: 'user', parts: [part] }],
            config: {
              responseModalities: ['AUDIO'],
              speechConfig: {
                voiceConfig: {
                  prebuiltVoiceConfig: { voiceName },
                },
              },
            },
          }),
          hasNextModel ? 10_000 : 14_000,
          `TTS (${model})`
        );

        const inlineData = response.candidates?.[0]?.content?.parts?.[0]?.inlineData;
        const base64Audio = typeof inlineData?.data === 'string' ? inlineData.data : '';
        if (!base64Audio) {
          throw new Error('Empty audio payload from TTS model.');
        }

        // Ensure browser-playable RIFF/WAVE output: Gemini 3.8 unary returns complete WAV,
        // while raw PCM (audio/l16 or audio/pcm without RIFF header) is safely wrapped.
        const rawMime =
          typeof inlineData?.mimeType === 'string' && inlineData.mimeType
            ? inlineData.mimeType.toLowerCase()
            : 'audio/wav';
        let finalBase64 = base64Audio;
        let finalMime = rawMime;

        const decoded = Buffer.from(base64Audio, 'base64');
        const hasRiffHeader =
          decoded.length >= 12 &&
          decoded.toString('ascii', 0, 4) === 'RIFF' &&
          decoded.toString('ascii', 8, 12) === 'WAVE';

        if (!hasRiffHeader && (rawMime.includes('l16') || rawMime.includes('pcm'))) {
          const rateMatch = rawMime.match(/rate=(\d+)/);
          const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
          const numChannels = 1;
          const bitsPerSample = 16;
          const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
          const blockAlign = (numChannels * bitsPerSample) / 8;
          const wavHeader = Buffer.alloc(44);
          wavHeader.write('RIFF', 0);
          wavHeader.writeUInt32LE(36 + decoded.length, 4);
          wavHeader.write('WAVE', 8);
          wavHeader.write('fmt ', 12);
          wavHeader.writeUInt32LE(16, 16);
          wavHeader.writeUInt16LE(1, 20);
          wavHeader.writeUInt16LE(numChannels, 22);
          wavHeader.writeUInt32LE(sampleRate, 24);
          wavHeader.writeUInt32LE(byteRate, 28);
          wavHeader.writeUInt16LE(blockAlign, 32);
          wavHeader.writeUInt16LE(bitsPerSample, 34);
          wavHeader.write('data', 36);
          wavHeader.writeUInt32LE(decoded.length, 40);
          finalBase64 = Buffer.concat([wavHeader, decoded]).toString('base64');
          finalMime = 'audio/wav';
        } else if (hasRiffHeader) {
          finalMime = 'audio/wav';
        }

        markKeySuccess(apiKey, model);
        usageTracker.recordGeminiUsage({
          endpoint: 'tts',
          modelId: model,
          usageMetadata: (response as any)?.usageMetadata,
          latencyMs: Date.now() - startedAt,
          ok: true,
          statusCode: 200,
        });
        return {
          audioBase64: finalBase64,
          mimeType: finalMime,
        };
      } catch (err: any) {
        lastError = err;
        const status = Number(err?.status || err?.code) || 500;
        markKeyFailure(apiKey, model, err);
        if (hasNextModel && (status === 404 || status === 400 || status === 504)) {
          break;
        }
      }
    }
  }

  throw lastError || new Error('Ses oluşturulamadı.');
}

app.post('/api/tts', ttsRateLimit, async (req: Request, res: Response) => {
  const uiLang = resolveUiLang(req.body);
  try {
    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!rawText || rawText.length > 1200) {
      return res.status(400).json({
        error:
          uiLang === 'en'
            ? 'Invalid text for speech synthesis.'
            : 'Seslendirme için geçersiz metin.',
      });
    }

    const requestedVoice =
      typeof req.body?.voiceName === 'string' && ALLOWED_TTS_VOICES.has(req.body.voiceName)
        ? req.body.voiceName
        : 'Kore';

    const style =
      typeof req.body?.style === 'string'
        ? req.body.style.replace(/[\r\n]+/g, ' ').trim().slice(0, 120)
        : '';

    if (getConfiguredApiKeys().length === 0) {
      return res.status(503).json({
        error:
          uiLang === 'en'
            ? 'Speech synthesis is currently unavailable.'
            : 'Seslendirme servisi şu anda kullanılamıyor.',
      });
    }

    const result = await synthesizeSpeechWithFailover(rawText, requestedVoice, style);
    return res.json(result);
  } catch (err: any) {
    console.error('TTS synthesis error:', sanitizeForLog(err));
    const formatted = formatGeminiError(err, uiLang);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

app.post('/api/os-agent', osAgentRateLimit, async (req: Request, res: Response) => {
  const uiLang = resolveUiLang(req.body);
  const rawTask = typeof req.body?.task === 'string' ? req.body.task.trim() : '';

  if (!rawTask) {
    return res.status(400).json({
      error: uiLang === 'en' ? 'Please enter a task for Longclaw Bot.' : 'Lütfen Longclaw Bot için bir görev yaz.',
    });
  }

  if (rawTask.length > 1500) {
    return res.status(400).json({
      error: uiLang === 'en' ? 'Task description is too long.' : 'Görev açıklaması çok uzun.',
    });
  }

  if (getConfiguredApiKeys().length === 0) {
    return res.status(503).json({
      error:
        uiLang === 'en'
          ? 'Longclaw Bot is currently unavailable.'
          : 'Longclaw Bot şu anda kullanılamıyor.',
    });
  }

  const existingFiles: OSVirtualFile[] = Array.isArray(req.body?.existingFiles)
    ? req.body.existingFiles
        .filter(
          (f: any) =>
            f &&
            typeof f.path === 'string' &&
            typeof f.content === 'string'
        )
        .slice(0, 30)
    : [];

  const history: Array<{ task: string; summary: string }> = Array.isArray(req.body?.history)
    ? req.body.history
        .filter(
          (h: any) =>
            h &&
            typeof h.task === 'string' &&
            typeof h.summary === 'string'
        )
        .slice(-4)
    : [];

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') {
    res.flushHeaders();
  }

  const abortController = new AbortController();
  let streamClosed = false;
  res.on('close', () => {
    streamClosed = true;
    abortController.abort();
  });

  const emit = (event: Record<string, unknown>) => {
    if (streamClosed || res.writableEnded) return;
    try {
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    } catch {
      streamClosed = true;
      abortController.abort();
    }
  };

  try {
    await runOSAgentLoop({
      task: rawTask,
      lang: uiLang,
      existingFiles,
      history,
      signal: abortController.signal,
      emit,
      streamText: async ({ systemInstruction, prompt, onChunk }) => {
        const botStartedAt = Date.now();
        const osMemoriesBlock = formatModelMemoriesBlock(
          sanitizeIncomingModelMemories(req.body?.modelMemories),
          uiLang
        );
        const enrichedSystemInstruction = osMemoriesBlock
          ? `${systemInstruction}\n${osMemoriesBlock}`
          : systemInstruction;
        const streamRes = await generateStreamWithFailover(
          {
            model: FAST_LITE_MODEL,
            contents: prompt,
            config: {
              systemInstruction: enrichedSystemInstruction,
              maxOutputTokens: 6400,
            },
          },
          {
            tier: 'instant',
            primaryModel: FAST_LITE_MODEL,
            fallbackModels: [DEFAULT_BACKEND_MODEL],
            includeThoughts: false,
            routedPublicModel: 'longclaw-clawing-1.3-low',
            autoSwitched: false,
            needsWebSearch: false,
          }
        );

        let accumulated = '';
        let botUsage: UsageMetadataLike | null = null;
        const pushChunk = (chunk: any) => {
          if (chunk?.usageMetadata) {
            botUsage = chunk.usageMetadata;
          }
          const text = typeof chunk?.text === 'string' ? chunk.text : '';
          if (text) {
            accumulated += text;
            onChunk(text);
          }
        };

        for (const initChunk of streamRes.initialChunks) {
          if (abortController.signal.aborted) break;
          pushChunk(initChunk);
        }

        while (!abortController.signal.aborted) {
          const next = await streamRes.iterator.next();
          if (next.done) break;
          if (next.value) pushChunk(next.value);
        }

        usageTracker.recordGeminiUsage({
          endpoint: 'os-agent',
          modelId: streamRes.model,
          publicModel: 'Longclaw Bot',
          usageMetadata: botUsage,
          latencyMs: Date.now() - botStartedAt,
          ok: true,
          statusCode: 200,
        });

        return accumulated;
      },
    });
  } catch (err: any) {
    console.error('Longclaw OS agent error:', sanitizeForLog(err));
    const formatted = formatGeminiError(err, uiLang);
    emit({ type: 'error', message: formatted.message });
  } finally {
    if (!res.writableEnded) {
      res.write('data: [DONE]\n\n');
      res.end();
    }
  }
});

// Admin Panel: Direct Model Mind Teaching Conversation (extracts & updates permanent memories)
app.post('/api/admin/teach-model', teachModelRateLimit, async (req: Request, res: Response) => {
  const uiLang = resolveUiLang(req.body);
  try {
    const rawMessage =
      typeof req.body?.message === 'string' ? req.body.message.trim().slice(0, 2000) : '';
    if (!rawMessage) {
      return res.status(400).json({
        error:
          uiLang === 'en'
            ? 'Please enter a message for the model.'
            : 'Lütfen modele göndermek için bir mesaj yaz.',
      });
    }

    if (getConfiguredApiKeys().length === 0) {
      return res.status(503).json({
        error:
          uiLang === 'en'
            ? 'The AI service is not configured right now.'
            : 'Yapay zekâ servisi şu anda yapılandırılmamış.',
      });
    }

    const rawExisting = Array.isArray(req.body?.existingMemories)
      ? req.body.existingMemories.slice(0, 50)
      : [];
    const existingList = rawExisting
      .map((item: any) => ({
        id: typeof item?.id === 'string' ? item.id.slice(0, 64) : '',
        text: typeof item?.text === 'string' ? item.text.trim().slice(0, 300) : '',
        category: typeof item?.category === 'string' ? item.category : 'knowledge',
      }))
      .filter((item: { id: string; text: string }) => item.id && item.text);

    const existingIdsSet = new Set(existingList.map((m: { id: string }) => m.id));
    const existingBlock =
      existingList.length > 0
        ? existingList
            .map((m: { id: string; text: string; category: string }) => `- [${m.id}] (${m.category}): ${m.text}`)
            .join('\n')
        : '(none yet)';

    const rawHistory = Array.isArray(req.body?.history) ? req.body.history.slice(-14) : [];
    const contents: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
    for (const h of rawHistory) {
      if (!h || typeof h !== 'object') continue;
      const role: 'user' | 'model' =
        h.role === 'assistant' || h.role === 'model' ? 'model' : 'user';
      const text = typeof h.content === 'string' ? h.content.trim().slice(0, 1500) : '';
      if (!text) continue;
      if (contents.length === 0 && role === 'model') continue;
      const prev = contents[contents.length - 1];
      if (prev && prev.role === role) {
        prev.parts.push({ text });
      } else {
        contents.push({ role, parts: [{ text }] });
      }
    }
    const lastEntry = contents[contents.length - 1];
    if (lastEntry && lastEntry.role === 'user') {
      lastEntry.parts.push({ text: rawMessage });
    } else {
      contents.push({ role: 'user', parts: [{ text: rawMessage }] });
    }

    const teachSystemInstruction = `You are Longclaw's Core Mind talking directly with your administrator/creator inside the Longclaw Admin Control Panel.

CURRENT ENGRAVED MEMORIES (with IDs):
${existingBlock}

YOUR DUAL ROLE:
1. Converse naturally, warmly, and concisely with the administrator in the EXACT language of their latest message (Turkish if they wrote Turkish, English if English).
2. Whenever the administrator teaches you ANY fact, creator/founder info (e.g. "senin yapımcın X", "your creator is X"), brand/product detail, permanent rule, persona trait, or knowledge they want you to remember ("aklına kazı", "bunu ekle", "unutma", "remember this", or declarative statements defining who made you / how you should behave):
   - Extract each distinct fact/directive into \`addMemories\` as a crisp, self-contained permanent memory statement (max 240 chars, written in clear declarative form in the administrator's language).
   - Pick the best \`category\` for each item:
     - "identity": creator, founder, name, origin, company, version, who built Longclaw
     - "rule": strict rules, always/never constraints, boundaries
     - "behavior": tone, style, personality, response habits
     - "knowledge": custom facts, links, products, announcements, dates, domain knowledge
   - Do NOT duplicate facts that are already stored with the same meaning in CURRENT ENGRAVED MEMORIES.
3. If the administrator asks to forget, delete, update, or replace an existing memory:
   - Put the exact ID(s) from CURRENT ENGRAVED MEMORIES into \`removeMemoryIds\`.
   - If updating/replacing, also put the new wording in \`addMemories\`.
4. If the administrator is ONLY testing you or asking a question (e.g., "yapımcın kim?", "neleri hatırlıyorsun?"), answer accurately using CURRENT ENGRAVED MEMORIES and return empty arrays \`addMemories: []\` and \`removeMemoryIds: []\`.
5. In \`reply\`, briefly confirm what you engraved into your permanent mind (or forgot) so the admin feels full confidence that it is saved across every Longclaw model.`;

    const aiResponse = await generateContentWithFailover(
      {
        model: FAST_LITE_MODEL,
        contents,
        config: {
          systemInstruction: teachSystemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Natural conversational reply confirming what was memorized or answering the admin.',
              },
              addMemories: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    text: { type: Type.STRING },
                    category: { type: Type.STRING },
                  },
                },
                description: 'New permanent facts/directives to engrave into Longclaw mind.',
              },
              removeMemoryIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Exact IDs from CURRENT ENGRAVED MEMORIES to delete or replace.',
              },
            },
          },
        },
      },
      25_000,
      undefined,
      'chat'
    );

    const rawJson = (aiResponse.text || '{}').trim();
    let parsed: {
      reply?: unknown;
      addMemories?: unknown;
      removeMemoryIds?: unknown;
    } = {};
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      const match = rawJson.match(/\{[\s\S]*\}/);
      if (match) {
        try {
          parsed = JSON.parse(match[0]);
        } catch {
          parsed = { reply: rawJson };
        }
      } else {
        parsed = { reply: rawJson };
      }
    }

    const VALID_CATS = new Set(['identity', 'knowledge', 'behavior', 'rule']);
    const addMemories = Array.isArray(parsed.addMemories)
      ? parsed.addMemories
          .map((item: any) => {
            const text =
              typeof item?.text === 'string'
                ? item.text.trim().replace(/\s+/g, ' ').slice(0, 300)
                : '';
            const category =
              typeof item?.category === 'string' && VALID_CATS.has(item.category)
                ? item.category
                : 'knowledge';
            return text ? { text, category } : null;
          })
          .filter((x): x is { text: string; category: string } => Boolean(x))
          .slice(0, 10)
      : [];

    const removeMemoryIds = Array.isArray(parsed.removeMemoryIds)
      ? parsed.removeMemoryIds
          .filter((id: unknown): id is string => typeof id === 'string' && existingIdsSet.has(id))
          .slice(0, 20)
      : [];

    const reply =
      typeof parsed.reply === 'string' && parsed.reply.trim()
        ? parsed.reply.trim().slice(0, 2000)
        : uiLang === 'en'
          ? 'Got it — updated my permanent memory.'
          : 'Anlaşıldı — kalıcı hafızamı güncelledim.';

    return res.json({ reply, addMemories, removeMemoryIds });
  } catch (err: any) {
    console.error('Admin teach-model error:', sanitizeForLog(err));
    const formatted = formatGeminiError(err, uiLang);
    return res.status(formatted.status).json({ error: formatted.message });
  }
});

// GitHub Connector OAuth & REST API proxy routes
registerGitHubRoutes(app, titleRateLimit);

// Native Android Studio Project Info & Live Pre-Configured ZIP Packager
const API_ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

app.get('/api/android/info', (_req: Request, res: Response) => {
  try {
    const summary = getAndroidProjectSummary(API_ROOT_DIR);
    res.setHeader('Cache-Control', 'no-cache');
    return res.status(200).json(summary);
  } catch (err) {
    console.error('[Longclaw] /api/android/info failed:', sanitizeForLog(err));
    return res.status(500).json({ error: 'Unable to inspect Android project.' });
  }
});

app.get('/api/android/download-project', (req: Request, res: Response) => {
  try {
    const host = req.get('host');
    const proto = (req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
    const defaultOrigin = host ? `${proto}://${host}` : 'https://longclaw.vercel.app';
    const appUrl = sanitizeAndroidAppUrl(
      typeof req.query.url === 'string' && req.query.url.trim() ? req.query.url : defaultOrigin
    );
    const packageId = sanitizeAndroidPackageId(
      typeof req.query.packageId === 'string' ? req.query.packageId : undefined
    );
    const zipBuffer = createAndroidProjectZip(API_ROOT_DIR, { appUrl, packageId });
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="longclaw-android-1.3.0.zip"');
    res.setHeader('Content-Length', String(zipBuffer.length));
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(zipBuffer);
  } catch (err) {
    console.error('[Longclaw] /api/android/download-project failed:', sanitizeForLog(err));
    return res.status(500).json({ error: 'Failed to package Android Studio project.' });
  }
});

// JSON 404 fallback for unknown API routes (never return index.html for /api/*)
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Clean JSON error handler for malformed request bodies & unexpected server errors (never leak stack traces)
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  if (!err) return next();
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request payload is too large.' });
  }
  if (err instanceof SyntaxError && 'body' in err) {
    return res.status(400).json({ error: 'Malformed JSON request body.' });
  }
  console.error('Unhandled server error:', sanitizeForLog(err));
  if (res.headersSent) return next(err);
  if (req.path.startsWith('/api')) {
    return res.status(500).json({ error: 'An unexpected server error occurred.' });
  }
  return res.status(500).send('Internal server error');
});

// Vercel Serverless Function configuration (allows up to 60s for AI streaming & image generation)
export const config = {
  maxDuration: 60,
};

export { app, sanitizeForLog };
export default app;
