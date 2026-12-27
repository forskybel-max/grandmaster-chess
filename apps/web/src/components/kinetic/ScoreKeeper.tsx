import { AnimatePresence, motion } from 'motion/react';

interface ScoreKeeperProps {
  value: number | string;
  prefix?: string;
  suffix?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  accent?: 'default' | 'gold' | 'crystal' | 'emerald' | 'coral' | 'white';
  tiled?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 'text-sm h-5',
  md: 'text-lg h-7',
  lg: 'text-2xl h-8',
  xl: 'text-4xl h-11',
};

const COLOR_MAP = {
  default: 'text-[#0A0A0D]',
  gold: 'text-[#0A0A0D]',
  crystal: 'text-[#0066FF]',
  emerald: 'text-[#059669]',
  coral: 'text-[#E11D48]',
  white: 'text-white',
};

export function ScoreKeeper({
  value,
  prefix = '',
  suffix = '',
  size = 'md',
  accent = 'default',
  tiled = false,
  className = '',
}: ScoreKeeperProps) {
  const formatted =
    typeof value === 'number' ? value.toLocaleString('ru-RU') : String(value);
  const chars = formatted.split('');

  return (
    <span
      className={`inline-flex items-center font-mono-tabular font-bold tracking-tight ${SIZE_MAP[size]} ${COLOR_MAP[accent]} ${className}`}
    >
      {prefix && <span className="mr-0.5 opacity-80">{prefix}</span>}
      <span className={`inline-flex items-center ${tiled ? 'gap-0.5' : ''}`}>
        {chars.map((char, idx) => {
          const isSpace = char === ' ' || char === '\u00A0';
          return (
            <span
              key={`${idx}-${chars.length}`}
              className={`relative inline-flex items-center justify-center overflow-hidden ${
                tiled && !isSpace
                  ? 'rounded-lg border border-black/8 bg-[#F5F5F7] px-1.5 py-0.5 shadow-[inset_0_-1px_0_rgba(0,0,0,0.06)]'
                  : ''
              }`}
              style={{ minWidth: isSpace ? '0.28em' : tiled ? '0.84em' : '0.6em' }}
            >
              {tiled && !isSpace && (
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-black/[0.06]"
                />
              )}
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={char}
                  initial={{ y: '70%', opacity: 0, filter: 'blur(2px)' }}
                  animate={{ y: '0%', opacity: 1, filter: 'blur(0px)' }}
                  exit={{ y: '-70%', opacity: 0, filter: 'blur(2px)' }}
                  transition={{ type: 'spring', bounce: 0, duration: 0.28 }}
                  className="inline-block leading-none"
                >
                  {char}
                </motion.span>
              </AnimatePresence>
            </span>
          );
        })}
      </span>
      {suffix && <span className="ml-1 opacity-80">{suffix}</span>}
    </span>
  );
}
