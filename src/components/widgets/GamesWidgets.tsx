import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RotateCcw,
  Cpu,
  Users,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Undo2,
  Trash2,
  Download,
} from 'lucide-react';
import type { Language } from '../../lib/i18n';

/* =========================================================
   1. TIC-TAC-TOE (XOX) — Unbeatable Minimax Bot + 2-Player
   ========================================================= */

type Mark = 'X' | 'O' | null;
const WIN_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function checkWinner(board: Mark[]): { winner: Mark; line: number[] | null } {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  return { winner: null, line: null };
}

function minimax(board: Mark[], isMax: boolean, depth: number): number {
  const { winner } = checkWinner(board);
  if (winner === 'O') return 10 - depth;
  if (winner === 'X') return depth - 10;
  if (board.every(Boolean)) return 0;

  if (isMax) {
    let best = -Infinity;
    for (let i = 0; i < 9; i++) {
      if (!board[i]) {
        board[i] = 'O';
        best = Math.max(best, minimax(board, false, depth + 1));
        board[i] = null;
      }
    }
    return best;
  }
  let best = Infinity;
  for (let i = 0; i < 9; i++) {
    if (!board[i]) {
      board[i] = 'X';
      best = Math.min(best, minimax(board, true, depth + 1));
      board[i] = null;
    }
  }
  return best;
}

function bestBotCell(board: Mark[]): number {
  let bestScore = -Infinity;
  let move = -1;
  const copy = [...board];
  for (let i = 0; i < 9; i++) {
    if (!copy[i]) {
      copy[i] = 'O';
      const score = minimax(copy, false, 0);
      copy[i] = null;
      if (score > bestScore) {
        bestScore = score;
        move = i;
      }
    }
  }
  return move;
}

