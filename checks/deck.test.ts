import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import {
  cards, topics, categories, defaults, playerCounts, startGame, draw, changeTurn,
  cardCount, durations, participantLabel,
} from '../src/game.ts';

test('180 уникальных заданий, 6 тем, русские подписи и отдельные рисунки', () => {
  assert.deepEqual(playerCounts, [7, 8, 9, 10, 11, 12]);
  assert.equal(cards.length, 180);
  assert.equal(topics.length, 6);
  const pictures = new Set<string>();
  for (const key of topics) {
    assert.equal(cards.filter(c => c.category === key).length, 30, key);
    assert.doesNotMatch(categories[key], /[a-z]/i);
    const png = readFileSync('public/specimens/' + key + '.png');
    assert.equal(png.toString('ascii', 1, 4), 'PNG');
    assert.equal(png.readUInt32BE(16), 720);
    assert.equal(png.readUInt32BE(20), 720);
    pictures.add(png.toString('base64'));
  }
  assert.equal(pictures.size, topics.length);
  for (const key of ['title', 'text', 'id'] as const) {
    const cleaned = cards.map(c => c[key].normalize().toLowerCase().replace(/ё/g, 'е').replace(/[^а-яa-z0-9]/gu, ''));
    assert.equal(new Set(cleaned).size, cards.length, key);
  }
  for (const c of cards) {
    assert.match(c.id, /^b(00[1-9]|0[1-9]\d|1[0-7]\d|180)$/);
    assert.ok(['all', 'pair', 'solo'].includes(c.participants), c.id);
    for (const s of [c.title, c.text, durations[c.duration], participantLabel(c)]) {
      assert.match(s, /[а-яё]/iu, c.id);
      assert.doesNotMatch(s, /[a-z\r\n]/i, c.id);
      assert.equal(s, s.trim());
    }
    assert.ok(c.title.length <= 40 && c.text.length <= 180, c.id);
  }
});

test('формы числительных, пустая колода и счётчик', () => {
  for (const [n, label] of [[0,'карт'],[1,'карта'],[2,'карты'],[5,'карт'],[11,'карт'],[21,'карта'],
    [112,'карт'],[124,'карты'],[180,'карт']] as const) assert.equal(cardCount(n), n + ' ' + label);
  assert.throws(() => startGame({ ...defaults, enabled: [] }), /тему/);
  for (const frequency of ['0','3','5','round'] as const) {
    const s = startGame({ ...defaults, frequency });
    assert.equal(s.goal, frequency === 'round' ? 9 : Number(frequency));
    assert.equal(changeTurn(s, -1).turns, 0);
    const limit = changeTurn(s, 100);
    assert.equal(limit.turns, s.goal);
    assert.equal(draw(limit,'reroll').turns, s.goal);
    assert.equal(draw(limit,'new').turns, 0);
    assert.equal(changeTurn(limit,-1).turns, Math.max(0, s.goal - 1));
  }
});

function randomForTest(seed: number) {
  return (length: number) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed / 4294967296) * length);
  };
}

test('63 набора тем × 6 размеров стола × 10 сценариев до исчерпания колоды', () => {
  let total = 0;
  for (let mask = 1; mask < 2 ** topics.length; mask++) {
    const enabled = topics.filter((_, n) => mask & (1 << n));
    const eligible = cards.filter(c => enabled.includes(c.category));
    for (const size of playerCounts) {
      for (let variant = 0; variant < 10; variant++) {
        const pick = randomForTest(mask * 10000 + size * 100 + variant);
        const seen = new Set<string>();
        let game = startGame({ enabled, size, frequency: 'round' }, pick);
        assert.equal(game.interval, 1);
        assert.equal(game.turns, 0);
        assert.equal(game.goal, size);
        while (true) {
          assert.ok(!seen.has(game.active.id) && enabled.includes(game.active.category));
          seen.add(game.active.id);
          total++;
          assert.equal(game.left.length + seen.size, eligible.length);
          if (!game.left.length) break;
          const action = variant === 0 || (variant !== 1 && pick(2)) ? 'new' : 'reroll';
          const prev = { ...game, turns: pick(size + 1) };
          game = draw(prev, action, pick);
          assert.equal(game.interval, prev.interval + Number(action === 'new'));
          assert.equal(game.turns, action === 'new' ? 0 : prev.turns);
          if (prev.left.some(c => c.category !== prev.active.category)) {
            assert.notEqual(game.active.category, prev.active.category);
          }
        }
        assert.equal(seen.size, eligible.length);
        assert.equal(draw(game,'reroll',pick), game);
        assert.equal(draw(game,'new',pick), game);
      }
    }
  }
  assert.equal(total, 345600);
});
