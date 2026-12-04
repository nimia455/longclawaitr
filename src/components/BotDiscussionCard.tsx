import React, { useState } from 'react';
import {
  Bot,
  ChevronDown,
  ChevronUp,
  Code2,
  FileText,
  Globe,
  Square,
  Terminal,
  Volume2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { BotActionReceipt, BotDiscussionTurn } from '../lib/firebase';

interface BotDiscussionCardProps {
  turns: BotDiscussionTurn[];
  actions?: BotActionReceipt[];
  lang: 'en' | 'tr';
  isLive?: boolean;
  statusLabel?: string | null;
  defaultOpen?: boolean;
  speakingTurnId: string | null;
  onPlayDebate: (turns: BotDiscussionTurn[]) => void;
  onStopDebate: () => void;
}

const BOT_META: Record<
  BotDiscussionTurn['bot'],
  {
    name: string;
    roleEn: string;
    roleTr: string;
    dotClass: string;
    railClass: string;
    nameClass: string;
  }
> = {
  nova: {
    name: 'Nova',
    roleEn: 'Lead',
    roleTr: 'Lider',
    dotClass: 'bg-emerald-500',
    railClass: 'border-emerald-500/45',
    nameClass: 'text-emerald-600 dark:text-emerald-400',
  },
  kael: {
    name: 'Kael',
    roleEn: 'Reviewer',
    roleTr: 'Denetçi',
    dotClass: 'bg-amber-500',
    railClass: 'border-amber-500/45',
    nameClass: 'text-amber-600 dark:text-amber-400',
  },
  vex: {
    name: 'Vex',
    roleEn: 'Builder',
    roleTr: 'Geliştirici',
    dotClass: 'bg-indigo-500',
    railClass: 'border-indigo-500/45',
    nameClass: 'text-indigo-600 dark:text-indigo-400',
  },
};

function ActionIcon({ kind }: { kind: BotActionReceipt['kind'] }) {
  if (kind === 'code') return <Code2 className="w-3 h-3 text-indigo-500 shrink-0" />;
  if (kind === 'terminal') return <Terminal className="w-3 h-3 text-emerald-500 shrink-0" />;
  if (kind === 'search') return <Globe className="w-3 h-3 text-amber-500 shrink-0" />;
  return <FileText className="w-3 h-3 text-[var(--mut)] shrink-0" />;
}

export function BotDiscussionCard({
  turns,
  actions = [],
  lang,
  isLive = false,
  statusLabel,
  defaultOpen = true,
  speakingTurnId,
  onPlayDebate,
  onStopDebate,
}: BotDiscussionCardProps) {
  const [open, setOpen] = useState(defaultOpen);
  const isTr = lang === 'tr';

  const isPlayingThisDebate = Boolean(
    speakingTurnId && turns.some((t) => t.id === speakingTurnId)
  );
  const effectiveOpen = isLive ? true : open;

  return (
    <div className="rounded-2xl border border-[var(--bd)]/80 bg-[var(--surf)]/55 overflow-hidden">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[var(--bd)]/55">
        <button
          type="button"
          onClick={() => {
            if (!isLive) setOpen((prev) => !prev);
          }}
          className={`flex items-center gap-2 min-w-0 text-xs font-medium text-[var(--tx)] ${
            isLive ? 'cursor-default' : 'cursor-pointer hover:opacity-85'
          }`}
        >
          <Bot className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" />
          <span className={isLive ? 'animate-shimmer truncate' : 'truncate'}>
            {isLive
              ? statusLabel || (isTr ? 'Botlar çalışıyor…' : 'Bots are working…')
              : isTr
                ? `Bot ekibi · ${turns.length} not${actions.length > 0 ? ` · ${actions.length} işlem` : ''}`
                : `Bot crew · ${turns.length} notes${actions.length > 0 ? ` · ${actions.length} action${actions.length > 1 ? 's' : ''}` : ''}`}
          </span>
          {!isLive &&
            (effectiveOpen ? (
              <ChevronUp className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-[var(--mut)] shrink-0" />
            ))}
        </button>

        {turns.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (isPlayingThisDebate) {
                onStopDebate();
              } else {
                onPlayDebate(turns);
              }
            }}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer shrink-0 ${
              isPlayingThisDebate
                ? 'bg-[var(--ac)] text-[var(--on)]'
                : 'text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--card)]'
            }`}
            title={
              isPlayingThisDebate
                ? isTr
                  ? 'Sesi hemen durdur'
                  : 'Stop voice now'
                : isTr
                  ? 'Tartışmayı sesli dinle'
                  : 'Listen to the debate'
            }
          >
            {isPlayingThisDebate ? (
              <>
                <Square className="w-2.5 h-2.5 fill-current" />
                <span>{isTr ? 'Sesi durdur' : 'Stop voice'}</span>
              </>
            ) : (
              <>
                <Volume2 className="w-3 h-3" />
                <span>{isTr ? 'Dinle' : 'Listen'}</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Debate Turns & Concrete Work Receipts */}
      <AnimatePresence initial={false}>
        {effectiveOpen && (
          <motion.div
            initial={isLive ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="px-3.5 py-2.5 space-y-2.5">
              {turns.length === 0 && isLive ? (
                <div className="flex items-center gap-2 py-1 text-xs text-[var(--mut)]">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse [animation-delay:120ms]" />
                  <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-pulse [animation-delay:240ms]" />
                  <span className="ml-1">
                    {statusLabel || (isTr ? 'Botlar konuyu inceliyor…' : 'Bots are on it…')}
                  </span>
                </div>
              ) : (
                turns.map((turn) => {
                  const meta = BOT_META[turn.bot] || BOT_META.nova;
                  const isSpeaking = speakingTurnId === turn.id;
                  return (
                    <motion.div
                      key={turn.id}
                      initial={{ opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className={`pl-3 border-l-2 ${meta.railClass} transition-colors ${
                        isSpeaking ? 'bg-[var(--card)]/70 py-1.5 pr-2.5 rounded-r-lg -ml-0.5' : ''
                      }`}
                    >
                      <div className="flex items-center gap-1.5 mb-0.5">
                        <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass} shrink-0`} />
                        <span className={`text-[11.5px] font-semibold ${meta.nameClass}`}>
                          {meta.name}
                        </span>
                        <span className="text-[11px] text-[var(--mut)]">
                          · {isTr ? meta.roleTr : meta.roleEn}
                        </span>
                        {isSpeaking && (
                          <span
                            className="inline-flex items-end gap-[2px] h-3 ml-1"
                            aria-label={isTr ? 'Konuşuyor' : 'Speaking'}
                          >
                            <span className="w-[2px] h-1.5 rounded-full bg-[var(--tx)] animate-pulse" />
                            <span className="w-[2px] h-2.5 rounded-full bg-[var(--tx)] animate-pulse [animation-delay:110ms]" />
                            <span className="w-[2px] h-1.5 rounded-full bg-[var(--tx)] animate-pulse [animation-delay:220ms]" />
                          </span>
                        )}
                      </div>
                      <p className="text-[13px] leading-relaxed text-[var(--tx)]/90">
                        {turn.text}
                      </p>
                    </motion.div>
                  );
                })
              )}

              {/* Concrete Background Actions Executed Inside Hidden OS */}
              {actions.length > 0 && (
                <div className="pt-2 mt-1 border-t border-[var(--bd)]/55 space-y-1">
                  {actions.map((act) => (
                    <div
                      key={act.id}
                      className="flex items-center gap-2 text-[11.5px] text-[var(--mut)] font-mono"
                    >
                      <ActionIcon kind={act.kind} />
                      <span className="text-[var(--tx)]/85 truncate">{act.label}</span>
                      {act.detail && (
                        <span className="text-[var(--mut)] truncate">· {act.detail}</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
