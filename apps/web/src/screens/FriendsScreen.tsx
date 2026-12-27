import { useEffect, useState } from 'react';
import {
  CrownSimple,
  Lightning,
  PaperPlaneTilt,
  Sword,
  Trophy,
  UsersThree,
} from '@phosphor-icons/react';
import {
  t,
  type FriendH2H,
  type GameStateDTO,
  type Language,
  type LeaderboardEntry,
  type TimeControlCategory,
  type UserProfile,
} from '@grandmaster/shared';
import { toast } from 'sonner';
import { ScoreKeeper } from '../components/kinetic/ScoreKeeper';
import { TactileButton } from '../components/ui/TactileButton';
import { SlidingTabs } from '../components/ui/SlidingTabs';
import { ViewTransition } from '../components/ui/ViewTransition';
import { api } from '../lib/api';
import { haptics, shareInviteInTelegram, triggerInlineChallenge } from '../lib/telegram';

interface FriendsScreenProps {
  user: UserProfile;
  lang: Language;
  botUsername: string;
  onOpenGame: (game: GameStateDTO) => void;
}

const BOARD_CAT_ORDER: (TimeControlCategory | 'puzzles')[] = ['blitz', 'bullet', 'rapid', 'puzzles'];

export function FriendsScreen({ user, lang, botUsername, onOpenGame }: FriendsScreenProps) {
  const [segment, setSegment] = useState<'friends' | 'leaderboard'>('friends');
  const [segmentDir, setSegmentDir] = useState(0);
  const [friends, setFriends] = useState<FriendH2H[]>([]);
  const [boardCategory, setBoardCategory] = useState<TimeControlCategory | 'puzzles'>('blitz');
  const [boardDir, setBoardDir] = useState(0);
  const [leaderboardsByCat, setLeaderboardsByCat] = useState<
    Partial<Record<TimeControlCategory | 'puzzles', LeaderboardEntry[]>>
  >({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .getFriends()
      .then((res) => setFriends(res.friends))
      .catch(() => {})
      .finally(() => setLoading(false));

    // Preload all 4 club league categories in parallel so tab switches are instant with zero double-jump
    Promise.all(
      BOARD_CAT_ORDER.map(async (cat) => {
        try {
          const res = await api.getLeaderboard(cat);
          return [cat, res.entries] as const;
        } catch {
          return [cat, [] as LeaderboardEntry[]] as const;
        }
      })
    ).then((pairs) => {
      const next: Partial<Record<TimeControlCategory | 'puzzles', LeaderboardEntry[]>> = {};
      for (const [cat, entries] of pairs) next[cat] = entries;
      setLeaderboardsByCat(next);
    });
  }, []);

  const leaderboard = leaderboardsByCat[boardCategory] ?? [];

  const handleSegmentChange = (next: 'friends' | 'leaderboard') => {
    setSegmentDir(next === 'leaderboard' ? 1 : -1);
    setSegment(next);
  };

  const handleBoardCatChange = (next: TimeControlCategory | 'puzzles') => {
    setBoardDir(BOARD_CAT_ORDER.indexOf(next) > BOARD_CAT_ORDER.indexOf(boardCategory) ? 1 : -1);
    setBoardCategory(next);
  };

  const handleQuickChallenge = async (friendName?: string) => {
    haptics.medium();
    try {
      const res = await api.createInvite('blitz_3_2', 0);
      const text = friendName
        ? lang === 'ru'
          ? `${friendName}, заходи на реванш в GRANDMASTER (Блиц 3+2)`
          : `${friendName}, join my GRANDMASTER rematch (Blitz 3+2)`
        : lang === 'ru'
          ? 'Присоединяйся в шахматный клуб GRANDMASTER в Telegram'
          : 'Join me in GRANDMASTER Chess Club on Telegram';
      shareInviteInTelegram(res.shareUrl, text);
      onOpenGame(res.game);
    } catch (err) {
      toast.error((err as Error).message);
    }
  };

  return (
    <div className="flex flex-col gap-4 pb-28">
      <div className="pt-1">
        <h1 className="font-display text-xl font-bold text-[#0A0A0D]">
          {segment === 'friends' ? t(lang, 'friends_title') : lang === 'ru' ? 'Лига клуба' : 'Club League'}
        </h1>
      </div>

      {/* Spring-Sliding Native iOS Segmented Control */}
      <SlidingTabs
        layoutId="friends-segment-pill"
        value={segment}
        onChange={handleSegmentChange}
        options={[
          {
            value: 'friends',
            label: t(lang, 'nav_friends'),
            icon: <UsersThree className="h-4 w-4" weight={segment === 'friends' ? 'fill' : 'duotone'} />,
          },
          {
            value: 'leaderboard',
            label: lang === 'ru' ? 'Лига клуба' : 'Leaderboard',
            icon: <Trophy className="h-4 w-4" weight={segment === 'leaderboard' ? 'fill' : 'duotone'} />,
          },
        ]}
      />

      <ViewTransition viewKey={segment} direction={segmentDir} distance={18}>
        {segment === 'friends' ? (
          <div className="flex flex-col gap-4">
            <div className="surface-card flex flex-col gap-3 rounded-2xl p-4">
              <p className="text-xs leading-relaxed text-[#686D78]">
                {t(lang, 'inline_hint').replace('@bot', `@${botUsername}`)}
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                <TactileButton
                  variant="accent"
                  size="md"
                  icon={<PaperPlaneTilt className="h-4 w-4" weight="fill" />}
                  onClick={() => handleQuickChallenge()}
                >
                  {lang === 'ru' ? 'Пригласить' : 'Invite TG'}
                </TactileButton>
                <TactileButton
                  variant="secondary"
                  size="md"
                  icon={<Lightning className="h-4 w-4 text-[#0066FF]" weight="duotone" />}
                  onClick={() => {
                    haptics.light();
                    const ok = triggerInlineChallenge('');
                    if (!ok) toast.info(`@${botUsername}`);
                  }}
                >
                  @{botUsername.slice(0, 11)}
                </TactileButton>
              </div>
            </div>

            {loading ? (
              <div className="surface-card rounded-2xl p-6 text-center text-xs text-[#686D78]">...</div>
            ) : friends.length === 0 ? (
              <div className="surface-card flex flex-col items-center gap-2.5 rounded-2xl p-8 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F5F5F7] text-[#686D78]">
                  <Sword className="h-6 w-6" weight="duotone" />
                </div>
                <p className="max-w-xs text-xs leading-relaxed text-[#686D78]">{t(lang, 'no_friends')}</p>
              </div>
            ) : (
              <div className="surface-card divide-y divide-black/[0.06] overflow-hidden rounded-2xl">
                {friends.map((row) => (
                  <div key={row.friend.id} className="flex items-center justify-between gap-3 px-4 py-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="relative shrink-0">
                        <div
                          className={`flex h-10 w-10 items-center justify-center rounded-full bg-[#F5F5F7] text-sm font-bold text-[#0A0A0D] ${row.friend.equippedFrame.replace('_', '-')}`}
                        >
                          {row.friend.firstName[0]}
                        </div>
                        {row.online && (
                          <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-[#10B981]" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-[#0A0A0D]">
                            {row.friend.firstName}
                          </span>
                          {row.friend.isPro && (
                            <CrownSimple className="h-3.5 w-3.5 shrink-0 text-[#0A0A0D]" weight="fill" />
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-2">
                          <ScoreKeeper
                            tiled
                            value={`${row.myWins}:${row.friendWins}`}
                            size="sm"
                            accent={row.myWins >= row.friendWins ? 'emerald' : 'coral'}
                          />
                          <span className="font-mono-tabular text-[11px] text-[#686D78]">
                            ELO {row.friend.elo}
                          </span>
                        </div>
                      </div>
                    </div>
                    <TactileButton
                      variant="primary"
                      size="sm"
                      onClick={() => handleQuickChallenge(row.friend.firstName)}
                      className="shrink-0"
                    >
                      {t(lang, 'challenge')}
                    </TactileButton>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-3.5">
            <SlidingTabs
              layoutId="leaderboard-cat-pill"
              variant="ink"
              size="sm"
              value={boardCategory}
              onChange={handleBoardCatChange}
              options={[
                { value: 'blitz', label: lang === 'ru' ? 'Блиц' : 'Blitz' },
                { value: 'bullet', label: lang === 'ru' ? 'Пуля' : 'Bullet' },
                { value: 'rapid', label: lang === 'ru' ? 'Рапид' : 'Rapid' },
                { value: 'puzzles', label: lang === 'ru' ? 'Задачи' : 'Puzzles' },
              ]}
            />

            <ViewTransition viewKey={boardCategory} direction={boardDir} distance={12}>
              <div className="surface-card divide-y divide-black/[0.06] overflow-hidden rounded-2xl">
                {leaderboard.map((entry) => {
                  const isMe = entry.id === user.id;
                  return (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between px-4 py-3 ${
                        isMe ? 'bg-[#0066FF]/[0.06]' : ''
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span
                          className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono-tabular text-xs font-bold ${
                            entry.rank === 1
                              ? 'bg-[#0A0A0D] text-white'
                              : entry.rank === 2
                                ? 'bg-[#ECEEF2] text-[#0A0A0D]'
                                : entry.rank === 3
                                  ? 'bg-[#F5F5F7] text-[#686D78]'
                                  : 'text-[#989DA8]'
                          }`}
                        >
                          {entry.rank}
                        </span>

                        <div
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F5F5F7] text-xs font-bold text-[#0A0A0D] ${entry.equippedFrame.replace('_', '-')}`}
                        >
                          {entry.firstName[0]}
                        </div>

                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-sm font-bold text-[#0A0A0D]">
                              {entry.firstName}
                            </span>
                            {entry.isPro && (
                              <CrownSimple className="h-3.5 w-3.5 shrink-0 text-[#0A0A0D]" weight="fill" />
                            )}
                          </div>
                          <span className="font-mono-tabular text-[10px] text-[#686D78]">
                            {entry.gamesPlayed}{' '}
                            {lang === 'ru'
                              ? entry.gamesPlayed % 10 === 1 && entry.gamesPlayed % 100 !== 11
                                ? 'партия'
                                : entry.gamesPlayed % 10 >= 2 &&
                                    entry.gamesPlayed % 10 <= 4 &&
                                    (entry.gamesPlayed % 100 < 10 || entry.gamesPlayed % 100 >= 20)
                                  ? 'партии'
                                  : 'партий'
                              : 'games'}{' '}
                            • {entry.winrate}%
                          </span>
                        </div>
                      </div>

                      <span className="font-mono-tabular text-sm font-bold text-[#0A0A0D]">
                        {entry.elo.toLocaleString('ru-RU')}
                      </span>
                    </div>
                  );
                })}
              </div>
            </ViewTransition>
          </div>
        )}
      </ViewTransition>
    </div>
  );
}
