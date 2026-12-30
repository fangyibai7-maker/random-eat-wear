// random-eat-wear v4.0.0
'use strict';

/** Default data and application state. */
const categories = ['外套', '上衣', '裤子/裙子', '鞋子', '包', '其他'];
const foodDefaults = ['中餐', '日料', '拉面', '火锅', '轻食', '饺子', '烤肉', '麻辣烫', '披萨', '粤菜', '米线', '咖喱饭'];
const outfitDefaults = [
  ['深蓝外套','外套',4], ['米白衬衫','上衣',2], ['复古牛仔裤','裤子/裙子',3], ['大黄靴','鞋子',4], ['白色双肩包','包',1],
  ['灰色卫衣','外套',3], ['白色T恤','上衣',1], ['黑色直筒裤','裤子/裙子',3], ['帆布鞋','鞋子',2], ['帆布包','包',1],
  ['卡其风衣','外套',3], ['条纹衫','上衣',2], ['深蓝牛仔裤','裤子/裙子',3], ['乐福鞋','鞋子',2], ['棕色单肩包','包',1],
  ['奶油色针织衫','上衣',4], ['格纹半身裙','裤子/裙子',2], ['短靴','鞋子',3], ['小斜挎包','包',1],
  ['黑色西装外套','外套',3], ['阔腿裤','裤子/裙子',2], ['小白鞋','鞋子',2], ['托特包','包',1]
];
const key = 'random-eat-wear-v2', oldKey = 'random-eat-wear-v1';
const STORAGE_PROBE_KEY = '__random-eat-wear-probe__';
const WEATHER_LIMITS = {rain: 1, rainProbability: 60, wind: 30, humid: 80, dry: 40, uv: 6, hot: 30, max: 35, cold: 5, min: 0};
const IMAGE_MAX_BYTES = 350 * 1024, IMAGE_PRIMARY = [480, 0.65], IMAGE_FALLBACK = [320, 0.5];

/** Storage availability, migration, and persistence. */
let storageAvailable = true;
try { localStorage.setItem(STORAGE_PROBE_KEY, '1'); localStorage.removeItem(STORAGE_PROBE_KEY); }
catch (error) {
  // A full store may still contain a wardrobe we can read and shrink.
  storageAvailable = error.name === 'QuotaExceededError';
}
const foodWeather = name => ({cold: /日料|轻食|冰/.test(name), hot: /火锅|烤肉|麻辣烫|披萨|咖喱/.test(name)});
const clothingWeather = (name, category) => ({rainSafe: !/白鞋|帆布|卡其风衣/.test(name), waterproof: /大黄靴/.test(name), slipResistant: /大黄靴/.test(name), lightDirty: /白鞋|卡其风衣|白色双肩包/.test(name)});
const foodItems = () => foodDefaults.map(name => ({name, image: '', weather: foodWeather(name)}));
const clothesItems = () => outfitDefaults.map(([name, category, warmth]) => ({name, category, warmth, weather: clothingWeather(name, category)}));
const freshState = () => ({food: {options: foodItems(), history: []}, outfit: {options: clothesItems(), history: []}});
function classify(name) {
  if (/包/.test(name)) return '包';
  if (/鞋|靴/.test(name)) return '鞋子';
  if (/裤|裙/.test(name)) return '裤子/裙子';
  if (/外套|风衣|夹克|大衣|卫衣|西装/.test(name)) return '外套';
  if (/衫|恤|上衣|毛衣|针织/.test(name)) return '上衣';
  return '其他';
}
function migrate(old) {
  const next = freshState();
  if (old.food && Array.isArray(old.food.options)) next.food.options = old.food.options.filter(x => typeof x === 'string').map(name => ({name, image: ''}));
  if (old.outfit && Array.isArray(old.outfit.options)) {
    const seen = new Set(); next.outfit.options = [];
    old.outfit.options.filter(x => typeof x === 'string').forEach(s => s.split(' + ').forEach(part => {
      const name = part.trim(); if (!name || seen.has(name)) return; seen.add(name);
      const preset = outfitDefaults.find(item => item[0] === name);
      next.outfit.options.push({name, category: preset ? preset[1] : classify(name), warmth: preset ? preset[2] : 3});
    }));
  }
  for (const t of ['food', 'outfit']) if (old[t] && Array.isArray(old[t].history)) next[t].history = old[t].history.filter(x => typeof x === 'string').slice(0, 5);
  return next;
}
let state = freshState(), storageError = '';
try {
  if (!storageAvailable) throw new Error('storage unavailable');
  const saved = localStorage.getItem(key), old = localStorage.getItem(oldKey);
  if (saved) {
    const parsed = JSON.parse(saved);
    if (!parsed.food || !parsed.outfit || !Array.isArray(parsed.food.options) || !Array.isArray(parsed.outfit.options) || !Array.isArray(parsed.food.history) || !Array.isArray(parsed.outfit.history)) throw new Error('invalid data');
    state = parsed;
  } else if (old) {
    state = migrate(JSON.parse(old));
    try { localStorage.setItem(key, JSON.stringify(state)); } catch (_) { storageError = '存储已满或不可用，迁移结果尚未保存；原数据仍保留。'; }
  }
} catch (_) {
  if (!storageAvailable) storageError = '本环境无法保存，改动仅在本次打开内有效。';
  else {
    storageAvailable = false;
    storageError = '无法读取原数据，本次仅临时使用默认清单，不会覆盖原数据。';
  }
}
Preferences.prepare(state);
state.outfit.options = state.outfit.options.filter(item => categories.includes(item.category));
for (const item of state.outfit.options) {
  if (![1, 2, 3, 4, 5].includes(item.warmth)) item.warmth = 3;
}
for (const item of state.food.options) item.weather = {...foodWeather(item.name), ...item.weather};
for (const item of state.outfit.options) item.weather = {...clothingWeather(item.name, item.category), ...item.weather};
const $ = id => document.getElementById(id);
let type = 'food', weather = null, temperature = null, rolling = false, managing = false;
let editing = null, locationRequest = 0;
const selection = {food: [], outfit: []};
const confirmed = {food: null, outfit: null};
const labels = {
  outfit: {cold: '有点冷', ok: '刚刚好', hot: '有点热'},
  food: {like: '喜欢', ok: '一般', dislike: '不喜欢'}
};
const foodIcons = ['🍚','🍣','🍜','🍲','🥗','🥟','🍖','🥘','🍕','🥢','🍜','🍛'];
const clothesIcons = ['🧥','👕','👖','👟','👜','🧣'];

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', '#' + name);
  svg.setAttribute('aria-hidden', 'true');
  svg.append(use);
  return svg;
}
function button(label, className, onClick) {
  const node = el('button', className, label);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}
