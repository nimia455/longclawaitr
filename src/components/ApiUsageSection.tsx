import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, RotateCcw, AlertCircle } from 'lucide-react';
import { apiUrl, getStaticHostNotice, isStaticHostErrorResponse, isStaticHostWithoutBackend } from '../lib/api';
import { Language } from '../lib/i18n';

export type UsageCategory = 'text' | 'image' | 'voice';
export type ModelHealthStatus = 'available' | 'cooldown' | 'exhausted' | 'unconfigured';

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

interface ApiUsageSectionProps {
  lang: Language;
  active: boolean;
}

type FilterTab = 'all' | UsageCategory;

function formatCompactNumber(value: number, locale: string): string {
  if (!Number.isFinite(value)) return '0';
  if (value >= 1_000_000) {
    return `${(value / 1_000_000).toLocaleString(locale, {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    })}M`;
  }
  return Math.round(value).toLocaleString(locale);
}

function formatResetCountdown(seconds: number, isTr: boolean): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  if (isTr) {
    return hours > 0 ? `${hours} sa ${mins} dk` : `${mins} dk`;
  }
  return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
}

function formatEventTime(ts: number, locale: string): string {
  try {
    return new Date(ts).toLocaleTimeString(locale, {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '--:--:--';
  }
}

function formatEndpointLabel(endpoint: RecentApiEvent['endpoint'], isTr: boolean): string {
  switch (endpoint) {
    case 'chat':
      return isTr ? 'Sohbet' : 'Chat';
    case 'image':
      return isTr ? 'Görsel' : 'Image';
    case 'transcribe':
      return isTr ? 'Ses Yazıya' : 'Transcribe';
    case 'voice-chat':
      return isTr ? 'Sesli Sohbet' : 'Voice Chat';
    case 'tts':
      return isTr ? 'Seslendirme' : 'Speech TTS';
    case 'workspace':
      return isTr ? 'Workspace' : 'Workspace';
    case 'os-agent':
      return 'Longclaw Bot';
  }
}

function formatShortModelName(modelId: string, publicModel?: string): string {
  const publicNameMap: Record<string, string> = {
    'longclaw-auto': 'Longclaw Auto',
    'longclaw-shina': 'Longclaw Shina',
    'longclaw-clana': 'Longclaw Clana',
    'longclaw-ultracode-1.1': 'LongClaw UltraCode 1.1',
    'longclaw-ultracode-1': 'LongClaw UltraCode 1',
    'longclaw-clawing-1.3-ultra': 'Longclaw Clawing 1.3 Ultra',
    'longclaw-clawing-1.3-pro': 'Longclaw Clawing 1.3 Pro',
    'longclaw-clawing-1.3-low': 'Longclaw Clawing 1.3 Low',
    'longclaw-clawing-1.2-ultra': 'Longclaw Clawing 1.2 Ultra',
    'longclaw-clawing-1.2-pro': 'Longclaw Clawing 1.2 Pro',
    'longclaw-clawing-1.1-ultra': 'Longclaw Clawing 1.1 Ultra',
    'longclaw-clawing-1.1-pro': 'Longclaw Clawing 1.1 Pro',
    'longclaw-clawing-1-pro': 'Longclaw Clawing 1 Pro',
    'longclaw-clawing-1.1-low': 'Longclaw Clawing 1.1 Low',
    'longclaw-clawing-1.1': 'Longclaw Clawing 1.1',
  };
  if (publicModel && publicModel in publicNameMap) {
    return publicNameMap[publicModel];
  }
  if (publicModel === 'Longclaw Bot') return 'Longclaw Clawing 1.3 Low';
  if (modelId.includes('flux-1-schnell')) return 'FLUX.1-schnell';
  if (modelId.includes('flux-2-dev')) return 'FLUX.2-dev';
  if (modelId === 'ai-horde-gpu') return 'AI Horde';
  if (modelId === 'gemini-4-hydrogen') return 'Longclaw Clawing 1.3';
  if (modelId === 'gemini-3.1-flash-lite') return 'Longclaw Clawing 1.3 Low';
  if (modelId === 'gemini-3.5-transcribe') return 'Gemini 3.5 Transcribe';
  if (modelId.includes('tts')) return 'Gemini 3.8 TTS';
  return modelId;
}

export function ApiUsageSection({ lang, active }: ApiUsageSectionProps) {
  const isTr = lang === 'tr';
  const locale = isTr ? 'tr-TR' : 'en-US';

  const [snapshot, setSnapshot] = useState<UsageSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);
  const [filter, setFilter] = useState<FilterTab>('all');

  const pollTimerRef = useRef<number | null>(null);

  const fetchSnapshot = useCallback(
    async (isManual = false) => {
      if (isStaticHostWithoutBackend()) {
        setError(getStaticHostNotice(lang));
        setLoading(false);
        return;
      }
      if (isManual) setRefreshing(true);
      try {
        const res = await fetch(apiUrl('/api/usage'), {
          method: 'GET',
          headers: { Accept: 'application/json' },
        });
        if (isStaticHostErrorResponse(res)) {
          throw new Error(getStaticHostNotice(lang));
        }
        if (!res.ok) {
          throw new Error(
            isTr
              ? `Kullanım verileri alınamadı (HTTP ${res.status}).`
              : `Could not load usage metrics (HTTP ${res.status}).`
          );
        }
        const data = (await res.json()) as UsageSnapshot;
        setSnapshot(data);
        setError(null);
      } catch (err: any) {
        setError(
          err?.message ||
            (isTr
              ? 'Gerçek zamanlı kullanım verilerine şu an ulaşılamıyor.'
              : 'Unable to reach real-time usage statistics right now.')
        );
      } finally {
        setLoading(false);
        if (isManual) setRefreshing(false);
      }
    },
    [isTr, lang]
  );

  useEffect(() => {
    if (!active) return;

    let cancelled = false;
    let eventSource: EventSource | null = null;

    const startFallbackPolling = () => {
      if (pollTimerRef.current !== null) return;
      pollTimerRef.current = window.setInterval(() => {
        if (!cancelled) {
          void fetchSnapshot(false);
        }
      }, 3000);
    };

    const stopFallbackPolling = () => {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current);
        pollTimerRef.current = null;
      }
    };

    void fetchSnapshot(false);

    if (!isStaticHostWithoutBackend() && typeof EventSource !== 'undefined') {
      try {
        eventSource = new EventSource(apiUrl('/api/usage/stream'));
        eventSource.onopen = () => {
          if (!cancelled) {
            setStreamConnected(true);
            setError(null);
            stopFallbackPolling();
          }
        };
        eventSource.onmessage = (evt) => {
          if (cancelled || !evt.data) return;
          try {
            const parsed = JSON.parse(evt.data) as UsageSnapshot;
            setSnapshot(parsed);
            setLoading(false);
            setError(null);
          } catch {
            // Ignore malformed SSE keep-alive frames
          }
        };
        eventSource.onerror = () => {
          if (!cancelled) {
            setStreamConnected(false);
            startFallbackPolling();
          }
        };
      } catch {
        startFallbackPolling();
      }
    } else {
      startFallbackPolling();
    }

    return () => {
      cancelled = true;
      setStreamConnected(false);
      stopFallbackPolling();
      if (eventSource) {
        eventSource.close();
      }
    };
  }, [active, fetchSnapshot]);

  const handleReset = async () => {
    if (resetting || isStaticHostWithoutBackend()) return;
    setResetting(true);
    try {
      const res = await fetch(apiUrl('/api/usage/reset'), { method: 'POST' });
      if (!res.ok) {
        throw new Error(
          isTr
            ? `Sayaçlar sıfırlanamadı (HTTP ${res.status}).`
            : `Could not reset counters (HTTP ${res.status}).`
        );
      }
      const data = (await res.json()) as UsageSnapshot;
      setSnapshot(data);
      setError(null);
    } catch (err: any) {
      setError(
        err?.message ||
          (isTr ? 'Sayaçlar şu anda sıfırlanamadı.' : 'Could not reset usage counters right now.')
      );
    } finally {
      setResetting(false);
    }
  };

  const filteredModels = useMemo(() => {
    if (!snapshot) return [];
    if (filter === 'all') return snapshot.models;
    return snapshot.models.filter((m) => m.category === filter);
  }, [snapshot, filter]);

  const quotaHealthSummary = useMemo(() => {
    if (!snapshot) return { available: 0, total: 0, constrained: 0 };
    const configured = snapshot.models.filter((m) => m.configured);
    const available = configured.filter((m) => m.status === 'available').length;
    const constrained = configured.filter(
      (m) => m.status === 'exhausted' || m.status === 'cooldown'
    ).length;
    return { available, total: configured.length, constrained };
  }, [snapshot]);

  const renderStatusText = (model: ModelUsageSnapshot) => {
    if (!model.configured || model.status === 'unconfigured') {
      return (
        <span className="text-xs text-[var(--mut)] whitespace-nowrap shrink-0">
          {isTr ? 'Yapılandırılmadı' : 'Not configured'}
        </span>
      );
    }
    if (model.status === 'exhausted') {
      return (
        <span className="text-xs font-semibold text-rose-600 dark:text-rose-400 whitespace-nowrap shrink-0">
          {isTr ? 'Günlük kota doldu' : 'Daily quota reached'}
        </span>
      );
    }
    if (model.status === 'cooldown') {
      return (
        <span className="text-xs font-medium text-amber-600 dark:text-amber-400 tabular-nums whitespace-nowrap shrink-0">
          {model.cooldownRemainingSec > 0
            ? isTr
              ? `Beklemede · ${model.cooldownRemainingSec} sn`
              : `Cooldown · ${model.cooldownRemainingSec}s`
            : isTr
              ? 'Dakika sınırında'
              : 'Minute limit'}
        </span>
      );
    }
    return (
      <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400 whitespace-nowrap shrink-0">
        {isTr ? 'Kullanılabilir' : 'Available'}
      </span>
    );
  };

  if (loading && !snapshot) {
    return (
      <div className="space-y-6" aria-busy="true">
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-2">
            <div className="h-4 w-44 rounded bg-[var(--surf)] animate-pulse" />
            <div className="h-3 w-64 rounded bg-[var(--surf)] animate-pulse" />
          </div>
          <div className="h-8 w-24 rounded-full bg-[var(--surf)] animate-pulse" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-[var(--bd)]/75">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="space-y-2">
              <div className="h-3 w-20 rounded bg-[var(--surf)] animate-pulse" />
              <div className="h-6 w-24 rounded bg-[var(--surf)] animate-pulse" />
              <div className="h-3 w-28 rounded bg-[var(--surf)] animate-pulse" />
            </div>
          ))}
        </div>
        <div className="divide-y divide-[var(--bd)]/75 border-y border-[var(--bd)]/75">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="py-3.5 space-y-2.5">
              <div className="flex justify-between gap-4">
                <div className="h-4 w-48 rounded bg-[var(--surf)] animate-pulse" />
                <div className="h-4 w-20 rounded bg-[var(--surf)] animate-pulse" />
              </div>
              <div className="h-1.5 w-full rounded bg-[var(--surf)] animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Section header & live utility controls */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[var(--tx)]">
            {isTr ? 'Gerçek zamanlı API kullanımı ve kota' : 'Real-time API usage & quota'}
          </h3>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--mut)] mt-0.5">
            <span
              className={
                streamConnected
                  ? 'inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium'
                  : undefined
              }
            >
              {streamConnected && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              )}
              {streamConnected
                ? isTr
                  ? 'Canlı akış'
                  : 'Live stream'
                : isTr
                  ? 'Otomatik yenileme'
                  : 'Auto-refresh'}
            </span>
            {snapshot && (
              <>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {isTr
                    ? `Güncellendi ${formatEventTime(snapshot.updatedAt, locale)}`
                    : `Updated ${formatEventTime(snapshot.updatedAt, locale)}`}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">
                  {isTr
                    ? `00:00 UTC sıfırlama (${formatResetCountdown(snapshot.secondsUntilReset, true)})`
                    : `Resets 00:00 UTC (${formatResetCountdown(snapshot.secondsUntilReset, false)})`}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void fetchSnapshot(true)}
            disabled={refreshing}
            className="btn-3d-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{isTr ? 'Yenile' : 'Refresh'}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleReset()}
            disabled={resetting || !snapshot}
            className="btn-3d-soft inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{isTr ? 'Sıfırla' : 'Reset'}</span>
          </button>
        </div>
      </div>

      {/* Error state */}
      {error && (
        <div className="flex items-start justify-between gap-3 py-3 border-y border-rose-500/30 text-xs text-rose-600 dark:text-rose-400">
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => void fetchSnapshot(true)}
            className="font-medium underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isTr ? 'Tekrar dene' : 'Retry'}
          </button>
        </div>
      )}

      {snapshot && (
        <>
          {/* 4-column flat hairline KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-x-5 gap-y-4 py-4 border-y border-[var(--bd)]/80">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[var(--mut)]">
                {isTr ? 'Toplam token' : 'Total tokens'}
              </p>
              <p className="tabular-nums text-xl font-semibold tracking-tight text-[var(--tx)] mt-1">
                {formatCompactNumber(snapshot.totals.totalTokens, locale)}
              </p>
              <p className="tabular-nums text-[11px] text-[var(--mut)] mt-0.5 truncate">
                {isTr
                  ? `Giriş ${formatCompactNumber(snapshot.totals.inputTokens, locale)} · Çıkış ${formatCompactNumber(snapshot.totals.outputTokens, locale)}`
                  : `In ${formatCompactNumber(snapshot.totals.inputTokens, locale)} · Out ${formatCompactNumber(snapshot.totals.outputTokens, locale)}`}
              </p>
            </div>

            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[var(--mut)]">
                {isTr ? 'Bugünkü istek' : 'Requests today'}
              </p>
              <p className="tabular-nums text-xl font-semibold tracking-tight text-[var(--tx)] mt-1">
                {snapshot.totals.requestsToday.toLocaleString(locale)}
              </p>
              <p className="tabular-nums text-[11px] text-[var(--mut)] mt-0.5 truncate">
                {isTr
                  ? `${snapshot.totals.requestsLastMinute} istek / dk`
                  : `${snapshot.totals.requestsLastMinute} req / min`}
                {snapshot.totals.errorsToday > 0
                  ? ` · ${snapshot.totals.errorsToday} ${isTr ? 'hata' : 'err'}`
                  : ''}
              </p>
            </div>

            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[var(--mut)]">
                {isTr ? 'Üretilen görsel' : 'Images generated'}
              </p>
              <p className="tabular-nums text-xl font-semibold tracking-tight text-[var(--tx)] mt-1">
                {snapshot.totals.imagesToday.toLocaleString(locale)}
              </p>
              <p className="tabular-nums text-[11px] text-[var(--mut)] mt-0.5 truncate">
                {snapshot.imageCooldown.active
                  ? isTr
                    ? `Bekleme: ${snapshot.imageCooldown.remainingSec} sn`
                    : `Cooldown: ${snapshot.imageCooldown.remainingSec}s`
                  : isTr
                    ? `Hazır (${snapshot.imageCooldown.intervalSec} sn aralık)`
                    : `Ready (${snapshot.imageCooldown.intervalSec}s limit)`}
              </p>
            </div>

            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[var(--mut)]">
                {isTr ? 'Model kotası' : 'Model availability'}
              </p>
              <p className="tabular-nums text-xl font-semibold tracking-tight text-[var(--tx)] mt-1">
                {quotaHealthSummary.available} / {quotaHealthSummary.total}
              </p>
              <p className="text-[11px] text-[var(--mut)] mt-0.5 truncate">
                {quotaHealthSummary.constrained > 0
                  ? isTr
                    ? `${quotaHealthSummary.constrained} model sınırlı`
                    : `${quotaHealthSummary.constrained} model constrained`
                  : isTr
                    ? 'Tüm modeller hazır'
                    : 'All models nominal'}
              </p>
            </div>
          </div>

          {/* Integrated AI models breakdown */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <h4 className="text-xs font-semibold text-[var(--tx)]">
                {isTr ? 'Bağlı yapay zeka modelleri ve kalan kotalar' : 'Integrated AI models & remaining quota'}
              </h4>

              {/* Flat underlined category filter */}
              <div
                role="tablist"
                aria-label={isTr ? 'Model kategorisi' : 'Model category'}
                className="inline-flex items-center gap-3"
              >
                {(
                  [
                    { id: 'all', label: isTr ? 'Tümü' : 'All' },
                    { id: 'text', label: isTr ? 'Metin' : 'Text' },
                    { id: 'image', label: isTr ? 'Görsel' : 'Image' },
                    { id: 'voice', label: isTr ? 'Ses' : 'Voice' },
                  ] as const
                ).map((item) => {
                  const isActive = filter === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      role="tab"
                      aria-selected={isActive}
                      onClick={() => setFilter(item.id)}
                      className={`pb-1 border-b-2 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        isActive
                          ? 'border-[var(--editorial-accent)] text-[var(--tx)] font-semibold'
                          : 'border-transparent text-[var(--mut)] hover:text-[var(--tx)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="divide-y divide-[var(--bd)]/75 border-y border-[var(--bd)]/75">
              {filteredModels.map((model) => {
                const percentRemaining = Math.max(
                  0,
                  Math.round((100 - model.quotaPercentUsed) * 10) / 10
                );
                const barTone =
                  model.status === 'exhausted' || model.quotaPercentUsed >= 95
                    ? 'bg-rose-500'
                    : model.status === 'cooldown' || model.quotaPercentUsed >= 75
                      ? 'bg-amber-500'
                      : 'bg-[var(--editorial-accent)]';

                const unitLabel =
                  model.dailyQuotaUnit === 'tokens'
                    ? 'tok'
                    : model.dailyQuotaUnit === 'neurons'
                      ? 'Neurons'
                      : isTr
                        ? 'görsel'
                        : 'req';

                return (
                  <div key={model.id} className="py-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                          <span className="text-[13px] font-semibold text-[var(--tx)]">
                            {model.displayName}
                          </span>
                          <span className="text-[11px] text-[var(--mut)]">
                            {model.provider}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--mut)] mt-0.5">
                          <span>{isTr ? model.roleTr : model.role}</span>
                          {model.avgLatencyMs > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                {isTr
                                  ? `ort. ${model.avgLatencyMs} ms`
                                  : `avg ${model.avgLatencyMs} ms`}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                      {renderStatusText(model)}
                    </div>

                    {/* Numeric token & remaining quota telemetry row */}
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[11px] tabular-nums">
                      <div className="text-[var(--mut)]">
                        {model.unit === 'tokens' ? (
                          <span>
                            {isTr ? 'Kullanılan: ' : 'Used: '}
                            <strong className="font-medium text-[var(--tx)]">
                              {formatCompactNumber(model.totalTokens, locale)} tok
                            </strong>
                            {' ('}
                            {isTr ? 'G ' : 'In '}
                            {formatCompactNumber(model.inputTokens, locale)}
                            {' · '}
                            {isTr ? 'Ç ' : 'Out '}
                            {formatCompactNumber(model.outputTokens, locale)}
                            {model.thoughtTokens > 0
                              ? ` · ${isTr ? 'Düşünme ' : 'Think '}${formatCompactNumber(model.thoughtTokens, locale)}`
                              : ''}
                            {')'}
                          </span>
                        ) : model.unit === 'neurons' ? (
                          <span>
                            {isTr ? 'Kullanılan: ' : 'Used: '}
                            <strong className="font-medium text-[var(--tx)]">
                              {formatCompactNumber(model.neuronsUsed, locale)} Neurons
                            </strong>
                            {` (${model.requestsToday.toLocaleString(locale)} ${isTr ? 'görsel' : 'img'})`}
                          </span>
                        ) : (
                          <span>
                            {isTr ? 'Bugün: ' : 'Today: '}
                            <strong className="font-medium text-[var(--tx)]">
                              {model.requestsToday.toLocaleString(locale)} {isTr ? 'görsel' : 'images'}
                            </strong>
                          </span>
                        )}
                      </div>

                      <div className="text-right text-[var(--mut)]">
                        <span>
                          {isTr ? 'Kalan: ' : 'Remaining: '}
                          <strong className="font-medium text-[var(--tx)]">
                            {formatCompactNumber(model.dailyQuotaRemaining, locale)}
                          </strong>
                          {' / '}
                          {formatCompactNumber(model.dailyQuotaLimit, locale)} {unitLabel}
                          {' · '}
                          {percentRemaining.toLocaleString(locale)}%
                        </span>
                        <span className="ml-2 text-[var(--mut)]/85">
                          ({model.rpmRemaining}/{model.rpmLimit} rpm)
                        </span>
                      </div>
                    </div>

                    {/* Minimal flat utilization progress track */}
                    <div
                      className="h-1.5 w-full rounded-full bg-[var(--surf)] overflow-hidden"
                      role="progressbar"
                      aria-valuenow={Math.round(model.quotaPercentUsed)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`${model.displayName} ${isTr ? 'kota kullanımı' : 'quota usage'}`}
                    >
                      <div
                        className={`h-full rounded-full transition-[width] duration-300 ease-out ${barTone}`}
                        style={{
                          width: `${model.quotaPercentUsed > 0 ? Math.max(2, model.quotaPercentUsed) : 0}%`,
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Recent live API activity log */}
          <div className="space-y-2.5">
            <div className="flex items-baseline justify-between gap-2">
              <h4 className="text-xs font-semibold text-[var(--tx)]">
                {isTr ? 'Son gerçek zamanlı istekler' : 'Recent live activity'}
              </h4>
              <span className="text-[11px] tabular-nums text-[var(--mut)]">
                {snapshot.recentEvents.length}
              </span>
            </div>

            {snapshot.recentEvents.length === 0 ? (
              <div className="py-5 border-y border-[var(--bd)]/75 text-center space-y-1">
                <p className="text-xs font-medium text-[var(--tx)]">
                  {isTr ? 'Henüz API isteği kaydedilmedi' : 'No API requests recorded yet'}
                </p>
                <p className="text-xs text-[var(--mut)] max-w-md mx-auto leading-relaxed">
                  {isTr
                    ? 'Bir sohbet mesajı gönderdiğinde, görsel ürettiğinde veya sesli modu kullandığında gerçek token sayıları ve yanıt süreleri burada anlık olarak görünür.'
                    : 'Send a chat message, generate an image, or use voice mode and live token counts and latency will stream here automatically.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto border-y border-[var(--bd)]/75">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[var(--bd)]/75 text-[11px] font-medium text-[var(--mut)]">
                      <th className="py-2 pr-3 font-medium whitespace-nowrap">
                        {isTr ? 'Saat' : 'Time'}
                      </th>
                      <th className="py-2 pr-3 font-medium whitespace-nowrap">
                        {isTr ? 'İşlem / Model' : 'Endpoint / Model'}
                      </th>
                      <th className="py-2 px-3 font-medium text-right whitespace-nowrap">
                        {isTr ? 'Token' : 'Tokens'}
                      </th>
                      <th className="py-2 px-3 font-medium text-right whitespace-nowrap">
                        {isTr ? 'Süre' : 'Latency'}
                      </th>
                      <th className="py-2 pl-3 font-medium text-right whitespace-nowrap">
                        {isTr ? 'Durum' : 'Status'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--bd)]/55">
                    {snapshot.recentEvents.map((evt) => (
                      <tr
                        key={evt.id}
                        className="hover:bg-[var(--surf)]/55 transition-colors"
                      >
                        <td className="py-2 pr-3 tabular-nums text-[11px] text-[var(--mut)] whitespace-nowrap">
                          {formatEventTime(evt.timestamp, locale)}
                        </td>
                        <td className="py-2 pr-3 min-w-0">
                          <div className="flex items-center gap-1.5 whitespace-nowrap">
                            <span className="font-medium text-[var(--tx)]">
                              {formatEndpointLabel(evt.endpoint, isTr)}
                            </span>
                            <span className="text-[var(--mut)]" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-[var(--mut)] truncate max-w-[170px]">
                              {formatShortModelName(evt.modelId, evt.publicModel)}
                            </span>
                          </div>
                        </td>
                        <td className="py-2 px-3 tabular-nums text-right text-[var(--tx)] whitespace-nowrap">
                          {evt.totalTokens > 0
                            ? evt.totalTokens.toLocaleString(locale)
                            : evt.neuronsUsed
                              ? `${evt.neuronsUsed} N`
                              : '—'}
                        </td>
                        <td className="py-2 px-3 tabular-nums text-right text-[var(--mut)] whitespace-nowrap">
                          {evt.latencyMs >= 1000
                            ? `${(evt.latencyMs / 1000).toFixed(1)}s`
                            : `${evt.latencyMs} ms`}
                        </td>
                        <td className="py-2 pl-3 tabular-nums text-right whitespace-nowrap">
                          {evt.ok ? (
                            <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                              OK
                            </span>
                          ) : (
                            <span className="text-rose-600 dark:text-rose-400 font-semibold">
                              {evt.statusCode || 'ERR'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
