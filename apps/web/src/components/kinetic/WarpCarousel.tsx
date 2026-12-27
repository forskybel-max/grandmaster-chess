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

// Rich 4-layer editorial mesh gradients + matching ambient drop shadows (authentic 21st.dev richness)
const CARD_VISUALS: Record<
  WarpCardDetail,
  { bg: string; shadow: string; glowColor: string }
> = {
  slider: {
    bg: [
      'radial-gradient(85% 65% at 88% 92%, rgba(125, 226, 255, 0.92) 0%, rgba(22, 123, 255, 0.45) 42%, transparent 72%)',
      'radial-gradient(90% 75% at 24% 84%, rgba(0, 102, 255, 0.85) 0%, transparent 68%)',
      'radial-gradient(75% 60% at 72% 28%, rgba(19, 64, 178, 0.72) 0%, transparent 70%)',
      'linear-gradient(155deg, #020A1E 0%, #03193E 48%, #07399A 100%)',
    ].join(', '),
    shadow:
      '0 22px 42px -12px rgba(0, 102, 255, 0.42), 0 8px 18px -6px rgba(2, 16, 48, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.34)',
    glowColor: 'rgba(0, 102, 255, 0.28)',
  },
  cross: {
    bg: [
      'radial-gradient(82% 65% at 86% 24%, rgba(216, 152, 255, 0.86) 0%, rgba(139, 66, 239, 0.48) 44%, transparent 74%)',
      'radial-gradient(85% 70% at 22% 86%, rgba(111, 21, 185, 0.88) 0%, transparent 68%)',
      'radial-gradient(70% 55% at 62% 72%, rgba(168, 85, 247, 0.52) 0%, transparent 66%)',
      'linear-gradient(155deg, #1E0E36 0%, #3E1C6E 50%, #6D28D9 100%)',
    ].join(', '),
    shadow:
      '0 22px 42px -12px rgba(124, 58, 237, 0.42), 0 8px 18px -6px rgba(30, 14, 54, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.32)',
    glowColor: 'rgba(124, 58, 237, 0.28)',
  },
  ring: {
    bg: [
      'radial-gradient(85% 65% at 18% 14%, rgba(255, 118, 66, 0.92) 0%, rgba(245, 158, 11, 0.45) 44%, transparent 72%)',
      'radial-gradient(82% 68% at 88% 82%, rgba(253, 186, 116, 0.72) 0%, rgba(161, 178, 50, 0.46) 45%, transparent 74%)',
      'radial-gradient(75% 60% at 50% 55%, rgba(45, 106, 30, 0.76) 0%, transparent 70%)',
      'linear-gradient(155deg, #274010 0%, #4E6B1E 48%, #B86B21 100%)',
    ].join(', '),
    shadow:
      '0 22px 42px -12px rgba(217, 119, 6, 0.40), 0 8px 18px -6px rgba(32, 48, 14, 0.32), inset 0 1px 0 rgba(255, 255, 255, 0.30)',
    glowColor: 'rgba(217, 119, 6, 0.26)',
  },
  wave: {
    bg: [
      'radial-gradient(85% 65% at 16% 62%, rgba(255, 111, 144, 0.90) 0%, rgba(227, 23, 113, 0.48) 42%, transparent 72%)',
      'radial-gradient(80% 65% at 86% 24%, rgba(220, 38, 74, 0.75) 0%, transparent 70%)',
      'radial-gradient(75% 60% at 64% 88%, rgba(136, 19, 55, 0.85) 0%, transparent 68%)',
      'linear-gradient(155deg, #2B0212 0%, #5C0526 52%, #A60F46 100%)',
    ].join(', '),
    shadow:
      '0 22px 42px -12px rgba(225, 29, 72, 0.42), 0 8px 18px -6px rgba(43, 2, 18, 0.34), inset 0 1px 0 rgba(255, 255, 255, 0.30)',
    glowColor: 'rgba(225, 29, 72, 0.28)',
  },
  none: {
    bg: 'linear-gradient(155deg, #0F172A 0%, #1D4ED8 100%)',
    shadow:
      '0 20px 38px -10px rgba(29, 78, 216, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.28)',
    glowColor: 'rgba(29, 78, 216, 0.24)',
  },
};

