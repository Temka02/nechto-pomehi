import deck from '../content/base.ru.json' with { type: 'json' };

export const categories = deck.categories;
export type Category = keyof typeof categories;
export const topics = Object.keys(categories) as Category[];
export const durations = { once: 'Один раз', untilNext: 'До смены карты', nextTurn: 'Один ход' };
export type Card = {
  id: string;
  category: Category;
  title: string;
  text: string;
  duration: keyof typeof durations;
  participants: 'all' | 'pair' | 'solo';
};
export const cards = deck.cards as Card[];
export const playerCounts = Array.from({ length: deck.maxPlayers - deck.minPlayers + 1 },
  (_, i) => deck.minPlayers + i);

export interface Options {
  enabled: Category[];
  frequency: '0' | '3' | '5' | 'round';
  size: number;
}
export const defaults: Options = { enabled: topics, frequency: '0', size: 9 };
export interface Round {
  active: Card;
  turns: number;
  goal: number;
  interval: number;
}
export interface Game extends Round {
  options: Options;
  left: Card[];
}

export function participantLabel(card: Card) {
  if (card.participants === 'pair') return card.duration === 'untilNext' ? 'По двое' : 'Двое';
  return card.participants === 'solo' ? 'Кто ходит' : 'Все игроки';
}

const plurals = new Intl.PluralRules('ru');
export function cardCount(count: number) {
  const form = plurals.select(count);
  return count + ' ' + (form === 'one' ? 'карта' : form === 'few' ? 'карты' : 'карт');
}

const randomIndex = (length: number) => Math.floor(Math.random() * length);

export function startGame(options: Options = defaults, pick = randomIndex): Game {
  const eligible = cards.filter(card => options.enabled.includes(card.category));
  if (!eligible.length) throw new Error('Выберите хотя бы одну тему');
  const active = eligible[pick(eligible.length)];
  return {
    active, options, left: eligible.filter(c => c !== active), turns: 0, interval: 1,
    goal: options.frequency === 'round' ? options.size : Number(options.frequency),
  };
}

export function draw(game: Game, action: 'new' | 'reroll', pick = randomIndex): Game {
  if (!game.left.length) return game;
  const other = game.left.filter(c => c.category !== game.active.category);
  const pool = other.length ? other : game.left;
  const active = pool[pick(pool.length)];
  return {
    ...game, active, left: game.left.filter(c => c !== active),
    interval: game.interval + Number(action === 'new'),
    turns: action === 'new' ? 0 : game.turns,
  };
}

export function changeTurn(game: Game, delta: number): Game {
  return { ...game, turns: Math.max(0, Math.min(game.goal, game.turns + delta)) };
}
