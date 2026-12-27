import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Chess } from 'chess.js';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowUUpLeft,
  ArrowsDownUp,
  CaretLeft,
  CaretRight,
  ChatCircleDots,
  Copy,
  CrownSimple,
  DownloadSimple,
  Flag,
  Handshake,
  ShareNetwork,
  ShieldCheck,
  Sparkle,
} from '@phosphor-icons/react';
import {
  t,
  type BotProfile,
  type GameStateDTO,
  type Language,
  type MoveRecord,
  type PieceColor,
  type QuickReactionId,
  type UserProfile,
} from '@grandmaster/shared';
import { toast } from 'sonner';
import { ChessBoard, type BoardArrow } from '../components/chess/ChessBoard';
import { CapturedStrip } from '../components/chess/CapturedStrip';
import { ChessPieceSVG } from '../components/chess/ChessPieces';
import { ScoreKeeper } from '../components/kinetic/ScoreKeeper';
import { LiveOrb } from '../components/kinetic/LiveOrb';
import { GlyphRevealText } from '../components/kinetic/GlyphRevealText';
import { VictoryParticles } from '../components/kinetic/VictoryParticles';
import { TactileButton } from '../components/ui/TactileButton';
import { SmoothBanner } from '../components/ui/ViewTransition';
import { CrystalIcon } from '../components/icons/BrandIcons';
import { findBestMoveAsync } from '../lib/chessEngine';
import { api, getSocket } from '../lib/api';
import { chessSounds } from '../lib/sound';
import { canShareToTelegramStory, haptics, shareCardToTelegramStory } from '../lib/telegram';
import { generateVictoryCardDataUrl } from '../lib/victoryCard';

const REACTIONS: Record<QuickReactionId, Record<Language, string>> = {
  gl: { ru: 'Удачи!', en: 'Good luck!' },
  nice: { ru: 'Отличный ход', en: 'Nice move' },
  think: { ru: 'Сложно...', en: 'Tough spot...' },
  wow: { ru: 'Вот это удар!', en: 'What a tactic!' },
  gg: { ru: 'Хорошая партия', en: 'Good game' },
};

