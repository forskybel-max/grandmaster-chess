import { Chess, type Move } from 'chess.js';
import {
  accuracyFromAvgCpLoss,
  buildOrbCommentary,
  classifyMove,
  detectOpening,
  type AnalyzedMove,
  type GameAnalysisSummary,
  type MoveClassification,
  type MoveRecord,
} from '@grandmaster/shared';
import { stockfishClient } from './stockfishClient';

const PIECE_VALUES: Record<string, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

// PeSTO-inspired piece-square tables (from White's perspective, a8..h1)
const PST_PAWN = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  10, 10, 20, 30, 30, 20, 10, 10,
  5, 5, 10, 28, 28, 10, 5, 5,
  0, 0, 0, 24, 24, 0, 0, 0,
  5, -5, -10, 0, 0, -10, -5, 5,
  5, 10, 10, -20, -20, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const PST_KNIGHT = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 12, 16, 16, 12, 0, -30,
  -30, 5, 16, 22, 22, 16, 5, -30,
  -30, 0, 16, 22, 22, 16, 0, -30,
  -30, 5, 12, 16, 16, 12, 5, -30,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const PST_BISHOP = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 6, 12, 12, 6, 0, -10,
  -10, 6, 6, 12, 12, 6, 6, -10,
  -10, 0, 12, 12, 12, 12, 0, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 6, 0, 0, 0, 0, 6, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const PST_ROOK = [
  0, 0, 0, 0, 0, 0, 0, 0,
  6, 12, 12, 12, 12, 12, 12, 6,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 2, 8, 8, 2, 0, 0,
];

const PST_QUEEN = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 6, 6, 6, 6, 0, -10,
  -5, 0, 6, 6, 6, 6, 0, -5,
  0, 0, 6, 6, 6, 6, 0, -5,
  -10, 5, 6, 6, 6, 6, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const PST_KING = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 32, 12, 0, 0, 12, 32, 20,
];

const PST: Record<string, number[]> = {
  p: PST_PAWN,
  n: PST_KNIGHT,
  b: PST_BISHOP,
  r: PST_ROOK,
  q: PST_QUEEN,
  k: PST_KING,
};

export function evaluateBoardWhiteCp(chess: Chess): number {
  if (chess.isCheckmate()) {
    return chess.turn() === 'w' ? -100000 : 100000;
  }
  if (chess.isDraw() || chess.isStalemate()) return 0;

  let score = 0;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      const base = PIECE_VALUES[cell.type] || 0;
      const idx = cell.color === 'w' ? r * 8 + c : (7 - r) * 8 + c;
      const bonus = PST[cell.type]?.[idx] ?? 0;
      const val = base + bonus;
      score += cell.color === 'w' ? val : -val;
    }
  }
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return moves.sort((a, b) => {
    const scoreA =
      (a.captured ? (PIECE_VALUES[a.captured] || 0) * 10 - (PIECE_VALUES[a.piece] || 0) : 0) +
      (a.promotion ? 800 : 0) +
      (a.san.includes('+') ? 90 : 0);
    const scoreB =
      (b.captured ? (PIECE_VALUES[b.captured] || 0) * 10 - (PIECE_VALUES[b.piece] || 0) : 0) +
      (b.promotion ? 800 : 0) +
      (b.san.includes('+') ? 90 : 0);
    return scoreB - scoreA;
  });
}

function alphaBeta(
  chess: Chess,
  depth: number,
  alpha: number,
  beta: number,
  maximizingWhite: boolean
): number {
  if (depth === 0 || chess.isGameOver()) {
    const raw = evaluateBoardWhiteCp(chess);
    // Prefer faster checkmates
    if (raw > 90000) return raw + depth * 100;
    if (raw < -90000) return raw - depth * 100;
    return raw;
  }

  const moves = orderMoves(chess.moves({ verbose: true }));
  if (maximizingWhite) {
    let value = -Infinity;
    for (const m of moves) {
      chess.move(m);
      value = Math.max(value, alphaBeta(chess, depth - 1, alpha, beta, false));
      chess.undo();
      alpha = Math.max(alpha, value);
      if (alpha >= beta) break;
    }
    return value;
  } else {
    let value = Infinity;
    for (const m of moves) {
      chess.move(m);
      value = Math.min(value, alphaBeta(chess, depth - 1, alpha, beta, true));
      chess.undo();
      beta = Math.min(beta, value);
      if (alpha >= beta) break;
    }
    return value;
  }
}

