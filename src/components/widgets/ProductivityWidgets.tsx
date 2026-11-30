import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  Trash2,
  Play,
  Pause,
  RotateCcw,
  Check,
  Copy,
  Shuffle,
  Lock,
  Unlock,
  RefreshCw,
} from 'lucide-react';
import type { Language } from '../../lib/i18n';
import type { InlineWidgetSpec, WidgetCalendarEvent, WidgetFlashcard } from '../../lib/widgets';

/* =========================================================
   1. INTERACTIVE CALENDAR — Month grid + Day Events CRUD
   ========================================================= */

function formatDateKey(y: number, m: number, d: number): string {
  return `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function CalendarWidget({
  lang,
  initialEvents,
  storageKey,
}: {
  lang: Language;
  initialEvents?: WidgetCalendarEvent[];
  storageKey: string;
}) {
  const today = useMemo(() => new Date(), []);
  const todayKey = formatDateKey(today.getFullYear(), today.getMonth(), today.getDate());

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedKey, setSelectedKey] = useState<string>(() => {
    if (initialEvents && initialEvents[0]?.date && /^\d{4}-\d{2}-\d{2}$/.test(initialEvents[0].date)) {
      return initialEvents[0].date;
    }
    return todayKey;
  });

  const [events, setEvents] = useState<Array<WidgetCalendarEvent & { id: string }>>(() => {
    try {
      const saved = localStorage.getItem(`lc_cal_${storageKey}`);
      if (saved) return JSON.parse(saved);
    } catch {}
    return (initialEvents || []).map((ev, i) => ({ ...ev, id: `init-${i}` }));
  });

  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(`lc_cal_${storageKey}`, JSON.stringify(events));
    } catch {}
  }, [events, storageKey]);

  const monthLabel = useMemo(() => {
    const dt = new Date(viewYear, viewMonth, 1);
    return new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-US', {
      month: 'long',
      year: 'numeric',
    }).format(dt);
  }, [viewYear, viewMonth, lang]);

  const weekdays =
    lang === 'tr'
      ? ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz']
      : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  const calendarCells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const cells: Array<{ day: number | null; key: string }> = [];
    for (let i = 0; i < startOffset; i++) {
      cells.push({ day: null, key: `pad-${i}` });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ day: d, key: formatDateKey(viewYear, viewMonth, d) });
    }
    return cells;
  }, [viewYear, viewMonth]);

  const eventDates = useMemo(() => new Set(events.map((e) => e.date)), [events]);
  const selectedEvents = useMemo(
    () => events.filter((e) => e.date === selectedKey),
    [events, selectedKey]
  );

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  const addEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTitle.trim();
    if (!trimmed) return;
    setEvents((prev) => [
      ...prev,
      {
        id: `ev-${Date.now()}`,
        date: selectedKey,
        title: trimmed.slice(0, 80),
        ...(newTime.trim() ? { time: newTime.trim().slice(0, 10) } : {}),
      },
    ]);
    setNewTitle('');
    setNewTime('');
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-[1fr_230px] gap-4 items-start">
      {/* Month Grid */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-[var(--tx)] capitalize">{monthLabel}</h4>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setViewYear(today.getFullYear());
                setViewMonth(today.getMonth());
                setSelectedKey(todayKey);
              }}
              className="px-2 py-1 rounded-md text-[11px] font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
            >
              {lang === 'tr' ? 'Bugün' : 'Today'}
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              aria-label="Previous month"
              className="p-1.5 rounded-lg border border-[var(--bd)] text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              aria-label="Next month"
              className="p-1.5 rounded-lg border border-[var(--bd)] text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1 text-center">
          {weekdays.map((w) => (
            <div key={w} className="text-[11px] font-medium text-[var(--mut)] py-1">
              {w}
            </div>
          ))}
          {calendarCells.map((cell) => {
            if (cell.day === null) {
              return <div key={cell.key} className="h-9" />;
            }
            const isToday = cell.key === todayKey;
            const isSelected = cell.key === selectedKey;
            const hasEvents = eventDates.has(cell.key);
            return (
              <button
                key={cell.key}
                type="button"
                onClick={() => setSelectedKey(cell.key)}
                className={`relative h-9 rounded-lg text-xs font-mono tabular-nums flex flex-col items-center justify-center transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--tx)] text-[var(--bg)] font-semibold'
                    : isToday
                      ? 'border border-[var(--tx)] text-[var(--tx)] font-semibold'
                      : 'text-[var(--tx)] hover:bg-[var(--surf)]'
                }`}
              >
                <span>{cell.day}</span>
                {hasEvents && (
                  <span
                    className={`w-1 h-1 rounded-full mt-0.5 ${
                      isSelected ? 'bg-[var(--bg)]' : 'bg-[var(--tx)]'
                    }`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Selected Day Agenda */}
      <div className="space-y-2.5 md:border-l md:border-[var(--bd)] md:pl-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-mono tabular-nums font-semibold text-[var(--tx)]">
            {selectedKey}
          </span>
          <span className="text-[11px] text-[var(--mut)]">
            {selectedEvents.length} {lang === 'tr' ? 'etkinlik' : 'events'}
          </span>
        </div>

        <div className="space-y-1.5 max-h-40 overflow-y-auto">
          {selectedEvents.length === 0 ? (
            <p className="text-xs text-[var(--mut)] py-2">
              {lang === 'tr' ? 'Bu gün için kayıt yok.' : 'No events for this day.'}
            </p>
          ) : (
            selectedEvents.map((ev) => (
              <div
                key={ev.id}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-[var(--surf)]/75 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-medium text-[var(--tx)] truncate">{ev.title}</p>
                  {ev.time && (
                    <p className="text-[11px] font-mono tabular-nums text-[var(--mut)]">{ev.time}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setEvents((prev) => prev.filter((x) => x.id !== ev.id))}
                  aria-label="Remove event"
                  className="text-[var(--mut)] hover:text-[var(--tx)] shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        <form onSubmit={addEvent} className="space-y-1.5 pt-1">
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder={lang === 'tr' ? 'Not veya etkinlik ekle…' : 'Add event or note…'}
            className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)]"
          />
          <div className="flex items-center gap-1.5">
            <input
              type="time"
              value={newTime}
              onChange={(e) => setNewTime(e.target.value)}
              className="flex-1 px-2 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs font-mono text-[var(--tx)] focus:outline-none focus:border-[var(--tx)]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-xs font-medium cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'tr' ? 'Ekle' : 'Add'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* =========================================================
   2. POMODORO TIMER & STOPWATCH — Circular SVG + Chime
   ========================================================= */

function playChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [523.25, 659.25, 783.99].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.14);
      gain.gain.setValueAtTime(0.08, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.36);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1000);
  } catch {}
}

export function PomodoroWidget({ lang, initialMinutes }: { lang: Language; initialMinutes?: number }) {
  const [mode, setMode] = useState<'focus' | 'short' | 'long' | 'stopwatch'>('focus');
  const focusSeconds = (initialMinutes || 25) * 60;
  const durationMap = { focus: focusSeconds, short: 5 * 60, long: 15 * 60 };

  const [seconds, setSeconds] = useState(focusSeconds);
  const [running, setRunning] = useState(false);
  const [sessions, setSessions] = useState(0);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setSeconds((prev) => {
        if (mode === 'stopwatch') return prev + 1;
        if (prev <= 1) {
          setRunning(false);
          playChime();
          if (mode === 'focus') setSessions((s) => s + 1);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode]);

  const switchMode = (nextMode: 'focus' | 'short' | 'long' | 'stopwatch') => {
    setRunning(false);
    setMode(nextMode);
    setSeconds(nextMode === 'stopwatch' ? 0 : durationMap[nextMode]);
  };

  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  const formatted = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  const totalForMode = mode === 'stopwatch' ? 60 : durationMap[mode];
  const progress =
    mode === 'stopwatch'
      ? (seconds % 60) / 60
      : Math.max(0, Math.min(1, 1 - seconds / Math.max(1, totalForMode)));
  const radius = 52;
  const circumference = 2 * Math.PI * radius;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-5">
      <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
        <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="var(--bd)"
            strokeWidth="5"
          />
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke="var(--tx)"
            strokeWidth="5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference * (1 - progress)}
            className="transition-[stroke-dashoffset] duration-300"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-2xl font-semibold tabular-nums text-[var(--tx)]">
            {formatted}
          </span>
          <span className="text-[10px] text-[var(--mut)]">
            {sessions} {lang === 'tr' ? 'oturum' : 'done'}
          </span>
        </div>
      </div>

      <div className="flex-1 space-y-3 w-full">
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ['focus', lang === 'tr' ? `Odak (${initialMinutes || 25}dk)` : `Focus (${initialMinutes || 25}m)`],
              ['short', lang === 'tr' ? 'Kısa Mola' : 'Short Break'],
              ['long', lang === 'tr' ? 'Uzun Mola' : 'Long Break'],
              ['stopwatch', lang === 'tr' ? 'Kronometre' : 'Stopwatch'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => switchMode(id)}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                mode === id
                  ? 'bg-[var(--tx)] text-[var(--bg)]'
                  : 'bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-xs font-medium cursor-pointer"
          >
            {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>
              {running
                ? lang === 'tr'
                  ? 'Duraklat'
                  : 'Pause'
                : lang === 'tr'
                  ? 'Başlat'
                  : 'Start'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setRunning(false);
              setSeconds(mode === 'stopwatch' ? 0 : durationMap[mode]);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--bd)] text-xs font-medium text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{lang === 'tr' ? 'Sıfırla' : 'Reset'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   3. SCIENTIFIC CALCULATOR — Safe Recursive-Descent Parser
   ========================================================= */

function safeEvalMath(expr: string): number {
  const clean = expr
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/π/g, `(${Math.PI})`)
    .replace(/\be\b/g, `(${Math.E})`)
    .replace(/\s+/g, '');

  let pos = 0;

  const peek = () => clean[pos] || '';
  const consume = () => clean[pos++] || '';

  function parseExpr(): number {
    let left = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') left = right === 0 ? NaN : left / right;
      else left = left % right;
    }
    return left;
  }

  function parsePower(): number {
    const base = parseUnary();
    if (peek() === '^') {
      consume();
      return Math.pow(base, parsePower());
    }
    return base;
  }

  function parseUnary(): number {
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  }

  function parsePrimary(): number {
    if (peek() === '(') {
      consume();
      const val = parseExpr();
      if (peek() === ')') consume();
      return val;
    }
    // Functions: sin, cos, tan, sqrt, log, ln, abs
    const fnMatch = clean.slice(pos).match(/^(sin|cos|tan|sqrt|log|ln|abs)\(/);
    if (fnMatch) {
      const fn = fnMatch[1];
      pos += fn.length + 1;
      const arg = parseExpr();
      if (peek() === ')') consume();
      if (fn === 'sin') return Math.sin((arg * Math.PI) / 180);
      if (fn === 'cos') return Math.cos((arg * Math.PI) / 180);
      if (fn === 'tan') return Math.tan((arg * Math.PI) / 180);
      if (fn === 'sqrt') return Math.sqrt(arg);
      if (fn === 'log') return Math.log10(arg);
      if (fn === 'ln') return Math.log(arg);
      return Math.abs(arg);
    }

    const numMatch = clean.slice(pos).match(/^\d+(?:\.\d+)?/);
    if (numMatch) {
      pos += numMatch[0].length;
      return parseFloat(numMatch[0]);
    }
    return NaN;
  }

  const result = parseExpr();
  if (pos !== clean.length || !Number.isFinite(result)) return NaN;
  return Number(result.toPrecision(12));
}

export function CalculatorWidget({ lang }: { lang: Language }) {
  const [expr, setExpr] = useState('');
  const [result, setResult] = useState('0');
  const [history, setHistory] = useState<Array<{ expr: string; res: string }>>([]);

  const evaluate = () => {
    if (!expr.trim()) return;
    const val = safeEvalMath(expr);
    const formatted = Number.isNaN(val) ? (lang === 'tr' ? 'Hata' : 'Error') : String(val);
    setResult(formatted);
    if (!Number.isNaN(val)) {
      setHistory((prev) => [{ expr, res: formatted }, ...prev].slice(0, 6));
      setExpr(formatted);
    }
  };

  const append = (token: string) => setExpr((prev) => prev + token);

  const buttons = [
    ['sin(', 'cos(', 'tan(', 'sqrt(', 'C'],
    ['(', ')', '^', '÷', '⌫'],
    ['7', '8', '9', '×', 'log('],
    ['4', '5', '6', '−', 'ln('],
    ['1', '2', '3', '+', 'π'],
    ['0', '.', '%', '=', 'e'],
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-[1fr_190px] gap-4 items-start">
      <div className="space-y-2.5">
        <div className="p-3 rounded-xl border border-[var(--bd)] bg-[var(--surf)]/60 text-right space-y-1">
          <input
            type="text"
            value={expr}
            onChange={(e) => setExpr(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                evaluate();
              }
            }}
            placeholder="0"
            className="w-full bg-transparent text-right font-mono text-xs text-[var(--mut)] focus:outline-none"
          />
          <div className="font-mono text-2xl font-semibold tabular-nums text-[var(--tx)] truncate">
            {result}
          </div>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {buttons.flat().map((btn) => {
            const isEqual = btn === '=';
            const isClear = btn === 'C' || btn === '⌫';
            return (
              <button
                key={btn}
                type="button"
                onClick={() => {
                  if (btn === 'C') {
                    setExpr('');
                    setResult('0');
                  } else if (btn === '⌫') {
                    setExpr((prev) => prev.slice(0, -1));
                  } else if (isEqual) {
                    evaluate();
                  } else {
                    append(btn);
                  }
                }}
                className={`h-10 rounded-lg text-xs font-mono font-medium transition-colors cursor-pointer ${
                  isEqual
                    ? 'bg-[var(--tx)] text-[var(--bg)] font-bold'
                    : isClear
                      ? 'bg-[var(--surf)] text-[var(--tx)] border border-[var(--bd)]'
                      : 'border border-[var(--bd)] text-[var(--tx)] hover:bg-[var(--surf)]'
                }`}
              >
                {btn}
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2 md:border-l md:border-[var(--bd)] md:pl-3.5 text-xs">
        <div className="text-[11px] font-medium text-[var(--mut)]">
          {lang === 'tr' ? 'Geçmiş' : 'History'}
        </div>
        {history.length === 0 ? (
          <p className="text-[11px] text-[var(--mut)]/80">
            {lang === 'tr' ? 'Henüz hesaplama yok.' : 'No calculations yet.'}
          </p>
        ) : (
          <div className="space-y-1.5">
            {history.map((h, i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setExpr(h.res);
                  setResult(h.res);
                }}
                className="w-full text-right px-2 py-1.5 rounded-lg hover:bg-[var(--surf)] transition-colors cursor-pointer"
              >
                <div className="font-mono text-[11px] text-[var(--mut)] truncate">{h.expr}</div>
                <div className="font-mono text-xs font-semibold tabular-nums text-[var(--tx)]">
                  = {h.res}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/* =========================================================
   4. INTERACTIVE TODO / CHECKLIST
   ========================================================= */

export function TodoWidget({
  lang,
  initialItems,
  storageKey,
}: {
  lang: Language;
  initialItems?: InlineWidgetSpec['items'];
  storageKey: string;
}) {
  const [items, setItems] = useState<Array<{ id: string; text: string; done: boolean }>>(() => {
    try {
      const saved = localStorage.getItem(`lc_todo_${storageKey}`);
      if (saved) return JSON.parse(saved);
    } catch {}
    if (initialItems && initialItems.length > 0) {
      return initialItems.map((it, i) => ({ id: `t-${i}`, text: it.text, done: Boolean(it.done) }));
    }
    return [];
  });
  const [draft, setDraft] = useState('');
  const [filter, setFilter] = useState<'all' | 'active' | 'done'>('all');

  useEffect(() => {
    try {
      localStorage.setItem(`lc_todo_${storageKey}`, JSON.stringify(items));
    } catch {}
  }, [items, storageKey]);

  const doneCount = items.filter((i) => i.done).length;
  const visible = items.filter((i) =>
    filter === 'all' ? true : filter === 'done' ? i.done : !i.done
  );

  const addItem = (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text) return;
    setItems((prev) => [...prev, { id: `t-${Date.now()}`, text: text.slice(0, 140), done: false }]);
    setDraft('');
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-mono tabular-nums text-[var(--mut)]">
          {doneCount}/{items.length} {lang === 'tr' ? 'tamamlandı' : 'completed'}
        </span>
        <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--surf)] border border-[var(--bd)]">
          {(
            [
              ['all', lang === 'tr' ? 'Tümü' : 'All'],
              ['active', lang === 'tr' ? 'Açık' : 'Active'],
              ['done', lang === 'tr' ? 'Biten' : 'Done'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFilter(id)}
              className={`px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                filter === id ? 'bg-[var(--tx)] text-[var(--bg)]' : 'text-[var(--mut)] hover:text-[var(--tx)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {items.length > 0 && (
        <div className="w-full h-1.5 rounded-full bg-[var(--surf)] overflow-hidden">
          <div
            className="h-full bg-[var(--tx)] transition-all duration-300"
            style={{ width: `${Math.round((doneCount / items.length) * 100)}%` }}
          />
        </div>
      )}

      <div className="space-y-1.5 max-h-52 overflow-y-auto">
        {visible.length === 0 ? (
          <p className="text-xs text-[var(--mut)] py-2">
            {lang === 'tr' ? 'Aşağıdan yeni bir görev ekle.' : 'Add a task below to get started.'}
          </p>
        ) : (
          visible.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg border border-[var(--bd)]/80 hover:bg-[var(--surf)]/50 transition-colors"
            >
              <button
                type="button"
                onClick={() =>
                  setItems((prev) =>
                    prev.map((x) => (x.id === item.id ? { ...x, done: !x.done } : x))
                  )
                }
                className="flex items-center gap-2.5 flex-1 min-w-0 text-left cursor-pointer"
              >
                <span
                  className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                    item.done
                      ? 'bg-[var(--tx)] border-[var(--tx)] text-[var(--bg)]'
                      : 'border-[var(--mut)]'
                  }`}
                >
                  {item.done && <Check className="w-3 h-3" />}
                </span>
                <span
                  className={`text-xs break-words ${
                    item.done ? 'line-through text-[var(--mut)]' : 'text-[var(--tx)]'
                  }`}
                >
                  {item.text}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setItems((prev) => prev.filter((x) => x.id !== item.id))}
                aria-label="Delete task"
                className="text-[var(--mut)] hover:text-[var(--tx)] shrink-0 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))
        )}
      </div>

      <form onSubmit={addItem} className="flex items-center gap-2">
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={lang === 'tr' ? 'Yeni görev yaz…' : 'Write a new task…'}
          className="flex-1 px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)]"
        />
        <button
          type="submit"
          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-xs font-medium cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>{lang === 'tr' ? 'Ekle' : 'Add'}</span>
        </button>
      </form>
    </div>
  );
}

/* =========================================================
   5. UNIT CONVERTER — Length, Weight, Temp, Data, Speed, Time
   ========================================================= */

type ConvCategory = 'length' | 'weight' | 'temp' | 'data' | 'speed' | 'time';

const CONV_UNITS: Record<ConvCategory, Array<{ id: string; label: string; toBase: number }>> = {
  length: [
    { id: 'm', label: 'Meters (m)', toBase: 1 },
    { id: 'km', label: 'Kilometers (km)', toBase: 1000 },
    { id: 'cm', label: 'Centimeters (cm)', toBase: 0.01 },
    { id: 'mi', label: 'Miles (mi)', toBase: 1609.344 },
    { id: 'ft', label: 'Feet (ft)', toBase: 0.3048 },
    { id: 'in', label: 'Inches (in)', toBase: 0.0254 },
  ],
  weight: [
    { id: 'kg', label: 'Kilograms (kg)', toBase: 1 },
    { id: 'g', label: 'Grams (g)', toBase: 0.001 },
    { id: 'lb', label: 'Pounds (lb)', toBase: 0.45359237 },
    { id: 'oz', label: 'Ounces (oz)', toBase: 0.0283495 },
  ],
  temp: [
    { id: 'c', label: 'Celsius (°C)', toBase: 1 },
    { id: 'f', label: 'Fahrenheit (°F)', toBase: 1 },
    { id: 'k', label: 'Kelvin (K)', toBase: 1 },
  ],
  data: [
    { id: 'kb', label: 'KB', toBase: 1024 },
    { id: 'mb', label: 'MB', toBase: 1024 ** 2 },
    { id: 'gb', label: 'GB', toBase: 1024 ** 3 },
    { id: 'tb', label: 'TB', toBase: 1024 ** 4 },
  ],
  speed: [
    { id: 'kmh', label: 'km/h', toBase: 1 / 3.6 },
    { id: 'mph', label: 'mph', toBase: 0.44704 },
    { id: 'ms', label: 'm/s', toBase: 1 },
    { id: 'kn', label: 'Knots', toBase: 0.514444 },
  ],
  time: [
    { id: 's', label: 'Seconds', toBase: 1 },
    { id: 'min', label: 'Minutes', toBase: 60 },
    { id: 'hr', label: 'Hours', toBase: 3600 },
    { id: 'day', label: 'Days', toBase: 86400 },
  ],
};

function convertValue(cat: ConvCategory, val: number, from: string, to: string): number {
  if (!Number.isFinite(val)) return NaN;
  if (cat === 'temp') {
    let celsius = val;
    if (from === 'f') celsius = ((val - 32) * 5) / 9;
    else if (from === 'k') celsius = val - 273.15;
    if (to === 'c') return celsius;
    if (to === 'f') return (celsius * 9) / 5 + 32;
    return celsius + 273.15;
  }
  const units = CONV_UNITS[cat];
  const f = units.find((u) => u.id === from);
  const t = units.find((u) => u.id === to);
  if (!f || !t) return NaN;
  return (val * f.toBase) / t.toBase;
}

export function ConverterWidget({ lang }: { lang: Language }) {
  const [cat, setCat] = useState<ConvCategory>('length');
  const [fromUnit, setFromUnit] = useState('km');
  const [toUnit, setToUnit] = useState('mi');
  const [rawVal, setRawVal] = useState('10');

  const handleCatChange = (next: ConvCategory) => {
    setCat(next);
    const list = CONV_UNITS[next];
    setFromUnit(list[0].id);
    setToUnit(list[1]?.id || list[0].id);
  };

  const numericVal = parseFloat(rawVal);
  const converted = convertValue(cat, numericVal, fromUnit, toUnit);
  const formattedOut = Number.isFinite(converted)
    ? Number(converted.toPrecision(8)).toString()
    : '—';

  const catLabels: Record<ConvCategory, string> =
    lang === 'tr'
      ? { length: 'Uzunluk', weight: 'Ağırlık', temp: 'Sıcaklık', data: 'Veri', speed: 'Hız', time: 'Zaman' }
      : { length: 'Length', weight: 'Weight', temp: 'Temp', data: 'Data', speed: 'Speed', time: 'Time' };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(CONV_UNITS) as ConvCategory[]).map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => handleCatChange(c)}
            className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer whitespace-nowrap ${
              cat === c
                ? 'bg-[var(--tx)] text-[var(--bg)]'
                : 'bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)]'
            }`}
          >
            {catLabels[c]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] gap-2.5 items-end">
        <div className="space-y-1.5">
          <select
            value={fromUnit}
            onChange={(e) => setFromUnit(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs text-[var(--tx)]"
          >
            {CONV_UNITS[cat].map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>
          <input
            type="number"
            value={rawVal}
            onChange={(e) => setRawVal(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] font-mono text-base tabular-nums text-[var(--tx)] focus:outline-none focus:border-[var(--tx)]"
          />
        </div>

        <button
          type="button"
          onClick={() => {
            setFromUnit(toUnit);
            setToUnit(fromUnit);
          }}
          title={lang === 'tr' ? 'Değiştir' : 'Swap'}
          className="h-10 px-3 rounded-lg border border-[var(--bd)] text-xs font-medium text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer self-end"
        >
          ⇄
        </button>

        <div className="space-y-1.5">
          <select
            value={toUnit}
            onChange={(e) => setToUnit(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs text-[var(--tx)]"
          >
            {CONV_UNITS[cat].map((u) => (
              <option key={u.id} value={u.id}>
                {u.label}
              </option>
            ))}
          </select>
          <div className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--surf)]/60 font-mono text-base font-semibold tabular-nums text-[var(--tx)] truncate">
            {formattedOut}
          </div>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   6. WORLD CLOCK — Live Ticking Global Timezones
   ========================================================= */

const WORLD_CITIES = [
  { id: 'istanbul', label: 'Istanbul', tz: 'Europe/Istanbul' },
  { id: 'london', label: 'London', tz: 'Europe/London' },
  { id: 'newyork', label: 'New York', tz: 'America/New_York' },
  { id: 'tokyo', label: 'Tokyo', tz: 'Asia/Tokyo' },
  { id: 'berlin', label: 'Berlin', tz: 'Europe/Berlin' },
  { id: 'sanfrancisco', label: 'San Francisco', tz: 'America/Los_Angeles' },
  { id: 'dubai', label: 'Dubai', tz: 'Asia/Dubai' },
  { id: 'sydney', label: 'Sydney', tz: 'Australia/Sydney' },
];

export function WorldClockWidget({ lang }: { lang: Language }) {
  const [now, setNow] = useState(() => new Date());
  const [selectedIds, setSelectedIds] = useState<string[]>([
    'istanbul',
    'london',
    'newyork',
    'tokyo',
  ]);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const toggleCity = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id)
        ? prev.length > 1
          ? prev.filter((c) => c !== id)
          : prev
        : [...prev, id]
    );
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {WORLD_CITIES.filter((c) => selectedIds.includes(c.id)).map((city) => {
          const timeStr = new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-US', {
            timeZone: city.tz,
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
          }).format(now);
          const dayStr = new Intl.DateTimeFormat(lang === 'tr' ? 'tr-TR' : 'en-US', {
            timeZone: city.tz,
            weekday: 'short',
            day: 'numeric',
            month: 'short',
          }).format(now);
          const hourNum = Number(timeStr.slice(0, 2));
          const isDay = hourNum >= 6 && hourNum < 19;

          return (
            <div
              key={city.id}
              className="p-3 rounded-xl border border-[var(--bd)] bg-[var(--surf)]/45 space-y-1"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--tx)] truncate">{city.label}</span>
                <span className="text-[10px] text-[var(--mut)]">
                  {isDay ? (lang === 'tr' ? 'Gündüz' : 'Day') : lang === 'tr' ? 'Gece' : 'Night'}
                </span>
              </div>
              <div className="font-mono text-lg font-semibold tabular-nums text-[var(--tx)]">
                {timeStr}
              </div>
              <div className="text-[11px] text-[var(--mut)]">{dayStr}</div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-1.5">
        {WORLD_CITIES.map((city) => {
          const active = selectedIds.includes(city.id);
          return (
            <button
              key={city.id}
              type="button"
              onClick={() => toggleCity(city.id)}
              className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                active
                  ? 'bg-[var(--tx)] text-[var(--bg)]'
                  : 'bg-[var(--surf)] text-[var(--mut)] hover:text-[var(--tx)]'
              }`}
            >
              {city.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================================
   7. SCRATCHPAD / NOTES — Persistent Notes + Word Stats
   ========================================================= */

export function NotesWidget({
  lang,
  initialText,
  storageKey,
}: {
  lang: Language;
  initialText?: string;
  storageKey: string;
}) {
  const [text, setText] = useState(() => {
    try {
      const saved = localStorage.getItem(`lc_notes_${storageKey}`);
      if (saved !== null) return saved;
    } catch {}
    return initialText || '';
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(`lc_notes_${storageKey}`, text);
    } catch {}
  }, [text, storageKey]);

  const wordCount = useMemo(
    () => (text.trim() ? text.trim().split(/\s+/).length : 0),
    [text]
  );

  const handleCopy = () => {
    navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };

  return (
    <div className="space-y-2">
      <textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        rows={6}
        placeholder={
          lang === 'tr'
            ? 'Fikirlerini, toplantı notlarını veya taslaklarını buraya yaz…'
            : 'Write notes, ideas, or drafts here…'
        }
        className="w-full p-3 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-sm leading-relaxed text-[var(--tx)] placeholder:text-[var(--mut)] focus:outline-none focus:border-[var(--tx)] resize-y"
      />
      <div className="flex items-center justify-between text-[11px] text-[var(--mut)]">
        <span className="font-mono tabular-nums">
          {wordCount} {lang === 'tr' ? 'kelime' : 'words'} · {text.length}{' '}
          {lang === 'tr' ? 'karakter' : 'chars'}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 hover:text-[var(--tx)] cursor-pointer"
          >
            {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? (lang === 'tr' ? 'Kopyalandı' : 'Copied') : lang === 'tr' ? 'Kopyala' : 'Copy'}</span>
          </button>
          <button
            type="button"
            onClick={() => setText('')}
            className="hover:text-[var(--tx)] cursor-pointer"
          >
            {lang === 'tr' ? 'Temizle' : 'Clear'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   8. FLASHCARDS — Flip Deck + Mastered Tracking + Custom Add
   ========================================================= */

const DEFAULT_CARDS_TR: WidgetFlashcard[] = [
  { front: 'Big-O: İkili Arama (Binary Search)', back: 'O(log n) zaman, O(1) iteratif bellek.' },
  { front: 'HTTP 429 durum kodu ne anlama gelir?', back: 'Too Many Requests — Hız sınırına (rate limit) ulaşıldı.' },
  { front: 'CAP Teoremi üçlüsü nedir?', back: 'Consistency (Tutarlılık), Availability (Erişilebilirlik), Partition Tolerance.' },
];

const DEFAULT_CARDS_EN: WidgetFlashcard[] = [
  { front: 'Big-O of Binary Search', back: 'O(log n) time, O(1) iterative space.' },
  { front: 'What does HTTP 429 mean?', back: 'Too Many Requests — client hit the rate limit.' },
  { front: 'What are the 3 properties of CAP Theorem?', back: 'Consistency, Availability, and Partition Tolerance.' },
];

export function FlashcardsWidget({
  lang,
  initialCards,
}: {
  lang: Language;
  initialCards?: WidgetFlashcard[];
}) {
  const [deck, setDeck] = useState<WidgetFlashcard[]>(() =>
    initialCards && initialCards.length > 0
      ? initialCards
      : lang === 'tr'
        ? DEFAULT_CARDS_TR
        : DEFAULT_CARDS_EN
  );
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [mastered, setMastered] = useState<Set<number>>(() => new Set());
  const [adding, setAdding] = useState(false);
  const [frontDraft, setFrontDraft] = useState('');
  const [backDraft, setBackDraft] = useState('');

  const card = deck[index] || deck[0];

  const go = (delta: number) => {
    setFlipped(false);
    setIndex((prev) => (prev + delta + deck.length) % deck.length);
  };

  const shuffleDeck = () => {
    setFlipped(false);
    setIndex(0);
    setMastered(new Set());
    setDeck((prev) => [...prev].sort(() => Math.random() - 0.5));
  };

  const handleAddCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!frontDraft.trim() || !backDraft.trim()) return;
    setDeck((prev) => [...prev, { front: frontDraft.trim(), back: backDraft.trim() }]);
    setFrontDraft('');
    setBackDraft('');
    setAdding(false);
    setIndex(deck.length);
    setFlipped(false);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="font-mono tabular-nums text-[var(--mut)]">
          {index + 1}/{deck.length} · {mastered.size} {lang === 'tr' ? 'öğrenildi' : 'mastered'}
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={shuffleDeck}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--bd)] text-[11px] text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
          >
            <Shuffle className="w-3 h-3" />
            <span>{lang === 'tr' ? 'Karıştır' : 'Shuffle'}</span>
          </button>
          <button
            type="button"
            onClick={() => setAdding((a) => !a)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-[var(--bd)] text-[11px] text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
          >
            <Plus className="w-3 h-3" />
            <span>{lang === 'tr' ? 'Kart Ekle' : 'Add Card'}</span>
          </button>
        </div>
      </div>

      {card && (
        <button
          type="button"
          onClick={() => setFlipped((f) => !f)}
          className="w-full min-h-[126px] p-5 rounded-xl border border-[var(--bd)] bg-[var(--surf)]/55 hover:border-[var(--tx)]/40 transition-colors text-center flex flex-col items-center justify-center gap-2 cursor-pointer"
        >
          <span className="text-[11px] text-[var(--mut)]">
            {flipped
              ? lang === 'tr'
                ? 'Cevap · Çevirmek için tıkla'
                : 'Answer · Click to flip'
              : lang === 'tr'
                ? 'Soru · Cevabı görmek için tıkla'
                : 'Prompt · Click to reveal'}
          </span>
          <p className="text-sm sm:text-base font-medium text-[var(--tx)] leading-relaxed max-w-md">
            {flipped ? card.back : card.front}
          </p>
        </button>
      )}

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => go(-1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--bd)] text-xs text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>{lang === 'tr' ? 'Önceki' : 'Prev'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMastered((prev) => {
              const next = new Set(prev);
              if (next.has(index)) next.delete(index);
              else next.add(index);
              return next;
            });
          }}
          className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
            mastered.has(index)
              ? 'bg-[var(--tx)] text-[var(--bg)]'
              : 'border border-[var(--bd)] text-[var(--tx)] hover:bg-[var(--surf)]'
          }`}
        >
          <Check className="w-3.5 h-3.5" />
          <span>{lang === 'tr' ? 'Öğrendim' : 'Mastered'}</span>
        </button>

        <button
          type="button"
          onClick={() => go(1)}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--bd)] text-xs text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
        >
          <span>{lang === 'tr' ? 'Sonraki' : 'Next'}</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>

      {adding && (
        <form onSubmit={handleAddCard} className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-[var(--bd)]">
          <input
            type="text"
            value={frontDraft}
            onChange={(e) => setFrontDraft(e.target.value)}
            placeholder={lang === 'tr' ? 'Ön yüz (soru)…' : 'Front (question)…'}
            className="px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs text-[var(--tx)]"
          />
          <div className="flex gap-1.5">
            <input
              type="text"
              value={backDraft}
              onChange={(e) => setBackDraft(e.target.value)}
              placeholder={lang === 'tr' ? 'Arka yüz (cevap)…' : 'Back (answer)…'}
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs text-[var(--tx)]"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-xs font-medium cursor-pointer"
            >
              {lang === 'tr' ? 'Kaydet' : 'Save'}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

/* =========================================================
   9. COLOR PALETTE STUDIO — Harmony Generator + WCAG Contrast
   ========================================================= */

function hslToHex(h: number, s: number, l: number): string {
  const sNorm = s / 100;
  const lNorm = l / 100;
  const a = sNorm * Math.min(lNorm, 1 - lNorm);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const color = lNorm - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
    return Math.round(255 * color)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}

function relativeLuminance(hex: string): number {
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

function generateHarmoniousPalette(): string[] {
  const baseHue = Math.floor(Math.random() * 360);
  return [
    hslToHex(baseHue, 14, 96),
    hslToHex((baseHue + 18) % 360, 42, 62),
    hslToHex((baseHue + 40) % 360, 56, 46),
    hslToHex((baseHue + 185) % 360, 48, 36),
    hslToHex(baseHue, 18, 12),
  ];
}

export function PaletteWidget({
  lang,
  initialColors,
}: {
  lang: Language;
  initialColors?: string[];
}) {
  const [colors, setColors] = useState<string[]>(() =>
    initialColors && initialColors.length >= 2 ? initialColors : generateHarmoniousPalette()
  );
  const [locked, setLocked] = useState<Set<number>>(() => new Set());
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);

  const regenerate = () => {
    const fresh = generateHarmoniousPalette();
    setColors((prev) => prev.map((c, idx) => (locked.has(idx) ? c : fresh[idx % fresh.length])));
  };

  const copyColor = (hex: string) => {
    navigator.clipboard?.writeText(hex).then(() => {
      setCopiedHex(hex);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopiedHex(null), 1500);
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[var(--mut)]">
          {lang === 'tr' ? 'Kopyalamak için bir renge tıkla' : 'Click any swatch to copy HEX'}
        </span>
        <button
          type="button"
          onClick={regenerate}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-[11px] font-medium cursor-pointer"
        >
          <RefreshCw className="w-3 h-3" />
          <span>{lang === 'tr' ? 'Yeni Palet' : 'Generate'}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        {colors.map((hex, idx) => {
          const onWhite = contrastRatio(hex, '#FFFFFF');
          const onBlack = contrastRatio(hex, '#000000');
          const ink = onBlack > onWhite ? '#000000' : '#FFFFFF';
          const isLocked = locked.has(idx);
          return (
            <div
              key={`${hex}-${idx}`}
              className="rounded-xl overflow-hidden border border-[var(--bd)] flex flex-col"
            >
              <button
                type="button"
                onClick={() => copyColor(hex)}
                className="h-20 p-2 flex flex-col justify-between text-left cursor-pointer"
                style={{ backgroundColor: hex, color: ink }}
              >
                <span className="text-[10px] font-mono opacity-80">
                  {Math.max(onWhite, onBlack).toFixed(1)}:1
                </span>
                <span className="text-xs font-mono font-semibold">
                  {copiedHex === hex ? (lang === 'tr' ? 'Kopyalandı' : 'Copied') : hex}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setLocked((prev) => {
                    const next = new Set(prev);
                    if (next.has(idx)) next.delete(idx);
                    else next.add(idx);
                    return next;
                  })
                }
                className="py-1.5 px-2 bg-[var(--bg)] text-[11px] text-[var(--mut)] hover:text-[var(--tx)] flex items-center justify-center gap-1 cursor-pointer border-t border-[var(--bd)]"
              >
                {isLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                <span>{isLocked ? (lang === 'tr' ? 'Kilitli' : 'Locked') : lang === 'tr' ? 'Kilitle' : 'Lock'}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
