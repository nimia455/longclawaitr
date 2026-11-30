import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  RotateCcw,
  ArrowUpDown,
  Undo2,
  Cpu,
  Users,
  Volume2,
  VolumeX,
  Copy,
  Check,
  Palette,
} from 'lucide-react';
import type { Language } from '../../lib/i18n';
import { ChessPieceIcon, ChessPieceColor, ChessPieceKind } from './ChessPieceIcons';

interface Piece {
  color: ChessPieceColor;
  kind: ChessPieceKind;
}
type Board = (Piece | null)[][];

interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

interface ChessMove {
  from: [number, number];
  to: [number, number];
  captured?: Piece | null;
  promotion?: ChessPieceKind;
  isCastle?: 'K' | 'Q';
  isEnPassant?: boolean;
  notation: string;
}

interface GameSnapshot {
  board: Board;
  turn: ChessPieceColor;
  castling: CastlingRights;
  enPassant: [number, number] | null;
  lastMove: { from: [number, number]; to: [number, number] } | null;
  history: string[];
  capturedByWhite: Piece[];
  capturedByBlack: Piece[];
}

type BoardThemeId = 'classic' | 'wood' | 'slate' | 'mono';
type BotLevel = 'casual' | 'club' | 'tactical';

interface BoardTheme {
  id: BoardThemeId;
  label: { en: string; tr: string };
  light: string;
  dark: string;
  selLight: string;
  selDark: string;
  lastLight: string;
  lastDark: string;
  coordOnLight: string;
  coordOnDark: string;
  frame: string;
}

const BOARD_THEMES: BoardTheme[] = [
  {
    id: 'classic',
    label: { en: 'Classic', tr: 'Klasik' },
    light: '#EEEED2',
    dark: '#769656',
    selLight: '#F6F669',
    selDark: '#BACA2B',
    lastLight: '#F5F682',
    lastDark: '#B9CA43',
    coordOnLight: '#769656',
    coordOnDark: '#EEEED2',
    frame: '#312E2B',
  },
  {
    id: 'wood',
    label: { en: 'Walnut', tr: 'Ceviz' },
    light: '#F0D9B5',
    dark: '#B58863',
    selLight: '#F7EC74',
    selDark: '#DAC34B',
    lastLight: '#F7E78E',
    lastDark: '#CDD26A',
    coordOnLight: '#B58863',
    coordOnDark: '#F0D9B5',
    frame: '#4A3321',
  },
  {
    id: 'slate',
    label: { en: 'Slate', tr: 'Arduvaz' },
    light: '#DEE3E6',
    dark: '#8CA2AD',
    selLight: '#B8D8E8',
    selDark: '#73A6C2',
    lastLight: '#C8E1EE',
    lastDark: '#87B5CC',
    coordOnLight: '#708794',
    coordOnDark: '#EEF2F5',
    frame: '#2B353B',
  },
  {
    id: 'mono',
    label: { en: 'Studio', tr: 'Stüdyo' },
    light: '#F3F3F1',
    dark: '#9B9B96',
    selLight: '#D8D8D2',
    selDark: '#787872',
    lastLight: '#E3E3DC',
    lastDark: '#878781',
    coordOnLight: '#6F6F6B',
    coordOnDark: '#F3F3F1',
    frame: '#1C1C1B',
  },
];

const PIECE_VALUE: Record<ChessPieceKind, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

const MATERIAL_POINTS: Record<ChessPieceKind, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