function notice(message) {
  $('notice').textContent = message;
}
function offerUndo(name, restore) {
  const undo = button('撤销', 'plain', () => {
    if (!restore()) return;
    notice('');
    render();
  });
  $('notice').replaceChildren('已删除 ' + name + ' · ', undo);
  undo.focus();
}
function warnStorage(message) {
  $('storage-warning').hidden = !message;
  $('storage-warning').textContent = message;
}
function save(next, message) {
  if (storageAvailable) {
    try { localStorage.setItem(key, JSON.stringify(next)); }
    catch (_) {
      warnStorage(message || '未能保存，浏览器存储空间可能已满。请先删除不需要的照片。');
      return false;
    }
    warnStorage('');
  }
  state = next;
  return true;
}
function update(change, message) {
  const next = JSON.parse(JSON.stringify(state));
  change(next);
  return save(next, message);
}
function imageElement(src, alt) {
  const img = document.createElement('img');
  img.src = src;
  img.alt = alt;
  return img;
}
/** Interpret available weather observations and provide advice. */
function flags(w) {
  if (!w) return {};
  const known = value => typeof value === 'number' && Number.isFinite(value);
  return {
    rain: w.condition === 'rain' || w.precipitation >= WEATHER_LIMITS.rain || w.rainProbability >= WEATHER_LIMITS.rainProbability,
    snow: w.condition === 'snow' || w.snowfall > 0,
    wind: w.condition === 'wind' || w.wind >= WEATHER_LIMITS.wind,
    humid: known(w.humidity) && w.humidity >= WEATHER_LIMITS.humid,
    dry: known(w.humidity) && w.humidity <= WEATHER_LIMITS.dry,
    uv: w.uv >= WEATHER_LIMITS.uv,
    hot: w.temperature >= WEATHER_LIMITS.hot || w.max >= WEATHER_LIMITS.max,
    cold: w.temperature <= WEATHER_LIMITS.cold || known(w.min) && w.min <= WEATHER_LIMITS.min
  };
}
function suitable(item, kind) {
  const f = flags(weather), a = item.weather;
  if (kind === 'food') return !(f.cold && a.cold || f.hot && a.hot);
  if (f.rain && (!a.rainSafe || a.lightDirty)) return false;
  if (f.snow && item.category === '鞋子' && (!a.waterproof || !a.slipResistant)) return false;
  if (f.snow && item.category === '外套' && !a.waterproof) return false;
  if ((f.wind || f.uv) && item.category === '外套' && item.warmth < 2) return false;
  if (f.humid && item.category === '上衣' && item.warmth >= 5) return false;
  if (f.hot && item.warmth >= 4) return false;
  return !(f.cold && item.category !== '包' && item.warmth === 1);
}
function advice() {
  if (!weather) return ['请先获取或手动设置天气。'];
  const f = flags(weather), a = [];
  if (f.rain) a.push('今天有雨，记得带伞。');
  if (f.snow) a.push('下雪路滑，注意防滑防湿。');
  if (f.uv) a.push('紫外线较强，出门记得涂抹防晒霜。');
  if (f.wind && f.dry) a.push('风大干燥，注意补水保湿。'); else if (f.wind) a.push('今天风大，注意防风。');
  if (f.hot) a.push('天气炎热，注意补水避暑。');
  if (f.cold) a.push('天气寒冷，注意保暖。');
  if (f.humid) a.push('湿度较高，注意透气。');
  return a;
}
// The weather can change after a draw. Keep the actual selection until the user
// approves the suggested edits. The same engine handles draws, swaps and repairs.
function outfitRequest() {
  return {
    options: state.outfit.options, current: selection.outfit,
    history: Preferences.recent(state, 'outfit'),
    suitable: item => suitable(item, 'outfit'),
    temp: temperature, offset: Preferences.offset(state)
  };
}
function selectItems(items) {
  selection[type] = items;
  confirmed[type] = null;
}
function swap(index) {
  const next = Recommendations.swap({...outfitRequest(), index});
  if (!next) return notice('这一类暂时没有其他单品。');
  const old = selection.outfit[index];
  const replacement = next.items.find(item => item.category === old.category);
  selectItems(next.items);
  renderResult();
  notice(replacement ? old.name + ' 已换成 ' + replacement.name : '已去掉' + old.name);
  const controls = $('result-details').querySelectorAll('.swap');
  (controls[index] || controls[0] || $('draw-button')).focus({preventScroll: true});
}
function describeEdits(before, after) {
  const changes = [];
  for (const category of categories) {
    const a = before.find(x => x.category === category);
    const b = after.find(x => x.category === category);
    if (a?.id === b?.id) continue;
    changes.push(!a ? '加上' + b.name : !b ? '去掉' + a.name : a.name + ' → ' + b.name);
  }
  return changes.join('，');
}
function comfort(details) {
  const items = selection.outfit;
  const total = items.reduce((sum, item) => sum + item.warmth, 0);
  const offset = Preferences.offset(state);
  const range = Recommendations.range(temperature, offset);
  const outside = items.filter(item => !suitable(item, 'outfit'));
  const gap = range ? Math.max(range[0] - total, total - range[1], 0) : 0;
  const assessment = el('div', gap || outside.length ? 'assessment caution' : 'assessment');
  const desc = range ? '建议 ' + range.join('–') + ' 分' : '设置气温后可判断是否合适';
  const verdict = !gap ? (range ? '保暖合适' : '保暖系数') : total < range[0] ? '可能偏冷' : '可能偏热';
  assessment.append(el('strong', '', verdict + ' · ' + total + ' 分'), el('span', '', desc));
  details.append(assessment);
  if (range && offset) {
    details.append(el('p', 'hint', '已根据体感反馈，将建议范围' + (offset > 0 ? '上' : '下') + '调 ' + Math.abs(offset) + ' 分。'));
  }
  if (outside.length) details.append(el('p', 'caution-text', outside.map(x => x.name).join('、') + '可能不适合当前天气。'));
  if (!gap && !outside.length) return;
  const best = Recommendations.outfit({...outfitRequest(), optimize: true});
  const edits = describeEdits(items, best.items);
  if (!edits) {
    details.append(el('p', 'hint', '这是当前衣柜里最接近的组合。' +
      (gap ? '距离建议范围还差 ' + gap + ' 分。' : '') +
      (best.fallback.length ? best.fallback.join('、') + '没有符合天气的单品，已放宽条件。' : '')));
    return;
  }
  const proposal = el('div', 'proposal');
  const plan = el('p', '', edits);
  plan.append(el('strong', 'score-change', '保暖分 ' + total + ' → ' + best.total));
  proposal.append(plan,
    button('一键优化', 'tint', () => {
      selectItems(best.items);
      renderResult();
      notice('已优化 · ' + edits);
    }));
  details.append(proposal);
}
function renderResult() {
  if (rolling) return;
  const food = type === 'food', items = selection[type], hasResult = !!items.length;
  const choice = state[type].choices.find(x => x.id === confirmed[type]);
  const hero = $('hero'), details = $('result-details');
  const customPhoto = food && items[0]?.image;
  const dishIndex = food && hasResult ? foodDefaults.indexOf(items[0].name) : -1;
  const useDish = food && hasResult && !customPhoto && dishIndex !== 2;
  hero.hidden = (!food && hasResult) || useDish;
  $('dish').toggleAttribute('hidden', !useDish);
  if (useDish) $('dish').querySelector('use').setAttribute('href', '#meal-' + (dishIndex < 0 ? 'custom' : dishIndex));
  hero.src = customPhoto || (food ? 'assets/noodles.svg' : 'assets/outfit.svg');
  hero.classList.toggle('photo', !!customPhoto);
  $('result').textContent = hasResult ? (food ? items[0].name : '今天的搭配') : (food ? '下一顿吃什么？' : '今天穿什么？');
  $('result-sub').textContent = hasResult ? '' : (food
    ? '按天气和口味挑选，最近吃过的少推荐。'
    : '按天气搭一整套，越穿越懂你的冷暖。');
  details.replaceChildren();
  if (hasResult && !food) {
    items.forEach((item, index) => {
      const row = el('div', 'result-item');
      const control = button('换一件', 'plain swap', () => swap(index));
      control.setAttribute('aria-label', '换一件' + item.category + '，当前为' + item.name);
      row.append(el('span', 'category', item.category === '裤子/裙子' ? '下装' : item.category), el('span', 'name', item.name),
        el('span', 'score', item.warmth + ' 分'), control);
      details.append(row);
    });
    comfort(details);
  } else if (hasResult) {
    const rating = state.food.choices.find(record => record.items[0].id === items[0].id && record.feedback)?.feedback;
    if (!suitable(items[0], 'food')) {
      const available = state.food.options.some(option => suitable(option, 'food'));
      details.append(el('p', 'caution-text', available ? '这道菜可能不适合当前天气，可以换一道试试。' : '没有符合天气的菜品，已放宽筛选条件。'));
    } else {
      const reasons = [];
      if (rating === 'like') reasons.push('你喜欢的口味');
      const recent = Preferences.recent(state, 'food');
      if (recent.length && !recent.flat().includes(items[0].id)) {
        reasons.push('近三天没选过');
      }
      $('result-sub').textContent = reasons.join(' · ') || (choice ? '已记入最近的选择' : '今天就吃这个吗？');
    }
  }
  if (hasResult && weather && !food) {
    const tips = advice();
    if (tips.length) details.append(el('p', 'advice', tips.join(' ')));
  }
  const confirmButton = $('confirm-choice');
  confirmButton.hidden = !hasResult || !!choice;
  confirmButton.replaceChildren(icon('check'), food ? '就吃这个' : '就穿这套');
  $('draw-button').disabled = !state[type].options.length;
  $('draw-button').className = hasResult && !choice ? 'tint' : 'primary';
  $('draw-button').querySelector('span').textContent = hasResult ? (food ? '换一个' : '换一套') : (food ? '帮我选一个' : '帮我搭一套');
  $('feedback').replaceChildren();
  if (choice) $('feedback').append(ratingPanel(type, choice));
}

