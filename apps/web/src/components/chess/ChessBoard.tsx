import { useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import { AnimatePresence, motion } from 'motion/react';
import type { PieceColor } from '@grandmaster/shared';
import { ChessPieceSVG, type PieceType } from './ChessPieces';
import { haptics } from '../../lib/telegram';

export interface BoardThemeColors {
  light: string;
  dark: string;
  lastMoveLight: string;
  lastMoveDark: string;
  selected: string;
  premove: string;
  coordLight: string;
  coordDark: string;
  border: string;
}

export const BOARD_THEMES: Record<string, BoardThemeColors> = {
  board_obsidian: {
    light: '#F0ECE1',
    dark: '#B58863',
    lastMoveLight: '#F7EC99',
    lastMoveDark: '#DAC35B',
    selected: 'rgba(0, 102, 255, 0.28)',
    premove: 'rgba(244, 63, 94, 0.34)',
    coordLight: '#9C7351',
    coordDark: '#F0ECE1',
    border: 'rgba(10, 10, 13, 0.10)',
  },
  board_gold: {
    light: '#F2E6D2',
    dark: '#9E7047',
    lastMoveLight: '#F7E78B',
    lastMoveDark: '#CFA94B',
    selected: 'rgba(0, 102, 255, 0.28)',
    premove: 'rgba(244, 63, 94, 0.34)',
    coordLight: '#875D38',
    coordDark: '#F2E6D2',
    border: 'rgba(10, 10, 13, 0.12)',
  },
  board_emerald: {
    light: '#EEEED2',
    dark: '#769656',
    lastMoveLight: '#F6F682',
    lastMoveDark: '#BACA44',
    selected: 'rgba(0, 102, 255, 0.26)',
    premove: 'rgba(244, 63, 94, 0.34)',
    coordLight: '#638046',
    coordDark: '#EEEED2',
    border: 'rgba(10, 10, 13, 0.10)',
  },
  board_cyber: {
    light: '#EEF2F7',
    dark: '#7B96B6',
    lastMoveLight: '#CFE5FF',
    lastMoveDark: '#7EB3F5',
    selected: 'rgba(0, 102, 255, 0.30)',
    premove: 'rgba(244, 63, 94, 0.34)',
    coordLight: '#5C7796',
    coordDark: '#EEF2F7',
    border: 'rgba(10, 10, 13, 0.10)',
  },
  board_marble: {
    light: '#ECEDF0',
    dark: '#626875',
    lastMoveLight: '#D4E4FF',
    lastMoveDark: '#6994D6',
    selected: 'rgba(0, 102, 255, 0.28)',
    premove: 'rgba(244, 63, 94, 0.34)',
    coordLight: '#525763',
    coordDark: '#ECEDF0',
    border: 'rgba(10, 10, 13, 0.12)',
  },
};

export interface BoardArrow {
  from: string;
  to: string;
  color?: string;
}

interface ChessBoardProps {
  fen: string;
  orientation?: PieceColor;
  interactive?: boolean;
  allowedColor?: PieceColor | 'both';
  boardTheme?: string;
  pieceSkin?: string;
  lastMove?: { from: string; to: string } | null;
  premove?: { from: string; to: string } | null;
  canPremove?: boolean;
  arrows?: BoardArrow[];
  compact?: boolean;
  onMove?: (move: { from: string; to: string; promotion?: string }) => void;
  onPremoveChange?: (premove: { from: string; to: string } | null) => void;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'];

function squareToGrid(sq: string, orientation: PieceColor): { col: number; row: number } {
  const fileIdx = FILES.indexOf(sq[0]);
  const rankIdx = RANKS.indexOf(sq[1]);
  return {
    col: orientation === 'w' ? fileIdx : 7 - fileIdx,
    row: orientation === 'w' ? rankIdx : 7 - rankIdx,
  };
}

function squareToCoords(sq: string, orientation: PieceColor): { x: number; y: number } {
  const { col, row } = squareToGrid(sq, orientation);
  return { x: col * 12.5 + 6.25, y: row * 12.5 + 6.25 };
}

/**
 * Tournament-grade 60fps Chessboard:
 * - GPU-accelerated piece slide animation on every move
 * - 1:1 Pointer-captured drag & drop + instant tap-to-move
 * - Premoves queue for Bullet/Blitz when opponent is thinking
 * - Live Orb tactical arrows & promotion sheet
 */
export function ChessBoard({
  fen,
  orientation = 'w',
  interactive = true,
  allowedColor = 'both',
  boardTheme = 'board_obsidian',
  pieceSkin = 'pieces_classic',
  lastMove = null,
  premove = null,
  canPremove = false,
  arrows = [],
  compact = false,
  onMove,
  onPremoveChange,
}: ChessBoardProps) {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: Square;
    to: Square;
    color: PieceColor;
  } | null>(null);
  const [dragging, setDragging] = useState<{
    from: Square;
    piece: { type: PieceType; color: PieceColor };
    x: number;
    y: number;
    moved: boolean;
    isPremoveDrag: boolean;
  } | null>(null);

  const theme = BOARD_THEMES[boardTheme] || BOARD_THEMES.board_obsidian;

  const chess = useMemo(() => {
    try {
      return new Chess(fen);
    } catch {
      return new Chess();
    }
  }, [fen]);

  const isMyRealTurn =
    allowedColor === 'both' || chess.turn() === allowedColor;

  const legalTargets = useMemo(() => {
    if (!selectedSquare || !isMyRealTurn) return new Map<Square, boolean>();
    const moves = chess.moves({ square: selectedSquare, verbose: true });
    const map = new Map<Square, boolean>();
    for (const m of moves) {
      map.set(m.to as Square, Boolean(m.captured));
    }
    return map;
  }, [chess, selectedSquare, isMyRealTurn]);

  const kingInCheckSquare = useMemo(() => {
    if (!chess.inCheck()) return null;
    const turn = chess.turn();
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let c = 0; c < 8; c++) {
        const cell = board[r][c];
        if (cell && cell.type === 'k' && cell.color === turn) {
          return `${FILES[c]}${RANKS[r]}` as Square;
        }
      }
    }
    return null;
  }, [chess]);

  // Compute slide offset for the piece that just arrived at lastMove.to
  const slideDelta = useMemo(() => {
    if (!lastMove) return null;
    const fromPos = squareToGrid(lastMove.from, orientation);
    const toPos = squareToGrid(lastMove.to, orientation);
    return {
      to: lastMove.to,
      dxPercent: (fromPos.col - toPos.col) * 100,
      dyPercent: (fromPos.row - toPos.row) * 100,
    };
  }, [lastMove?.from, lastMove?.to, orientation]);

  const canInteractWithPiece = (color: PieceColor) => {
    if (!interactive) return false;
    if (allowedColor !== 'both' && allowedColor !== color) return false;
    if (chess.turn() === color) return true;
    return canPremove;
  };

  const tryCommitMove = (from: Square, to: Square) => {
    // Queue premove when it's opponent's turn
    if (!isMyRealTurn && canPremove) {
      if (from !== to) {
        haptics.light();
        onPremoveChange?.({ from, to });
      }
      setSelectedSquare(null);
      return true;
    }

    const moves = chess.moves({ square: from, verbose: true });
    const match = moves.find((m) => m.to === to);
    if (!match) return false;

    if (match.promotion) {
      setPendingPromotion({ from, to, color: match.color });
      setSelectedSquare(null);
      return true;
    }

    setSelectedSquare(null);
    onMove?.({ from, to });
    return true;
  };

  const squareFromClientPoint = (clientX: number, clientY: number): Square | null => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;
    if (relX < 0 || relY < 0 || relX > rect.width || relY > rect.height) return null;

    const col = Math.min(7, Math.max(0, Math.floor((relX / rect.width) * 8)));
    const row = Math.min(7, Math.max(0, Math.floor((relY / rect.height) * 8)));
    const file = orientation === 'w' ? FILES[col] : FILES[7 - col];
    const rank = orientation === 'w' ? RANKS[row] : RANKS[7 - row];
    return `${file}${rank}` as Square;
  };

  const handleSquarePointerDown = (sq: Square, e: React.PointerEvent) => {
    if (!interactive) return;

    // Clicking with a selected piece on a target square (move or premove)
    if (selectedSquare && selectedSquare !== sq) {
      if (isMyRealTurn && legalTargets.has(sq)) {
        e.preventDefault();
        tryCommitMove(selectedSquare, sq);
        return;
      }
      if (!isMyRealTurn && canPremove) {
        e.preventDefault();
        tryCommitMove(selectedSquare, sq);
        return;
      }
    }

    const piece = chess.get(sq);
    if (piece && canInteractWithPiece(piece.color)) {
      e.preventDefault();
      haptics.light();
      if (premove) onPremoveChange?.(null);
      setSelectedSquare(sq);
      const rect = boardRef.current?.getBoundingClientRect();
      if (rect) {
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
        setDragging({
          from: sq,
          piece: { type: piece.type as PieceType, color: piece.color },
          x: e.clientX - rect.left,
          y: e.clientY - rect.top,
          moved: false,
          isPremoveDrag: !isMyRealTurn,
        });
      }
    } else {
      setSelectedSquare(null);
      if (premove) onPremoveChange?.(null);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return;
    setDragging((prev) =>
      prev
        ? {
            ...prev,
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
            moved: true,
          }
        : null
    );
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    if (!dragging) return;
    const targetSq = squareFromClientPoint(e.clientX, e.clientY);
    const fromSq = dragging.from;
    const wasMoved = dragging.moved;
    setDragging(null);

    if (targetSq && targetSq !== fromSq && wasMoved) {
      const ok = tryCommitMove(fromSq, targetSq);
      if (!ok) {
        haptics.error();
      }
    }
  };

  const displayRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();
  const displayFiles = orientation === 'w' ? FILES : [...FILES].reverse();

  return (
    <div
      className={`relative mx-auto aspect-square w-full select-none touch-none ${
        compact ? '' : 'max-w-[440px]'
      }`}
    >
      <div
        ref={boardRef}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className={`relative grid h-full w-full grid-cols-8 grid-rows-8 overflow-hidden ${
          compact ? 'rounded-xl' : 'rounded-2xl shadow-[0_8px_28px_rgba(10,10,13,0.12)]'
        }`}
        style={{ border: `1px solid ${theme.border}` }}
      >
        {displayRanks.map((rank, rIdx) =>
          displayFiles.map((file, fIdx) => {
            const sq = `${file}${rank}` as Square;
            const isLight = (FILES.indexOf(file) + RANKS.indexOf(rank)) % 2 === 0;
            const isLastMove = lastMove?.from === sq || lastMove?.to === sq;
            const isPremoveSq = premove?.from === sq || premove?.to === sq;
            const isSelected = selectedSquare === sq;
            const isLegal = legalTargets.has(sq);
            const isCaptureTarget = legalTargets.get(sq) === true;
            const isKingCheck = kingInCheckSquare === sq;
            const piece = chess.get(sq);
            const isBeingDragged = dragging?.from === sq && dragging.moved;
            const shouldSlide = slideDelta?.to === sq && !compact;

            const bg = isLastMove
              ? isLight
                ? theme.lastMoveLight
                : theme.lastMoveDark
              : isLight
                ? theme.light
                : theme.dark;

            return (
              <div
                key={sq}
                onPointerDown={(e) => handleSquarePointerDown(sq, e)}
                className="relative flex items-center justify-center"
                style={{ backgroundColor: bg }}
              >
                {isSelected && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundColor: theme.selected }}
                  />
                )}

                {isPremoveSq && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{ backgroundColor: theme.premove }}
                  />
                )}

                {isKingCheck && (
                  <div
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(251,113,133,0.85) 0%, rgba(225,29,72,0.35) 62%, transparent 100%)',
                    }}
                  />
                )}

                {!compact && fIdx === 0 && (
                  <span
                    className="pointer-events-none absolute top-[2px] left-[3px] z-0 font-mono-tabular text-[8.5px] leading-none font-semibold"
                    style={{ color: isLight ? theme.coordLight : theme.coordDark }}
                  >
                    {rank}
                  </span>
                )}
                {!compact && rIdx === 7 && (
                  <span
                    className="pointer-events-none absolute right-[3px] bottom-[2px] z-0 font-mono-tabular text-[8.5px] leading-none font-semibold"
                    style={{ color: isLight ? theme.coordLight : theme.coordDark }}
                  >
                    {file}
                  </span>
                )}

                {isLegal && !isCaptureTarget && (
                  <div className="pointer-events-none z-10 h-[26%] w-[26%] rounded-full bg-black/20" />
                )}
                {isLegal && isCaptureTarget && (
                  <div className="pointer-events-none absolute inset-[6%] z-10 rounded-full border-[3px] border-black/25" />
                )}

                {piece && !isBeingDragged && (
                  <div
                    key={shouldSlide ? `${sq}-${lastMove?.from}-${fen}` : `${sq}-${piece.color}${piece.type}`}
                    style={
                      shouldSlide && slideDelta
                        ? ({
                            '--slide-x': `${slideDelta.dxPercent}%`,
                            '--slide-y': `${slideDelta.dyPercent}%`,
                          } as React.CSSProperties)
                        : undefined
                    }
                    className={`relative z-10 h-[86%] w-[86%] ${shouldSlide ? 'gm-piece-slide' : ''}`}
                  >
                    <ChessPieceSVG
                      type={piece.type as PieceType}
                      color={piece.color}
                      skin={pieceSkin}
                      className="h-full w-full"
                    />
                  </div>
                )}
              </div>
            );
          })
        )}

        {arrows.length > 0 && (
          <svg
            viewBox="0 0 100 100"
            className="pointer-events-none absolute inset-0 z-20 h-full w-full"
          >
            <defs>
              <marker
                id="gm-arrow-head"
                markerWidth="4"
                markerHeight="4"
                refX="2.4"
                refY="2"
                orient="auto"
              >
                <path d="M0,0.4 L3.6,2 L0,3.6 Z" fill="#38BDF8" />
              </marker>
            </defs>
            {arrows.map((arrow, idx) => {
              const p1 = squareToCoords(arrow.from, orientation);
              const p2 = squareToCoords(arrow.to, orientation);
              return (
                <line
                  key={`${arrow.from}-${arrow.to}-${idx}`}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke={arrow.color || '#38BDF8'}
                  strokeWidth="1.9"
                  strokeOpacity="0.88"
                  strokeLinecap="round"
                  markerEnd="url(#gm-arrow-head)"
                />
              );
            })}
          </svg>
        )}

        {dragging && dragging.moved && (
          <div
            className="pointer-events-none absolute z-30 h-[15%] w-[15%] -translate-x-1/2 -translate-y-[68%]"
            style={{ left: dragging.x, top: dragging.y }}
          >
            <ChessPieceSVG
              type={dragging.piece.type}
              color={dragging.piece.color}
              skin={pieceSkin}
              className="h-full w-full scale-110"
            />
          </div>
        )}
      </div>

      {/* Pawn Promotion Picker */}
      <AnimatePresence>
        {pendingPromotion && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, pointerEvents: 'none' }}
            transition={{ duration: 0.16, ease: [0.23, 1, 0.32, 1] }}
            className="absolute inset-0 z-40 flex items-center justify-center rounded-2xl bg-black/55"
            onClick={() => setPendingPromotion(null)}
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ type: 'spring', bounce: 0, duration: 0.26 }}
              onClick={(e) => e.stopPropagation()}
              className="surface-elevated flex gap-2 rounded-2xl p-3 shadow-2xl"
            >
              {(['q', 'r', 'b', 'n'] as PieceType[]).map((promo) => (
                <button
                  key={promo}
                  type="button"
                  onClick={() => {
                    haptics.medium();
                    onMove?.({
                      from: pendingPromotion.from,
                      to: pendingPromotion.to,
                      promotion: promo,
                    });
                    setPendingPromotion(null);
                  }}
                  className="pressable flex h-14 w-14 items-center justify-center rounded-xl bg-[#F5F5F7]"
                >
                  <ChessPieceSVG
                    type={promo}
                    color={pendingPromotion.color}
                    skin={pieceSkin}
                    className="h-11 w-11"
                  />
                </button>
              ))}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
