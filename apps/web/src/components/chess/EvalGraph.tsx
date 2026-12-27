import type { AnalyzedMove } from '@grandmaster/shared';

interface EvalGraphProps {
  moves: AnalyzedMove[];
  currentPly: number;
  onSelectPly: (ply: number) => void;
}

export function EvalGraph({ moves, currentPly, onSelectPly }: EvalGraphProps) {
  if (moves.length === 0) return null;

  const w = 360;
  const h = 68;
  const mid = h / 2;

  const clampY = (cp: number, mateIn: number | null) => {
    const val = mateIn !== null ? (mateIn > 0 ? 900 : -900) : Math.max(-700, Math.min(700, cp));
    return mid - (val / 750) * (mid - 6);
  };

  const pts = [
    { x: 0, y: mid, ply: 0, cls: 'book' as const },
    ...moves.map((m, idx) => ({
      x: ((idx + 1) / moves.length) * w,
      y: clampY(m.evalAfterCp, m.mateIn),
      ply: m.ply,
      cls: m.classification,
    })),
  ];

  const linePath = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${w} ${mid} L 0 ${mid} Z`;
  const activePt = pts[Math.min(pts.length - 1, Math.max(0, currentPly))];

  return (
    <div className="surface-card overflow-hidden rounded-2xl p-2.5">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-[68px] w-full cursor-pointer"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
          onSelectPly(Math.round(ratio * moves.length));
        }}
      >
        <defs>
          <linearGradient id="evalFillLight" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0066FF" stopOpacity="0.24" />
            <stop offset="50%" stopColor="#0066FF" stopOpacity="0.04" />
            <stop offset="100%" stopColor="#0A0A0D" stopOpacity="0.14" />
          </linearGradient>
        </defs>

        <line x1="0" y1={mid} x2={w} y2={mid} stroke="rgba(10,10,13,0.12)" strokeDasharray="3 3" />
        <path d={areaPath} fill="url(#evalFillLight)" />
        <path d={linePath} fill="none" stroke="#0A0A0D" strokeWidth="1.8" strokeLinejoin="round" />

        {pts.map((p) => {
          if (p.cls !== 'blunder' && p.cls !== 'brilliant') return null;
          return (
            <circle
              key={p.ply}
              cx={p.x}
              cy={p.y}
              r="3.2"
              fill={p.cls === 'brilliant' ? '#0066FF' : '#F43F5E'}
            />
          );
        })}

        <line
          x1={activePt.x}
          y1="0"
          x2={activePt.x}
          y2={h}
          stroke="#0066FF"
          strokeWidth="1.3"
          strokeOpacity="0.7"
        />
        <circle cx={activePt.x} cy={activePt.y} r="4" fill="#0066FF" stroke="#FFFFFF" strokeWidth="1.6" />
      </svg>
    </div>
  );
}
