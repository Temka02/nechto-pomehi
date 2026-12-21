import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { changeTurn, draw, startGame, topics } from '../src/game.ts';
import { lifetime, newRoomId } from '../src/room.ts';
import { loadSession, saveSession } from '../src/session.ts';

let value: string | null = null;
Object.defineProperty(globalThis, 'sessionStorage', { value: {
  getItem: () => value,
  setItem: (_: string, text: string) => { value = text; },
  removeItem: () => { value = null; },
} });
const room = { host: 'anonymousHostForThisTable', id: newRoomId(), expiresAt: Date.now() + lifetime };

test('восстановление карт, счётчика, замен и номера задания для всех наборов тем', () => {
  for (let mask = 1; mask < 2 ** topics.length; mask++) {
    const enabled = topics.filter((_, n) => mask & (1 << n));
    let game = startGame({ enabled, frequency: 'round', size: 12 });
    game = draw(changeTurn(draw(game, 'new'), 1), 'reroll');
    assert.ok(saveSession({ game, room }));
    assert.deepEqual(loadSession(), { game, room });
    assert.ok(!value!.includes(game.active.title));
    while (game.left.length) game = draw(game, 'new');
    assert.ok(saveSession({ game, room }));
    assert.deepEqual(loadSession(), { game, room });
  }
  assert.ok(saveSession(null));
  assert.equal(loadSession(), null);
});

test('ошибка в ссылке и истёкший срок отключают только показ', () => {
  const game = startGame();
  for (const error of [{ id: 'bad' }, { host: 'bad' }, { expiresAt: Date.now() - 10 },
    { expiresAt: Date.now() + lifetime * 2 }]) {
    saveSession({ game, room: { ...room, ...error } });
    assert.deepEqual(loadSession(), { game, room: undefined });
  }
});

test('повреждённая колода не открывает старую комнату', () => {
  const game = startGame({ enabled: ['channel'], frequency: '3', size: 8 });
  saveSession({ game, room });
  const clean = JSON.parse(value!);
  for (const error of [{ interval: 2 }, { card: 'b999' }, { options: null },
    { turns: 4 }, { left: [clean.card] }, { left: [clean.left[0], clean.left[0]] },
    { left: ['b999'] }, { options: { ...clean.options, frequency: '9' } },
    { options: { ...clean.options, size: 6 } }, { options: { ...clean.options, enabled: ['other'] } },
    { options: { ...clean.options, enabled: ['speech'] } }]) {
    value = JSON.stringify({ ...clean, ...error });
    assert.equal(loadSession(), null);
  }
  value = '{';
  assert.equal(loadSession(), null);
});