export function TicTacToeWidget({ lang }: { lang: Language }) {
  const [board, setBoard] = useState<Mark[]>(Array(9).fill(null));
  const [xTurn, setXTurn] = useState(true);
  const [vsBot, setVsBot] = useState(true);
  const [scores, setScores] = useState({ X: 0, O: 0, draw: 0 });
  const scoredRoundRef = useRef(false);

  const { winner, line } = useMemo(() => checkWinner(board), [board]);
  const isDraw = !winner && board.every(Boolean);

  useEffect(() => {
    if ((winner || isDraw) && !scoredRoundRef.current) {
      scoredRoundRef.current = true;
      setScores((prev) => ({
        X: prev.X + (winner === 'X' ? 1 : 0),
        O: prev.O + (winner === 'O' ? 1 : 0),
        draw: prev.draw + (isDraw ? 1 : 0),
      }));
    }
  }, [winner, isDraw]);

  useEffect(() => {
    if (vsBot && !xTurn && !winner && !isDraw) {
      const timer = window.setTimeout(() => {
        const idx = bestBotCell(board);
        if (idx >= 0) {
          setBoard((prev) => {
            if (prev[idx]) return prev;
            const next = [...prev];
            next[idx] = 'O';
            return next;
          });
          setXTurn(true);
        }
      }, 320);
      return () => window.clearTimeout(timer);
    }
  }, [vsBot, xTurn, winner, isDraw, board]);

  const handleCell = (i: number) => {
    if (board[i] || winner || isDraw) return;
    if (vsBot && !xTurn) return;
    const next = [...board];
    next[i] = xTurn ? 'X' : 'O';
    setBoard(next);
    setXTurn(!xTurn);
  };

  const resetRound = () => {
    scoredRoundRef.current = false;
    setBoard(Array(9).fill(null));
    setXTurn(true);
  };

  const statusText = winner
    ? lang === 'tr'
      ? `${winner} kazandı`
      : `${winner} wins`
    : isDraw
      ? lang === 'tr'
        ? 'Berabere'
        : 'Draw'
      : lang === 'tr'
        ? `Sıra: ${xTurn ? 'X' : 'O'}`
        : `Turn: ${xTurn ? 'X' : 'O'}`;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3 font-medium text-[var(--tx)]">
          <span>{statusText}</span>
          <span className="text-[var(--mut)] tabular-nums text-[11px]">
            X {scores.X} · {lang === 'tr' ? 'Berabere' : 'Draw'} {scores.draw} · O {scores.O}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--surf)] border border-[var(--bd)]">
            <button
              type="button"
              onClick={() => {
                setVsBot(true);
                resetRound();
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                vsBot ? 'bg-[var(--tx)] text-[var(--bg)]' : 'text-[var(--mut)] hover:text-[var(--tx)]'
              }`}
            >
              <Cpu className="w-3 h-3" />
              <span>{lang === 'tr' ? 'Bot' : 'AI'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setVsBot(false);
                resetRound();
              }}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                !vsBot ? 'bg-[var(--tx)] text-[var(--bg)]' : 'text-[var(--mut)] hover:text-[var(--tx)]'
              }`}
            >
              <Users className="w-3 h-3" />
              <span>{lang === 'tr' ? '2 Kişi' : '2P'}</span>
            </button>
          </div>
          <button
            type="button"
            onClick={resetRound}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--bd)] text-[11px] font-medium text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>{lang === 'tr' ? 'Yeniden' : 'Reset'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 max-w-[232px] mx-auto">
        {board.map((cell, idx) => {
          const isWinningCell = line?.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              onClick={() => handleCell(idx)}
              className={`aspect-square rounded-xl border text-2xl font-display font-semibold flex items-center justify-center transition-all cursor-pointer ${
                isWinningCell
                  ? 'bg-[var(--tx)] text-[var(--bg)] border-[var(--tx)]'
                  : 'bg-[var(--surf)]/60 border-[var(--bd)] text-[var(--tx)] hover:border-[var(--tx)]/40'
              }`}
            >
              {cell || ''}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================================
   2. 2048 PUZZLE — Full 4x4 merge + Keyboard / Touch Controls
   ========================================================= */

type Grid2048 = number[][];

function spawnTile(grid: Grid2048): Grid2048 {
  const next = grid.map((r) => [...r]);
  const empty: [number, number][] = [];
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (next[r][c] === 0) empty.push([r, c]);
    }
  }
  if (empty.length === 0) return next;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  next[r][c] = Math.random() < 0.9 ? 2 : 4;
  return next;
}

function createStartGrid(): Grid2048 {
  const base: Grid2048 = Array.from({ length: 4 }, () => [0, 0, 0, 0]);
  return spawnTile(spawnTile(base));
}

function slideRowLeft(row: number[]): { row: number[]; gained: number } {
  const filtered = row.filter((n) => n !== 0);
  const merged: number[] = [];
  let gained = 0;
  for (let i = 0; i < filtered.length; i++) {
    if (filtered[i] === filtered[i + 1]) {
      const val = filtered[i] * 2;
      merged.push(val);
      gained += val;
      i++;
    } else {
      merged.push(filtered[i]);
    }
  }
  while (merged.length < 4) merged.push(0);
  return { row: merged, gained };
}

function transpose(grid: Grid2048): Grid2048 {
  return grid[0].map((_, c) => grid.map((r) => r[c]));
}

function moveGrid2048(
  grid: Grid2048,
  dir: 'left' | 'right' | 'up' | 'down'
): { next: Grid2048; gained: number; moved: boolean } {
  let working = grid.map((r) => [...r]);
  if (dir === 'up' || dir === 'down') working = transpose(working);
  if (dir === 'right' || dir === 'down') working = working.map((r) => [...r].reverse());

  let totalGained = 0;
  const slid = working.map((r) => {
    const res = slideRowLeft(r);
    totalGained += res.gained;
    return res.row;
  });

  let final = slid;
  if (dir === 'right' || dir === 'down') final = final.map((r) => [...r].reverse());
  if (dir === 'up' || dir === 'down') final = transpose(final);

  let moved = false;
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (final[r][c] !== grid[r][c]) moved = true;
    }
  }
  return { next: moved ? spawnTile(final) : grid, gained: totalGained, moved };
}

function canMove2048(grid: Grid2048): boolean {
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      if (grid[r][c] === 0) return true;
      if (r < 3 && grid[r][c] === grid[r + 1][c]) return true;
      if (c < 3 && grid[r][c] === grid[r][c + 1]) return true;
    }
  }
  return false;
}

