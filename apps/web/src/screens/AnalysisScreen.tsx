import { useEffect, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowLeft,
  CaretDoubleLeft,
  CaretDoubleRight,
  CaretLeft,
  CaretRight,
  GitBranch,
  Sparkle,
  Warning,
} from '@phosphor-icons/react';
import {
  t,
  type GameAnalysisSummary,
  type Language,
  type MoveClassification,
  type MoveRecord,
  type PieceColor,
  type UserProfile,
} from '@grandmaster/shared';
import { ChessBoard, type BoardArrow } from '../components/chess/ChessBoard';
import { EvalBar } from '../components/chess/EvalBar';
import { EvalGraph } from '../components/chess/EvalGraph';
import { LiveOrb, type OrbMood } from '../components/kinetic/LiveOrb';
import { GlyphRevealText } from '../components/kinetic/GlyphRevealText';
import { ScoreKeeper } from '../components/kinetic/ScoreKeeper';
import { ViewTransition } from '../components/ui/ViewTransition';
import { analyzeGameWithEngine, findBestMoveAsync } from '../lib/chessEngine';
import { chessSounds } from '../lib/sound';
import { haptics } from '../lib/telegram';

const CLASS_META: Record<MoveClassification, { color: string; symbol: string; mood: OrbMood }> = {
  brilliant: { color: '#0066FF', symbol: '!!', mood: 'brilliant' },
  great: { color: '#2563EB', symbol: '!', mood: 'good' },
  best: { color: '#059669', symbol: '✓', mood: 'good' },
  good: { color: '#686D78', symbol: '•', mood: 'idle' },
  book: { color: '#B45309', symbol: 'B', mood: 'idle' },
  inaccuracy: { color: '#D97706', symbol: '?!', mood: 'inaccuracy' },
  mistake: { color: '#EA580C', symbol: '?', mood: 'inaccuracy' },
  blunder: { color: '#E11D48', symbol: '??', mood: 'blunder' },
};

interface AnalysisScreenProps {
  user: UserProfile;
  lang: Language;
  moves: MoveRecord[];
  orientation: PieceColor;
  onExit: () => void;
}

