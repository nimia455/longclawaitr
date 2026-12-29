import { EventEmitter } from 'node:events';

export type UsageCategory = 'text' | 'image' | 'voice';
export type ModelHealthStatus = 'available' | 'cooldown' | 'exhausted' | 'unconfigured';

export interface UsageMetadataLike {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
  thoughtsTokenCount?: number;
  cachedContentTokenCount?: number;
}

export interface RecentApiEvent {
  id: string;
  timestamp: number;
  endpoint: 'chat' | 'image' | 'transcribe' | 'voice-chat' | 'tts' | 'workspace' | 'os-agent';
  modelId: string;
  publicModel?: string;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  totalTokens: number;
  neuronsUsed?: number;
  latencyMs: number;
  ok: boolean;
  statusCode?: number;
  note?: string;
}

export interface ModelQuotaConfig {
  id: string;
  displayName: string;
  provider: string;
  role: string;
  roleTr: string;
  category: UsageCategory;
  unit: 'tokens' | 'neurons' | 'requests';
  rpmLimit: number;
  dailyRequestLimit: number;
  dailyTokenLimit?: number;
  dailyNeuronLimit?: number;
}

export interface ModelUsageSnapshot {
  id: string;
  displayName: string;
  provider: string;
  role: string;
  roleTr: string;
  category: UsageCategory;
  unit: 'tokens' | 'neurons' | 'requests';
  configured: boolean;
  status: ModelHealthStatus;
  cooldownRemainingSec: number;
  requestsToday: number;
  requestsLastMinute: number;
  errorsToday: number;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  totalTokens: number;
  tokensLastMinute: number;
  neuronsUsed: number;
  rpmLimit: number;
  rpmRemaining: number;
  dailyQuotaLimit: number;
  dailyQuotaUsed: number;
  dailyQuotaRemaining: number;
  dailyQuotaUnit: 'requests' | 'tokens' | 'neurons';
  quotaPercentUsed: number;
  avgLatencyMs: number;
  lastUsedAt: number | null;
}

export interface UsageSnapshot {
  updatedAt: number;
  utcDay: string;
  resetsAtUtc: string;
  secondsUntilReset: number;
  totals: {
    totalTokens: number;
    inputTokens: number;
    outputTokens: number;
    thoughtTokens: number;
    requestsToday: number;
    requestsLastMinute: number;
    imagesToday: number;
    errorsToday: number;
  };
  imageCooldown: {
    active: boolean;
    remainingSec: number;
    intervalSec: number;
  };
  models: ModelUsageSnapshot[];
  recentEvents: RecentApiEvent[];
}

interface InternalModelStats {
  requestsToday: number;
  errorsToday: number;
  inputTokens: number;
  outputTokens: number;
  thoughtTokens: number;
  totalTokens: number;
  neuronsUsed: number;
  totalLatencyMs: number;
  latencySamples: number;
  lastUsedAt: number | null;
  exhaustedToday: boolean;
  cooldownUntilMs: number;
  minuteEvents: Array<{ ts: number; tokens: number }>;
}

