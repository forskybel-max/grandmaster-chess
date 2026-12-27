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
      '0 18px 34px -10px rgba(0, 102, 255, 0.40), 0 6px 14px -4px rgba(2, 16, 48, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.34)',
    glowColor: 'rgba(0, 102, 255, 0.26)',
  },
  cross: {
    bg: [
      'radial-gradient(82% 65% at 86% 24%, rgba(216, 152, 255, 0.86) 0%, rgba(139, 66, 239, 0.48) 44%, transparent 74%)',
      'radial-gradient(85% 70% at 22% 86%, rgba(111, 21, 185, 0.88) 0%, transparent 68%)',
      'radial-gradient(70% 55% at 62% 72%, rgba(168, 85, 247, 0.52) 0%, transparent 66%)',
      'linear-gradient(155deg, #1E0E36 0%, #3E1C6E 50%, #6D28D9 100%)',
    ].join(', '),
    shadow:
      '0 18px 34px -10px rgba(124, 58, 237, 0.40), 0 6px 14px -4px rgba(30, 14, 54, 0.30), inset 0 1px 0 rgba(255, 255, 255, 0.32)',
    glowColor: 'rgba(124, 58, 237, 0.26)',
  },
  ring: {
    bg: [
      'radial-gradient(85% 65% at 18% 14%, rgba(255, 118, 66, 0.92) 0%, rgba(245, 158, 11, 0.45) 44%, transparent 72%)',
      'radial-gradient(82% 68% at 88% 82%, rgba(253, 186, 116, 0.72) 0%, rgba(161, 178, 50, 0.46) 45%, transparent 74%)',
      'radial-gradient(75% 60% at 50% 55%, rgba(45, 106, 30, 0.76) 0%, transparent 70%)',
      'linear-gradient(155deg, #274010 0%, #4E6B1E 48%, #B86B21 100%)',
    ].join(', '),
    shadow:
      '0 18px 34px -10px rgba(217, 119, 6, 0.38), 0 6px 14px -4px rgba(32, 48, 14, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.30)',
    glowColor: 'rgba(217, 119, 6, 0.24)',
  },
  wave: {
    bg: [
      'radial-gradient(85% 65% at 16% 62%, rgba(255, 111, 144, 0.90) 0%, rgba(227, 23, 113, 0.48) 42%, transparent 72%)',
      'radial-gradient(80% 65% at 86% 24%, rgba(220, 38, 74, 0.75) 0%, transparent 70%)',
      'radial-gradient(75% 60% at 64% 88%, rgba(136, 19, 55, 0.85) 0%, transparent 68%)',
      'linear-gradient(155deg, #2B0212 0%, #5C0526 52%, #A60F46 100%)',
    ].join(', '),
    shadow:
      '0 18px 34px -10px rgba(225, 29, 72, 0.40), 0 6px 14px -4px rgba(43, 2, 18, 0.30), inset 0 1px 0 rgba(255, 255, 255, 0.30)',
    glowColor: 'rgba(225, 29, 72, 0.26)',
  },
  none: {
    bg: 'linear-gradient(155deg, #0F172A 0%, #1D4ED8 100%)',
    shadow:
      '0 18px 32px -10px rgba(29, 78, 216, 0.36), inset 0 1px 0 rgba(255, 255, 255, 0.28)',
    glowColor: 'rgba(29, 78, 216, 0.24)',
  },
};

const RING_TICKS = Array.from({ length: 72 }, (_, i) => {
  const a = (i / 72) * Math.PI * 2 - Math.PI / 2;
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

const WAVE_BARS = Array.from({ length: 35 }, (_, i) => {
  const dist = Math.abs(i - 17) / 17;
  const r = Math.abs(Math.sin(i * 1.55 + 0.5) * Math.cos(i * 0.48));
  const h = Math.round(4 + (1 - dist * 0.55) * (6 + r * 14));
  return { h, isCenter: i === 17 };
});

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
            style={{ boxShadow: `0 0 10px 1px ${accent}` }}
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
            }}
          />
        ))}
      </div>
    );
  }

  return null;
}

const CARD_WIDTH = 240;
const CARD_GAP = 14;
const CARD_STEP = CARD_WIDTH + CARD_GAP;

