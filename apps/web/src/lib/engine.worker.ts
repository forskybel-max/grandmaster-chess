import { findBestMove } from './chessEngine';

type EngineRequest =
  | { id: number; type: 'best_move'; fen: string; depth: number; skillLevel: number };

self.onmessage = (e: MessageEvent<EngineRequest>) => {
  const msg = e.data;
  if (msg.type === 'best_move') {
    const res = findBestMove(msg.fen, msg.depth, msg.skillLevel);
    self.postMessage({
      id: msg.id,
      move: res.move
        ? {
            from: res.move.from,
            to: res.move.to,
            promotion: res.move.promotion,
            san: res.move.san,
          }
        : null,
      evalCp: res.evalCp,
      mateIn: res.mateIn,
    });
  }
};
