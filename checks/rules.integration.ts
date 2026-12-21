import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import {
  assertFails, assertSucceeds, initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import { lifetime, newRoomId, snapshot } from '../src/room.ts';
import { startGame } from '../src/game.ts';

test('права и формат комнаты в локальной Realtime Database', { timeout: 30_000 }, async t => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-nechto-pomehi',
    database: { host: '127.0.0.1', port: 9000, rules: readFileSync('database.rules.json', 'utf8') },
  });
  t.after(() => env.cleanup());
  await env.clearDatabase();
  const hostId = 'anonymousHostForThisTable';
  const path = 'rooms/' + hostId + '/' + newRoomId();
  const anon = (uid: string) => env.authenticatedContext(uid, {
    firebase: { sign_in_provider: 'anonymous' },
  }).database();
  const owner = anon(hostId);
  const guest = env.unauthenticatedContext().database();
  const other = anon('anotherHostForAnotherTable');
  const room = owner.ref(path);
  const update = (sequence: number) => ({
    ...snapshot(startGame(), sequence), updatedAt: { '.sv': 'timestamp' },
  });

  await t.test('нет доступа к списку партий, в том числе у ведущего', async () => {
    await assertFails(guest.ref(path).set(update(1)));
    await assertFails(other.ref(path).set(update(1)));
    await assertFails(owner.ref('rooms/' + hostId + '/bad').set(update(1)));
    await assertSucceeds(room.set(update(1)));
    for (const db of [guest, other, owner]) {
      await assertFails(db.ref('rooms').once('value'));
      await assertFails(db.ref('rooms/' + hostId).once('value'));
    }
    const data = (await assertSucceeds(guest.ref(path).once('value'))).val();
    assert.equal(data.sequence, 1);
    assert.ok(Number.isInteger(data.updatedAt));
  });

  await t.test('изменять и удалять может только автор', async () => {
    for (const db of [guest, other]) {
      await assertFails(db.ref(path).set(update(2)));
      await assertFails(db.ref(path + '/card').set('b001'));
      await assertFails(db.ref(path).remove());
    }
    await assertSucceeds(room.set({ ...update(2), goal: 9, turns: 4 }));
    assert.equal((await guest.ref(path + '/turns').once('value')).val(), 4);
  });

  await t.test('правила отклоняют лишние поля, неверные значения и устаревшие обновления', async () => {
    for (const invalid of [
      { sequence: 1 }, { sequence: 2 }, { sequence: 3.1 }, { card: null }, { card: 'b181' },
      { card: 'b000' }, { card: '<h1>' }, { title: 'Чужой текст' }, { owner: 'other' },
      { turns: 1 }, { goal: 13 }, { goal: 8, turns: 2.5 }, { goal: 5, turns: -1 },
      { interval: 0 }, { interval: 181 }, { updatedAt: 0 }, { updatedAt: Date.now() + 60_000 },
    ]) {
      await assertFails(room.set({ ...update(3), ...invalid }));
    }
    await assertSucceeds(room.set({ ...update(3), card: 'b180', goal: 12, turns: 12, interval: 180 }));
    await assertSucceeds(room.remove());
    await assertFails(other.ref(path).set(update(1)));
    assert.equal((await guest.ref(path).once('value')).exists(), false);
  });

  await t.test('через 12 часов старый снимок нельзя прочесть по ссылке', async () => {
    await env.withSecurityRulesDisabled(async context => {
      await context.database().ref(path).set({ ...update(1), updatedAt: Date.now() - lifetime - 60_000 });
    });
    await assertFails(guest.ref(path).once('value'));
    await assertSucceeds(room.remove());
  });
});