const MODEL_REGISTRY: ModelQuotaConfig[] = [
  {
    id: 'gemini-4-hydrogen',
    displayName: 'Longclaw Hydrogen (Clana & UltraCode)',
    provider: 'Longclaw',
    role: 'Deep reasoning, Clana, UltraCode 1.1 & Clawing 1.3 Ultra',
    roleTr: 'Derin düşünme, Clana, UltraCode 1.1 ve Clawing 1.3 Ultra',
    category: 'text',
    unit: 'tokens',
    rpmLimit: 15,
    dailyRequestLimit: 1000,
    dailyTokenLimit: 1_000_000,
  },
  {
    id: 'gemini-helium',
    displayName: 'Longclaw Helium (Shina)',
    provider: 'Longclaw',
    role: 'Fast creative chat, URL context & light multimodal',
    roleTr: 'Hızlı yaratıcı sohbet, URL okuma ve hafif çoklu ortam',
    category: 'text',
    unit: 'tokens',
    rpmLimit: 20,
    dailyRequestLimit: 1500,
    dailyTokenLimit: 1_500_000,
  },
  {
    id: 'gemini-3.5-flash-lite',
    displayName: 'Longclaw Instant Lite',
    provider: 'Longclaw',
    role: 'Instant replies, semantic routing, memory & Bot',
    roleTr: 'Anlık yanıtlar, akıllı yönlendirme, hafıza ve Bot',
    category: 'text',
    unit: 'tokens',
    rpmLimit: 30,
    dailyRequestLimit: 1500,
    dailyTokenLimit: 1_500_000,
  },
  {
    id: '@cf/black-forest-labs/flux-1-schnell',
    displayName: 'FLUX.1-schnell / FLUX.2-dev',
    provider: 'Cloudflare Workers AI',
    role: 'Text-to-image & native image editing',
    roleTr: 'Görsel üretimi ve düzenleme',
    category: 'image',
    unit: 'neurons',
    rpmLimit: 12,
    dailyRequestLimit: 200,
    dailyNeuronLimit: 10_000,
  },
  {
    id: 'ai-horde-gpu',
    displayName: 'AI Horde Cluster',
    provider: 'Distributed GPU',
    role: 'Zero-key image fallback (30s cooldown)',
    roleTr: 'Ücretsiz yedek görsel motoru (30 sn aralık)',
    category: 'image',
    unit: 'requests',
    rpmLimit: 2,
    dailyRequestLimit: 120,
  },
  {
    id: 'gemini-3.5-transcribe',
    displayName: 'Gemini 3.5 Transcribe',
    provider: 'Google AI',
    role: 'Voice recording speech-to-text',
    roleTr: 'Ses kaydını yazıya çevirme',
    category: 'voice',
    unit: 'tokens',
    rpmLimit: 15,
    dailyRequestLimit: 500,
    dailyTokenLimit: 500_000,
  },
  {
    id: 'gemini-3.8-flash-lite-tts',
    displayName: 'Gemini 3.8 Flash TTS',
    provider: 'Google AI',
    role: 'Natural speech synthesis output',
    roleTr: 'Doğal sesli yanıt sentezi',
    category: 'voice',
    unit: 'tokens',
    rpmLimit: 15,
    dailyRequestLimit: 500,
    dailyTokenLimit: 500_000,
  },
];

function getUtcDayString(now = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
}

function getNextUtcMidnightIso(now = Date.now()): { iso: string; secondsUntilReset: number } {
  const d = new Date(now);
  const nextMidnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 0, 0, 0);
  return {
    iso: new Date(nextMidnight).toISOString(),
    secondsUntilReset: Math.max(0, Math.ceil((nextMidnight - now) / 1000)),
  };
}

function normalizeTrackedModelId(rawModelId: string): string {
  const m = String(rawModelId || '').trim().toLowerCase();
  if (m.includes('flux-1-schnell') || m.includes('flux-2-dev') || m.startsWith('@cf/')) {
    return '@cf/black-forest-labs/flux-1-schnell';
  }
  if (m.includes('flash-lite-tts') || m.includes('flash-tts')) {
    return 'gemini-3.8-flash-lite-tts';
  }
  if (m.includes('transcribe')) {
    return 'gemini-3.5-transcribe';
  }
  if (m.includes('helium')) {
    return 'gemini-helium';
  }
  if (m.includes('flash-lite') || m.includes('decision') || m.includes('embedding')) {
    return 'gemini-3.5-flash-lite';
  }
  if (m.includes('hydrogen') || m.includes('gemini-4')) {
    return 'gemini-4-hydrogen';
  }
  if (m.includes('horde')) {
    return 'ai-horde-gpu';
  }
  return rawModelId;
}

function createEmptyStats(): InternalModelStats {
  return {
    requestsToday: 0,
    errorsToday: 0,
    inputTokens: 0,
    outputTokens: 0,
    thoughtTokens: 0,
    totalTokens: 0,
    neuronsUsed: 0,
    totalLatencyMs: 0,
    latencySamples: 0,
    lastUsedAt: null,
    exhaustedToday: false,
    cooldownUntilMs: 0,
    minuteEvents: [],
  };
}

