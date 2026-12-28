import { Bot, InlineKeyboard } from 'grammy';
import { CRYSTAL_PACKS, TIME_CONTROLS } from '@grandmaster/shared';
import { prisma } from './db.js';

export class TelegramBotService {
  private bot: Bot | null = null;
  private botUsername: string;
  private webAppUrl: string;

  constructor() {
    this.botUsername = process.env.TELEGRAM_BOT_USERNAME || 'grandmaster_chess_bot';
    this.webAppUrl = process.env.TELEGRAM_WEBAPP_URL || 'https://example.com';
    const token = process.env.TELEGRAM_BOT_TOKEN;

    if (token && token.trim().length > 10) {
      this.bot = new Bot(token.trim());
      this.setupHandlers();
    }
  }

  public isEnabled(): boolean {
    return this.bot !== null;
  }

  public getBotUsername(): string {
    return this.botUsername;
  }

  public getStartAppLink(param?: string): string {
    const shortName = process.env.TELEGRAM_MINIAPP_SHORT_NAME?.trim();
    if (shortName) {
      return param
        ? `https://t.me/${this.botUsername}/${shortName}?startapp=${encodeURIComponent(param)}`
        : `https://t.me/${this.botUsername}/${shortName}`;
    }
    return param
      ? `https://t.me/${this.botUsername}?start=${encodeURIComponent(param)}`
      : `https://t.me/${this.botUsername}`;
  }

  private setupHandlers() {
    if (!this.bot) return;

    this.bot.command('start', async (ctx) => {
      const payload = ctx.match?.trim();
      const targetUrl = payload
        ? `${this.webAppUrl}?startapp=${encodeURIComponent(payload)}`
        : this.webAppUrl;

      const kb = new InlineKeyboard().webApp('♚ Открыть GRANDMASTER', targetUrl);

      await ctx.reply(
        '♚ *GRANDMASTER — Шахматный клуб в Telegram*\n\n' +
          '• Играй с друзьями на кристаллы или бесплатно\n' +
          '• Пиши `@' + this.botUsername + '` в любом чате, чтобы бросить мгновенный вызов\n' +
          '• Разбирай партии с помощником Live Orb и решай тактические задачи',
        {
          parse_mode: 'Markdown',
          reply_markup: kb,
        }
      );
    });

    // Inline @bot queries for dropping instant challenge cards into any Telegram chat/group
    this.bot.on('inline_query', async (ctx) => {
      const senderId = String(ctx.from.id);
      const senderName = ctx.from.first_name || 'Игрок';
      const query = ctx.inlineQuery.query.trim();
      const customStake = Number.parseInt(query, 10);

      const presets = [
        { tc: 'blitz_3_2', stake: Number.isFinite(customStake) && customStake >= 0 ? customStake : 0, title: '⚡ Блиц 3+2 • Бесплатно' },
        { tc: 'blitz_3_2', stake: 50, title: '💎 Блиц 3+2 • Ставка 50 кристаллов' },
        { tc: 'rapid_10_0', stake: 100, title: '👑 Рапид 10+0 • Ставка 100 кристаллов' },
        { tc: 'daily_24h', stake: 0, title: '🌙 Заочная 24ч • Бесплатно' },
      ];

      const results = presets.map((p, idx) => {
        const tcObj = TIME_CONTROLS.find((t) => t.id === p.tc) ?? TIME_CONTROLS[3];
        const startParam = `quick_${senderId}_${p.tc}_${p.stake}`;
        const link = this.getStartAppLink(startParam);

        return {
          type: 'article' as const,
          id: `challenge_${idx}_${Date.now()}`,
          title: p.title,
          description: `Вызов от ${senderName} • ${tcObj.label} • ${p.stake > 0 ? `${p.stake} 💎` : 'Бесплатно'}`,
          input_message_content: {
            message_text:
              `♚ *GRANDMASTER — Вызов на партию!*\n\n` +
              `Игрок *${senderName}* вызывает тебя за доску:\n` +
              `⏱ Контроль: *${tcObj.label}*\n` +
              `💎 Ставка: *${p.stake > 0 ? `${p.stake} кристаллов` : 'Бесплатно'}*`,
            parse_mode: 'Markdown' as const,
          },
          reply_markup: new InlineKeyboard().url('⚔️ Принять партию', link),
        };
      });

      await ctx.answerInlineQuery(results, { cache_time: 5 });
    });

    // Telegram Stars (XTR) Pre-Checkout validation
    this.bot.on('pre_checkout_query', async (ctx) => {
      await ctx.answerPreCheckoutQuery(true);
    });

    // Telegram Stars (XTR) Successful Payment -> atomic crystal credit
    this.bot.on('message:successful_payment', async (ctx) => {
      const payment = ctx.message.successful_payment;
      const chargeId = payment.telegram_payment_charge_id;
      try {
        const payload = JSON.parse(payment.invoice_payload) as {
          userId: string;
          packId: string;
          crystals: number;
          stars: number;
        };

        await prisma.$transaction(async (tx) => {
          const existing = await tx.walletTransaction.findUnique({
            where: { telegramChargeId: chargeId },
          });
          if (existing) return;

          await tx.user.update({
            where: { id: payload.userId },
            data: { crystals: { increment: payload.crystals } },
          });

          await tx.walletTransaction.create({
            data: {
              userId: payload.userId,
              type: 'stars_purchase',
              amount: payload.crystals,
              starsSpent: payload.stars,
              telegramChargeId: chargeId,
              description: `Пополнение +${payload.crystals} 💎 за ${payload.stars} ★`,
            },
          });
        });

        await ctx.reply(
          `💎 *+${payload.crystals} кристаллов зачислено!*\nУдачных партий в GRANDMASTER.`,
          { parse_mode: 'Markdown' }
        );
      } catch (err) {
        console.error('[Bot] Failed to process successful_payment:', err);
      }
    });
  }