function draw() {
  if (rolling || !state[type].options.length) return;
  const food = type === 'food';
  const options = state[type].options;
  const pool = food ? options.filter(item => suitable(item, type)) : [];
  const next = food
    ? [Preferences.pickFood({state, options: pool.length ? pool : options, current: selection.food[0]})]
    : Recommendations.outfit(outfitRequest()).items;
  notice('');
  function finish() {
    rolling = false;
    const previous = selection[type];
    if (next.length === previous.length && next.every((x, i) => x.id === previous[i].id)) {
      notice(food ? '当前条件下只有这一道可选。' : '当前条件下，这套最接近建议的保暖范围。');
    } else selectItems(next);
    update(copy => {
      const history = copy[type].history;
      history.unshift(next.map(item => item.name).join(' + '));
      history.length = Math.min(history.length, 5);
    }, '本次抽取未保存，请检查浏览器存储空间。');
    $('main-panel').inert = false;
    $('main-panel').removeAttribute('aria-busy');
    $('result').classList.remove('rolling');
    renderResult();
    renderHistory();
    if (document.activeElement === document.body) {
      ($('confirm-choice').hidden ? $('draw-button') : $('confirm-choice')).focus({preventScroll: true});
    }
  }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
  rolling = true;
  $('main-panel').inert = true;
  $('main-panel').setAttribute('aria-busy', 'true');
  $('result').classList.add('rolling');
  $('result-sub').textContent = '';
  $('feedback').replaceChildren();
  const timer = setInterval(() => {
    $('result').textContent = options[Math.floor(Math.random() * options.length)].name;
  }, 90);
  setTimeout(() => { clearInterval(timer); finish(); }, 600);
}
$('draw-button').addEventListener('click', draw);
$('confirm-choice').addEventListener('click', () => {
  if (rolling || !selection[type].length) return;
  let saved;
  if (update(copy => { saved = Preferences.confirm(copy, type, selection[type], temperature); })) {
    confirmed[type] = saved.id;
    notice('');
    renderResult();
    renderHistory();
    $('feedback').querySelector('button')?.focus({preventScroll: true});
  }
});

