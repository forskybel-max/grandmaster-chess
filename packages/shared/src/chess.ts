import type { BotProfile, ChessPieceKind, CosmeticItem, Language, TimeControl } from './types.js';

export const TIME_CONTROLS: TimeControl[] = [
  { id: 'bullet_1_0', category: 'bullet', label: '1+0', initialMs: 60_000, incrementMs: 0 },
  { id: 'bullet_2_1', category: 'bullet', label: '2+1', initialMs: 120_000, incrementMs: 1_000 },
  { id: 'blitz_3_0', category: 'blitz', label: '3+0', initialMs: 180_000, incrementMs: 0 },
  { id: 'blitz_3_2', category: 'blitz', label: '3+2', initialMs: 180_000, incrementMs: 2_000 },
  { id: 'blitz_5_0', category: 'blitz', label: '5+0', initialMs: 300_000, incrementMs: 0 },
  { id: 'rapid_10_0', category: 'rapid', label: '10+0', initialMs: 600_000, incrementMs: 0 },
  { id: 'rapid_15_10', category: 'rapid', label: '15+10', initialMs: 900_000, incrementMs: 10_000 },
  {
    id: 'daily_24h',
    category: 'daily',
    label: '24ч',
    initialMs: 86_400_000,
    incrementMs: 86_400_000,
    isDaily: true,
  },
];

export function getTimeControlById(id: string): TimeControl {
  return TIME_CONTROLS.find((tc) => tc.id === id) ?? TIME_CONTROLS[3];
}

export function calculateEloDelta(
  myElo: number,
  opponentElo: number,
  score: 1 | 0.5 | 0,
  gamesPlayed = 20
): number {
  const kFactor = gamesPlayed < 15 ? 32 : myElo >= 2200 ? 16 : 24;
  const expected = 1 / (1 + Math.pow(10, (opponentElo - myElo) / 400));
  return Math.round(kFactor * (score - expected));
}

const START_COUNTS: Record<Exclude<ChessPieceKind, 'k'>, number> = {
  q: 1,
  r: 2,
  b: 2,
  n: 2,
  p: 8,
};

const MATERIAL_SCORE: Record<Exclude<ChessPieceKind, 'k'>, number> = {
  q: 9,
  r: 5,
  b: 3,
  n: 3,
  p: 1,
};

/**
 * Computes captured pieces (what each side has won) and net material advantage from any FEN.
 */
export function computeCapturedAndMaterial(fen: string): {
  capturedByWhite: Exclude<ChessPieceKind, 'k'>[];
  capturedByBlack: Exclude<ChessPieceKind, 'k'>[];
  whiteAdvantage: number;
} {
  const placement = fen.split(' ')[0] || '';
  const whiteOnBoard: Record<string, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };
  const blackOnBoard: Record<string, number> = { q: 0, r: 0, b: 0, n: 0, p: 0 };

  for (const ch of placement) {
    if (ch >= 'A' && ch <= 'Z') {
      const lower = ch.toLowerCase();
      if (lower in whiteOnBoard) whiteOnBoard[lower] += 1;
    } else if (ch >= 'a' && ch <= 'z') {
      if (ch in blackOnBoard) blackOnBoard[ch] += 1;
    }
  }

  const order: Exclude<ChessPieceKind, 'k'>[] = ['q', 'r', 'b', 'n', 'p'];
  const capturedByWhite: Exclude<ChessPieceKind, 'k'>[] = [];
  const capturedByBlack: Exclude<ChessPieceKind, 'k'>[] = [];

  let whiteMat = 0;
  let blackMat = 0;

  for (const kind of order) {
    whiteMat += whiteOnBoard[kind] * MATERIAL_SCORE[kind];
    blackMat += blackOnBoard[kind] * MATERIAL_SCORE[kind];

    const missingBlack = Math.max(0, START_COUNTS[kind] - blackOnBoard[kind]);
    for (let i = 0; i < missingBlack; i++) capturedByWhite.push(kind);

    const missingWhite = Math.max(0, START_COUNTS[kind] - whiteOnBoard[kind]);
    for (let i = 0; i < missingWhite; i++) capturedByBlack.push(kind);
  }

  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdvantage: whiteMat - blackMat,
  };
}

