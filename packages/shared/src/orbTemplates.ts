import type { Language, MoveClassification } from './types.js';

export function classifyMove(
  cpLoss: number,
  isBook: boolean,
  isBestMove: boolean,
  isSacrificeOrCheck: boolean
): MoveClassification {
  if (isBook) return 'book';
  if (isBestMove && isSacrificeOrCheck && cpLoss <= 10) return 'brilliant';
  if (cpLoss <= 15 && isBestMove) return 'best';
  if (cpLoss <= 30) return 'great';
  if (cpLoss <= 75) return 'good';
  if (cpLoss <= 140) return 'inaccuracy';
  if (cpLoss <= 260) return 'mistake';
  return 'blunder';
}

export function buildOrbCommentary(params: {
  san: string;
  classification: MoveClassification;
  bestMoveSan: string | null;
  cpLoss: number;
  mateIn: number | null;
  openingName?: Record<Language, string>;
}): Record<Language, string> {
  const { san, classification, bestMoveSan, cpLoss, mateIn, openingName } = params;

  if (mateIn !== null && Math.abs(mateIn) <= 5) {
    return {
      ru: `Форсированный мат в ${Math.abs(mateIn)}! Ход ${san} ведёт к неизбежному финалу.`,
      en: `Forced mate in ${Math.abs(mateIn)}! ${san} drives the position to an unstoppable finish.`,
    };
  }

  switch (classification) {
    case 'book':
      return {
        ru: `Теоретический ход ${san}. ${openingName ? `Дебют: ${openingName.ru}.` : 'Надёжное развитие фигур.'}`,
        en: `Book move ${san}. ${openingName ? `Opening: ${openingName.en}.` : 'Solid opening theory.'}`,
      };
    case 'brilliant':
      return {
        ru: `Блестяще!! ${san} — острый, смелый удар, ломающий планы соперника.`,
        en: `Brilliant!! ${san} — a razor-sharp tactical blow shattering the opponent's defense.`,
      };
    case 'best':
      return {
        ru: `Лучший ход ${san}. Точный расчёт и максимальное давление на позицию.`,
        en: `Best move ${san}. Engine-level precision keeping maximum pressure.`,
      };
    case 'great':
      return {
        ru: `Отличный ход ${san} — позиция остаётся под твоим полным контролем.`,
        en: `Great move ${san} — keeping full control over the initiative.`,
      };
    case 'good':
      return {
        ru: `Нормальный ход ${san}, хотя${bestMoveSan ? ` ${bestMoveSan} было чуть точнее.` : ' была чуть более активная линия.'}`,
        en: `Solid move ${san}, though${bestMoveSan ? ` ${bestMoveSan} was slightly more accurate.` : ' a slightly sharper option existed.'}`,
      };
    case 'inaccuracy':
      return {
        ru: `Неточность (${san}, −${(cpLoss / 100).toFixed(1)}).${bestMoveSan ? ` Движок советует ${bestMoveSan}.` : ''}`,
        en: `Inaccuracy (${san}, −${(cpLoss / 100).toFixed(1)}).${bestMoveSan ? ` Engine prefers ${bestMoveSan}.` : ''}`,
      };
    case 'mistake':
      return {
        ru: `Ошибка: ${san} отдаёт инициативу (−${(cpLoss / 100).toFixed(1)}).${bestMoveSan ? ` Сильнее было сыграть ${bestMoveSan}.` : ''}`,
        en: `Mistake: ${san} slips the initiative (−${(cpLoss / 100).toFixed(1)}).${bestMoveSan ? ` ${bestMoveSan} was much stronger.` : ''}`,
      };
    case 'blunder':
      return {
        ru: `Грубый зевок! ${san} резко ухудшает позицию (−${(cpLoss / 100).toFixed(1)}).${bestMoveSan ? ` Спасало ${bestMoveSan}.` : ''}`,
        en: `Blunder! ${san} swings the evaluation (−${(cpLoss / 100).toFixed(1)}).${bestMoveSan ? ` ${bestMoveSan} kept you in the game.` : ''}`,
      };
  }
}

export function accuracyFromAvgCpLoss(avgCpLoss: number): number {
  const raw = 103.1668 * Math.exp(-0.004354 * avgCpLoss) - 3.1669;
  return Math.max(12, Math.min(99.5, Math.round(raw * 10) / 10));
}
