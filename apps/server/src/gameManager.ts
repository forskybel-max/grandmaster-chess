import crypto from 'node:crypto';
import { Chess } from 'chess.js';
import type { Server as SocketIOServer } from 'socket.io';
import {
  calculateEloDelta,
  calculateMatchPayout,
  ECONOMY_CONFIG,
  getTimeControlById,
  type GameEndReason,
  type GameMode,
  type GameStateDTO,
  type MoveRecord,
  type PieceColor,
  type TimeControlCategory,
} from '@grandmaster/shared';
import { getEloForCategory, isUserProActive, prisma, toPlayerSummary } from './db.js';
import type { TelegramBotService } from './bot.js';

interface ActiveGameRuntime {
  id: string;
  chess: Chess;
  whiteId: string;
  blackId: string;
  category: TimeControlCategory;
  initialMs: number;
  incrementMs: number;
  isDaily: boolean;
  whiteTimeMs: number;
  blackTimeMs: number;
  lastMoveAt: number;
  moves: MoveRecord[];
  drawOfferBy: string | null;
  rematchOfferBy: string | null;
  disconnectDeadline: Record<string, number>;
  settling: boolean;
}

interface MatchmakingTicket {
  userId: string;
  elo: number;
  timeControlId: string;
  stakeCrystals: number;
  socketId: string;
  enqueuedAt: number;
}

export class GameManager {
  private io: SocketIOServer;
  private bot: TelegramBotService;
  private activeGames = new Map<string, ActiveGameRuntime>();
  private userSockets = new Map<string, Set<string>>();
  private matchmakingQueue: MatchmakingTicket[] = [];
  private tickInterval: NodeJS.Timeout;

  constructor(io: SocketIOServer, bot: TelegramBotService) {
    this.io = io;
    this.bot = bot;
    this.tickInterval = setInterval(() => {
      void this.tickClocks();
    }, 500);
  }

  public destroy() {
    clearInterval(this.tickInterval);
  }

  public isUserOnline(userId: string): boolean {
    const sockets = this.userSockets.get(userId);
    return Boolean(sockets && sockets.size > 0);
  }

  public registerSocket(userId: string, socketId: string) {
    if (!this.userSockets.has(userId)) {
      this.userSockets.set(userId, new Set());
    }
    this.userSockets.get(userId)!.add(socketId);

    // Clear any disconnect deadline on active games for this user
    for (const runtime of this.activeGames.values()) {
      if ((runtime.whiteId === userId || runtime.blackId === userId) && runtime.disconnectDeadline[userId]) {
        delete runtime.disconnectDeadline[userId];
        void this.broadcastGame(runtime.id);
      }
    }
  }

  public unregisterSocket(userId: string, socketId: string) {
    const set = this.userSockets.get(userId);
    if (set) {
      set.delete(socketId);
      if (set.size === 0) {
        this.userSockets.delete(userId);
        // Remove from matchmaking queue
        this.matchmakingQueue = this.matchmakingQueue.filter((t) => t.userId !== userId);

        // Start 60s reconnect grace timer for live non-daily games
        const now = Date.now();
        for (const runtime of this.activeGames.values()) {
          if (
            !runtime.isDaily &&
            (runtime.whiteId === userId || runtime.blackId === userId) &&
            !runtime.disconnectDeadline[userId]
          ) {
            runtime.disconnectDeadline[userId] = now + ECONOMY_CONFIG.RECONNECT_GRACE_MS;
            void this.broadcastGame(runtime.id);
          }
        }
      }
    }
  }

  private emitToUser(userId: string, event: string, payload: unknown) {
    const sockets = this.userSockets.get(userId);
    if (!sockets) return;
    for (const sid of sockets) {
      this.io.to(sid).emit(event, payload);
    }
  }

  private generateInviteCode(): string {
    return 'GM' + crypto.randomBytes(3).toString('hex').toUpperCase();
  }

