import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Cpu,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  PanelRightOpen,
  Play,
  Plus,
  RefreshCw,
  Square,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AgentRunSummary,
  AgentStepRecord,
  AgentToolKind,
} from '../lib/firebase';
import { Language } from '../lib/i18n';
import { IconSwap, OdometerNumber, TextMorph } from './HighCraftMotion';

export interface LiveAgentMissionState {
  phase: 'planning' | 'awaiting_approval' | 'running' | 'synthesizing';
  goal: string;
  objective: string;
  autoMode: boolean;
  steps: AgentStepRecord[];
  startedAt: number;
  sources: Array<{ url: string; title: string }>;
  errorMsg?: string | null;
}

interface AgentMissionCardProps {
  lang: Language;
  isLive?: boolean;
  hasStreamingText?: boolean;
  liveState?: LiveAgentMissionState | null;
  summary?: AgentRunSummary | null;
  hasProjectDocs?: boolean;
  onApprovePlan?: (editedObjective: string, editedSteps: AgentStepRecord[]) => void;
  onCancelPlan?: () => void;
  onStopRun?: () => void;
  onOpenInspector?: (run: AgentRunSummary) => void;
}

function formatDurationMs(ms?: number, lang: Language = 'en'): string {
  if (!ms || ms <= 0) return '';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const sec = ms / 1000;
  return `${sec < 10 ? sec.toFixed(1) : Math.round(sec)}${lang === 'tr' ? 'sn' : 's'}`;
}

export function getAgentToolLabel(tool: AgentToolKind, lang: Language): string {
  if (lang === 'tr') {
    switch (tool) {
      case 'research':
        return 'Web Araştırma';
      case 'read_url':
        return 'Sayfa Okuma';
      case 'code':
        return 'Python Kodu';
      case 'workspace_rag':
        return 'Proje Belgeleri';
      case 'synthesize':
        return 'Sentez';
    }
  }
  switch (tool) {
    case 'research':
      return 'Web Research';
    case 'read_url':
      return 'Read URL';
    case 'code':
      return 'Python Sandbox';
    case 'workspace_rag':
      return 'Project Docs';
    case 'synthesize':
      return 'Synthesize';
  }
}

export function AgentToolIcon({
  tool,
  className = 'w-3.5 h-3.5 shrink-0',
}: {
  tool: AgentToolKind;
  className?: string;
}) {
  switch (tool) {
    case 'research':
      return <Globe className={className} />;
    case 'read_url':
      return <BookOpen className={className} />;
    case 'code':
      return <Terminal className={className} />;
    case 'workspace_rag':
      return <FileText className={className} />;
    case 'synthesize':
      return <Cpu className={className} />;
  }
}