function cloneBoard(board: Board): Board {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function createInitialBoard(): Board {
  const back: ChessPieceKind[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const board: Board = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (let c = 0; c < 8; c++) {
    board[0][c] = { color: 'b', kind: back[c] };
    board[1][c] = { color: 'b', kind: 'p' };
    board[6][c] = { color: 'w', kind: 'p' };
    board[7][c] = { color: 'w', kind: back[c] };
  }
  return board;
}

function createInitialSnapshot(): GameSnapshot {
  return {
    board: createInitialBoard(),
    turn: 'w',
    castling: { wK: true, wQ: true, bK: true, bQ: true },
    enPassant: null,
    lastMove: null,
    history: [],
    capturedByWhite: [],
    capturedByBlack: [],
  };
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function isSquareAttacked(
  board: Board,
  tr: number,
  tc: number,
  byColor: ChessPieceColor
): boolean {
  const pawnDir = byColor === 'w' ? 1 : -1;
  for (const dc of [-1, 1]) {
    const pr = tr + pawnDir;
    const pc = tc + dc;
    if (inBounds(pr, pc)) {
      const p = board[pr][pc];
      if (p && p.color === byColor && p.kind === 'p') return true;
    }
  }
  const knightSteps = [
    [-2, -1], [-2, 1], [-1, -2], [-1, 2],
    [1, -2], [1, 2], [2, -1], [2, 1],
  ];
  for (const [dr, dc] of knightSteps) {
    const nr = tr + dr;
    const nc = tc + dc;
    if (inBounds(nr, nc)) {
      const p = board[nr][nc];
      if (p && p.color === byColor && p.kind === 'n') return true;
    }
  }
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const kr = tr + dr;
      const kc = tc + dc;
      if (inBounds(kr, kc)) {
        const p = board[kr][kc];
        if (p && p.color === byColor && p.kind === 'k') return true;
      }
    }
  }
  const ortho = [[-1, 0], [1, 0], [0, -1], [0, 1]];
  for (const [dr, dc] of ortho) {
    let r = tr + dr;
    let c = tc + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.color === byColor && (p.kind === 'r' || p.kind === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }
  const diag = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
  for (const [dr, dc] of diag) {
    let r = tr + dr;
    let c = tc + dc;
    while (inBounds(r, c)) {
      const p = board[r][c];
      if (p) {
        if (p.color === byColor && (p.kind === 'b' || p.kind === 'q')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }
  return false;
}

function findKing(board: Board, color: ChessPieceColor): [number, number] | null {
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (p && p.color === color && p.kind === 'k') return [r, c];
    }
  }
  return null;
}

function isInCheck(board: Board, color: ChessPieceColor): boolean {
  const king = findKing(board, color);
  if (!king) return false;
  return isSquareAttacked(board, king[0], king[1], color === 'w' ? 'b' : 'w');
}

function applyMoveToBoard(board: Board, move: ChessMove): Board {
  const next = cloneBoard(board);
  const piece = next[move.from[0]][move.from[1]];
  if (!piece) return next;
  next[move.from[0]][move.from[1]] = null;

  if (move.isEnPassant) {
    next[move.from[0]][move.to[1]] = null;
  }

  next[move.to[0]][move.to[1]] = move.promotion
    ? { color: piece.color, kind: move.promotion }
    : piece;

  if (move.isCastle === 'K') {
    const row = move.from[0];
    next[row][5] = next[row][7];
    next[row][7] = null;
  } else if (move.isCastle === 'Q') {
    const row = move.from[0];
    next[row][3] = next[row][0];
    next[row][0] = null;
  }
  return next;
}

function squareName(r: number, c: number): string {
  return `${FILES[c]}${8 - r}`;
}

function buildNotation(piece: Piece, move: Omit<ChessMove, 'notation'>): string {
  if (move.isCastle === 'K') return 'O-O';
  if (move.isCastle === 'Q') return 'O-O-O';
  const pieceChar = piece.kind === 'p' ? '' : piece.kind.toUpperCase();
  const captureChar = move.captured || move.isEnPassant ? 'x' : '';
  const pawnFile = piece.kind === 'p' && captureChar ? FILES[move.from[1]] : '';
  const promo = move.promotion ? `=${move.promotion.toUpperCase()}` : '';
  return `${pieceChar}${pawnFile}${captureChar}${squareName(move.to[0], move.to[1])}${promo}`;
}

function generateLegalMoves(state: GameSnapshot, color: ChessPieceColor): ChessMove[] {
  const { board, castling, enPassant } = state;
  const enemy: ChessPieceColor = color === 'w' ? 'b' : 'w';
  const pseudo: Omit<ChessMove, 'notation'>[] = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p || p.color !== color) continue;

      if (p.kind === 'p') {
        const dir = color === 'w' ? -1 : 1;
        const startRow = color === 'w' ? 6 : 1;
        const promoRow = color === 'w' ? 0 : 7;
        const nr = r + dir;

        if (inBounds(nr, c) && !board[nr][c]) {
          if (nr === promoRow) {
            (['q', 'r', 'b', 'n'] as ChessPieceKind[]).forEach((promo) =>
              pseudo.push({ from: [r, c], to: [nr, c], promotion: promo })
            );
          } else {
            pseudo.push({ from: [r, c], to: [nr, c] });
          }
          const nr2 = r + dir * 2;
          if (r === startRow && !board[nr2][c]) {
            pseudo.push({ from: [r, c], to: [nr2, c] });
          }
        }
        for (const dc of [-1, 1]) {
          const nc = c + dc;
          if (!inBounds(nr, nc)) continue;
          const target = board[nr][nc];
          if (target && target.color === enemy) {
            if (nr === promoRow) {
              (['q', 'r', 'b', 'n'] as ChessPieceKind[]).forEach((promo) =>
                pseudo.push({ from: [r, c], to: [nr, nc], captured: target, promotion: promo })
              );
            } else {
              pseudo.push({ from: [r, c], to: [nr, nc], captured: target });
            }
          } else if (enPassant && enPassant[0] === nr && enPassant[1] === nc) {
            pseudo.push({
              from: [r, c],
              to: [nr, nc],
              captured: board[r][nc],
              isEnPassant: true,
            });
          }
        }
      } else if (p.kind === 'n') {
        const steps = [
          [-2, -1], [-2, 1], [-1, -2], [-1, 2],
          [1, -2], [1, 2], [2, -1], [2, 1],
        ];
        for (const [dr, dc] of steps) {
          const nr = r + dr;
          const nc = c + dc;
          if (!inBounds(nr, nc)) continue;
          const target = board[nr][nc];
          if (!target || target.color === enemy) {
            pseudo.push({ from: [r, c], to: [nr, nc], captured: target });
          }
        }
      } else if (p.kind === 'k') {
        for (let dr = -1; dr <= 1; dr++) {
          for (let dc = -1; dc <= 1; dc++) {
            if (dr === 0 && dc === 0) continue;
            const nr = r + dr;
            const nc = c + dc;
            if (!inBounds(nr, nc)) continue;
            const target = board[nr][nc];
            if (!target || target.color === enemy) {
              pseudo.push({ from: [r, c], to: [nr, nc], captured: target });
            }
          }
        }
        const homeRow = color === 'w' ? 7 : 0;
        if (r === homeRow && c === 4 && !isSquareAttacked(board, homeRow, 4, enemy)) {
          const canK = color === 'w' ? castling.wK : castling.bK;
          const canQ = color === 'w' ? castling.wQ : castling.bQ;
          if (
            canK &&
            !board[homeRow][5] &&
            !board[homeRow][6] &&
            board[homeRow][7]?.kind === 'r' &&
            board[homeRow][7]?.color === color &&
            !isSquareAttacked(board, homeRow, 5, enemy) &&
            !isSquareAttacked(board, homeRow, 6, enemy)
          ) {
            pseudo.push({ from: [homeRow, 4], to: [homeRow, 6], isCastle: 'K' });
          }
          if (
            canQ &&
            !board[homeRow][3] &&
            !board[homeRow][2] &&
            !board[homeRow][1] &&
            board[homeRow][0]?.kind === 'r' &&
            board[homeRow][0]?.color === color &&
            !isSquareAttacked(board, homeRow, 3, enemy) &&
            !isSquareAttacked(board, homeRow, 2, enemy)
          ) {
            pseudo.push({ from: [homeRow, 4], to: [homeRow, 2], isCastle: 'Q' });
          }
        }
      } else {
        const dirs: number[][] = [];
        if (p.kind === 'r' || p.kind === 'q') dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
        if (p.kind === 'b' || p.kind === 'q') dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
        for (const [dr, dc] of dirs) {
          let nr = r + dr;
          let nc = c + dc;
          while (inBounds(nr, nc)) {
            const target = board[nr][nc];
            if (!target) {
              pseudo.push({ from: [r, c], to: [nr, nc] });
            } else {
              if (target.color === enemy) {
                pseudo.push({ from: [r, c], to: [nr, nc], captured: target });
              }
              break;
            }
            nr += dr;
            nc += dc;
          }
        }
      }
    }
  }

  const legal: ChessMove[] = [];
  for (const m of pseudo) {
    const piece = board[m.from[0]][m.from[1]]!;
    const moveObj: ChessMove = { ...m, notation: buildNotation(piece, m) };
    const nextBoard = applyMoveToBoard(board, moveObj);
    if (!isInCheck(nextBoard, color)) {
      if (isInCheck(nextBoard, enemy)) {
        moveObj.notation += '+';
      }
      legal.push(moveObj);
    }
  }
  return legal;
}

