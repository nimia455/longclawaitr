import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BookOpen, Check, ChevronDown, ChevronUp, FileText, Globe, Sparkles, Telescope } from 'lucide-react';
import type { DeepResearchStage, DeepResearchSummary } from '../lib/firebase';
import { Language } from '../lib/i18n';
import { IconSwap, OdometerNumber, TextMorph } from './HighCraftMotion';

export interface LiveDeepResearchState {
  stage: DeepResearchStage;
  objective?: string;
  angles: string[];
  queries: string[];
  followUpQueries: string[];
  pagesRead: number;
  sourceCount: number;
}

interface DeepResearchCardProps {
  lang: Language;
  isLive?: boolean;
  hasStreamingText?: boolean;
  liveState?: LiveDeepResearchState | null;
  summary?: DeepResearchSummary | null;
  durationSec?: number;
}

const STAGE_ORDER: DeepResearchStage[] = ['planning', 'searching', 'reading', 'writing'];

export const DeepResearchCard: React.FC<DeepResearchCardProps> = ({
  lang,
  isLive = false,
  hasStreamingText = false,
  liveState,
  summary,
  durationSec,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [open, setOpen] = useState<boolean>(isLive);

  // When report text begins streaming live, gracefully tuck the step drawer so the report stays focal
  useEffect(() => {
    if (isLive && hasStreamingText) {
      setOpen(false);
    }
  }, [isLive, hasStreamingText]);

  const data = isLive ? liveState : summary;
  if (!data) return null;

  const currentStage: DeepResearchStage = isLive && liveState ? liveState.stage : 'writing';
  const currentStageIdx = Math.max(0, STAGE_ORDER.indexOf(currentStage));

  const objective = data.objective?.trim() || '';
  const angles = Array.isArray(data.angles) ? data.angles : [];
  const queries = Array.isArray(data.queries) ? data.queries : [];
  const pagesRead = typeof data.pagesRead === 'number' ? data.pagesRead : 0;
  const sourceCount = typeof data.sourceCount === 'number' ? data.sourceCount : 0;

  const t =
    lang === 'tr'
      ? {
          title: 'Derin Araştırma',
          stageLabels: {
            planning: 'Araştırma planı ve alt açılar hazırlanıyor…',
            searching: 'Canlı web kaynakları taranıyor…',
            reading: 'Sayfalar okunuyor ve veriler doğrulanıyor…',
            writing: 'Kaynaklı rapor sentezleniyor…',
          } as Record<DeepResearchStage, string>,
          steps: [
            { id: 'planning' as DeepResearchStage, label: 'Planla' },
            { id: 'searching' as DeepResearchStage, label: 'Web Ara' },
            { id: 'reading' as DeepResearchStage, label: 'Oku & Doğrula' },
            { id: 'writing' as DeepResearchStage, label: 'Rapor Yaz' },
          ],
          objectiveLabel: 'Araştırma Hedefi',
          anglesLabel: 'İncelenen Başlıklar',
          queriesLabel: 'Yürütülen Aramalar',
          sourcesUnit: 'kaynak',
          queriesUnit: 'arama',
          pagesUnit: 'sayfa okundu',
          secShort: 'sn',
        }
      : {
          title: 'Deep Research',
          stageLabels: {
            planning: 'Planning research angles & queries…',
            searching: 'Searching live web sources…',
            reading: 'Reading pages & verifying facts…',
            writing: 'Writing cited research report…',
          } as Record<DeepResearchStage, string>,
          steps: [
            { id: 'planning' as DeepResearchStage, label: 'Plan' },
            { id: 'searching' as DeepResearchStage, label: 'Search' },
            { id: 'reading' as DeepResearchStage, label: 'Read & Verify' },
            { id: 'writing' as DeepResearchStage, label: 'Synthesize' },
          ],
          objectiveLabel: 'Research Objective',
          anglesLabel: 'Angles Investigated',
          queriesLabel: 'Queries Run',
          sourcesUnit: sourceCount === 1 ? 'source' : 'sources',
          queriesUnit: queries.length === 1 ? 'query' : 'queries',
          pagesUnit: pagesRead === 1 ? 'page read' : 'pages read',
          secShort: 's',
        };

  const metricParts: string[] = [];
  if (sourceCount > 0) metricParts.push(`${sourceCount} ${t.sourcesUnit}`);
  if (queries.length > 0) metricParts.push(`${queries.length} ${t.queriesUnit}`);
  if (pagesRead > 0) metricParts.push(`${pagesRead} ${t.pagesUnit}`);
  if (!isLive && durationSec && durationSec > 0) metricParts.push(`${durationSec}${t.secShort}`);

  const stepIcon = (stage: DeepResearchStage) => {
    switch (stage) {
      case 'planning':
        return <Sparkles className="w-3 h-3 shrink-0" />;
      case 'searching':
        return <Globe className="w-3 h-3 shrink-0" />;
      case 'reading':
        return <BookOpen className="w-3 h-3 shrink-0" />;
      case 'writing':
        return <FileText className="w-3 h-3 shrink-0" />;
    }
  };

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
      {/* Header / Disclosure Toggle */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-3 py-2.5 text-left hover:opacity-80 transition-opacity cursor-pointer"
        aria-expanded={open}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Telescope className="w-4 h-4 text-[var(--editorial-accent)] shrink-0" />
          <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span className="text-[12.5px] font-semibold tracking-[-0.01em] text-[var(--tx)]">
              {t.title}
            </span>
            {isLive ? (
              <TextMorph
                text={t.stageLabels[currentStage]}
                className="text-[12px] text-[var(--mut)] truncate animate-shimmer"
              />
            ) : metricParts.length > 0 ? (
              <span className="text-[12px] text-[var(--mut)] tabular-nums truncate">
                {metricParts.join(' · ')}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-[var(--mut)]">
          {isLive && (sourceCount > 0 || pagesRead > 0) && (
            <span className="hidden sm:inline-flex items-baseline gap-1.5 text-[11px] tabular-nums text-[var(--mut)]">
              {sourceCount > 0 && (
                <span className="inline-flex items-baseline gap-1">
                  <OdometerNumber value={sourceCount} />
                  <span>{t.sourcesUnit}</span>
                </span>
              )}
              {pagesRead > 0 && (
                <>
                  {sourceCount > 0 && <span aria-hidden="true">·</span>}
                  <span className="inline-flex items-baseline gap-1">
                    <OdometerNumber value={pagesRead} />
                    <span>{t.pagesUnit}</span>
                  </span>
                </>
              )}
            </span>
          )}
          <IconSwap iconKey={open ? 'open' : 'closed'}>
            {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </IconSwap>
        </div>
      </button>

      {/* Subtle hairline activity track while live */}
      {isLive && (
        <div className="h-[1.5px] w-full bg-[var(--bd)] overflow-hidden relative" aria-hidden="true">
          <motion.span
            className="absolute inset-y-0 left-0 w-1/3 bg-[var(--editorial-accent)]"
            initial={{ x: '-100%' }}
            animate={{ x: '320%' }}
            transition={{
              duration: 1.5,
              repeat: Infinity,
              ease: [0.4, 0, 0.2, 1],
            }}
          />
        </div>
      )}

      {/* Expandable Research Plan & Audit Drawer */}
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden border-t border-[var(--bd)]/70"
          >
            <div className="py-3 space-y-3 text-[12.5px]">
              {/* 4-Stage Pipeline Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-[var(--bd)]/60 pb-2.5">
                {t.steps.map((step, idx) => {
                  const isDone = !isLive || idx < currentStageIdx;
                  const isActive = isLive && idx === currentStageIdx;
                  return (
                    <div
                      key={step.id}
                      className={`flex items-center gap-1.5 text-[11.5px] transition-colors ${
                        isActive
                          ? 'text-[var(--editorial-accent)] font-semibold'
                          : isDone
                            ? 'text-[var(--tx)]'
                            : 'text-[var(--mut)]/65'
                      }`}
                    >
                      {isDone ? (
                        <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : (
                        <span className={isActive ? 'text-[var(--editorial-accent)]' : 'opacity-70'}>
                          {stepIcon(step.id)}
                        </span>
                      )}
                      <span className="truncate">{step.label}</span>
                    </div>
                  );
                })}
              </div>

              {/* Objective */}
              {objective && (
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-[var(--mut)]">
                    {t.objectiveLabel}
                  </div>
                  <p className="text-[12.5px] leading-relaxed text-[var(--tx)]">{objective}</p>
                </div>
              )}

              {/* Planned Angles */}
              {angles.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-[var(--mut)]">
                    {t.anglesLabel}
                  </div>
                  <ol className="space-y-1 text-[12px] text-[var(--mut)]">
                    {angles.map((angle, idx) => (
                      <li key={idx} className="flex items-start gap-2 leading-snug">
                        <span className="tabular-nums text-[11px] text-[var(--mut)]/75 mt-0.5 shrink-0">
                          {idx + 1}.
                        </span>
                        <span className="text-[var(--tx)]/90">{angle}</span>
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {/* Executed Queries */}
              {queries.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[11px] font-medium text-[var(--mut)]">
                    {t.queriesLabel}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {queries.map((q, idx) => (
                      <div
                        key={idx}
                        className="flex items-center gap-1.5 text-[11.5px] text-[var(--mut)] truncate"
                        title={q}
                      >
                        <Globe className="w-3 h-3 shrink-0 opacity-60" />
                        <span className="truncate">{q}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Footer Metrics Row on Mobile/Live */}
              {metricParts.length > 0 && (
                <div className="pt-1.5 border-t border-[var(--bd)]/50 text-[11.5px] text-[var(--mut)] tabular-nums">
                  {metricParts.join(' · ')}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
