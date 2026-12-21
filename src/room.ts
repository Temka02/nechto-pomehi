import { cards, type Round } from './game.ts';

export const lifetime = 12 * 60 * 60 * 1000;
export type Link = { host: string; id: string };
export function parseLink(hash: string): Link | null {
  const match = /^#room=([a-zA-Z0-9_-]{20,128})\.([0-9a-f]{32})$/.exec(hash);
  return match ? { host: match[1], id: match[2] } : null;
}

// Оба адреса относятся к одному сайту Firebase Hosting. Переходим только по фрагменту.
const sites = ['https://nechto-pomehi.web.app', 'https://nechto-pomehi.firebaseapp.com'];
export function invitationHash(text: string, origin: string): string | null {
  try {
    const url = new URL(text);
    const trusted = url.origin === origin || (sites.includes(origin) && sites.includes(url.origin));
    if (!trusted || url.href !== url.origin + '/' + url.hash || !parseLink(url.hash)) return null;
    return url.hash;
  } catch {
    return null;
  }
}

export function newRoomId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
}

export type SavedRoom = Link & { expiresAt: number };
export type Broadcast =
  | { status: 'connecting' | 'offline' | 'error' | 'expired' }
  | { status: 'live'; url: string; room: SavedRoom };
export type ViewerState =
  | { status: 'connecting' | 'offline' | 'closed' | 'error' | 'invalid' | 'expired' }
  | { status: 'live'; round: Round };
export type Publisher = { publish: (round: Round) => void; stop: () => void };

export const messages = {
  connecting: 'Подключаемся…',
  offline: 'Нет связи. Восстанавливаем подключение…',
  closed: 'Показ остановлен. Уточните у ведущего, действует ли ссылка.',
  invalid: 'Неверная ссылка. Отсканируйте QR-код ведущего ещё раз.',
  error: 'Не удалось подключиться. Проверьте интернет и повторите попытку.',
  expired: 'Срок показа истёк. Для продолжения нужен новый QR-код.',
};

export function snapshot(round: Round, sequence: number) {
  return {
    card: round.active.id, turns: round.turns, goal: round.goal,
    interval: round.interval, sequence,
  };
}

// Показываем только тексты из колоды на устройстве зрителя.
export function readRound(value: unknown): Round | null {
  if (!value || typeof value !== 'object') return null;
  const { card, turns, goal, interval } = value as Record<string, unknown>;
  const active = cards.find(c => c.id === card);
  if (!active || typeof goal !== 'number' || ![0,3,5,7,8,9,10,11,12].includes(goal)
    || typeof turns !== 'number' || !Number.isInteger(turns) || turns < 0 || turns > goal
    || typeof interval !== 'number' || !Number.isInteger(interval) || interval < 1 || interval > cards.length) {
    return null;
  }
  return { active, turns, goal, interval };
}
