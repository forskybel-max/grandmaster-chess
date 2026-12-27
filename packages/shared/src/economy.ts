import type { CrystalPack } from './types.js';

export const APP_BRAND = {
  name: 'GRANDMASTER',
  tagline: {
    ru: 'Шахматный клуб нового поколения в Telegram',
    en: 'Next-generation Chess Club in Telegram',
  },
} as const;

/**
 * Central Economy Configuration
 * All prices, pack bonuses, rake percentages, and freemium limits live here.
 * Crystals are strictly in-app currency (no withdrawal), purchased via Telegram Stars (XTR).
 */
export const ECONOMY_CONFIG = {
  STARS_TO_CRYSTALS_BASE: 10, // 1 Telegram Star = 10 Crystals base rate
  NON_PRO_RAKE_RATE: 0.05, // 5% platform rake on Crystal pots if winner is non-PRO
  PRO_RAKE_RATE: 0, // 0% rake if winner has active PRO subscription
  DRAW_REFUND_RATE: 1.0, // 100% refund to both players on Draw
  RECONNECT_GRACE_MS: 60_000, // 60 seconds reconnect grace timer on mobile Telegram

  FREE_DAILY_PUZZLES: 5,
  FREE_DAILY_ANALYSES: 1,

  STAKE_PRESETS: [0, 10, 25, 50, 100, 250, 500] as const,
  MIN_STAKE: 10,
  MAX_STAKE: 50_000,

  PRO_PLANS: {
    monthly: {
      id: 'pro_monthly',
      days: 30,
      priceCrystals: 2500, // ≈ 250 Telegram Stars
      label: { ru: '1 месяц', en: '1 Month' },
      discountPercent: 0,
    },
    yearly: {
      id: 'pro_yearly',
      days: 365,
      priceCrystals: 22500, // -25% savings
      label: { ru: '1 год', en: '1 Year' },
      discountPercent: 25,
    },
  },
} as const;

export const CRYSTAL_PACKS: CrystalPack[] = [
  {
    id: 'pack_50',
    stars: 50,
    crystals: 500,
    bonusPercent: 0,
  },
  {
    id: 'pack_150',
    stars: 150,
    crystals: 1600,
    bonusPercent: 7,
  },
  {
    id: 'pack_300',
    stars: 300,
    crystals: 3300,
    bonusPercent: 10,
    badge: { ru: 'Хит • на PRO', en: 'Popular • PRO Ready' },
    popular: true,
  },
  {
    id: 'pack_1000',
    stars: 1000,
    crystals: 11500,
    bonusPercent: 15,
    badge: { ru: '+15% бонус', en: '+15% Bonus' },
  },
  {
    id: 'pack_2500',
    stars: 2500,
    crystals: 31250,
    bonusPercent: 25,
    badge: { ru: 'Макс +25%', en: 'Max +25%' },
  },
];

export function calculateMatchPayout(stakePerPlayer: number, winnerIsPro: boolean) {
  if (stakePerPlayer <= 0) {
    return { pot: 0, rake: 0, payout: 0, netProfit: 0 };
  }
  const pot = stakePerPlayer * 2;
  const rakeRate = winnerIsPro ? ECONOMY_CONFIG.PRO_RAKE_RATE : ECONOMY_CONFIG.NON_PRO_RAKE_RATE;
  const rake = Math.floor(pot * rakeRate);
  const payout = pot - rake;
  const netProfit = payout - stakePerPlayer;
  return { pot, rake, payout, netProfit };
}
