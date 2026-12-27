import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowClockwise,
  ArrowRight,
  Check,
  Copy,
  CrownSimple,
  Key,
  Lightning,
  PaperPlaneTilt,
  PuzzlePiece,
  Robot,
  Sword,
} from '@phosphor-icons/react';
import {
  BOT_PROFILES,
  ECONOMY_CONFIG,
  t,
  TIME_CONTROLS,
  type BotProfile,
  type GameStateDTO,
  type Language,
  type PieceColor,
  type UserProfile,
} from '@grandmaster/shared';
import { toast } from 'sonner';
import { WarpCarousel, type WarpCard } from '../components/kinetic/WarpCarousel';
import { ScoreKeeper } from '../components/kinetic/ScoreKeeper';
import { LiveOrb } from '../components/kinetic/LiveOrb';
import { GlyphRevealText } from '../components/kinetic/GlyphRevealText';
import { BottomSheet } from '../components/kinetic/BottomSheet';
import { TactileButton } from '../components/ui/TactileButton';
import { SlidingTabs } from '../components/ui/SlidingTabs';
import { SmoothBanner } from '../components/ui/ViewTransition';
import { ChessPieceSVG } from '../components/chess/ChessPieces';
import { ChessBoard } from '../components/chess/ChessBoard';
import { CrystalIcon, GrandmasterCrest } from '../components/icons/BrandIcons';
import { api } from '../lib/api';
import { haptics, shareInviteInTelegram, triggerInlineChallenge } from '../lib/telegram';

const BLUE_MESH = [
  '#022852', '#031e3f', '#031934', '#021831', '#021b36', '#022246',
  '#022345', '#020e1e', '#01040f', '#000416', '#020b31', '#021c57',
  '#01172f', '#01010c', '#03001d', '#0a0f4c', '#112383', '#0b36af',
  '#021142', '#050b47', '#0c2e8f', '#165bd4', '#1675fd', '#167bff',
  '#03288e', '#0438af', '#0d66e7', '#107eec', '#30afff', '#71dcff',
  '#0356e8', '#0259ec', '#0945b0', '#001a49', '#3f7c9d', '#d4ffff',
  '#0365ff', '#0256ea', '#052a87', '#00001f', '#1f4c7b', '#9ee7ff',
];

const VIOLET_MESH = [
  '#4c2d5f', '#3b2245', '#3e285b', '#33204f', '#381844', '#572571',
  '#644096', '#4f3688', '#8358f6', '#8d54f3', '#5e20ac', '#6e24b7',
  '#482e6d', '#261b48', '#825bf6', '#d48cff', '#d07bff', '#b359ff',
  '#2d1837', '#140a1b', '#2c1d66', '#3a2383', '#693bca', '#8b42ef',
  '#411c5b', '#300753', '#3b006e', '#500f79', '#7e31c1', '#9541f3',
  '#44245a', '#3f0c69', '#6f15b9', '#d17cff', '#e2a3ff', '#a668ff',
  '#4b2f60', '#4d2172', '#6819aa', '#9b48dc', '#965dc9', '#7745c4',
];

const AMBER_MESH = [
  '#ff623e', '#f57337', '#e49435', '#fba03f', '#ef6b36', '#f14c36',
  '#f29a3e', '#a0a92e', '#a2ba36', '#fffe65', '#ffd852', '#f2863b',
  '#a5b12e', '#46821d', '#6a6127', '#b88b44', '#b6bd41', '#c4b838',
  '#7e9f27', '#3b5a19', '#412c10', '#0d1700', '#255b0c', '#98ad28',
  '#a5b232', '#3e7c1e', '#002800', '#00300f', '#5b9745', '#c1b833',
  '#f3983b', '#b3b431', '#6fa31f', '#9bc976', '#edd896', '#fd8c3d',
  '#ff5f3b', '#ff7d47', '#ffa880', '#ffc1d8', '#ff8d99', '#ff5438',
];

const CRIMSON_MESH = [
  '#48001c', '#400119', '#41011d', '#4b021e', '#47021a', '#480019',
  '#7e0036', '#8c0033', '#4b0120', '#10000c', '#1f010b', '#390116',
  '#e84396', '#ff568c', '#dc433c', '#0e0705', '#090004', '#2f0213',
  '#ff9fd9', '#ff6f90', '#a53625', '#190d05', '#050002', '#2f0110',
  '#ff67b5', '#b11348', '#000000', '#11000c', '#3e021b', '#8a0c31',
  '#e31771', '#5d0027', '#3a0021', '#620030', '#640627', '#dc184a',
  '#c10b5f', '#920245', '#ab054f', '#910041', '#650226', '#c01240',
];

