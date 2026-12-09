'use client';

export interface TelegramIdentity {
  id: string;
  name: string;
  username?: string;
  photoUrl?: string;
}

export function getTelegramIdentity(): TelegramIdentity {
  if (typeof window !== 'undefined') {
    const webApp = (window as typeof window & { Telegram?: { WebApp?: any } }).Telegram?.WebApp;
    const user = webApp?.initDataUnsafe?.user;

    if (user?.id) {
      return {
        id: String(user.id),
        name: [user.first_name, user.last_name].filter(Boolean).join(' '),
        username: user.username,
        photoUrl: user.photo_url,
      };
    }

    const savedId = localStorage.getItem('cyber-cinema-user-id');
    if (savedId) {
      return { id: savedId, name: localStorage.getItem('cyber-cinema-user-name') || 'Mehmon' };
    }

    const guestId = `guest_${crypto.randomUUID().slice(0, 8)}`;
    localStorage.setItem('cyber-cinema-user-id', guestId);
    localStorage.setItem('cyber-cinema-user-name', 'Mehmon');
    return { id: guestId, name: 'Mehmon' };
  }

  return { id: 'guest', name: 'Mehmon' };
}

export function getStartParam(): string | null {
  if (typeof window === 'undefined') return null;
  const webApp = (window as typeof window & { Telegram?: { WebApp?: any } }).Telegram?.WebApp;
  const param = webApp?.initDataUnsafe?.start_param;
  return param ? String(param).toUpperCase() : null;
}

export function initTelegramWebApp() {
  if (typeof window === 'undefined') return;
  const webApp = (window as typeof window & { Telegram?: { WebApp?: any } }).Telegram?.WebApp;
  if (webApp) {
    webApp.ready();
    webApp.expand();
  }
}
