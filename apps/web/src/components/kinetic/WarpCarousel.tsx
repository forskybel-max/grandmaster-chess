import * as React from 'react';

export type WarpCardDetail = 'slider' | 'ring' | 'wave' | 'cross' | 'none';

export interface WarpCard {
  title: string;
  value: string;
  unit?: string;
  footer?: string;
  mesh?: string[];
  numeral?: [string, string];
  glow?: string;
  detail?: WarpCardDetail;
  accent?: string;
  labels?: string[];
}

export interface WarpCarouselProps {
  cards: WarpCard[];
  index?: number;
  defaultIndex?: number;
  onIndexChange?: (index: number) => void;
  onCenterClick?: (index: number) => void;
  autoplay?: boolean;
  interval?: number;
  step?: number;
  background?: string;
  warp?: number;
  className?: string;
  style?: React.CSSProperties;
}

const CARD_GRADIENTS: Record<WarpCardDetail, string> = {
  slider:
    'radial-gradient(120% 90% at 88% 92%, #68DAFF 0%, #1576FF 38%, #072A7A 72%, #020A1E 100%)',
  cross:
    'radial-gradient(115% 95% at 85% 22%, #C074FF 0%, #7B3CF0 40%, #3E1C70 76%, #170B2A 100%)',
  ring:
    'radial-gradient(120% 95% at 22% 18%, #FF7849 0%, #D98A2B 38%, #5F7D2A 72%, #1D3410 100%)',
  wave:
    'radial-gradient(118% 92% at 18% 78%, #FF5C8D 0%, #C81D5E 42%, #590624 76%, #140108 100%)',
  none:
    'radial-gradient(120% 90% at 80% 90%, #3B82F6 0%, #0F172A 100%)',
};

const mod = (a: number, n: number) => ((a % n) + n) % n;

function CardDetailOverlay({ card }: { card: WarpCard }) {
  const detail = card.detail || 'none';
  const accent = card.accent || '#FFFFFF';

  if (detail === 'slider') {
    const [leftLabel, rightLabel] = card.labels || [];
    return (
      <div className="pointer-events-none mt-4 w-full px-1">
        <div className="relative h-[2px] w-full rounded-full bg-white/25">
          <div
            className="h-full w-[58%] rounded-full"
            style={{
              background: `linear-gradient(90deg, rgba(255,255,255,0.2), ${accent})`,
            }}
          />
          <span
            className="absolute top-1/2 left-[58%] h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
            style={{ boxShadow: `0 0 10px ${accent}` }}
          />
        </div>
        {(leftLabel || rightLabel) && (
          <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-white/75">
            <span>{leftLabel}</span>
            <span>{rightLabel}</span>
          </div>
        )}
      </div>
    );
  }

  if (detail === 'cross') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute top-[22%] bottom-[22%] left-1/2 w-px -translate-x-1/2 bg-white/20" />
        <div className="absolute top-1/2 right-[10%] left-[10%] h-px -translate-y-1/2 bg-white/20" />
      </div>
    );
  }

  if (detail === 'ring') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 180 180"
        className="pointer-events-none absolute top-1/2 left-1/2 h-[176px] w-[176px] -translate-x-1/2 -translate-y-1/2 opacity-55"
      >
        <circle
          cx="90"
          cy="90"
          r="72"
          fill="none"
          stroke={accent}
          strokeWidth="6"
          strokeDasharray="2 4.5"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  if (detail === 'wave') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none mt-4 flex h-6 w-full items-center justify-center gap-[3px]"
      >
        {Array.from({ length: 27 }, (_, i) => {
          const dist = Math.abs(i - 13) / 13;
          const h = Math.round(5 + (1 - dist * 0.7) * (6 + Math.abs(Math.sin(i * 1.35)) * 11));
          const isCenter = i === 13;
          return (
            <span
              key={i}
              className="rounded-full"
              style={{
                width: isCenter ? 2.5 : 1.5,
                height: isCenter ? 22 : h,
                backgroundColor: isCenter ? accent : 'rgba(255,255,255,0.36)',
              }}
            />
          );
        })}
      </div>
    );
  }

  return null;
}

/**
 * Hardware-composited 120fps Retina 3D Carousel.
 * Animates pure GPU transforms directly via refs + rAF (zero React re-renders during drag,
 * zero WebGL shader overhead, razor-sharp 3x Retina DOM typography in Telegram Android/iOS WebView).
 */