function tileClasses(val: number): string {
  if (val === 0) return 'bg-[var(--surf)]/55 text-transparent border-[var(--bd)]/50';
  if (val === 2) return 'bg-[var(--bg)] text-[var(--tx)] border-[var(--bd)]';
  if (val === 4) return 'bg-[var(--surf)] text-[var(--tx)] border-[var(--tx)]/20';
  if (val === 8) return 'bg-[var(--tx)]/12 text-[var(--tx)] border-[var(--tx)]/25';
  if (val === 16) return 'bg-[var(--tx)]/22 text-[var(--tx)] border-[var(--tx)]/35';
  if (val === 32) return 'bg-[var(--tx)]/35 text-[var(--tx)] border-[var(--tx)]/45';
  if (val === 64) return 'bg-[var(--tx)]/55 text-[var(--bg)] border-[var(--tx)]/60';
  if (val === 128 || val === 256) return 'bg-[var(--tx)]/75 text-[var(--bg)] border-[var(--tx)]';
  return 'bg-[var(--tx)] text-[var(--bg)] border-[var(--tx)]';
}

export function Game2048Widget({ lang }: { lang: Language }) {
  const [grid, setGrid] = useState<Grid2048>(() => createStartGrid());
  const [score, setScore] = useState(0);
  const [best, setBest] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('lc_2048_best') || 0) || 0;
    } catch {
      return 0;
    }
  });
  const containerRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const gameOver = useMemo(() => !canMove2048(grid), [grid]);
  const hasWon = useMemo(() => grid.some((row) => row.some((v) => v >= 2048)), [grid]);

  const applyDir = useCallback((dir: 'left' | 'right' | 'up' | 'down') => {
    setGrid((prev) => {
      const { next, gained, moved } = moveGrid2048(prev, dir);
      if (moved && gained > 0) {
        setScore((s) => {
          const updated = s + gained;
          setBest((b) => {
            const nextBest = Math.max(b, updated);
            try {
              localStorage.setItem('lc_2048_best', String(nextBest));
            } catch {}
            return nextBest;
          });
          return updated;
        });
      }
      return next;
    });
  }, []);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    const map: Record<string, 'left' | 'right' | 'up' | 'down'> = {
      ArrowLeft: 'left',
      a: 'left',
      A: 'left',
      ArrowRight: 'right',
      d: 'right',
      D: 'right',
      ArrowUp: 'up',
      w: 'up',
      W: 'up',
      ArrowDown: 'down',
      s: 'down',
      S: 'down',
    };
    const dir = map[e.key];
    if (dir) {
      e.preventDefault();
      applyDir(dir);
    }
  };

  const reset = () => {
    setGrid(createStartGrid());
    setScore(0);
  };

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      className="space-y-3 outline-none"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3 tabular-nums">
          <span className="text-[var(--tx)] font-semibold">
            {lang === 'tr' ? 'Skor' : 'Score'}: {score}
          </span>
          <span className="text-[var(--mut)]">
            {lang === 'tr' ? 'En iyi' : 'Best'}: {best}
          </span>
          {hasWon && (
            <span className="font-sans font-semibold text-emerald-600 dark:text-emerald-400">
              2048!
            </span>
          )}
          {gameOver && (
            <span className="font-sans font-semibold text-rose-600 dark:text-rose-400">
              {lang === 'tr' ? 'Oyun bitti' : 'Game over'}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={reset}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--bd)] text-[11px] font-medium text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>{lang === 'tr' ? 'Yeni Oyun' : 'New Game'}</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-4">
        <div
          onTouchStart={(e) => {
            const t = e.touches[0];
            touchStartRef.current = { x: t.clientX, y: t.clientY };
          }}
          onTouchEnd={(e) => {
            const start = touchStartRef.current;
            if (!start) return;
            const t = e.changedTouches[0];
            const dx = t.clientX - start.x;
            const dy = t.clientY - start.y;
            if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) {
              if (Math.abs(dx) > Math.abs(dy)) applyDir(dx > 0 ? 'right' : 'left');
              else applyDir(dy > 0 ? 'down' : 'up');
            }
            touchStartRef.current = null;
          }}
          className="grid grid-cols-4 gap-1.5 p-2 rounded-xl border border-[var(--bd)] bg-[var(--surf)]/40 w-full max-w-[260px] select-none touch-none"
        >
          {grid.flat().map((val, idx) => (
            <div
              key={idx}
              className={`aspect-square rounded-lg border flex items-center justify-center font-bold tabular-nums transition-colors ${
                val >= 1024 ? 'text-sm' : val >= 128 ? 'text-base' : 'text-lg'
              } ${tileClasses(val)}`}
            >
              {val || ''}
            </div>
          ))}
        </div>

        {/* Directional controls */}
        <div className="flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => applyDir('up')}
            aria-label="Up"
            className="w-10 h-10 rounded-lg border border-[var(--bd)] flex items-center justify-center text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
          >
            <ArrowUp className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyDir('left')}
              aria-label="Left"
              className="w-10 h-10 rounded-lg border border-[var(--bd)] flex items-center justify-center text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => applyDir('down')}
              aria-label="Down"
              className="w-10 h-10 rounded-lg border border-[var(--bd)] flex items-center justify-center text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => applyDir('right')}
              aria-label="Right"
              className="w-10 h-10 rounded-lg border border-[var(--bd)] flex items-center justify-center text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
          <p className="text-[11px] text-[var(--mut)] text-center mt-1">
            {lang === 'tr' ? 'Ok tuşları veya kaydır' : 'Arrow keys or swipe'}
          </p>
        </div>
      </div>
    </div>
  );
}