export function AnalysisScreen({ user, lang, moves, orientation, onExit }: AnalysisScreenProps) {
  const [progress, setProgress] = useState(0);
  const [summary, setSummary] = useState<GameAnalysisSummary | null>(null);
  const [plyIdx, setPlyIdx] = useState(0);

  const [variationFen, setVariationFen] = useState<string | null>(null);
  const [variationEval, setVariationEval] = useState<{
    evalCp: number;
    mateIn: number | null;
    bestArrow: BoardArrow[];
    note: string;
  } | null>(null);
  const [variationThinking, setVariationThinking] = useState(false);

  useEffect(() => {
    let cancelled = false;
    analyzeGameWithEngine(moves, (pct) => {
      if (!cancelled) setProgress(pct);
    }).then((res) => {
      if (!cancelled) {
        setSummary(res);
        setPlyIdx(res.moves.length);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [moves]);

  const selectPly = (next: number) => {
    setVariationFen(null);
    setVariationEval(null);
    setPlyIdx(next);
  };

  const currentMove = summary && plyIdx > 0 ? summary.moves[plyIdx - 1] : null;
  const baseFen = currentMove ? currentMove.fenAfter : new Chess().fen();
  const activeFen = variationFen ?? baseFen;

  const evalCp = variationEval ? variationEval.evalCp : currentMove ? currentMove.evalAfterCp : 15;
  const mateIn = variationEval ? variationEval.mateIn : currentMove ? currentMove.mateIn : null;

  const arrows: BoardArrow[] = variationEval
    ? variationEval.bestArrow
    : currentMove?.bestMoveUci &&
        currentMove.classification !== 'best' &&
        currentMove.classification !== 'brilliant'
      ? [
          {
            from: currentMove.bestMoveUci.slice(0, 2),
            to: currentMove.bestMoveUci.slice(2, 4),
            color: '#0066FF',
          },
        ]
      : [];

  const lastMove =
    !variationFen && currentMove
      ? { from: currentMove.uci.slice(0, 2), to: currentMove.uci.slice(2, 4) }
      : null;

  const meta = currentMove ? CLASS_META[currentMove.classification] : null;

  const handleTryVariationMove = async ({
    from,
    to,
    promotion,
  }: {
    from: string;
    to: string;
    promotion?: string;
  }) => {
    const temp = new Chess(activeFen);
    const applied = temp.move({
      from,
      to,
      promotion: (promotion as 'q' | 'r' | 'b' | 'n' | undefined) ?? 'q',
    });
    if (!applied) return;
    chessSounds.move();
    haptics.light();
    const nextFen = temp.fen();
    setVariationFen(nextFen);
    setVariationThinking(true);

    const engine = await findBestMoveAsync(nextFen, 2, 20);
    setVariationThinking(false);
    setVariationEval({
      evalCp: engine.evalCp,
      mateIn: engine.mateIn,
      bestArrow: engine.move
        ? [{ from: engine.move.from, to: engine.move.to, color: '#0066FF' }]
        : [],
      note:
        lang === 'ru'
          ? `Вариант ${applied.san}: оценка ${engine.evalCp >= 0 ? '+' : ''}${(engine.evalCp / 100).toFixed(1)}${engine.move ? ` • ответ ${engine.move.san}` : ''}`
          : `Line ${applied.san}: eval ${engine.evalCp >= 0 ? '+' : ''}${(engine.evalCp / 100).toFixed(1)}${engine.move ? ` • reply ${engine.move.san}` : ''}`,
    });
  };

  const jumpToKeyMoment = (kind: 'blunder' | 'brilliant') => {
    if (!summary) return;
    const matchFn = (m: (typeof summary.moves)[number]) =>
      kind === 'blunder'
        ? m.classification === 'blunder' || m.classification === 'mistake'
        : m.classification === 'brilliant' || m.classification === 'best';
    const found =
      summary.moves.find((m) => matchFn(m) && m.ply > plyIdx) ?? summary.moves.find(matchFn);
    if (found) {
      haptics.select();
      selectPly(found.ply);
    }
  };

  return (
    <div className="flex flex-col gap-3 pb-16">
      <div className="flex items-center justify-between">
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

        <div className="text-center">
          <h1 className="font-display text-sm font-bold text-[#0A0A0D]">{t(lang, 'analysis_title')}</h1>
          {summary && (
            <p className="text-[11px] font-medium text-[#686D78]">
              {summary.openingName[lang]}
              {summary.engineName ? ` • ${summary.engineName}` : ''}
            </p>
          )}
        </div>

        <div className="w-9" />
      </div>

      <ViewTransition viewKey={summary ? 'ready' : 'loading'} direction={0}>
        {!summary ? (
          <div className="flex flex-col items-center gap-4 rounded-3xl bg-[#0A0A0D] p-8 text-center text-white shadow-xl">
            <LiveOrb mood="thinking" size={72} />
            <div>
              <GlyphRevealText
                text={t(lang, 'analyzing_position')}
                active
                showMound
                className="text-sm font-bold text-white"
              />
              <p className="mt-1 font-mono-tabular text-xs text-[#60A5FA]">{progress}%</p>
            </div>
            <div className="h-1 w-full max-w-xs overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-[#0066FF] transition-[width] duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 gap-2">
              <div className="surface-card flex items-center justify-between rounded-2xl px-3.5 py-2.5">
                <span className="text-xs font-medium text-[#686D78]">{lang === 'ru' ? 'Белые' : 'White'}</span>
                <ScoreKeeper value={summary.whiteAccuracy} suffix="%" size="sm" accent="emerald" />
              </div>
              <div className="surface-card flex items-center justify-between rounded-2xl px-3.5 py-2.5">
                <span className="text-xs font-medium text-[#686D78]">{lang === 'ru' ? 'Чёрные' : 'Black'}</span>
                <ScoreKeeper value={summary.blackAccuracy} suffix="%" size="sm" accent="crystal" />
              </div>
            </div>

            {summary.phaseAccuracy && (
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    [lang === 'ru' ? 'Дебют' : 'Opening', summary.phaseAccuracy.opening],
                    [lang === 'ru' ? 'Миттельшпиль' : 'Middlegame', summary.phaseAccuracy.middlegame],
                    [lang === 'ru' ? 'Эндшпиль' : 'Endgame', summary.phaseAccuracy.endgame],
                  ] as const
                ).map(([label, pct]) => (
                  <div
                    key={label}
                    className="surface-card flex flex-col items-center rounded-xl py-2 text-center"
                  >
                    <span className="text-[10px] font-medium text-[#686D78]">{label}</span>
                    <span className="mt-0.5 font-mono-tabular text-xs font-bold text-[#0A0A0D]">
                      {pct !== null ? `${pct}%` : '—'}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <EvalGraph moves={summary.moves} currentPly={plyIdx} onSelectPly={selectPly} />

            <div className="surface-card flex items-center gap-3 rounded-2xl p-3">
              <LiveOrb mood={variationThinking ? 'thinking' : meta?.mood || 'idle'} size={48} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="font-mono-tabular text-[11px] font-bold uppercase"
                    style={{ color: variationFen ? '#0066FF' : meta?.color || '#0A0A0D' }}
                  >
                    {variationFen
                      ? lang === 'ru'
                        ? 'Свой вариант'
                        : 'Custom Line'
                      : currentMove
                        ? `${t(lang, currentMove.classification)} ${meta?.symbol}`
                        : t(lang, 'opening')}
                  </span>
                  {variationFen && (
                    <button
                      type="button"
                      onClick={() => selectPly(plyIdx)}
                      className="pressable flex items-center gap-1 rounded-lg bg-[#0066FF]/10 px-2 py-0.5 text-[10px] font-bold text-[#0066FF]"
                    >
                      <GitBranch className="h-3 w-3" weight="bold" />
                      {lang === 'ru' ? 'К партии' : 'Back to game'}
                    </button>
                  )}
                </div>
                <p className="mt-0.5 flex min-h-[34px] items-center text-xs font-medium leading-[1.35] text-[#0A0A0D]">
                  <GlyphRevealText
                    text={
                      variationEval
                        ? variationEval.note
                        : currentMove
                          ? currentMove.orbMessage[lang]
                          : lang === 'ru'
                            ? 'Попробуй любой ход прямо на доске — Live Orb оценит твой вариант'
                            : 'Play any move directly on the board to explore live variations'
                    }
                  />
                </p>
              </div>
            </div>

            <div className="flex items-stretch gap-2">
              <div className="w-6 shrink-0 py-0.5">
                <EvalBar evalCp={evalCp} mateIn={mateIn} orientation={orientation} />
              </div>
              <div className="min-w-0 flex-1">
                <ChessBoard
                  fen={activeFen}
                  orientation={orientation}
                  interactive
                  allowedColor="both"
                  boardTheme={user.equippedBoard}
                  pieceSkin={user.equippedPieces}
                  lastMove={lastMove}
                  arrows={arrows}
                  onMove={handleTryVariationMove}
                />
              </div>
            </div>

            <div className="grid grid-cols-6 gap-1.5">
              <button
                type="button"
                aria-label="First move"
                onClick={() => {
                  haptics.select();
                  selectPly(0);
                }}
                className="btn-tactile btn-tactile-secondary flex items-center justify-center rounded-xl py-2.5 text-[#686D78]"
              >
                <CaretDoubleLeft className="h-4 w-4" weight="bold" />
              </button>
              <button
                type="button"
                aria-label="Previous move"
                onClick={() => {
                  haptics.select();
                  selectPly(Math.max(0, plyIdx - 1));
                }}
                className="btn-tactile btn-tactile-secondary flex items-center justify-center rounded-xl py-2.5 text-[#0A0A0D]"
              >
                <CaretLeft className="h-4 w-4" weight="bold" />
              </button>
              <button
                type="button"
                aria-label="Next move"
                onClick={() => {
                  haptics.select();
                  selectPly(Math.min(summary.moves.length, plyIdx + 1));
                }}
                className="btn-tactile btn-tactile-secondary flex items-center justify-center rounded-xl py-2.5 text-[#0A0A0D]"
              >
                <CaretRight className="h-4 w-4" weight="bold" />
              </button>
              <button
                type="button"
                aria-label="Last move"
                onClick={() => {
                  haptics.select();
                  selectPly(summary.moves.length);
                }}
                className="btn-tactile btn-tactile-secondary flex items-center justify-center rounded-xl py-2.5 text-[#686D78]"
              >
                <CaretDoubleRight className="h-4 w-4" weight="bold" />
              </button>
              <button
                type="button"
                aria-label="Next blunder"
                onClick={() => jumpToKeyMoment('blunder')}
                className="btn-tactile btn-tactile-secondary flex items-center justify-center rounded-xl py-2.5 text-[#E11D48]"
              >
                <Warning className="h-4 w-4" weight="duotone" />
              </button>
              <button
                type="button"
                aria-label="Next best move"
                onClick={() => jumpToKeyMoment('brilliant')}
                className="btn-tactile btn-tactile-secondary flex items-center justify-center rounded-xl py-2.5 text-[#0066FF]"
              >
                <Sparkle className="h-4 w-4" weight="fill" />
              </button>
            </div>

            <div className="surface-card flex flex-wrap gap-1.5 rounded-2xl p-3">
              {summary.moves.map((m, idx) => {
                const active = !variationFen && plyIdx === idx + 1;
                const cm = CLASS_META[m.classification];
                return (
                  <button
                    key={m.ply}
                    type="button"
                    onClick={() => {
                      haptics.select();
                      selectPly(idx + 1);
                    }}
                    className={`pressable rounded-lg px-2 py-1 font-mono-tabular text-[11px] font-semibold transition-colors duration-150 ${
                      active ? 'bg-[#0A0A0D] text-white' : 'bg-[#F5F5F7] text-[#0A0A0D]'
                    }`}
                  >
                    {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                    {m.san}
                    <span className="ml-1" style={{ color: active ? '#60A5FA' : cm.color }}>
                      {cm.symbol}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </ViewTransition>
    </div>
  );
}
