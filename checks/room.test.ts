import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { newRoomId, parseLink, readRound, snapshot } from '../src/room.ts';
import { cards, startGame } from '../src/game.ts';

test('только точная ссылка ведёт в комнату', () => {
  const host = 'anonymousHostForThisTable';
  const id = newRoomId();
  assert.match(id, /^[0-9a-f]{32}$/);
  assert.notEqual(newRoomId(), id);
  const hash = '#room=' + host + '.' + id;
  assert.deepEqual(parseLink(hash), { host, id });
  for (const bad of ['', '#room=', '#room=abc', hash + '/', hash + 'x', hash.slice(0,-1),
    hash.replace(host, '..'), hash.replace('.', '/'), hash + '?edit=1']) {
    assert.equal(parseLink(bad), null);
  }
});

test('в показ попадают только данные открытого задания, все карточки читаются одинаково', () => {
  const game = startGame();
  for (const active of cards) {
    const value = snapshot({ ...game, active }, 2);
    assert.deepEqual(value, { card: active.id, turns: 0, goal: 0, interval: 1, sequence: 2 });
    assert.deepEqual(readRound(value), { active, turns: 0, goal: 0, interval: 1 });
  }
  for (const bad of [{card:'b999'}, {goal:6}, {turns:1}, {turns:-1}, {interval:0}, {goal:3, turns:1.5}]) {
    assert.equal(readRound({ ...snapshot(game, 2), ...bad }), null);
  }
  assert.equal(readRound(null), null);
});
