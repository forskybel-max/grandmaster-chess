import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import { Toaster, toast } from 'sonner';
import {
  CrownSimple,
  PuzzlePiece,
  Storefront,
  Sword,
  UserCircle,
  UsersThree,
} from '@phosphor-icons/react';
import {
  t,
  type BotProfile,
  type GameStateDTO,
  type Language,
  type MoveRecord,
  type PieceColor,
  type UserProfile,
} from '@grandmaster/shared';
import { HomeScreen } from './screens/HomeScreen';
import { PlayScreen } from './screens/PlayScreen';
import { FriendsScreen } from './screens/FriendsScreen';
import { PuzzlesScreen } from './screens/PuzzlesScreen';
import { AnalysisScreen } from './screens/AnalysisScreen';
import { ShopScreen } from './screens/ShopScreen';
import { ProfileScreen } from './screens/ProfileScreen';
import { LiveOrb } from './components/kinetic/LiveOrb';
import { ViewTransition } from './components/ui/ViewTransition';
import { api, getSocket } from './lib/api';
import { getStartParam, haptics, initTelegramApp, setDevUserKey } from './lib/telegram';

type TabKey = 'play' | 'friends' | 'puzzles' | 'shop' | 'profile';
const TAB_ORDER: TabKey[] = ['play', 'friends', 'puzzles', 'shop', 'profile'];

