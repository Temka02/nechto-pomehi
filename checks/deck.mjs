// Проверка данных и модель выдачи для обсуждения. Интерфейс и облако здесь не участвуют.
import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { cardCount, durations, participantLabel } from '../preview/labels.mjs';
import { startGame, draw, changeTurn } from '../preview/draw.mjs';

const deck = JSON.parse(readFileSync(new URL('../content/base.ru.json', import.meta.url), 'utf8'));
const {cards, categories} = deck;
const keys = Object.keys(categories);
const ui = readFileSync(new URL('../preview/layout.html', import.meta.url), 'utf8');
assert.ok(ui.includes('lang="ru"'));
assert.ok(ui.includes('>Заменить</button>'));
assert.ok(!ui.includes('Reroll'));
for (const name of Object.values(categories)) assert.doesNotMatch(name, /[A-Za-z]/);
for (const [n, label] of [[0,'карт'],[1,'карта'],[2,'карты'],[5,'карт'],[11,'карт'],[21,'карта'],[112,'карт'],[124,'карты'],[180,'карт']]) {
  assert.equal(cardCount(n), n+' '+label);
}
assert.equal(deck.schemaVersion, 2);
assert.equal(deck.minPlayers, 7);
assert.equal(deck.maxPlayers, 12);
assert.equal(deck.locale, 'ru');
assert.ok(keys.length && keys.length < 16);
const unique = (list) => new Set(list).size === list.length;
const normalize = (s) => s.normalize('NFC').trim().toLowerCase().replace(/ё/g, 'е').replace(/[^а-яa-z0-9]/gu, '');
for (const field of ['id', 'text', 'title']) {
  assert.ok(unique(cards.map(c => normalize(c[field]))), 'Повтор поля ' + field);
}
for (const card of cards) {
  for (const ru of [card.title, card.text, durations[card.duration], participantLabel(card)]) {
    assert.match(ru, /[А-Яа-яЁё]/u);
    assert.doesNotMatch(ru, /[A-Za-z]/, card.id);
  }
  assert.match(card.id, /^b[0-9]{3,}$/);
  assert.ok(keys.includes(card.category), card.id);
  assert.ok(['all','pair','solo'].includes(card.participants), card.id);
  assert.ok(['once','untilNext','nextTurn'].includes(card.duration), card.id);
  for (const [field, limit] of [['title', 40], ['text', 180]]) {
    const s = card[field];
    assert.ok(s.trim() && s === s.trim() && !/[\r\n]/.test(s) && [...s].length <= limit, card.id);
  }
}
for (const key of keys) assert.ok(cards.some(c => c.category === key), key);

// Простой воспроизводимый генератор используется только в прогонах модели.
function randomForTest(seed) {
  let n = seed;
  return count => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return Math.floor((n / 4294967296) * count);
  };
}
let runs = 0, draws = 0, rerolls = 0;
for (let mask = 1; mask < 2 ** keys.length; mask++) {
  const enabled = keys.filter((_, n) => mask & (1 << n));
  const eligible = cards.filter(c => enabled.includes(c.category));
  for (let size = deck.minPlayers; size <= deck.maxPlayers; size++) {
    for (let variant = 0; variant < 10; variant++) {
      const random = randomForTest(mask * 10000 + size * 100 + variant);
      const seen = new Set();
      let state = startGame(cards, enabled, size, 'round');
      assert.equal(state.left.length, eligible.length);
      assert.equal(draw(state, 'reroll', random), state);
      for (let n = 0; n < eligible.length; n++) {
        const action = !n || variant === 0 || (variant !== 1 && random(2)) ? 'new' : 'reroll';
        const prev = {...state, turns: n ? random(size + 1) : 0};
        state = draw(prev, action, random);
        assert.equal(state.interval, prev.interval + Number(action === 'new'));
        assert.equal(state.turns, action === 'new' ? 0 : prev.turns);
        assert.ok(enabled.includes(state.active.category));
        if (prev.left.some(c => c.category !== prev.active?.category)) {
          assert.notEqual(state.active.category, prev.active?.category);
        }
        assert.ok(!seen.has(state.active.id));
        seen.add(state.active.id);
        assert.equal(state.left.length + seen.size, eligible.length);
        if (action === 'reroll') rerolls++;
        draws++;
      }
      assert.equal(seen.size, eligible.length);
      assert.equal(draw(state, 'reroll', random), state);
      assert.equal(draw(state, 'new', random), state);
      runs++;
    }
  }
}
let demo = draw(startGame(cards,keys,9,'round'), 'new', () => 0);
for (let i=0; i<3; i++) demo = changeTurn(demo,1);
demo = draw({...demo, size:8}, 'reroll', () => 0);
assert.deepEqual([demo.goal,demo.turns,demo.interval],[9,3,1]);
demo = draw(demo, 'new', () => 0);
assert.deepEqual([demo.goal,demo.turns,demo.interval],[8,0,2]);
assert.equal(changeTurn(demo,-1).turns,0);
assert.equal(changeTurn(demo,20).turns,8);
const off = draw(startGame(cards,keys,7,'0'), 'new', () => 0);
assert.equal(changeTurn(off,1).turns,0);
const empty = startGame(cards,[],7,'0');
assert.equal(draw(empty,'new',()=>0), empty);
console.log({cards: cards.length, filters: 2 ** keys.length - 1, runs, draws, rerolls});
