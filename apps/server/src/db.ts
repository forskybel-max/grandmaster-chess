import { PrismaClient, type User } from '@prisma/client';
import type { Language, PlayerSummary, TimeControlCategory, UserProfile } from '@grandmaster/shared';

export const prisma = new PrismaClient();

export function parseOwnedCosmetics(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : ['board_obsidian', 'pieces_classic', 'effect_gold_spark', 'frame_none'];
  } catch {
    return ['board_obsidian', 'pieces_classic', 'effect_gold_spark', 'frame_none'];
  }
}

export function isUserProActive(user: User): boolean {
  if (!user.isPro || !user.proExpiresAt) return false;
  return user.proExpiresAt.getTime() > Date.now();
}

export function getEloForCategory(user: User, category: TimeControlCategory): number {
  switch (category) {
    case 'bullet':
      return user.eloBullet;
    case 'blitz':
      return user.eloBlitz;
    case 'rapid':
      return user.eloRapid;
    case 'daily':
      return user.eloDaily;
  }
}

export async function ensureFreshDailyQuotas(user: User): Promise<User> {
  const now = new Date();
  const last = new Date(user.lastDailyReset);
  const sameDay =
    now.getUTCFullYear() === last.getUTCFullYear() &&
    now.getUTCMonth() === last.getUTCMonth() &&
    now.getUTCDate() === last.getUTCDate();

  const proExpired = user.isPro && user.proExpiresAt && user.proExpiresAt.getTime() <= Date.now();

  if (sameDay && !proExpired) return user;

  return prisma.user.update({
    where: { id: user.id },
    data: {
      ...(sameDay ? {} : { dailyPuzzlesUsed: 0, dailyAnalysesUsed: 0, lastDailyReset: now }),
      ...(proExpired ? { isPro: false } : {}),
    },
  });
}

export function toUserProfile(user: User): UserProfile {
  return {
    id: user.id,
    telegramId: user.telegramId,
    username: user.username,
    firstName: user.firstName,
    lastName: user.lastName,
    avatarUrl: user.avatarUrl,
    language: (user.language === 'en' ? 'en' : 'ru') as Language,
    crystals: user.crystals,
    isPro: isUserProActive(user),
    proExpiresAt: user.proExpiresAt ? user.proExpiresAt.toISOString() : null,
    eloBullet: user.eloBullet,
    eloBlitz: user.eloBlitz,
    eloRapid: user.eloRapid,
    eloDaily: user.eloDaily,
    puzzleRating: user.puzzleRating,
    puzzleStreak: user.puzzleStreak,
    dailyPuzzlesUsed: user.dailyPuzzlesUsed,
    dailyAnalysesUsed: user.dailyAnalysesUsed,
    gamesPlayed: user.gamesPlayed,
    gamesWon: user.gamesWon,
    gamesDraw: user.gamesDraw,
    equippedBoard: user.equippedBoard,
    equippedPieces: user.equippedPieces,
    equippedEffect: user.equippedEffect,
    equippedFrame: user.equippedFrame,
    ownedCosmetics: parseOwnedCosmetics(user.ownedCosmetics),
  };
}

export function toPlayerSummary(
  user: User,
  category: TimeControlCategory,
  connected = true
): PlayerSummary {
  return {
    id: user.id,
    telegramId: user.telegramId,
    username: user.username,
    firstName: user.firstName,
    avatarUrl: user.avatarUrl,
    elo: getEloForCategory(user, category),
    isPro: isUserProActive(user),
    equippedFrame: user.equippedFrame,
    connected,
  };
}
