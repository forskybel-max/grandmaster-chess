import { useEffect, useMemo, useState } from 'react';
import { Chess } from 'chess.js';
import {
  ArrowCounterClockwise,
  ArrowRight,
  CrownSimple,
  Fire,
  Heart,
  LightbulbFilament,
  Lightning,
  Timer,
} from '@phosphor-icons/react';
import {
  CHESS_PUZZLES,
  ECONOMY_CONFIG,
  t,
  type Language,
  type PuzzleCategory,
  type UserProfile,
} from '@grandmaster/shared';
import { toast } from 'sonner';
import { ChessBoard, type BoardArrow } from '../components/chess/ChessBoard';
import { LiveOrb, type OrbMood } from '../components/kinetic/LiveOrb';
import { GlyphRevealText } from '../components/kinetic/GlyphRevealText';
import { ScoreKeeper } from '../components/kinetic/ScoreKeeper';
import { VictoryParticles } from '../components/kinetic/VictoryParticles';
import { TactileButton } from '../components/ui/TactileButton';
import { SlidingTabs } from '../components/ui/SlidingTabs';
import { SmoothBanner, ViewTransition } from '../components/ui/ViewTransition';
import { api } from '../lib/api';
import { chessSounds } from '../lib/sound';
import { haptics } from '../lib/telegram';

interface PuzzlesScreenProps {
  user: UserProfile;
  lang: Language;
  onUserUpdated: (user: UserProfile) => void;
  onGoToShop: () => void;
}

