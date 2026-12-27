import { useCallback, useEffect, useState } from 'react';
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
import { api, getSocket } from './lib/api';
import { getStartParam, haptics, initTelegramApp, setDevUserKey } from './lib/telegram';

type TabKey = 'play' | 'friends' | 'puzzles' | 'shop' | 'profile';
const TAB_ORDER: TabKey[] = ['play', 'friends', 'puzzles', 'shop', 'profile'];

export function App() {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [botUsername, setBotUsername] = useState('grandmaster_chess_bot');
  const [loading, setLoading] = useState(true);
  const [[tab, tabDirection], setTabState] = useState<[TabKey, number]>(['play', 0]);
  const [visitedTabs, setVisitedTabs] = useState<Record<TabKey, boolean>>({
    play: true,
    friends: false,
    puzzles: false,
    shop: false,
    profile: false,
  });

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
    setVisitedTabs((prev) => (prev[next] ? prev : { ...prev, [next]: true }));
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

  const tabAnimClass =
    tabDirection > 0 ? 'gm-anim-right' : tabDirection < 0 ? 'gm-anim-left' : '';

  return (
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
          <div key="overlay-analysis" className="gm-anim-up">
            <AnalysisScreen
              user={user}
              lang={lang}
              moves={analysisSession.moves}
              orientation={analysisSession.orientation}
              onExit={() => setAnalysisSession(null)}
            />
          </div>
        ) : liveGame || botSession ? (
          <div key="overlay-play" className="gm-anim-up">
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
          </div>
        ) : (
          <>
            {/* Keep-Alive Tabs: mounted lazily once and never destroyed on tab switch = 0ms lag! */}
            {visitedTabs.play && (
              <div className={tab === 'play' ? tabAnimClass : 'hidden'}>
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
              </div>
            )}
            {visitedTabs.friends && (
              <div className={tab === 'friends' ? tabAnimClass : 'hidden'}>
                <FriendsScreen
                  user={user}
                  lang={lang}
                  botUsername={botUsername}
                  onOpenGame={(g) => setLiveGame(g)}
                />
              </div>
            )}
            {visitedTabs.puzzles && (
              <div className={tab === 'puzzles' ? tabAnimClass : 'hidden'}>
                <PuzzlesScreen
                  user={user}
                  lang={lang}
                  onUserUpdated={setUser}
                  onGoToShop={() => selectTab('shop')}
                />
              </div>
            )}
            {visitedTabs.shop && (
              <div className={tab === 'shop' ? tabAnimClass : 'hidden'}>
                <ShopScreen user={user} lang={lang} onUserUpdated={setUser} />
              </div>
            )}
            {visitedTabs.profile && (
              <div className={tab === 'profile' ? tabAnimClass : 'hidden'}>
                <ProfileScreen
                  user={user}
                  lang={lang}
                  onChangeLanguage={handleChangeLanguage}
                  onSwitchDevPersona={handleSwitchDevPersona}
                  onLaunchAnalysis={handleLaunchAnalysis}
                  onGoToShop={() => selectTab('shop')}
                />
              </div>
            )}
          </>
        )}
      </main>

      {!inOverlayScreen && (
        <nav className="floating-nav fixed inset-x-0 bottom-0 z-40 pb-[env(safe-area-inset-bottom,0px)]">
          <div className="relative mx-auto grid max-w-[460px] grid-cols-5 px-2 py-2">
            {/* Hardware-composited sliding obsidian pill — zero FLIP reflows */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-3 left-2 flex justify-center transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]"
              style={{
                width: 'calc((100% - 16px) / 5)',
                transform: `translate3d(${TAB_ORDER.indexOf(tab) * 100}%, 0, 0)`,
              }}
            >
              <div className="h-7 w-12 rounded-full bg-[#0A0A0D] shadow-[0_3px_10px_rgba(10,10,13,0.20)]" />
            </div>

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
                  className="pressable relative z-10 flex flex-col items-center gap-1 rounded-2xl py-1"
                >
                  <div className="flex h-7 w-12 items-center justify-center rounded-full">
                    <span
                      className={`flex items-center justify-center transition-colors duration-150 ${
                        active ? 'text-white' : 'text-[#686D78]'
                      }`}
                    >
                      <Icon
                        className="h-[19px] w-[19px]"
                        weight={active ? 'fill' : 'duotone'}
                      />
                    </span>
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
                      className="absolute top-0.5 right-3 h-2.5 w-2.5 text-[#0066FF]"
                      weight="fill"
                    />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