export const BOT_PROFILES: BotProfile[] = [
  {
    id: 'bot_nova',
    name: 'Nova',
    title: { ru: 'Новичок клуба', en: 'Club Novice' },
    tagline: { ru: 'Спокойный старт, прощает тактические зевания', en: 'Relaxed openings, forgives tactical slips' },
    elo: 650,
    skillLevel: 1,
    depth: 1,
    thinkMs: [380, 720],
    accentColor: '#38BDF8',
    pieceType: 'p',
  },
  {
    id: 'bot_kai',
    name: 'Kai',
    title: { ru: 'Атакующий блицор', en: 'Aggressive Blitzer' },
    tagline: { ru: 'Ищет острые линии и быстрые размены', en: 'Hunts open files and sharp tactics' },
    elo: 1150,
    skillLevel: 5,
    depth: 2,
    thinkMs: [450, 900],
    accentColor: '#34D399',
    pieceType: 'n',
  },
  {
    id: 'bot_elena',
    name: 'Elena',
    title: { ru: 'Кандидат в мастера', en: 'Candidate Master' },
    tagline: { ru: 'Хладнокровная позиционная структура', en: 'Disciplined positional play and defense' },
    elo: 1650,
    skillLevel: 11,
    depth: 3,
    thinkMs: [550, 1100],
    accentColor: '#A78BFA',
    pieceType: 'b',
  },
  {
    id: 'bot_viktor',
    name: 'Viktor',
    title: { ru: 'Международный мастер', en: 'International Master' },
    tagline: { ru: 'Наказывает за каждую слабую клетку', en: 'Punishes every weak square relentlessly' },
    elo: 2150,
    skillLevel: 16,
    depth: 3,
    thinkMs: [650, 1250],
    accentColor: '#F59E0B',
    pieceType: 'r',
  },
  {
    id: 'bot_obsidian',
    name: 'Obsidian GM',
    title: { ru: 'Гроссмейстер', en: 'Grandmaster' },
    tagline: { ru: 'Максимальная глубина расчёта и эндшпиля', en: 'Deep calculation and clinical endgames' },
    elo: 2650,
    skillLevel: 20,
    depth: 4,
    thinkMs: [700, 1400],
    accentColor: '#D8B268',
    pieceType: 'k',
  },
];