// Feedback belongs to a confirmed snapshot, never to a preview or a rolling draw.
function dateLabel(at) {
  const date = new Date(at);
  const day = date.toDateString() === new Date().toDateString() ? '今天' :
    date.toLocaleDateString('zh-CN', {month: 'numeric', day: 'numeric'});
  return day + ' ' + date.toLocaleTimeString('zh-CN', {hour: '2-digit', minute: '2-digit', hour12: false});
}
function preferenceText() {
  const step = Preferences.offset(state);
  return step ? '保暖建议已' + (step > 0 ? '上调 ' : '下调 ') + Math.abs(step) + ' 分' : '按默认保暖范围推荐';
}
function ratingPanel(kind, entry, expanded = false) {
  const panel = el('div', 'rating');
  const prompt = kind === 'food' ? '这顿吃得怎么样？' : '这套穿着怎么样？';
  const title = el('div', 'rating-title');
  title.append(el('strong', '', prompt), el('span', 'hint', entry.feedback ? '再点一次撤回' : '也可以稍后评价'));
  const row = el('div', 'rating-row');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', prompt);
  for (const [value, label] of Object.entries(labels[kind])) {
    const control = button(label, 'rate', () => {
      const feedback = entry.feedback === value ? null : value;
      const dialog = control.closest('dialog');
      if (!update(copy => Preferences.rate(copy, kind, entry.id, feedback))) {
        if (dialog) dialog.close();
        return;
      }
      renderHistory();
      renderResult();
      if (dialog) showRecords(entry.id);
      const parent = dialog || $('feedback');
      parent.querySelector('[data-rating="' + value + '"]')?.focus({preventScroll: true});
    });
    control.dataset.rating = value;
    control.setAttribute('aria-pressed', String(entry.feedback === value));
    row.append(control);
  }
  panel.append(title, row);
  if (entry.feedback && (kind === 'food' || expanded || !Number.isFinite(temperature))) {
    const foodNote = {like: '以后更常推荐这道菜', ok: '按正常频率推荐这道菜', dislike: '以后少推荐这道菜'};
    panel.append(el('p', 'hint', kind === 'food' ? foodNote[entry.feedback] : preferenceText()));
  }
  return panel;
}
function choiceName(entry) {
  return entry.items.map(item => item.name).join(' · ');
}
function choiceRow(entry) {
  const row = button('', 'choice', () => showRecords(entry.id));
  const info = el('span', 'choice-info');
  info.append(el('span', 'hint', dateLabel(entry.at) + (entry.temp == null ? '' : ' · ' + entry.temp + '°C')),
    el('span', 'name', choiceName(entry)));
  row.append(info, el('span', 'tag', labels[type][entry.feedback] || '去评价'));
  return row;
}
function renderHistory() {
  const {choices, history} = state[type];
  if (type === 'outfit') $('evening').hidden = true;
  $('choices').replaceChildren(...choices.slice(0, 3).map(choiceRow));
  $('all-choices').hidden = choices.length <= 3;
  if (!choices.length) {
    const hint = type === 'food' ? '就吃这个' : '就穿这套';
    $('choices').append(el('p', 'empty', '选好后点「' + hint + '」，就能在这里回顾和评价。'));
  }
  $('draw-history').hidden = !history.length;
  $('history-list').replaceChildren(...history.map(item => el('li', '', item)));
}
function showRecords(id = null) {
  const dialog = $('records-dialog'), content = $('records');
  const choices = state[type].choices;
  const entry = choices.find(choice => choice.id === id);
  content.replaceChildren();
  $('records-title').textContent = entry ? '选择详情' : '最近的选择';
  if (!entry) {
    content.append(...choices.map(choiceRow));
  } else {
    content.append(el('p', 'hint', dateLabel(entry.at) + (entry.temp != null ? ' · ' + entry.temp + '°C' : '')),
      el('p', 'record-title', choiceName(entry)), ratingPanel(type, entry, true));
    const pieces = entry.items.map(old => state[type].options.find(x => x.id === old.id));
    if (type === 'outfit' && pieces.every(Boolean) && new Set(pieces.map(x => x.category)).size === pieces.length) {
      content.append(button('按今天的天气试穿', 'tint wide', () => {
        dialog.close();
        selectItems(pieces);
        notice('已载入这套搭配，确认后才会记录。');
        renderResult();
        $('result').scrollIntoView({block: 'center'});
      }));
    }
    content.append(button('删除这条选择', 'danger wide', () => {
      if (!window.confirm('删除这条记录和对应的评价？')) return;
      const index = choices.indexOf(entry);
      const wasConfirmed = confirmed[type] === id;
      const deleted = update(copy => copy[type].choices.splice(index, 1));
      dialog.close();
      if (!deleted) return;
      if (wasConfirmed) confirmed[type] = null;
      renderResult();
      renderHistory();
      offerUndo(choiceName(entry), () => {
        if (!update(copy => copy[type].choices.splice(index, 0, entry))) return false;
        if (wasConfirmed) confirmed[type] = id;
        return true;
      });
    }));
  }
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}
$('all-choices').addEventListener('click', () => showRecords());

