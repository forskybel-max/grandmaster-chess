import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from '@phosphor-icons/react';
import { haptics } from '../../lib/telegram';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

export function BottomSheet({ open, onClose, title, children }: BottomSheetProps) {
  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, pointerEvents: 'none' }}
          transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}
          onClick={onClose}
          className="fixed inset-0 z-[60] flex items-end justify-center bg-black/42 backdrop-blur-[5px]"
        >
          <motion.div
            initial={{ y: '100%', scale: 0.985 }}
            animate={{ y: 0, scale: 1 }}
            exit={{ y: '100%', scale: 0.99 }}
            transition={{ type: 'spring', bounce: 0, duration: 0.36 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.06, bottom: 0.45 }}
            onDragEnd={(_e, info) => {
              if (info.offset.y > 84 || info.velocity.y > 360) {
                haptics.light();
                onClose();
              }
            }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="w-full max-w-[460px] rounded-t-[28px] border-t border-black/8 bg-white px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] shadow-[0_-18px_52px_rgba(10,10,13,0.20)]"
          >
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-black/15" />

            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-[#0A0A0D]">{title}</h3>
              <button
                type="button"
                aria-label="Close"
                onClick={() => {
                  haptics.light();
                  onClose();
                }}
                className="pressable flex h-8 w-8 items-center justify-center rounded-full bg-[#F5F5F7] text-[#686D78]"
              >
                <X className="h-4 w-4" weight="bold" />
              </button>
            </div>

            <div className="max-h-[78dvh] overflow-y-auto overscroll-contain">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
