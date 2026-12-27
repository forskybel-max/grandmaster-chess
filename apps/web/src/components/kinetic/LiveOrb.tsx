import { useEffect, useRef, useState } from 'react';

export type OrbMood = 'idle' | 'thinking' | 'brilliant' | 'good' | 'inaccuracy' | 'blunder' | 'locked';

interface LiveOrbProps {
  mood?: OrbMood;
  size?: number;
  className?: string;
}

const MOOD_SURFACE: Record<
  OrbMood,
  { bg: string; eyeColor: string; shadow: string; scaleY: number }
> = {
  idle: {
    bg: 'radial-gradient(circle at 35% 28%, #2B2D36 0%, #111216 58%, #050507 100%)',
    eyeColor: '#FFFFFF',
    shadow: '0 6px 16px rgba(10,10,13,0.22)',
    scaleY: 1,
  },
  thinking: {
    bg: 'radial-gradient(circle at 32% 24%, #A5B4FC 0%, #6366F1 44%, #2563EB 78%, #1E3A8A 100%)',
    eyeColor: '#FFFFFF',
    shadow: '0 6px 18px rgba(79,70,229,0.34)',
    scaleY: 0.82,
  },
  brilliant: {
    bg: 'radial-gradient(circle at 30% 25%, #60A5FA 0%, #0066FF 55%, #003594 100%)',
    eyeColor: '#FFFFFF',
    shadow: '0 6px 18px rgba(0,102,255,0.36)',
    scaleY: 1.15,
  },
  good: {
    bg: 'radial-gradient(circle at 32% 26%, #34D399 0%, #059669 58%, #064E3B 100%)',
    eyeColor: '#FFFFFF',
    shadow: '0 6px 16px rgba(16,185,129,0.32)',
    scaleY: 1.05,
  },
  inaccuracy: {
    bg: 'radial-gradient(circle at 32% 26%, #FBBF24 0%, #D97706 62%, #78350F 100%)',
    eyeColor: '#FFFFFF',
    shadow: '0 6px 16px rgba(217,119,6,0.30)',
    scaleY: 0.85,
  },
  blunder: {
    bg: 'radial-gradient(circle at 32% 26%, #FB7185 0%, #E11D48 58%, #881337 100%)',
    eyeColor: '#FFFFFF',
    shadow: '0 6px 18px rgba(225,29,72,0.34)',
    scaleY: 1.22,
  },
  locked: {
    bg: 'radial-gradient(circle at 35% 28%, #E4E6EC 0%, #CFD3DC 70%, #B8BDC9 100%)',
    eyeColor: '#686D78',
    shadow: '0 4px 10px rgba(10,10,13,0.08)',
    scaleY: 0.2,
  },
};

/**
 * Pure CSS GPU-composited LiveOrb (zero Framer Motion springs on mobile WebView).
 */
export function LiveOrb({ mood = 'idle', size = 48, className = '' }: LiveOrbProps) {
  const orbRef = useRef<HTMLDivElement | null>(null);
  const eyesRef = useRef<HTMLDivElement | null>(null);
  const [blinking, setBlinking] = useState(false);

  useEffect(() => {
    if (mood === 'locked') {
      if (eyesRef.current) eyesRef.current.style.transform = 'translate3d(0, 0, 0)';
      return;
    }
    if (!window.matchMedia?.('(pointer: fine)').matches) return;

    let cachedCenter: { cx: number; cy: number } | null = null;
    const refreshCenter = () => {
      const el = orbRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      cachedCenter = { cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2 };
    };
    refreshCenter();

    let rafId = 0;
    let lastX = 0;
    let lastY = 0;
    const onPointerMove = (e: PointerEvent) => {
      lastX = e.clientX;
      lastY = e.clientY;
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        if (!cachedCenter) refreshCenter();
        if (!cachedCenter || !eyesRef.current) return;
        const dx = lastX - cachedCenter.cx;
        const dy = lastY - cachedCenter.cy;
        const dist = Math.hypot(dx, dy) || 1;
        const maxOffset = size * 0.14;
        const factor = Math.min(1, dist / 180);
        const tx = ((dx / dist) * maxOffset * factor).toFixed(1);
        const ty = ((dy / dist) * maxOffset * factor).toFixed(1);
        eyesRef.current.style.transform = `translate3d(${tx}px, ${ty}px, 0)`;
      });
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('resize', refreshCenter, { passive: true });
    window.addEventListener('scroll', refreshCenter, { passive: true });
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('resize', refreshCenter);
      window.removeEventListener('scroll', refreshCenter);
    };
  }, [mood, size]);

  useEffect(() => {
    if (mood === 'locked') return;
    let blinkTimer: number;
    const scheduleBlink = () => {
      blinkTimer = window.setTimeout(() => {
        setBlinking(true);
        window.setTimeout(() => {
          setBlinking(false);
          scheduleBlink();
        }, 115);
      }, 2800 + Math.random() * 2400);
    };
    scheduleBlink();
    return () => clearTimeout(blinkTimer);
  }, [mood]);

  const style = MOOD_SURFACE[mood];
  const eyeW = Math.max(2.6, size * 0.09);
  const eyeH = Math.max(6.5, size * 0.25);
  const eyeGap = Math.max(4.5, size * 0.18);

  return (
    <div
      ref={orbRef}
      style={{
        width: size,
        height: size,
        background: style.bg,
        boxShadow: `inset 0 1px 2px rgba(255,255,255,0.45), ${style.shadow}`,
      }}
      className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-full ${
        mood === 'thinking' ? 'gm-orb-breathe' : ''
      } ${className}`}
      aria-hidden="true"
    >
      <div
        className="pointer-events-none absolute top-[9%] left-[18%] h-[26%] w-[44%] -rotate-12 rounded-full opacity-35"
        style={{ background: 'linear-gradient(180deg, rgba(255,255,255,0.85), transparent)' }}
      />
      <div
        ref={eyesRef}
        style={{ gap: eyeGap }}
        className="relative z-10 flex items-center justify-center transition-transform duration-150 ease-out"
      >
        {[0, 1].map((idx) => (
          <span
            key={idx}
            style={{
              width: eyeW,
              height: eyeH,
              backgroundColor: style.eyeColor,
              borderRadius: 999,
              transform: `scaleY(${blinking ? 0.1 : style.scaleY})`,
            }}
            className="block transition-transform duration-100 ease-out"
          />
        ))}
      </div>
    </div>
  );
}
