import crypto from 'node:crypto';
import type { User } from '@prisma/client';
import { ensureFreshDailyQuotas, prisma } from './db.js';

export interface TelegramWebAppUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
}

const DEV_PERSONAS: Record<string, { telegramId: string; firstName: string; username: string; crystals: number; eloBlitz: number }> = {
  dev_artem: {
    telegramId: 'dev_100001',
    firstName: 'Артём',
    username: 'artem_gm',
    crystals: 1200,
    eloBlitz: 1420,
  },
  dev_max: {
    telegramId: 'dev_100002',
    firstName: 'Максим',
    username: 'max_chess',
    crystals: 1200,
    eloBlitz: 1385,
  },
  dev_sofia: {
    telegramId: 'dev_100003',
    firstName: 'София',
    username: 'sofia_tactics',
    crystals: 3200,
    eloBlitz: 1640,
  },
};

export function verifyTelegramInitData(initData: string, botToken: string): TelegramWebAppUser | null {
  if (!initData || !botToken) return null;
  try {
    const params = new URLSearchParams(initData);
    const hash = params.get('hash');
    if (!hash) return null;

    const pairs: string[] = [];
    params.forEach((value, key) => {
      if (key !== 'hash') pairs.push(`${key}=${value}`);
    });
    pairs.sort();
    const dataCheckString = pairs.join('\n');

    const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
    const calculatedHash = crypto.createHmac('sha256', secretKey).update(dataCheckString).digest('hex');

    if (calculatedHash !== hash) return null;

    const userRaw = params.get('user');
    if (!userRaw) return null;
    return JSON.parse(userRaw) as TelegramWebAppUser;
  } catch {
    return null;
  }
}

export async function authenticateRequest(headers: {
  initData?: string;
  devUserKey?: string;
}): Promise<User | null> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN || '';
  const allowDev = process.env.ALLOW_DEV_AUTH !== 'false';

  // 1. Try real Telegram WebApp initData signature
  if (headers.initData && botToken) {
    const tgUser = verifyTelegramInitData(headers.initData, botToken);
    if (tgUser) {
      const telegramId = String(tgUser.id);
      const lang = tgUser.language_code?.startsWith('en') ? 'en' : 'ru';
      const user = await prisma.user.upsert({
        where: { telegramId },
        update: {
          username: tgUser.username ?? null,
          firstName: tgUser.first_name,
          lastName: tgUser.last_name ?? null,
          avatarUrl: tgUser.photo_url ?? null,
        },
        create: {
          telegramId,
          username: tgUser.username ?? null,
          firstName: tgUser.first_name,
          lastName: tgUser.last_name ?? null,
          avatarUrl: tgUser.photo_url ?? null,
          language: lang,
          crystals: 0,
        },
      });
      return ensureFreshDailyQuotas(user);
    }
  }

  // 2. Fallback to Browser Dev Mode persona when enabled
  if (allowDev) {
    const key = headers.devUserKey && DEV_PERSONAS[headers.devUserKey] ? headers.devUserKey : 'dev_artem';
    const persona = DEV_PERSONAS[key];
    const user = await prisma.user.upsert({
      where: { telegramId: persona.telegramId },
      update: {},
      create: {
        telegramId: persona.telegramId,
        username: persona.username,
        firstName: persona.firstName,
        language: 'ru',
        crystals: persona.crystals,
        eloBlitz: persona.eloBlitz,
        eloRapid: persona.eloBlitz + 35,
        eloBullet: persona.eloBlitz - 40,
      },
    });
    return ensureFreshDailyQuotas(user);
  }

  return null;
}
