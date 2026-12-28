import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Fastify, { type FastifyRequest } from 'fastify';
import cors from '@fastify/cors';
import fastifyStatic from '@fastify/static';
import { Server as SocketIOServer } from 'socket.io';
import { z } from 'zod';
import {
  calculateEloDelta,
  COSMETICS_CATALOG,
  CRYSTAL_PACKS,
  detectOpening,
  ECONOMY_CONFIG,
  TIME_CONTROLS,
  type ColorSplitStats,
  type EloHistoryPoint,
  type FriendH2H,
  type MoveRecord,
  type OpeningStatEntry,
  type ProAnalyticsDTO,
  type TimeControlCategory,
} from '@grandmaster/shared';
import { authenticateRequest } from './auth.js';
import { isUserProActive, parseOwnedCosmetics, prisma, toPlayerSummary, toUserProfile } from './db.js';
import { TelegramBotService } from './bot.js';
import { GameManager } from './gameManager.js';
import { getClubLeaderboard } from './club.js';

const PORT = Number(process.env.PORT || 3001);
const HOST = process.env.HOST || '0.0.0.0';

async function bootstrap() {
  const app = Fastify({ logger: false });

  await app.register(cors, {
    origin: true,
    credentials: true,
  });

  app.setErrorHandler((err, _req, reply) => {
    const e = err as Error & { statusCode?: number };
    const known400 = new Set([
      'INSUFFICIENT_CRYSTALS',
      'CANNOT_JOIN_OWN_GAME',
      'GAME_ALREADY_STARTED',
      'INVALID_TIME_CONTROL',
      'PACK_NOT_FOUND',
      'ITEM_NOT_FOUND',
      'INVALID_PNG_DATA_URL',
    ]);
    const known404 = new Set(['INVITE_NOT_FOUND', 'GAME_NOT_FOUND']);
    const status =
      e.statusCode ??
      (known404.has(e.message) ? 404 : known400.has(e.message) ? 400 : 500);
    reply.code(status).send({
      error: e.message || 'INTERNAL_ERROR',
      message: e.message || 'INTERNAL_ERROR',
    });
  });

  const bot = new TelegramBotService();

  const io = new SocketIOServer(app.server, {
    cors: { origin: true, credentials: true },
  });

  const gameManager = new GameManager(io, bot);

  // Helper to resolve authenticated user from Fastify request headers
  async function requireUser(req: FastifyRequest) {
    const initData = (req.headers['x-telegram-init-data'] as string) || '';
    const devUserKey = (req.headers['x-dev-user'] as string) || '';
    const user = await authenticateRequest({ initData, devUserKey });
    if (!user) {
      const err = new Error('UNAUTHORIZED');
      (err as Error & { statusCode?: number }).statusCode = 401;
      throw err;
    }
    return user;
  }

  // === REST API ===

  app.get('/api/health', async () => {
    let dbConnected = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      dbConnected = true;
    } catch (err) {
      console.error('[Health] DB check failed:', (err as Error).message);
    }
    const dbUrl = process.env.DATABASE_URL || '';
    const dbProvider =
      dbUrl.startsWith('postgres://') || dbUrl.startsWith('postgresql://')
        ? 'postgresql'
        : 'sqlite';
    return {
      ok: dbConnected,
      brand: 'GRANDMASTER',
      dbConnected,
      dbProvider,
      botEnabled: bot.isEnabled(),
      botUsername: bot.getBotUsername(),
      webhookMode: process.env.TELEGRAM_USE_WEBHOOK === 'true',
      devAuthEnabled: process.env.ALLOW_DEV_AUTH !== 'false',
    };
  });

  // Telegram Bot Webhook endpoint for serverless Cloud Run (scales to 0 when idle!)
  app.post('/api/telegram/webhook', async (req, reply) => {
    const secret = req.headers['x-telegram-bot-api-secret-token'];
    if (secret !== bot.getWebhookSecret()) {
      reply.code(401);
      return { ok: false };
    }
    try {
      await bot.handleWebhookUpdate(req.body);
    } catch (err) {
      console.error('[Webhook] Update error:', (err as Error).message);
    }
    return { ok: true };
  });

  app.get('/api/me', async (req) => {
    const user = await requireUser(req);
    return {
      user: toUserProfile(user),
      economy: ECONOMY_CONFIG,
      packs: CRYSTAL_PACKS,
      timeControls: TIME_CONTROLS,
      botUsername: bot.getBotUsername(),
      botEnabled: bot.isEnabled(),
    };
  });

  app.patch('/api/me/language', async (req) => {
    const user = await requireUser(req);
    const body = z.object({ language: z.enum(['ru', 'en']) }).parse(req.body);
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { language: body.language },
    });
    return { user: toUserProfile(updated) };
  });

  // Create Friend Challenge Invite
  app.post('/api/games/invite', async (req) => {
    const user = await requireUser(req);
    const body = z
      .object({
        timeControlId: z.string(),
        stakeCrystals: z.number().int().min(0).max(ECONOMY_CONFIG.MAX_STAKE),
        preferredColor: z.enum(['w', 'b', 'random']).optional(),
      })
      .parse(req.body);

    const game = await gameManager.createInviteGame(user.id, body);
    return {
      game,
      shareUrl: bot.getStartAppLink(`invite_${game.inviteCode}`),
    };
  });

  app.get('/api/games/open', async (req) => {
    const user = await requireUser(req);
    const games = await gameManager.listOpenChallenges(user.id);
    return { games };
  });

  app.get('/api/games/active', async (req) => {
    const user = await requireUser(req);
    const games = await gameManager.listActiveGames(user.id);
    return { games };
  });

  app.get('/api/leaderboard', async (req) => {
    await requireUser(req);
    const query = (req.query as { category?: string }) || {};
    const cat =
      query.category === 'bullet' ||
      query.category === 'rapid' ||
      query.category === 'daily' ||
      query.category === 'puzzles'
        ? query.category
        : 'blitz';
    const entries = await getClubLeaderboard(cat, (uid) => gameManager.isUserOnline(uid));
    return { entries };
  });

  app.get('/api/games/invite/:code', async (req) => {
    await requireUser(req);
    const { code } = req.params as { code: string };
    const dbGame = await prisma.game.findUnique({
      where: { inviteCode: code.toUpperCase() },
    });
    if (!dbGame) {
      const err = new Error('INVITE_NOT_FOUND');
      (err as Error & { statusCode?: number }).statusCode = 404;
      throw err;
    }
    const game = await gameManager.getGameState(dbGame.id);
    return { game };
  });

  app.post('/api/games/invite/:code/join', async (req) => {
    const user = await requireUser(req);
    const { code } = req.params as { code: string };
    const game = await gameManager.joinInviteGame(user.id, code);
    return { game };
  });

  app.get('/api/games/history', async (req) => {
    const user = await requireUser(req);
    const games = await prisma.game.findMany({
      where: {
        status: 'finished',
        OR: [{ whiteId: user.id }, { blackId: user.id }],
      },
      include: { white: true, black: true },
      orderBy: { finishedAt: 'desc' },
      take: 30,
    });

    const dtos = await Promise.all(games.map((g) => gameManager.getGameState(g.id)));
    return { games: dtos };
  });

  // PRO Analytics: ELO history curve, White/Black split, Top Openings, Streaks
  app.get('/api/me/analytics', async (req) => {
    const user = await requireUser(req);
    const isPro = isUserProActive(user);

    const games = await prisma.game.findMany({
      where: {
        status: 'finished',
        OR: [{ whiteId: user.id }, { blackId: user.id }],
      },
      include: { white: true, black: true },
      orderBy: { finishedAt: 'asc' },
      take: 80,
    });

    const whiteStats: ColorSplitStats = { games: 0, wins: 0, draws: 0, losses: 0, winrate: 0 };
    const blackStats: ColorSplitStats = { games: 0, wins: 0, draws: 0, losses: 0, winrate: 0 };
    const openingMap = new Map<string, OpeningStatEntry>();

    let currentStreak = 0;
    let bestStreak = 0;
    let totalPlies = 0;
    let bestWinOpponent: { name: string; elo: number } | null = null;

    const ratedGames: {
      date: string;
      delta: number;
      category: TimeControlCategory;
    }[] = [];

    for (const g of games) {
      const isWhite = g.whiteId === user.id;
      const bucket = isWhite ? whiteStats : blackStats;
      bucket.games += 1;

      const won = g.winnerId === user.id;
      const draw = g.winnerId === null;
      if (won) {
        bucket.wins += 1;
        currentStreak += 1;
        if (currentStreak > bestStreak) bestStreak = currentStreak;
        const opp = isWhite ? g.black : g.white;
        if (opp) {
          const oppElo =
            g.category === 'bullet'
              ? opp.eloBullet
              : g.category === 'rapid'
                ? opp.eloRapid
                : g.category === 'daily'
                  ? opp.eloDaily
                  : opp.eloBlitz;
          if (!bestWinOpponent || oppElo > bestWinOpponent.elo) {
            bestWinOpponent = { name: opp.firstName, elo: oppElo };
          }
        }
      } else if (draw) {
        bucket.draws += 1;
        currentStreak = 0;
      } else {
        bucket.losses += 1;
        currentStreak = 0;
      }

      let parsedMoves: MoveRecord[] = [];
      try {
        parsedMoves = JSON.parse(g.movesJson || '[]') as MoveRecord[];
      } catch {
        parsedMoves = [];
      }
      totalPlies += parsedMoves.length;

      if (parsedMoves.length >= 2) {
        const op = detectOpening(parsedMoves.map((m) => m.san));
        const key = op.en;
        let entry = openingMap.get(key);
        if (!entry) {
          entry = { name: op, games: 0, wins: 0, draws: 0, losses: 0, winrate: 0 };
          openingMap.set(key, entry);
        }
        entry.games += 1;
        if (won) entry.wins += 1;
        else if (draw) entry.draws += 1;
        else entry.losses += 1;
      }

      const delta = isWhite ? g.whiteEloDelta : g.blackEloDelta;
      if (g.mode !== 'bot' && delta !== 0) {
        ratedGames.push({
          date: (g.finishedAt ?? g.createdAt).toISOString(),
          delta,
          category: (g.category as TimeControlCategory) || 'blitz',
        });
      }
    }

    whiteStats.winrate = whiteStats.games > 0 ? Math.round((whiteStats.wins / whiteStats.games) * 100) : 0;
    blackStats.winrate = blackStats.games > 0 ? Math.round((blackStats.wins / blackStats.games) * 100) : 0;

    // Reconstruct ELO curve working backward from current Blitz ELO
    const eloHistory: EloHistoryPoint[] = [];
    let runningElo = user.eloBlitz;
    const reversedPoints: EloHistoryPoint[] = [];
    for (let i = ratedGames.length - 1; i >= 0; i--) {
      const rg = ratedGames[i];
      const dt = new Date(rg.date);
      reversedPoints.push({
        date: rg.date,
        label: `${dt.getDate()}.${String(dt.getMonth() + 1).padStart(2, '0')}`,
        elo: runningElo,
        delta: rg.delta,
        category: rg.category,
      });
      runningElo = Math.max(400, runningElo - rg.delta);
    }
    reversedPoints.reverse();

    if (reversedPoints.length > 0) {
      eloHistory.push({
        date: reversedPoints[0].date,
        label: 'Start',
        elo: runningElo,
        delta: 0,
        category: reversedPoints[0].category,
      });
      eloHistory.push(...reversedPoints.slice(-14));
    } else {
      eloHistory.push({
        date: new Date().toISOString(),
        label: 'Now',
        elo: user.eloBlitz,
        delta: 0,
        category: 'blitz',
      });
    }

    const topOpenings = Array.from(openingMap.values())
      .map((o) => ({
        ...o,
        winrate: o.games > 0 ? Math.round((o.wins / o.games) * 100) : 0,
      }))
      .sort((a, b) => b.games - a.games || b.winrate - a.winrate)
      .slice(0, 5);

    const analytics: ProAnalyticsDTO = {
      isPro,
      currentStreak,
      bestStreak,
      avgPlies: games.length > 0 ? Math.round(totalPlies / games.length) : 0,
      bestWinOpponent,
      eloHistory,
      whiteStats,
      blackStats,
      topOpenings,
    };

    return { analytics };
  });

  app.get('/api/games/:id', async (req) => {
    await requireUser(req);
    const { id } = req.params as { id: string };
    const game = await gameManager.getGameState(id);
    return { game };
  });

  // Save finished local Bot game to history so player can review it with Live Orb anytime
  app.post('/api/games/bot-result', async (req) => {
    const user = await requireUser(req);
    const body = z
      .object({
        botName: z.string(),
        botElo: z.number().int(),
        playerColor: z.enum(['w', 'b']),
        fen: z.string(),
        pgn: z.string(),
        moves: z.array(z.any()),
        outcome: z.enum(['win', 'loss', 'draw']),
        endReason: z.string(),
      })
      .parse(req.body);

    const game = await prisma.game.create({
      data: {
        mode: 'bot',
        status: 'finished',
        timeControlId: 'rapid_10_0',
        category: 'rapid',
        initialMs: 600_000,
        incrementMs: 0,
        stakeCrystals: 0,
        fen: body.fen,
        pgn: body.pgn,
        movesJson: JSON.stringify(body.moves),
        whiteId: body.playerColor === 'w' ? user.id : null,
        blackId: body.playerColor === 'b' ? user.id : null,
        whiteTimeMs: 600_000,
        blackTimeMs: 600_000,
        winnerId: body.outcome === 'win' ? user.id : null,
        endReason: body.endReason,
        finishedAt: new Date(),
      },
    });

    return { id: game.id };
  });

  // Friends H2H list computed from played games
  app.get('/api/friends', async (req) => {
    const user = await requireUser(req);
    const games = await prisma.game.findMany({
      where: {
        status: 'finished',
        mode: { in: ['friend', 'daily', 'matchmaking'] },
        OR: [{ whiteId: user.id }, { blackId: user.id }],
        AND: [{ whiteId: { not: null } }, { blackId: { not: null } }],
      },
      include: { white: true, black: true },
      orderBy: { finishedAt: 'desc' },
      take: 200,
    });

    const map = new Map<string, FriendH2H>();
    for (const g of games) {
      const opp = g.whiteId === user.id ? g.black : g.white;
      if (!opp || opp.id === user.id) continue;

      let entry = map.get(opp.id);
      if (!entry) {
        entry = {
          friend: toPlayerSummary(opp, 'blitz', gameManager.isUserOnline(opp.id)),
          myWins: 0,
          friendWins: 0,
          draws: 0,
          totalGames: 0,
          lastPlayedAt: (g.finishedAt ?? g.createdAt).toISOString(),
          online: gameManager.isUserOnline(opp.id),
        };
        map.set(opp.id, entry);
      }

      entry.totalGames += 1;
      if (!g.winnerId) entry.draws += 1;
      else if (g.winnerId === user.id) entry.myWins += 1;
      else entry.friendWins += 1;
    }

    return { friends: Array.from(map.values()) };
  });

  // Wallet & Telegram Stars Checkout
  app.get('/api/wallet/transactions', async (req) => {
    const user = await requireUser(req);
    const transactions = await prisma.walletTransaction.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });
    return {
      transactions: transactions.map((tx) => ({
        id: tx.id,
        type: tx.type,
        amount: tx.amount,
        starsSpent: tx.starsSpent,
        description: tx.description,
        createdAt: tx.createdAt.toISOString(),
      })),
    };
  });

  app.post('/api/stars/invoice', async (req) => {
    const user = await requireUser(req);
    const { packId } = z.object({ packId: z.string() }).parse(req.body);
    const pack = CRYSTAL_PACKS.find((p) => p.id === packId);
    if (!pack) {
      const err = new Error('PACK_NOT_FOUND');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }

    if (bot.isEnabled()) {
      const invoiceUrl = await bot.createStarsInvoiceLink(user.id, packId);
      return { mode: 'telegram_stars', invoiceUrl, pack };
    }

    return { mode: 'dev_mock', invoiceUrl: null, pack };
  });

  // Dev-mode simulator for Telegram Stars purchase (disabled when ALLOW_DEV_AUTH=false)
  app.post('/api/stars/dev-complete', async (req) => {
    if (process.env.ALLOW_DEV_AUTH === 'false') {
      const err = new Error('FORBIDDEN');
      (err as Error & { statusCode?: number }).statusCode = 403;
      throw err;
    }
    const user = await requireUser(req);
    const { packId } = z.object({ packId: z.string() }).parse(req.body);
    const pack = CRYSTAL_PACKS.find((p) => p.id === packId);
    if (!pack) throw new Error('PACK_NOT_FOUND');

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id: user.id },
        data: { crystals: { increment: pack.crystals } },
      });
      await tx.walletTransaction.create({
        data: {
          userId: user.id,
          type: 'stars_purchase',
          amount: pack.crystals,
          starsSpent: pack.stars,
          description: `Пополнение +${pack.crystals} 💎 за ${pack.stars} ★ (Dev)`,
        },
      });
      return u;
    });

    return { user: toUserProfile(updated) };
  });

  // PRO Subscription purchase with Crystals
  app.post('/api/pro/subscribe', async (req) => {
    const user = await requireUser(req);
    const { plan } = z.object({ plan: z.enum(['monthly', 'yearly']) }).parse(req.body);
    const cfg = ECONOMY_CONFIG.PRO_PLANS[plan];

    if (user.crystals < cfg.priceCrystals) {
      const err = new Error('INSUFFICIENT_CRYSTALS');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }

    const baseTime =
      isUserProActive(user) && user.proExpiresAt ? user.proExpiresAt.getTime() : Date.now();
    const nextExpiry = new Date(baseTime + cfg.days * 86_400_000);

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id: user.id },
        data: {
          crystals: { decrement: cfg.priceCrystals },
          isPro: true,
          proExpiresAt: nextExpiry,
        },
      });
      await tx.walletTransaction.create({
        data: {
          userId: user.id,
          type: 'pro_subscription',
          amount: -cfg.priceCrystals,
          description: `Подписка GRANDMASTER PRO (${cfg.label.ru})`,
        },
      });
      return u;
    });

    return { user: toUserProfile(updated) };
  });

  // Cosmetics Shop: Buy & Equip
  app.post('/api/shop/buy', async (req) => {
    const user = await requireUser(req);
    const { itemId } = z.object({ itemId: z.string() }).parse(req.body);
    const item = COSMETICS_CATALOG.find((c) => c.id === itemId);
    if (!item) throw new Error('ITEM_NOT_FOUND');

    const owned = parseOwnedCosmetics(user.ownedCosmetics);
    if (owned.includes(item.id)) {
      return { user: toUserProfile(user) };
    }

    if (user.crystals < item.priceCrystals) {
      const err = new Error('INSUFFICIENT_CRYSTALS');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }

    const equipField =
      item.category === 'board'
        ? 'equippedBoard'
        : item.category === 'pieces'
          ? 'equippedPieces'
          : item.category === 'effect'
            ? 'equippedEffect'
            : 'equippedFrame';

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id: user.id },
        data: {
          crystals: { decrement: item.priceCrystals },
          ownedCosmetics: JSON.stringify([...owned, item.id]),
          [equipField]: item.id,
        },
      });
      await tx.walletTransaction.create({
        data: {
          userId: user.id,
          type: 'cosmetic_purchase',
          amount: -item.priceCrystals,
          description: `Покупка скина: ${item.name.ru}`,
        },
      });
      return u;
    });

    return { user: toUserProfile(updated) };
  });

  app.post('/api/shop/equip', async (req) => {
    const user = await requireUser(req);
    const { itemId } = z.object({ itemId: z.string() }).parse(req.body);
    const item = COSMETICS_CATALOG.find((c) => c.id === itemId);
    if (!item) throw new Error('ITEM_NOT_FOUND');

    const owned = parseOwnedCosmetics(user.ownedCosmetics);
    if (!item.free && !owned.includes(item.id)) {
      const err = new Error('NOT_OWNED');
      (err as Error & { statusCode?: number }).statusCode = 403;
      throw err;
    }

    const equipField =
      item.category === 'board'
        ? 'equippedBoard'
        : item.category === 'pieces'
          ? 'equippedPieces'
          : item.category === 'effect'
            ? 'equippedEffect'
            : 'equippedFrame';

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { [equipField]: item.id },
    });

    return { user: toUserProfile(updated) };
  });

  // Puzzles quota & rating update
  app.post('/api/puzzles/submit', async (req) => {
    const user = await requireUser(req);
    const { solved, puzzleRating } = z
      .object({ solved: z.boolean(), puzzleRating: z.number().int() })
      .parse(req.body);

    const pro = isUserProActive(user);
    if (!pro && user.dailyPuzzlesUsed >= ECONOMY_CONFIG.FREE_DAILY_PUZZLES) {
      const err = new Error('DAILY_PUZZLE_LIMIT');
      (err as Error & { statusCode?: number }).statusCode = 403;
      throw err;
    }

    const delta = calculateEloDelta(user.puzzleRating, puzzleRating, solved ? 1 : 0, 20);
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        puzzleRating: Math.max(400, user.puzzleRating + delta),
        puzzleStreak: solved ? user.puzzleStreak + 1 : 0,
        dailyPuzzlesUsed: { increment: 1 },
      },
    });

    return { user: toUserProfile(updated), ratingDelta: delta };
  });

  // Post-Game Live Orb Analysis daily quota
  app.post('/api/analysis/consume', async (req) => {
    const user = await requireUser(req);
    const pro = isUserProActive(user);
    if (!pro && user.dailyAnalysesUsed >= ECONOMY_CONFIG.FREE_DAILY_ANALYSES) {
      const err = new Error('DAILY_ANALYSIS_LIMIT');
      (err as Error & { statusCode?: number }).statusCode = 403;
      throw err;
    }
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { dailyAnalysesUsed: { increment: 1 } },
    });
    return { user: toUserProfile(updated), allowed: true };
  });

  // Ephemeral Victory Card PNG host for Telegram WebApp.shareToStory(httpsUrl)
  const victoryCardStore = new Map<string, { buf: Buffer; expiresAt: number }>();

  app.post('/api/victory-cards', async (req) => {
    await requireUser(req);
    const { dataUrl } = z.object({ dataUrl: z.string().max(1_500_000) }).parse(req.body);
    const match = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
    if (!match) {
      const err = new Error('INVALID_PNG_DATA_URL');
      (err as Error & { statusCode?: number }).statusCode = 400;
      throw err;
    }
    const now = Date.now();
    for (const [k, v] of victoryCardStore) {
      if (v.expiresAt < now) victoryCardStore.delete(k);
    }
    if (victoryCardStore.size >= 50) {
      const oldestKey = victoryCardStore.keys().next().value;
      if (oldestKey) victoryCardStore.delete(oldestKey);
    }
    const id = `vc_${now.toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    victoryCardStore.set(id, {
      buf: Buffer.from(match[1], 'base64'),
      expiresAt: now + 30 * 60_000,
    });
    return {
      id,
      path: `/api/victory-cards/${id}.png`,
      appUrl: bot.getStartAppLink('club'),
    };
  });

  app.get('/api/victory-cards/:id', async (req, reply) => {
    const raw = (req.params as { id: string }).id || '';
    const cleanId = raw.replace(/\.png$/i, '');
    const entry = victoryCardStore.get(cleanId);
    if (!entry || entry.expiresAt < Date.now()) {
      reply.code(404);
      return { error: 'NOT_FOUND' };
    }
    reply.header('Content-Type', 'image/png');
    reply.header('Cache-Control', 'public, max-age=1800');
    return reply.send(entry.buf);
  });

  // === SOCKET.IO REAL-TIME MULTIPLAYER ===

  io.use(async (socket, next) => {
    try {
      const auth = socket.handshake.auth as { initData?: string; devUserKey?: string };
      const user = await authenticateRequest({
        initData: auth?.initData,
        devUserKey: auth?.devUserKey,
      });
      if (!user) return next(new Error('UNAUTHORIZED'));
      socket.data.userId = user.id;
      next();
    } catch (err) {
      next(err as Error);
    }
  });

  io.on('connection', (socket) => {
    const userId = socket.data.userId as string;
    gameManager.registerSocket(userId, socket.id);

    socket.on('game:join_room', async ({ gameId }: { gameId: string }) => {
      await socket.join(`game:${gameId}`);
      try {
        const dto = await gameManager.getGameState(gameId);
        socket.emit('game:state', dto);
      } catch {
        socket.emit('game:error', { code: 'GAME_NOT_FOUND' });
      }
    });

    socket.on('game:leave_room', async ({ gameId }: { gameId: string }) => {
      await socket.leave(`game:${gameId}`);
    });

    socket.on(
      'game:move',
      async (
        payload: { gameId: string; from: string; to: string; promotion?: string },
        cb?: (res: { ok: boolean; error?: string }) => void
      ) => {
        try {
          await gameManager.makeMove(payload.gameId, userId, payload);
          cb?.({ ok: true });
        } catch (err) {
          cb?.({ ok: false, error: (err as Error).message });
        }
      }
    );

    socket.on('game:resign', async ({ gameId }: { gameId: string }) => {
      try {
        await gameManager.resign(gameId, userId);
      } catch (err) {
        socket.emit('game:error', { code: (err as Error).message });
      }
    });

    socket.on('game:offer_draw', async ({ gameId }: { gameId: string }) => {
      try {
        await gameManager.offerDraw(gameId, userId);
      } catch (err) {
        socket.emit('game:error', { code: (err as Error).message });
      }
    });

    socket.on('game:respond_draw', async ({ gameId, accept }: { gameId: string; accept: boolean }) => {
      try {
        await gameManager.respondDraw(gameId, userId, accept);
      } catch (err) {
        socket.emit('game:error', { code: (err as Error).message });
      }
    });

    socket.on('game:rematch', async ({ gameId }: { gameId: string }) => {
      try {
        await gameManager.requestRematch(gameId, userId);
      } catch (err) {
        socket.emit('game:error', { code: (err as Error).message });
      }
    });

    socket.on('game:reaction', ({ gameId, reactionId }: { gameId: string; reactionId: string }) => {
      io.to(`game:${gameId}`).emit('game:reaction', {
        gameId,
        fromUserId: userId,
        reactionId,
        at: Date.now(),
      });
    });

    socket.on(
      'matchmaking:join',
      async (
        payload: { timeControlId: string; stakeCrystals: number },
        cb?: (res: { ok: boolean; matched?: boolean; error?: string }) => void
      ) => {
        try {
          const res = await gameManager.enqueueMatchmaking(userId, socket.id, payload);
          cb?.({ ok: true, matched: res.matched });
        } catch (err) {
          cb?.({ ok: false, error: (err as Error).message });
        }
      }
    );

    socket.on('matchmaking:cancel', () => {
      gameManager.cancelMatchmaking(userId);
    });

    socket.on('disconnect', () => {
      gameManager.unregisterSocket(userId, socket.id);
    });
  });

  // Serve built Mini App frontend (apps/web/dist) on the same HTTPS origin in production
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const webDistDir = path.resolve(__dirname, '../../web/dist');
  if (fs.existsSync(webDistDir)) {
    await app.register(fastifyStatic, {
      root: webDistDir,
      prefix: '/',
      wildcard: false,
    });
    app.setNotFoundHandler((req, reply) => {
      if (req.url.startsWith('/api/') || req.url.startsWith('/socket.io')) {
        reply.code(404).send({ error: 'NOT_FOUND' });
        return;
      }
      return reply.sendFile('index.html');
    });
    console.log(`[GRANDMASTER Server] Serving Mini App frontend from ${webDistDir}`);
  }

  await app.listen({ port: PORT, host: HOST });
  console.log(`[GRANDMASTER Server] Listening on http://localhost:${PORT}`);
  await bot.start();
}

bootstrap().catch((err) => {
  console.error('[GRANDMASTER Server] Fatal error:', err);
  process.exit(1);
});