function advanceState(state: GameSnapshot, move: ChessMove): GameSnapshot {
  const piece = state.board[move.from[0]][move.from[1]]!;
  const nextBoard = applyMoveToBoard(state.board, move);
  const nextCastling = { ...state.castling };

  if (piece.kind === 'k') {
    if (piece.color === 'w') {
      nextCastling.wK = false;
      nextCastling.wQ = false;
    } else {
      nextCastling.bK = false;
      nextCastling.bQ = false;
    }
  }
  if (move.from[0] === 7 && move.from[1] === 0) nextCastling.wQ = false;
  if (move.from[0] === 7 && move.from[1] === 7) nextCastling.wK = false;
  if (move.from[0] === 0 && move.from[1] === 0) nextCastling.bQ = false;
  if (move.from[0] === 0 && move.from[1] === 7) nextCastling.bK = false;
  if (move.to[0] === 7 && move.to[1] === 0) nextCastling.wQ = false;
  if (move.to[0] === 7 && move.to[1] === 7) nextCastling.wK = false;
  if (move.to[0] === 0 && move.to[1] === 0) nextCastling.bQ = false;
  if (move.to[0] === 0 && move.to[1] === 7) nextCastling.bK = false;

  let nextEnPassant: [number, number] | null = null;
  if (piece.kind === 'p' && Math.abs(move.to[0] - move.from[0]) === 2) {
    nextEnPassant = [(move.from[0] + move.to[0]) / 2, move.from[1]];
  }

  const capturedByWhite = [...state.capturedByWhite];
  const capturedByBlack = [...state.capturedByBlack];
  if (move.captured) {
    if (piece.color === 'w') capturedByWhite.push(move.captured);
    else capturedByBlack.push(move.captured);
  }

  return {
    board: nextBoard,
    turn: state.turn === 'w' ? 'b' : 'w',
    castling: nextCastling,
    enPassant: nextEnPassant,
    lastMove: { from: move.from, to: move.to },
    history: [...state.history, move.notation],
    capturedByWhite,
    capturedByBlack,
  };
}

// Positive = White advantage (in centipawns), Negative = Black advantage
function evaluateBoardWhitePerspective(board: Board): number {
  let score = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      const centerBonus = (3.5 - Math.abs(3.5 - r)) * 6 + (3.5 - Math.abs(3.5 - c)) * 7;
      const pawnPush = p.kind === 'p' ? (p.color === 'w' ? (6 - r) * 10 : (r - 1) * 10) : 0;
      const knightCenter = p.kind === 'n' ? centerBonus * 0.9 : centerBonus * 0.45;
      const val = PIECE_VALUE[p.kind] + knightCenter + pawnPush;
      score += p.color === 'w' ? val : -val;
    }
  }
  return score;
}