class ApiUsageTracker {
  private utcDay: string = getUtcDayString();
  private statsByModel = new Map<string, InternalModelStats>();
  private recentEvents: RecentApiEvent[] = [];
  private emitter = new EventEmitter();
  private eventSeq = 0;

  constructor() {
    this.emitter.setMaxListeners(100);
    for (const cfg of MODEL_REGISTRY) {
      this.statsByModel.set(cfg.id, createEmptyStats());
    }
  }

  private ensureCurrentUtcDay() {
    const today = getUtcDayString();
    if (today !== this.utcDay) {
      this.utcDay = today;
      for (const cfg of MODEL_REGISTRY) {
        this.statsByModel.set(cfg.id, createEmptyStats());
      }
      this.recentEvents = [];
    }
  }

  private getOrCreateStats(modelId: string): InternalModelStats {
    this.ensureCurrentUtcDay();
    const canonical = normalizeTrackedModelId(modelId);
    let existing = this.statsByModel.get(canonical);
    if (!existing) {
      existing = createEmptyStats();
      this.statsByModel.set(canonical, existing);
    }
    return existing;
  }

  private pruneMinuteEvents(stats: InternalModelStats, now: number) {
    const cutoff = now - 60_000;
    if (stats.minuteEvents.length > 0 && stats.minuteEvents[0].ts < cutoff) {
      stats.minuteEvents = stats.minuteEvents.filter((e) => e.ts >= cutoff);
    }
  }

  public recordGeminiUsage(params: {
    endpoint: RecentApiEvent['endpoint'];
    modelId: string;
    publicModel?: string;
    usageMetadata?: UsageMetadataLike | null;
    latencyMs: number;
    ok: boolean;
    statusCode?: number;
    note?: string;
  }) {
    const now = Date.now();
    const canonical = normalizeTrackedModelId(params.modelId);
    const stats = this.getOrCreateStats(canonical);

    const inputTokens = Math.max(0, Math.round(Number(params.usageMetadata?.promptTokenCount) || 0));
    const outputTokens = Math.max(
      0,
      Math.round(Number(params.usageMetadata?.candidatesTokenCount) || 0)
    );
    const thoughtTokens = Math.max(
      0,
      Math.round(Number(params.usageMetadata?.thoughtsTokenCount) || 0)
    );
    const reportedTotal = Math.max(
      0,
      Math.round(Number(params.usageMetadata?.totalTokenCount) || 0)
    );
    const totalTokens = reportedTotal > 0 ? reportedTotal : inputTokens + outputTokens + thoughtTokens;

    stats.requestsToday += 1;
    if (!params.ok) {
      stats.errorsToday += 1;
    }
    stats.inputTokens += inputTokens;
    stats.outputTokens += outputTokens;
    stats.thoughtTokens += thoughtTokens;
    stats.totalTokens += totalTokens;
    if (params.latencyMs > 0) {
      stats.totalLatencyMs += params.latencyMs;
      stats.latencySamples += 1;
    }
    stats.lastUsedAt = now;
    stats.minuteEvents.push({ ts: now, tokens: totalTokens });
    this.pruneMinuteEvents(stats, now);

    this.pushEvent({
      id: `evt_${now}_${++this.eventSeq}`,
      timestamp: now,
      endpoint: params.endpoint,
      modelId: canonical,
      publicModel: params.publicModel,
      inputTokens,
      outputTokens,
      thoughtTokens,
      totalTokens,
      latencyMs: Math.max(0, Math.round(params.latencyMs)),
      ok: params.ok,
      statusCode: params.statusCode,
      note: params.note,
    });

    this.emitUpdate();
  }