export function WarpCarousel({
  cards,
  index,
  defaultIndex = 0,
  onIndexChange,
  onCenterClick,
  background = '#F5F5F7',
  className = '',
  style,
}: WarpCarouselProps) {
  const wrapRef = React.useRef<HTMLDivElement>(null);
  const cardRefs = React.useRef<(HTMLDivElement | null)[]>([]);

  const N = cards.length;
  const controlled = index !== undefined;
  const [inner, setInner] = React.useState(defaultIndex);
  const current = controlled ? (index as number) : inner;

  const live = React.useRef({
    P: current,
    target: current,
    v: 0,
    mode: 'rest' as 'rest' | 'drag' | 'spring',
    dragStartX: 0,
    dragStartY: 0,
    dragStartP: current,
    axisLocked: null as 'x' | 'y' | null,
    moved: false,
    lastT: 0,
    raf: 0,
  });

  const propsRef = React.useRef({ onIndexChange, onCenterClick, controlled, N });
  propsRef.current = { onIndexChange, onCenterClick, controlled, N };
  const lastIndex = React.useRef(current);

  const applyTransforms = React.useCallback((P: number) => {
    const count = propsRef.current.N;
    if (!count) return;
    const width = wrapRef.current?.clientWidth || 390;
    // Card width scales generously with viewport (~62% of mobile screen)
    const stepX = Math.min(256, Math.max(216, width * 0.64));

    for (let i = 0; i < count; i++) {
      const el = cardRefs.current[i];
      if (!el) continue;

      // Shortest signed circular distance q in [-count/2, count/2]
      let q = mod(i - P + count / 2, count) - count / 2;
      if (count === 4 && Math.abs(q) > 1.98) {
        q = q > 0 ? 2 : -2;
      }

      const absQ = Math.abs(q);
      const tx = q * stepX;
      const scale = Math.max(0.76, 1 - absQ * 0.14);
      const rotY = Math.max(-24, Math.min(24, -q * 16));
      const opacity = absQ > 1.55 ? 0 : Math.max(0, 1 - absQ * 0.28);
      const zIndex = Math.round(20 - absQ * 10);

      el.style.transform = `translate3d(${tx.toFixed(1)}px, 0, 0) scale(${scale.toFixed(4)}) rotateY(${rotY.toFixed(2)}deg)`;
      el.style.opacity = opacity.toFixed(3);
      el.style.zIndex = String(zIndex);
      el.style.visibility = opacity < 0.02 ? 'hidden' : 'visible';
    }
  }, []);

  const startLoop = React.useCallback(() => {
    const L = live.current;
    if (L.raf) return;

    const tick = (ms: number) => {
      L.raf = 0;
      const now = ms / 1000;

      if (L.mode === 'spring') {
        const dt = Math.min(0.032, Math.max(0.001, now - L.lastT));
        L.lastT = now;
        // Critically damped crisp Apple spring (stiffness 180, damping 24)
        const acc = -180 * (L.P - L.target) - 24 * L.v;
        L.v += acc * dt;
        L.P += L.v * dt;

        if (Math.abs(L.P - L.target) < 0.0015 && Math.abs(L.v) < 0.01) {
          L.P = L.target;
          L.v = 0;
          L.mode = 'rest';
        }
      }

      applyTransforms(L.P);

      if (L.mode !== 'rest') {
        L.raf = requestAnimationFrame(tick);
      }
    };

    L.lastT = performance.now() / 1000;
    L.raf = requestAnimationFrame(tick);
  }, [applyTransforms]);

  const requestIndex = React.useCallback(
    (next: number) => {
      const p = propsRef.current;
      const wrapped = mod(next, p.N);
      if (p.onIndexChange) p.onIndexChange(wrapped);
      if (!p.controlled) setInner(wrapped);
    },
    []
  );

  // Sync controlled/uncontrolled index changes smoothly
  React.useEffect(() => {
    const L = live.current;
    const prev = lastIndex.current;
    lastIndex.current = current;
    if (prev === current) {
      applyTransforms(L.P);
      return;
    }
    let delta = current - prev;
    if (Math.abs(delta) > N / 2) {
      delta -= Math.sign(delta) * N;
    }
    if (L.mode !== 'spring') {
      L.target = Math.round(L.P) + delta;
      L.mode = 'spring';
      startLoop();
    }
  }, [current, N, applyTransforms, startLoop]);

  React.useEffect(() => {
    applyTransforms(live.current.P);
    const wrap = wrapRef.current;
    if (!wrap) return;
    const ro = new ResizeObserver(() => applyTransforms(live.current.P));
    ro.observe(wrap);
    return () => {
      ro.disconnect();
      if (live.current.raf) cancelAnimationFrame(live.current.raf);
    };
  }, [applyTransforms]);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button > 0) return;
    const L = live.current;
    L.mode = 'drag';
    L.dragStartX = e.clientX;
    L.dragStartY = e.clientY;
    L.dragStartP = L.P;
    L.axisLocked = null;
    L.v = 0;
    L.moved = false;
    L.lastT = performance.now() / 1000;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    startLoop();
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const L = live.current;
    if (L.mode !== 'drag') return;

    const dx = e.clientX - L.dragStartX;
    const dy = e.clientY - L.dragStartY;

    if (!L.axisLocked && (Math.abs(dx) > 6 || Math.abs(dy) > 6)) {
      L.axisLocked = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
    }
    if (L.axisLocked === 'y') return;

    if (Math.abs(dx) > 6) L.moved = true;

    const width = wrapRef.current?.clientWidth || 390;
    const stepX = Math.min(256, Math.max(216, width * 0.64));
    const now = performance.now() / 1000;
    const nextP = L.dragStartP - dx / stepX;
    const dt = Math.max(0.004, now - L.lastT);
    L.v = 0.55 * L.v + 0.45 * ((nextP - L.P) / dt);
    L.P = nextP;
    L.lastT = now;
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const L = live.current;
    if (L.mode !== 'drag') return;
    const now = performance.now() / 1000;

    if (!L.moved) {
      L.mode = 'rest';
      const rect = wrapRef.current?.getBoundingClientRect();
      if (rect) {
        const relX = e.clientX - rect.left - rect.width / 2;
        if (relX > 118) {
          L.target = Math.round(L.P) + 1;
          L.mode = 'spring';
          startLoop();
          requestIndex(lastIndex.current + 1);
          return;
        }
        if (relX < -118) {
          L.target = Math.round(L.P) - 1;
          L.mode = 'spring';
          startLoop();
          requestIndex(lastIndex.current - 1);
          return;
        }
      }
      propsRef.current.onCenterClick?.(mod(lastIndex.current, N));
      return;
    }

    if (now - L.lastT > 0.08) L.v = 0;
    const target = Math.round(L.P + Math.max(-0.6, Math.min(0.6, L.v * 0.14)));
    const delta = target - Math.round(L.dragStartP);
    L.target = target;
    L.mode = 'spring';
    L.lastT = now;
    startLoop();

    if (delta !== 0) {
      const nextIdx = mod(lastIndex.current + delta, N);
      lastIndex.current = nextIdx;
      const p = propsRef.current;
      if (p.onIndexChange) p.onIndexChange(nextIdx);
      if (!p.controlled) setInner(nextIdx);
    }
  };

  return (
    <div className={`relative ${className}`}>
      <div
        ref={wrapRef}
        role="region"
        aria-roledescription="carousel"
        aria-label="Game modes"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        style={{
          background,
          perspective: '1000px',
          touchAction: 'pan-y',
          ...style,
        }}
        className="relative flex h-[312px] w-full cursor-grab items-center justify-center overflow-hidden select-none active:cursor-grabbing"
      >
        {cards.map((card, i) => {
          const [n0, n1] = card.numeral || ['#FFFFFF', '#FFFFFF'];
          const bg = CARD_GRADIENTS[card.detail || 'none'];
          return (
            <div
              key={i}
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
              style={{
                background: bg,
                backfaceVisibility: 'hidden',
                WebkitBackfaceVisibility: 'hidden',
              }}
              className="absolute flex h-[284px] w-[228px] flex-col justify-between overflow-hidden rounded-[22px] p-5 text-white shadow-[0_14px_30px_rgba(10,10,13,0.18)] ring-1 ring-white/15"
            >
              {/* Background geometry (crosshair / tick ring) */}
              {(card.detail === 'cross' || card.detail === 'ring') && (
                <CardDetailOverlay card={card} />
              )}

              {/* Top Editorial Title */}
              <div className="relative z-10">
                <p className="whitespace-pre-line text-[16px] leading-[1.22] font-semibold tracking-[-0.015em] text-white/95">
                  {card.title}
                </p>
              </div>

              {/* Hero Center Value + Slider / Wave */}
              <div className="relative z-10 flex w-full flex-col items-center justify-center">
                <span
                  style={{
                    backgroundImage: `linear-gradient(90deg, ${n0}, ${n1})`,
                  }}
                  className="bg-clip-text font-display text-[56px] leading-none font-bold tracking-[-0.04em] text-transparent"
                >
                  {card.value}
                </span>
                {(card.detail === 'slider' || card.detail === 'wave') && (
                  <CardDetailOverlay card={card} />
                )}
              </div>

              {/* Bottom Footer */}
              <div className="relative z-10">
                {card.footer && (
                  <p className="truncate text-[12.5px] font-medium text-white/88">
                    {card.footer}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Crisp Apple light pagination pills */}
      <div className="mt-1 flex items-center justify-center gap-1.5">
        {cards.map((_, idx) => {
          const active = mod(current, N) === idx;
          return (
            <button
              key={idx}
              type="button"
              aria-label={`Slide ${idx + 1}`}
              onClick={() => requestIndex(idx)}
              className="h-1.5 rounded-full transition-[width,background-color] duration-200"
              style={{
                width: active ? 22 : 6,
                backgroundColor: active ? '#0A0A0D' : 'rgba(10,10,13,0.18)',
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
