import { useEffect, useRef } from 'react';

interface VictoryParticlesProps {
  active: boolean;
  effectId?: string;
}

const EFFECT_PALETTES: Record<string, string[]> = {
  effect_gold_spark: ['#E5C17A', '#FDE68A', '#F59E0B', '#FFFFFF'],
  effect_crystal_nova: ['#38BDF8', '#A78BFA', '#7DD3FC', '#E0F2FE'],
  effect_royal_aurora: ['#34D399', '#E5C17A', '#2DD4BF', '#FEF3C7'],
};

/**
 * Celebratory GPU-friendly Particle Field (inspired by 21st.dev/movin/particle-agent).
 * Only triggered in rare delight moments (Checkmate, Crystal Pot win, PRO unlock).
 */
export function VictoryParticles({ active, effectId = 'effect_gold_spark' }: VictoryParticlesProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);

    const palette = EFFECT_PALETTES[effectId] || EFFECT_PALETTES.effect_gold_spark;

    const particles = Array.from({ length: 68 }, () => {
      const angle = Math.random() * Math.PI * 2;
      const speed = 2.5 + Math.random() * 7.5;
      return {
        x: w / 2,
        y: h * 0.42,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2.2,
        size: 2 + Math.random() * 3.5,
        color: palette[Math.floor(Math.random() * palette.length)],
        alpha: 1,
        decay: 0.008 + Math.random() * 0.011,
      };
    });

    let raf = 0;
    const animate = () => {
      ctx.clearRect(0, 0, w, h);
      let alive = 0;

      for (const p of particles) {
        if (p.alpha <= 0) continue;
        alive += 1;
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.14;
        p.vx *= 0.985;
        p.alpha -= p.decay;

        ctx.save();
        ctx.globalAlpha = Math.max(0, p.alpha);
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (alive > 0) {
        raf = requestAnimationFrame(animate);
      }
    };

    raf = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(raf);
  }, [active, effectId]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-50 h-full w-full"
      aria-hidden="true"
    />
  );
}
