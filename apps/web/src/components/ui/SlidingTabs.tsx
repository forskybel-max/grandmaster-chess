import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { haptics } from '../../lib/telegram';

export interface SlidingTabOption<T extends string> {
  value: T;
  label: string;
  icon?: ReactNode;
  badge?: string;
}

interface SlidingTabsProps<T extends string> {
  options: SlidingTabOption<T>[];
  value: T;
  onChange: (next: T) => void;
  layoutId: string;
  variant?: 'segmented' | 'ink' | 'dark' | 'pills';
  size?: 'sm' | 'md';
  className?: string;
}

const SPRING_PILL = {
  type: 'spring' as const,
  bounce: 0.12,
  duration: 0.34,
};

export function SlidingTabs<T extends string>({
  options,
  value,
  onChange,
  layoutId,
  variant = 'segmented',
  size = 'md',
  className = '',
}: SlidingTabsProps<T>) {
  if (variant === 'pills') {
    return (
      <div className={`no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 ${className}`}>
        {options.map((opt) => {
          const active = opt.value === value;
          return (
            <button
              key={opt.value}
              type="button"
              onClick={() => {
                if (opt.value !== value) {
                  haptics.select();
                  onChange(opt.value);
                }
              }}
              className={`relative shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors duration-150 ${
                active ? 'text-white' : 'surface-pill text-[#686D78]'
              }`}
            >
              {active && (
                <motion.span
                  layoutId={layoutId}
                  transition={SPRING_PILL}
                  className="absolute inset-0 rounded-full bg-[#0A0A0D] shadow-[0_4px_12px_rgba(10,10,13,0.18)]"
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1.5">
                {opt.icon}
                {opt.label}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  const trackClass =
    variant === 'dark'
      ? 'bg-white/[0.08] border border-white/10'
      : 'bg-[#ECEEF2] border border-black/[0.04]';

  const pillClass =
    variant === 'ink'
      ? 'bg-[#0A0A0D] shadow-[0_3px_10px_rgba(10,10,13,0.22)]'
      : variant === 'dark'
        ? 'bg-white/18 border border-white/20 shadow-[0_2px_10px_rgba(0,0,0,0.25)]'
        : 'bg-white shadow-[0_2px_8px_rgba(10,10,13,0.08),0_1px_2px_rgba(10,10,13,0.05)]';

  const activeText =
    variant === 'ink' || variant === 'dark' ? 'text-white' : 'text-[#0A0A0D]';
  const inactiveText =
    variant === 'dark' ? 'text-white/65' : 'text-[#686D78]';

  const padClass = size === 'sm' ? 'py-1.5 px-2.5 text-[11px] rounded-xl' : 'py-2.5 px-3 text-xs rounded-xl';

  return (
    <div
      className={`grid gap-1 rounded-2xl p-1 ${trackClass} ${className}`}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => {
              if (opt.value !== value) {
                haptics.select();
                onChange(opt.value);
              }
            }}
            className={`relative flex items-center justify-center gap-1.5 font-bold transition-colors duration-150 ${padClass} ${
              active ? activeText : inactiveText
            }`}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                transition={SPRING_PILL}
                className={`absolute inset-0 rounded-xl ${pillClass}`}
              />
            )}
            <span className="relative z-10 inline-flex items-center justify-center gap-1.5 truncate">
              {opt.icon}
              <span className="truncate">{opt.label}</span>
              {opt.badge && (
                <span className="rounded-md bg-[#10B981]/20 px-1 py-0.5 font-mono-tabular text-[9px] font-bold text-[#059669]">
                  {opt.badge}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}
