# ♚ GRANDMASTER — Telegram Chess Mini App

Премиальное Telegram Mini App для игры в шахматы с друзьями на внутриигровые кристаллы (пополнение через Telegram Stars, без вывода), PRO-подпиской, магазином скинов, задачами и пошаговым разбором партий с **Live Orb**.

## Быстрый локальный запуск (Dev-режим без Telegram)

```powershell
# 1. Установить зависимости
npm install

# 2. Создать локальную SQLite БД
npm run db:generate
npm run db:push

# 3. Запустить сервер (:3001) и фронтенд (:5173) одной командой
npm run dev
```

Открой `http://localhost:5173` в браузере!
Чтобы протестировать **живую PvP-партию на кристаллы вдвоём**:
1. В первой вкладке (Игрок **Артём**) создай вызов на `50 💎` и скопируй код комнаты (`GM...`).
2. Открой вторую вкладку `http://localhost:5173/?devUser=dev_max` (Игрок **Максим**), введи код комнаты — и играйте в реальном времени с живыми часами, начислением банка кристаллов, карточкой победы и разбором **Live Orb**!

## Подключение реального Telegram-бота и Telegram Stars

1. Создай бота в `@BotFather`, включи **Inline Mode** (`/setinline`) для вызовов `@bot` прямо в чатах.
2. Заполни `apps/server/.env`:
   - `TELEGRAM_BOT_TOKEN=<твой токен>`
   - `TELEGRAM_BOT_USERNAME=<username бота>`
   - `TELEGRAM_WEBAPP_URL=<URL фронтенда на Vercel>`
   - `ALLOW_DEV_AUTH=false` (в продакшене)
3. Для продакшен-БД (Supabase / PostgreSQL) измени `provider = "postgresql"` в `apps/server/prisma/schema.prisma`, укажи `DATABASE_URL` и выполни `npm run db:push`.

## Настройка цен и экономики
Все цены PRO-подписки (`2 500 💎/мес`), паки Telegram Stars (`1★ = 10 💎`), комиссия (`5%` / `0% PRO`) и дневные лимиты находятся в одном файле: `packages/shared/src/economy.ts`.