export const AgentMissionCard: React.FC<AgentMissionCardProps> = ({
  lang,
  isLive = false,
  hasStreamingText = false,
  liveState,
  summary,
  hasProjectDocs = false,
  onApprovePlan,
  onCancelPlan,
  onStopRun,
  onOpenInspector,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [open, setOpen] = useState<boolean>(isLive);
  const [expandedCodeStepId, setExpandedCodeStepId] = useState<string | null>(null);
  const [draftObjective, setDraftObjective] = useState('');
  const [draftSteps, setDraftSteps] = useState<AgentStepRecord[]>([]);
  const [liveElapsedSec, setLiveElapsedSec] = useState(0);

  // Sync editable plan draft when awaiting approval
  useEffect(() => {
    if (isLive && liveState?.phase === 'awaiting_approval') {
      setDraftObjective(liveState.objective);
      setDraftSteps(liveState.steps);
      setOpen(true);
    }
  }, [isLive, liveState?.phase, liveState?.objective, liveState?.steps]);

  // Collapse the live drawer smoothly once final text starts streaming so the answer takes focus
  useEffect(() => {
    if (isLive && hasStreamingText && liveState?.phase !== 'awaiting_approval') {
      setOpen(false);
    }
  }, [isLive, hasStreamingText, liveState?.phase]);

  // Tick elapsed timer cleanly while live execution runs
  useEffect(() => {
    if (!isLive || !liveState || liveState.phase === 'awaiting_approval') return;
    const update = () => {
      setLiveElapsedSec(Math.max(0, Math.floor((Date.now() - liveState.startedAt) / 1000)));
    };
    update();
    const id = window.setInterval(update, 500);
    return () => window.clearInterval(id);
  }, [isLive, liveState]);

  const activeSteps: AgentStepRecord[] = isLive
    ? liveState?.steps || []
    : summary?.steps || [];
  const objective = isLive ? liveState?.objective || '' : summary?.objective || '';

  if (!isLive && !summary) return null;
  if (isLive && !liveState) return null;

  const isPlanning = isLive && liveState?.phase === 'planning';
  const isAwaitingApproval = isLive && liveState?.phase === 'awaiting_approval';

  const doneCount = activeSteps.filter((s) => s.status === 'done').length;
  const totalSteps = activeSteps.length;
  const codeCount = activeSteps.filter((s) => s.tool === 'code' && (s.code || s.stdout)).length;
  const sourceCount = isLive
    ? liveState?.sources.length || 0
    : Array.from(
        new Set(
          activeSteps.flatMap((s) => (s.sources || []).map((src) => src.url))
        )
      ).length;

  const runningStep = activeSteps.find(
    (s) => s.status === 'running' || s.status === 'retrying'
  );

  const buildInspectorPayload = (): AgentRunSummary => {
    if (!isLive && summary) return summary;
    return {
      objective: objective || liveState?.goal || '',
      status: liveState?.errorMsg ? 'error' : 'completed',
      autoMode: liveState?.autoMode ?? true,
      totalDurationMs: liveState ? Math.max(500, Date.now() - liveState.startedAt) : 0,
      steps: activeSteps,
    };
  };

  const t =
    lang === 'tr'
      ? {
          title: 'Otonom Ajan',
          planning: 'Görev planı ve araç sırası hazırlanıyor…',
          reviewHeading: 'Görev Planını İncele',
          reviewHint: 'Çalıştırmadan önce adımları düzenleyebilir, silebilir veya yeni adım ekleyebilirsin.',
          approveRun: 'Onayla ve Çalıştır',
          cancel: 'İptal',
          addStep: 'Adım Ekle',
          stop: 'Durdur',
          inspect: 'İncele',
          stepsUnit: 'adım',
          sourcesUnit: 'kaynak',
          codeUnit: 'Python doğrulaması',
          retrying: 'Onarılıyor',
          running: 'Çalışıyor',
          done: 'Tamamlandı',
          failed: 'Başarısız',
          pending: 'Bekliyor',
          skipped: 'Atlandı',
          stoppedLabel: 'Durduruldu',
          showCode: 'Kodu ve çıktıyı göster',
          hideCode: 'Kodu gizle',
          newStepPlaceholder: 'Yeni araştırma veya Python doğrulama adımı…',
        }
      : {
          title: 'Autonomous Agent',
          planning: 'Planning multi-step mission and tool sequence…',
          reviewHeading: 'Review Mission Plan',
          reviewHint: 'Edit, remove, or add steps before Longclaw executes them autonomously.',
          approveRun: 'Approve & Run',
          cancel: 'Cancel',
          addStep: 'Add Step',
          stop: 'Stop',
          inspect: 'Inspect',
          stepsUnit: 'steps',
          sourcesUnit: sourceCount === 1 ? 'source' : 'sources',
          codeUnit: codeCount === 1 ? 'Python run' : 'Python runs',
          retrying: 'Self-repairing',
          running: 'Running',
          done: 'Verified',
          failed: 'Failed',
          pending: 'Queued',
          skipped: 'Skipped',
          stoppedLabel: 'Stopped',
          showCode: 'Show Python code & output',
          hideCode: 'Hide code',
          newStepPlaceholder: 'Describe an extra research or Python verification step…',
        };

  const metricParts: string[] = [];
  if (totalSteps > 0) {
    metricParts.push(`${doneCount}/${totalSteps} ${t.stepsUnit}`);
  }
  if (sourceCount > 0) {
    metricParts.push(`${sourceCount} ${t.sourcesUnit}`);
  }
  if (codeCount > 0) {
    metricParts.push(`${codeCount} ${t.codeUnit}`);
  }
  if (!isLive && summary?.totalDurationMs) {
    metricParts.push(formatDurationMs(summary.totalDurationMs, lang));
  } else if (isLive && !isAwaitingApproval && liveElapsedSec > 0) {
    metricParts.push(`${liveElapsedSec}${lang === 'tr' ? 'sn' : 's'}`);
  }
  if (!isLive && summary?.status === 'stopped') {
    metricParts.push(t.stoppedLabel);
  }

  // Editable Plan Approval UI
  if (isAwaitingApproval) {
    const workingSteps = draftSteps.filter((s) => s.tool !== 'synthesize');
    const synthStep = draftSteps.find((s) => s.tool === 'synthesize');

    const updateStep = (id: string, patch: Partial<AgentStepRecord>) => {
      setDraftSteps((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
    };

    const removeStep = (id: string) => {
      setDraftSteps((prev) => {
        const remainingWorking = prev.filter((s) => s.tool !== 'synthesize' && s.id !== id);
        if (remainingWorking.length === 0) return prev;
        return prev.filter((s) => s.id !== id);
      });
    };

    const addWorkingStep = () => {
      if (workingSteps.length >= 5) return;
      const newStep: AgentStepRecord = {
        id: `step-custom-${Date.now()}`,
        title: '',
        tool: 'research',
        status: 'pending',
        attempt: 0,
      };
      setDraftSteps((prev) => {
        const idx = prev.findIndex((s) => s.tool === 'synthesize');
        if (idx === -1) return [...prev, newStep];
        return [...prev.slice(0, idx), newStep, ...prev.slice(idx)];
      });
    };

    const handleApproveClick = () => {
      const cleanedWorking = draftSteps
        .filter((s) => s.tool !== 'synthesize' && s.title.trim().length > 0)
        .map((s) => ({ ...s, title: s.title.trim() }));
      if (cleanedWorking.length === 0) return;
      const finalSteps = synthStep ? [...cleanedWorking, synthStep] : cleanedWorking;
      onApprovePlan?.(draftObjective.trim() || objective, finalSteps);
    };

    const toolChoices: AgentToolKind[] = hasProjectDocs
      ? ['research', 'read_url', 'code', 'workspace_rag']
      : ['research', 'read_url', 'code'];

    return (
      <motion.div
        initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
        className="border-y border-[var(--bd)] py-3.5 space-y-3"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[13px] font-semibold text-[var(--tx)]">
              <Cpu className="w-4 h-4 text-[var(--editorial-accent)] shrink-0" />
              <span>{t.reviewHeading}</span>
            </div>
            <p className="text-xs text-[var(--mut)] mt-0.5">{t.reviewHint}</p>
          </div>
          {onCancelPlan && (
            <button
              type="button"
              onClick={onCancelPlan}
              className="p-1.5 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
              aria-label={t.cancel}
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <input
          type="text"
          value={draftObjective}
          onChange={(e) => setDraftObjective(e.target.value)}
          className="w-full px-3 py-2 rounded-lg bg-[var(--surf)]/80 border border-[var(--bd)] text-[13px] font-medium text-[var(--tx)] focus:outline-none focus:border-[var(--editorial-accent)]"
          aria-label="Mission objective"
        />

        <div className="space-y-2">
          {workingSteps.map((step, idx) => (
            <div
              key={step.id}
              className="flex flex-col sm:flex-row sm:items-center gap-2 py-1.5 border-b border-[var(--bd)]/55 last:border-b-0"
            >
              <span className="text-xs font-mono tabular-nums text-[var(--mut)] w-5 shrink-0">
                {idx + 1}.
              </span>
              <select
                value={step.tool}
                onChange={(e) =>
                  updateStep(step.id, { tool: e.target.value as AgentToolKind })
                }
                aria-label={`Tool for step ${idx + 1}`}
                className="h-8 px-2 rounded-lg bg-[var(--card)] border border-[var(--bd)] text-xs font-medium text-[var(--tx)] shrink-0 cursor-pointer focus:outline-none focus:border-[var(--editorial-accent)]"
              >
                {toolChoices.map((tc) => (
                  <option key={tc} value={tc}>
                    {getAgentToolLabel(tc, lang)}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={step.title}
                onChange={(e) => updateStep(step.id, { title: e.target.value })}
                placeholder={t.newStepPlaceholder}
                className="flex-1 min-w-0 h-8 px-2.5 rounded-lg bg-[var(--card)] border border-[var(--bd)] text-xs text-[var(--tx)] focus:outline-none focus:border-[var(--editorial-accent)]"
              />
              <button
                type="button"
                onClick={() => removeStep(step.id)}
                disabled={workingSteps.length <= 1}
                title={lang === 'tr' ? 'Adımı sil' : 'Remove step'}
                className="p-1.5 rounded-lg text-[var(--mut)] hover:text-rose-600 dark:hover:text-rose-400 hover:bg-[var(--surf)] transition-colors cursor-pointer disabled:opacity-30 shrink-0 self-end sm:self-auto"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}

          {synthStep && (
            <div className="flex items-center gap-2 py-1 text-xs text-[var(--mut)]">
              <span className="font-mono tabular-nums w-5 shrink-0">
                {workingSteps.length + 1}.
              </span>
              <AgentToolIcon tool="synthesize" className="w-3.5 h-3.5 opacity-75 shrink-0" />
              <span>{getAgentToolLabel('synthesize', lang)}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate text-[var(--tx)]/80">{synthStep.title}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={addWorkingStep}
            disabled={workingSteps.length >= 5}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] border border-[var(--bd)] transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.addStep}</span>
          </button>

          <div className="flex items-center gap-2">
            {onCancelPlan && (
              <button
                type="button"
                onClick={onCancelPlan}
                className="btn-3d-soft px-3.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
              >
                {t.cancel}
              </button>
            )}
            <button
              type="button"
              onClick={handleApproveClick}
              disabled={!workingSteps.some((s) => s.title.trim().length > 0)}
              className="btn-3d-primary inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>{t.approveRun}</span>
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        prefersReducedMotion
          ? { duration: 0.1 }
          : { type: 'spring', stiffness: 460, damping: 32, mass: 0.7 }
      }
      className="border-y border-[var(--bd)] overflow-hidden"
    >
      {/* Header / Disclosure Row */}
      <div className="flex items-center justify-between gap-2 py-2.5">
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="flex-1 min-w-0 flex items-center gap-2.5 text-left hover:opacity-80 transition-opacity cursor-pointer"
          aria-expanded={open}
        >
          <Cpu className="w-4 h-4 text-[var(--editorial-accent)] shrink-0" />
          <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-[12.5px] font-semibold tracking-[-0.01em] text-[var(--tx)] whitespace-nowrap">
              {t.title}
            </span>
            {isPlanning ? (
              <TextMorph text={t.planning} className="text-[12px] text-[var(--mut)] truncate animate-shimmer" />
            ) : isLive && runningStep ? (
              <span className="text-[12px] text-[var(--mut)] truncate inline-flex items-baseline gap-1">
                <TextMorph
                  text={
                    runningStep.status === 'retrying'
                      ? `${t.retrying} (${runningStep.attempt}/3)`
                      : getAgentToolLabel(runningStep.tool, lang)
                  }
                />
                <span>· {runningStep.title}</span>
              </span>
            ) : metricParts.length > 0 ? (
              <span className="text-[12px] text-[var(--mut)] tabular-nums truncate">
                {metricParts.join(' · ')}
              </span>
            ) : null}
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          {isLive && !isPlanning && totalSteps > 0 && (
            <span className="hidden md:inline-flex items-baseline gap-1.5 text-[11px] tabular-nums text-[var(--mut)] mr-1">
              <span className="inline-flex items-baseline">
                <OdometerNumber value={doneCount} />
                <span>/{totalSteps} {t.stepsUnit}</span>
              </span>
              {liveElapsedSec > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <OdometerNumber value={liveElapsedSec} suffix={lang === 'tr' ? 'sn' : 's'} />
                </>
              )}
            </span>
          )}

          {onOpenInspector && totalSteps > 0 && (
            <button
              type="button"
              onClick={() => onOpenInspector(buildInspectorPayload())}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title={t.inspect}
            >
              <PanelRightOpen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t.inspect}</span>
            </button>
          )}

          {isLive && onStopRun && (
            <button
              type="button"
              onClick={onStopRun}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11.5px] font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title={t.stop}
            >
              <Square className="w-3 h-3 fill-current" />
              <span>{t.stop}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            className="p-1 rounded-md text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer"
            aria-label={open ? 'Collapse mission details' : 'Expand mission details'}
          >
            <IconSwap iconKey={open ? 'open' : 'closed'}>
              {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </IconSwap>
          </button>
        </div>
      </div>

      {/* Subtle hairline progress track while live */}
      {isLive && (
        <div className="h-[1.5px] w-full bg-[var(--bd)] overflow-hidden relative" aria-hidden="true">
          <motion.span
            className="absolute inset-y-0 left-0 w-1/3 bg-[var(--editorial-accent)]"
            initial={{ x: '-100%' }}
            animate={{ x: '320%' }}
            transition={{ duration: 1.5, repeat: Infinity, ease: [0.4, 0, 0.2, 1] }}
          />
        </div>
      )}

      {/* Expandable Step-by-Step Proof-of-Work Timeline */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden border-t border-[var(--bd)]/70"
          >
            <div className="py-3 space-y-3">
              {objective && (
                <p className="text-[12.5px] leading-relaxed text-[var(--tx)]/90">
                  {objective}
                </p>
              )}

              {isPlanning && activeSteps.length === 0 ? (
                <div className="space-y-2 py-1">
                  {[0, 1, 2].map((n) => (
                    <div
                      key={n}
                      className="h-8 rounded-lg bg-[var(--surf)]/80 animate-pulse"
                    />
                  ))}
                </div>
              ) : (
                <ol className="divide-y divide-[var(--bd)]/55">
                  {activeSteps.map((step, idx) => {
                    const isCodeExpanded = expandedCodeStepId === step.id;
                    const statusLabel =
                      step.status === 'done'
                        ? t.done
                        : step.status === 'running'
                          ? t.running
                          : step.status === 'retrying'
                            ? `${t.retrying} (${step.attempt}/3)`
                            : step.status === 'failed'
                              ? t.failed
                              : step.status === 'skipped'
                                ? t.skipped
                                : t.pending;

                    return (
                      <li key={step.id} className="py-2.5 first:pt-1 last:pb-1 space-y-1.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2 min-w-0">
                            <span className="mt-0.5 shrink-0">
                              {step.status === 'done' ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : step.status === 'running' ? (
                                <Loader2 className="w-3.5 h-3.5 text-[var(--editorial-accent)] animate-spin" />
                              ) : step.status === 'retrying' ? (
                                <RefreshCw className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 animate-spin" />
                              ) : step.status === 'failed' ? (
                                <AlertCircle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                              ) : (
                                <span className="inline-block text-[11px] font-mono tabular-nums text-[var(--mut)]/75 w-3.5 text-center">
                                  {idx + 1}
                                </span>
                              )}
                            </span>

                            <div className="min-w-0">
                              <div className="text-[12.5px] font-medium text-[var(--tx)] leading-snug">
                                {step.title}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--mut)]">
                                <span className="inline-flex items-center gap-1">
                                  <AgentToolIcon tool={step.tool} className="w-3 h-3 opacity-75" />
                                  <span>{getAgentToolLabel(step.tool, lang)}</span>
                                </span>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={
                                    step.status === 'running'
                                      ? 'text-[var(--editorial-accent)] font-medium'
                                      : step.status === 'retrying'
                                        ? 'text-amber-600 dark:text-amber-400 font-medium'
                                        : step.status === 'failed'
                                          ? 'text-rose-600 dark:text-rose-400 font-medium'
                                          : step.status === 'done'
                                            ? 'text-emerald-700 dark:text-emerald-400'
                                            : ''
                                  }
                                >
                                  {statusLabel}
                                </span>
                                {step.durationMs ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="tabular-nums">
                                      {formatDurationMs(step.durationMs, lang)}
                                    </span>
                                  </>
                                ) : null}
                                {step.errorNote && step.status === 'done' && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="text-amber-700 dark:text-amber-400">
                                      {step.errorNote}
                                    </span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>

                        {step.summary && step.tool !== 'synthesize' && (
                          <p className="pl-5.5 text-[12px] leading-relaxed text-[var(--mut)] line-clamp-3">
                            {step.summary}
                          </p>
                        )}

                        {step.sources && step.sources.length > 0 && (
                          <div className="pl-5.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--mut)]">
                            {step.sources.slice(0, 3).map((src) => (
                              <a
                                key={src.url}
                                href={src.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 hover:text-[var(--tx)] transition-colors max-w-[220px] truncate"
                              >
                                <ExternalLink className="w-2.5 h-2.5 shrink-0 opacity-70" />
                                <span className="truncate">{src.title}</span>
                              </a>
                            ))}
                          </div>
                        )}

                        {(step.code || step.stdout) && (
                          <div className="pl-5.5 pt-0.5">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedCodeStepId((prev) =>
                                  prev === step.id ? null : step.id
                                )
                              }
                              className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[var(--editorial-accent)] hover:underline cursor-pointer"
                            >
                              <Terminal className="w-3 h-3" />
                              <span>{isCodeExpanded ? t.hideCode : t.showCode}</span>
                            </button>

                            {isCodeExpanded && (
                              <div className="mt-2 rounded-xl border border-[var(--bd)] bg-[var(--surf)]/65 overflow-hidden text-xs">
                                {step.code && (
                                  <pre className="p-2.5 overflow-x-auto font-mono text-[11px] leading-relaxed text-[var(--tx)]/90 whitespace-pre-wrap break-words">
                                    {step.code}
                                  </pre>
                                )}
                                {step.stdout && (
                                  <div className="p-2.5 border-t border-[var(--bd)]/70 bg-[var(--bg)]/60">
                                    <div className="text-[10.5px] font-medium text-[var(--mut)] mb-1">
                                      {lang === 'tr' ? 'Doğrulanan Çıktı' : 'Verified Output'}
                                    </div>
                                    <pre className="font-mono text-[11px] leading-relaxed text-[var(--tx)] whitespace-pre-wrap break-words">
                                      {step.stdout}
                                    </pre>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
