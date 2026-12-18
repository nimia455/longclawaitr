import React, { useState } from 'react';
import {
  Bot,
  ChevronDown,
  ChevronUp,
  Code2,
  FileText,
  Globe,
  Terminal,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { BotActionReceipt, BotDiscussionTurn } from '../lib/firebase';
import {
  MESSAGE_ENTRY_SPRING,
  SPRING_ENTRY_ANIMATE,
  TOOL_CARD_INITIAL,
  TOOL_CARD_SPRING,
} from '../lib/motion';

interface BotDiscussionCardProps {
  turns: BotDiscussionTurn[];
  actions?: BotActionReceipt[];
  lang: 'en' | 'tr';
  isLive?: boolean;
  statusLabel?: string | null;
  defaultOpen?: boolean;
}

const BOT_META: Record<
  BotDiscussionTurn['bot'],
  {
    name: string;
    roleEn: string;
    roleTr: string;
    dotClass: string;
    nameClass: string;
  }
> = {
  nova: {
    name: 'Nova',
    roleEn: 'Lead',
    roleTr: 'Lider',
    dotClass: 'bg-emerald-500',
    nameClass: 'text-emerald-700 dark:text-emerald-400',
  },
  kael: {
    name: 'Kael',
    roleEn: 'Reviewer',
    roleTr: 'Denetçi',
    dotClass: 'bg-amber-500',
    nameClass: 'text-amber-700 dark:text-amber-400',
  },
  vex: {
    name: 'Vex',
    roleEn: 'Builder',
    roleTr: 'Geliştirici',
    dotClass: 'bg-[var(--code-accent)]',
    nameClass: 'text-[var(--code-accent)]',
  },
};

function ActionIcon({ kind }: { kind: BotActionReceipt['kind'] }) {
  if (kind === 'code') return <Code2 className="w-3 h-3 text-[var(--code-accent)] shrink-0" />;
  if (kind === 'terminal') return <Terminal className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />;
  if (kind === 'search') return <Globe className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />;
  return <FileText className="w-3 h-3 text-[var(--mut)] shrink-0" />;
}

export function BotDiscussionCard({
  turns,
  actions = [],
  lang,
  isLive = false,
  statusLabel,
  defaultOpen = true,
}: BotDiscussionCardProps) {
  const [open, setOpen] = useState(defaultOpen);
  const prefersReducedMotion = useReducedMotion();
  const isTr = lang === 'tr';

  const effectiveOpen = isLive ? true : open;

  return (
    <motion.div
      initial={prefersReducedMotion ? false : TOOL_CARD_INITIAL}
      animate={SPRING_ENTRY_ANIMATE}
      transition={TOOL_CARD_SPRING}
      className="border-y border-[var(--bd)] overflow-hidden"
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2 py-2 border-b border-[var(--bd)]/55">
        <button
          type="button"
          onClick={() => {
            if (!isLive) setOpen((prev) => !prev);
          }}
          className={`flex items-center gap-2 min-w-0 text-xs font-medium text-[var(--tx)] ${
            isLive ? 'cursor-default' : 'cursor-pointer hover:opacity-80'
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
            <div className="py-2">
              {turns.length === 0 && isLive ? (
                <div className="flex items-center gap-2 py-1.5 text-xs text-[var(--mut)]">
                  <span className="animate-shimmer">
                    {statusLabel || (isTr ? 'Botlar konuyu inceliyor…' : 'Bots are on it…')}
                  </span>
                </div>
              ) : (
                <div className="divide-y divide-[var(--bd)]/55">
                  {turns.map((turn) => {
                    const meta = BOT_META[turn.bot] || BOT_META.nova;
                    return (
                      <motion.div
                        key={turn.id}
                        initial={prefersReducedMotion ? false : { opacity: 0, y: 6 }}
                        animate={SPRING_ENTRY_ANIMATE}
                        transition={MESSAGE_ENTRY_SPRING}
                        className="py-2 first:pt-1 last:pb-1"
                      >
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className={`w-1.5 h-1.5 rounded-full ${meta.dotClass} shrink-0`} />
                          <span className={`text-[12px] font-semibold tracking-[-0.01em] ${meta.nameClass}`}>
                            {meta.name}
                          </span>
                          <span className="text-[11px] text-[var(--mut)]">
                            · {isTr ? meta.roleTr : meta.roleEn}
                          </span>
                        </div>
                        <p className="text-[13px] leading-relaxed text-[var(--tx)]/90 pl-3">
                          {turn.text}
                        </p>
                      </motion.div>
                    );
                  })}
                </div>
              )}

              {/* Concrete Background Actions Executed Inside Hidden OS */}
              {actions.length > 0 && (
                <div className="pt-2 mt-1 border-t border-[var(--bd)]/55 space-y-1">
                  {actions.map((act, aIdx) => (
                    <motion.div
                      key={act.id}
                      initial={prefersReducedMotion ? false : { opacity: 0, y: 5 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ ...MESSAGE_ENTRY_SPRING, delay: Math.min(aIdx * 0.03, 0.15) }}
                      className="flex items-center gap-2 text-[11.5px] text-[var(--mut)]"
                    >
                      <ActionIcon kind={act.kind} />
                      <span className="text-[var(--tx)]/85 truncate">{act.label}</span>
                      {act.detail && (
                        <span className="text-[var(--mut)] truncate">· {act.detail}</span>
                      )}
                    </motion.div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
