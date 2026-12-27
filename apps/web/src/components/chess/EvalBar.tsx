import { motion } from 'motion/react';

interface EvalBarProps {
  evalCp: number;
  mateIn: number | null;
  orientation?: 'w' | 'b';
}

export function EvalBar({ evalCp, mateIn, orientation = 'w' }: EvalBarProps) {
  const isMateLike = mateIn !== null || Math.abs(evalCp) >= 9000;
  const whiteShare = isMateLike
    ? (mateIn !== null ? mateIn > 0 : evalCp > 0)
      ? 98
      : 2
    : Math.max(4, Math.min(96, 50 + 50 * (2 / (1 + Math.exp(-0.0038 * evalCp)) - 1)));

  const pawns = Math.max(-99, Math.min(99, evalCp / 100));
  const label = isMateLike
    ? mateIn !== null
      ? `M${Math.abs(mateIn)}`
      : '#'
    : Math.abs(pawns) >= 10
      ? `${pawns > 0 ? '+' : ''}${Math.round(pawns)}`
      : `${pawns >= 0 ? '+' : ''}${pawns.toFixed(1)}`;

  const topIsWhite = orientation === 'b';

  return (
    <div className="relative flex h-full w-6 flex-col overflow-hidden rounded-full border border-black/10 bg-[#1B1D24]">
      <motion.div
        animate={{ height: `${topIsWhite ? whiteShare : 100 - whiteShare}%` }}
        transition={{ type: 'spring', bounce: 0, duration: 0.42 }}
        className="w-full"
        style={{ backgroundColor: topIsWhite ? '#FFFFFF' : '#1B1D24' }}
      />
      <div
        className="flex-1 w-full"
        style={{ backgroundColor: topIsWhite ? '#1B1D24' : '#FFFFFF' }}
      />
      <span
        className="pointer-events-none absolute inset-x-0 text-center font-mono-tabular text-[9px] font-bold"
        style={{
          top: evalCp >= 0 ? (topIsWhite ? 4 : undefined) : topIsWhite ? undefined : 4,
          bottom: evalCp >= 0 ? (topIsWhite ? undefined : 4) : topIsWhite ? 4 : undefined,
          color: evalCp >= 0 ? '#0A0A0D' : '#FFFFFF',
        }}
      >
        {label}
      </span>
    </div>
  );
}
