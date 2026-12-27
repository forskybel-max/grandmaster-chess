import { io, type Socket } from 'socket.io-client';
import type {
  FriendH2H,
  GameStateDTO,
  Language,
  LeaderboardEntry,
  ProAnalyticsDTO,
  TimeControlCategory,
  UserProfile,
  WalletTransactionDTO,
} from '@grandmaster/shared';
import { getDevUserKey, getTelegramWebApp } from './telegram';

const API_BASE = import.meta.env.VITE_API_URL || '';

function authHeaders(): Record<string, string> {
  const tg = getTelegramWebApp();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (tg?.initData) {
    headers['x-telegram-init-data'] = tg.initData;
  } else {
    headers['x-dev-user'] = getDevUserKey();
  }
  return headers;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      ...authHeaders(),
      ...(init?.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.message || data.error || `HTTP_${res.status}`);
  }
  return data as T;
}

export const api = {
  getMe: () =>
    request<{
      user: UserProfile;
      botUsername: string;
      botEnabled: boolean;
    }>('/api/me'),

  setLanguage: (language: Language) =>
    request<{ user: UserProfile }>('/api/me/language', {
      method: 'PATCH',
      body: JSON.stringify({ language }),
    }),

  createInvite: (
    timeControlId: string,
    stakeCrystals: number,
    preferredColor: 'w' | 'b' | 'random' = 'random'
  ) =>
    request<{ game: GameStateDTO; shareUrl: string }>('/api/games/invite', {
      method: 'POST',
      body: JSON.stringify({ timeControlId, stakeCrystals, preferredColor }),
    }),

  getOpenChallenges: () => request<{ games: GameStateDTO[] }>('/api/games/open'),

  getActiveGames: () => request<{ games: GameStateDTO[] }>('/api/games/active'),

  getLeaderboard: (category: TimeControlCategory | 'puzzles' = 'blitz') =>
    request<{ entries: LeaderboardEntry[] }>(`/api/leaderboard?category=${category}`),

  getInvite: (code: string) =>
    request<{ game: GameStateDTO }>(`/api/games/invite/${encodeURIComponent(code)}`),

  joinInvite: (code: string) =>
    request<{ game: GameStateDTO }>(`/api/games/invite/${encodeURIComponent(code)}/join`, {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  getGame: (id: string) => request<{ game: GameStateDTO }>(`/api/games/${encodeURIComponent(id)}`),

  getHistory: () => request<{ games: GameStateDTO[] }>('/api/games/history'),

  getAnalytics: () => request<{ analytics: ProAnalyticsDTO }>('/api/me/analytics'),

  saveBotResult: (payload: {
    botName: string;
    botElo: number;
    playerColor: 'w' | 'b';
    fen: string;
    pgn: string;
    moves: unknown[];
    outcome: 'win' | 'loss' | 'draw';
    endReason: string;
  }) =>
    request<{ id: string }>('/api/games/bot-result', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getFriends: () => request<{ friends: FriendH2H[] }>('/api/friends'),

  getTransactions: () =>
    request<{ transactions: WalletTransactionDTO[] }>('/api/wallet/transactions'),

  createStarsInvoice: (packId: string) =>
    request<{ mode: 'telegram_stars' | 'dev_mock'; invoiceUrl: string | null }>('/api/stars/invoice', {
      method: 'POST',
      body: JSON.stringify({ packId }),
    }),

  devCompleteStars: (packId: string) =>
    request<{ user: UserProfile }>('/api/stars/dev-complete', {
      method: 'POST',
      body: JSON.stringify({ packId }),
    }),

  subscribePro: (plan: 'monthly' | 'yearly') =>
    request<{ user: UserProfile }>('/api/pro/subscribe', {
      method: 'POST',
      body: JSON.stringify({ plan }),
    }),

  buyCosmetic: (itemId: string) =>
    request<{ user: UserProfile }>('/api/shop/buy', {
      method: 'POST',
      body: JSON.stringify({ itemId }),
    }),

  equipCosmetic: (itemId: string) =>
    request<{ user: UserProfile }>('/api/shop/equip', {
      method: 'POST',
      body: JSON.stringify({ itemId }),
    }),

  submitPuzzle: (solved: boolean, puzzleRating: number) =>
    request<{ user: UserProfile; ratingDelta: number }>('/api/puzzles/submit', {
      method: 'POST',
      body: JSON.stringify({ solved, puzzleRating }),
    }),

  consumeAnalysis: () =>
    request<{ user: UserProfile; allowed: boolean }>('/api/analysis/consume', {
      method: 'POST',
      body: JSON.stringify({}),
    }),

  uploadVictoryCard: (dataUrl: string) =>
    request<{ id: string; path: string; appUrl: string }>('/api/victory-cards', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),
};

let socketInstance: Socket | null = null;
let currentSocketKey = '';

export function getSocket(): Socket {
  const tg = getTelegramWebApp();
  const key = tg?.initData || getDevUserKey();

  if (socketInstance && currentSocketKey === key) {
    return socketInstance;
  }

  if (socketInstance) {
    socketInstance.disconnect();
  }

  currentSocketKey = key;
  socketInstance = io(API_BASE || window.location.origin, {
    transports: ['websocket', 'polling'],
    auth: tg?.initData ? { initData: tg.initData } : { devUserKey: getDevUserKey() },
  });

  return socketInstance;
}
