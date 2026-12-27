import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { CircleNotch } from '@phosphor-icons/react';

export type TactileVariant = 'primary' | 'accent' | 'secondary' | 'light' | 'subtle' | 'danger';
export type TactileSize = 'sm' | 'md' | 'lg';

interface TactileButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: TactileVariant;
  size?: TactileSize;
  icon?: ReactNode;
  trailingIcon?: ReactNode;
  loading?: boolean;
  /** Pass a changing key to blur-crossfade label/icon transitions cleanly */
  contentKey?: string | number;
  fullWidth?: boolean;
  children: ReactNode;
}

const VARIANT_CLASS: Record<TactileVariant, string> = {
  primary: 'btn-tactile-primary text-white',
  accent: 'btn-tactile-accent text-white',
  secondary: 'btn-tactile-secondary text-[#0A0A0D]',
  light: 'btn-tactile-light text-[#0A0A0D]',
  subtle: 'btn-tactile-subtle text-[#0066FF]',
  danger: 'btn-tactile-danger text-[#E11D48]',
};

const SIZE_CLASS: Record<TactileSize, string> = {
  sm: 'min-h-[36px] rounded-xl px-3.5 py-2 text-xs gap-1.5',
  md: 'min-h-[44px] rounded-[15px] px-4 py-2.5 text-[13px] gap-2',
  lg: 'min-h-[50px] rounded-2xl px-5 py-3.5 text-sm gap-2',
};

export function TactileButton({
  variant = 'primary',
  size = 'lg',
  icon,
  trailingIcon,
  loading = false,
  contentKey,
  fullWidth = false,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: TactileButtonProps) {
  const isDisabled = Boolean(disabled || loading);

  return (
    <button
      type={type}
      disabled={isDisabled}
      className={`btn-tactile relative inline-flex items-center justify-center overflow-hidden font-bold tracking-[-0.01em] select-none disabled:pointer-events-none disabled:opacity-45 ${
        VARIANT_CLASS[variant]
      } ${SIZE_CLASS[size]} ${fullWidth ? 'w-full' : ''} ${className}`}
      {...rest}
    >
      {/* Top optical specular rim highlight inspired by 21st.dev Glow & Pill buttons */}
      <span
        aria-hidden="true"
        className="btn-tactile-rim pointer-events-none absolute inset-x-3 top-0 h-[1px]"
      />
      {/* Subtle diagonal sheen sweep on press/hover */}
      <span
        aria-hidden="true"
        className="btn-tactile-sheen pointer-events-none absolute inset-0"
      />

      {contentKey !== undefined ? (
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={contentKey}
            initial={{ opacity: 0, y: 5, filter: 'blur(2px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -5, filter: 'blur(2px)' }}
            transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
            className="relative z-10 inline-flex items-center justify-center gap-2"
          >
            {loading ? (
              <CircleNotch className="h-4 w-4 animate-spin" weight="bold" />
            ) : (
              icon && <span className="inline-flex shrink-0 items-center">{icon}</span>
            )}
            <span className="truncate">{children}</span>
            {trailingIcon && !loading && (
              <span className="inline-flex shrink-0 items-center">{trailingIcon}</span>
            )}
          </motion.span>
        </AnimatePresence>
      ) : (
        <span className="relative z-10 inline-flex items-center justify-center gap-2">
          {loading ? (
            <CircleNotch className="h-4 w-4 animate-spin" weight="bold" />
          ) : (
            icon && <span className="inline-flex shrink-0 items-center">{icon}</span>
          )}
          <span className="truncate">{children}</span>
          {trailingIcon && !loading && (
            <span className="inline-flex shrink-0 items-center">{trailingIcon}</span>
          )}
        </span>
      )}
    </button>
  );
}