export const COSMETICS_CATALOG: CosmeticItem[] = [
  {
    id: 'board_obsidian',
    category: 'board',
    name: { ru: 'Орех Классик', en: 'Classic Walnut' },
    description: { ru: 'Турнирный орех и тёплый лён', en: 'Tournament walnut & warm linen' },
    priceCrystals: 0,
    rarity: 'classic',
    previewColors: ['#F0ECE1', '#B58863', '#0A0A0D'],
    free: true,
  },
  {
    id: 'board_gold',
    category: 'board',
    name: { ru: 'Дуб и Песок', en: 'Oak & Sand' },
    description: { ru: 'Тёплое дерево клуба с высоким контрастом', en: 'Warm club oak with crisp contrast' },
    priceCrystals: 450,
    rarity: 'epic',
    previewColors: ['#F2E6D2', '#9E7047', '#0066FF'],
  },
  {
    id: 'board_emerald',
    category: 'board',
    name: { ru: 'Турнирный Изумруд', en: 'Tournament Green' },
    description: { ru: 'Классическое зелёное сукно', en: 'Classic tournament green & cream' },
    priceCrystals: 350,
    rarity: 'rare',
    previewColors: ['#EEEED2', '#769656', '#059669'],
  },
  {
    id: 'board_cyber',
    category: 'board',
    name: { ru: 'Нордик Сланец', en: 'Nordic Slate' },
    description: { ru: 'Светлый алебастр и стальной синий', en: 'Alabaster light & steel blue' },
    priceCrystals: 600,
    rarity: 'epic',
    previewColors: ['#EEF2F7', '#7B96B6', '#0066FF'],
  },
  {
    id: 'board_marble',
    category: 'board',
    name: { ru: 'Мрамор Монохром', en: 'Architectural Marble' },
    description: { ru: 'Чистый камень и графит', en: 'Pure architectural stone & graphite' },
    priceCrystals: 900,
    rarity: 'legendary',
    previewColors: ['#ECEDF0', '#626875', '#0A0A0D'],
  },

  {
    id: 'pieces_classic',
    category: 'pieces',
    name: { ru: 'Стаунтон Премиум', en: 'Staunton Prime' },
    description: { ru: 'Слоновая кость и матовый антрацит', en: 'Alabaster ivory & matte anthracite' },
    priceCrystals: 0,
    rarity: 'classic',
    previewColors: ['#F4F3EE', '#1A1E28', '#D8B268'],
    free: true,
  },
  {
    id: 'pieces_gold',
    category: 'pieces',
    name: { ru: 'Золото и Уголь', en: 'Gilded Obsidian' },
    description: { ru: 'Матовая латунь против чёрного оникса', en: 'Brushed brass against black onyx' },
    priceCrystals: 700,
    rarity: 'epic',
    previewColors: ['#F2D694', '#16181E', '#D8B268'],
  },
  {
    id: 'pieces_crystal',
    category: 'pieces',
    name: { ru: 'Хрусталь и Аметист', en: 'Frost & Amethyst' },
    description: { ru: 'Ледяной сапфир против глубокого аметиста', en: 'Ice sapphire against deep amethyst' },
    priceCrystals: 850,
    rarity: 'legendary',
    previewColors: ['#E0F2FE', '#2D1756', '#38BDF8'],
  },

  {
    id: 'effect_gold_spark',
    category: 'effect',
    name: { ru: 'Латунные искры', en: 'Brass Sparks' },
    description: { ru: 'Сдержанный золотой импульс при мате', en: 'Refined gold burst on checkmate' },
    priceCrystals: 0,
    rarity: 'classic',
    previewColors: ['#D8B268', '#FDE68A', '#070709'],
    free: true,
  },
  {
    id: 'effect_crystal_nova',
    category: 'effect',
    name: { ru: 'Кристальная Нова', en: 'Crystal Nova' },
    description: { ru: 'Сапфировый разлёт частиц при победе', en: 'Sapphire crystal nova on victory' },
    priceCrystals: 500,
    rarity: 'epic',
    previewColors: ['#38BDF8', '#A78BFA', '#070709'],
  },
  {
    id: 'effect_royal_aurora',
    category: 'effect',
    name: { ru: 'Королевское Сияние', en: 'Royal Aurora' },
    description: { ru: 'Изумрудно-золотой салют чемпиона', en: 'Emerald & gold championship burst' },
    priceCrystals: 950,
    rarity: 'legendary',
    previewColors: ['#34D399', '#D8B268', '#070709'],
  },

  {
    id: 'frame_none',
    category: 'frame',
    name: { ru: 'Минимал', en: 'Minimal' },
    description: { ru: 'Чистая тонкая окантовка', en: 'Clean hairline rim' },
    priceCrystals: 0,
    rarity: 'classic',
    previewColors: ['#334155', '#1E293B', '#94A3B8'],
    free: true,
  },
  {
    id: 'frame_crystal',
    category: 'frame',
    name: { ru: 'Сапфировое Кольцо', en: 'Sapphire Ring' },
    description: { ru: 'Холодное свечение кристаллов', en: 'Crisp sapphire crystal ring' },
    priceCrystals: 400,
    rarity: 'rare',
    previewColors: ['#38BDF8', '#60A5FA', '#0F172A'],
  },
  {
    id: 'frame_grandmaster',
    category: 'frame',
    name: { ru: 'Корона Гроссмейстера', en: 'Grandmaster Rim' },
    description: { ru: 'Латунный обод для лидеров клуба', en: 'Brushed brass rim for club leaders' },
    priceCrystals: 1200,
    rarity: 'legendary',
    previewColors: ['#D8B268', '#F59E0B', '#1C1917'],
  },
];

export interface OpeningEntry {
  moves: string[];
  name: Record<Language, string>;
}

