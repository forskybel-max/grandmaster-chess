import type { ReactNode } from 'react';

interface ViewTransitionProps {
  viewKey: string | number;
  direction?: number;
  children: ReactNode;
  className?: string;
  distance?: number;
}

/**
 * Pure GPU-composited CSS @keyframes view transition.
 * Runs off the main JS thread so transitions stay fluid at 60/120fps on Android Telegram WebView.
 */
export function ViewTransition({
  viewKey,
  direction = 0,
  children,
  className = '',
}: ViewTransitionProps) {
  const animClass =
    direction > 0 ? 'gm-anim-right' : direction < 0 ? 'gm-anim-left' : 'gm-anim-up';

  return (
    <div key={viewKey} className={`w-full ${animClass} ${className}`}>
      {children}
    </div>
  );
}

interface SmoothBannerProps {
  show: boolean;
  children: ReactNode;
  className?: string;
}

/** Lightweight GPU-composited banner reveal */
export function SmoothBanner({ show, children, className = '' }: SmoothBannerProps) {
  if (!show) return null;
  return <div className={`gm-anim-up ${className}`}>{children}</div>;
}
