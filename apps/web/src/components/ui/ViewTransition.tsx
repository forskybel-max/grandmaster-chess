import type { ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';

const EASE_OUT: [number, number, number, number] = [0.23, 1, 0.32, 1];

interface ViewTransitionProps {
  viewKey: string | number;
  direction?: number;
  children: ReactNode;
  className?: string;
  /** Subtle horizontal distance in px (default 14px) */
  distance?: number;
}

/**
 * Crisp, 100% interruptible GPU-only view transition (opacity + transform only).
 * Avoids mode="popLayout" and CSS filter layers so switching between tall and short screens
 * never causes end-of-transition layout shifts, scrollbar jumps, or left-edge clipping.
 */
export function ViewTransition({
  viewKey,
  direction = 0,
  children,
  className = '',
  distance = 14,
}: ViewTransitionProps) {
  return (
    <motion.div
      key={viewKey}
      initial={{
        opacity: 0,
        x: direction === 0 ? 0 : direction > 0 ? distance : -distance,
        y: direction === 0 ? 6 : 0,
      }}
      animate={{
        opacity: 1,
        x: 0,
        y: 0,
      }}
      transition={{
        duration: 0.21,
        ease: EASE_OUT,
      }}
      className={`w-full ${className}`}
    >
      {children}
    </motion.div>
  );
}

interface SmoothBannerProps {
  show: boolean;
  children: ReactNode;
  className?: string;
}

/** Smooth spring-in/out container for contextual pills, alerts, and reaction bars */
export function SmoothBanner({ show, children, className = '' }: SmoothBannerProps) {
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: -6, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -4, scale: 0.98, pointerEvents: 'none' }}
          transition={{ duration: 0.2, ease: EASE_OUT }}
          className={className}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