  public async handleWebhookUpdate(update: unknown) {
    if (!this.bot) return;
    await this.bot.handleUpdate(update as Parameters<Bot['handleUpdate']>[0]);
  }

  public getWebhookSecret(): string {
    return process.env.TELEGRAM_WEBHOOK_SECRET || 'gm_chess_wh_2026';
  }

  public async start() {
    if (!this.bot) {
      console.log('[Bot] TELEGRAM_BOT_TOKEN not set — running in Dev Simulator mode.');
      return;
    }
    this.bot.catch((err) => {
      console.error('[Bot] Middleware error:', err.message);
    });
    try {
      await this.bot.init();
      const me = this.bot.botInfo;
      this.botUsername = me.username ?? this.botUsername;

      // Auto-configure Telegram Menu Button & bot commands when running on HTTPS
      if (this.webAppUrl.startsWith('https://')) {
        await this.bot.api
          .setChatMenuButton({
            menu_button: {
              type: 'web_app',
              text: 'Играть',
              web_app: { url: this.webAppUrl },
            },
          })
          .catch((e) => console.warn('[Bot] setChatMenuButton warning:', (e as Error).message));

        await this.bot.api
          .setMyCommands([{ command: 'start', description: 'Открыть шахматы GRANDMASTER' }])
          .catch(() => {});
      }

      if (process.env.TELEGRAM_USE_WEBHOOK === 'true' && this.webAppUrl.startsWith('https://')) {
        const webhookUrl = `${this.webAppUrl.replace(/\/$/, '')}/api/telegram/webhook`;
        await this.bot.api.setWebhook(webhookUrl, {
          secret_token: this.getWebhookSecret(),
          drop_pending_updates: true,
        });
        console.log(`[Bot] Telegram bot @${me.username} configured in Webhook mode -> ${webhookUrl}`);
      } else {
        await this.bot.api.deleteWebhook({ drop_pending_updates: false }).catch(() => {});
        this.bot
          .start({
            drop_pending_updates: true,
            onStart: () => console.log(`[Bot] Telegram bot @${me.username} started (long-polling).`),
          })
          .catch((err) => {
            console.error('[Bot] Polling stopped:', (err as Error).message);
          });
      }
    } catch (err) {
      console.error('[Bot] Failed to start bot:', err);
    }
  }

  public async createStarsInvoiceLink(userId: string, packId: string): Promise<string | null> {
    if (!this.bot) return null;
    const pack = CRYSTAL_PACKS.find((p) => p.id === packId);
    if (!pack) throw new Error('Invalid crystal pack');

    const payload = JSON.stringify({
      userId,
      packId: pack.id,
      crystals: pack.crystals,
      stars: pack.stars,
    });

    return this.bot.api.createInvoiceLink(
      `${pack.crystals} Кристаллов GRANDMASTER`,
      `Внутриигровые кристаллы для партий, PRO-подписки и скинов (без вывода)`,
      payload,
      '', // provider_token must be empty string for Telegram Stars (XTR)
      'XTR',
      [{ label: `${pack.crystals} 💎`, amount: pack.stars }]
    );
  }

  public async notifyUser(telegramId: string, text: string, startAppParam?: string) {
    if (!this.bot || telegramId.startsWith('dev_')) return;
    try {
      const kb = startAppParam
        ? new InlineKeyboard().url('♚ Открыть партию', this.getStartAppLink(startAppParam))
        : undefined;
      await this.bot.api.sendMessage(telegramId, text, {
        parse_mode: 'Markdown',
        reply_markup: kb,
      });
    } catch {
      // User may have blocked the bot or never pressed /start
    }
  }
}