// A local, once-a-day check-in when the page is opened or revisited in the
// evening. No system notification or background worker is required.
let promptedOn;
function eveningCheckIn() {
  if (document.hidden || rolling) return;
  const now = new Date();
  const today = now.toDateString();
  const pending = state.outfit.choices.find(x => new Date(x.at).toDateString() === today);
  if (now.getHours() < 18 || !pending || pending.feedback || promptedOn === today) return;
  if (type === 'outfit' && confirmed.outfit === pending.id) return;
  promptedOn = today;
  try {
    if (localStorage.getItem(key + '-check-in') === today) return;
    localStorage.setItem(key + '-check-in', today);
  } catch (_) { /* A per-session prompt is sufficient when storage is disabled. */ }
  $('evening').dataset.id = pending.id;
  $('evening').hidden = false;
}
$('skip').addEventListener('click', () => { $('evening').hidden = true; });
$('evening').querySelector('.evening-link').addEventListener('click', () => {
  if (rolling) return;
  $('evening').hidden = true;
  if (type !== 'outfit') $('tab-outfit').click();
  showRecords($('evening').dataset.id);
});
document.addEventListener('visibilitychange', eveningCheckIn);
$('preferences').addEventListener('click', () => {
  if (rolling) return;
  $('records-title').textContent = '我的偏好';
  const records = $('records');
  const dishes = new Map();
  for (const choice of state.food.choices) {
    const item = choice.items[0];
    if (choice.feedback && !dishes.has(item.id)) dishes.set(item.id, {name: item.name, rating: choice.feedback});
  }
  const meals = rating => [...dishes.values()].filter(x => x.rating === rating).map(x => x.name).join('、') || '暂无';
  const count = state.outfit.choices.filter(choice => choice.feedback).length;
  records.replaceChildren(
    el('h3', '', '穿搭体感'), el('p', '', preferenceText()),
    el('p', 'hint', '已记录 ' + count + ' 次体感。每次偏冷加 1 分，偏热减 1 分，最多上下调整 2 分。'),
    el('h3', '', '饮食口味'), el('p', '', '喜欢 · ' + meals('like')), el('p', '', '少推荐 · ' + meals('dislike')),
    el('h3', '', '减少重复'), el('p', 'hint', '近 72 小时确认过的菜品和单品会降低推荐频率。单纯重抽不影响偏好。'),
    el('p', 'hint', '数据只保存在本机。每类保留最近 30 条选择，点记录可补评或撤回。')
  );
  const reset = button('清除所有评价', 'danger wide', () => {
    if (!window.confirm('将清除饮食和穿搭评价，保留清单和选择记录。确定继续？')) return;
    update(copy => {
      for (const kind of ['food','outfit']) copy[kind].choices.forEach(x => { x.feedback = null; });
    });
    $('records-dialog').close();
    renderHistory();
    renderResult();
  });
  reset.disabled = !count && !dishes.size;
  records.append(reset);
  $('records-dialog').showModal();
});
document.querySelectorAll('[data-close]').forEach(control => {
  control.type = 'button';
  control.addEventListener('click', () => control.closest('dialog').close());
});