  public async createInviteGame(
    creatorId: string,
    params: { timeControlId: string; stakeCrystals: number; mode?: GameMode; preferredColor?: 'w' | 'b' | 'random' }
  ): Promise<GameStateDTO> {
    const tc = getTimeControlById(params.timeControlId);
    const stake = Math.max(0, Math.floor(params.stakeCrystals));

    const creator = await prisma.user.findUniqueOrThrow({ where: { id: creatorId } });
    if (stake > 0 && creator.crystals < stake) {
      throw new Error('INSUFFICIENT_CRYSTALS');
    }

    const inviteCode = this.generateInviteCode();
    const mode: GameMode = tc.isDaily ? 'daily' : params.mode ?? 'friend';

    const game = await prisma.game.create({
      data: {
        inviteCode,
        mode,
        status: 'waiting',
        timeControlId: tc.id,
        category: tc.category,
        initialMs: tc.initialMs,
        incrementMs: tc.incrementMs,
        stakeCrystals: stake,
        potCrystals: stake * 2,
        whiteId: params.preferredColor === 'b' ? null : creatorId,
        blackId: params.preferredColor === 'b' ? creatorId : null,
        whiteTimeMs: tc.initialMs,
        blackTimeMs: tc.initialMs,
      },
      include: { white: true, black: true },
    });

    return this.buildGameDTO(game);
  }

  public async joinInviteGame(joinerId: string, inviteCode: string): Promise<GameStateDTO> {
    const existing = await prisma.game.findUnique({
      where: { inviteCode: inviteCode.toUpperCase() },
      include: { white: true, black: true },
    });
    if (!existing) throw new Error('INVITE_NOT_FOUND');

    // Already in this game
    if (existing.whiteId === joinerId || existing.blackId === joinerId) {
      return this.getGameState(existing.id);
    }

    if (existing.status !== 'waiting' || (!existing.whiteId && !existing.blackId)) {
      throw new Error('GAME_ALREADY_STARTED');
    }

    const creatorId = existing.whiteId ?? existing.blackId!;
    const creatorUser = existing.white ?? existing.black;
    const whiteId = existing.whiteId ? existing.whiteId : joinerId;
    const blackId = existing.blackId ? existing.blackId : joinerId;

    const updated = await this.startEscrowedGame({
      existingGameId: existing.id,
      whiteId,
      blackId,
      timeControlId: existing.timeControlId,
      stakeCrystals: existing.stakeCrystals,
      mode: existing.mode as GameMode,
    });

    const dto = await this.getGameState(updated.id);
    this.io.to(`game:${updated.id}`).emit('game:state', dto);
    this.emitToUser(creatorId, 'game:matched', dto);
    this.emitToUser(joinerId, 'game:matched', dto);

    if (creatorUser) {
      const joiner = await prisma.user.findUnique({ where: { id: joinerId } });
      if (joiner) {
        void this.bot.notifyUser(
          creatorUser.telegramId,
          `⚔️ *${joiner.firstName}* принял твой вызов в GRANDMASTER! Партия началась.`,
          `game_${updated.id}`
        );
      }
    }

    return dto;
  }

  public async listOpenChallenges(excludeUserId?: string): Promise<GameStateDTO[]> {
    const games = await prisma.game.findMany({
      where: {
        status: 'waiting',
        inviteCode: { not: null },
        ...(excludeUserId
          ? {
              AND: [
                { OR: [{ whiteId: null }, { whiteId: { not: excludeUserId } }] },
                { OR: [{ blackId: null }, { blackId: { not: excludeUserId } }] },
              ],
            }
          : {}),
      },
      include: { white: true, black: true },
      orderBy: { createdAt: 'desc' },
      take: 15,
    });
    return games.map((g) => this.buildGameDTO(g));
  }

  public async listActiveGames(userId: string): Promise<GameStateDTO[]> {
    const games = await prisma.game.findMany({
      where: {
        status: 'active',
        OR: [{ whiteId: userId }, { blackId: userId }],
      },
      include: { white: true, black: true },
      orderBy: { lastMoveAt: 'desc' },
      take: 10,
    });
    return Promise.all(games.map((g) => this.getGameState(g.id)));
  }