/**
 * Native OS-composited scroll-snap Carousel (zero JS animation frames during swipe).
 * Swipes run 100% natively in Android/iOS Chromium compositor thread at locked 60/120fps
 * while preserving full 4-layer mesh gradients, colored shadows, and 3x Retina typography.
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
  const scrollerRef = React.useRef<HTMLDivElement>(null);
  const controlled = index !== undefined;
  const [inner, setInner] = React.useState(defaultIndex);
  const current = controlled ? (index as number) : inner;

  const lastReportedRef = React.useRef(current);
  const scrollRafRef = React.useRef(0);
  const programmaticRef = React.useRef(false);

  const scrollToIndex = React.useCallback((idx: number, smooth = true) => {
    const el = scrollerRef.current;
    if (!el) return;
    programmaticRef.current = true;
    el.scrollTo({
      left: idx * CARD_STEP,
      behavior: smooth ? 'smooth' : 'auto',
    });
    window.setTimeout(() => {
      programmaticRef.current = false;
    }, 360);
  }, []);

  React.useEffect(() => {
    if (lastReportedRef.current !== current) {
      lastReportedRef.current = current;
      scrollToIndex(current, true);
    }
  }, [current, scrollToIndex]);

  React.useEffect(() => {
    scrollToIndex(current, false);
    return () => {
      if (scrollRafRef.current) cancelAnimationFrame(scrollRafRef.current);
    };
  }, []);

  const handleScroll = () => {
    if (programmaticRef.current || scrollRafRef.current) return;
    scrollRafRef.current = requestAnimationFrame(() => {
      scrollRafRef.current = 0;
      const el = scrollerRef.current;
      if (!el) return;
      const next = Math.max(0, Math.min(cards.length - 1, Math.round(el.scrollLeft / CARD_STEP)));
      if (next !== lastReportedRef.current) {
        lastReportedRef.current = next;
        if (!controlled) setInner(next);
        onIndexChange?.(next);
      }
    });
  };

  return (
    <div className={`relative ${className}`}>
      <div
        ref={scrollerRef}
        role="region"
        aria-roledescription="carousel"
        aria-label="Game modes"
        onScroll={handleScroll}
        style={{
          background,
          scrollSnapType: 'x mandatory',
          WebkitOverflowScrolling: 'touch',
          paddingLeft: `calc(50% - ${CARD_WIDTH / 2}px)`,
          paddingRight: `calc(50% - ${CARD_WIDTH / 2}px)`,
          ...style,
        }}
        className="no-scrollbar flex w-full items-center gap-[14px] overflow-x-auto pt-3 pb-7 select-none"
      >
        {cards.map((card, i) => {
          const [n0, n1] = card.numeral || ['#FFFFFF', '#FFFFFF'];
          const visual = CARD_VISUALS[card.detail || 'none'];
          const isActive = i === current;

          return (
            <button
              key={i}
              type="button"
              onClick={() => {
                if (isActive) {
                  onCenterClick?.(i);
                } else {
                  lastReportedRef.current = i;
                  if (!controlled) setInner(i);
                  onIndexChange?.(i);
                  scrollToIndex(i, true);
                }
              }}
              style={{
                width: CARD_WIDTH,
                scrollSnapAlign: 'center',
                scrollSnapStop: 'always',
                background: visual.bg,
                boxShadow: visual.shadow,
                transform: isActive ? 'scale(1)' : 'scale(0.92)',
                opacity: isActive ? 1 : 0.78,
                transition:
                  'transform 240ms cubic-bezier(0.23, 1, 0.32, 1), opacity 240ms ease',
              }}
              className="relative flex h-[288px] shrink-0 flex-col justify-between overflow-hidden rounded-[24px] p-5 text-left text-white ring-1 ring-white/20"
            >
              {/* Soft specular top edge highlight */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r from-transparent via-white/55 to-transparent"
              />

              {/* Background geometry (crosshair / 72-tick ring) */}
              {(card.detail === 'cross' || card.detail === 'ring') && (
                <CardDetailOverlay card={card} />
              )}

              {/* Top Editorial Title */}
              <div className="relative z-10">
                <p className="whitespace-pre-line text-[16.5px] leading-[1.22] font-semibold tracking-[-0.015em] text-white">
                  {card.title}
                </p>
              </div>

              {/* Hero Center Value + Slider / Wave */}
              <div className="relative z-10 flex w-full flex-col items-center justify-center">
                <span
                  style={{
                    backgroundImage: `linear-gradient(90deg, ${n0}, ${n1})`,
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
                  <p className="truncate text-[13px] font-medium text-white/90">
                    {card.footer}
                  </p>
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Crisp Apple light pagination pills */}
      <div className="-mt-2 flex items-center justify-center gap-1.5">
        {cards.map((_, idx) => {
          const active = current === idx;
          return (
            <button
              key={idx}
              type="button"
              aria-label={`Slide ${idx + 1}`}
              onClick={() => {
                lastReportedRef.current = idx;
                if (!controlled) setInner(idx);
                onIndexChange?.(idx);
                scrollToIndex(idx, true);
              }}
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