function pickBotMove(state: GameSnapshot, level: BotLevel): ChessMove | null {
  const moves = generateLegalMoves(state, 'b').filter(
    (m) => !m.promotion || m.promotion === 'q'
  );
  if (moves.length === 0) return null;

  if (level === 'casual') {
    // Picks among decent moves with light randomness
    const scored = moves.map((m) => ({
      m,
      score: -evaluateBoardWhitePerspective(applyMoveToBoard(state.board, m)) + (Math.random() * 80 - 40),
    }));
    scored.sort((a, b) => b.score - a.score);
    return scored[0].m;
  }

  // Order captures/checks first for faster alpha-beta pruning
  const orderMoves = (list: ChessMove[]) =>
    [...list].sort(
      (a, b) =>
        (b.captured ? PIECE_VALUE[b.captured.kind] : 0) -
        (a.captured ? PIECE_VALUE[a.captured.kind] : 0)
    );

  const searchDepth = level === 'tactical' ? 3 : 2;

  const alphaBeta = (
    snap: GameSnapshot,
    depth: number,
    alpha: number,
    beta: number,
    maximizingBlack: boolean
  ): number => {
    const color: ChessPieceColor = maximizingBlack ? 'b' : 'w';
    const nextMoves = generateLegalMoves(snap, color).filter(
      (m) => !m.promotion || m.promotion === 'q'
    );
    if (nextMoves.length === 0) {
      if (isInCheck(snap.board, color)) {
        return maximizingBlack ? -100000 - depth : 100000 + depth;
      }
      return 0;
    }
    if (depth === 0) {
      return -evaluateBoardWhitePerspective(snap.board);
    }

    const ordered = orderMoves(nextMoves);
    if (maximizingBlack) {
      let best = -Infinity;
      for (const m of ordered) {
        const val = alphaBeta(advanceState(snap, m), depth - 1, alpha, beta, false);
        if (val > best) best = val;
        if (best > alpha) alpha = best;
        if (beta <= alpha) break;
      }
      return best;
    } else {
      let best = Infinity;
      for (const m of ordered) {
        const val = alphaBeta(advanceState(snap, m), depth - 1, alpha, beta, true);
        if (val < best) best = val;
        if (best < beta) beta = best;
        if (beta <= alpha) break;
      }
      return best;
    }
  };

  let bestScore = -Infinity;
  let bestMoves: ChessMove[] = [];
  for (const m of orderMoves(moves)) {
    const score = alphaBeta(advanceState(state, m), searchDepth - 1, -Infinity, Infinity, false);
    if (score > bestScore + 6) {
      bestScore = score;
      bestMoves = [m];
    } else if (Math.abs(score - bestScore) <= 6) {
      bestMoves.push(m);
    }
  }
  return bestMoves[Math.floor(Math.random() * bestMoves.length)] || moves[0];
}

function playChessSound(kind: 'move' | 'capture' | 'check' | 'castle', enabled: boolean) {
  if (!enabled) return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    if (kind === 'check') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(440, ctx.currentTime + 0.12);
      gain.gain.setValueAtTime(0.08, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.14);
    } else if (kind === 'capture') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(210, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(80, ctx.currentTime + 0.08);
      gain.gain.setValueAtTime(0.09, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.09);
    } else {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(kind === 'castle' ? 360 : 320, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(140, ctx.currentTime + 0.055);
      gain.gain.setValueAtTime(0.06, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.065);
    }
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.15);
    setTimeout(() => ctx.close().catch(() => {}), 220);
  } catch {}
}

function computeMaterialDiff(board: Board): { whiteAdvantage: number } {
  let w = 0;
  let b = 0;
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const p = board[r][c];
      if (!p) continue;
      if (p.color === 'w') w += MATERIAL_POINTS[p.kind];
      else b += MATERIAL_POINTS[p.kind];
    }
  }
  return { whiteAdvantage: w - b };
}

