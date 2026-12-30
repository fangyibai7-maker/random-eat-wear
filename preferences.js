'use strict';

// Keep confirmed choices separate from draw history. Derive preferences from editable
// feedback, so changing a rating never adds a second vote.
const Preferences = (() => {
  const LIMIT = 30;
  const REPEAT_WINDOW = 72 * 60 * 60 * 1000;
  const DOUBLE_TAP_WINDOW = 5 * 60 * 1000;
  const ratings = {food: ['like', 'ok', 'dislike'], outfit: ['cold', 'ok', 'hot']};
  const text = value => typeof value === 'string' && value.trim() !== '';
  let sequence = 0;

  function id() {
    // randomUUID may be unavailable on non-HTTPS origins.
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
    return [Date.now(), sequence++, Math.random()].map(n => n.toString(36)).join('-');
  }

  // Keep a compact snapshot so deleting an item does not erase a past decision.
  function snapshot(items, type) {
    if (!Array.isArray(items) || !items.length || (type === 'food' && items.length !== 1)) return null;
    if (!items.every(item => text(item?.id) && text(item.name))) return null;
    return items.map(({id, name, category, warmth}) => type === 'food'
      ? {id, name}
      : {id, name, category, warmth});
  }

  function prepare(state) {
    const used = new Set();
    function unique(value) {
      const key = text(value) && !used.has(value) ? value : id();
      used.add(key);
      return key;
    }

    for (const type of ['food', 'outfit']) {
      const data = state[type] || {};
      const options = Array.isArray(data.options) ? data.options.filter(item => text(item?.name)) : [];
      for (const item of options) item.id = unique(item.id);
      const history = Array.isArray(data.history) ? data.history.filter(text).slice(0, 5) : [];
      const choices = [];
      for (const entry of Array.isArray(data.choices) ? data.choices : []) {
        if (!Number.isFinite(entry?.at) || entry.at < 0) continue;
        const items = snapshot(entry.items, type);
        if (!items) continue;
        choices.push({
          id: unique(entry.id), at: entry.at, items,
          temp: Number.isFinite(entry.temp) ? entry.temp : null,
          feedback: ratings[type].includes(entry.feedback) ? entry.feedback : null
        });
        if (choices.length === LIMIT) break;
      }
      state[type] = {...data, options, history, choices};
    }
    return state;
  }

  function confirm(state, type, items, temp, now = Date.now()) {
    const saved = snapshot(items, type);
    if (!saved || !Number.isFinite(now)) return null;
    const choices = state[type].choices;
    const last = choices[0];
    if (last && now >= last.at && now - last.at < DOUBLE_TAP_WINDOW &&
        last.items.length === saved.length && saved.every(item => last.items.some(old => old.id === item.id))) {
      return last;
    }
    const choice = {id: id(), at: now, items: saved, temp: Number.isFinite(temp) ? temp : null, feedback: null};
    choices.unshift(choice);
    if (choices.length > LIMIT) choices.length = LIMIT;
    return choice;
  }

  function rate(state, type, choiceId, feedback) {
    if (feedback !== null && !ratings[type].includes(feedback)) return false;
    const choice = state[type].choices.find(entry => entry.id === choiceId);
    if (!choice) return false;
    choice.feedback = feedback;
    return true;
  }

  function offset(state) {
    return state.outfit.choices.reduceRight((value, {feedback}) => {
      const step = feedback === 'cold' ? 1 : feedback === 'hot' ? -1 : 0;
      return Math.max(-2, Math.min(2, value + step));
    }, 0);
  }

  function recent(state, type, now = Date.now()) {
    return state[type].choices
      .filter(({at}) => at <= now && now - at < REPEAT_WINDOW)
      .map(entry => entry.items.map(item => item.id));
  }

  function pickFood({state, options, current, now = Date.now(), random = Math.random}) {
    if (options.length < 2) return options[0] || null;
    const pool = options.filter(item => item.id !== current?.id);
    const seen = new Set(recent(state, 'food', now).flat());
    const latest = new Map();
    for (const {items, feedback} of state.food.choices) {
      if (feedback && !latest.has(items[0].id)) latest.set(items[0].id, feedback);
    }
    const weights = pool.map(item => {
      const rating = latest.get(item.id);
      const preference = rating === 'like' ? 2 : rating === 'dislike' ? 0.5 : 1;
      return preference * (seen.has(item.id) ? 0.25 : 1);
    });
    let draw = random() * weights.reduce((sum, weight) => sum + weight, 0);
    for (let i = 0; i < pool.length; i++) {
      draw -= weights[i];
      if (draw < 0) return pool[i];
    }
    return pool[pool.length - 1];
  }

  return {id, prepare, confirm, rate, offset, recent, pickFood};
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Preferences;