// Collection editing. Stable IDs let duplicate names and photo uploads coexist.
function syncSelection() {
  const items = selection[type].map(item => state[type].options.find(x => x.id === item.id));
  if (items.includes(undefined) || (type === 'outfit' && new Set(items.map(x => x.category)).size !== items.length)) {
    selectItems([]);
  } else selection[type] = items;
}
function deleteOption(index) {
  const [item] = state[type].options.splice(index, 1);
  const previousSelection = selection[type], previousChoice = confirmed[type];
  syncSelection();
  save(state, '已在本页删除，但保存失败，刷新后可能恢复。');
  render();
  offerUndo(item.name, () => {
    if (!update(copy => copy[type].options.splice(index, 0, item))) return false;
    selection[type] = previousSelection;
    confirmed[type] = previousChoice;
    syncSelection();
    return true;
  });
}
function optionRow(item, index) {
  const li = el('li', 'swipe-row'), content = el('div', 'swipe-content');
  const food = type === 'food';
  const pictogram = food ? foodIcons[foodDefaults.indexOf(item.name)] || '🍽️' : clothesIcons[categories.indexOf(item.category)];
  const thumbnail = food && item.image ? imageElement(item.image, '') : el('span', '', pictogram);
  thumbnail.className = 'thumbnail';
  thumbnail.setAttribute('aria-hidden', 'true');
  content.append(thumbnail, el('span', 'name', item.name));
  if (managing) {
    content.append(button('编辑', 'plain', () => openEditor(item)),
      button('删除', 'danger', () => deleteOption(index)));
    li.append(content);
    return li;
  }
  li.tabIndex = 0;
  if (food) {
    const label = el('label', 'image-upload');
    const input = el('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.setAttribute('aria-label', '为' + item.name + (item.image ? '换图' : '配图'));
    input.addEventListener('change', () => { if (input.files[0]) uploadImage(input.files[0], item.id); });
    label.append(icon('photo'), item.image ? '换图' : '配图', input);
    content.append(label);
    if (item.image) content.append(button('删图', 'danger', () => setPhoto(item.id, '')));
  } else {
    const label = el('label', 'warmth-label', '保暖');
    const select = el('select');
    select.setAttribute('aria-label', item.name + '的保暖系数');
    for (let n = 1; n <= 5; n++) select.add(new Option(n, n));
    select.value = item.warmth;
    select.addEventListener('change', () => {
      if (update(copy => { copy.outfit.options[index].warmth = Number(select.value); })) {
        item.warmth = Number(select.value);
        syncSelection();
        renderResult();
      } else select.value = item.warmth;
    });
    label.append(select);
    content.append(label);
  }
  const del = document.createElement('button'); del.className = 'delete-button'; del.type = 'button'; del.textContent = '删除'; del.tabIndex = -1; del.setAttribute('aria-label', `删除 ${item.name}`);
  // Guard against duplicate touch, pointer, and click events.
  let deleteDone = false;
  const doDelete = () => {
    if (deleteDone) return;
    deleteDone = true;
    deleteOption(index);
  };
  del.addEventListener('click', doDelete);
  li.append(del, content);
  enableSwipe(li, content, del, doDelete);
  return li;
}
function enableSwipe(li, content, del, doDelete) {
  const open = () => { closeSwipes(); li.classList.add('open'); del.tabIndex = 0; };
  /** Swipe gestures share a state machine across pointer and touch events. */
  const SWIPE_WIDTH = 72, OPEN_AT = 36, LOCK_AT = 10, TAP_AT = 12;
  let gesture = null, tapStart = null;
  const pointOf = e => {
    const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);
    return t ? {x: t.clientX, y: t.clientY} : {x: e.clientX, y: e.clientY};
  };
  const startGesture = e => {
    if (gesture) return;
    const p = pointOf(e);
    if (!tapStart) tapStart = {x: p.x, y: p.y, target: e.target};
    if (e.target.closest('button, input, select, label')) return;
    gesture = {startX: p.x, startY: p.y, locked: null, offset: li.classList.contains('open') ? -SWIPE_WIDTH : 0};
    if (e.pointerId !== undefined && li.setPointerCapture) { try { li.setPointerCapture(e.pointerId); } catch (_) {} }
  };
  const moveGesture = e => {
    if (!gesture) return;
    const p = pointOf(e), dx = p.x - gesture.startX, dy = p.y - gesture.startY;
    if (!gesture.locked) {
      if (Math.abs(dx) > LOCK_AT && Math.abs(dx) > Math.abs(dy)) gesture.locked = 'x';
      else if (Math.abs(dy) > LOCK_AT && Math.abs(dy) > Math.abs(dx)) { gesture.locked = 'y'; return; }
      else return;
    }
    if (gesture.locked !== 'x') return;
    if (e.cancelable) e.preventDefault();
    gesture.offset = Math.max(-SWIPE_WIDTH, Math.min(0, (li.classList.contains('open') ? -SWIPE_WIDTH : 0) + dx));
    content.style.transition = 'none';
    content.style.transform = `translateX(${gesture.offset}px)`;
  };
  const settle = (displacement) => {
    content.style.transition = '';
    content.style.transform = '';
    if (displacement <= -OPEN_AT) open(); else closeSwipes();
  };
  const endGesture = e => {
    if (tapStart) {
      const p = pointOf(e), moved = Math.hypot(p.x - tapStart.x, p.y - tapStart.y);
      const target = tapStart.target, wasDeleteTap = target && target.closest && target.closest('.delete-button');
      tapStart = null;
      if (wasDeleteTap && moved <= TAP_AT) { doDelete(); return; }
    }
    if (!gesture) return;
    const wasLocked = gesture.locked === 'x', offset = gesture.offset;
    const p = pointOf(e), dx = p.x - gesture.startX, dy = p.y - gesture.startY;
    gesture = null;
    if (!wasLocked) {
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) { if (dx < 0) open(); else closeSwipes(); }
      return;
    }
    settle(offset);
  };
  const cancelGesture = () => {
    tapStart = null;
    if (!gesture) return;
    const wasLocked = gesture.locked === 'x', offset = gesture.offset;
    gesture = null;
    if (wasLocked) settle(offset);
    else { content.style.transition = ''; content.style.transform = ''; }
  };
  li.addEventListener('pointerdown', startGesture);
  li.addEventListener('pointermove', moveGesture);
  li.addEventListener('pointerup', endGesture);
  li.addEventListener('pointercancel', cancelGesture);
  li.addEventListener('lostpointercapture', cancelGesture);
  li.addEventListener('touchstart', startGesture, {passive: true});
  li.addEventListener('touchmove', moveGesture, {passive: false});
  li.addEventListener('touchend', endGesture);
  li.addEventListener('touchcancel', cancelGesture);
  li.addEventListener('keydown', e => { if (e.key === 'Escape') { closeSwipes(); li.focus(); } else if (e.target === li && (e.key === 'Enter' || e.key === 'Delete')) { e.preventDefault(); open(); del.focus(); } });
}
function closeSwipes() { document.querySelectorAll('.swipe-row.open').forEach(row => { row.classList.remove('open'); row.querySelector('.delete-button').tabIndex = -1; }); }
document.addEventListener('pointerdown', e => { if (e.target.closest('.delete-button')) return; if (!e.target.closest('.swipe-row.open')) closeSwipes(); });
function setPhoto(id, data) {
  const index = state.food.options.findIndex(x => x.id === id);
  if (index < 0) return notice('这道菜已被删除。');
  if (!update(s => { s.food.options[index].image = data; }, '存储空间不足，请删除旧图片或换一张更小的图片。')) return;
  if (type === 'food') {
    syncSelection();
    render();
  }
}
// Keep the original image if reading, decoding, compression, or saving fails.
function uploadImage(file, id) {
  if (!file.type.startsWith('image/')) { notice('请选择图片文件。'); return; }
  const reader = new FileReader(); reader.onerror = () => notice('图片读取失败，请重试。');
  reader.onload = () => { const image = new Image(); image.onerror = () => notice('图片无法解码，请换一张图片。'); image.onload = () => {
    try {
      const compress = (maxSide, quality) => {
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height)); const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
        const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', quality);
      };
      let data = compress(...IMAGE_PRIMARY);
      if (Math.floor(data.length * 3 / 4) > IMAGE_MAX_BYTES) data = compress(...IMAGE_FALLBACK);
      if (Math.floor(data.length * 3 / 4) > IMAGE_MAX_BYTES) { notice('图片压缩后仍然超过约 350KB，请换更小的图片。'); return; }
      setPhoto(id, data);
    } catch (_) { notice('图片处理失败，请换一张图片。'); }
  }; image.src = reader.result; }; reader.readAsDataURL(file);
}
function renderList() {
  const options = state[type].options;
  const food = type === 'food';
  $('list-title').textContent = food ? '美食清单' : '我的衣柜';
  $('count').textContent = options.length;
  $('manage').textContent = managing ? '完成' : '管理';
  $('manage-bar').hidden = !managing;
  const list = $('options-list');
  list.replaceChildren();
  for (const category of food ? [null] : categories) {
    const group = options.map((item, index) => ({item, index})).filter(({item}) => !category || item.category === category);
    if (category && group.length) list.append(el('li', 'category-heading', category));
    for (const {item, index} of group) list.append(optionRow(item, index));
  }
  $('empty').hidden = options.length > 0;
  $('form-hint').textContent = managing ? '' : '左滑可删除，使用键盘可按 Delete 展开。';
}
function render() {
  document.querySelectorAll('.tab').forEach(tab => {
    const selected = tab.dataset.type === type;
    tab.setAttribute('aria-selected', selected);
    tab.tabIndex = selected ? 0 : -1;
  });
  $('main-panel').setAttribute('aria-labelledby', 'tab-' + type);
  renderList();
  renderHistory();
  renderResult();
}
document.querySelectorAll('.tab').forEach(tab => {
  tab.addEventListener('click', () => {
    if (rolling || type === tab.dataset.type) return;
    type = tab.dataset.type;
    managing = false;
    $('options-list').scrollTop = 0;
    $('draw-history').open = false;
    notice('');
    render();
  });
  tab.addEventListener('keydown', event => {
    if (rolling || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const target = event.key === 'Home' ? 'food' : event.key === 'End' ? 'outfit' : type === 'food' ? 'outfit' : 'food';
    $('tab-' + target).click();
    $('tab-' + target).focus();
  });
});
$('manage').addEventListener('click', () => { managing = !managing; renderList(); });
$('reset-button').addEventListener('click', () => {
  if (!window.confirm('恢复默认清单会替换当前条目和图片，保留历史记录。继续吗？')) return;
  if (update(copy => {
    copy[type].options = type === 'food' ? foodItems() : clothesItems();
    Preferences.prepare(copy);
  })) {
    selectItems([]);
    managing = false;
    notice('');
    render();
  }
});
const flagsByType = {
  food: {cold: 'food-cold', hot: 'food-hot'},
  outfit: {rainSafe: 'rain-safe', waterproof: 'waterproof', slipResistant: 'slip-resistant', lightDirty: 'light-dirty'}
};
function openEditor(item) {
  editing = item;
  const food = type === 'food';
  $('add-form').reset();
  $('form-error').textContent = '';
  $('add-title').textContent = (item ? '编辑' : '添加') + (food ? '美食' : '单品');
  $('new-option').placeholder = food ? '例如寿司' : '例如羊毛衫';
  $('food-fields').hidden = !food;
  $('outfit-fields').hidden = food;
  if (item) {
    $('new-option').value = item.name;
    if (!food) {
      $('category').value = item.category;
      $('warmth').value = item.warmth;
    }
    for (const [flag, field] of Object.entries(flagsByType[type])) $(field).checked = item.weather[flag];
  }
  $('add-dialog').showModal();
}
$('add').addEventListener('click', () => openEditor(null));
$('add-form').addEventListener('submit', event => {
  event.preventDefault();
  const name = $('new-option').value.trim();
  if (!name) { $('form-error').textContent = '请输入名称'; return; }
  const item = {name, id: editing?.id || Preferences.id(), weather: {}};
  if (type === 'food') item.image = editing?.image || '';
  else Object.assign(item, {category: $('category').value, warmth: Number($('warmth').value)});
  for (const [flag, field] of Object.entries(flagsByType[type])) item.weather[flag] = $(field).checked;
  if (!update(copy => {
    const options = copy[type].options;
    if (editing) options[options.findIndex(x => x.id === editing.id)] = item;
    else options.push(item);
  })) {
    $('form-error').textContent = $('storage-warning').textContent;
    return;
  }
  $('add-dialog').close();
  syncSelection();
  render();
  notice((editing ? '已更新' : '已添加') + name);
});

// Manual weather is always available, even when offline or location is blocked.
function applyWeather(observation, source) {
  weather = observation;
  temperature = observation.temperature;
  const condition = Array.from($('weather-condition').options).find(x => x.value === observation.condition);
  const summary = temperature + '°C' + (condition && observation.condition !== 'unknown' ? ' · ' + condition.text : '');
  $('weather-status').textContent = summary;
  $('weather').setAttribute('aria-label', '设置天气，当前 ' + summary);
  $('weather-info').textContent = source + ' · ' + summary;
  if (!$('notice').querySelector('button')) notice('');
  renderResult();
}
$('weather').addEventListener('click', () => {
  $('temperature').value = temperature ?? '';
  $('weather-condition').value = weather?.condition || 'unknown';
  $('weather-dialog').showModal();
});
$('temperature-form').addEventListener('submit', event => {
  event.preventDefault();
  const value = $('temperature').valueAsNumber;
  if (!Number.isFinite(value)) return;
  locationRequest++;
  applyWeather({temperature: value, condition: $('weather-condition').value}, '手动设置');
  $('weather-dialog').close();
});
function setWeatherBusy(busy) {
  const control = $('weather');
  control.setAttribute('aria-busy', String(busy));
  control.disabled = busy;
}
function getWeather() {
  const token = ++locationRequest;
  setWeatherBusy(true);
  $('weather-info').textContent = '正在获取当地天气…';
  if (!weather) $('weather-status').textContent = '获取天气…';
  function fallback() {
    if (token !== locationRequest) return;
    setWeatherBusy(false);
    if (!weather) $('weather-status').textContent = '设置天气';
    $('weather-info').textContent = '暂时无法定位或获取天气，可以手动输入。';
  }
  if (!navigator.geolocation || typeof fetch !== 'function') return fallback();
  navigator.geolocation.getCurrentPosition(async position => {
    if (token !== locationRequest) return;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const {latitude, longitude} = position.coords;
      const query = new URLSearchParams({
        latitude, longitude, current: 'temperature_2m,relative_humidity_2m',
        daily: 'precipitation_probability_max,precipitation_sum,snowfall_sum,wind_speed_10m_max,uv_index_max,temperature_2m_max,temperature_2m_min',
        timezone: 'auto', forecast_days: 1
      });
      const response = await fetch('https://api.open-meteo.com/v1/forecast?' + query, {signal: controller.signal});
      if (!response.ok) return fallback();
      const data = await response.json();
      if (token !== locationRequest) return;
      if (!Number.isFinite(data.current?.temperature_2m)) return fallback();
      const first = key => data.daily?.[key]?.[0];
      const observation = {
        temperature: data.current.temperature_2m, humidity: data.current.relative_humidity_2m,
        rainProbability: first('precipitation_probability_max'), precipitation: first('precipitation_sum'),
        snowfall: first('snowfall_sum'), wind: first('wind_speed_10m_max'), uv: first('uv_index_max'),
        max: first('temperature_2m_max'), min: first('temperature_2m_min')
      };
      const f = flags(observation);
      observation.condition = f.snow ? 'snow' : f.rain ? 'rain' : f.wind ? 'wind' : 'unknown';
      applyWeather(observation, 'Open-Meteo');
      setWeatherBusy(false);
      if ($('weather-dialog').open && document.activeElement === $('locate')) $('weather-dialog').close();
    } catch (_) { fallback(); }
    finally { clearTimeout(timeout); }
  }, fallback, {timeout: 10000});
}
$('locate').addEventListener('click', getWeather);
$('date').textContent = new Date().toLocaleDateString('zh-CN', {month: 'long', day: 'numeric', weekday: 'long'});
if (storageError) warnStorage(storageError);
render();
eveningCheckIn();
getWeather();
