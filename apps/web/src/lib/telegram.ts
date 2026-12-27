interface TgWebApp {
  initData: string;
  initDataUnsafe?: {
    start_param?: string;
    user?: {
      id: number;
      first_name: string;
      username?: string;
      language_code?: string;
    };
  };
  ready: () => void;
  expand: () => void;
  setHeaderColor?: (color: string) => void;
  setBackgroundColor?: (color: string) => void;
  openTelegramLink?: (url: string) => void;
  openInvoice?: (url: string, cb?: (status: 'paid' | 'cancelled' | 'failed' | 'pending') => void) => void;
  switchInlineQuery?: (query: string, chooseChatTypes?: string[]) => void;
  shareToStory?: (
    mediaUrl: string,
    params?: {
      text?: string;
      widget_link?: { url: string; name?: string };
    }
  ) => void;
  HapticFeedback?: {
    impactOccurred: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred: (type: 'error' | 'success' | 'warning') => void;
    selectionChanged: () => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TgWebApp;
    };
  }
}

export const DEV_PERSONAS = [
  { key: 'dev_artem', label: 'Артём (@artem_gm)', initials: 'А' },
  { key: 'dev_max', label: 'Максим (@max_chess)', initials: 'М' },
  { key: 'dev_sofia', label: 'София (@sofia_tactics)', initials: 'С' },
] as const;

const DEV_STORAGE_KEY = 'gm_dev_user_key';

export function getTelegramWebApp(): TgWebApp | null {
  const tg = window.Telegram?.WebApp;
  if (!tg || !tg.initData) return null;
  return tg;
}

export function initTelegramApp() {
  const tg = window.Telegram?.WebApp;
  if (!tg) return;
  try {
    tg.ready();
    tg.expand();
    tg.setHeaderColor?.('#F5F5F7');
    tg.setBackgroundColor?.('#F5F5F7');
  } catch {
    // ignore outside Telegram
  }
}

export function isRealTelegram(): boolean {
  return Boolean(getTelegramWebApp()?.initData);
}

export function getDevUserKey(): string {
  const fromUrl = new URLSearchParams(window.location.search).get('devUser');
  if (fromUrl) {
    sessionStorage.setItem(DEV_STORAGE_KEY, fromUrl);
    return fromUrl;
  }
  return sessionStorage.getItem(DEV_STORAGE_KEY) || 'dev_artem';
}

export function setDevUserKey(key: string) {
  sessionStorage.setItem(DEV_STORAGE_KEY, key);
}

export function getStartParam(): string | null {
  const tgParam = window.Telegram?.WebApp?.initDataUnsafe?.start_param;
  if (tgParam) return tgParam;
  const urlParams = new URLSearchParams(window.location.search);
  return urlParams.get('startapp') || urlParams.get('invite') || null;
}

export const haptics = {
  light: () => {
    try {
      window.Telegram?.WebApp?.HapticFeedback?.impactOccurred('light');
    } catch {}
  },
  medium: () => {
    try {
      window.Telegram?.WebApp?.HapticFeedback?.impactOccurred('medium');
    } catch {}
  },
  heavy: () => {
    try {
      window.Telegram?.WebApp?.HapticFeedback?.impactOccurred('heavy');
    } catch {}
  },
  select: () => {
    try {
      window.Telegram?.WebApp?.HapticFeedback?.selectionChanged();
    } catch {}
  },
  success: () => {
    try {
      window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred('success');
    } catch {}
  },
  error: () => {
    try {
      window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred('error');
    } catch {}
  },
  warning: () => {
    try {
      window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred('warning');
    } catch {}
  },
};

export function shareInviteInTelegram(shareUrl: string, text: string) {
  const tgShare = `https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(text)}`;
  const tg = getTelegramWebApp();
  if (tg?.openTelegramLink) {
    tg.openTelegramLink(tgShare);
  } else {
    window.open(tgShare, '_blank', 'noopener,noreferrer');
  }
}

export function triggerInlineChallenge(stake = '') {
  const tg = getTelegramWebApp();
  if (tg?.switchInlineQuery) {
    tg.switchInlineQuery(stake, ['users', 'groups']);
    return true;
  }
  return false;
}

export function canShareToTelegramStory(): boolean {
  const tg = getTelegramWebApp();
  return Boolean(tg && typeof tg.shareToStory === 'function');
}

export function shareCardToTelegramStory(
  mediaUrl: string,
  text: string,
  widgetUrl?: string
): boolean {
  const tg = getTelegramWebApp();
  if (tg && typeof tg.shareToStory === 'function') {
    tg.shareToStory(mediaUrl, {
      text,
      ...(widgetUrl ? { widget_link: { url: widgetUrl, name: 'GRANDMASTER' } } : {}),
    });
    return true;
  }
  return false;
}
