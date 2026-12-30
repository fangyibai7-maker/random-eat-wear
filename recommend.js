'use strict';

/** Weather, comfort and variety are separate decisions, in that order. */
const Recommendations = (() => {
  const categories = ['外套', '上衣', '裤子/裙子', '鞋子', '包', '其他'];

  function range(temp, offset = 0) {
    if (!Number.isFinite(temp)) return null;
    const base = temp < 5 ? [16, 25] : temp < 15 ? [12, 18] : temp < 25 ? [8, 14] : [5, 10];
    return base.map(n => n + offset);
  }

  // Keep a weighted representative and the total weight of all equivalent choices.
  // Later categories can extend this state without enumerating every combination.
  function offer(states, key, entry, random) {
    const old = states.get(key);
    if (!old) { states.set(key, entry); return; }
    const weight = old.weight + entry.weight;
    if (random() * weight < entry.weight) states.set(key, {...entry, weight});
    else old.weight = weight;
  }

  function choose({options, temp, offset, suitable = () => true, history = [],
                   current, optimize = false, random = Math.random}, swapIndex) {
    const target = range(temp, offset);
    const original = new Map((current || []).map(item => [item.category, item]));
    const recent = new Map();
    for (const ids of history) for (const id of ids) recent.set(id, (recent.get(id) || 0) + 1);
    const fallback = [];
    const swapping = swapIndex !== undefined;
    const order = swapping ? current.map(item => item.category) : categories;
    const hasTop = (swapping ? current : options).some(item => item.category === '上衣');
    let states = new Map([[0, {items: [], total: 0, changes: 0, weight: 1}]]);

    for (const category of order) {
      const before = original.get(category);
      const fixed = swapping && category !== current[swapIndex].category;
      const group = fixed ? [before] : options.filter(item =>
        item.category === category && (!swapping || item.id !== before.id));
      const optional = !fixed && category === '外套' && hasTop && temp >= 25;
      if (!group.length && !optional) {
        if (swapping) return null;
        continue;
      }

      let pool = group.filter(suitable);
      // Never force a weather-inappropriate layer if we can simply leave it off.
      if (optional) pool.push(null);
      if (!pool.length) {
        pool = group;
        fallback.push(category);
      }

      // Group by warmth and whether this category changed. Omitting a jacket
      // gets roughly equal odds to wearing one, even in a large wardrobe.
      const pieces = new Map();
      for (const item of pool) {
        const total = item ? Number(item.warmth) : 0;
        const changes = Number(item?.id !== before?.id);
        const weight = item ? 1 / (1 + 2 * (recent.get(item.id) || 0)) : Math.max(1, pool.length - 1);
        offer(pieces, total + ':' + changes, {item, total, changes, weight}, random);
      }

      const next = new Map();
      for (const state of states.values()) {
        for (const piece of pieces.values()) {
          const total = state.total + piece.total;
          const changes = state.changes + piece.changes;
          const items = piece.item ? [...state.items, piece.item] : state.items;
          const weight = state.weight * piece.weight;
          offer(next, total + ':' + changes, {items, total, changes, weight}, random);
        }
      }
      states = next;
    }

    // Pick the nearest attainable total before considering edits or repeats.
    // Optimization preserves as much as possible. A normal redraw avoids an
    // exact repeat whenever another equally comfortable combination exists.
    const best = new Map();
    let minDistance = Infinity, minPenalty = Infinity;
    for (const state of states.values()) {
      const distance = target ? Math.max(0, target[0] - state.total, state.total - target[1]) : 0;
      const penalty = optimize && original.size ? state.changes : Number(state.changes === 0);
      if (distance < minDistance || (distance === minDistance && penalty < minPenalty)) {
        best.clear();
        minDistance = distance;
        minPenalty = penalty;
      }
      if (distance === minDistance && penalty === minPenalty) offer(best, 0, state, random);
    }
    const {items, total} = best.get(0);
    return {items, fallback, total, range: target, distance: minDistance};
  }

  return {
    range,
    outfit: request => choose(request),
    swap: request => request.current?.[request.index] ? choose(request, request.index) : null
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Recommendations;
