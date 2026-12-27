import { useEffect, useState } from 'react';
import { motion } from 'motion/react';

interface GlyphRevealTextProps {
  text: string;
  active?: boolean;
  showMound?: boolean;
  className?: string;
}

const MOUND_CHARS = '.,:-=+*#%@';

/**
 * Editorial blur-to-sharp text reveal paired with an authentic 21st.dev/@kedhareswer
 * monochrome Dynamic Island Glyph Mound visualizer when active.
 */
export function GlyphRevealText({
  text,
  active = false,
  showMound = false,
  className = '',
}: GlyphRevealTextProps) {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!showMound || !active) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = window.setInterval(() => setTick((v) => v + 1), 85);
    return () => clearInterval(id);
  }, [showMound, active]);

  const buildMoundLine = (row: number) => {
    const cols = 30;
    let out = '';
    for (let c = 0; c < cols; c++) {
      const centerDist = Math.abs(c - cols / 2) / (cols / 2);
      const wave = Math.sin(c * 0.55 + tick * 0.7) * 0.35 + Math.cos(c * 0.3 - tick * 0.5) * 0.25;
      const height = (1 - centerDist * centerDist) * 3.2 + wave;
      if (height > 2.5 - row) {
        const idx = Math.min(
          MOUND_CHARS.length - 1,
          Math.max(0, Math.floor((height + row) * 2.1 + tick + c) % MOUND_CHARS.length)
        );
        out += MOUND_CHARS[idx];
      } else {
        out += ' ';
      }
    }
    return out;
  };

  return (
    <span className={`inline-block ${className}`}>
      <motion.span
        key={text}
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
        className="inline-block"
      >
        {text}
      </motion.span>
      {showMound && active && (
        <pre
          aria-hidden="true"
          className="mt-1.5 overflow-hidden font-mono-tabular text-[9px] leading-[1.05] tracking-widest opacity-55 select-none"
        >
          {`${buildMoundLine(0)}\n${buildMoundLine(1)}`}
        </pre>
      )}
    </span>
  );
}