const RING_TICKS = Array.from({ length: 84 }, (_, i) => {
  const a = (i / 84) * Math.PI * 2 - Math.PI / 2;
  const seed = Math.abs(Math.sin(i * 12.9898) * Math.sin(i * 4.1414 + 1.3));
  const top = 0.5 + 0.5 * Math.cos(a + Math.PI / 2);
  const len = 4.5 + 5.5 * seed + 2.5 * top;
  const r1 = 68;
  return {
    x1: (90 + Math.cos(a) * r1).toFixed(1),
    y1: (90 + Math.sin(a) * r1).toFixed(1),
    x2: (90 + Math.cos(a) * (r1 + len)).toFixed(1),
    y2: (90 + Math.sin(a) * (r1 + len)).toFixed(1),
    opacity: (0.24 + 0.56 * top * top).toFixed(2),
    width: (1.0 + 0.65 * top).toFixed(2),
  };
});

const WAVE_BARS = Array.from({ length: 39 }, (_, i) => {
  const dist = Math.abs(i - 19) / 19;
  const r = Math.abs(Math.sin(i * 1.55 + 0.5) * Math.cos(i * 0.48));
  const h = Math.round(4 + (1 - dist * 0.55) * (6 + r * 14));
  return { h, isCenter: i === 19 };
});

const mod = (a: number, n: number) => ((a % n) + n) % n;

function CardDetailOverlay({ card }: { card: WarpCard }) {
  const detail = card.detail || 'none';
  const accent = card.accent || '#FFFFFF';

  if (detail === 'slider') {
    const [leftLabel, rightLabel] = card.labels || [];
    return (
      <div className="pointer-events-none mt-4 w-full px-0.5">
        <div className="relative h-[2px] w-full rounded-full bg-white/22">
          <div
            className="h-full w-[58%] rounded-full"
            style={{
              background: `linear-gradient(90deg, rgba(255,255,255,0.18), ${accent})`,
            }}
          />
          <span
            className="absolute top-1/2 left-[58%] h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white"
            style={{ boxShadow: `0 0 12px 2px ${accent}` }}
          />
        </div>
        {(leftLabel || rightLabel) && (
          <div className="mt-2 flex items-center justify-between text-[11.5px] font-medium text-white/80">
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
        <div
          className="absolute top-[18%] bottom-[18%] left-1/2 w-px -translate-x-1/2"
          style={{
            background:
              'linear-gradient(180deg, transparent, rgba(255,255,255,0.34) 50%, transparent)',
          }}
        />
        <div
          className="absolute top-1/2 right-[8%] left-[8%] h-px -translate-y-1/2"
          style={{
            background:
              'linear-gradient(90deg, transparent, rgba(255,255,255,0.34) 50%, transparent)',
          }}
        />
      </div>
    );
  }

  if (detail === 'ring') {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 180 180"
        className="pointer-events-none absolute top-1/2 left-1/2 h-[184px] w-[184px] -translate-x-1/2 -translate-y-1/2"
      >
        {RING_TICKS.map((t, idx) => (
          <line
            key={idx}
            x1={t.x1}
            y1={t.y1}
            x2={t.x2}
            y2={t.y2}
            stroke={accent}
            strokeOpacity={t.opacity}
            strokeWidth={t.width}
            strokeLinecap="round"
          />
        ))}
      </svg>
    );
  }

  if (detail === 'wave') {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none mt-4 flex h-6 w-full items-center justify-center gap-[2.5px]"
      >
        {WAVE_BARS.map((bar, i) => (
          <span
            key={i}
            className="rounded-full"
            style={{
              width: bar.isCenter ? 2.2 : 1.3,
              height: bar.isCenter ? 22 : bar.h,
              backgroundColor: bar.isCenter ? accent : 'rgba(255,255,255,0.38)',
              boxShadow: bar.isCenter ? `0 0 8px ${accent}` : undefined,
            }}
          />
        ))}
      </div>
    );
  }

  return null;
}

