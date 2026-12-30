'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../preferences.js');
const hour = 60 * 60 * 1000;
const now = 1000 * hour;

function fixture() {
  return P.prepare({
    food: {options: [{name: '饺子', image: 'photo'}, {name: '米线'}, {name: '米线'}], history: ['咖喱饭']},
    outfit: {options: [
      {name: '风衣', category: '外套', warmth: 3},
      {name: '衬衣', category: '上衣', warmth: 2}
    ]}
  });
}

test('migration keeps old draws, assigns stable unique IDs and never counts a draw as a choice', () => {
  const s = fixture();
  assert.deepEqual(s.food.history, ['咖喱饭']);
  assert.deepEqual(s.food.choices, []);
  assert.deepEqual(s.outfit.history, []);
  assert.equal(s.food.options[0].image, 'photo');
  const ids = [...s.food.options, ...s.outfit.options].map(x => x.id);
  assert.equal(new Set(ids).size, 5);
  assert.deepEqual(P.prepare(JSON.parse(JSON.stringify(s))), s);
});

test('prepare repairs missing arrays, duplicate IDs and bad confirmation records', () => {
  const a = {id: 'duplicate', name: '火锅'};
  const s = P.prepare({food: {options: [null, a, {...a}], choices: [
    null, {at: 'yesterday'}, {at: now, items: []}, {at: now, items: [{name: 'x'}]},
    {at: now, items: [{...a, image: 'x'}], feedback: 'cold'}
  ]}});
  assert.deepEqual(s.outfit, {options: [], history: [], choices: []});
  assert.equal(s.food.options.length, 2);
  assert.notEqual(s.food.options[0].id, s.food.options[1].id);
  assert.equal(s.food.choices.length, 1);
  assert.equal(s.food.choices[0].feedback, null);
  assert.deepEqual(s.food.choices[0].items, [a]);
});

test('confirmed snapshots keep names after edits and never duplicate photos', () => {
  const s = fixture();
  const dish = s.food.options[0];
  const record = P.confirm(s, 'food', [dish], NaN, now);
  dish.name = '水饺';
  s.food.options.shift();
  assert.deepEqual(record.items, [{id: dish.id, name: '饺子'}]);
  assert.equal(record.temp, null);
  assert.deepEqual(P.prepare(JSON.parse(JSON.stringify(s))).food.choices[0], record);
  assert.equal(P.confirm(s, 'outfit', [], 20), null);
});

test('a duplicate confirmation within five minutes preserves its rating', () => {
  const s = fixture();
  const items = s.outfit.options;
  const record = P.confirm(s, 'outfit', items, 0, now);
  assert.equal(record.temp, 0);
  assert.equal(P.rate(s, 'outfit', record.id, 'cold'), true);
  const repeat = P.confirm(s, 'outfit', [...items].reverse(), 1, now + 299999);
  assert.equal(repeat.id, record.id);
  assert.equal(repeat.feedback, 'cold');
  assert.equal(s.outfit.choices.length, 1);
  assert.notEqual(P.confirm(s, 'outfit', items, 1, now + 300000).id, record.id);
});

test('feedback can be edited and removed without accumulating votes', () => {
  const s = fixture();
  const {id} = P.confirm(s, 'outfit', s.outfit.options, 17, now);
  for (const [feedback, expected] of [['cold', 1], ['cold', 1], ['hot', -1], ['ok', 0], ['cold', 1], [null, 0]]) {
    assert.equal(P.rate(s, 'outfit', id, feedback), true);
    assert.equal(P.offset(s), expected);
  }
  assert.equal(P.rate(s, 'outfit', id, 'like'), false);
  assert.equal(P.rate(s, 'outfit', 'missing', 'cold'), false);
});

test('offset stays in bounds, responds to new feedback and persists across reloads', () => {
  const s = fixture();
  ['cold', 'cold', 'cold', 'hot', 'hot', 'hot', 'hot', 'hot'].forEach((rating, i) => {
    const {id} = P.confirm(s, 'outfit', s.outfit.options, 20, now + i * hour);
    P.rate(s, 'outfit', id, rating);
    assert.equal(P.offset(s), [1, 2, 2, 1, 0, -1, -2, -2][i]);
  });
  assert.equal(P.offset(P.prepare(JSON.parse(JSON.stringify(s)))), -2);
});

test('recent uses a rolling 72-hour window, contains only confirmed IDs and excludes future entries', () => {
  const s = fixture();
  const items = s.outfit.options;
  for (const age of [72, 71, 0, -1]) P.confirm(s, 'outfit', items, 18, now - age * hour);
  const ids = items.map(item => item.id);
  assert.deepEqual(P.recent(s, 'outfit', now), [ids, ids]);
  assert.deepEqual(P.recent(s, 'food', now), []);
  for (let i = 0; i < 32; i++) P.confirm(s, 'food', [s.food.options[0]], null, now + i * hour);
  assert.equal(s.food.choices.length, 30);
  assert.equal(s.food.choices[0].at, now + 31 * hour);
});

test('food picks respect the supplied pool, empty/single choices and the current result', () => {
  const state = fixture();
  const [a, b, c] = state.food.options;
  const pick = options => P.pickFood({state, options, current: {...b}, random: () => 0});
  assert.equal(pick([]), null);
  assert.equal(pick([b]), b);
  assert.equal(pick([b, c]), c);
  assert.equal(pick([b, a]), a);
});

test('food weighting respects the latest rating and independently downranks recent meals', () => {
  const state = fixture();
  const [a, b] = state.food.options;
  const pick = n => P.pickFood({state, options: [a, b], now, random: () => n});
  assert.equal(pick(0.6), b);
  const past = P.confirm(state, 'food', [a], null, now - 100 * hour);
  P.rate(state, 'food', past.id, 'like');
  assert.equal(pick(0.6), a);
  const next = P.confirm(state, 'food', [a], null, now - 80 * hour);
  P.rate(state, 'food', next.id, 'dislike');
  assert.equal(pick(0.4), b);
  P.rate(state, 'food', next.id, 'ok');
  assert.equal(pick(0.4), a);
  P.confirm(state, 'food', [a], null, now);
  assert.equal(pick(0.21), b);
  assert.equal(pick(0.19), a);
});