export function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [botUsername, setBotUsername] = useState('grandmaster_chess_bot');
  const [loading, setLoading] = useState(true);
  const [[tab, tabDirection], setTabState] = useState<[TabKey, number]>(['play', 0]);

  const [liveGame, setLiveGame] = useState<GameStateDTO | null>(null);
  const [botSession, setBotSession] = useState<{
    bot: BotProfile;
    playerColor: PieceColor;
    hintsEnabled: boolean;
  } | null>(null);
  const [analysisSession, setAnalysisSession] = useState<{
    moves: MoveRecord[];
    orientation: PieceColor;
  } | null>(null);
  const [searching, setSearching] = useState(false);

  const lang: Language = user?.language ?? 'ru';

  const selectTab = useCallback((next: TabKey) => {
    window.scrollTo(0, 0);
    setTabState(([prev]) => {
      if (prev === next) return [prev, 0];
      const dir = TAB_ORDER.indexOf(next) > TAB_ORDER.indexOf(prev) ? 1 : -1;
      return [next, dir];
    });
  }, []);

  const loadUser = useCallback(async () => {
    try {
      const res = await api.getMe();
      setUser(res.user);
      setBotUsername(res.botUsername);
    } catch (err) {
      toast.error(`Server error: ${(err as Error).message}`);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    initTelegramApp();
    void loadUser();
  }, [loadUser]);

  useEffect(() => {
    if (!user) return;
    const param = getStartParam();
    if (!param) return;

    const cleanCode = param.startsWith('invite_')
      ? param.slice('invite_'.length)
      : param.startsWith('GM')
        ? param
        : null;

    if (cleanCode) {
      api
        .joinInvite(cleanCode)
        .then((res) => {
          setLiveGame(res.game);
          setBotSession(null);
          setAnalysisSession(null);
          toast.success(lang === 'ru' ? 'Вызов принят' : 'Challenge accepted');
        })
        .catch(() => {});
    } else if (param.startsWith('game_')) {
      const gameId = param.slice('game_'.length);
      api
        .getGame(gameId)
        .then((res) => setLiveGame(res.game))
        .catch(() => {});
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;
    const socket = getSocket();

    const onMatched = (game: GameStateDTO) => {
      setSearching(false);
      setLiveGame(game);
      setBotSession(null);
      setAnalysisSession(null);
      haptics.success();
      toast.success(lang === 'ru' ? 'Соперник найден' : 'Opponent found');
    };

    socket.on('game:matched', onMatched);
    return () => {
      socket.off('game:matched', onMatched);
    };
  }, [user?.id, lang]);

  const handleStartMatchmaking = (timeControlId: string, stakeCrystals: number) => {
    setSearching(true);
    const socket = getSocket();
    socket.emit(
      'matchmaking:join',
      { timeControlId, stakeCrystals },
      (res: { ok: boolean; error?: string }) => {
        if (!res?.ok) {
          setSearching(false);
          toast.error(res?.error || 'Matchmaking error');
        }
      }
    );
  };

  const handleCancelMatchmaking = () => {
    setSearching(false);
    getSocket().emit('matchmaking:cancel');
  };

  const handleLaunchAnalysis = async (moves: MoveRecord[], orientation: PieceColor) => {
    if (!user) return;
    try {
      const res = await api.consumeAnalysis();
      setUser(res.user);
      setLiveGame(null);
      setBotSession(null);
      setAnalysisSession({ moves, orientation });
    } catch (err) {
      if ((err as Error).message === 'DAILY_ANALYSIS_LIMIT') {
        haptics.error();
        toast.error(
          lang === 'ru'
            ? 'Дневной лимит бесплатного разбора (1/1) исчерпан'
            : 'Daily free analysis limit (1/1) reached'
        );
        setLiveGame(null);
        setBotSession(null);
        selectTab('shop');
      } else {
        toast.error((err as Error).message);
      }
    }
  };

  const handleSwitchDevPersona = (key: string) => {
    setDevUserKey(key);
    setLiveGame(null);
    setBotSession(null);
    setAnalysisSession(null);
    setSearching(false);
    void loadUser();
  };

  const handleChangeLanguage = async (next: Language) => {
    try {
      const res = await api.setLanguage(next);
      setUser(res.user);
    } catch {}
  };

  if (loading || !user) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-4 bg-[#F5F5F7]">
        <LiveOrb mood="thinking" size={64} />
        <p className="font-display text-sm font-bold tracking-widest text-[#0A0A0D]">
          GRANDMASTER
        </p>
      </div>
    );
  }

  const overlayKey = analysisSession
    ? 'analysis'
    : liveGame || botSession
      ? 'play-match'
      : 'tabs';
  const inOverlayScreen = overlayKey !== 'tabs';

  const navItems: { key: TabKey; label: string; icon: typeof Sword }[] = [
    { key: 'play', label: t(lang, 'nav_play'), icon: Sword },
    { key: 'friends', label: lang === 'ru' ? 'Клуб' : 'Club', icon: UsersThree },
    { key: 'puzzles', label: t(lang, 'nav_puzzles'), icon: PuzzlePiece },
    { key: 'shop', label: t(lang, 'nav_shop'), icon: Storefront },
    { key: 'profile', label: t(lang, 'nav_profile'), icon: UserCircle },
  ];

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-[100dvh] w-full bg-[#F5F5F7] text-[#0A0A0D]">
        <Toaster
          position="bottom-center"
          offset={86}
          toastOptions={{
            style: {
              background: '#0A0A0D',
              color: '#FFFFFF',
              border: '1px solid rgba(255,255,255,0.1)',
              borderRadius: '14px',
            },
          }}
        />

        <main className="mx-auto min-h-[100dvh] w-full max-w-[460px] px-4 pt-3">
          {analysisSession ? (
            <motion.div
              key="overlay-analysis"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            >
              <AnalysisScreen
                user={user}
                lang={lang}
                moves={analysisSession.moves}
                orientation={analysisSession.orientation}
                onExit={() => setAnalysisSession(null)}
              />
            </motion.div>
          ) : liveGame || botSession ? (
            <motion.div
              key="overlay-play"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
            >
              <PlayScreen
                user={user}
                lang={lang}
                liveGame={liveGame}
                botSession={botSession}
                onExit={() => {
                  setLiveGame(null);
                  setBotSession(null);
                  void loadUser();
                }}
                onGameUpdated={setLiveGame}
                onRefreshUser={() => void loadUser()}
                onLaunchAnalysis={handleLaunchAnalysis}
              />
            </motion.div>
          ) : (
            <ViewTransition viewKey={tab} direction={tabDirection} distance={14}>
              {tab === 'play' && (
                <HomeScreen
                  user={user}
                  lang={lang}
                  botUsername={botUsername}
                  searching={searching}
                  onStartMatchmaking={handleStartMatchmaking}
                  onCancelMatchmaking={handleCancelMatchmaking}
                  onOpenGame={(g) => setLiveGame(g)}
                  onStartBotGame={(bot, playerColor, hintsEnabled) =>
                    setBotSession({ bot, playerColor, hintsEnabled })
                  }
                  onGoToPuzzles={() => selectTab('puzzles')}
                  onGoToShop={() => selectTab('shop')}
                />
              )}
              {tab === 'friends' && (
                <FriendsScreen
                  user={user}
                  lang={lang}
                  botUsername={botUsername}
                  onOpenGame={(g) => setLiveGame(g)}
                />
              )}
              {tab === 'puzzles' && (
                <PuzzlesScreen
                  user={user}
                  lang={lang}
                  onUserUpdated={setUser}
                  onGoToShop={() => selectTab('shop')}
                />
              )}
              {tab === 'shop' && (
                <ShopScreen user={user} lang={lang} onUserUpdated={setUser} />
              )}
              {tab === 'profile' && (
                <ProfileScreen
                  user={user}
                  lang={lang}
                  onChangeLanguage={handleChangeLanguage}
                  onSwitchDevPersona={handleSwitchDevPersona}
                  onLaunchAnalysis={handleLaunchAnalysis}
                  onGoToShop={() => selectTab('shop')}
                />
              )}
            </ViewTransition>
          )}
        </main>

        <AnimatePresence>
          {!inOverlayScreen && (
            <motion.nav
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0, pointerEvents: 'none' }}
              transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
              className="floating-nav fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom,0px)]"
            >
              <div className="mx-auto flex max-w-[460px] items-center justify-around px-2 py-2">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = tab === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        haptics.select();
                        selectTab(item.key);
                      }}
                      className="pressable relative flex min-w-[58px] flex-col items-center gap-1 rounded-2xl px-2 py-1"
                    >
                      <div className="relative flex h-7 w-12 items-center justify-center rounded-full">
                        {active && (
                          <motion.span
                            layoutId="bottom-nav-pill"
                            transition={{ type: 'spring', bounce: 0.16, duration: 0.36 }}
                            className="absolute inset-0 rounded-full bg-[#0A0A0D] shadow-[0_4px_14px_rgba(10,10,13,0.22)]"
                          />
                        )}
                        <motion.span
                          animate={{ scale: active ? 1.04 : 1 }}
                          transition={{ type: 'spring', bounce: 0.2, duration: 0.3 }}
                          className={`relative z-10 flex items-center justify-center transition-colors duration-150 ${
                            active ? 'text-white' : 'text-[#686D78]'
                          }`}
                        >
                          <Icon
                            className="h-[19px] w-[19px]"
                            weight={active ? 'fill' : 'duotone'}
                          />
                        </motion.span>
                      </div>
                      <span
                        className={`text-[10px] font-bold transition-colors duration-150 ${
                          active ? 'text-[#0A0A0D]' : 'text-[#989DA8]'
                        }`}
                      >
                        {item.label}
                      </span>
                      {item.key === 'shop' && !user.isPro && (
                        <CrownSimple
                          className="absolute top-0.5 right-2 h-2.5 w-2.5 text-[#0066FF]"
                          weight="fill"
                        />
                      )}
                    </button>
                  );
                })}
              </div>
            </motion.nav>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