  public async enqueueMatchmaking(
    userId: string,
    socketId: string,
    params: { timeControlId: string; stakeCrystals: number }
  ): Promise<{ matched: boolean; game?: GameStateDTO }> {
    const tc = getTimeControlById(params.timeControlId);
    const stake = Math.max(0, Math.floor(params.stakeCrystals));

    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (stake > 0 && user.crystals < stake) {
      throw new Error('INSUFFICIENT_CRYSTALS');
    }

    // Remove existing ticket for same user
    this.matchmakingQueue = this.matchmakingQueue.filter((t) => t.userId !== userId);

    const myElo = getEloForCategory(user, tc.category);

    // Find compatible opponent in queue
    const idx = this.matchmakingQueue.findIndex(
      (t) => t.userId !== userId && t.timeControlId === tc.id && t.stakeCrystals === stake
    );

    if (idx !== -1) {
      const opponent = this.matchmakingQueue.splice(idx, 1)[0];
      const swap = Math.random() < 0.5;
      const whiteId = swap ? userId : opponent.userId;
      const blackId = swap ? opponent.userId : userId;

      const game = await this.startEscrowedGame({
        whiteId,
        blackId,
        timeControlId: tc.id,
        stakeCrystals: stake,
        mode: 'matchmaking',
      });

      const dto = await this.getGameState(game.id);
      this.emitToUser(whiteId, 'game:matched', dto);
      this.emitToUser(blackId, 'game:matched', dto);
      return { matched: true, game: dto };
    }

    this.matchmakingQueue.push({
      userId,
      elo: myElo,
      timeControlId: tc.id,
      stakeCrystals: stake,
      socketId,
      enqueuedAt: Date.now(),
    });

    return { matched: false };
  }

  public cancelMatchmaking(userId: string) {
    this.matchmakingQueue = this.matchmakingQueue.filter((t) => t.userId !== userId);
  }

  private async startEscrowedGame(params: {
    existingGameId?: string;
    whiteId: string;
    blackId: string;
    timeControlId: string;
    stakeCrystals: number;
    mode: GameMode;
  }) {
    const tc = getTimeControlById(params.timeControlId);
    const stake = params.stakeCrystals;
    const now = new Date();

    const game = await prisma.$transaction(async (tx) => {
      if (stake > 0) {
        const [whiteUser, blackUser] = await Promise.all([
          tx.user.findUniqueOrThrow({ where: { id: params.whiteId } }),
          tx.user.findUniqueOrThrow({ where: { id: params.blackId } }),
        ]);

        if (whiteUser.crystals < stake || blackUser.crystals < stake) {
          throw new Error('INSUFFICIENT_CRYSTALS');
        }

        await tx.user.update({
          where: { id: params.whiteId },
          data: { crystals: { decrement: stake } },
        });
        await tx.user.update({
          where: { id: params.blackId },
          data: { crystals: { decrement: stake } },
        });

        await tx.walletTransaction.createMany({
          data: [
            {
              userId: params.whiteId,
              type: 'match_stake',
              amount: -stake,
              description: `Ставка в партии ${tc.label} (−${stake} 💎)`,
            },
            {
              userId: params.blackId,
              type: 'match_stake',
              amount: -stake,
              description: `Ставка в партии ${tc.label} (−${stake} 💎)`,
            },
          ],
        });
      }

      if (params.existingGameId) {
        return tx.game.update({
          where: { id: params.existingGameId },
          data: {
            status: 'active',
            whiteId: params.whiteId,
            blackId: params.blackId,
            potCrystals: stake * 2,
            lastMoveAt: now,
          },
          include: { white: true, black: true },
        });
      }

      return tx.game.create({
        data: {
          mode: params.mode,
          status: 'active',
          timeControlId: tc.id,
          category: tc.category,
          initialMs: tc.initialMs,
          incrementMs: tc.incrementMs,
          stakeCrystals: stake,
          potCrystals: stake * 2,
          whiteId: params.whiteId,
          blackId: params.blackId,
          whiteTimeMs: tc.initialMs,
          blackTimeMs: tc.initialMs,
          lastMoveAt: now,
        },
        include: { white: true, black: true },
      });
    });

    const runtime: ActiveGameRuntime = {
      id: game.id,
      chess: new Chess(),
      whiteId: params.whiteId,
      blackId: params.blackId,
      category: tc.category,
      initialMs: tc.initialMs,
      incrementMs: tc.incrementMs,
      isDaily: Boolean(tc.isDaily),
      whiteTimeMs: tc.initialMs,
      blackTimeMs: tc.initialMs,
      lastMoveAt: now.getTime(),
      moves: [],
      drawOfferBy: null,
      rematchOfferBy: null,
      disconnectDeadline: {},
      settling: false,
    };

    this.activeGames.set(game.id, runtime);
    return game;
  }

