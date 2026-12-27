import { useEffect, useState } from 'react';
import {
  ChartLineUp,
  ClockCounterClockwise,
  CrownSimple,
  GlobeHemisphereWest,
  Sparkle,
  SpeakerHigh,
  SpeakerSlash,
  UserSwitch,
} from '@phosphor-icons/react';
import {
  t,
  type GameStateDTO,
  type Language,
  type MoveRecord,
  type PieceColor,
  type ProAnalyticsDTO,
  type UserProfile,
  type WalletTransactionDTO,
} from '@grandmaster/shared';
import { ScoreKeeper } from '../components/kinetic/ScoreKeeper';
import { TactileButton } from '../components/ui/TactileButton';
import { SlidingTabs } from '../components/ui/SlidingTabs';
import { ViewTransition } from '../components/ui/ViewTransition';
import { ProAnalyticsView } from '../components/profile/ProAnalyticsView';
import { CrystalIcon } from '../components/icons/BrandIcons';
import { api } from '../lib/api';
import { isSoundMuted, setSoundMuted } from '../lib/sound';
import { DEV_PERSONAS, getDevUserKey, haptics, isRealTelegram } from '../lib/telegram';

interface ProfileScreenProps {
  user: UserProfile;
  lang: Language;
  onChangeLanguage: (next: Language) => void;
  onSwitchDevPersona: (personaKey: string) => void;
  onLaunchAnalysis: (moves: MoveRecord[], orientation: PieceColor) => void;
  onGoToShop: () => void;
}

const PROFILE_TABS = ['games', 'analytics', 'wallet'] as const;
type ProfileTab = (typeof PROFILE_TABS)[number];