/**
 * Pure 2D GPU-composited 120fps Retina Carousel.
 * Avoids WebGL2 shaders AND CSS 3D rotateY (which triggers Skia software-masking on Android WebView),
 * delivering deep editorial mesh gradients, colored shadows, and razor-sharp Retina text at locked 60/120fps.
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
    const stepX = Math.min(256, Math.max(222, width * 0.65));

    for (let i = 0; i < count; i++) {
      const el = cardRefs.current[i];
      if (!el) continue;

      let q = mod(i - P + count / 2, count) - count / 2;
      if (count === 4 && Math.abs(q) > 1.98) {
        q = q > 0 ? 2 : -2;
      }

      const absQ = Math.abs(q);
      const tx = q * stepX;
      // Subtle vertical arc + scale gives tactile depth with pure 2D GPU compositing (no Skia 3D readback!)
      const ty = Math.min(14, absQ * absQ * 8);
      const scale = Math.max(0.82, 1 - absQ * 0.12);
      const opacity = absQ > 1.55 ? 0 : Math.max(0, 1 - absQ * 0.24);
      const zIndex = Math.round(20 - absQ * 10);

      el.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${scale.toFixed(4)})`;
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
        const acc = -200 * (L.P - L.target) - 26 * L.v;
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

  const requestIndex = React.useCallback((next: number) => {
    const p = propsRef.current;
    const wrapped = mod(next, p.N);
    if (p.onIndexChange) p.onIndexChange(wrapped);
    if (!p.controlled) setInner(wrapped);
  }, []);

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
    const stepX = Math.min(256, Math.max(222, width * 0.65));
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
          touchAction: 'pan-y',
          ...style,
        }}
        className="relative flex h-[332px] w-full cursor-grab items-center justify-center overflow-hidden select-none active:cursor-grabbing"
      >
        {cards.map((card, i) => {
          const [n0, n1] = card.numeral || ['#FFFFFF', '#FFFFFF'];
          const visual = CARD_VISUALS[card.detail || 'none'];
          return (
            <div
              key={i}
              ref={(el) => {
                cardRefs.current[i] = el;
              }}
              style={{
                background: visual.bg,
                boxShadow: visual.shadow,
                contain: 'layout style paint',
              }}
              className="absolute flex h-[286px] w-[232px] flex-col justify-between overflow-hidden rounded-[24px] p-5 text-white ring-1 ring-white/20"
            >
              {/* Soft specular top edge highlight */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/55 to-transparent"
              />

              {/* Background geometry (crosshair / 84-tick ring) */}
              {(card.detail === 'cross' || card.detail === 'ring') && (
                <CardDetailOverlay card={card} />
              )}

              {/* Top Editorial Title */}
              <div className="relative z-10">
                <p className="whitespace-pre-line text-[16.5px] leading-[1.22] font-semibold tracking-[-0.015em] text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.22)]">
                  {card.title}
                </p>
              </div>

              {/* Hero Center Value + Slider / Wave */}
              <div className="relative z-10 flex w-full flex-col items-center justify-center">
                <span
                  style={{
                    backgroundImage: `linear-gradient(90deg, ${n0}, ${n1})`,
                    textShadow: `0 6px 24px ${visual.glowColor}`,
                  }}
                  className="bg-clip-text font-display text-[58px] leading-none font-bold tracking-[-0.04em] text-transparent"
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
                  <p className="truncate text-[13px] font-medium text-white/90 drop-shadow-[0_1px_4px_rgba(0,0,0,0.22)]">
                    {card.footer}
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Crisp Apple light pagination pills */}
      <div className="mt-0.5 flex items-center justify-center gap-1.5">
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
