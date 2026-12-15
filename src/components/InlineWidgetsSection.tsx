import React, { useState } from 'react';
import {
  Calendar,
  Crown,
  Timer,
  Calculator,
  CheckSquare,
  ArrowLeftRight,
  Globe,
  FileText,
  PenTool,
  Grid3x3,
  Hash,
  Layers,
  BookOpen,
  Palette,
  ChevronDown,
  ChevronUp,
  X,
  Plus,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { Language } from '../lib/i18n';
import {
  SPRING_ENTRY_ANIMATE,
  TOOL_CARD_INITIAL,
  TOOL_CARD_SPRING,
} from '../lib/motion';
import {
  getWidgetCatalogEntry,
  getWidgetCategoryLabel,
  InlineWidgetSpec,
  WIDGET_CATALOG,
  WidgetCategory,
  WidgetType,
} from '../lib/widgets';
import { ChessWidget } from './widgets/ChessWidget';
import {
  Game2048Widget,
  MemoryMatchWidget,
  SketchWidget,
  TicTacToeWidget,
} from './widgets/GamesWidgets';
import {
  CalculatorWidget,
  CalendarWidget,
  ConverterWidget,
  FlashcardsWidget,
  NotesWidget,
  PaletteWidget,
  PomodoroWidget,
  TodoWidget,
  WorldClockWidget,
} from './widgets/ProductivityWidgets';
import { GoogleMapsWidget } from './widgets/GoogleMapsWidget';
import { GoogleMapsIcon } from './Icons';

export function WidgetTypeIcon({
  type,
  className = 'w-4 h-4',
}: {
  type: WidgetType;
  className?: string;
}) {
  switch (type) {
    case 'calendar':
      return <Calendar className={className} />;
    case 'chess':
      return <Crown className={className} />;
    case 'pomodoro':
      return <Timer className={className} />;
    case 'calculator':
      return <Calculator className={className} />;
    case 'todo':
      return <CheckSquare className={className} />;
    case 'converter':
      return <ArrowLeftRight className={className} />;
    case 'worldclock':
      return <Globe className={className} />;
    case 'notes':
      return <FileText className={className} />;
    case 'sketch':
      return <PenTool className={className} />;
    case 'tictactoe':
      return <Grid3x3 className={className} />;
    case 'game2048':
      return <Hash className={className} />;
    case 'memory':
      return <Layers className={className} />;
    case 'flashcards':
      return <BookOpen className={className} />;
    case 'palette':
      return <Palette className={className} />;
    case 'maps':
      return <GoogleMapsIcon className={className} />;
  }
}

function renderWidgetBody(spec: InlineWidgetSpec, messageId: string, lang: Language) {
  const storageKey = `${messageId}_${spec.id}`;
  switch (spec.type) {
    case 'calendar':
      return (
        <CalendarWidget
          lang={lang}
          initialEvents={spec.events}
          storageKey={storageKey}
        />
      );
    case 'chess':
      return <ChessWidget lang={lang} />;
    case 'pomodoro':
      return <PomodoroWidget lang={lang} initialMinutes={spec.minutes} />;
    case 'calculator':
      return <CalculatorWidget lang={lang} />;
    case 'todo':
      return (
        <TodoWidget
          lang={lang}
          initialItems={spec.items}
          storageKey={storageKey}
        />
      );
    case 'converter':
      return <ConverterWidget lang={lang} />;
    case 'worldclock':
      return <WorldClockWidget lang={lang} />;
    case 'notes':
      return (
        <NotesWidget
          lang={lang}
          initialText={spec.noteText}
          storageKey={storageKey}
        />
      );
    case 'sketch':
      return <SketchWidget lang={lang} />;
    case 'tictactoe':
      return <TicTacToeWidget lang={lang} />;
    case 'game2048':
      return <Game2048Widget lang={lang} />;
    case 'memory':
      return <MemoryMatchWidget lang={lang} />;
    case 'flashcards':
      return <FlashcardsWidget lang={lang} initialCards={spec.cards} />;
    case 'palette':
      return <PaletteWidget lang={lang} initialColors={spec.colors} />;
    case 'maps':
      return (
        <GoogleMapsWidget
          lang={lang}
          initialQuery={spec.mapQuery}
          initialOrigin={spec.mapOrigin}
          initialDestination={spec.mapDestination}
          initialTravelMode={spec.mapTravelMode}
        />
      );
  }
}

interface InlineWidgetsSectionProps {
  messageId: string;
  lang: Language;
  aiWidgets: InlineWidgetSpec[];
  userWidgets: InlineWidgetSpec[];
  pickerOpen: boolean;
  onClosePicker: () => void;
  onOpenWidget: (type: WidgetType) => void;
  onRemoveWidget: (widgetId: string, isAiWidget: boolean) => void;
}

export function InlineWidgetsSection({
  messageId,
  lang,
  aiWidgets,
  userWidgets,
  pickerOpen,
  onClosePicker,
  onOpenWidget,
  onRemoveWidget,
}: InlineWidgetsSectionProps) {
  const prefersReducedMotion = useReducedMotion();
  const [collapsedIds, setCollapsedIds] = useState<Record<string, boolean>>({});
  const [activeCategory, setActiveCategory] = useState<'all' | WidgetCategory>('all');

  const combined: Array<{ spec: InlineWidgetSpec; isAi: boolean }> = [
    ...aiWidgets.map((spec) => ({ spec, isAi: true })),
    ...userWidgets.map((spec) => ({ spec, isAi: false })),
  ];

  const filteredCatalog =
    activeCategory === 'all'
      ? WIDGET_CATALOG
      : WIDGET_CATALOG.filter((item) => item.category === activeCategory);

  if (combined.length === 0 && !pickerOpen) {
    return null;
  }

  return (
    <div className="space-y-3 pt-1">
      {/* Categorized Interactive App Picker */}
      <AnimatePresence>
        {pickerOpen && (
          <motion.div
            key={`${messageId}-picker`}
            initial={prefersReducedMotion ? false : TOOL_CARD_INITIAL}
            animate={SPRING_ENTRY_ANIMATE}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.985 }}
            transition={TOOL_CARD_SPRING}
            className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-4 space-y-3"
          >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-[var(--tx)]">
                {lang === 'tr' ? 'Yanıtın altında interaktif araç aç' : 'Open an interactive app below this reply'}
              </h4>
              <p className="text-[11px] text-[var(--mut)]">
                {lang === 'tr'
                  ? `${WIDGET_CATALOG.length} hazır araç ve oyun — tek tıkla sohbetin içinde çalışır`
                  : `${WIDGET_CATALOG.length} built-in apps & games — runs directly inside your conversation`}
              </p>
            </div>
            <button
              type="button"
              onClick={onClosePicker}
              aria-label={lang === 'tr' ? 'Kapat' : 'Close'}
              className="p-1.5 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--surf)] w-fit">
            {(
              [
                [
                  'all',
                  lang === 'tr'
                    ? `Tümü (${WIDGET_CATALOG.length})`
                    : `All (${WIDGET_CATALOG.length})`,
                ],
                ['productivity', getWidgetCategoryLabel('productivity', lang)],
                ['tools', getWidgetCategoryLabel('tools', lang)],
                ['games', getWidgetCategoryLabel('games', lang)],
              ] as const
            ).map(([cat, label]) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeCategory === cat
                    ? 'bg-[var(--tx)] text-[var(--bg)]'
                    : 'text-[var(--mut)] hover:text-[var(--tx)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
            {filteredCatalog.map((entry) => (
              <button
                key={entry.type}
                type="button"
                onClick={() => {
                  onOpenWidget(entry.type);
                  onClosePicker();
                }}
                className="group flex items-start gap-2.5 p-2.5 rounded-xl border border-[var(--bd)]/80 hover:border-[var(--tx)]/45 hover:bg-[var(--surf)]/65 text-left transition-colors cursor-pointer min-w-0"
              >
                <span className="w-7 h-7 rounded-lg bg-[var(--surf)] text-[var(--tx)] flex items-center justify-center shrink-0 mt-0.5">
                  <WidgetTypeIcon type={entry.type} className="w-3.5 h-3.5" />
                </span>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[var(--tx)] truncate">
                    {entry.label[lang]}
                  </div>
                  <div className="text-[11px] text-[var(--mut)] truncate">
                    {entry.shortDesc[lang]}
                  </div>
                </div>
              </button>
            ))}
          </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Active Inline Widgets */}
      <AnimatePresence initial={false}>
        {combined.map(({ spec, isAi }, wIdx) => {
          const meta = getWidgetCatalogEntry(spec.type);
          const collapsed = Boolean(collapsedIds[spec.id]);
          const title = spec.title || meta.label[lang];

          return (
            <motion.div
              key={spec.id}
              initial={prefersReducedMotion ? false : TOOL_CARD_INITIAL}
              animate={SPRING_ENTRY_ANIMATE}
              exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
              transition={{ ...TOOL_CARD_SPRING, delay: Math.min(wIdx * 0.04, 0.16) }}
              className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] overflow-hidden"
            >
              {/* Widget Header */}
              <div className="flex items-center justify-between gap-2 px-4 py-2.5 border-b border-[var(--bd)]/80 bg-[var(--surf)]/45">
                <div className="flex items-center gap-2 min-w-0">
                  <WidgetTypeIcon type={spec.type} className="w-4 h-4 text-[var(--tx)] shrink-0" />
                  <span className="text-xs font-semibold text-[var(--tx)] truncate">{title}</span>
                  <span aria-hidden="true" className="text-[var(--mut)]/60 text-xs">
                    ·
                  </span>
                  <span className="text-[11px] text-[var(--mut)] truncate hidden sm:inline">
                    {meta.shortDesc[lang]}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedIds((prev) => ({ ...prev, [spec.id]: !prev[spec.id] }))
                    }
                    aria-label={collapsed ? 'Expand' : 'Collapse'}
                    className="p-1.5 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                  >
                    {collapsed ? (
                      <ChevronDown className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronUp className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onRemoveWidget(spec.id, isAi)}
                    aria-label={lang === 'tr' ? 'Kapat' : 'Close'}
                    className="p-1.5 rounded-lg text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Widget Body */}
              {!collapsed && (
                <div className="p-4">
                  {renderWidgetBody(spec, messageId, lang)}
                </div>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

export function QuickAddWidgetPill({
  lang,
  onClick,
  active,
}: {
  lang: Language;
  onClick: () => void;
  active: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 px-2.5 py-1.5 sm:px-2 sm:py-1 rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
        active
          ? 'bg-[var(--tx)] text-[var(--bg)] font-medium'
          : 'hover:bg-[var(--surf)] hover:text-[var(--tx)]'
      }`}
    >
      <Plus className="w-3 h-3" />
      <span>{lang === 'tr' ? 'Araç aç' : 'Open app'}</span>
    </button>
  );
}
