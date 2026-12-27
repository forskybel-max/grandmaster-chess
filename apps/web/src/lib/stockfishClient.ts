import { Chess } from 'chess.js';

export interface StockfishSearchResult {
  move: { from: string; to: string; promotion?: string; san: string } | null;
  evalCp: number;
  mateIn: number | null;
  depth: number;
}

interface QueuedSearch {
  fen: string;
  depth: number;
  movetimeMs: number;
  skillLevel: number;
  elo?: number;
  resolve: (res: StockfishSearchResult) => void;
  reject: (err: Error) => void;
}

/**
 * Single-threaded Stockfish 19 Lite WASM UCI bridge.
 * Runs cleanly inside Telegram Mini App WebViews (iOS/Android) without COOP/COEP headers.
 */
class StockfishWasmClient {
  private worker: Worker | null = null;
  private readyPromise: Promise<void> | null = null;
  private failed = false;
  private queue: QueuedSearch[] = [];
  private busy = false;
  private lastSkill = -1;
  private lastElo = -1;

  private ensureReady(): Promise<void> {
    if (this.failed) return Promise.reject(new Error('STOCKFISH_UNAVAILABLE'));
    if (this.readyPromise) return this.readyPromise;

    this.readyPromise = new Promise<void>((resolve, reject) => {
      if (typeof Worker === 'undefined') {
        this.failed = true;
        reject(new Error('NO_WORKER'));
        return;
      }

      let settled = false;
      const timer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          this.failed = true;
          this.worker?.terminate();
          this.worker = null;
          reject(new Error('STOCKFISH_INIT_TIMEOUT'));
        }
      }, 5000);

      try {
        const w = new Worker('/stockfish/stockfish-19-lite-single.js');
        this.worker = w;

        const onInitMsg = (e: MessageEvent<string>) => {
          const line = String(e.data || '').trim();
          if (line === 'uciok') {
            w.postMessage('setoption name Hash value 16');
            w.postMessage('isready');
          } else if (line === 'readyok') {
            if (!settled) {
              settled = true;
              window.clearTimeout(timer);
              w.removeEventListener('message', onInitMsg);
              resolve();
            }
          }
        };

        w.addEventListener('message', onInitMsg);
        w.addEventListener('error', () => {
          if (!settled) {
            settled = true;
            window.clearTimeout(timer);
            this.failed = true;
            this.worker = null;
            reject(new Error('STOCKFISH_WORKER_ERROR'));
          }
        });

        w.postMessage('uci');
      } catch (err) {
        settled = true;
        window.clearTimeout(timer);
        this.failed = true;
        reject(err as Error);
      }
    });

    return this.readyPromise;
  }

  public isAvailable(): boolean {
    return !this.failed;
  }

  public async search(params: {
    fen: string;
    depth?: number;
    movetimeMs?: number;
    skillLevel?: number;
    elo?: number;
  }): Promise<StockfishSearchResult> {
    await this.ensureReady();
    return new Promise<StockfishSearchResult>((resolve, reject) => {
      this.queue.push({
        fen: params.fen,
        depth: params.depth ?? 10,
        movetimeMs: params.movetimeMs ?? 180,
        skillLevel: params.skillLevel ?? 20,
        elo: params.elo,
        resolve,
        reject,
      });
      void this.pump();
    });
  }

  private async pump() {
    if (this.busy || !this.worker) return;
    const job = this.queue.shift();
    if (!job) return;
    this.busy = true;

    const w = this.worker;
    const chess = new Chess(job.fen);
    const sideToMove = chess.turn();

    // Terminal positions do not need UCI search
    if (chess.isGameOver()) {
      const mate = chess.isCheckmate();
      const evalCp = mate ? (sideToMove === 'w' ? -10000 : 10000) : 0;
      const mateIn = mate ? (sideToMove === 'w' ? -1 : 1) : null;
      job.resolve({ move: null, evalCp, mateIn, depth: 0 });
      this.busy = false;
      void this.pump();
      return;
    }

    let latestCp = 0;
    let latestMate: number | null = null;
    let latestDepth = 0;
    let done = false;

    const finish = (bestUci: string | null) => {
      if (done) return;
      done = true;
      w.removeEventListener('message', onMsg);
      window.clearTimeout(timeoutId);

      // Convert Stockfish side-to-move score to White perspective
      const sign = sideToMove === 'w' ? 1 : -1;
      const whiteCp =
        latestMate !== null
          ? (latestMate * sign > 0 ? 1500 : -1500)
          : Math.max(-1500, Math.min(1500, latestCp * sign));
      const whiteMate = latestMate !== null ? latestMate * sign : null;

      let parsedMove: StockfishSearchResult['move'] = null;
      if (bestUci && bestUci !== '(none)' && bestUci.length >= 4) {
        const from = bestUci.slice(0, 2);
        const to = bestUci.slice(2, 4);
        const promotion = bestUci[4] as 'q' | 'r' | 'b' | 'n' | undefined;
        const applied = chess.move({ from, to, promotion });
        if (applied) {
          parsedMove = {
            from: applied.from,
            to: applied.to,
            promotion: applied.promotion,
            san: applied.san,
          };
        }
      }

      job.resolve({
        move: parsedMove,
        evalCp: whiteCp,
        mateIn: whiteMate,
        depth: latestDepth,
      });

      this.busy = false;
      void this.pump();
    };

    const onMsg = (e: MessageEvent<string>) => {
      const line = String(e.data || '').trim();
      if (line.startsWith('info ')) {
        const dMatch = /\bdepth (\d+)/.exec(line);
        if (dMatch) latestDepth = Number(dMatch[1]);

        const cpMatch = /\bscore cp (-?\d+)/.exec(line);
        if (cpMatch) {
          latestCp = Number(cpMatch[1]);
          latestMate = null;
        } else {
          const mateMatch = /\bscore mate (-?\d+)/.exec(line);
          if (mateMatch) {
            latestMate = Number(mateMatch[1]);
          }
        }
      } else if (line.startsWith('bestmove ')) {
        const parts = line.split(/\s+/);
        finish(parts[1] || null);
      }
    };

    const timeoutId = window.setTimeout(() => {
      w.postMessage('stop');
      window.setTimeout(() => finish(null), 120);
    }, Math.max(2500, job.movetimeMs + 1500));

    w.addEventListener('message', onMsg);

    // Apply strength options only when changed
    const clampedSkill = Math.max(0, Math.min(20, Math.round(job.skillLevel)));
    const wantElo = job.elo && job.elo < 2800 ? Math.max(1320, Math.min(2850, job.elo)) : 0;

    if (clampedSkill !== this.lastSkill) {
      w.postMessage(`setoption name Skill Level value ${clampedSkill}`);
      this.lastSkill = clampedSkill;
    }
    if (wantElo !== this.lastElo) {
      if (wantElo > 0) {
        w.postMessage('setoption name UCI_LimitStrength value true');
        w.postMessage(`setoption name UCI_Elo value ${wantElo}`);
      } else {
        w.postMessage('setoption name UCI_LimitStrength value false');
      }
      this.lastElo = wantElo;
    }

    w.postMessage(`position fen ${job.fen}`);
    w.postMessage(`go depth ${job.depth} movetime ${job.movetimeMs}`);
  }
}

export const stockfishClient = new StockfishWasmClient();