export const OPENING_BOOK: OpeningEntry[] = [
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6'], name: { ru: 'Испанская партия (Защита Морфи)', en: 'Ruy Lopez (Morphy Defense)' } },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'], name: { ru: 'Испанская партия', en: 'Ruy Lopez' } },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'], name: { ru: 'Итальянская партия (Тишайшая)', en: 'Italian Game (Giuoco Piano)' } },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6'], name: { ru: 'Защита двух коней', en: 'Two Knights Defense' } },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4'], name: { ru: 'Итальянская партия', en: 'Italian Game' } },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'd4'], name: { ru: 'Шотландская партия', en: 'Scotch Game' } },
  { moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Nc3', 'Nf6'], name: { ru: 'Дебют четырёх коней', en: 'Four Knights Game' } },
  { moves: ['e4', 'e5', 'Nc3'], name: { ru: 'Венская партия', en: 'Vienna Game' } },
  { moves: ['e4', 'e5', 'Nf3', 'Nf6'], name: { ru: 'Русская партия', en: "Petrov's Defense" } },
  { moves: ['e4', 'e5', 'f4'], name: { ru: 'Королевский гамбит', en: "King's Gambit" } },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'], name: { ru: 'Сицилианская защита (Найдорф)', en: 'Sicilian Defense (Najdorf)' } },
  { moves: ['e4', 'c5', 'Nf3', 'd6', 'd4'], name: { ru: 'Сицилианская защита (Открытая)', en: 'Sicilian Defense (Open)' } },
  { moves: ['e4', 'c5', 'Nc3'], name: { ru: 'Закрытая Сицилианская', en: 'Closed Sicilian' } },
  { moves: ['e4', 'c5'], name: { ru: 'Сицилианская защита', en: 'Sicilian Defense' } },
  { moves: ['e4', 'e6', 'd4', 'd5'], name: { ru: 'Французская защита', en: 'French Defense' } },
  { moves: ['e4', 'e6'], name: { ru: 'Французская защита', en: 'French Defense' } },
  { moves: ['e4', 'c6', 'd4', 'd5'], name: { ru: 'Защита Каро-Канн', en: 'Caro-Kann Defense' } },
  { moves: ['e4', 'c6'], name: { ru: 'Защита Каро-Канн', en: 'Caro-Kann Defense' } },
  { moves: ['e4', 'd5'], name: { ru: 'Скандинавская защита', en: 'Scandinavian Defense' } },
  { moves: ['e4', 'Nf6'], name: { ru: 'Защита Алехина', en: "Alekhine's Defense" } },
  { moves: ['e4', 'd6'], name: { ru: 'Защита Пирца-Уфимцева', en: 'Pirc Defense' } },
  { moves: ['d4', 'd5', 'c4', 'e6'], name: { ru: 'Отказанный ферзевый гамбит', en: "Queen's Gambit Declined" } },
  { moves: ['d4', 'd5', 'c4', 'dxc4'], name: { ru: 'Принятый ферзевый гамбит', en: "Queen's Gambit Accepted" } },
  { moves: ['d4', 'd5', 'c4', 'c6'], name: { ru: 'Славянская защита', en: 'Slav Defense' } },
  { moves: ['d4', 'd5', 'c4'], name: { ru: 'Ферзевый гамбит', en: "Queen's Gambit" } },
  { moves: ['d4', 'd5', 'Bf4'], name: { ru: 'Лондонская система', en: 'London System' } },
  { moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5'], name: { ru: 'Защита Грюнфельда', en: 'Grünfeld Defense' } },
  { moves: ['d4', 'Nf6', 'c4', 'g6'], name: { ru: 'Староиндийская защита', en: "King's Indian Defense" } },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4'], name: { ru: 'Защита Нимцовича', en: 'Nimzo-Indian Defense' } },
  { moves: ['d4', 'Nf6', 'c4', 'e6', 'g3'], name: { ru: 'Каталонское начало', en: 'Catalan Opening' } },
  { moves: ['d4', 'f5'], name: { ru: 'Голландская защита', en: 'Dutch Defense' } },
  { moves: ['c4'], name: { ru: 'Английское начало', en: 'English Opening' } },
  { moves: ['Nf3'], name: { ru: 'Дебют Рети', en: 'Réti Opening' } },
  { moves: ['e4', 'e5'], name: { ru: 'Открытый дебют', en: "King's Pawn Game" } },
  { moves: ['d4', 'd5'], name: { ru: 'Закрытый дебют', en: "Queen's Pawn Game" } },
];

export function detectOpening(sanMoves: string[]): Record<Language, string> {
  let bestMatch: OpeningEntry | null = null;
  for (const entry of OPENING_BOOK) {
    if (entry.moves.length <= sanMoves.length) {
      const matches = entry.moves.every((m, idx) => sanMoves[idx] === m);
      if (matches && (!bestMatch || entry.moves.length > bestMatch.moves.length)) {
        bestMatch = entry;
      }
    }
  }
  return bestMatch ? bestMatch.name : { ru: 'Свободный дебют', en: 'Custom Opening' };
}
