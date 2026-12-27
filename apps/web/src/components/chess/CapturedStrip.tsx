import { computeCapturedAndMaterial, type PieceColor } from '@grandmaster/shared';
import { ChessPieceSVG } from './ChessPieces';

interface CapturedStripProps {
  fen: string;
  playerColor: PieceColor;
  pieceSkin?: string;
}

/**
 * Displays captured enemy pieces and live material advantage (+3) like mobile Chess.com / Lichess.
 */
export function CapturedStrip({ fen, playerColor, pieceSkin = 'pieces_classic' }: CapturedStripProps) {
  const { capturedByWhite, capturedByBlack, whiteAdvantage } = computeCapturedAndMaterial(fen);
  const pieces = playerColor === 'w' ? capturedByWhite : capturedByBlack;
  const capturedColor: PieceColor = playerColor === 'w' ? 'b' : 'w';
  const adv = playerColor === 'w' ? whiteAdvantage : -whiteAdvantage;

  if (pieces.length === 0 && adv <= 0) return null;

  return (
    <div className="flex items-center gap-0.5">
      <div className="flex items-center -space-x-1.5">
        {pieces.slice(0, 12).map((kind, idx) => (
          <ChessPieceSVG
            key={`${kind}-${idx}`}
            type={kind}
            color={capturedColor}
            skin={pieceSkin}
            className="h-3.5 w-3.5 opacity-85"
          />
        ))}
      </div>
      {adv > 0 && (
        <span className="ml-1 font-mono-tabular text-[10px] font-bold text-[#8C909E]">
          +{adv}
        </span>
      )}
    </div>
  );
}