  public recordImageUsage(params: {
    provider: 'cloudflare' | 'ai-horde';
    modelId: string;
    neuronsUsed?: number;
    latencyMs: number;
    ok: boolean;
    statusCode?: number;
    dailyExhausted?: boolean;
    note?: string;
  }) {
    const now = Date.now();
    const canonical =
      params.provider === 'cloudflare'
        ? '@cf/black-forest-labs/flux-1-schnell'
        : 'ai-horde-gpu';
    const stats = this.getOrCreateStats(canonical);

    if (params.ok) {
      stats.requestsToday += 1;
      stats.neuronsUsed += Math.max(0, Math.round(params.neuronsUsed || 0));
      if (params.latencyMs > 0) {
        stats.totalLatencyMs += params.latencyMs;
        stats.latencySamples += 1;
      }
      stats.minuteEvents.push({ ts: now, tokens: 0 });
    } else {
      stats.errorsToday += 1;
      if (params.dailyExhausted) {
        stats.exhaustedToday = true;
      }
    }
    stats.lastUsedAt = now;
    this.pruneMinuteEvents(stats, now);

    this.pushEvent({
      id: `evt_${now}_${++this.eventSeq}`,
      timestamp: now,
      endpoint: 'image',
      modelId: canonical,
      publicModel: params.modelId,
      inputTokens: 0,
      outputTokens: 0,
      thoughtTokens: 0,
      totalTokens: 0,
      neuronsUsed: params.neuronsUsed,
      latencyMs: Math.max(0, Math.round(params.latencyMs)),
      ok: params.ok,
      statusCode: params.statusCode,
      note: params.note,
    });

    this.emitUpdate();
  }

  public markModelCooldown(modelId: string, cooldownUntilMs: number, exhaustedDaily = false) {
    const stats = this.getOrCreateStats(modelId);
    stats.cooldownUntilMs = Math.max(stats.cooldownUntilMs, cooldownUntilMs);
    if (exhaustedDaily) {
      stats.exhaustedToday = true;
    }
    this.emitUpdate();
  }

  public clearModelCooldown(modelId: string) {
    const stats = this.getOrCreateStats(modelId);
    if (stats.cooldownUntilMs > 0) {
      stats.cooldownUntilMs = 0;
    }
  }

  public resetSessionCounters() {
    this.ensureCurrentUtcDay();
    for (const cfg of MODEL_REGISTRY) {
      const prev = this.statsByModel.get(cfg.id);
      const fresh = createEmptyStats();
      if (prev) {
        fresh.cooldownUntilMs = prev.cooldownUntilMs;
        fresh.exhaustedToday = prev.exhaustedToday;
      }
      this.statsByModel.set(cfg.id, fresh);
    }
    this.recentEvents = [];
    this.emitUpdate();
  }

  private pushEvent(evt: RecentApiEvent) {
    this.recentEvents.unshift(evt);
    if (this.recentEvents.length > 20) {
      this.recentEvents.length = 20;
    }
  }

  public subscribe(listener: () => void): () => void {
    this.emitter.on('update', listener);
    return () => {
      this.emitter.off('update', listener);
    };
  }

  private emitUpdate() {
    this.emitter.emit('update');
  }