export function ChessWidget({ lang }: { lang: Language }) {
  const [stack, setStack] = useState<GameSnapshot[]>(() => [createInitialSnapshot()]);
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: [number, number];
    to: [number, number];
    options: ChessMove[];
  } | null>(null);
  const [vsBot, setVsBot] = useState(true);
  const [botLevel, setBotLevel] = useState<BotLevel>('club');
  const [themeId, setThemeId] = useState<BoardThemeId>('classic');
  const [flipped, setFlipped] = useState(false);
  const [soundOn, setSoundOn] = useState(true);
  const [botThinking, setBotThinking] = useState(false);
  const [copiedPgn, setCopiedPgn] = useState(false);
  const [dragFrom, setDragFrom] = useState<[number, number] | null>(null);
  const botTimerRef = useRef<number | null>(null);
  const movesListRef = useRef<HTMLDivElement | null>(null);

  const theme = useMemo(
    () => BOARD_THEMES.find((t) => t.id === themeId) || BOARD_THEMES[0],
    [themeId]
  );

  const current = stack[stack.length - 1];
  const legalMoves = useMemo(() => generateLegalMoves(current, current.turn), [current]);
  const inCheck = useMemo(() => isInCheck(current.board, current.turn), [current]);
  const { whiteAdvantage } = useMemo(() => computeMaterialDiff(current.board), [current.board]);

  // Smooth white-perspective evaluation bar percentage (5% to 95%)
  const evalWhitePct = useMemo(() => {
    if (legalMoves.length === 0 && inCheck) {
      return current.turn === 'w' ? 4 : 96;
    }
    const cp = evaluateBoardWhitePerspective(current.board);
    const pawns = cp / 100;
    const sigmoid = 50 + (Math.atan(pawns / 3.2) / (Math.PI / 2)) * 45;
    return Math.max(5, Math.min(95, Math.round(sigmoid)));
  }, [current.board, current.turn, legalMoves.length, inCheck]);

  const evalDisplay = useMemo(() => {
    if (legalMoves.length === 0 && inCheck) return 'M';
    const pawns = evaluateBoardWhitePerspective(current.board) / 100;
    const abs = Math.abs(pawns);
    if (abs < 0.15) return '0.0';
    return `${pawns > 0 ? '+' : '-'}${abs.toFixed(1)}`;
  }, [current.board, legalMoves.length, inCheck]);

  const isGameOver = legalMoves.length === 0;
  const gameStatus = useMemo(() => {
    if (isGameOver) {
      if (inCheck) {
        const winner =
          current.turn === 'w'
            ? lang === 'tr'
              ? 'Siyah'
              : 'Black'
            : lang === 'tr'
              ? 'Beyaz'
              : 'White';
        return lang === 'tr' ? `Şah Mat · ${winner} kazandı` : `Checkmate · ${winner} wins`;
      }
      return lang === 'tr' ? 'Pat · Berabere' : 'Stalemate · Draw';
    }
    if (botThinking) {
      return lang === 'tr' ? 'Longclaw Bot düşünüyor…' : 'Longclaw Bot thinking…';
    }
    const turnLabel =
      current.turn === 'w'
        ? lang === 'tr'
          ? 'Sıra: Beyaz'
          : 'White to move'
        : lang === 'tr'
          ? 'Sıra: Siyah'
          : 'Black to move';
    return inCheck ? `${turnLabel} · ${lang === 'tr' ? 'Şah!' : 'Check!'}` : turnLabel;
  }, [isGameOver, inCheck, current.turn, botThinking, lang]);

  const activeOrigin = dragFrom || selected;
  const highlightedMoves = useMemo(() => {
    if (!activeOrigin) return [];
    return legalMoves.filter(
      (m) => m.from[0] === activeOrigin[0] && m.from[1] === activeOrigin[1]
    );
  }, [legalMoves, activeOrigin]);

  const commitMove = (move: ChessMove) => {
    const nextSnap = advanceState(current, move);
    const givesCheck = isInCheck(nextSnap.board, nextSnap.turn);
    playChessSound(
      givesCheck
        ? 'check'
        : move.isCastle
          ? 'castle'
          : move.captured
            ? 'capture'
            : 'move',
      soundOn
    );
    setStack((prev) => [...prev, nextSnap]);
    setSelected(null);
    setDragFrom(null);
    setPendingPromotion(null);
  };

  useEffect(() => {
    if (movesListRef.current) {
      movesListRef.current.scrollTop = movesListRef.current.scrollHeight;
    }
  }, [current.history.length]);

  useEffect(() => {
    if (vsBot && current.turn === 'b' && legalMoves.length > 0) {
      setBotThinking(true);
      botTimerRef.current = window.setTimeout(() => {
        const botMove = pickBotMove(current, botLevel);
        setBotThinking(false);
        if (botMove) {
          const nextSnap = advanceState(current, botMove);
          const givesCheck = isInCheck(nextSnap.board, nextSnap.turn);
          playChessSound(
            givesCheck
              ? 'check'
              : botMove.isCastle
                ? 'castle'
                : botMove.captured
                  ? 'capture'
                  : 'move',
            soundOn
          );
          setStack((prev) => [...prev, nextSnap]);
        }
      }, 380);
      return () => {
        if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
      };
    }
    setBotThinking(false);
  }, [vsBot, botLevel, current, legalMoves.length, soundOn]);

  const tryMoveOrPromote = (from: [number, number], to: [number, number]): boolean => {
    const matching = legalMoves.filter(
      (m) =>
        m.from[0] === from[0] &&
        m.from[1] === from[1] &&
        m.to[0] === to[0] &&
        m.to[1] === to[1]
    );
    if (matching.length === 0) return false;
    if (matching.length > 1 && matching[0].promotion) {
      setPendingPromotion({ from, to, options: matching });
      return true;
    }
    commitMove(matching[0]);
    return true;
  };

  const handleSquareClick = (r: number, c: number) => {
    if (botThinking || isGameOver || pendingPromotion) return;
    if (vsBot && current.turn === 'b') return;

    if (selected && tryMoveOrPromote(selected, [r, c])) {
      return;
    }

    const piece = current.board[r][c];
    if (piece && piece.color === current.turn) {
      if (selected && selected[0] === r && selected[1] === c) {
        setSelected(null);
      } else {
        setSelected([r, c]);
      }
    } else {
      setSelected(null);
    }
  };

  const handleUndo = () => {
    if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
    setBotThinking(false);
    setSelected(null);
    setDragFrom(null);
    setPendingPromotion(null);
    setStack((prev) => {
      if (prev.length <= 1) return prev;
      const stepsBack = vsBot && prev.length >= 3 && prev[prev.length - 1].turn === 'w' ? 2 : 1;
      return prev.slice(0, Math.max(1, prev.length - stepsBack));
    });
  };

  const handleReset = () => {
    if (botTimerRef.current) window.clearTimeout(botTimerRef.current);
    setBotThinking(false);
    setSelected(null);
    setDragFrom(null);
    setPendingPromotion(null);
    setStack([createInitialSnapshot()]);
  };

  const handleCopyPgn = () => {
    const pgn = Array.from({ length: Math.ceil(current.history.length / 2) })
      .map(
        (_, i) =>
          `${i + 1}. ${current.history[i * 2]}${current.history[i * 2 + 1] ? ` ${current.history[i * 2 + 1]}` : ''}`
      )
      .join(' ');
    if (!pgn) return;
    navigator.clipboard?.writeText(pgn).then(() => {
      setCopiedPgn(true);
      setTimeout(() => setCopiedPgn(false), 1500);
    });
  };

  const cycleTheme = () => {
    const idx = BOARD_THEMES.findIndex((t) => t.id === themeId);
    setThemeId(BOARD_THEMES[(idx + 1) % BOARD_THEMES.length].id);
  };

  const rows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const topColor: ChessPieceColor = flipped ? 'w' : 'b';
  const bottomColor: ChessPieceColor = flipped ? 'b' : 'w';

  const renderPlayerBar = (side: ChessPieceColor) => {
    const isTurn = !isGameOver && current.turn === side;
    const isBotSide = vsBot && side === 'b';
    const captured = side === 'w' ? current.capturedByWhite : current.capturedByBlack;
    const advantage = side === 'w' ? whiteAdvantage : -whiteAdvantage;
    const name = isBotSide
      ? `Longclaw Bot (${
          botLevel === 'casual'
            ? lang === 'tr'
              ? 'Kolay'
              : 'Casual'
            : botLevel === 'club'
              ? lang === 'tr'
                ? 'Kulüp'
                : 'Club'
              : lang === 'tr'
                ? 'Usta'
                : 'Tactical'
        })`
      : side === 'w'
        ? lang === 'tr'
          ? 'Beyaz (Sen)'
          : 'White (You)'
        : lang === 'tr'
          ? 'Siyah'
          : 'Black';

    return (
      <div className="flex items-center justify-between gap-2 px-1 py-1.5 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`w-6 h-6 rounded-md flex items-center justify-center shrink-0 border ${
              side === 'w'
                ? 'bg-[#FFFFFF] border-[#D4D4D0]'
                : 'bg-[#262421] border-[#3F3C38]'
            }`}
          >
            <ChessPieceIcon color={side} kind="k" className="w-4.5 h-4.5" />
          </div>
          <span
            className={`font-medium truncate ${
              isTurn ? 'text-[var(--tx)] font-semibold' : 'text-[var(--mut)]'
            }`}
          >
            {name}
          </span>
          {isTurn && (
            <span className="text-[10px] font-mono text-[var(--mut)] whitespace-nowrap">
              · {botThinking && isBotSide ? (lang === 'tr' ? 'Düşünüyor…' : 'Thinking…') : lang === 'tr' ? 'Sıra' : 'Turn'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0 min-h-[18px]">
          <div className="flex items-center -space-x-1">
            {captured.map((p, i) => (
              <ChessPieceIcon key={i} color={p.color} kind={p.kind} className="w-4 h-4" />
            ))}
          </div>
          {advantage > 0 && (
            <span className="text-[11px] font-mono font-semibold tabular-nums text-[var(--tx)] pl-1">
              +{advantage}
            </span>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-3">
      {/* Top Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--surf)] border border-[var(--bd)]">
            <button
              type="button"
              onClick={() => {
                setVsBot(true);
                handleReset();
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                vsBot ? 'bg-[var(--tx)] text-[var(--bg)]' : 'text-[var(--mut)] hover:text-[var(--tx)]'
              }`}
            >
              <Cpu className="w-3 h-3" />
              <span>{lang === 'tr' ? 'Bot' : 'vs Bot'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setVsBot(false);
                handleReset();
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                !vsBot ? 'bg-[var(--tx)] text-[var(--bg)]' : 'text-[var(--mut)] hover:text-[var(--tx)]'
              }`}
            >
              <Users className="w-3 h-3" />
              <span>{lang === 'tr' ? '2 Kişi' : '2P'}</span>
            </button>
          </div>

          {vsBot && (
            <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--surf)] border border-[var(--bd)]">
              {(
                [
                  ['casual', lang === 'tr' ? 'Kolay' : 'Casual'],
                  ['club', lang === 'tr' ? 'Orta' : 'Club'],
                  ['tactical', lang === 'tr' ? 'Zor' : 'Hard'],
                ] as const
              ).map(([lvl, label]) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setBotLevel(lvl)}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    botLevel === lvl
                      ? 'bg-[var(--card)] text-[var(--tx)] shadow-xs'
                      : 'text-[var(--mut)] hover:text-[var(--tx)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={cycleTheme}
            title={`${lang === 'tr' ? 'Tahta teması' : 'Board theme'}: ${theme.label[lang]}`}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-[var(--bd)] text-[11px] text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Palette className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{theme.label[lang]}</span>
          </button>
          <button
            type="button"
            onClick={() => setSoundOn((s) => !s)}
            title={soundOn ? (lang === 'tr' ? 'Sesi kapat' : 'Mute') : lang === 'tr' ? 'Sesi aç' : 'Unmute'}
            className="p-1.5 rounded-lg border border-[var(--bd)] text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
          >
            {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={() => setFlipped((f) => !f)}
            title={lang === 'tr' ? 'Tahtayı çevir' : 'Flip board'}
            className="p-1.5 rounded-lg border border-[var(--bd)] text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleUndo}
            disabled={stack.length <= 1}
            title={lang === 'tr' ? 'Geri al' : 'Undo'}
            className="p-1.5 rounded-lg border border-[var(--bd)] text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] disabled:opacity-35 transition-colors cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleReset}
            title={lang === 'tr' ? 'Yeni oyun' : 'New game'}
            className="p-1.5 rounded-lg border border-[var(--bd)] text-[var(--mut)] hover:text-[var(--tx)] hover:bg-[var(--surf)] transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Main Arena: Eval Bar + Framed 8x8 Board + Move Sheet */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,420px)_1fr] gap-4 items-start">
        <div className="w-full max-w-[420px] mx-auto lg:mx-0 space-y-1">
          {renderPlayerBar(topColor)}

          <div className="grid grid-cols-[20px_minmax(0,1fr)] gap-2 items-stretch">
            {/* Live Evaluation Bar */}
            <div
              className="w-5 h-full rounded-md overflow-hidden border border-[var(--bd)] bg-[#2B2926] flex flex-col justify-end relative select-none"
              title={`${lang === 'tr' ? 'Konum değerlendirmesi' : 'Position eval'}: ${evalDisplay}`}
            >
              <div
                className="w-full bg-[#F5F5F2] transition-all duration-300 ease-out"
                style={{ height: `${flipped ? 100 - evalWhitePct : evalWhitePct}%` }}
              />
              <span
                className={`absolute inset-x-0 text-center text-[8px] font-mono font-bold tabular-nums leading-none px-0.5 ${
                  evalWhitePct >= 50
                    ? 'bottom-1 text-[#262421]'
                    : 'top-1 text-[#F5F5F2]'
                }`}
              >
                {evalDisplay}
              </span>
            </div>

            {/* Framed 8x8 Chessboard */}
            <div
              className="relative w-full aspect-square rounded-xl p-[3px] shadow-sm select-none"
              style={{ backgroundColor: theme.frame }}
            >
              <div
                className="grid grid-cols-8 grid-rows-8 gap-0 w-full h-full aspect-square rounded-[9px] overflow-hidden"
                style={{ backgroundColor: theme.dark }}
              >
                {rows.map((r, rIdx) =>
                  cols.map((c, cIdx) => {
                    const isLight = (r + c) % 2 === 0;
                    const piece = current.board[r][c];
                    const isSelected =
                      activeOrigin && activeOrigin[0] === r && activeOrigin[1] === c;
                    const targetMove = highlightedMoves.find(
                      (m) => m.to[0] === r && m.to[1] === c
                    );
                    const isLastMove =
                      current.lastMove &&
                      ((current.lastMove.from[0] === r && current.lastMove.from[1] === c) ||
                        (current.lastMove.to[0] === r && current.lastMove.to[1] === c));
                    const isKingInCheck =
                      inCheck && piece?.kind === 'k' && piece.color === current.turn;

                    const bg = isSelected
                      ? isLight
                        ? theme.selLight
                        : theme.selDark
                      : isLastMove
                        ? isLight
                          ? theme.lastLight
                          : theme.lastDark
                        : isLight
                          ? theme.light
                          : theme.dark;

                    const canDragPiece =
                      Boolean(piece) &&
                      !isGameOver &&
                      !botThinking &&
                      piece?.color === current.turn &&
                      !(vsBot && current.turn === 'b');

                    return (
                      <button
                        key={`${r}-${c}`}
                        type="button"
                        onClick={() => handleSquareClick(r, c)}
                        onDragOver={(e) => {
                          if (dragFrom) e.preventDefault();
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          if (dragFrom) {
                            tryMoveOrPromote(dragFrom, [r, c]);
                            setDragFrom(null);
                          }
                        }}
                        aria-label={`${squareName(r, c)}${piece ? ` ${piece.color}${piece.kind}` : ''}`}
                        className="relative block w-full h-full min-w-0 min-h-0 p-0 m-0 border-0 overflow-hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-black/60"
                        style={{
                          backgroundColor: bg,
                          ...(isKingInCheck
                            ? {
                                backgroundImage:
                                  'radial-gradient(circle at center, #FF4D4D 0%, #D92B2B 68%, rgba(160,0,0,0.92) 100%)',
                              }
                            : {}),
                        }}
                      >
                        {/* Rank coordinate (left file) */}
                        {cIdx === 0 && (
                          <span
                            className="absolute top-[2px] left-[3px] text-[9px] sm:text-[10px] font-bold font-sans leading-none pointer-events-none"
                            style={{
                              color: isLight ? theme.coordOnLight : theme.coordOnDark,
                            }}
                          >
                            {8 - r}
                          </span>
                        )}
                        {/* File coordinate (bottom rank) */}
                        {rIdx === 7 && (
                          <span
                            className="absolute bottom-[2px] right-[3px] text-[9px] sm:text-[10px] font-bold font-sans leading-none pointer-events-none"
                            style={{
                              color: isLight ? theme.coordOnLight : theme.coordOnDark,
                            }}
                          >
                            {FILES[c]}
                          </span>
                        )}

                        {/* Draggable Piece */}
                        {piece && (
                          <div
                            draggable={canDragPiece}
                            onDragStart={() => {
                              if (!canDragPiece) return;
                              setDragFrom([r, c]);
                              setSelected([r, c]);
                            }}
                            onDragEnd={() => setDragFrom(null)}
                            className={`absolute inset-[7%] z-10 flex items-center justify-center transition-transform duration-100 ${
                              canDragPiece ? 'cursor-grab active:cursor-grabbing hover:scale-[1.04]' : ''
                            } ${isSelected ? 'scale-[1.06]' : ''}`}
                          >
                            <ChessPieceIcon
                              color={piece.color}
                              kind={piece.kind}
                              className="w-full h-full block drop-shadow-[0_1.5px_1.5px_rgba(0,0,0,0.24)]"
                            />
                          </div>
                        )}

                        {/* Legal move dot / capture ring */}
                        {targetMove && !piece && (
                          <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[28%] h-[28%] rounded-full bg-black/20 pointer-events-none" />
                        )}
                        {targetMove && piece && (
                          <span className="absolute inset-[6%] rounded-full border-[3.5px] border-black/24 pointer-events-none" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>

              {/* Pawn Promotion Picker Overlay */}
              {pendingPromotion && (
                <div className="absolute inset-0 z-20 bg-black/45 rounded-xl flex items-center justify-center p-4">
                  <div className="bg-[var(--card)] border border-[var(--bd)] rounded-xl p-3 space-y-2 shadow-lg">
                    <p className="text-xs font-semibold text-center text-[var(--tx)]">
                      {lang === 'tr' ? 'Terfi seç' : 'Promote pawn'}
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {(['q', 'r', 'b', 'n'] as ChessPieceKind[]).map((kind) => {
                        const opt = pendingPromotion.options.find((o) => o.promotion === kind);
                        if (!opt) return null;
                        return (
                          <button
                            key={kind}
                            type="button"
                            onClick={() => commitMove(opt)}
                            className="w-12 h-12 rounded-lg border border-[var(--bd)] bg-[#EEEED2] hover:bg-[#F6F669] flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <ChessPieceIcon color={current.turn} kind={kind} className="w-10 h-10" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* End-of-Game Banner Overlay */}
              {isGameOver && (
                <div className="absolute inset-0 z-20 bg-black/40 rounded-xl flex items-center justify-center p-4">
                  <div className="bg-[var(--card)] border border-[var(--bd)] rounded-xl px-5 py-4 text-center space-y-2.5 shadow-lg max-w-[230px]">
                    <p className="text-sm font-semibold text-[var(--tx)]">{gameStatus}</p>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--tx)] text-[var(--bg)] text-xs font-medium cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{lang === 'tr' ? 'Tekrar Oyna' : 'Play Again'}</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {renderPlayerBar(bottomColor)}
        </div>

        {/* Right Side: Status + Move Sheet */}
        <div className="space-y-3 text-xs min-w-0 lg:pt-7">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--bd)]">
            <span className="font-medium text-[var(--tx)]">{gameStatus}</span>
            {current.history.length > 0 && (
              <button
                type="button"
                onClick={handleCopyPgn}
                className="inline-flex items-center gap-1 text-[11px] text-[var(--mut)] hover:text-[var(--tx)] transition-colors cursor-pointer whitespace-nowrap"
              >
                {copiedPgn ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                <span>{copiedPgn ? (lang === 'tr' ? 'Kopyalandı' : 'Copied') : 'PGN'}</span>
              </button>
            )}
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--mut)]">
              <span>{lang === 'tr' ? 'Hamleler' : 'Moves'}</span>
              <span className="font-mono tabular-nums">
                {Math.ceil(current.history.length / 2)}
              </span>
            </div>

            {current.history.length === 0 ? (
              <p className="text-xs text-[var(--mut)]/85 leading-relaxed py-2">
                {lang === 'tr'
                  ? 'Bir beyaz taşa tıkla veya sürükleyip bırakarak oyuna başla.'
                  : 'Click or drag any white piece to make your opening move.'}
              </p>
            ) : (
              <div
                ref={movesListRef}
                className="max-h-64 overflow-y-auto pr-1 font-mono text-xs tabular-nums divide-y divide-[var(--bd)]/50"
              >
                {Array.from({ length: Math.ceil(current.history.length / 2) }).map((_, pairIdx) => {
                  const wMove = current.history[pairIdx * 2];
                  const bMove = current.history[pairIdx * 2 + 1];
                  const isLatestRow = pairIdx === Math.ceil(current.history.length / 2) - 1;
                  return (
                    <div
                      key={pairIdx}
                      className={`grid grid-cols-[28px_1fr_1fr] gap-2 py-1.5 px-1.5 rounded ${
                        isLatestRow ? 'bg-[var(--surf)]/80 font-semibold' : ''
                      }`}
                    >
                      <span className="text-[var(--mut)]">{pairIdx + 1}.</span>
                      <span className="text-[var(--tx)]">{wMove}</span>
                      <span className="text-[var(--mut)]">{bMove || ''}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
