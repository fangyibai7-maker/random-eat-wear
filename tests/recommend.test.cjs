'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {range, outfit, swap} = require('../recommend.js');

const item = (id, category, warmth) => ({id, category, warmth});
const coat = item('coat', '外套', 3);
const tee = item('tee', '上衣', 1);
const shirt = item('shirt', '上衣', 2);
const jeans = item('jeans', '裤子/裙子', 3);
const boots = item('boots', '鞋子', 3);
const bag = item('bag', '包', 1);
const warmSet = [coat, shirt, jeans, boots, bag];

test('temperature boundaries and personalized comfort offsets', () => {
  assert.deepEqual(range(4.9), [16, 25]);
  assert.deepEqual(range(5), [12, 18]);
  assert.deepEqual(range(15, 2), [10, 16]);
  assert.deepEqual(range(24.9, -2), [6, 12]);
  assert.deepEqual(range(25), [5, 10]);
  for (const temp of [null, undefined, NaN, Infinity, '']) assert.equal(range(temp), null);
});

test('a warm day allows removing only the jacket, leaving other choices intact', () => {
  const current = Object.freeze([...warmSet]);
  const optimized = outfit({options: [...warmSet, tee], temp: 28, current, optimize: true});
  assert.deepEqual(optimized, {
    items: warmSet.slice(1), fallback: [], total: 9, range: [5, 10], distance: 0
  });
  assert.equal(current.length, 5);
  assert.deepEqual(outfit({options: warmSet, temp: 12, current: optimized.items, optimize: true}).items, warmSet);
});

test('weather is checked before warmth, relaxing only the unavoidable categories', () => {
  const safeShoes = item('safe', '鞋子', 1);
  const result = outfit({
    options: [...warmSet, safeShoes, tee], temp: -8,
    suitable: x => ![coat, boots, tee].includes(x)
  });
  assert.deepEqual(result.fallback, ['外套']);
  assert.deepEqual(result.items, [coat, shirt, jeans, safeShoes, bag]);
  assert.equal(result.total, 10);
  assert.equal(result.distance, 6);
  const warm = outfit({options: warmSet, temp: 30, suitable: x => x !== coat});
  assert.deepEqual(warm.fallback, []);
  assert.ok(!warm.items.includes(coat));
});

test('choose the closest total even when it takes more than one edit', () => {
  const thin = item('thin', '外套', 1);
  const current = [thin, tee];
  const options = [thin, ...current.slice(1), coat, shirt];
  const result = outfit({options, current, optimize: true, temp: 0});
  assert.deepEqual(result.items, [coat, shirt]);
  assert.equal(result.distance, 11);
  assert.deepEqual(outfit({options, temp: 12, current: result.items}).items, result.items);
});

test('a comfort preference changes the actual pick', () => {
  const options = [coat, tee, shirt, jeans];
  assert.deepEqual(outfit({temp: 20, options}).items, [coat, shirt, jeans]);
  const changed = outfit({temp: 20, options, offset: -1, current: [coat, shirt, jeans]});
  assert.deepEqual(changed.items, [coat, tee, jeans]);
  assert.equal(changed.distance, 0);
});

test('redraw avoids the current outfit by id, even for equally warm pieces', () => {
  const twin = {...shirt, id: 'twin'};
  for (const random of [() => 0, () => 0.9999]) {
    const opts = {options: [...warmSet, twin], current: warmSet, temp: 20, random};
    assert.equal(outfit(opts).items[1], twin);
    assert.deepEqual(outfit({...opts, optimize: true}).items, warmSet);
  }
});

test('recently worn pieces have lower odds, with no effect on eligibility', () => {
  const identical = {...tee, id: 'second'};
  const opts = {options: [tee, identical], history: [[tee.id]]};
  // Deterministic stratified sample: one recent wear reduces weight to 1/3.
  const picks = Array.from({length: 100}, (_, i) =>
    outfit({...opts, random: () => (i + 0.5) / 100}).items[0]);
  assert.equal(picks.filter(x => x === tee).length, 25);
  assert.deepEqual(outfit({...opts, options: [tee]}).items, [tee]);
});

test('swap locks every other category, reports weather fallbacks and handles no alternatives', () => {
  const sandals = item('sandals', '鞋子', 1);
  const request = {options: [...warmSet, sandals], current: warmSet, temp: 28};
  const one = swap({...request, index: 3, suitable: x => x !== sandals});
  assert.deepEqual(one.items, [coat, shirt, jeans, sandals, bag]);
  assert.deepEqual(one.fallback, ['鞋子']);
  assert.equal(one.distance, 0);
  assert.equal(swap({...request, index: 1}), null);
  assert.equal(swap({...request, index: 6}), null);
  assert.deepEqual(swap({...request, index: 0}).items, warmSet.slice(1));
  assert.equal(swap({...request, index: 0, temp: 10}), null);
});

test('unknown temperature, empty wardrobe and jacket-only wardrobes are safe', () => {
  const result = outfit({options: warmSet, temp: null});
  assert.equal(result.range, null);
  assert.equal(result.distance, 0);
  assert.deepEqual(result.items, warmSet);
  assert.deepEqual(outfit({options: []}).items, []);
  assert.deepEqual(outfit({options: [coat], temp: 41}).items, [coat]);
  assert.equal(swap({options: [coat], current: [coat], index: 0, temp: 41}), null);
});

test('large wardrobe, 1,000 pieces per category without Cartesian enumeration', () => {
  const options = [...warmSet, item('other', '其他', 2)].flatMap(({category}) =>
    Array.from({length: 1000}, (_, i) => item(category + i, category, i % 5 + 1)));
  const result = outfit({options, temp: -5});
  assert.equal(result.distance, 0);
  assert.equal(new Set(result.items.map(x => x.category)).size, 6);
});
