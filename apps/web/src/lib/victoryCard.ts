import type { GameStateDTO, Language } from '@grandmaster/shared';

/**
 * Generates a luxury Obsidian Victory Card PNG on an offscreen Canvas
 * ready for sharing to Telegram Chats / Stories or downloading.
 */
export function generateVictoryCardDataUrl(
  game: GameStateDTO,
  myUserId: string,
  lang: Language
): string {
  const canvas = document.createElement('canvas');
  canvas.width = 900;
  canvas.height = 1120;
  const ctx = canvas.getContext('2d')!;

  // Deep obsidian gradient backdrop
  const bg = ctx.createLinearGradient(0, 0, 900, 1120);
  bg.addColorStop(0, '#0B0D14');
  bg.addColorStop(0.5, '#121626');
  bg.addColorStop(1, '#090A0F');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 900, 1120);

  // Ambient glows
  const glow1 = ctx.createRadialGradient(220, 220, 20, 220, 220, 420);
  glow1.addColorStop(0, 'rgba(229,193,122,0.22)');
  glow1.addColorStop(1, 'transparent');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, 900, 1120);

  const glow2 = ctx.createRadialGradient(720, 880, 20, 720, 880, 420);
  glow2.addColorStop(0, 'rgba(56,189,248,0.22)');
  glow2.addColorStop(1, 'transparent');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, 900, 1120);

  // Outer gilded border
  ctx.strokeStyle = 'rgba(229,193,122,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(36, 36, 828, 1048, 36);
  ctx.stroke();

  // Brand header
  ctx.fillStyle = '#E5C17A';
  ctx.font = '700 30px "Unbounded", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('♚ GRANDMASTER', 450, 120);

  const iWon = game.winnerId === myUserId;
  const isDraw = game.winnerId === null;
  const headline = isDraw
    ? lang === 'ru'
      ? 'НИЧЬЯ'
      : 'DRAW'
    : iWon
      ? lang === 'ru'
        ? 'ПОБЕДА'
        : 'VICTORY'
      : lang === 'ru'
        ? 'МАТЧ ЗАВЕРШЁН'
        : 'MATCH COMPLETE';

  ctx.fillStyle = isDraw ? '#94A3B8' : iWon ? '#F8FAFC' : '#CBD5E1';
  ctx.font = '700 76px "Unbounded", sans-serif';
  ctx.fillText(headline, 450, 240);

  // Players pill box
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.roundRect(96, 310, 708, 200, 28);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const wName = game.white?.firstName || 'White';
  const bName = game.black?.firstName || 'Black';

  ctx.textAlign = 'left';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 34px "Onest", sans-serif';
  ctx.fillText(`♔ ${wName}`, 140, 390);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 24px "JetBrains Mono", monospace';
  ctx.fillText(
    `ELO ${game.white?.elo ?? 1200} (${game.whiteEloDelta >= 0 ? '+' : ''}${game.whiteEloDelta})`,
    140,
    438
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '700 34px "Onest", sans-serif';
  ctx.fillText(`${bName} ♚`, 760, 390);
  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 24px "JetBrains Mono", monospace';
  ctx.fillText(
    `ELO ${game.black?.elo ?? 1200} (${game.blackEloDelta >= 0 ? '+' : ''}${game.blackEloDelta})`,
    760,
    438
  );

  // Center VS
  ctx.textAlign = 'center';
  ctx.fillStyle = '#E5C17A';
  ctx.font = '700 28px "Unbounded", sans-serif';
  ctx.fillText('VS', 450, 412);

  // Crystal Pot Highlight
  if (game.stakeCrystals > 0) {
    ctx.fillStyle = 'rgba(56,189,248,0.12)';
    ctx.beginPath();
    ctx.roundRect(170, 560, 560, 170, 28);
    ctx.fill();
    ctx.strokeStyle = 'rgba(56,189,248,0.38)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#7DD3FC';
    ctx.font = '600 24px "Onest", sans-serif';
    ctx.fillText(
      lang === 'ru' ? 'БАНК ПАРТИИ' : 'MATCH CRYSTAL POT',
      450,
      615
    );

    ctx.fillStyle = '#38BDF8';
    ctx.font = '700 64px "JetBrains Mono", monospace';
    ctx.fillText(`+${game.winnerPayout || game.potCrystals} 💎`, 450, 695);
  }

  // Stats Footer
  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 24px "Onest", sans-serif';
  ctx.fillText(
    `${game.moves.length} ${lang === 'ru' ? 'полуходов' : 'plies'}  •  ${game.category.toUpperCase()}  •  ${game.endReason?.toUpperCase() || ''}`,
    450,
    845
  );

  // Telegram CTA
  ctx.fillStyle = '#E5C17A';
  ctx.font = '600 24px "Unbounded", sans-serif';
  ctx.fillText('t.me/grandmaster_chess_bot', 450, 1015);

  return canvas.toDataURL('image/png');
}