  private async ensureRuntimeLoaded(gameId: string): Promise<ActiveGameRuntime | null> {
    const existing = this.activeGames.get(gameId);
    if (existing) return existing;

    const dbGame = await prisma.game.findUnique({ where: { id: gameId } });
    if (!dbGame || dbGame.status !== 'active' || !dbGame.whiteId || !dbGame.blackId) {
      return null;
    }

    const chess = new Chess();
    let moves: MoveRecord[] = [];
    try {
      moves = JSON.parse(dbGame.movesJson);
      for (const m of moves) {
        chess.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] });
      }
    } catch {
      chess.load(dbGame.fen);
    }

    const runtime: ActiveGameRuntime = {
      id: dbGame.id,
      chess,
      whiteId: dbGame.whiteId,
      blackId: dbGame.blackId,
      category: dbGame.category as TimeControlCategory,
      initialMs: dbGame.initialMs,
      incrementMs: dbGame.incrementMs,
      isDaily: dbGame.category === 'daily',
      whiteTimeMs: dbGame.whiteTimeMs,
      blackTimeMs: dbGame.blackTimeMs,
      lastMoveAt: dbGame.lastMoveAt ? dbGame.lastMoveAt.getTime() : Date.now(),
      moves,
      drawOfferBy: null,
      rematchOfferBy: null,
      disconnectDeadline: {},
      settling: false,
    };

    this.activeGames.set(gameId, runtime);
    return runtime;
  }

  public async makeMove(
    gameId: string,
    userId: string,
    moveInput: { from: string; to: string; promotion?: string }
  ): Promise<GameStateDTO> {
    const runtime = await this.ensureRuntimeLoaded(gameId);
    if (!runtime || runtime.settling) throw new Error('GAME_NOT_ACTIVE');

    const turn = runtime.chess.turn();
    const expectedPlayer = turn === 'w' ? runtime.whiteId : runtime.blackId;
    if (expectedPlayer !== userId) throw new Error('NOT_YOUR_TURN');

    const now = Date.now();
    // Apply elapsed time only after first move has been made by both (or immediately after move 1)
    const elapsed = runtime.moves.length >= 2 ? now - runtime.lastMoveAt : 0;

    if (turn === 'w') {
      runtime.whiteTimeMs = Math.max(0, runtime.whiteTimeMs - elapsed);
      if (runtime.whiteTimeMs <= 0) {
        await this.settleGame(runtime, runtime.blackId, 'timeout');
        return this.getGameState(gameId);
      }
    } else {
      runtime.blackTimeMs = Math.max(0, runtime.blackTimeMs - elapsed);
      if (runtime.blackTimeMs <= 0) {
        await this.settleGame(runtime, runtime.whiteId, 'timeout');
        return this.getGameState(gameId);
      }
    }

    const move = runtime.chess.move({
      from: moveInput.from,
      to: moveInput.to,
      promotion: (moveInput.promotion as 'q' | 'r' | 'b' | 'n' | undefined) ?? 'q',
    });

    if (!move) throw new Error('ILLEGAL_MOVE');

    // Apply increment (for daily games, reset mover's clock to 24h)
    if (runtime.isDaily) {
      if (turn === 'w') runtime.whiteTimeMs = runtime.initialMs;
      else runtime.blackTimeMs = runtime.initialMs;
    } else if (runtime.moves.length >= 2) {
      if (turn === 'w') runtime.whiteTimeMs += runtime.incrementMs;
      else runtime.blackTimeMs += runtime.incrementMs;
    }

    runtime.lastMoveAt = now;
    runtime.drawOfferBy = null;

    const record: MoveRecord = {
      san: move.san,
      uci: `${move.from}${move.to}${move.promotion ?? ''}`,
      fen: runtime.chess.fen(),
      color: turn,
      timestamp: now,
      whiteTimeMs: runtime.whiteTimeMs,
      blackTimeMs: runtime.blackTimeMs,
    };
    runtime.moves.push(record);

    await prisma.game.update({
      where: { id: gameId },
      data: {
        fen: runtime.chess.fen(),
        pgn: runtime.chess.pgn(),
        movesJson: JSON.stringify(runtime.moves),
        whiteTimeMs: runtime.whiteTimeMs,
        blackTimeMs: runtime.blackTimeMs,
        lastMoveAt: new Date(now),
      },
    });

    // Check game-ending conditions
    if (runtime.chess.isCheckmate()) {
      await this.settleGame(runtime, userId, 'checkmate');
    } else if (runtime.chess.isStalemate()) {
      await this.settleGame(runtime, null, 'stalemate');
    } else if (runtime.chess.isThreefoldRepetition()) {
      await this.settleGame(runtime, null, 'threefold');
    } else if (runtime.chess.isInsufficientMaterial()) {
      await this.settleGame(runtime, null, 'insufficient');
    } else if (runtime.chess.isDraw()) {
      await this.settleGame(runtime, null, 'fifty_move');
    } else if (runtime.isDaily) {
      // Notify opponent in Telegram that it's their turn in Daily 24h game
      const nextId = turn === 'w' ? runtime.blackId : runtime.whiteId;
      const nextUser = await prisma.user.findUnique({ where: { id: nextId } });
      if (nextUser) {
        void this.bot.notifyUser(
          nextUser.telegramId,
          `♟️ Твой ход в заочной партии GRANDMASTER! (Последний ход: *${move.san}*)`,
          `game_${gameId}`
        );
      }
    }

    const dto = await this.getGameState(gameId);
    this.io.to(`game:${gameId}`).emit('game:state', dto);
    return dto;
  }

  public async resign(gameId: string, userId: string): Promise<GameStateDTO> {
    const runtime = await this.ensureRuntimeLoaded(gameId);
    if (!runtime || runtime.settling) throw new Error('GAME_NOT_ACTIVE');
    if (runtime.whiteId !== userId && runtime.blackId !== userId) throw new Error('NOT_A_PLAYER');

    const winnerId = runtime.whiteId === userId ? runtime.blackId : runtime.whiteId;
    await this.settleGame(runtime, winnerId, 'resign');
    const dto = await this.getGameState(gameId);
    this.io.to(`game:${gameId}`).emit('game:state', dto);
    return dto;
  }

  public async offerDraw(gameId: string, userId: string): Promise<GameStateDTO> {
    const runtime = await this.ensureRuntimeLoaded(gameId);
    if (!runtime || runtime.settling) throw new Error('GAME_NOT_ACTIVE');
    if (runtime.whiteId !== userId && runtime.blackId !== userId) throw new Error('NOT_A_PLAYER');

    runtime.drawOfferBy = userId;
    const dto = await this.getGameState(gameId);
    this.io.to(`game:${gameId}`).emit('game:state', dto);
    return dto;
  }

  public async respondDraw(gameId: string, userId: string, accept: boolean): Promise<GameStateDTO> {
    const runtime = await this.ensureRuntimeLoaded(gameId);
    if (!runtime || runtime.settling) throw new Error('GAME_NOT_ACTIVE');
    if (!runtime.drawOfferBy || runtime.drawOfferBy === userId) throw new Error('NO_DRAW_OFFER');

    if (accept) {
      await this.settleGame(runtime, null, 'draw_agreement');
    } else {
      runtime.drawOfferBy = null;
    }

    const dto = await this.getGameState(gameId);
    this.io.to(`game:${gameId}`).emit('game:state', dto);
    return dto;
  }

  public async requestRematch(gameId: string, userId: string): Promise<{ created?: GameStateDTO; offered?: boolean }> {
    const dbGame = await prisma.game.findUnique({ where: { id: gameId } });
    if (!dbGame || dbGame.status !== 'finished' || !dbGame.whiteId || !dbGame.blackId) {
      throw new Error('GAME_NOT_FINISHED');
    }
    if (dbGame.whiteId !== userId && dbGame.blackId !== userId) throw new Error('NOT_A_PLAYER');

    const key = `rematch:${gameId}`;
    const existingOffer = this.rematchOffers.get(key);
    if (existingOffer && existingOffer !== userId) {
      this.rematchOffers.delete(key);
      // Create fresh game with swapped colors
      const newGame = await this.startEscrowedGame({
        whiteId: dbGame.blackId,
        blackId: dbGame.whiteId,
        timeControlId: dbGame.timeControlId,
        stakeCrystals: dbGame.stakeCrystals,
        mode: dbGame.mode as GameMode,
      });
      const dto = await this.getGameState(newGame.id);
      this.io.to(`game:${gameId}`).emit('game:rematch_created', dto);
      this.emitToUser(dbGame.whiteId, 'game:matched', dto);
      this.emitToUser(dbGame.blackId, 'game:matched', dto);
      return { created: dto };
    }

    this.rematchOffers.set(key, userId);
    this.io.to(`game:${gameId}`).emit('game:rematch_offered', { gameId, byUserId: userId });

    const opponentId = dbGame.whiteId === userId ? dbGame.blackId : dbGame.whiteId;
    const [requester, opponent] = await Promise.all([
      prisma.user.findUnique({ where: { id: userId } }),
      prisma.user.findUnique({ where: { id: opponentId } }),
    ]);
    if (requester && opponent) {
      void this.bot.notifyUser(
        opponent.telegramId,
        `🔥 *${requester.firstName}* зовёт тебя на реванш в GRANDMASTER!`,
        `game_${gameId}`
      );
    }

    return { offered: true };
  }

  private rematchOffers = new Map<string, string>();

  private async tickClocks() {
    const now = Date.now();
    for (const runtime of Array.from(this.activeGames.values())) {
      if (runtime.settling) continue;

      // 1. Check 60s reconnect grace timer
      for (const [uid, deadline] of Object.entries(runtime.disconnectDeadline)) {
        if (now >= deadline) {
          const winnerId = uid === runtime.whiteId ? runtime.blackId : runtime.whiteId;
          await this.settleGame(runtime, winnerId, 'abandon');
          await this.broadcastGame(runtime.id);
          break;
        }
      }

      if (runtime.settling) continue;

      // 2. Check live clock timeout (after both sides have made at least 1 move)
      if (runtime.moves.length >= 2) {
        const turn = runtime.chess.turn();
        const elapsed = now - runtime.lastMoveAt;
        const remaining = (turn === 'w' ? runtime.whiteTimeMs : runtime.blackTimeMs) - elapsed;
        if (remaining <= 0) {
          if (turn === 'w') runtime.whiteTimeMs = 0;
          else runtime.blackTimeMs = 0;
          const winnerId = turn === 'w' ? runtime.blackId : runtime.whiteId;
          await this.settleGame(runtime, winnerId, 'timeout');
          await this.broadcastGame(runtime.id);
        }
      }
    }
  }

  private async settleGame(
    runtime: ActiveGameRuntime,
    winnerId: string | null,
    reason: GameEndReason
  ) {
    if (runtime.settling) return;
    runtime.settling = true;

    try {
      await prisma.$transaction(async (tx) => {
        const dbGame = await tx.game.findUniqueOrThrow({ where: { id: runtime.id } });
        if (dbGame.status === 'finished') return;

        const [whiteUser, blackUser] = await Promise.all([
          tx.user.findUniqueOrThrow({ where: { id: runtime.whiteId } }),
          tx.user.findUniqueOrThrow({ where: { id: runtime.blackId } }),
        ]);

        const whiteElo = getEloForCategory(whiteUser, runtime.category);
        const blackElo = getEloForCategory(blackUser, runtime.category);

        const whiteScore: 1 | 0.5 | 0 = winnerId === null ? 0.5 : winnerId === runtime.whiteId ? 1 : 0;
        const blackScore: 1 | 0.5 | 0 = winnerId === null ? 0.5 : winnerId === runtime.blackId ? 1 : 0;

        const whiteDelta = calculateEloDelta(whiteElo, blackElo, whiteScore, whiteUser.gamesPlayed);
        const blackDelta = calculateEloDelta(blackElo, whiteElo, blackScore, blackUser.gamesPlayed);

        const eloField =
          runtime.category === 'bullet'
            ? 'eloBullet'
            : runtime.category === 'blitz'
              ? 'eloBlitz'
              : runtime.category === 'rapid'
                ? 'eloRapid'
                : 'eloDaily';

        let rakeCrystals = 0;
        let winnerPayout = 0;

        // Crystal escrow settlement
        if (dbGame.stakeCrystals > 0) {
          if (winnerId === null) {
            // Draw -> 100% refund to both players
            await tx.user.update({
              where: { id: runtime.whiteId },
              data: { crystals: { increment: dbGame.stakeCrystals } },
            });
            await tx.user.update({
              where: { id: runtime.blackId },
              data: { crystals: { increment: dbGame.stakeCrystals } },
            });
            await tx.walletTransaction.createMany({
              data: [
                {
                  userId: runtime.whiteId,
                  type: 'match_refund',
                  amount: dbGame.stakeCrystals,
                  description: `Возврат ставки при ничьей (+${dbGame.stakeCrystals} 💎)`,
                },
                {
                  userId: runtime.blackId,
                  type: 'match_refund',
                  amount: dbGame.stakeCrystals,
                  description: `Возврат ставки при ничьей (+${dbGame.stakeCrystals} 💎)`,
                },
              ],
            });
          } else {
            const winnerUser = winnerId === runtime.whiteId ? whiteUser : blackUser;
            const calc = calculateMatchPayout(dbGame.stakeCrystals, isUserProActive(winnerUser));
            rakeCrystals = calc.rake;
            winnerPayout = calc.payout;

            await tx.user.update({
              where: { id: winnerId },
              data: { crystals: { increment: winnerPayout } },
            });

            await tx.walletTransaction.create({
              data: {
                userId: winnerId,
                type: 'match_win',
                amount: winnerPayout,
                description:
                  rakeCrystals === 0
                    ? `Победа в матче (+${winnerPayout} 💎 • 0% PRO)`
                    : `Победа в матче (+${winnerPayout} 💎, комиссия ${rakeCrystals} 💎)`,
              },
            });
          }
        }

        // Update ELO & match stats
        await tx.user.update({
          where: { id: runtime.whiteId },
          data: {
            [eloField]: Math.max(100, whiteElo + whiteDelta),
            gamesPlayed: { increment: 1 },
            gamesWon: { increment: whiteScore === 1 ? 1 : 0 },
            gamesDraw: { increment: whiteScore === 0.5 ? 1 : 0 },
          },
        });

        await tx.user.update({
          where: { id: runtime.blackId },
          data: {
            [eloField]: Math.max(100, blackElo + blackDelta),
            gamesPlayed: { increment: 1 },
            gamesWon: { increment: blackScore === 1 ? 1 : 0 },
            gamesDraw: { increment: blackScore === 0.5 ? 1 : 0 },
          },
        });

        await tx.game.update({
          where: { id: runtime.id },
          data: {
            status: 'finished',
            winnerId,
            endReason: reason,
            whiteTimeMs: runtime.whiteTimeMs,
            blackTimeMs: runtime.blackTimeMs,
            whiteEloDelta: whiteDelta,
            blackEloDelta: blackDelta,
            rakeCrystals,
            winnerPayout,
            finishedAt: new Date(),
          },
        });
      });
    } finally {
      this.activeGames.delete(runtime.id);
    }
  }

  public async getGameState(gameId: string): Promise<GameStateDTO> {
    const dbGame = await prisma.game.findUnique({
      where: { id: gameId },
      include: { white: true, black: true },
    });
    if (!dbGame) throw new Error('GAME_NOT_FOUND');

    const runtime = this.activeGames.get(gameId);
    return this.buildGameDTO(dbGame, runtime);
  }

  private async broadcastGame(gameId: string) {
    try {
      const dto = await this.getGameState(gameId);
      this.io.to(`game:${gameId}`).emit('game:state', dto);
    } catch {
      // ignore
    }
  }

  private buildGameDTO(
    dbGame: Awaited<ReturnType<typeof prisma.game.findUnique>> & {
      white?: Awaited<ReturnType<typeof prisma.user.findUnique>>;
      black?: Awaited<ReturnType<typeof prisma.user.findUnique>>;
    },
    runtime?: ActiveGameRuntime
  ): GameStateDTO {
    if (!dbGame) throw new Error('GAME_NOT_FOUND');
    const category = dbGame.category as TimeControlCategory;
    let moves: MoveRecord[] = [];
    if (runtime) {
      moves = runtime.moves;
    } else {
      try {
        moves = JSON.parse(dbGame.movesJson);
      } catch {
        moves = [];
      }
    }

    const chess = runtime ? runtime.chess : new Chess(dbGame.fen);
    const turn = chess.turn() as PieceColor;

    let whiteTimeMs = runtime ? runtime.whiteTimeMs : dbGame.whiteTimeMs;
    let blackTimeMs = runtime ? runtime.blackTimeMs : dbGame.blackTimeMs;

    if (runtime && dbGame.status === 'active' && moves.length >= 2) {
      const elapsed = Date.now() - runtime.lastMoveAt;
      if (turn === 'w') whiteTimeMs = Math.max(0, whiteTimeMs - elapsed);
      else blackTimeMs = Math.max(0, blackTimeMs - elapsed);
    }

    return {
      id: dbGame.id,
      inviteCode: dbGame.inviteCode,
      mode: dbGame.mode as GameMode,
      status: dbGame.status as GameStateDTO['status'],
      timeControlId: dbGame.timeControlId,
      category,
      initialMs: dbGame.initialMs,
      incrementMs: dbGame.incrementMs,
      stakeCrystals: dbGame.stakeCrystals,
      potCrystals: dbGame.potCrystals,
      rakeCrystals: dbGame.rakeCrystals,
      winnerPayout: dbGame.winnerPayout,
      fen: runtime ? runtime.chess.fen() : dbGame.fen,
      pgn: runtime ? runtime.chess.pgn() : dbGame.pgn,
      moves,
      turn,
      white: dbGame.white ? toPlayerSummary(dbGame.white, category, this.isUserOnline(dbGame.white.id)) : null,
      black: dbGame.black ? toPlayerSummary(dbGame.black, category, this.isUserOnline(dbGame.black.id)) : null,
      whiteTimeMs,
      blackTimeMs,
      lastMoveAt: runtime ? runtime.lastMoveAt : dbGame.lastMoveAt ? dbGame.lastMoveAt.getTime() : null,
      winnerId: dbGame.winnerId,
      endReason: dbGame.endReason as GameEndReason | null,
      whiteEloDelta: dbGame.whiteEloDelta,
      blackEloDelta: dbGame.blackEloDelta,
      drawOfferBy: runtime?.drawOfferBy ?? null,
      rematchOfferBy: this.rematchOffers.get(`rematch:${dbGame.id}`) ?? null,
      disconnectDeadline: runtime?.disconnectDeadline ?? {},
      createdAt: dbGame.createdAt.toISOString(),
      finishedAt: dbGame.finishedAt ? dbGame.finishedAt.toISOString() : null,
    };
  }
}
