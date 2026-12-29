import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  Check,
  Copy,
  Cpu,
  ExternalLink,
  FileEdit,
  Globe,
  Play,
  Terminal,
  X,
} from 'lucide-react';
import type { AgentRunSummary } from '../lib/firebase';
import { Language } from '../lib/i18n';
import { AgentToolIcon, getAgentToolLabel } from './AgentMissionCard';

interface AgentInspectorPanelProps {
  run: AgentRunSummary | null;
  messageContent?: string;
  lang: Language;
  onClose: () => void;
  onOpenInCanvas?: (content: string, title: string) => void;
  onOpenCodePreview?: (code: string, language: string) => void;
}

type InspectorTab = 'steps' | 'code' | 'sources';

function formatMs(ms?: number, lang: Language = 'en'): string {
  if (!ms || ms <= 0) return '—';
  if (ms < 1000) return `${Math.round(ms)}ms`;
  const sec = ms / 1000;
  return `${sec < 10 ? sec.toFixed(1) : Math.round(sec)}${lang === 'tr' ? 'sn' : 's'}`;
}

function extractFirstPreviewableCode(markdown?: string): { code: string; language: string } | null {
  if (!markdown) return null;
  const regex = /```(html|svg|jsx|tsx|javascript|js)\s*\n([\s\S]*?)```/i;
  const match = markdown.match(regex);
  if (!match) return null;
  return {
    language: match[1].toLowerCase(),
    code: match[2].trim(),
  };
}