export function findBestMove(
  fen: string,
  depth = 2,
  skillLevel = 20
): { move: Move | null; evalCp: number; mateIn: number | null } {
  const chess = new Chess(fen);
  const moves = orderMoves(chess.moves({ verbose: true }));
  if (moves.length === 0) {
    const ev = evaluateBoardWhiteCp(chess);
    return { move: null, evalCp: ev, mateIn: null };
  }

  const isWhite = chess.turn() === 'w';
  const scored: { move: Move; score: number }[] = [];

  for (const m of moves) {
    chess.move(m);
    const sc = alphaBeta(chess, Math.max(0, depth - 1), -Infinity, Infinity, !isWhite);
    chess.undo();
    scored.push({ move: m, score: sc });
  }

  scored.sort((a, b) => (isWhite ? b.score - a.score : a.score - b.score));

  // Apply realistic human inaccuracy for lower ELO bots
  let pickIndex = 0;
  if (skillLevel < 18 && scored.length > 1) {
    const mistakeChance = Math.max(0, (18 - skillLevel) / 22);
    if (Math.random() < mistakeChance) {
      const poolSize = Math.min(scored.length, skillLevel <= 3 ? 6 : skillLevel <= 8 ? 4 : 2);
      pickIndex = Math.floor(Math.random() * poolSize);
    }
  }

  const chosen = scored[pickIndex];
  const mateIn =
    Math.abs(chosen.score) > 90000
      ? (chosen.score > 0 ? 1 : -1) * Math.max(1, Math.ceil((100500 - Math.abs(chosen.score)) / 100))
      : null;

  return {
    move: chosen.move,
    evalCp: Math.max(-1500, Math.min(1500, chosen.score)),
    mateIn,
  };
}

let workerSingleton: Worker | null = null;
let reqCounter = 0;

/**
 * Runs engine calculation off the main thread.
 * Uses real Stockfish 19 Lite WASM (single-thread) when available, with automatic fallback
 * to the lightweight PeSTO Web Worker so gameplay & clocks always stay locked at 60fps.
 */
export async function findBestMoveAsync(
  fen: string,
  depth = 2,
  skillLevel = 20,
  botElo?: number
): Promise<{
  move: { from: string; to: string; promotion?: string; san: string } | null;
  evalCp: number;
  mateIn: number | null;
}> {
  if (stockfishClient.isAvailable()) {
    try {
      const sfDepth = skillLevel >= 18 ? Math.max(10, depth * 4) : Math.max(4, depth * 3);
      const movetimeMs = skillLevel >= 18 ? 280 : skillLevel >= 10 ? 180 : 90;
      const sfRes = await stockfishClient.search({
        fen,
        depth: sfDepth,
        movetimeMs,
        skillLevel,
        elo: botElo,
      });
      if (sfRes.move || new Chess(fen).isGameOver()) {
        return {
          move: sfRes.move,
          evalCp: sfRes.evalCp,
          mateIn: sfRes.mateIn,
        };
      }
    } catch {
      // Graceful fallback to PeSTO worker below
    }
  }

  return new Promise((resolve) => {
    try {
      if (!workerSingleton) {
        workerSingleton = new Worker(new URL('./engine.worker.ts', import.meta.url), {
          type: 'module',
        });
      }
      const id = ++reqCounter;
      const onMsg = (
        e: MessageEvent<{
          id: number;
          move: { from: string; to: string; promotion?: string; san: string } | null;
          evalCp: number;
          mateIn: number | null;
        }>
      ) => {
        if (e.data.id !== id) return;
        workerSingleton?.removeEventListener('message', onMsg);
        resolve({ move: e.data.move, evalCp: e.data.evalCp, mateIn: e.data.mateIn });
      };
      workerSingleton.addEventListener('message', onMsg);
      workerSingleton.postMessage({ id, type: 'best_move', fen, depth, skillLevel });
    } catch {
      const sync = findBestMove(fen, depth, skillLevel);
      resolve({
        move: sync.move
          ? {
              from: sync.move.from,
              to: sync.move.to,
              promotion: sync.move.promotion,
              san: sync.move.san,
            }
          : null,
        evalCp: sync.evalCp,
        mateIn: sync.mateIn,
      });
    }
  });
}

/**
 * Full Post-Game Analyzer for Live Orb powered by Stockfish 19 WASM in Web Worker.
 * Computes per-move classification, opening, overall accuracy, and phase accuracy
 * (Opening / Middlegame / Endgame) with zero main-thread blocking.
 */
