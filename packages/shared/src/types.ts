export type Language = 'ru' | 'en';

export type TimeControlCategory = 'bullet' | 'blitz' | 'rapid' | 'daily';

export interface TimeControl {
  id: string;
  category: TimeControlCategory;
  label: string;
  initialMs: number;
  incrementMs: number;
  isDaily?: boolean;
}

export type GameMode = 'friend' | 'matchmaking' | 'bot' | 'daily';
export type GameStatus = 'waiting' | 'active' | 'finished' | 'aborted';
export type PieceColor = 'w' | 'b';
export type ChessPieceKind = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export type GameEndReason =
  | 'checkmate'
  | 'timeout'
  | 'resign'
  | 'abandon'
  | 'draw_agreement'
  | 'stalemate'
  | 'threefold'
  | 'insufficient'
  | 'fifty_move';

export type QuickReactionId = 'gl' | 'nice' | 'think' | 'wow' | 'gg';

export interface UserProfile {
  id: string;
  telegramId: string;
  username: string | null;
  firstName: string;
  lastName: string | null;
  avatarUrl: string | null;
  language: Language;
  crystals: number;
  isPro: boolean;
  proExpiresAt: string | null;
  eloBullet: number;
  eloBlitz: number;
  eloRapid: number;
  eloDaily: number;
  puzzleRating: number;
  puzzleStreak: number;
  dailyPuzzlesUsed: number;
  dailyAnalysesUsed: number;
  gamesPlayed: number;
  gamesWon: number;
  gamesDraw: number;
  equippedBoard: string;
  equippedPieces: string;
  equippedEffect: string;
  equippedFrame: string;
  ownedCosmetics: string[];
}

export interface PlayerSummary {
  id: string;
  telegramId: string;
  username: string | null;
  firstName: string;
  avatarUrl: string | null;
  elo: number;
  isPro: boolean;
  equippedFrame: string;
  connected?: boolean;
}

export interface LeaderboardEntry {
  rank: number;
  id: string;
  firstName: string;
  username: string | null;
  elo: number;
  gamesPlayed: number;
  winrate: number;
  isPro: boolean;
  equippedFrame: string;
  online: boolean;
}

export interface MoveRecord {
  san: string;
  uci: string;
  fen: string;
  color: PieceColor;
  timestamp: number;
  whiteTimeMs: number;
  blackTimeMs: number;
}

export interface GameStateDTO {
  id: string;
  inviteCode: string | null;
  mode: GameMode;
  status: GameStatus;
  timeControlId: string;
  category: TimeControlCategory;
  initialMs: number;
  incrementMs: number;
  stakeCrystals: number;
  potCrystals: number;
  rakeCrystals: number;
  winnerPayout: number;
  fen: string;
  pgn: string;
  moves: MoveRecord[];
  turn: PieceColor;
  white: PlayerSummary | null;
  black: PlayerSummary | null;
  whiteTimeMs: number;
  blackTimeMs: number;
  lastMoveAt: number | null;
  winnerId: string | null;
  endReason: GameEndReason | null;
  whiteEloDelta: number;
  blackEloDelta: number;
  drawOfferBy: string | null;
  rematchOfferBy: string | null;
  disconnectDeadline: Record<string, number>;
  createdAt: string;
  finishedAt: string | null;
}

export interface FriendH2H {
  friend: PlayerSummary;
  myWins: number;
  friendWins: number;
  draws: number;
  totalGames: number;
  lastPlayedAt: string;
  online: boolean;
}

export interface WalletTransactionDTO {
  id: string;
  type:
    | 'stars_purchase'
    | 'match_stake'
    | 'match_win'
    | 'match_refund'
    | 'pro_subscription'
    | 'cosmetic_purchase';
  amount: number;
  starsSpent: number | null;
  description: string;
  createdAt: string;
}

export type CosmeticCategory = 'board' | 'pieces' | 'effect' | 'frame';

export interface CosmeticItem {
  id: string;
  category: CosmeticCategory;
  name: Record<Language, string>;
  description: Record<Language, string>;
  priceCrystals: number;
  rarity: 'classic' | 'rare' | 'epic' | 'legendary';
  previewColors: [string, string, string];
  free?: boolean;
}

export interface CrystalPack {
  id: string;
  stars: number;
  crystals: number;
  bonusPercent: number;
  badge?: Record<Language, string>;
  popular?: boolean;
}

export interface BotProfile {
  id: string;
  name: string;
  title: Record<Language, string>;
  tagline: Record<Language, string>;
  elo: number;
  skillLevel: number;
  depth: number;
  thinkMs: [number, number];
  accentColor: string;
  pieceType: ChessPieceKind;
}

export type PuzzleCategory = 'all' | 'mate' | 'tactics' | 'sacrifice' | 'endgame';

export interface ChessPuzzle {
  id: string;
  rating: number;
  category: Exclude<PuzzleCategory, 'all'>;
  fen: string;
  moves: string[];
  theme: Record<Language, string>;
  hints: Record<Language, [string, string]>;
}

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'good'
  | 'inaccuracy'
  | 'mistake'
  | 'blunder'
  | 'book';

export interface AnalyzedMove {
  ply: number;
  san: string;
  uci: string;
  color: PieceColor;
  fenBefore: string;
  fenAfter: string;
  evalBeforeCp: number;
  evalAfterCp: number;
  mateIn: number | null;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  cpLoss: number;
  classification: MoveClassification;
  orbMessage: Record<Language, string>;
}

export interface GameAnalysisSummary {
  openingName: Record<Language, string>;
  engineName?: string;
  whiteAccuracy: number;
  blackAccuracy: number;
  phaseAccuracy?: {
    opening: number | null;
    middlegame: number | null;
    endgame: number | null;
  };
  counts: {
    w: Record<MoveClassification, number>;
    b: Record<MoveClassification, number>;
  };
  moves: AnalyzedMove[];
}

export interface EloHistoryPoint {
  date: string;
  label: string;
  elo: number;
  delta: number;
  category: TimeControlCategory;
}

export interface OpeningStatEntry {
  name: Record<Language, string>;
  games: number;
  wins: number;
  draws: number;
  losses: number;
  winrate: number;
}

export interface ColorSplitStats {
  games: number;
  wins: number;
  draws: number;
  losses: number;
  winrate: number;
}

export interface ProAnalyticsDTO {
  isPro: boolean;
  currentStreak: number;
  bestStreak: number;
  avgPlies: number;
  bestWinOpponent: { name: string; elo: number } | null;
  eloHistory: EloHistoryPoint[];
  whiteStats: ColorSplitStats;
  blackStats: ColorSplitStats;
  topOpenings: OpeningStatEntry[];
}
