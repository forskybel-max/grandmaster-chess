import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from '@phosphor-icons/react';
import { haptics } from '../../lib/telegram';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

/**
 * Native 60/120fps BottomSheet using pure GPU CSS transitions + ref-driven drag-to-dismiss.
 * Zero Framer Motion JS spring loop on Android Telegram WebView.
 */
export function BottomSheet({ open, onClose, title, children }: BottomSheetProps) {
  const [rendered, setRendered] = useState(open);
  const [visible, setVisible] = useState(false);
  const sheetRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({ active: false, startY: 0, deltaY: 0, startTime: 0 });

  useEffect(() => {
    if (open) {
      setRendered(true);
      const id = requestAnimationFrame(() => {
        requestAnimationFrame(() => setVisible(true));
      });
      return () => cancelAnimationFrame(id);
    } else {
      setVisible(false);
      const t = window.setTimeout(() => setRendered(false), 240);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  if (typeof document === 'undefined' || !rendered) return null;

  const onDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    dragRef.current = {
      active: true,
      startY: e.clientY,
      deltaY: 0,
      startTime: performance.now(),
    };
    if (sheetRef.current) {
      sheetRef.current.style.transition = 'none';
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const onDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active || !sheetRef.current) return;
    const raw = e.clientY - dragRef.current.startY;
    const y = raw < 0 ? raw * 0.14 : raw;
    dragRef.current.deltaY = raw;
    sheetRef.current.style.transform = `translate3d(0, ${y.toFixed(1)}px, 0)`;
  };

  const onDragEnd = () => {
    if (!dragRef.current.active || !sheetRef.current) return;
    dragRef.current.active = false;
    const elapsed = Math.max(16, performance.now() - dragRef.current.startTime);
    const velocity = (dragRef.current.deltaY / elapsed) * 1000;
    sheetRef.current.style.transition = '';
    sheetRef.current.style.transform = '';

    if (dragRef.current.deltaY > 84 || velocity > 380) {
      haptics.light();
      onClose();
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      className={`fixed inset-0 z-[60] flex items-end justify-center bg-black/45 transition-opacity duration-200 ease-out ${
        visible ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
    >
      <div
        ref={sheetRef}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{
          transform: visible ? 'translate3d(0, 0, 0)' : 'translate3d(0, 100%, 0)',
          transition: 'transform 260ms cubic-bezier(0.32, 0.72, 0, 1)',
        }}
        className="w-full max-w-[460px] rounded-t-[28px] border-t border-black/8 bg-white px-5 pt-3 pb-[calc(1.25rem+env(safe-area-inset-bottom,0px))] shadow-[0_-18px_52px_rgba(10,10,13,0.22)]"
      >
        <div
          onPointerDown={onDragStart}
          onPointerMove={onDragMove}
          onPointerUp={onDragEnd}
          onPointerCancel={onDragEnd}
          className="cursor-grab touch-none pb-2 active:cursor-grabbing"
        >
          <div className="mx-auto mb-3.5 h-1 w-10 rounded-full bg-black/15" />

          <div className="mb-2 flex items-center justify-between">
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
        </div>

        <div className="max-h-[78dvh] overflow-y-auto overscroll-contain pt-2">{children}</div>
      </div>
    </div>,
    document.body
  );
}