export async function analyzeGameWithEngine(
  moves: MoveRecord[],
  onProgress?: (pct: number) => void
): Promise<GameAnalysisSummary> {
  const chess = new Chess();
  const sanList = moves.map((m) => m.san);
  const openingName = detectOpening(sanList);

  const emptyCounts = (): Record<MoveClassification, number> => ({
    brilliant: 0,
    great: 0,
    best: 0,
    good: 0,
    inaccuracy: 0,
    mistake: 0,
    blunder: 0,
    book: 0,
  });

  const counts = { w: emptyCounts(), b: emptyCounts() };
  const analyzed: AnalyzedMove[] = [];
  let whiteLossSum = 0;
  let whiteMoves = 0;
  let blackLossSum = 0;
  let blackMoves = 0;

  const phaseLoss = { opening: 0, middlegame: 0, endgame: 0 };
  const phaseCount = { opening: 0, middlegame: 0, endgame: 0 };
  let usedStockfish = false;

  const evaluatePos = async (fen: string) => {
    if (stockfishClient.isAvailable()) {
      try {
        const res = await stockfishClient.search({
          fen,
          depth: 10,
          movetimeMs: 95,
          skillLevel: 20,
        });
        usedStockfish = true;
        return res;
      } catch {
        // fallback
      }
    }
    const fb = await findBestMoveAsync(fen, 2, 20);
    return { ...fb, depth: 2 };
  };

  // Evaluate initial position once, then chain each ply's afterRes as the next ply's beforeRes (2x faster!)
  let prevEval = moves.length > 0 ? await evaluatePos(chess.fen()) : null;

  for (let i = 0; i < moves.length; i++) {
    const rec = moves[i];
    const fenBefore = chess.fen();
    const isBook = i < 4 && openingName.en !== 'Custom Opening';

    const best = prevEval ?? (await evaluatePos(fenBefore));
    const evalBeforeCp = best.evalCp;
    const bestMoveUci = best.move
      ? `${best.move.from}${best.move.to}${best.move.promotion ?? ''}`
      : null;
    const bestMoveSan = best.move ? best.move.san : null;

    // Play the actual move
    const applied = chess.move({
      from: rec.uci.slice(0, 2),
      to: rec.uci.slice(2, 4),
      promotion: (rec.uci[4] as 'q' | 'r' | 'b' | 'n' | undefined) ?? undefined,
    });

    const fenAfter = chess.fen();
    const afterRes = await evaluatePos(fenAfter);
    prevEval = afterRes;
    const evalAfterCp = afterRes.evalCp;

    const cpLossRaw =
      rec.color === 'w' ? evalBeforeCp - evalAfterCp : evalAfterCp - evalBeforeCp;
    const cpLoss = Math.max(0, Math.round(cpLossRaw));

    const isBestMove = bestMoveUci === rec.uci || cpLoss <= 12;
    const isSacOrCheck = Boolean(
      applied?.san.includes('+') || applied?.san.includes('#') || applied?.captured === 'q'
    );

    const classification = classifyMove(cpLoss, isBook, isBestMove, isSacOrCheck);
    counts[rec.color][classification] += 1;

    const cappedLoss = Math.min(cpLoss, 600);
    if (rec.color === 'w') {
      whiteLossSum += cappedLoss;
      whiteMoves += 1;
    } else {
      blackLossSum += cappedLoss;
      blackMoves += 1;
    }

    // Track accuracy by game phase (Opening <= 12 plies, Middlegame <= 40 plies, Endgame > 40 plies)
    const phase = i < 12 ? 'opening' : i < 40 ? 'middlegame' : 'endgame';
    phaseLoss[phase] += cappedLoss;
    phaseCount[phase] += 1;

    analyzed.push({
      ply: i + 1,
      san: rec.san,
      uci: rec.uci,
      color: rec.color,
      fenBefore,
      fenAfter,
      evalBeforeCp,
      evalAfterCp,
      mateIn: afterRes.mateIn,
      bestMoveUci,
      bestMoveSan,
      cpLoss,
      classification,
      orbMessage: buildOrbCommentary({
        san: rec.san,
        classification,
        bestMoveSan,
        cpLoss,
        mateIn: afterRes.mateIn,
        openingName,
      }),
    });

    onProgress?.(Math.round(((i + 1) / Math.max(1, moves.length)) * 100));
  }

  return {
    openingName,
    engineName: usedStockfish ? 'Stockfish 19 WASM' : 'Grandmaster Engine',
    whiteAccuracy: whiteMoves > 0 ? accuracyFromAvgCpLoss(whiteLossSum / whiteMoves) : 95,
    blackAccuracy: blackMoves > 0 ? accuracyFromAvgCpLoss(blackLossSum / blackMoves) : 95,
    phaseAccuracy: {
      opening: phaseCount.opening > 0 ? accuracyFromAvgCpLoss(phaseLoss.opening / phaseCount.opening) : null,
      middlegame:
        phaseCount.middlegame > 0
          ? accuracyFromAvgCpLoss(phaseLoss.middlegame / phaseCount.middlegame)
          : null,
      endgame: phaseCount.endgame > 0 ? accuracyFromAvgCpLoss(phaseLoss.endgame / phaseCount.endgame) : null,
    },
    counts,
    moves: analyzed,
  };
}