  public getSnapshot(context: {
    geminiConfigured: boolean;
    cloudflareConfigured: boolean;
    keyCooldownByModel?: (modelId: string) => number;
    imageCooldownRemainingSec: number;
    imageCooldownIntervalSec: number;
  }): UsageSnapshot {
    this.ensureCurrentUtcDay();
    const now = Date.now();
    const { iso: resetsAtUtc, secondsUntilReset } = getNextUtcMidnightIso(now);

    let totalTokens = 0;
    let inputTokens = 0;
    let outputTokens = 0;
    let thoughtTokens = 0;
    let requestsToday = 0;
    let requestsLastMinute = 0;
    let imagesToday = 0;
    let errorsToday = 0;

    const models: ModelUsageSnapshot[] = MODEL_REGISTRY.map((cfg) => {
      const stats = this.statsByModel.get(cfg.id) || createEmptyStats();
      this.pruneMinuteEvents(stats, now);

      const configured =
        cfg.id.startsWith('gemini-')
          ? context.geminiConfigured
          : cfg.provider === 'Cloudflare Workers AI'
            ? context.cloudflareConfigured
            : true;

      const reqLastMin = stats.minuteEvents.length;
      const tokensLastMin = stats.minuteEvents.reduce((acc, e) => acc + e.tokens, 0);

      const externalCooldownUntil = context.keyCooldownByModel?.(cfg.id) || 0;
      const effectiveCooldownUntil = Math.max(stats.cooldownUntilMs, externalCooldownUntil);
      const modelCooldownSec =
        effectiveCooldownUntil > now ? Math.ceil((effectiveCooldownUntil - now) / 1000) : 0;

      // For AI Horde, also reflect per-client 30s image cooldown if active
      const cooldownRemainingSec =
        cfg.id === 'ai-horde-gpu'
          ? Math.max(modelCooldownSec, context.imageCooldownRemainingSec)
          : modelCooldownSec;

      let dailyQuotaLimit = cfg.dailyRequestLimit;
      let dailyQuotaUsed = stats.requestsToday;
      let dailyQuotaUnit: 'requests' | 'tokens' | 'neurons' = 'requests';

      if (cfg.dailyNeuronLimit) {
        dailyQuotaLimit = cfg.dailyNeuronLimit;
        dailyQuotaUsed = stats.exhaustedToday ? cfg.dailyNeuronLimit : stats.neuronsUsed;
        dailyQuotaUnit = 'neurons';
      } else if (cfg.dailyTokenLimit) {
        dailyQuotaLimit = cfg.dailyTokenLimit;
        dailyQuotaUsed = stats.totalTokens;
        dailyQuotaUnit = 'tokens';
      }

      const dailyQuotaRemaining = Math.max(0, dailyQuotaLimit - dailyQuotaUsed);
      const quotaPercentUsed =
        dailyQuotaLimit > 0
          ? Math.min(100, Math.round((dailyQuotaUsed / dailyQuotaLimit) * 1000) / 10)
          : 0;

      let status: ModelHealthStatus = 'available';
      if (!configured) {
        status = 'unconfigured';
      } else if (stats.exhaustedToday || dailyQuotaRemaining === 0) {
        status = 'exhausted';
      } else if (cooldownRemainingSec > 0 || reqLastMin >= cfg.rpmLimit) {
        status = 'cooldown';
      }

      totalTokens += stats.totalTokens;
      inputTokens += stats.inputTokens;
      outputTokens += stats.outputTokens;
      thoughtTokens += stats.thoughtTokens;
      requestsToday += stats.requestsToday;
      requestsLastMinute += reqLastMin;
      errorsToday += stats.errorsToday;
      if (cfg.category === 'image') {
        imagesToday += stats.requestsToday;
      }

      return {
        id: cfg.id,
        displayName: cfg.displayName,
        provider: cfg.provider,
        role: cfg.role,
        roleTr: cfg.roleTr,
        category: cfg.category,
        unit: cfg.unit,
        configured,
        status,
        cooldownRemainingSec,
        requestsToday: stats.requestsToday,
        requestsLastMinute: reqLastMin,
        errorsToday: stats.errorsToday,
        inputTokens: stats.inputTokens,
        outputTokens: stats.outputTokens,
        thoughtTokens: stats.thoughtTokens,
        totalTokens: stats.totalTokens,
        tokensLastMinute: tokensLastMin,
        neuronsUsed: stats.exhaustedToday && cfg.dailyNeuronLimit ? cfg.dailyNeuronLimit : stats.neuronsUsed,
        rpmLimit: cfg.rpmLimit,
        rpmRemaining: Math.max(0, cfg.rpmLimit - reqLastMin),
        dailyQuotaLimit,
        dailyQuotaUsed,
        dailyQuotaRemaining,
        dailyQuotaUnit,
        quotaPercentUsed,
        avgLatencyMs:
          stats.latencySamples > 0 ? Math.round(stats.totalLatencyMs / stats.latencySamples) : 0,
        lastUsedAt: stats.lastUsedAt,
      };
    });

    return {
      updatedAt: now,
      utcDay: this.utcDay,
      resetsAtUtc,
      secondsUntilReset,
      totals: {
        totalTokens,
        inputTokens,
        outputTokens,
        thoughtTokens,
        requestsToday,
        requestsLastMinute,
        imagesToday,
        errorsToday,
      },
      imageCooldown: {
        active: context.imageCooldownRemainingSec > 0,
        remainingSec: context.imageCooldownRemainingSec,
        intervalSec: context.imageCooldownIntervalSec,
      },
      models,
      recentEvents: this.recentEvents.slice(0, 12),
    };
  }
}

export const usageTracker = new ApiUsageTracker();
