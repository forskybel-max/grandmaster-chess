import type { FastifyRequest } from 'fastify';
import { prisma, isUserProActive, toPlayerSummary } from './db.js';
import type { LeaderboardEntry, TimeControlCategory } from '@grandmaster/shared';

const CLUB_BOT_MEMBERS = [
  { telegramId: 'club_gm_01', firstName: 'Даниил', username: 'daniil_fm', eloBlitz: 2140, eloBullet: 2090, eloRapid: 2180, puzzleRating: 2240, gamesPlayed: 184, gamesWon: 121, gamesDraw: 22, isPro: true, equippedFrame: 'frame_grandmaster' },
  { telegramId: 'club_gm_02', firstName: 'Алина', username: 'alina_chess', eloBlitz: 1965, eloBullet: 1910, eloRapid: 2020, puzzleRating: 2080, gamesPlayed: 142, gamesWon: 89, gamesDraw: 18, isPro: true, equippedFrame: 'frame_crystal' },
  { telegramId: 'club_gm_03', firstName: 'Тимур', username: 'timur_blitz', eloBlitz: 1820, eloBullet: 1890, eloRapid: 1760, puzzleRating: 1850, gamesPlayed: 96, gamesWon: 58, gamesDraw: 9, isPro: false, equippedFrame: 'frame_none' },
  { telegramId: 'club_gm_04', firstName: 'Егор', username: 'egor_knight', eloBlitz: 1680, eloBullet: 1620, eloRapid: 1715, puzzleRating: 1720, gamesPlayed: 74, gamesWon: 41, gamesDraw: 11, isPro: false, equippedFrame: 'frame_crystal' },
  { telegramId: 'club_gm_05', firstName: 'Кира', username: 'kira_gambit', eloBlitz: 1545, eloBullet: 1510, eloRapid: 1590, puzzleRating: 1610, gamesPlayed: 63, gamesWon: 35, gamesDraw: 7, isPro: true, equippedFrame: 'frame_grandmaster' },
];

let clubSeeded = false;

export async function ensureClubRosterSeeded() {
  if (clubSeeded) return;
  clubSeeded = true;
  const futurePro = new Date(Date.now() + 90 * 86_400_000);
  for (const m of CLUB_BOT_MEMBERS) {
    await prisma.user.upsert({
      where: { telegramId: m.telegramId },
      update: {},
      create: {
        telegramId: m.telegramId,
        firstName: m.firstName,
        username: m.username,
        eloBlitz: m.eloBlitz,
        eloBullet: m.eloBullet,
        eloRapid: m.eloRapid,
        eloDaily: m.eloRapid,
        puzzleRating: m.puzzleRating,
        gamesPlayed: m.gamesPlayed,
        gamesWon: m.gamesWon,
        gamesDraw: m.gamesDraw,
        isPro: m.isPro,
        proExpiresAt: m.isPro ? futurePro : null,
        equippedFrame: m.equippedFrame,
        crystals: 1500,
      },
    });
  }
}

export async function getClubLeaderboard(
  category: TimeControlCategory | 'puzzles',
  isOnlineFn: (userId: string) => boolean
): Promise<LeaderboardEntry[]> {
  await ensureClubRosterSeeded();

  const orderField =
    category === 'bullet'
      ? 'eloBullet'
      : category === 'rapid'
        ? 'eloRapid'
        : category === 'daily'
          ? 'eloDaily'
          : category === 'puzzles'
            ? 'puzzleRating'
            : 'eloBlitz';

  const users = await prisma.user.findMany({
    orderBy: { [orderField]: 'desc' },
    take: 25,
  });

  return users.map((u, idx) => ({
    rank: idx + 1,
    id: u.id,
    firstName: u.firstName,
    username: u.username,
    elo:
      category === 'bullet'
        ? u.eloBullet
        : category === 'rapid'
          ? u.eloRapid
          : category === 'daily'
            ? u.eloDaily
            : category === 'puzzles'
              ? u.puzzleRating
              : u.eloBlitz,
    gamesPlayed: u.gamesPlayed,
    winrate: u.gamesPlayed > 0 ? Math.round((u.gamesWon / u.gamesPlayed) * 100) : 0,
    isPro: isUserProActive(u),
    equippedFrame: u.equippedFrame,
    online: isOnlineFn(u.id),
  }));
}

export function extractAuthHeaders(req: FastifyRequest) {
  return {
    initData: (req.headers['x-telegram-init-data'] as string) || '',
    devUserKey: (req.headers['x-dev-user'] as string) || '',
  };
}