interface HomeScreenProps {
  user: UserProfile;
  lang: Language;
  botUsername: string;
  searching: boolean;
  onStartMatchmaking: (timeControlId: string, stake: number) => void;
  onCancelMatchmaking: () => void;
  onOpenGame: (game: GameStateDTO) => void;
  onStartBotGame: (bot: BotProfile, color: PieceColor, hintsEnabled: boolean) => void;
  onGoToPuzzles: () => void;
  onGoToShop: () => void;
}

export function HomeScreen({
  user,
  lang,
  botUsername,
  searching,
  onStartMatchmaking,
  onCancelMatchmaking,
  onOpenGame,
  onStartBotGame,
  onGoToPuzzles,
  onGoToShop,
}: HomeScreenProps) {
  const [modeIndex, setModeIndex] = useState(0);
  const [selectedTc, setSelectedTc] = useState('blitz_3_2');
  const [selectedStake, setSelectedStake] = useState<number>(0);
  const [customStakeMode, setCustomStakeMode] = useState(false);
  const [customStakeInput, setCustomStakeInput] = useState('150');
  const [preferredColor, setPreferredColor] = useState<'w' | 'b' | 'random'>('random');
  const [selectedBotIdx, setSelectedBotIdx] = useState(1);
  const [botHints, setBotHints] = useState(true);

  const [challengeSheetOpen, setChallengeSheetOpen] = useState(false);
  const [sheetMode, setSheetMode] = useState<'friend' | 'matchmaking' | 'bot' | 'join'>('friend');
  const [joinCode, setJoinCode] = useState('');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [pendingInvite, setPendingInvite] = useState<{
    game: GameStateDTO;
    shareUrl: string;
    localUrl: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const [activeGames, setActiveGames] = useState<GameStateDTO[]>([]);
  const [openChallenges, setOpenChallenges] = useState<GameStateDTO[]>([]);
  const [refreshingLobby, setRefreshingLobby] = useState(false);

  const loadLobby = async () => {
    setRefreshingLobby(true);
    try {
      const [activeRes, openRes] = await Promise.all([
        api.getActiveGames(),
        api.getOpenChallenges(),
      ]);
      setActiveGames(activeRes.games);
      setOpenChallenges(openRes.games);
    } catch {
      // ignore
    } finally {
      setRefreshingLobby(false);
    }
  };

  useEffect(() => {
    void loadLobby();
  }, [user.id]);

  const modeMeta = [
    {
      id: 'friend' as const,
      cta: lang === 'ru' ? 'Вызвать друга в Telegram' : 'Challenge a Friend',
      icon: <PaperPlaneTilt className="h-[18px] w-[18px]" weight="fill" />,
      variant: 'accent' as const,
    },
    {
      id: 'matchmaking' as const,
      cta: lang === 'ru' ? 'Найти живой матч' : 'Find Quick Match',
      icon: <Sword className="h-[18px] w-[18px]" weight="fill" />,
      variant: 'primary' as const,
    },
    {
      id: 'bot' as const,
      cta: lang === 'ru' ? 'Выбрать ИИ-соперника' : 'Play vs AI Bot',
      icon: <Robot className="h-[18px] w-[18px]" weight="duotone" />,
      variant: 'primary' as const,
    },
    {
      id: 'puzzles' as const,
      cta: lang === 'ru' ? 'Открыть Задачи & Rush' : 'Open Puzzles & Rush',
      icon: <PuzzlePiece className="h-[18px] w-[18px]" weight="duotone" />,
      variant: 'primary' as const,
    },
  ];

  const activeMode = modeMeta[modeIndex] ?? modeMeta[0];

  const warpCards: WarpCard[] = useMemo(
    () => [
      {
        title: lang === 'ru' ? 'Дуэль с другом\nв Telegram' : 'Friend Duel\nin Telegram',
        value: '1v1',
        footer: lang === 'ru' ? 'Бесплатно или на кристаллы' : 'Free or Crystal stakes',
        detail: 'slider',
        labels: [lang === 'ru' ? 'Дружеский' : 'Casual', lang === 'ru' ? 'На банк' : 'Stakes'],
        numeral: ['#49d4ff', '#ffffff'],
        accent: '#7fe8ff',
        glow: '#0066ff',
        mesh: BLUE_MESH,
      },
      {
        title: lang === 'ru' ? 'Быстрый матч\nРейтинг Блиц' : 'Quick Match\nBlitz Rating',
        value: String(user.eloBlitz),
        footer: lang === 'ru' ? 'Живой подбор по ELO' : 'Live ELO pairing',
        detail: 'cross',
        numeral: ['#e2a6ff', '#ffffff'],
        accent: '#d9a8ff',
        glow: '#7c3aed',
        mesh: VIOLET_MESH,
      },
      {
        title: lang === 'ru' ? 'Спарринг с ИИ\nи Live Orb' : 'AI Sparring\nwith Live Orb',
        value: String(BOT_PROFILES[selectedBotIdx].elo),
        footer: `${BOT_PROFILES[selectedBotIdx].name} • 60fps Engine`,
        detail: 'ring',
        numeral: ['#fff6c4', '#ffffff'],
        accent: '#f6efc0',
        glow: '#f59e0b',
        mesh: AMBER_MESH,
      },
      {
        title: lang === 'ru' ? 'Тактика дня\nи Rush 3:00' : 'Daily Tactics\n& Rush 3:00',
        value: String(user.puzzleRating),
        footer: lang === 'ru' ? '22 комбинации • Live Orb' : '22 tactics • Live Orb',
        detail: 'wave',
        numeral: ['#ffffff', '#ff8b6b'],
        accent: '#ff6a3d',
        glow: '#f43f5e',
        mesh: CRIMSON_MESH,
      },
    ],
    [lang, user.eloBlitz, user.puzzleRating, selectedBotIdx]
  );

  const openModeSheet = (mode: 'friend' | 'matchmaking' | 'bot' | 'puzzles') => {
    haptics.light();
    if (mode === 'puzzles') {
      onGoToPuzzles();
      return;
    }
    setSheetMode(mode);
    setChallengeSheetOpen(true);
  };

  const handleCreateFriendInvite = async () => {
    if (selectedStake > user.crystals) {
      haptics.error();
      toast.error(t(lang, 'not_enough_crystals'));
      setChallengeSheetOpen(false);
      onGoToShop();
      return;
    }
    setCreatingInvite(true);
    haptics.medium();
    try {
      const res = await api.createInvite(selectedTc, selectedStake, preferredColor);
      const localUrl = `${window.location.origin}${window.location.pathname}?invite=${res.game.inviteCode}`;
      setPendingInvite({ game: res.game, shareUrl: res.shareUrl, localUrl });
      setChallengeSheetOpen(false);
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleJoinCode = async (codeRaw: string) => {
    const clean = codeRaw.trim().toUpperCase();
    if (!clean) return;
    haptics.medium();
    try {
      const res = await api.joinInvite(clean);
      setChallengeSheetOpen(false);
      setJoinCode('');
      onOpenGame(res.game);
    } catch (err) {
      haptics.error();
      toast.error(
        (err as Error).message === 'INSUFFICIENT_CRYSTALS'
          ? t(lang, 'not_enough_crystals')
          : lang === 'ru'
            ? 'Комната не найдена или уже занята'
            : 'Room not found or already started'
      );
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-28">
      {/* Crisp Apple Light Header */}
      <header className="flex items-center justify-between gap-2 pt-1">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0A0A0D] text-white shadow-[0_4px_12px_rgba(10,10,13,0.18)]">
            <GrandmasterCrest className="h-[18px] w-[18px]" />
          </div>
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="font-display whitespace-nowrap text-sm font-bold tracking-tight text-[#0A0A0D]">
              GRANDMASTER
            </span>
            {user.isPro && (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-md bg-[#0A0A0D] px-1.5 py-0.5 font-mono-tabular text-[9px] font-bold text-white">
                <CrownSimple className="h-2.5 w-2.5" weight="fill" /> PRO
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            haptics.light();
            onGoToShop();
          }}
          className="pressable surface-pill hover-surface flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5"
        >
          <CrystalIcon className="h-4 w-4 text-[#0066FF]" />
          <ScoreKeeper value={user.crystals} size="sm" accent="crystal" />
          <span className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#0066FF]/12 font-mono-tabular text-[11px] font-bold text-[#0066FF]">
            +
          </span>
        </button>
      </header>

      {/* Monochrome Dynamic Island Glyph Mound pill when searching */}
      <SmoothBanner show={searching}>
        <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#0A0A0D] p-3.5 text-white shadow-[0_14px_32px_rgba(10,10,13,0.22)]">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <LiveOrb mood="thinking" size={40} />
            <div className="min-w-0 flex-1 overflow-hidden">
              <GlyphRevealText
                text={t(lang, 'searching_opponent')}
                active
                showMound
                className="text-xs font-semibold text-white"
              />
            </div>
          </div>
          <TactileButton
            variant="light"
            size="sm"
            onClick={onCancelMatchmaking}
            className="shrink-0"
          >
            {lang === 'ru' ? 'Стоп' : 'Stop'}
          </TactileButton>
        </div>
      </SmoothBanner>

      {/* Active Ongoing Games (1-tap resume) */}
      <SmoothBanner show={activeGames.length > 0}>
        <section className="flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold text-[#686D78]">
              {lang === 'ru' ? 'Текущие партии' : 'Active Games'}
            </h2>
            <span className="font-mono-tabular text-[11px] font-bold text-[#10B981]">
              {activeGames.length} LIVE
            </span>
          </div>
          <div className="no-scrollbar flex gap-2.5 overflow-x-auto pb-1">
            {activeGames.map((g) => {
              const myColor: PieceColor = g.black?.id === user.id ? 'b' : 'w';
              const opp = myColor === 'w' ? g.black : g.white;
              const isMyTurn = g.turn === myColor;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => {
                    haptics.medium();
                    onOpenGame(g);
                  }}
                  className="pressable surface-card hover-surface flex shrink-0 items-center gap-3 rounded-2xl p-2.5 text-left"
                >
                  <div className="w-12 shrink-0">
                    <ChessBoard
                      fen={g.fen}
                      orientation={myColor}
                      interactive={false}
                      boardTheme={user.equippedBoard}
                      pieceSkin={user.equippedPieces}
                      compact
                    />
                  </div>
                  <div className="pr-2">
                    <p className="text-xs font-bold text-[#0A0A0D]">
                      {opp?.firstName || 'Opponent'}
                    </p>
                    <p
                      className={`mt-0.5 text-[11px] font-semibold ${
                        isMyTurn ? 'text-[#0066FF]' : 'text-[#686D78]'
                      }`}
                    >
                      {isMyTurn ? t(lang, 'your_turn') : t(lang, 'opponent_turn')}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      </SmoothBanner>

      {/* Full-bleed Authentic WebGL2 21st.dev Warp Carousel directly on #F5F5F7 */}
      <div className="-mx-4">
        <WarpCarousel
          cards={warpCards}
          index={modeIndex}
          onIndexChange={(next) => {
            haptics.select();
            setModeIndex(next);
          }}
          onCenterClick={(idx) => openModeSheet(modeMeta[idx].id)}
          background="#F5F5F7"
          warp={1}
        />
      </div>

      {/* Tactile 3D Primary Action Strip */}
      <div className="grid grid-cols-[1fr_auto] gap-2.5">
        <TactileButton
          variant={activeMode.variant}
          size="lg"
          contentKey={activeMode.id}
          icon={activeMode.icon}
          onClick={() => openModeSheet(activeMode.id)}
          fullWidth
        >
          {activeMode.cta}
        </TactileButton>

        <TactileButton
          variant="secondary"
          size="lg"
          icon={<Key className="h-[18px] w-[18px] text-[#0A0A0D]" weight="duotone" />}
          onClick={() => {
            haptics.light();
            setSheetMode('join');
            setChallengeSheetOpen(true);
          }}
          className="px-4"
        >
          {lang === 'ru' ? 'Код' : 'Code'}
        </TactileButton>
      </div>

      {/* Inline @bot Drop Bar */}
      <button
        type="button"
        onClick={() => {
          haptics.light();
          const ok = triggerInlineChallenge('');
          if (!ok) {
            toast.info(
              lang === 'ru'
                ? `Напиши @${botUsername} в любом чате Telegram, чтобы кинуть карточку-вызов`
                : `Type @${botUsername} in any Telegram chat to drop an instant challenge card`
            );
          }
        }}
        className="pressable surface-card hover-surface flex items-center justify-between rounded-2xl px-4 py-3 text-left"
      >
        <div className="flex items-center gap-2.5 overflow-hidden">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#0066FF]/10 text-[#0066FF]">
            <Lightning className="h-4 w-4" weight="duotone" />
          </div>
          <span className="truncate text-xs font-semibold text-[#0A0A0D]">
            {lang === 'ru'
              ? `Инлайн-вызов в чате • @${botUsername}`
              : `Inline chat duel • @${botUsername}`}
          </span>
        </div>
        <ArrowRight className="h-4 w-4 shrink-0 text-[#989DA8]" weight="bold" />
      </button>

      {/* Open Club Lobby */}
      <section className="flex flex-col gap-2.5 pt-1">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-bold text-[#0A0A0D]">
            {lang === 'ru' ? 'Открытый зал' : 'Open Lobby'}
          </h2>
          <button
            type="button"
            onClick={() => {
              haptics.light();
              void loadLobby();
            }}
            className="pressable flex items-center gap-1 text-xs font-semibold text-[#686D78]"
          >
            <ArrowClockwise
              className={`h-3.5 w-3.5 ${refreshingLobby ? 'animate-spin' : ''}`}
              weight="bold"
            />
            {lang === 'ru' ? 'Обновить' : 'Refresh'}
          </button>
        </div>

        {openChallenges.length === 0 ? (
          <div className="surface-card flex items-center justify-between gap-3 rounded-2xl px-4 py-4">
            <p className="text-xs leading-relaxed text-[#686D78]">
              {lang === 'ru'
                ? 'Свободных столов нет — создай вызов для друзей или клуба.'
                : 'No open tables — create a challenge for friends or the club.'}
            </p>
            <TactileButton
              variant="secondary"
              size="sm"
              onClick={() => openModeSheet('friend')}
              className="shrink-0"
            >
              {lang === 'ru' ? 'Создать' : 'Create'}
            </TactileButton>
          </div>
        ) : (
          <div className="surface-card divide-y divide-black/[0.06] overflow-hidden rounded-2xl">
            {openChallenges.map((g) => {
              const host = g.white ?? g.black;
              const tc = TIME_CONTROLS.find((item) => item.id === g.timeControlId);
              return (
                <div key={g.id} className="flex items-center justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-bold text-[#0A0A0D]">
                        {host?.firstName || 'Player'}
                      </span>
                      <span className="font-mono-tabular text-[11px] text-[#686D78]">
                        {host?.elo ?? 1200}
                      </span>
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 font-mono-tabular text-[11px] text-[#686D78]">
                      <span>{tc?.label}</span>
                      <span>•</span>
                      {g.stakeCrystals > 0 ? (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#0066FF]">
                          <CrystalIcon className="h-3.5 w-3.5" />
                          {g.stakeCrystals}
                        </span>
                      ) : (
                        <span>{t(lang, 'free')}</span>
                      )}
                    </div>
                  </div>
                  <TactileButton
                    variant="accent"
                    size="sm"
                    onClick={() => g.inviteCode && handleJoinCode(g.inviteCode)}
                    className="shrink-0"
                  >
                    {lang === 'ru' ? 'Принять' : 'Accept'}
                  </TactileButton>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Apple Fluid Light Bottom Sheet */}
      <BottomSheet
        open={challengeSheetOpen}
        onClose={() => setChallengeSheetOpen(false)}
        title={
          sheetMode === 'friend'
            ? lang === 'ru'
              ? 'Вызов другу'
              : 'Friend Challenge'
            : sheetMode === 'matchmaking'
              ? lang === 'ru'
                ? 'Быстрый матч'
                : 'Quick Match'
              : sheetMode === 'bot'
                ? lang === 'ru'
                  ? 'Спарринг с ИИ'
                  : 'Play vs AI'
                : lang === 'ru'
                  ? 'Войти по коду'
                  : 'Join by Code'
        }
      >
        {sheetMode === 'join' && (
          <div className="flex flex-col gap-3.5">
            <input
              type="text"
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
              autoCapitalize="characters"
              autoCorrect="off"
              placeholder="GM4A9F12"
              className="w-full rounded-2xl border border-black/10 bg-[#F5F5F7] px-4 py-3.5 font-mono-tabular text-base text-[#0A0A0D] placeholder:text-[#989DA8] transition-colors focus:border-[#0066FF] focus:outline-none"
            />
            <TactileButton
              variant="primary"
              size="lg"
              fullWidth
              icon={<Key className="h-[18px] w-[18px]" weight="duotone" />}
              onClick={() => handleJoinCode(joinCode)}
            >
              {lang === 'ru' ? 'Присоединиться к доске' : 'Join Match'}
            </TactileButton>
          </div>
        )}

        {(sheetMode === 'friend' || sheetMode === 'matchmaking') && (
          <div className="flex flex-col gap-4">
            <div>
              <p className="mb-2 text-xs font-semibold text-[#686D78]">{t(lang, 'time_control')}</p>
              <div className="grid grid-cols-4 gap-1.5">
                {TIME_CONTROLS.filter((tc) =>
                  sheetMode === 'matchmaking' ? !tc.isDaily : true
                ).map((tc) => {
                  const active = selectedTc === tc.id;
                  return (
                    <button
                      key={tc.id}
                      type="button"
                      onClick={() => {
                        haptics.select();
                        setSelectedTc(tc.id);
                      }}
                      className={`relative rounded-xl py-2.5 font-mono-tabular text-xs font-bold transition-colors duration-150 ${
                        active ? 'text-white' : 'bg-[#F5F5F7] text-[#686D78]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="sheet-tc-pill"
                          transition={{ type: 'spring', bounce: 0.12, duration: 0.32 }}
                          className="absolute inset-0 rounded-xl bg-[#0A0A0D] shadow-[0_3px_10px_rgba(10,10,13,0.18)]"
                        />
                      )}
                      <span className="relative z-10">{tc.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <p className="text-xs font-semibold text-[#686D78]">{t(lang, 'stake')}</p>
                <span className="text-[11px] text-[#686D78]">
                  {selectedStake === 0
                    ? t(lang, 'free')
                    : user.isPro
                      ? t(lang, 'rake_info_pro')
                      : t(lang, 'rake_info_free')}
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ECONOMY_CONFIG.STAKE_PRESETS.map((amount) => {
                  const active = !customStakeMode && selectedStake === amount;
                  return (
                    <button
                      key={amount}
                      type="button"
                      onClick={() => {
                        haptics.select();
                        setCustomStakeMode(false);
                        setSelectedStake(amount);
                      }}
                      className={`relative flex items-center gap-1 rounded-xl px-3 py-2 font-mono-tabular text-xs font-bold transition-colors duration-150 ${
                        active ? 'text-white' : 'bg-[#F5F5F7] text-[#686D78]'
                      }`}
                    >
                      {active && (
                        <motion.span
                          layoutId="sheet-stake-pill"
                          transition={{ type: 'spring', bounce: 0.12, duration: 0.32 }}
                          className={`absolute inset-0 rounded-xl ${
                            amount === 0
                              ? 'bg-[#0A0A0D] shadow-[0_3px_10px_rgba(10,10,13,0.18)]'
                              : 'bg-[#0066FF] shadow-[0_3px_12px_rgba(0,102,255,0.28)]'
                          }`}
                        />
                      )}
                      <span className="relative z-10 inline-flex items-center gap-1">
                        {amount === 0 ? (
                          t(lang, 'free')
                        ) : (
                          <>
                            <CrystalIcon className="h-3.5 w-3.5" />
                            {amount}
                          </>
                        )}
                      </span>
                    </button>
                  );
                })}

                <button
                  type="button"
                  onClick={() => {
                    haptics.select();
                    setCustomStakeMode(true);
                    const parsed = Math.max(
                      ECONOMY_CONFIG.MIN_STAKE,
                      Math.min(ECONOMY_CONFIG.MAX_STAKE, Number(customStakeInput) || 150)
                    );
                    setCustomStakeInput(String(parsed));
                    setSelectedStake(parsed);
                  }}
                  className={`relative flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-bold transition-colors duration-150 ${
                    customStakeMode ? 'text-white' : 'bg-[#F5F5F7] text-[#686D78]'
                  }`}
                >
                  {customStakeMode && (
                    <motion.span
                      layoutId="sheet-stake-pill"
                      transition={{ type: 'spring', bounce: 0.12, duration: 0.32 }}
                      className="absolute inset-0 rounded-xl bg-[#0066FF] shadow-[0_3px_12px_rgba(0,102,255,0.28)]"
                    />
                  )}
                  <span className="relative z-10">{lang === 'ru' ? 'Своя' : 'Custom'}</span>
                </button>
              </div>

              <SmoothBanner show={customStakeMode}>
                <div className="mt-2.5 flex items-center gap-2">
                  <div className="relative flex-1">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-[#0066FF]">
                      <CrystalIcon className="h-4 w-4" />
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      value={customStakeInput}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 5);
                        setCustomStakeInput(digits);
                        const num = Number(digits);
                        if (num >= ECONOMY_CONFIG.MIN_STAKE) {
                          setSelectedStake(Math.min(ECONOMY_CONFIG.MAX_STAKE, num));
                        } else {
                          setSelectedStake(0);
                        }
                      }}
                      placeholder="150"
                      className="w-full rounded-xl border border-black/10 bg-[#F5F5F7] py-2 pr-3 pl-9 font-mono-tabular text-base font-bold text-[#0A0A0D] focus:border-[#0066FF] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      haptics.select();
                      const maxVal = Math.max(
                        ECONOMY_CONFIG.MIN_STAKE,
                        Math.min(ECONOMY_CONFIG.MAX_STAKE, user.crystals)
                      );
                      setCustomStakeInput(String(maxVal));
                      setSelectedStake(maxVal);
                    }}
                    className="pressable rounded-xl bg-[#F5F5F7] px-3 py-2.5 font-mono-tabular text-xs font-bold text-[#0A0A0D]"
                  >
                    MAX
                  </button>
                </div>
                {customStakeMode && selectedStake < ECONOMY_CONFIG.MIN_STAKE && (
                  <p className="mt-1 text-[11px] font-medium text-[#E11D48]">
                    {lang === 'ru'
                      ? `Минимум ${ECONOMY_CONFIG.MIN_STAKE} кристаллов`
                      : `Minimum ${ECONOMY_CONFIG.MIN_STAKE} crystals`}
                  </p>
                )}
              </SmoothBanner>
              <SmoothBanner show={selectedStake > 0}>
                <p className="mt-2 text-[11px] text-[#686D78]">
                  {t(lang, 'draw_refund_note')} •{' '}
                  <span className="font-mono-tabular font-bold text-[#0066FF]">
                    {lang === 'ru' ? 'Банк:' : 'Pot:'} {selectedStake * 2}
                  </span>
                </p>
              </SmoothBanner>
            </div>

            {sheetMode === 'friend' && (
              <div>
                <p className="mb-2 text-xs font-semibold text-[#686D78]">
                  {lang === 'ru' ? 'Цвет фигур' : 'Play as'}
                </p>
                <SlidingTabs
                  layoutId="sheet-color-pill"
                  variant="ink"
                  size="sm"
                  value={preferredColor}
                  onChange={setPreferredColor}
                  options={[
                    { value: 'w', label: lang === 'ru' ? 'Белые' : 'White' },
                    { value: 'random', label: lang === 'ru' ? 'Случайно' : 'Random' },
                    { value: 'b', label: lang === 'ru' ? 'Чёрные' : 'Black' },
                  ]}
                />
              </div>
            )}

            <TactileButton
              variant="accent"
              size="lg"
              fullWidth
              loading={creatingInvite}
              disabled={customStakeMode && selectedStake < ECONOMY_CONFIG.MIN_STAKE}
              icon={
                sheetMode === 'friend' ? (
                  <PaperPlaneTilt className="h-[18px] w-[18px]" weight="fill" />
                ) : (
                  <Sword className="h-[18px] w-[18px]" weight="fill" />
                )
              }
              onClick={() => {
                if (sheetMode === 'friend') {
                  void handleCreateFriendInvite();
                } else {
                  if (selectedStake > user.crystals) {
                    haptics.error();
                    toast.error(t(lang, 'not_enough_crystals'));
                    setChallengeSheetOpen(false);
                    onGoToShop();
                    return;
                  }
                  setChallengeSheetOpen(false);
                  onStartMatchmaking(selectedTc, selectedStake);
                }
              }}
              className="mt-1"
            >
              {sheetMode === 'friend' ? t(lang, 'create_invite') : t(lang, 'find_match')}
            </TactileButton>
          </div>
        )}

        {sheetMode === 'bot' && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              {BOT_PROFILES.map((bot, idx) => {
                const active = idx === selectedBotIdx;
                return (
                  <button
                    key={bot.id}
                    type="button"
                    onClick={() => {
                      haptics.select();
                      setSelectedBotIdx(idx);
                    }}
                    className={`pressable flex items-center justify-between rounded-2xl border p-3 text-left transition-colors duration-150 ${
                      active
                        ? 'border-[#0A0A0D] bg-[#F5F5F7]'
                        : 'border-black/[0.06] bg-white'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECEEF2]">
                        <ChessPieceSVG type={bot.pieceType} color="b" className="h-7 w-7" />
                      </div>
                      <div>
                        <p className="text-sm font-bold text-[#0A0A0D]">{bot.name}</p>
                        <p className="text-[11px] text-[#686D78]">{bot.tagline[lang]}</p>
                      </div>
                    </div>
                    <span className="font-mono-tabular text-xs font-bold text-[#0A0A0D]">
                      {bot.elo}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              <div className="flex-1">
                <SlidingTabs
                  layoutId="bot-color-pill"
                  variant="ink"
                  size="sm"
                  value={preferredColor}
                  onChange={setPreferredColor}
                  options={[
                    { value: 'w', label: lang === 'ru' ? 'Белые' : 'W' },
                    { value: 'random', label: lang === 'ru' ? 'Авто' : 'Auto' },
                    { value: 'b', label: lang === 'ru' ? 'Чёрные' : 'B' },
                  ]}
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  haptics.select();
                  setBotHints((v) => !v);
                }}
                className={`pressable shrink-0 rounded-xl px-3 py-2 text-xs font-bold transition-colors duration-150 ${
                  botHints ? 'bg-[#0066FF]/12 text-[#0066FF]' : 'bg-[#F5F5F7] text-[#686D78]'
                }`}
              >
                Live Orb {botHints ? 'ON' : 'OFF'}
              </button>
            </div>

            <TactileButton
              variant="primary"
              size="lg"
              fullWidth
              icon={<Robot className="h-[18px] w-[18px]" weight="duotone" />}
              onClick={() => {
                haptics.medium();
                setChallengeSheetOpen(false);
                const chosen: PieceColor =
                  preferredColor === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : preferredColor;
                onStartBotGame(BOT_PROFILES[selectedBotIdx], chosen, botHints);
              }}
            >
              {lang === 'ru'
                ? `Начать против ${BOT_PROFILES[selectedBotIdx].name}`
                : `Play vs ${BOT_PROFILES[selectedBotIdx].name}`}
            </TactileButton>
          </div>
        )}
      </BottomSheet>

      {/* Invite Created Sheet */}
      <BottomSheet
        open={Boolean(pendingInvite)}
        onClose={() => setPendingInvite(null)}
        title={t(lang, 'invite_ready')}
      >
        {pendingInvite && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between rounded-2xl bg-[#F5F5F7] p-4">
              <div>
                <p className="text-[11px] font-medium text-[#686D78]">
                  {lang === 'ru' ? 'Код комнаты' : 'Room Code'}
                </p>
                <p className="mt-0.5 font-mono-tabular text-2xl font-bold text-[#0A0A0D]">
                  {pendingInvite.game.inviteCode}
                </p>
              </div>
              <LiveOrb mood="thinking" size={46} />
            </div>

            <TactileButton
              variant="accent"
              size="lg"
              fullWidth
              icon={<PaperPlaneTilt className="h-[18px] w-[18px]" weight="fill" />}
              onClick={() => {
                haptics.medium();
                const txt =
                  lang === 'ru'
                    ? `Вызываю тебя в шахматы GRANDMASTER (${pendingInvite.game.stakeCrystals > 0 ? `ставка ${pendingInvite.game.stakeCrystals} кристаллов` : 'бесплатно'})`
                    : `I challenge you to GRANDMASTER Chess (${pendingInvite.game.stakeCrystals > 0 ? `${pendingInvite.game.stakeCrystals} crystals` : 'free'})`;
                shareInviteInTelegram(pendingInvite.shareUrl, txt);
              }}
            >
              {t(lang, 'share_in_tg')}
            </TactileButton>

            <div className="grid grid-cols-2 gap-2.5">
              <TactileButton
                variant="secondary"
                size="md"
                contentKey={copied ? 'copied' : 'copy'}
                icon={
                  copied ? (
                    <Check className="h-4 w-4 text-[#10B981]" weight="bold" />
                  ) : (
                    <Copy className="h-4 w-4" weight="duotone" />
                  )
                }
                onClick={() => {
                  navigator.clipboard?.writeText(pendingInvite.localUrl);
                  setCopied(true);
                  haptics.success();
                  toast.success(t(lang, 'copied'));
                  setTimeout(() => setCopied(false), 1800);
                }}
              >
                {copied ? t(lang, 'copied') : t(lang, 'copy_link')}
              </TactileButton>

              <TactileButton
                variant="primary"
                size="md"
                icon={<Sword className="h-4 w-4" weight="fill" />}
                onClick={() => {
                  const g = pendingInvite.game;
                  setPendingInvite(null);
                  onOpenGame(g);
                }}
              >
                {lang === 'ru' ? 'К доске' : 'Open Board'}
              </TactileButton>
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