/* =========================================================
   3. MEMORY MATCH — 4x4 Geometric Symbol Pairs
   ========================================================= */

const MEMORY_SYMBOLS = ['◆', '●', '▲', '■', '✦', '✚', '◈', '❖'];

interface MemoryCard {
  id: number;
  symbol: string;
  matched: boolean;
}

function buildMemoryDeck(): MemoryCard[] {
  const doubled = [...MEMORY_SYMBOLS, ...MEMORY_SYMBOLS];
  for (let i = doubled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [doubled[i], doubled[j]] = [doubled[j], doubled[i]];
  }
  return doubled.map((symbol, idx) => ({ id: idx, symbol, matched: false }));
}

export function MemoryMatchWidget({ lang }: { lang: Language }) {
  const [cards, setCards] = useState<MemoryCard[]>(() => buildMemoryDeck());
  const [flippedIds, setFlippedIds] = useState<number[]>([]);
  const [moves, setMoves] = useState(0);
  const [locked, setLocked] = useState(false);

  const matchedCount = useMemo(() => cards.filter((c) => c.matched).length / 2, [cards]);
  const allMatched = matchedCount === MEMORY_SYMBOLS.length;

  const handleFlip = (id: number) => {
    if (locked || flippedIds.includes(id)) return;
    const target = cards.find((c) => c.id === id);
    if (!target || target.matched) return;

    const nextFlipped = [...flippedIds, id];
    setFlippedIds(nextFlipped);

    if (nextFlipped.length === 2) {
      setMoves((m) => m + 1);
      const [aId, bId] = nextFlipped;
      const a = cards.find((c) => c.id === aId)!;
      const b = cards.find((c) => c.id === bId)!;
      if (a.symbol === b.symbol) {
        setCards((prev) =>
          prev.map((c) => (c.id === aId || c.id === bId ? { ...c, matched: true } : c))
        );
        setFlippedIds([]);
      } else {
        setLocked(true);
        window.setTimeout(() => {
          setFlippedIds([]);
          setLocked(false);
        }, 680);
      }
    }
  };

  const restart = () => {
    setCards(buildMemoryDeck());
    setFlippedIds([]);
    setMoves(0);
    setLocked(false);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-3 tabular-nums">
          <span className="text-[var(--tx)] font-medium">
            {lang === 'tr' ? 'Hamle' : 'Moves'}: {moves}
          </span>
          <span className="text-[var(--mut)]">
            {matchedCount}/{MEMORY_SYMBOLS.length}
          </span>
          {allMatched && (
            <span className="font-sans font-semibold text-emerald-600 dark:text-emerald-400">
              {lang === 'tr' ? 'Tamamlandı!' : 'Cleared!'}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={restart}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[var(--bd)] text-[11px] font-medium text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          <span>{lang === 'tr' ? 'Karıştır' : 'Shuffle'}</span>
        </button>
      </div>

      <div className="grid grid-cols-4 gap-2 max-w-[272px] mx-auto">
        {cards.map((card) => {
          const isOpen = card.matched || flippedIds.includes(card.id);
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => handleFlip(card.id)}
              className={`aspect-square rounded-xl border text-xl flex items-center justify-center transition-all cursor-pointer select-none ${
                card.matched
                  ? 'bg-[var(--tx)] text-[var(--bg)] border-[var(--tx)]'
                  : isOpen
                    ? 'bg-[var(--bg)] text-[var(--tx)] border-[var(--tx)]/60'
                    : 'bg-[var(--surf)] text-[var(--mut)]/40 border-[var(--bd)] hover:border-[var(--tx)]/35'
              }`}
            >
              {isOpen ? card.symbol : '·'}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* =========================================================
   4. SKETCH WHITEBOARD — Interactive Canvas with Undo & PNG
   ========================================================= */

interface Stroke {
  color: string;
  size: number;
  points: Array<{ x: number; y: number }>;
}

const INK_SWATCHES = [
  { hex: '#111111', label: 'Ink' },
  { hex: '#6B7280', label: 'Slate' },
  { hex: '#DC2626', label: 'Red' },
  { hex: '#2563EB', label: 'Blue' },
  { hex: '#059669', label: 'Green' },
  { hex: '#D97706', label: 'Amber' },
  { hex: '#FFFFFF', label: 'Eraser' },
];

export function SketchWidget({ lang }: { lang: Language }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const activeStrokeRef = useRef<Stroke | null>(null);
  const [color, setColor] = useState('#111111');
  const [size, setSize] = useState(3);

  const redraw = useCallback((list: Stroke[], current?: Stroke | null) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const all = current ? [...list, current] : list;
    for (const s of all) {
      if (s.points.length === 0) continue;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.size;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(s.points[0].x, s.points[0].y);
      for (let i = 1; i < s.points.length; i++) {
        ctx.lineTo(s.points[i].x, s.points[i].y);
      }
      if (s.points.length === 1) {
        ctx.lineTo(s.points[0].x + 0.1, s.points[0].y + 0.1);
      }
      ctx.stroke();
    }
  }, []);

  useEffect(() => {
    redraw(strokes);
  }, [strokes, redraw]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = getPoint(e);
    activeStrokeRef.current = { color, size: color === '#FFFFFF' ? size * 4 : size, points: [pt] };
    redraw(strokes, activeStrokeRef.current);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!activeStrokeRef.current) return;
    activeStrokeRef.current.points.push(getPoint(e));
    redraw(strokes, activeStrokeRef.current);
  };

  const handlePointerUp = () => {
    if (!activeStrokeRef.current) return;
    const done = activeStrokeRef.current;
    activeStrokeRef.current = null;
    setStrokes((prev) => [...prev, done]);
  };

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `longclaw-sketch-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1.5">
          {INK_SWATCHES.map((sw) => (
            <button
              key={sw.hex}
              type="button"
              onClick={() => setColor(sw.hex)}
              title={sw.label}
              aria-label={sw.label}
              className={`w-6 h-6 rounded-full border transition-transform cursor-pointer ${
                color === sw.hex
                  ? 'scale-110 ring-2 ring-[var(--tx)] ring-offset-1 ring-offset-[var(--card)]'
                  : 'border-[var(--bd)]'
              }`}
              style={{ backgroundColor: sw.hex }}
            />
          ))}
          <div className="h-4 w-px bg-[var(--bd)] mx-1" />
          {[2, 4, 8].map((px) => (
            <button
              key={px}
              type="button"
              onClick={() => setSize(px)}
              className={`w-7 h-7 rounded-lg border flex items-center justify-center cursor-pointer ${
                size === px
                  ? 'border-[var(--tx)] bg-[var(--surf)]'
                  : 'border-[var(--bd)] hover:bg-[var(--surf)]/60'
              }`}
              aria-label={`Stroke ${px}px`}
            >
              <span
                className="rounded-full bg-[var(--tx)] block"
                style={{ width: px + 2, height: px + 2 }}
              />
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={strokes.length === 0}
            onClick={() => setStrokes((prev) => prev.slice(0, -1))}
            title={lang === 'tr' ? 'Geri al' : 'Undo'}
            className="p-1.5 rounded-lg border border-[var(--bd)] text-[var(--mut)] hover:text-[var(--tx)] disabled:opacity-35 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={strokes.length === 0}
            onClick={() => setStrokes([])}
            title={lang === 'tr' ? 'Temizle' : 'Clear'}
            className="p-1.5 rounded-lg border border-[var(--bd)] text-[var(--mut)] hover:text-[var(--tx)] disabled:opacity-35 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--bd)] text-[11px] font-medium text-[var(--tx)] hover:bg-[var(--surf)] cursor-pointer"
          >
            <Download className="w-3 h-3" />
            <span>PNG</span>
          </button>
        </div>
      </div>

      <div className="rounded-xl overflow-hidden border border-[var(--bd)] bg-white">
        <canvas
          ref={canvasRef}
          width={640}
          height={280}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full h-[220px] sm:h-[260px] block touch-none cursor-crosshair"
        />
      </div>
    </div>
  );
}
