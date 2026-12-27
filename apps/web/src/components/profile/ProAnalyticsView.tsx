import { useState } from 'react';
import { CrownSimple, Fire, TrendUp, Trophy } from '@phosphor-icons/react';
import type { Language, ProAnalyticsDTO } from '@grandmaster/shared';
import { TactileButton } from '../ui/TactileButton';

interface ProAnalyticsViewProps {
  analytics: ProAnalyticsDTO | null;
  isPro: boolean;
  lang: Language;
  onGoToShop: () => void;
}

export function ProAnalyticsView({ analytics, isPro, lang, onGoToShop }: ProAnalyticsViewProps) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);

  if (!analytics) {
    return (
      <div className="surface-card rounded-2xl p-6 text-center text-xs text-[#686D78]">
        {lang === 'ru' ? 'Загрузка аналитики...' : 'Loading analytics...'}
      </div>
    );
  }

  const pts = analytics.eloHistory;
  const minElo = Math.min(...pts.map((p) => p.elo)) - 20;
  const maxElo = Math.max(...pts.map((p) => p.elo)) + 20;
  const span = Math.max(40, maxElo - minElo);

  const W = 340;
  const H = 112;
  const padX = 12;
  const padY = 14;

  const coords = pts.map((p, idx) => {
    const x =
      pts.length === 1
        ? W / 2
        : padX + (idx / Math.max(1, pts.length - 1)) * (W - padX * 2);
    const y = padY + (1 - (p.elo - minElo) / span) * (H - padY * 2);
    return { x, y, ...p };
  });

  const linePath = coords
    .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
    .join(' ');
  const areaPath =
    coords.length > 1
      ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${H} L ${coords[0].x.toFixed(1)} ${H} Z`
      : '';

  const inspected =
    activeIdx !== null && coords[activeIdx] ? coords[activeIdx] : coords[coords.length - 1];
  const totalDelta =
    pts.length >= 2 ? pts[pts.length - 1].elo - pts[0].elo : 0;

  const content = (
    <div className="flex flex-col gap-3">
      {/* ELO Trajectory Chart */}
      <div className="surface-card rounded-2xl p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="flex items-center gap-1.5 text-[11px] font-semibold text-[#686D78]">
              <TrendUp className="h-3.5 w-3.5 text-[#0066FF]" weight="bold" />
              {lang === 'ru' ? 'Динамика рейтинга ELO' : 'ELO Trajectory'}
            </p>
            <div className="mt-1 flex items-baseline gap-2">
              <span className="font-mono-tabular text-2xl font-bold text-[#0A0A0D]">
                {inspected.elo}
              </span>
              <span
                className={`font-mono-tabular text-xs font-bold ${
                  totalDelta >= 0 ? 'text-[#059669]' : 'text-[#E11D48]'
                }`}
              >
                {totalDelta >= 0 ? `+${totalDelta}` : totalDelta}
              </span>
            </div>
          </div>
          <span className="rounded-lg bg-[#F5F5F7] px-2 py-1 font-mono-tabular text-[10px] font-bold text-[#686D78]">
            {inspected.label}
          </span>
        </div>

        <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 h-28 w-full overflow-visible">
          <defs>
            <linearGradient id="gm-elo-area" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#0066FF" stopOpacity="0.22" />
              <stop offset="100%" stopColor="#0066FF" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {[0.25, 0.5, 0.75].map((f) => (
            <line
              key={f}
              x1={padX}
              x2={W - padX}
              y1={padY + f * (H - padY * 2)}
              y2={padY + f * (H - padY * 2)}
              stroke="rgba(10,10,13,0.06)"
              strokeDasharray="3 3"
            />
          ))}

          {areaPath && <path d={areaPath} fill="url(#gm-elo-area)" />}
          {coords.length > 1 && (
            <path
              d={linePath}
              fill="none"
              stroke="#0066FF"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {coords.map((c, idx) => {
            const isSel = inspected.x === c.x && inspected.y === c.y;
            return (
              <g
                key={`${c.date}-${idx}`}
                onClick={() => setActiveIdx(idx)}
                className="cursor-pointer"
              >
                <circle cx={c.x} cy={c.y} r="11" fill="transparent" />
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isSel ? 4.5 : 2.5}
                  fill={isSel ? '#0066FF' : '#FFFFFF'}
                  stroke="#0066FF"
                  strokeWidth="2"
                />
              </g>
            );
          })}
        </svg>
      </div>

      {/* Streaks & Best Win */}
      <div className="grid grid-cols-3 gap-2">
        <div className="surface-card rounded-2xl p-3 text-center">
          <Fire className="mx-auto h-4 w-4 text-[#F97316]" weight="fill" />
          <p className="mt-1 font-mono-tabular text-base font-bold text-[#0A0A0D]">
            {analytics.bestStreak}
          </p>
          <p className="text-[10px] font-medium text-[#686D78]">
            {lang === 'ru' ? 'Макс. серия' : 'Best Streak'}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-3 text-center">
          <Trophy className="mx-auto h-4 w-4 text-[#0066FF]" weight="duotone" />
          <p className="mt-1 font-mono-tabular text-base font-bold text-[#0A0A0D]">
            {analytics.bestWinOpponent ? analytics.bestWinOpponent.elo : '—'}
          </p>
          <p className="truncate text-[10px] font-medium text-[#686D78]">
            {analytics.bestWinOpponent
              ? analytics.bestWinOpponent.name
              : lang === 'ru'
                ? 'Топ победа'
                : 'Best Win'}
          </p>
        </div>

        <div className="surface-card rounded-2xl p-3 text-center">
          <span className="inline-block font-mono-tabular text-[11px] font-bold text-[#686D78]">
            AVG
          </span>
          <p className="mt-1 font-mono-tabular text-base font-bold text-[#0A0A0D]">
            {Math.ceil(analytics.avgPlies / 2)}
          </p>
          <p className="text-[10px] font-medium text-[#686D78]">
            {lang === 'ru' ? 'Ходов/партия' : 'Moves/game'}
          </p>
        </div>
      </div>

      {/* White vs Black Winrate Split */}
      <div className="surface-card flex flex-col gap-3 rounded-2xl p-4">
        <p className="text-xs font-bold text-[#0A0A0D]">
          {lang === 'ru' ? 'Результаты по цвету фигур' : 'Performance by Color'}
        </p>
        {(
          [
            {
              label: lang === 'ru' ? 'Белые' : 'White',
              dot: 'bg-white border border-black/25',
              stats: analytics.whiteStats,
            },
            {
              label: lang === 'ru' ? 'Чёрные' : 'Black',
              dot: 'bg-[#0A0A0D]',
              stats: analytics.blackStats,
            },
          ] as const
        ).map(({ label, dot, stats }) => {
          const total = Math.max(1, stats.games);
          const wPct = (stats.wins / total) * 100;
          const dPct = (stats.draws / total) * 100;
          const lPct = (stats.losses / total) * 100;
          return (
            <div key={label} className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-[#0A0A0D]">
                  <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
                  {label}
                  <span className="font-mono-tabular text-[11px] font-normal text-[#686D78]">
                    ({stats.games})
                  </span>
                </span>
                <span className="font-mono-tabular text-[11px] font-bold text-[#0A0A0D]">
                  {stats.wins}W / {stats.draws}D / {stats.losses}L • {stats.winrate}%
                </span>
              </div>
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#ECEEF2]">
                {stats.games > 0 && (
                  <>
                    <div style={{ width: `${wPct}%` }} className="bg-[#10B981]" />
                    <div style={{ width: `${dPct}%` }} className="bg-[#989DA8]" />
                    <div style={{ width: `${lPct}%` }} className="bg-[#F43F5E]" />
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Top Openings */}
      <div className="surface-card overflow-hidden rounded-2xl">
        <div className="border-b border-black/[0.06] px-4 py-3">
          <p className="text-xs font-bold text-[#0A0A0D]">
            {lang === 'ru' ? 'Твои дебюты' : 'Top Openings'}
          </p>
        </div>
        {analytics.topOpenings.length === 0 ? (
          <p className="px-4 py-5 text-center text-xs text-[#686D78]">
            {lang === 'ru'
              ? 'Сыграй пару партий, чтобы собрать статистику дебютов.'
              : 'Play a couple of games to populate your opening repertoire.'}
          </p>
        ) : (
          <div className="divide-y divide-black/[0.06]">
            {analytics.topOpenings.map((op) => (
              <div key={op.name.en} className="flex items-center justify-between gap-2 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#0A0A0D]">{op.name[lang]}</p>
                  <p className="mt-0.5 font-mono-tabular text-[10px] text-[#686D78]">
                    {op.wins}W • {op.draws}D • {op.losses}L
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-lg px-2 py-1 font-mono-tabular text-xs font-bold ${
                    op.winrate >= 55
                      ? 'bg-[#10B981]/12 text-[#059669]'
                      : 'bg-[#F5F5F7] text-[#0A0A0D]'
                  }`}
                >
                  {op.winrate}%
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  if (isPro) return content;

  return (
    <div className="relative">
      <div className="pointer-events-none select-none opacity-45 blur-[4px]">{content}</div>
      <div className="absolute inset-0 flex items-center justify-center p-4">
        <div className="surface-elevated flex w-full max-w-xs flex-col items-center gap-3 rounded-3xl p-5 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0A0A0D] text-white">
            <CrownSimple className="h-6 w-6" weight="fill" />
          </div>
          <div>
            <p className="font-display text-sm font-bold text-[#0A0A0D]">
              {lang === 'ru' ? 'PRO-аналитика открыта в подписке' : 'Unlock PRO Analytics'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[#686D78]">
              {lang === 'ru'
                ? 'График роста ELO, статистика дебютов, точность и 0% комиссии с побед.'
                : 'ELO chart, opening stats, winrate by color, and 0% match rake.'}
            </p>
          </div>
          <TactileButton
            variant="primary"
            size="md"
            fullWidth
            icon={<CrownSimple className="h-4 w-4" weight="fill" />}
            onClick={onGoToShop}
          >
            {lang === 'ru' ? 'Открыть GRANDMASTER PRO' : 'Get GRANDMASTER PRO'}
          </TactileButton>
        </div>
      </div>
    </div>
  );
}
