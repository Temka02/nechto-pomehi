import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { invitationHash, newRoomId, parseLink, readRound, snapshot } from '../src/room.ts';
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

test('сканер принимает только ссылки игры, включая второй домен Firebase', () => {
  const site = 'https://nechto-pomehi.web.app';
  const alias = 'https://nechto-pomehi.firebaseapp.com';
  const local = 'http://127.0.0.1:4192';
  const hash = '#room=anonymousHostForThisTable.' + newRoomId();
  for (const origin of [site, alias, local]) {
    assert.equal(invitationHash(origin + '/' + hash, origin), hash);
  }
  assert.equal(invitationHash(alias + '/' + hash, site), hash);
  assert.equal(invitationHash(site + '/' + hash, alias), hash);
  for (const text of ['', hash, 'https://example.org/' + hash, site + '/#room=bad',
    site + '.example.org/' + hash, site + '/other/' + hash, site + '/?url=test' + hash,
    'https://a@nechto-pomehi.web.app/' + hash, local + '/' + hash, 'data:text/plain,' + hash]) {
    assert.equal(invitationHash(text, site), null);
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