export function PuzzlesScreen({ user, lang, onUserUpdated, onGoToShop }: PuzzlesScreenProps) {
  const [mode, setMode] = useState<'rated' | 'rush'>('rated');
  const [modeDir, setModeDir] = useState(0);
  const [category, setCategory] = useState<PuzzleCategory>('all');
  const [puzzleIdx, setPuzzleIdx] = useState(0);

  const [rushActive, setRushActive] = useState(false);
  const [rushOver, setRushOver] = useState(false);
  const [rushSeconds, setRushSeconds] = useState(180);
  const [rushLives, setRushLives] = useState(3);
  const [rushScore, setRushScore] = useState(0);

  const filteredPuzzles = useMemo(() => {
    if (mode === 'rush' || category === 'all') return CHESS_PUZZLES;
    return CHESS_PUZZLES.filter((p) => p.category === category);
  }, [category, mode]);

  const puzzle = filteredPuzzles[puzzleIdx % filteredPuzzles.length] ?? CHESS_PUZZLES[0];

  const [chess, setChess] = useState(() => new Chess(puzzle.fen));
  const [stepIdx, setStepIdx] = useState(0);
  const [hintLevel, setHintLevel] = useState(0);
  const [solved, setSolved] = useState(false);
  const [failedAttempt, setFailedAttempt] = useState(false);
  const [orbMood, setOrbMood] = useState<OrbMood>('idle');
  const [orbText, setOrbText] = useState(
    lang === 'ru'
      ? `${puzzle.theme.ru} — найди решающий ход`
      : `${puzzle.theme.en} — find the decisive move`
  );
  const [arrows, setArrows] = useState<BoardArrow[]>([]);

  const limitReached =
    mode === 'rated' && !user.isPro && user.dailyPuzzlesUsed >= ECONOMY_CONFIG.FREE_DAILY_PUZZLES;

  const loadPuzzle = (nextIdx: number, pool = filteredPuzzles) => {
    const p = pool[nextIdx % pool.length] ?? CHESS_PUZZLES[0];
    setPuzzleIdx(nextIdx);
    setChess(new Chess(p.fen));
    setStepIdx(0);
    setHintLevel(0);
    setSolved(false);
    setFailedAttempt(false);
    setOrbMood('idle');
    setOrbText(
      lang === 'ru'
        ? `${p.theme.ru} — найди решающий ход`
        : `${p.theme.en} — find the decisive move`
    );
    setArrows([]);
  };

  useEffect(() => {
    if (!rushActive || rushOver) return;
    const id = window.setInterval(() => {
      setRushSeconds((sec) => {
        if (sec <= 1) {
          setRushOver(true);
          setRushActive(false);
          return 0;
        }
        return sec - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [rushActive, rushOver]);

  const startRush = () => {
    haptics.medium();
    setMode('rush');
    setRushActive(true);
    setRushOver(false);
    setRushSeconds(180);
    setRushLives(3);
    setRushScore(0);
    loadPuzzle(0, CHESS_PUZZLES);
  };

  const handleModeChange = (next: 'rated' | 'rush') => {
    setModeDir(next === 'rush' ? 1 : -1);
    setMode(next);
    if (next === 'rated') {
      setRushActive(false);
      setRushOver(false);
      loadPuzzle(0, CHESS_PUZZLES);
    }
  };

  const handleMove = ({ from, to, promotion }: { from: string; to: string; promotion?: string }) => {
    if (solved || limitReached || (mode === 'rush' && (!rushActive || rushOver))) return;
    const expectedUci = puzzle.moves[stepIdx];
    const playedUci = `${from}${to}${promotion || ''}`;
    const matches =
      playedUci === expectedUci ||
      (expectedUci.length === 4 && playedUci.slice(0, 4) === expectedUci);

    if (!matches) {
      chessSounds.illegal();
      haptics.error();
      setOrbMood('blunder');
      setOrbText(t(lang, 'puzzle_wrong'));

      if (mode === 'rush') {
        const nextLives = rushLives - 1;
        setRushLives(nextLives);
        if (nextLives <= 0) {
          setRushOver(true);
          setRushActive(false);
        } else {
          window.setTimeout(() => loadPuzzle(puzzleIdx + 1, CHESS_PUZZLES), 550);
        }
        return;
      }

      if (!failedAttempt) {
        setFailedAttempt(true);
        api
          .submitPuzzle(false, puzzle.rating)
          .then((res) => onUserUpdated(res.user))
          .catch(() => {});
      }
      return;
    }

    const nextChess = new Chess(chess.fen());
    const applied = nextChess.move({
      from,
      to,
      promotion: (expectedUci[4] as 'q' | 'r' | 'b' | 'n' | undefined) ?? undefined,
    });
    if (!applied) return;

    setChess(nextChess);
    setArrows([]);
    chessSounds.move();
    haptics.medium();

    const nextStep = stepIdx + 1;
    if (nextStep >= puzzle.moves.length) {
      setSolved(true);
      setOrbMood('brilliant');
      setOrbText(t(lang, 'puzzle_solved'));
      chessSounds.victory();
      haptics.success();

      if (mode === 'rush') {
        setRushScore((s) => s + 1);
        window.setTimeout(() => loadPuzzle(puzzleIdx + 1, CHESS_PUZZLES), 480);
        return;
      }

      if (!failedAttempt) {
        api
          .submitPuzzle(true, puzzle.rating)
          .then((res) => {
            onUserUpdated(res.user);
            toast.success(`+${Math.max(1, res.ratingDelta)} ELO`);
          })
          .catch(() => {});
      }
      return;
    }

    setStepIdx(nextStep);
    setOrbMood('good');
    setOrbText(lang === 'ru' ? 'Точно — продолжай комбинацию' : 'Accurate — keep calculating');

    window.setTimeout(() => {
      const replyUci = puzzle.moves[nextStep];
      const afterReply = new Chess(nextChess.fen());
      afterReply.move({
        from: replyUci.slice(0, 2),
        to: replyUci.slice(2, 4),
        promotion: (replyUci[4] as 'q' | 'r' | 'b' | 'n' | undefined) ?? undefined,
      });
      setChess(afterReply);
      setStepIdx(nextStep + 1);
      chessSounds.capture();
    }, 340);
  };

  const handleOrbHint = () => {
    if (solved || mode === 'rush') return;
    haptics.light();
    const nextHint = Math.min(2, hintLevel + 1);
    setHintLevel(nextHint);
    setOrbMood('thinking');
    setOrbText(puzzle.hints[lang][nextHint - 1]);
    if (nextHint === 2) {
      const targetUci = puzzle.moves[stepIdx];
      setArrows([{ from: targetUci.slice(0, 2), to: targetUci.slice(2, 4), color: '#0066FF' }]);
    }
  };

  const rushMin = Math.floor(rushSeconds / 60);
  const rushSec = String(rushSeconds % 60).padStart(2, '0');

  const bodyStateKey =
    mode === 'rush' && (!rushActive || rushOver)
      ? rushOver
        ? 'rush-over'
        : 'rush-intro'
      : limitReached
        ? 'limit'
        : mode === 'rush'
          ? 'rush-board'
          : 'rated-board';

  return (
    <div className="flex flex-col gap-3.5 pb-28">
      <VictoryParticles active={solved && mode === 'rated'} effectId={user.equippedEffect} />

      <div className="flex items-center justify-between gap-2 pt-1">
        <div className="w-[216px]">
          <SlidingTabs
            layoutId="puzzles-mode-pill"
            variant="segmented"
            size="sm"
            value={mode}
            onChange={handleModeChange}
            options={[
              { value: 'rated', label: lang === 'ru' ? 'Рейтинг' : 'Rated' },
              {
                value: 'rush',
                label: 'Rush 3:00',
                icon: <Lightning className="h-3.5 w-3.5 text-[#0066FF]" weight="fill" />,
              },
            ]}
          />
        </div>

        {mode === 'rated' ? (
          <div className="flex items-center gap-1.5">
            <div className="surface-pill flex items-center gap-1 rounded-full px-2.5 py-1">
              <Fire className="h-3.5 w-3.5 text-[#F97316]" weight="fill" />
              <ScoreKeeper value={user.puzzleStreak} size="sm" />
            </div>
            <span className="surface-pill rounded-full px-2.5 py-1 font-mono-tabular text-[11px] font-bold text-[#686D78]">
              {user.isPro ? 'PRO' : `${user.dailyPuzzlesUsed}/${ECONOMY_CONFIG.FREE_DAILY_PUZZLES}`}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-0.5">
              {[0, 1, 2].map((i) => (
                <Heart
                  key={i}
                  weight={i < rushLives ? 'fill' : 'duotone'}
                  className={`h-4 w-4 transition-colors duration-200 ${
                    i < rushLives ? 'text-[#F43F5E]' : 'text-black/15'
                  }`}
                />
              ))}
            </div>
            <div className="surface-pill flex items-center gap-1 rounded-full px-2.5 py-1 font-mono-tabular text-xs font-bold text-[#0A0A0D]">
              <Timer className="h-3.5 w-3.5 text-[#0066FF]" weight="duotone" />
              {rushMin}:{rushSec}
            </div>
          </div>
        )}
      </div>

      <SmoothBanner show={mode === 'rated'}>
        <SlidingTabs
          layoutId="puzzles-cat-pill"
          variant="pills"
          value={category}
          onChange={(cat) => {
            setCategory(cat);
            const nextPool =
              cat === 'all' ? CHESS_PUZZLES : CHESS_PUZZLES.filter((p) => p.category === cat);
            loadPuzzle(0, nextPool);
          }}
          options={[
            { value: 'all', label: lang === 'ru' ? 'Все' : 'All' },
            { value: 'mate', label: lang === 'ru' ? 'Маты' : 'Mates' },
            { value: 'tactics', label: lang === 'ru' ? 'Вилки и связки' : 'Tactics' },
            { value: 'sacrifice', label: lang === 'ru' ? 'Жертвы' : 'Sacrifices' },
            { value: 'endgame', label: lang === 'ru' ? 'Эндшпиль' : 'Endgames' },
          ]}
        />
      </SmoothBanner>

      {/* Expressive Live Orb floating on pure white card — locked 2-line height prevents board jitter on hints */}
      <div className="surface-card flex items-center gap-3 rounded-2xl p-3">
        <LiveOrb mood={orbMood} size={46} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between">
            <span className="font-mono-tabular text-[11px] font-semibold text-[#686D78]">
              {mode === 'rush'
                ? `${lang === 'ru' ? 'Счёт' : 'Score'}: ${rushScore}`
                : `#${puzzleIdx + 1} • ELO ${puzzle.rating}`}
            </span>
            <span className="font-mono-tabular text-[11px] font-bold text-[#0066FF]">
              {solved ? (lang === 'ru' ? 'Решено' : 'Solved') : t(lang, 'white_to_move')}
            </span>
          </div>
          <p className="mt-0.5 flex min-h-[34px] items-center text-xs font-medium leading-[1.35] text-[#0A0A0D]">
            <GlyphRevealText text={orbText} />
          </p>
        </div>
      </div>

      <ViewTransition viewKey={bodyStateKey} direction={modeDir} distance={16}>
        {mode === 'rush' && (!rushActive || rushOver) ? (
          <div className="surface-card flex flex-col items-center gap-4 rounded-3xl p-6 text-center">
            <LiveOrb mood={rushOver ? 'brilliant' : 'idle'} size={64} />
            {rushOver ? (
              <>
                <h2 className="font-display text-xl font-bold text-[#0A0A0D]">
                  {lang === 'ru' ? 'Штурм завершён' : 'Rush Complete'}
                </h2>
                <ScoreKeeper tiled value={rushScore} size="xl" accent="crystal" />
                <p className="text-xs text-[#686D78]">
                  {lang === 'ru' ? 'Решено задач за раунд' : 'Puzzles solved in this run'}
                </p>
              </>
            ) : (
              <>
                <h2 className="font-display text-xl font-bold text-[#0A0A0D]">Puzzle Rush 3:00</h2>
                <p className="max-w-xs text-xs leading-relaxed text-[#686D78]">
                  {lang === 'ru'
                    ? 'Реши максимум тактических комбинаций за 3 минуты. У тебя 3 права на ошибку — без подсказок Орба.'
                    : 'Solve as many tactics as you can in 3 minutes. 3 strikes and the run ends — no hints.'}
                </p>
              </>
            )}
            <TactileButton
              variant="accent"
              size="lg"
              fullWidth
              icon={<Lightning className="h-[18px] w-[18px]" weight="fill" />}
              onClick={startRush}
            >
              {rushOver
                ? lang === 'ru'
                  ? 'Сыграть ещё раз'
                  : 'Play Again'
                : lang === 'ru'
                  ? 'Начать штурм'
                  : 'Start Rush'}
            </TactileButton>
          </div>
        ) : limitReached ? (
          <div className="surface-card flex flex-col items-center gap-4 rounded-3xl p-6 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0A0A0D] text-white">
              <CrownSimple className="h-7 w-7" weight="duotone" />
            </div>
            <p className="text-sm font-semibold text-[#0A0A0D]">{t(lang, 'daily_limit_reached')}</p>
            <TactileButton
              variant="primary"
              size="lg"
              icon={<CrownSimple className="h-[18px] w-[18px]" weight="fill" />}
              onClick={onGoToShop}
            >
              {lang === 'ru' ? 'Открыть GRANDMASTER PRO' : 'Unlock GRANDMASTER PRO'}
            </TactileButton>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <ChessBoard
              fen={chess.fen()}
              orientation="w"
              interactive={!solved}
              allowedColor="w"
              boardTheme={user.equippedBoard}
              pieceSkin={user.equippedPieces}
              arrows={arrows}
              onMove={handleMove}
            />

            {mode === 'rated' && (
              <div className="flex gap-2.5">
                <TactileButton
                  variant="subtle"
                  size="md"
                  disabled={solved}
                  onClick={handleOrbHint}
                  icon={<LightbulbFilament className="h-4 w-4" weight="duotone" />}
                  className="flex-1"
                >
                  {t(lang, 'orb_hint')} ({hintLevel}/2)
                </TactileButton>

                {solved ? (
                  <TactileButton
                    variant="accent"
                    size="md"
                    onClick={() => {
                      haptics.medium();
                      loadPuzzle(puzzleIdx + 1);
                    }}
                    trailingIcon={<ArrowRight className="h-4 w-4" weight="bold" />}
                    className="flex-1"
                  >
                    {t(lang, 'next_puzzle')}
                  </TactileButton>
                ) : (
                  <TactileButton
                    variant="secondary"
                    size="md"
                    aria-label="Reset puzzle"
                    onClick={() => loadPuzzle(puzzleIdx)}
                    className="px-4"
                  >
                    <ArrowCounterClockwise className="h-4 w-4 text-[#686D78]" weight="bold" />
                  </TactileButton>
                )}
              </div>
            )}
          </div>
        )}
      </ViewTransition>
    </div>
  );
}