function formatClock(ms: number, isDaily: boolean): string {
  const safe = Math.max(0, ms);
  if (isDaily) {
    const hours = Math.floor(safe / 3_600_000);
    const mins = Math.floor((safe % 3_600_000) / 60_000);
    return `${hours}h ${String(mins).padStart(2, '0')}m`;
  }
  const totalSec = Math.ceil(safe / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (safe < 20_000) {
    const tenths = Math.floor((safe % 1000) / 100);
    return `${mins}:${String(secs).padStart(2, '0')}.${tenths}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

interface PlayScreenProps {
  user: UserProfile;
  lang: Language;
  liveGame: GameStateDTO | null;
  botSession: { bot: BotProfile; playerColor: PieceColor; hintsEnabled: boolean } | null;
  onExit: () => void;
  onGameUpdated: (game: GameStateDTO) => void;
  onRefreshUser: () => void;
  onLaunchAnalysis: (moves: MoveRecord[], orientation: PieceColor) => void;
}

export function PlayScreen({
  user,
  lang,
  liveGame,
  botSession,
  onExit,
  onGameUpdated,
  onRefreshUser,
  onLaunchAnalysis,
}: PlayScreenProps) {
  const isBotMode = Boolean(botSession && !liveGame);

  const [botChess] = useState(() => new Chess());
  const [botFen, setBotFen] = useState(botChess.fen());
  const [botMoves, setBotMoves] = useState<MoveRecord[]>([]);
  const [botFinished, setBotFinished] = useState<{ outcome: 'win' | 'loss' | 'draw'; reason: string } | null>(
    null
  );
  const [botThinking, setBotThinking] = useState(false);
  const [hintArrow, setHintArrow] = useState<BoardArrow[]>([]);
  const [hintText, setHintText] = useState('');

  const [flipped, setFlipped] = useState(false);
  const [premove, setPremove] = useState<{ from: string; to: string } | null>(null);
  const [reviewPly, setReviewPly] = useState<number | null>(null);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [activeReaction, setActiveReaction] = useState<{ fromUserId: string; text: string } | null>(null);
  const [holdingResign, setHoldingResign] = useState(false);
  const resignTimerRef = useRef<number | null>(null);

  const [displayWhiteMs, setDisplayWhiteMs] = useState(liveGame?.whiteTimeMs ?? 180_000);
  const [displayBlackMs, setDisplayBlackMs] = useState(liveGame?.blackTimeMs ?? 180_000);
  const [cardPreviewUrl, setCardPreviewUrl] = useState<string | null>(null);
  const [sharingStory, setSharingStory] = useState(false);
  const [showVictoryBurst, setShowVictoryBurst] = useState(false);
  const prevMoveCountRef = useRef(0);

  const myColor: PieceColor = isBotMode
    ? botSession!.playerColor
    : liveGame?.black?.id === user.id
      ? 'b'
      : 'w';

  const boardOrientation: PieceColor = flipped ? (myColor === 'w' ? 'b' : 'w') : myColor;

  useEffect(() => {
    if (!liveGame) return;
    const socket = getSocket();
    socket.emit('game:join_room', { gameId: liveGame.id });

    const onState = (next: GameStateDTO) => {
      if (next.id !== liveGame.id) return;
      onGameUpdated(next);
      setReviewPly(null);

      if (next.moves.length > prevMoveCountRef.current) {
        const last = next.moves[next.moves.length - 1];
        if (last.san.includes('#')) {
          chessSounds.victory();
          haptics.success();
        } else if (last.san.includes('+')) {
          chessSounds.check();
          haptics.medium();
        } else if (last.san.includes('x')) {
          chessSounds.capture();
          haptics.medium();
        } else {
          chessSounds.move();
          haptics.light();
        }
      }
      prevMoveCountRef.current = next.moves.length;

      if (next.status === 'finished') {
        setPremove(null);
        onRefreshUser();
        if (next.winnerId === user.id) {
          setShowVictoryBurst(true);
          chessSounds.victory();
          haptics.success();
        }
      }
    };

    const onRematchCreated = (nextGame: GameStateDTO) => {
      toast.success(lang === 'ru' ? 'Реванш начался!' : 'Rematch started!');
      setShowVictoryBurst(false);
      onGameUpdated(nextGame);
    };

    const onRematchOffered = ({ byUserId }: { byUserId: string }) => {
      if (byUserId !== user.id) {
        toast.info(lang === 'ru' ? 'Соперник предлагает реванш' : 'Opponent offered a rematch');
      }
    };

    const onReaction = (payload: {
      gameId: string;
      fromUserId: string;
      reactionId: QuickReactionId;
    }) => {
      if (payload.gameId !== liveGame.id) return;
      const label = REACTIONS[payload.reactionId]?.[lang];
      if (!label) return;
      setActiveReaction({ fromUserId: payload.fromUserId, text: label });
      window.setTimeout(() => setActiveReaction(null), 2600);
    };

    socket.on('game:state', onState);
    socket.on('game:rematch_created', onRematchCreated);
    socket.on('game:rematch_offered', onRematchOffered);
    socket.on('game:reaction', onReaction);

    return () => {
      socket.emit('game:leave_room', { gameId: liveGame.id });
      socket.off('game:state', onState);
      socket.off('game:rematch_created', onRematchCreated);
      socket.off('game:rematch_offered', onRematchOffered);
      socket.off('game:reaction', onReaction);
    };
  }, [liveGame?.id, user.id, lang]);

  useEffect(() => {
    if (!premove) return;
    if (isBotMode && botSession && !botFinished && botChess.turn() === myColor) {
      const pm = premove;
      setPremove(null);
      handlePlayerMove({ from: pm.from, to: pm.to, promotion: 'q' });
    } else if (!isBotMode && liveGame && liveGame.status === 'active' && liveGame.turn === myColor) {
      const pm = premove;
      setPremove(null);
      handlePlayerMove({ from: pm.from, to: pm.to, promotion: 'q' });
    }
  }, [liveGame?.turn, liveGame?.fen, botFen, premove]);

  useEffect(() => {
    if (!liveGame) return;
    setDisplayWhiteMs(liveGame.whiteTimeMs);
    setDisplayBlackMs(liveGame.blackTimeMs);
    if (liveGame.status !== 'active' || liveGame.moves.length < 2) return;

    const syncedAt = Date.now();
    const interval = window.setInterval(() => {
      const elapsed = Date.now() - syncedAt;
      if (liveGame.turn === 'w') setDisplayWhiteMs(Math.max(0, liveGame.whiteTimeMs - elapsed));
      else setDisplayBlackMs(Math.max(0, liveGame.blackTimeMs - elapsed));
    }, 100);
    return () => clearInterval(interval);
  }, [liveGame?.whiteTimeMs, liveGame?.blackTimeMs, liveGame?.turn, liveGame?.status, liveGame?.moves.length]);

  useEffect(() => {
    if (!isBotMode || !botSession || botFinished) return;
    if (botChess.turn() === botSession.playerColor) return;

    let cancelled = false;
    setBotThinking(true);
    const started = Date.now();
    const minDelay = botSession.bot.thinkMs[0];

    findBestMoveAsync(
      botChess.fen(),
      botSession.bot.depth,
      botSession.bot.skillLevel,
      botSession.bot.elo
    ).then((best) => {
      if (cancelled) return;
      const wait = Math.max(0, minDelay - (Date.now() - started));
      window.setTimeout(() => {
        if (cancelled) return;
        if (best.move) {
          const applied = botChess.move({
            from: best.move.from,
            to: best.move.to,
            promotion: best.move.promotion as 'q' | 'r' | 'b' | 'n' | undefined,
          });
          if (applied) {
            const rec: MoveRecord = {
              san: applied.san,
              uci: `${applied.from}${applied.to}${applied.promotion ?? ''}`,
              fen: botChess.fen(),
              color: applied.color,
              timestamp: Date.now(),
              whiteTimeMs: 600_000,
              blackTimeMs: 600_000,
            };
            const nextMoves = [...botMoves, rec];
            setBotMoves(nextMoves);
            setBotFen(botChess.fen());
            setHintArrow([]);

            if (applied.san.includes('+')) chessSounds.check();
            else if (applied.captured) chessSounds.capture();
            else chessSounds.move();

            checkBotGameOver(nextMoves);
          }
        }
        setBotThinking(false);
      }, wait);
    });

    return () => {
      cancelled = true;
    };
  }, [botFen, isBotMode, botSession, botFinished]);

  const checkBotGameOver = (movesList: MoveRecord[]) => {
    if (!botSession || !botChess.isGameOver()) return;
    let outcome: 'win' | 'loss' | 'draw' = 'draw';
    let reason = 'draw';
    if (botChess.isCheckmate()) {
      const winnerColor = botChess.turn() === 'w' ? 'b' : 'w';
      outcome = winnerColor === botSession.playerColor ? 'win' : 'loss';
      reason = 'checkmate';
      if (outcome === 'win') {
        setShowVictoryBurst(true);
        chessSounds.victory();
        haptics.success();
      }
    } else if (botChess.isStalemate()) {
      reason = 'stalemate';
    }
    setBotFinished({ outcome, reason });
    void api.saveBotResult({
      botName: botSession.bot.name,
      botElo: botSession.bot.elo,
      playerColor: botSession.playerColor,
      fen: botChess.fen(),
      pgn: botChess.pgn(),
      moves: movesList,
      outcome,
      endReason: reason,
    });
  };

  const handlePlayerMove = ({ from, to, promotion }: { from: string; to: string; promotion?: string }) => {
    setReviewPly(null);
    if (isBotMode && botSession) {
      if (botFinished || botThinking || botChess.turn() !== botSession.playerColor) return;
      const applied = botChess.move({
        from,
        to,
        promotion: (promotion as 'q' | 'r' | 'b' | 'n' | undefined) ?? 'q',
      });
      if (!applied) {
        chessSounds.illegal();
        haptics.error();
        return;
      }
      const rec: MoveRecord = {
        san: applied.san,
        uci: `${applied.from}${applied.to}${applied.promotion ?? ''}`,
        fen: botChess.fen(),
        color: applied.color,
        timestamp: Date.now(),
        whiteTimeMs: 600_000,
        blackTimeMs: 600_000,
      };
      const nextMoves = [...botMoves, rec];
      setBotMoves(nextMoves);
      setBotFen(botChess.fen());
      setHintArrow([]);
      setHintText('');

      if (applied.san.includes('+')) chessSounds.check();
      else if (applied.captured) chessSounds.capture();
      else chessSounds.move();

      checkBotGameOver(nextMoves);
      return;
    }

    if (!liveGame || liveGame.status !== 'active') return;
    getSocket().emit('game:move', { gameId: liveGame.id, from, to, promotion }, (res: { ok: boolean }) => {
      if (!res?.ok) {
        chessSounds.illegal();
        haptics.error();
      }
    });
  };

  const handleBotTakeback = () => {
    if (!isBotMode || botFinished || botThinking || botMoves.length < 2) return;
    botChess.undo();
    botChess.undo();
    setBotMoves((prev) => prev.slice(0, -2));
    setBotFen(botChess.fen());
    setHintArrow([]);
    haptics.light();
  };

  const startHoldResign = () => {
    setHoldingResign(true);
    haptics.warning();
    resignTimerRef.current = window.setTimeout(() => {
      setHoldingResign(false);
      if (isBotMode) setBotFinished({ outcome: 'loss', reason: 'resign' });
      else if (liveGame) getSocket().emit('game:resign', { gameId: liveGame.id });
    }, 1100);
  };

  const cancelHoldResign = () => {
    setHoldingResign(false);
    if (resignTimerRef.current) {
      clearTimeout(resignTimerRef.current);
      resignTimerRef.current = null;
    }
  };

  const currentMoves = isBotMode ? botMoves : liveGame?.moves || [];
  const liveFen = isBotMode ? botFen : liveGame?.fen || new Chess().fen();
  const isReviewingPast = reviewPly !== null && reviewPly < currentMoves.length;
  const displayedFen =
    reviewPly === null
      ? liveFen
      : reviewPly === 0
        ? new Chess().fen()
        : currentMoves[reviewPly - 1]?.fen || liveFen;

  const lastMoveObj = useMemo(() => {
    const idx = reviewPly === null ? currentMoves.length - 1 : reviewPly - 1;
    const rec = idx >= 0 ? currentMoves[idx] : null;
    return rec ? { from: rec.uci.slice(0, 2), to: rec.uci.slice(2, 4) } : null;
  }, [currentMoves, reviewPly]);

  const topColor: PieceColor = boardOrientation === 'w' ? 'b' : 'w';
  const bottomColor: PieceColor = boardOrientation;

  const getPlayerBarData = (color: PieceColor) => {
    if (isBotMode && botSession) {
      if (color === botSession.playerColor) {
        return {
          id: user.id,
          name: user.firstName,
          elo: user.eloRapid,
          isPro: user.isPro,
          frame: user.equippedFrame,
          pieceIcon: null,
        };
      }
      return {
        id: botSession.bot.id,
        name: botSession.bot.name,
        elo: botSession.bot.elo,
        isPro: false,
        frame: 'frame_none',
        pieceIcon: botSession.bot.pieceType,
      };
    }
    const p = color === 'w' ? liveGame?.white : liveGame?.black;
    return {
      id: p?.id || color,
      name: p?.firstName || (lang === 'ru' ? 'Ожидание...' : 'Waiting...'),
      elo: p?.elo ?? 1200,
      isPro: Boolean(p?.isPro),
      frame: p?.equippedFrame || 'frame_none',
      pieceIcon: null,
    };
  };

  const topPlayer = getPlayerBarData(topColor);
  const bottomPlayer = getPlayerBarData(bottomColor);
  const isGameFinished = isBotMode ? Boolean(botFinished) : liveGame?.status === 'finished';
  const isMyTurn = isBotMode
    ? !botFinished && botChess.turn() === myColor
    : liveGame?.status === 'active' && liveGame.turn === myColor;

  const handleRequestBotHint = async () => {
    if (!isBotMode || !botSession?.hintsEnabled || botFinished) return;
    haptics.light();
    const res = await findBestMoveAsync(botChess.fen(), 2, 20);
    if (res.move) {
      setHintArrow([{ from: res.move.from, to: res.move.to, color: '#0066FF' }]);
      setHintText(
        lang === 'ru'
          ? `Рекомендую ${res.move.san} (${res.evalCp >= 0 ? '+' : ''}${(res.evalCp / 100).toFixed(1)})`
          : `Try ${res.move.san} (${res.evalCp >= 0 ? '+' : ''}${(res.evalCp / 100).toFixed(1)})`
      );
    }
  };

  return (
    <div className="flex flex-col gap-2.5 pb-10">
      <VictoryParticles active={showVictoryBurst} effectId={user.equippedEffect} />

      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            haptics.light();
            onExit();
          }}
          className="btn-tactile btn-tactile-secondary flex h-9 w-9 items-center justify-center rounded-full text-[#0A0A0D]"
        >
          <ArrowLeft className="h-4 w-4" weight="bold" />
        </button>

        {liveGame && liveGame.stakeCrystals > 0 ? (
          <div className="surface-pill flex items-center gap-1.5 rounded-full px-3.5 py-1.5">
            <CrystalIcon className="h-4 w-4 text-[#0066FF]" />
            <ScoreKeeper value={liveGame.potCrystals} size="sm" accent="crystal" />
          </div>
        ) : (
          <span className="font-mono-tabular text-xs font-bold text-[#686D78] uppercase">
            {isBotMode ? `AI • ${botSession!.bot.name}` : liveGame?.category}
          </span>
        )}

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Flip board"
            onClick={() => {
              haptics.select();
              setFlipped((f) => !f);
            }}
            className="btn-tactile btn-tactile-secondary flex h-9 w-9 items-center justify-center rounded-full text-[#686D78]"
          >
            <ArrowsDownUp className="h-4 w-4" weight="duotone" />
          </button>
          <button
            type="button"
            aria-label="Copy PGN"
            onClick={() => {
              const pgn = isBotMode ? botChess.pgn() : liveGame?.pgn || '';
              navigator.clipboard?.writeText(pgn || liveFen);
              haptics.light();
              toast.success('PGN / FEN скопирован');
            }}
            className="btn-tactile btn-tactile-secondary flex h-9 w-9 items-center justify-center rounded-full text-[#686D78]"
          >
            <Copy className="h-4 w-4" weight="duotone" />
          </button>
        </div>
      </div>

      {/* Top Player Bar */}
      <div className="surface-card relative flex items-center justify-between rounded-2xl px-3 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#F5F5F7] text-sm font-bold text-[#0A0A0D] ${topPlayer.frame.replace('_', '-')}`}
          >
            {topPlayer.pieceIcon ? (
              <ChessPieceSVG type={topPlayer.pieceIcon} color="b" className="h-5 w-5" />
            ) : (
              topPlayer.name[0]
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-bold text-[#0A0A0D]">{topPlayer.name}</span>
              {topPlayer.isPro && <CrownSimple className="h-3.5 w-3.5 shrink-0 text-[#0A0A0D]" weight="fill" />}
              <span className="font-mono-tabular text-[11px] text-[#686D78]">{topPlayer.elo}</span>
            </div>
            <CapturedStrip fen={displayedFen} playerColor={topColor} pieceSkin={user.equippedPieces} />
          </div>
        </div>

        {!isBotMode && liveGame && (
          <div
            className={`rounded-xl px-3 py-1.5 font-mono-tabular text-base font-bold transition-colors duration-200 ${
              liveGame.turn === topColor && liveGame.status === 'active'
                ? 'bg-[#0A0A0D] text-white'
                : 'bg-[#F5F5F7] text-[#686D78]'
            }`}
          >
            {formatClock(topColor === 'w' ? displayWhiteMs : displayBlackMs, liveGame.category === 'daily')}
          </div>
        )}

        <AnimatePresence>
          {activeReaction && activeReaction.fromUserId === topPlayer.id && (
            <motion.div
              initial={{ opacity: 0, y: 6, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 4, scale: 0.94 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              className="absolute -bottom-7 left-12 z-30 rounded-full bg-[#0A0A0D] px-3 py-1 text-[11px] font-semibold text-white shadow-lg"
            >
              {activeReaction.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <SmoothBanner
        show={Boolean(
          liveGame && Object.keys(liveGame.disconnectDeadline).length > 0 && liveGame.status === 'active'
        )}
      >
        <div className="flex items-center justify-center gap-2 rounded-xl bg-amber-500/12 px-3 py-1.5 text-xs font-semibold text-amber-700">
          <ShieldCheck className="h-4 w-4" weight="duotone" />
          {t(lang, 'reconnecting')} (60s)
        </div>
      </SmoothBanner>

      <ChessBoard
        fen={displayedFen}
        orientation={boardOrientation}
        interactive={!isGameFinished && !isReviewingPast && (isBotMode || liveGame?.status === 'active')}
        allowedColor={myColor}
        canPremove={!isGameFinished && !isReviewingPast && (isBotMode || liveGame?.status === 'active')}
        premove={premove}
        onPremoveChange={setPremove}
        boardTheme={user.equippedBoard}
        pieceSkin={user.equippedPieces}
        lastMove={lastMoveObj}
        arrows={hintArrow}
        onMove={handlePlayerMove}
      />

      {/* Bottom Player Bar */}
      <div className="surface-card relative flex items-center justify-between rounded-2xl px-3 py-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0A0A0D] text-sm font-bold text-white ${bottomPlayer.frame.replace('_', '-')}`}
          >
            {bottomPlayer.pieceIcon ? (
              <ChessPieceSVG type={bottomPlayer.pieceIcon} color="w" className="h-5 w-5" />
            ) : (
              bottomPlayer.name[0]
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate text-sm font-bold text-[#0A0A0D]">{bottomPlayer.name}</span>
              {bottomPlayer.isPro && (
                <CrownSimple className="h-3.5 w-3.5 shrink-0 text-[#0A0A0D]" weight="fill" />
              )}
              <span className="font-mono-tabular text-[11px] text-[#686D78]">{bottomPlayer.elo}</span>
            </div>
            <CapturedStrip fen={displayedFen} playerColor={bottomColor} pieceSkin={user.equippedPieces} />
          </div>
        </div>

        {!isBotMode && liveGame && (
          <div
            className={`rounded-xl px-3 py-1.5 font-mono-tabular text-base font-bold transition-colors duration-200 ${
              liveGame.turn === bottomColor && liveGame.status === 'active'
                ? (bottomColor === 'w' ? displayWhiteMs : displayBlackMs) < 20_000
                  ? 'bg-[#F43F5E] text-white'
                  : 'bg-[#0066FF] text-white'
                : 'bg-[#F5F5F7] text-[#686D78]'
            }`}
          >
            {formatClock(bottomColor === 'w' ? displayWhiteMs : displayBlackMs, liveGame.category === 'daily')}
          </div>
        )}

        <AnimatePresence>
          {activeReaction && activeReaction.fromUserId === bottomPlayer.id && (
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.94 }}
              transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
              className="absolute -top-7 left-12 z-30 rounded-full bg-[#0066FF] px-3 py-1 text-[11px] font-semibold text-white shadow-lg"
            >
              {activeReaction.text}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Move Scrubber */}
      {currentMoves.length > 0 && (
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            aria-label="Previous move"
            onClick={() => {
              haptics.select();
              setReviewPly((prev) => Math.max(0, (prev ?? currentMoves.length) - 1));
            }}
            className="pressable surface-card flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#686D78]"
          >
            <CaretLeft className="h-4 w-4" weight="bold" />
          </button>
          <div className="no-scrollbar flex flex-1 gap-1 overflow-x-auto py-0.5">
            {currentMoves.map((m, idx) => {
              const active = (reviewPly ?? currentMoves.length) === idx + 1;
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    haptics.select();
                    setReviewPly(idx + 1 === currentMoves.length ? null : idx + 1);
                  }}
                  className={`shrink-0 rounded-lg px-2 py-1 font-mono-tabular text-[11px] font-semibold transition-colors duration-150 ${
                    active
                      ? 'bg-[#0A0A0D] text-white'
                      : 'border border-black/[0.06] bg-white text-[#686D78]'
                  }`}
                >
                  {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                  {m.san}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            aria-label="Next move"
            onClick={() => {
              haptics.select();
              setReviewPly((prev) => {
                if (prev === null || prev + 1 >= currentMoves.length) return null;
                return prev + 1;
              });
            }}
            className="pressable surface-card flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-[#686D78]"
          >
            <CaretRight className="h-4 w-4" weight="bold" />
          </button>
        </div>
      )}

      <SmoothBanner
        show={Boolean(
          liveGame && liveGame.drawOfferBy && liveGame.drawOfferBy !== user.id && liveGame.status === 'active'
        )}
      >
        {liveGame && (
          <div className="surface-elevated flex items-center justify-between rounded-2xl border-[#0066FF]/30 p-3">
            <span className="text-xs font-bold text-[#0A0A0D]">
              {lang === 'ru' ? 'Предложена ничья (100% возврат)' : 'Draw offered (100% refund)'}
            </span>
            <div className="flex gap-1.5">
              <TactileButton
                variant="accent"
                size="sm"
                onClick={() => getSocket().emit('game:respond_draw', { gameId: liveGame.id, accept: true })}
              >
                {t(lang, 'accept_draw')}
              </TactileButton>
              <TactileButton
                variant="secondary"
                size="sm"
                onClick={() => getSocket().emit('game:respond_draw', { gameId: liveGame.id, accept: false })}
              >
                {t(lang, 'decline')}
              </TactileButton>
            </div>
          </div>
        )}
      </SmoothBanner>

      {/* Bot Live Orb Coach */}
      {isBotMode && botSession?.hintsEnabled && !botFinished && (
        <div className="surface-card flex items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <LiveOrb mood={botThinking ? 'thinking' : hintText ? 'brilliant' : 'idle'} size={38} />
            <div className="min-w-0 flex-1 overflow-hidden text-xs font-medium text-[#0A0A0D]">
              {hintText ? (
                <GlyphRevealText text={hintText} />
              ) : (
                <span className="text-[#686D78]">
                  {isMyTurn
                    ? lang === 'ru'
                      ? 'Спроси Live Orb для идеи хода'
                      : 'Ask Live Orb for a candidate move'
                    : lang === 'ru'
                      ? `${botSession.bot.name} рассчитывает ответ...`
                      : `${botSession.bot.name} is calculating...`}
                </span>
              )}
            </div>
          </div>
          <TactileButton
            variant="subtle"
            size="sm"
            onClick={handleRequestBotHint}
            className="shrink-0"
          >
            {t(lang, 'orb_hint')}
          </TactileButton>
        </div>
      )}

      <SmoothBanner show={Boolean(reactionsOpen && !isBotMode && liveGame && !isGameFinished)}>
        {liveGame && (
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(REACTIONS) as QuickReactionId[]).map((rk) => (
              <button
                key={rk}
                type="button"
                onClick={() => {
                  haptics.light();
                  getSocket().emit('game:reaction', { gameId: liveGame.id, reactionId: rk });
                  setReactionsOpen(false);
                }}
                className="btn-tactile btn-tactile-secondary rounded-full px-3 py-1.5 text-xs font-semibold text-[#0A0A0D]"
              >
                {REACTIONS[rk][lang]}
              </button>
            ))}
          </div>
        )}
      </SmoothBanner>

      {!isGameFinished && (
        <div className="flex items-center gap-2">
          {!isBotMode && liveGame?.status === 'active' && (
            <>
              <button
                type="button"
                aria-label="Quick reactions"
                onClick={() => {
                  haptics.light();
                  setReactionsOpen((v) => !v);
                }}
                className={`btn-tactile flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl transition-colors ${
                  reactionsOpen ? 'btn-tactile-primary text-white' : 'btn-tactile-secondary text-[#686D78]'
                }`}
              >
                <ChatCircleDots className="h-5 w-5" weight="duotone" />
              </button>
              <TactileButton
                variant="secondary"
                size="md"
                icon={<Handshake className="h-4 w-4 text-[#0066FF]" weight="duotone" />}
                onClick={() => {
                  haptics.light();
                  getSocket().emit('game:offer_draw', { gameId: liveGame.id });
                  toast.info(lang === 'ru' ? 'Предложение ничьей отправлено' : 'Draw offer sent');
                }}
                className="flex-1"
              >
                {t(lang, 'offer_draw')}
              </TactileButton>
            </>
          )}

          {isBotMode && (
            <TactileButton
              variant="secondary"
              size="md"
              disabled={botMoves.length < 2 || botThinking}
              icon={<ArrowUUpLeft className="h-4 w-4 text-[#686D78]" weight="bold" />}
              onClick={handleBotTakeback}
              className="flex-1"
            >
              {lang === 'ru' ? 'Отменить ход' : 'Takeback'}
            </TactileButton>
          )}

          <button
            type="button"
            data-holding={holdingResign ? 'true' : 'false'}
            onPointerDown={startHoldResign}
            onPointerUp={cancelHoldResign}
            onPointerLeave={cancelHoldResign}
            onPointerCancel={cancelHoldResign}
            className="hold-confirm-trigger btn-tactile btn-tactile-danger relative flex min-h-[44px] flex-1 items-center justify-center gap-1.5 overflow-hidden rounded-[15px] py-2.5 text-xs font-bold text-[#E11D48]"
          >
            <span
              aria-hidden="true"
              className="hold-confirm-overlay pointer-events-none absolute inset-0 bg-[#F43F5E]/22"
            />
            <Flag className="relative z-10 h-4 w-4" weight="duotone" />
            <span className="relative z-10">
              {holdingResign
                ? lang === 'ru'
                  ? 'Удерживай...'
                  : 'Hold...'
                : lang === 'ru'
                  ? 'Сдаться (удерж.)'
                  : 'Hold to Resign'}
            </span>
          </button>
        </div>
      )}

      <AnimatePresence>
        {isGameFinished && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97, pointerEvents: 'none' }}
            transition={{ type: 'spring', bounce: 0, duration: 0.34 }}
            className="surface-elevated flex flex-col gap-4 rounded-3xl p-5"
          >
            <div className="text-center">
              <h3 className="font-display text-2xl font-bold text-[#0A0A0D]">
                <GlyphRevealText
                  text={
                    isBotMode
                      ? botFinished?.outcome === 'win'
                        ? t(lang, 'victory')
                        : botFinished?.outcome === 'draw'
                          ? t(lang, 'draw')
                          : t(lang, 'defeat')
                      : liveGame?.winnerId === null
                        ? t(lang, 'draw')
                        : liveGame?.winnerId === user.id
                          ? t(lang, 'victory')
                          : t(lang, 'defeat')
                  }
                />
              </h3>
              <p className="mt-1 font-mono-tabular text-[11px] font-semibold text-[#686D78] uppercase">
                {isBotMode ? botFinished?.reason : liveGame?.endReason}
              </p>
            </div>

            {liveGame && (
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-2xl bg-[#F5F5F7] p-3 text-center">
                  <span className="text-[11px] font-medium text-[#686D78]">{t(lang, 'elo_change')}</span>
                  <div className="mt-1 flex justify-center">
                    <ScoreKeeper
                      tiled
                      value={
                        (myColor === 'w' ? liveGame.whiteEloDelta : liveGame.blackEloDelta) >= 0
                          ? `+${myColor === 'w' ? liveGame.whiteEloDelta : liveGame.blackEloDelta}`
                          : `${myColor === 'w' ? liveGame.whiteEloDelta : liveGame.blackEloDelta}`
                      }
                      size="md"
                      accent={
                        (myColor === 'w' ? liveGame.whiteEloDelta : liveGame.blackEloDelta) >= 0
                          ? 'emerald'
                          : 'coral'
                      }
                    />
                  </div>
                </div>

                <div className="rounded-2xl bg-[#F5F5F7] p-3 text-center">
                  <span className="text-[11px] font-medium text-[#686D78]">{t(lang, 'pot_won')}</span>
                  <div className="mt-1 flex items-center justify-center gap-1">
                    <CrystalIcon className="h-4 w-4 text-[#0066FF]" />
                    <ScoreKeeper
                      tiled
                      value={
                        liveGame.stakeCrystals === 0
                          ? '0'
                          : liveGame.winnerId === user.id
                            ? `+${liveGame.winnerPayout}`
                            : liveGame.winnerId === null
                              ? `+${liveGame.stakeCrystals}`
                              : `-${liveGame.stakeCrystals}`
                      }
                      size="md"
                      accent={liveGame.winnerId === user.id ? 'crystal' : 'default'}
                    />
                  </div>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <TactileButton
                variant="accent"
                size="md"
                icon={<Sparkle className="h-4 w-4" weight="fill" />}
                onClick={() => {
                  haptics.medium();
                  onLaunchAnalysis(currentMoves, myColor);
                }}
              >
                {t(lang, 'analyze_game')}
              </TactileButton>

              {!isBotMode && liveGame ? (
                <TactileButton
                  variant="primary"
                  size="md"
                  icon={<ArrowCounterClockwise className="h-4 w-4" weight="bold" />}
                  onClick={() => {
                    haptics.medium();
                    getSocket().emit('game:rematch', { gameId: liveGame.id });
                    toast.info(lang === 'ru' ? 'Запрос на реванш отправлен' : 'Rematch requested');
                  }}
                >
                  {t(lang, 'rematch')}
                </TactileButton>
              ) : (
                <TactileButton variant="secondary" size="md" onClick={onExit}>
                  {t(lang, 'new_game')}
                </TactileButton>
              )}
            </div>

            {liveGame && (
              <TactileButton
                variant="secondary"
                size="md"
                fullWidth
                icon={<ShareNetwork className="h-4 w-4 text-[#0066FF]" weight="duotone" />}
                onClick={() => {
                  haptics.light();
                  setCardPreviewUrl(generateVictoryCardDataUrl(liveGame, user.id, lang));
                }}
              >
                {t(lang, 'share_card')}
              </TactileButton>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {cardPreviewUrl && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0, pointerEvents: 'none' }}
                transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
                onClick={() => setCardPreviewUrl(null)}
                className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label="GRANDMASTER Victory Card"
                  initial={{ scale: 0.95, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  exit={{ scale: 0.95, opacity: 0 }}
                  transition={{ type: 'spring', bounce: 0, duration: 0.3 }}
                  onClick={(e) => e.stopPropagation()}
                  className="surface-elevated flex w-full max-w-sm flex-col gap-3 rounded-3xl p-4"
                >
                  <img
                    src={cardPreviewUrl}
                    alt="GRANDMASTER Victory Card"
                    className="w-full rounded-2xl border border-black/10"
                  />
                  <div className="flex flex-col gap-2">
                    <TactileButton
                      variant="accent"
                      size="md"
                      fullWidth
                      loading={sharingStory}
                      icon={<ShareNetwork className="h-[18px] w-[18px]" weight="fill" />}
                      onClick={async () => {
                        if (!cardPreviewUrl) return;
                        setSharingStory(true);
                        haptics.medium();
                        try {
                          const storyText =
                            lang === 'ru'
                              ? 'Моя партия в GRANDMASTER Chess ♟'
                              : 'My match in GRANDMASTER Chess';
                          if (canShareToTelegramStory()) {
                            const uploaded = await api.uploadVictoryCard(cardPreviewUrl);
                            const mediaUrl = `${window.location.origin}${uploaded.path}`;
                            shareCardToTelegramStory(mediaUrl, storyText, uploaded.appUrl);
                          } else if (typeof navigator !== 'undefined' && 'share' in navigator) {
                            const blob = await (await fetch(cardPreviewUrl)).blob();
                            const file = new File([blob], 'grandmaster-match.png', {
                              type: 'image/png',
                            });
                            if (navigator.canShare?.({ files: [file] })) {
                              await navigator.share({ title: 'GRANDMASTER', text: storyText, files: [file] });
                            } else {
                              toast.info(
                                lang === 'ru'
                                  ? 'Шаринг в Stories доступен внутри Telegram — скачай PNG ниже'
                                  : 'Telegram Stories sharing works inside Telegram — download PNG below'
                              );
                            }
                          } else {
                            toast.info(
                              lang === 'ru'
                                ? 'Шаринг в Stories доступен внутри Telegram — скачай PNG ниже'
                                : 'Telegram Stories sharing works inside Telegram — download PNG below'
                            );
                          }
                        } catch {
                          // user dismissed share sheet
                        } finally {
                          setSharingStory(false);
                        }
                      }}
                    >
                      {lang === 'ru' ? 'Поделиться в Telegram Stories' : 'Share to Telegram Stories'}
                    </TactileButton>
                    <a
                      href={cardPreviewUrl}
                      download={`grandmaster-match-${liveGame?.id || 'card'}.png`}
                      className="btn-tactile btn-tactile-secondary flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[15px] py-2.5 text-xs font-bold text-[#0A0A0D]"
                    >
                      <DownloadSimple className="h-4 w-4" weight="bold" />
                      {lang === 'ru' ? 'Скачать PNG' : 'Save PNG'}
                    </a>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
