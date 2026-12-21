export const durations = {once: 'Один раз', untilNext: 'До смены карты', nextTurn: 'Один ход'};
export function participantLabel(c) {
  if(c.participants === 'pair') return c.duration === 'untilNext' ? 'По двое' : 'Двое';
  return c.participants === 'solo' ? 'Кто ходит' : 'Все игроки';
}

export function cardCount(count) {
  const forms = {one: 'карта', few: 'карты', many: 'карт', other: 'карты'};
  return count + ' ' + forms[new Intl.PluralRules('ru').select(count)];
}