export function ProfileScreen({
  user,
  lang,
  onChangeLanguage,
  onSwitchDevPersona,
  onLaunchAnalysis,
  onGoToShop,
}: ProfileScreenProps) {
  const [history, setHistory] = useState<GameStateDTO[]>([]);
  const [txs, setTxs] = useState<WalletTransactionDTO[]>([]);
  const [analytics, setAnalytics] = useState<ProAnalyticsDTO | null>(null);
  const [tab, setTab] = useState<ProfileTab>('games');
  const [tabDir, setTabDir] = useState(0);
  const [muted, setMuted] = useState(isSoundMuted());
  const currentDevKey = getDevUserKey();

  useEffect(() => {
    api.getHistory().then((r) => setHistory(r.games)).catch(() => {});
    api.getTransactions().then((r) => setTxs(r.transactions)).catch(() => {});
    api.getAnalytics().then((r) => setAnalytics(r.analytics)).catch(() => {});
  }, [user.id]);

  const winrate =
    user.gamesPlayed > 0 ? Math.round((user.gamesWon / user.gamesPlayed) * 100) : 0;

  return (
    <div className="flex flex-col gap-4 pb-28">
      <div className="surface-card flex items-center justify-between rounded-2xl p-4">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-12 w-12 items-center justify-center rounded-full bg-[#0A0A0D] font-display text-lg font-bold text-white ${user.equippedFrame.replace('_', '-')}`}
          >
            {user.firstName[0]}
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="font-display text-base font-bold text-[#0A0A0D]">{user.firstName}</h1>
              {user.isPro && (
                <span className="inline-flex items-center gap-0.5 rounded-md bg-[#0A0A0D] px-1.5 py-0.5 font-mono-tabular text-[9px] font-bold text-white">
                  <CrownSimple className="h-2.5 w-2.5" weight="fill" /> PRO
                </span>
              )}
            </div>
            <p className="text-xs text-[#686D78]">
              {user.username ? `@${user.username}` : `ID ${user.telegramId}`}
            </p>
          </div>
        </div>

        <div className="flex gap-1.5">
          <TactileButton
            variant="secondary"
            size="sm"
            icon={<GlobeHemisphereWest className="h-4 w-4 text-[#0066FF]" weight="duotone" />}
            onClick={() => {
              haptics.select();
              onChangeLanguage(lang === 'ru' ? 'en' : 'ru');
            }}
            className="px-2.5"
          >
            {lang.toUpperCase()}
          </TactileButton>
          <button
            type="button"
            aria-label="Toggle sound"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              setSoundMuted(next);
              haptics.light();
            }}
            className="btn-tactile btn-tactile-secondary flex h-9 w-9 items-center justify-center rounded-xl text-[#0A0A0D]"
          >
            {muted ? (
              <SpeakerSlash className="h-[18px] w-[18px] text-[#989DA8]" weight="duotone" />
            ) : (
              <SpeakerHigh className="h-[18px] w-[18px] text-[#0A0A0D]" weight="duotone" />
            )}
          </button>
        </div>
      </div>

      {/* Unified Swiss Metrics Table */}
      <div className="surface-card divide-y divide-black/[0.06] overflow-hidden rounded-2xl">
        <div className="grid grid-cols-4 divide-x divide-black/[0.06]">
          {[
            { label: 'Bullet', elo: user.eloBullet },
            { label: 'Blitz', elo: user.eloBlitz },
            { label: 'Rapid', elo: user.eloRapid },
            { label: 'Daily', elo: user.eloDaily },
          ].map((item) => (
            <div key={item.label} className="py-3 text-center">
              <p className="text-[10px] font-medium text-[#686D78]">{item.label}</p>
              <div className="mt-1 flex justify-center">
                <ScoreKeeper value={item.elo} size="sm" />
              </div>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-3 divide-x divide-black/[0.06]">
          <div className="py-3 text-center">
            <p className="text-[10px] font-medium text-[#686D78]">{t(lang, 'games')}</p>
            <p className="mt-1 font-mono-tabular text-sm font-bold text-[#0A0A0D]">{user.gamesPlayed}</p>
          </div>
          <div className="py-3 text-center">
            <p className="text-[10px] font-medium text-[#686D78]">{t(lang, 'winrate')}</p>
            <p className="mt-1 font-mono-tabular text-sm font-bold text-[#059669]">{winrate}%</p>
          </div>
          <div className="py-3 text-center">
            <p className="text-[10px] font-medium text-[#686D78]">{t(lang, 'crystals')}</p>
            <p className="mt-1 inline-flex items-center gap-1 font-mono-tabular text-sm font-bold text-[#0066FF]">
              <CrystalIcon className="h-3.5 w-3.5" />
              {user.crystals.toLocaleString('ru-RU')}
            </p>
          </div>
        </div>
      </div>

      {!isRealTelegram() && (
        <div className="surface-card rounded-2xl p-3.5">
          <div className="mb-2.5 flex items-center gap-1.5 text-xs font-bold text-[#0A0A0D]">
            <UserSwitch className="h-4 w-4 text-[#0066FF]" weight="duotone" />
            {lang === 'ru'
              ? 'Dev-симулятор (переключить аккаунт для 2-вкладочного PvP)'
              : 'Dev Simulator (switch account for 2-tab PvP)'}
          </div>
          <SlidingTabs
            layoutId="dev-persona-pill"
            variant="ink"
            size="sm"
            value={currentDevKey}
            onChange={onSwitchDevPersona}
            options={DEV_PERSONAS.map((p) => ({
              value: p.key,
              label: p.label.split(' ')[0],
            }))}
          />
        </div>
      )}

      <SlidingTabs
        layoutId="profile-tab-pill"
        size="sm"
        value={tab}
        onChange={(next) => {
          setTabDir(PROFILE_TABS.indexOf(next) > PROFILE_TABS.indexOf(tab) ? 1 : -1);
          setTab(next);
        }}
        options={[
          {
            value: 'games',
            label: lang === 'ru' ? 'Партии' : 'Games',
            icon: (
              <ClockCounterClockwise
                className="h-3.5 w-3.5"
                weight={tab === 'games' ? 'bold' : 'duotone'}
              />
            ),
          },
          {
            value: 'analytics',
            label: lang === 'ru' ? 'Аналитика' : 'Stats',
            icon: (
              <ChartLineUp
                className="h-3.5 w-3.5 text-[#0066FF]"
                weight={tab === 'analytics' ? 'fill' : 'duotone'}
              />
            ),
          },
          {
            value: 'wallet',
            label: lang === 'ru' ? 'Операции' : 'Ledger',
            icon: <CrystalIcon className="h-3.5 w-3.5 text-[#0066FF]" />,
          },
        ]}
      />

      <ViewTransition viewKey={tab} direction={tabDir} distance={14}>
        {tab === 'analytics' ? (
          <ProAnalyticsView
            analytics={analytics}
            isPro={user.isPro}
            lang={lang}
            onGoToShop={onGoToShop}
          />
        ) : tab === 'games' ? (
          history.length === 0 ? (
            <div className="surface-card rounded-2xl p-6 text-center text-xs text-[#686D78]">
              {lang === 'ru' ? 'Завершённых партий пока нет.' : 'No finished matches yet.'}
            </div>
          ) : (
            <div className="surface-card divide-y divide-black/[0.06] overflow-hidden rounded-2xl">
              {history.map((g) => {
                const myColor: PieceColor = g.black?.id === user.id ? 'b' : 'w';
                const opp = myColor === 'w' ? g.black : g.white;
                const won = g.winnerId === user.id;
                const draw = g.winnerId === null;
                return (
                  <div key={g.id} className="flex items-center justify-between px-4 py-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            draw ? 'bg-[#989DA8]' : won ? 'bg-[#10B981]' : 'bg-[#F43F5E]'
                          }`}
                        />
                        <span className="text-sm font-bold text-[#0A0A0D]">
                          vs {opp?.firstName || 'AI Bot'}
                        </span>
                        <span className="font-mono-tabular text-[10px] font-semibold text-[#686D78] uppercase">
                          {g.category}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono-tabular text-[11px] text-[#686D78]">
                        {g.moves.length} {lang === 'ru' ? 'ходов' : 'plies'}
                        {g.stakeCrystals > 0 ? ` • ${g.stakeCrystals}` : ''}
                      </p>
                    </div>

                    {g.moves.length > 0 && (
                      <TactileButton
                        variant="subtle"
                        size="sm"
                        icon={<Sparkle className="h-3.5 w-3.5" weight="fill" />}
                        onClick={() => onLaunchAnalysis(g.moves, myColor)}
                      >
                        Live Orb
                      </TactileButton>
                    )}
                  </div>
                );
              })}
            </div>
          )
        ) : txs.length === 0 ? (
          <div className="surface-card rounded-2xl p-6 text-center text-xs text-[#686D78]">
            {lang === 'ru' ? 'Операций пока нет.' : 'No transactions yet.'}
          </div>
        ) : (
          <div className="surface-card divide-y divide-black/[0.06] overflow-hidden rounded-2xl">
            {txs.map((tx) => (
              <div key={tx.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-[#0A0A0D]">{tx.description}</p>
                  <p className="text-[10px] text-[#686D78]">
                    {new Date(tx.createdAt).toLocaleString(lang === 'ru' ? 'ru-RU' : 'en-US')}
                  </p>
                </div>
                <span
                  className={`shrink-0 font-mono-tabular text-xs font-bold ${
                    tx.amount >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
                  }`}
                >
                  {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                </span>
              </div>
            ))}
          </div>
        )}
      </ViewTransition>
    </div>
  );
}
