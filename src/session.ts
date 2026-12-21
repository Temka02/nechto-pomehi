import { cards, playerCounts, topics, type Game, type Options } from './game.ts';
import { lifetime, parseLink, readRound, type SavedRoom } from './room.ts';

const key = 'nechto.game.v1';
export type Session = { game: Game; room?: SavedRoom };

function validOptions(value: unknown): value is Options {
  if (!value || typeof value !== 'object') return false;
  const { enabled, frequency, size } = value as Options;
  return Array.isArray(enabled) && enabled.length > 0 && enabled.every(t => topics.includes(t))
    && new Set(enabled).size === enabled.length && ['0', '3', '5', 'round'].includes(frequency)
    && playerCounts.includes(size);
}

function restoreRoom(value: unknown): SavedRoom | undefined {
  if (!value || typeof value !== 'object') return;
  const { host, id, expiresAt } = value as SavedRoom;
  const now = Date.now();
  if (typeof host !== 'string' || typeof id !== 'string' || !Number.isSafeInteger(expiresAt)
    || expiresAt <= now || expiresAt > now + lifetime) return;
  const link = parseLink('#room=' + host + '.' + id);
  if (link) return { ...link, expiresAt };
}

export function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return null;
    const { card, turns, interval, options, left, room } = JSON.parse(raw);
    if (!validOptions(options) || !Array.isArray(left)) return null;
    const goal = options.frequency === 'round' ? options.size : Number(options.frequency);
    const round = readRound({ card, turns, interval, goal });
    if (!round || !options.enabled.includes(round.active.category)) return null;
    const eligible = cards.filter(c => options.enabled.includes(c.category));
    const remaining = new Set(left);
    const deck = eligible.filter(c => c.id !== card && remaining.has(c.id));
    if (deck.length !== left.length || interval > eligible.length - deck.length) return null;
    return { game: { ...round, options, left: deck }, room: restoreRoom(room) };
  } catch {
    return null;
  }
}

export function saveSession(session: Session | null): boolean {
  try {
    if (!session) {
      sessionStorage.removeItem(key);
    } else {
      const { game: { active, turns, interval, options, left }, room } = session;
      sessionStorage.setItem(key, JSON.stringify({
        card: active.id, turns, interval, options, left: left.map(c => c.id), room,
      }));
    }
    return true;
  } catch {
    // Даже при переполненном хранилище не возвращаем устаревший снимок.
    try { sessionStorage.removeItem(key); } catch { /* Хранилище отключено. */ }
    return false;
  }
}