export const AgentInspectorPanel: React.FC<AgentInspectorPanelProps> = ({
  run,
  messageContent,
  lang,
  onClose,
  onOpenInCanvas,
  onOpenCodePreview,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [activeTab, setActiveTab] = useState<InspectorTab>('steps');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    if (!run) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [run, onClose]);

  const codeSteps = useMemo(
    () => (run ? run.steps.filter((s) => Boolean(s.code || s.stdout)) : []),
    [run]
  );

  const uniqueSources = useMemo(() => {
    if (!run) return [];
    const seen = new Map<string, { url: string; title: string; stepTitle: string }>();
    for (const s of run.steps) {
      for (const src of s.sources || []) {
        if (src?.url && !seen.has(src.url)) {
          seen.set(src.url, { url: src.url, title: src.title || src.url, stepTitle: s.title });
        }
      }
    }
    return Array.from(seen.values());
  }, [run]);

  const previewableCode = useMemo(
    () => extractFirstPreviewableCode(messageContent),
    [messageContent]
  );

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {}
  };

  const t =
    lang === 'tr'
      ? {
          title: 'Ajan Görev Denetçisi',
          stepsTab: 'Adımlar',
          codeTab: 'Kod ve Çıktı',
          sourcesTab: 'Kaynaklar',
          noCodeTitle: 'Python kodu çalıştırılmadı',
          noCodeDesc: 'Bu görev yalnızca web araştırması ve sentez adımlarından oluştu.',
          noSourcesTitle: 'Harici web kaynağı yok',
          noSourcesDesc: 'Bu görev harici web taraması gerektirmeden tamamlandı.',
          copy: 'Kopyala',
          copied: 'Kopyalandı',
          openCanvas: 'Yazım Alanında Aç',
          openPreview: 'Kodu Önizle',
          queries: 'Yürütülen Aramalar',
          stdout: 'Doğrulanan Çıktı',
          close: 'Kapat',
        }
      : {
          title: 'Agent Mission Inspector',
          stepsTab: 'Steps',
          codeTab: 'Code & Output',
          sourcesTab: 'Sources',
          noCodeTitle: 'No Python scripts executed',
          noCodeDesc: 'This mission completed using web research and synthesis without sandbox code runs.',
          noSourcesTitle: 'No external web sources',
          noSourcesDesc: 'This mission completed without external web citations.',
          copy: 'Copy',
          copied: 'Copied',
          openCanvas: 'Open in Canvas',
          openPreview: 'Preview Code',
          queries: 'Queries Run',
          stdout: 'Verified Output',
          close: 'Close',
        };

  return (
    <AnimatePresence>
      {run && (
        <>
          <motion.div
            key="agent-inspector-backdrop"
            initial={prefersReducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 z-[57] bg-black/25 backdrop-blur-[1px] lg:hidden"
          />

          <motion.aside
            key="agent-inspector-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={t.title}
            initial={prefersReducedMotion ? false : { x: '100%' }}
            animate={{ x: 0 }}
            exit={prefersReducedMotion ? undefined : { x: '100%' }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-y-0 right-0 z-[58] w-full sm:w-[460px] lg:w-[520px] bg-[var(--bg)] border-l border-[var(--bd)] flex flex-col shadow-2xl"
          >
            {/* Header */}
            <header className="px-5 py-4 border-b border-[var(--bd)] shrink-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-semibold text-[var(--tx)]">
                    <Cpu className="w-4 h-4 text-[var(--editorial-accent)] shrink-0" />
                    <span className="truncate">{t.title}</span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--mut)] leading-relaxed line-clamp-2">
                    {run.objective}
                  </p>
                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-[var(--mut)] tabular-nums">
                    <span>
                      {run.steps.filter((s) => s.status === 'done').length}/{run.steps.length}{' '}
                      {lang === 'tr' ? 'adım' : 'steps'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{formatMs(run.totalDurationMs, lang)}</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {uniqueSources.length} {lang === 'tr' ? 'kaynak' : 'sources'}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t.close}
                  className="p-1.5 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Interactive Segmented Tabs */}
              <div
                role="tablist"
                aria-label="Mission views"
                className="mt-3.5 grid grid-cols-3 gap-1 p-1 rounded-lg bg-[var(--surf)] border border-[var(--bd)]/70"
              >
                {(
                  [
                    { id: 'steps' as InspectorTab, label: t.stepsTab, count: run.steps.length },
                    { id: 'code' as InspectorTab, label: t.codeTab, count: codeSteps.length },
                    {
                      id: 'sources' as InspectorTab,
                      label: t.sourcesTab,
                      count: uniqueSources.length,
                    },
                  ] as const
                ).map((tab) => {
                  const active = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setActiveTab(tab.id)}
                      className={`px-2.5 py-1.5 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                        active
                          ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                          : 'text-[var(--mut)] hover:text-[var(--tx)]'
                      }`}
                    >
                      {tab.label} ({tab.count})
                    </button>
                  );
                })}
              </div>
            </header>

            {/* Body */}
            <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
              {activeTab === 'steps' && (
                <ol className="divide-y divide-[var(--bd)]/70">
                  {run.steps.map((step, idx) => (
                    <li key={step.id} className="py-4 first:pt-0 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <span className="mt-0.5 text-xs font-mono tabular-nums text-[var(--mut)] shrink-0">
                            0{idx + 1}.
                          </span>
                          <div className="min-w-0">
                            <h3 className="text-[13.5px] font-semibold text-[var(--tx)] leading-snug">
                              {step.title}
                            </h3>
                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11.5px] text-[var(--mut)] tabular-nums">
                              <span className="inline-flex items-center gap-1">
                                <AgentToolIcon tool={step.tool} className="w-3 h-3" />
                                <span>{getAgentToolLabel(step.tool, lang)}</span>
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>{formatMs(step.durationMs, lang)}</span>
                              {step.attempt > 1 && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-amber-700 dark:text-amber-400">
                                    {lang === 'tr'
                                      ? `${step.attempt} deneme`
                                      : `${step.attempt} attempts`}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <span className="shrink-0 mt-0.5">
                          {step.status === 'done' ? (
                            <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          ) : step.status === 'failed' ? (
                            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400" />
                          ) : null}
                        </span>
                      </div>

                      {step.summary && (
                        <p className="text-[12.5px] leading-relaxed text-[var(--tx)]/85 whitespace-pre-wrap">
                          {step.summary}
                        </p>
                      )}

                      {step.queries && step.queries.length > 0 && (
                        <div className="space-y-1 pt-1">
                          <div className="text-[11px] font-medium text-[var(--mut)]">
                            {t.queries}
                          </div>
                          <div className="space-y-0.5">
                            {step.queries.map((q, qIdx) => (
                              <div
                                key={qIdx}
                                className="flex items-center gap-1.5 text-[11.5px] text-[var(--mut)]"
                              >
                                <Globe className="w-3 h-3 shrink-0 opacity-65" />
                                <span className="truncate">{q}</span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {step.errorNote && (
                        <p className="text-[11.5px] text-amber-700 dark:text-amber-400">
                          {step.errorNote}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}

              {activeTab === 'code' && (
                codeSteps.length === 0 ? (
                  <div className="py-12 text-center space-y-1.5">
                    <Terminal className="w-6 h-6 mx-auto text-[var(--mut)]/60" />
                    <p className="text-sm font-medium text-[var(--tx)]">{t.noCodeTitle}</p>
                    <p className="text-xs text-[var(--mut)] max-w-xs mx-auto">{t.noCodeDesc}</p>
                  </div>
                ) : (
                  <div className="space-y-5">
                    {codeSteps.map((step) => (
                      <div
                        key={step.id}
                        className="rounded-xl border border-[var(--bd)] bg-[var(--surf)]/55 overflow-hidden"
                      >
                        <div className="px-3.5 py-2 border-b border-[var(--bd)] flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-[var(--tx)] truncate">
                            {step.title}
                          </span>
                          {step.code && (
                            <button
                              type="button"
                              onClick={() => void handleCopy(step.id, step.code || '')}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer shrink-0"
                            >
                              {copiedId === step.id ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                  <span>{t.copied}</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>{t.copy}</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                        {step.code && (
                          <pre className="p-3.5 overflow-x-auto font-mono text-[11.5px] leading-relaxed text-[var(--tx)]/90 whitespace-pre-wrap break-words">
                            {step.code}
                          </pre>
                        )}
                        {step.stdout && (
                          <div className="px-3.5 py-2.5 border-t border-[var(--bd)] bg-[var(--bg)]/70">
                            <div className="text-[10.5px] font-medium text-[var(--mut)] mb-1">
                              {t.stdout}
                            </div>
                            <pre className="font-mono text-[11.5px] leading-relaxed text-[var(--tx)] whitespace-pre-wrap break-words">
                              {step.stdout}
                            </pre>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )
              )}

              {activeTab === 'sources' && (
                uniqueSources.length === 0 ? (
                  <div className="py-12 text-center space-y-1.5">
                    <Globe className="w-6 h-6 mx-auto text-[var(--mut)]/60" />
                    <p className="text-sm font-medium text-[var(--tx)]">{t.noSourcesTitle}</p>
                    <p className="text-xs text-[var(--mut)] max-w-xs mx-auto">{t.noSourcesDesc}</p>
                  </div>
                ) : (
                  <ul className="divide-y divide-[var(--bd)]/70">
                    {uniqueSources.map((src, idx) => {
                      let host = src.url;
                      try {
                        host = new URL(src.url).hostname.replace(/^www\./, '');
                      } catch {}
                      return (
                        <li key={src.url} className="py-3 first:pt-0">
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="group flex items-start justify-between gap-3"
                          >
                            <div className="min-w-0">
                              <div className="text-[13px] font-medium text-[var(--tx)] group-hover:text-[var(--editorial-accent)] transition-colors leading-snug">
                                <span className="font-mono text-[11px] text-[var(--mut)] mr-1.5 tabular-nums">
                                  [{idx + 1}]
                                </span>
                                {src.title}
                              </div>
                              <div className="mt-0.5 text-[11.5px] text-[var(--mut)] truncate">
                                {host} · {src.stepTitle}
                              </div>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-[var(--mut)] group-hover:text-[var(--tx)] shrink-0 mt-0.5" />
                          </a>
                        </li>
                      );
                    })}
                  </ul>
                )
              )}
            </div>

            {/* Footer Handoff Actions */}
            {(messageContent?.trim() && (onOpenInCanvas || (previewableCode && onOpenCodePreview))) && (
              <footer className="px-5 py-3 border-t border-[var(--bd)] bg-[var(--surf)]/35 flex items-center justify-end gap-2 shrink-0">
                {previewableCode && onOpenCodePreview && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenCodePreview(previewableCode.code, previewableCode.language);
                      onClose();
                    }}
                    className="btn-3d-soft inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{t.openPreview}</span>
                  </button>
                )}
                {onOpenInCanvas && messageContent && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenInCanvas(messageContent, run.objective.slice(0, 80));
                      onClose();
                    }}
                    className="btn-3d-primary inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <FileEdit className="w-3.5 h-3.5" />
                    <span>{t.openCanvas}</span>
                  </button>
                )}
              </footer>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
};
