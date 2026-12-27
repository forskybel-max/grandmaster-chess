import type { ReactNode } from 'react';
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

/**
 * Hardware-composited CSS translate3d segmented control.
 * Zero JS layout measurements (no FLIP reflows), 100% interruptible on the browser compositor thread.
 */
export function SlidingTabs<T extends string>({
  options,
  value,
  onChange,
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
              className={`pressable shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors duration-150 ${
                active
                  ? 'bg-[#0A0A0D] text-white shadow-[0_3px_10px_rgba(10,10,13,0.16)]'
                  : 'surface-pill text-[#686D78]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5">
                {opt.icon}
                {opt.label}
              </span>
            </button>
          );
        })}
      </div>
    );
  }

  const activeIdx = Math.max(
    0,
    options.findIndex((o) => o.value === value)
  );
  const count = Math.max(1, options.length);

  const trackClass =
    variant === 'dark'
      ? 'bg-white/[0.08] border border-white/10'
      : 'bg-[#ECEEF2] border border-black/[0.04]';

  const pillClass =
    variant === 'ink'
      ? 'bg-[#0A0A0D] shadow-[0_2px_8px_rgba(10,10,13,0.20)]'
      : variant === 'dark'
        ? 'bg-white/18 border border-white/20'
        : 'bg-white shadow-[0_1px_4px_rgba(10,10,13,0.08)]';

  const activeText =
    variant === 'ink' || variant === 'dark' ? 'text-white' : 'text-[#0A0A0D]';
  const inactiveText = variant === 'dark' ? 'text-white/65' : 'text-[#686D78]';

  const padClass =
    size === 'sm' ? 'py-1.5 px-2.5 text-[11px] rounded-xl' : 'py-2.5 px-3 text-xs rounded-xl';

  return (
    <div className={`relative rounded-2xl p-1 ${trackClass} ${className}`}>
      {/* Pure GPU-composited sliding active pill */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-1 left-1 rounded-xl transition-transform duration-200 ease-[cubic-bezier(0.23,1,0.32,1)]"
        style={{
          width: `calc((100% - 8px) / ${count})`,
          transform: `translate3d(${activeIdx * 100}%, 0, 0)`,
        }}
      >
        <div className={`h-full w-full rounded-xl ${pillClass}`} />
      </div>

      <div
        className="relative z-10 grid"
        style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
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
              className={`flex items-center justify-center gap-1.5 font-bold transition-colors duration-150 ${padClass} ${
                active ? activeText : inactiveText
              }`}
            >
              <span className="inline-flex items-center justify-center gap-1.5 truncate">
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
    </div>
  );
}
