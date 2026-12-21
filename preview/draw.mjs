export function startGame(cards, enabled, size, interval) {
  return {
    left: cards.filter(card => enabled.includes(card.category)),
    active: null, turns: 0, interval: 0, size, frequency: interval,
    goal: interval === 'round' ? size : Number(interval)
  };
}

export function draw(state, action, randomIndex) {
  if (!state.left.length || (action === 'reroll' && !state.active)) return state;
  const other = state.left.filter(c => c.category !== state.active?.category);
  const pool = other.length ? other : state.left;
  const next = pool[randomIndex(pool.length)];
  const fresh = action === 'new';
  return {
    ...state,
    active: next,
    left: state.left.filter(c => c.id !== next.id),
    interval: state.interval + Number(fresh),
    turns: fresh ? 0 : state.turns,
    goal: fresh && state.frequency === 'round' ? state.size : state.goal,
  };
}

export function changeTurn(state, delta) {
  if (!state.goal || !state.active) return state;
  return {...state, turns: Math.max(0,Math.min(state.goal,state.turns + delta))};
}
