'use strict';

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
const foodItems = () => foodDefaults.map(name => ({name, image: ''}));
const clothesItems = () => outfitDefaults.map(([name, category, warmth]) => ({name, category, warmth}));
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
  const saved = localStorage.getItem(key), old = localStorage.getItem(oldKey);
  if (saved) {
    const parsed = JSON.parse(saved);
    if (!parsed.food || !parsed.outfit || !Array.isArray(parsed.food.options) || !Array.isArray(parsed.outfit.options) || !Array.isArray(parsed.food.history) || !Array.isArray(parsed.outfit.history)) throw new Error('invalid data');
    state = parsed;
  } else if (old) {
    state = migrate(JSON.parse(old));
    try { localStorage.setItem(key, JSON.stringify(state)); } catch (_) { storageError = '存储已满或不可用，迁移结果尚未保存；原数据仍保留。'; }
  }
} catch (_) { storageError = '读取本地数据失败，本次显示默认清单；原数据未删除。'; }
let type = 'food', rolling = false, currentFood = null, currentOutfit = null, temperature = null;
const $ = id => document.getElementById(id);
const result = $('result');
function notice(message) { $('notice').textContent = message; }
// 先写入再替换内存状态，避免容量不足时界面误报保存成功。
function commit(next) {
  try { localStorage.setItem(key, JSON.stringify(next)); state = next; notice(''); return true; }
  catch (_) { notice('图片太大或存储已满/不可用，请换更小的图片或删除旧图片后重试。'); return false; }
}
function update(fn) { const next = JSON.parse(JSON.stringify(state)); fn(next); return commit(next); }
function pick(items) { return items[Math.floor(Math.random() * items.length)]; }
function imageElement(src, alt) { const img = document.createElement('img'); img.src = src; img.alt = alt; img.className = 'food-image'; return img; }
function renderResult() {
  const details = $('result-details'); details.replaceChildren();
  if (type === 'food' && currentFood) {
    result.textContent = currentFood.name;
    if (currentFood.image) details.append(imageElement(currentFood.image, currentFood.name));
  } else if (type === 'outfit' && currentOutfit) {
    result.textContent = '今天的搭配';
    currentOutfit.forEach((item, index) => {
      const row = document.createElement('div'); row.className = 'result-item';
      const label = document.createElement('span'); label.textContent = `${item.category}：${item.name}（${item.warmth}）`;
      const button = document.createElement('button'); button.type = 'button'; button.textContent = '换一件';
      button.addEventListener('click', () => {
        const alternatives = state.outfit.options.filter(x => x.category === item.category && x.name !== item.name);
        if (!alternatives.length) { notice(`${item.category}没有其他单品，暂时换不了。`); return; }
        currentOutfit[index] = {...pick(alternatives)}; notice(''); renderResult();
      });
      row.append(label, button); details.append(row);
    });
    const total = currentOutfit.reduce((sum, item) => sum + Number(item.warmth), 0);
    const assessment = document.createElement('p'); assessment.className = 'assessment';
    if (temperature === null) assessment.textContent = `保暖系数合计：${total}。请输入今天的气温以判断是否合适。`;
    else {
      const range = temperature < 5 ? [16,25] : temperature < 15 ? [12,18] : temperature < 25 ? [8,14] : [5,10];
      assessment.textContent = `保暖系数合计：${total}；${temperature}°C 建议 ${range[0]}–${range[1]}：${total < range[0] ? '可能太冷' : total > range[1] ? '可能太热' : '保暖程度合适'}。`;
    }
    details.append(assessment);
  }
}
function render() {
  const isFood = type === 'food';
  document.querySelectorAll('.tab').forEach(tab => { const active = tab.dataset.type === type; tab.classList.toggle('active', active); tab.setAttribute('aria-selected', String(active)); });
  $('main-panel').setAttribute('aria-labelledby', `tab-${type}`); $('draw-label').textContent = isFood ? '今天吃点什么' : '今天穿点什么';
  $('list-title').firstChild.textContent = isFood ? '美食清单 ' : '单品清单 '; $('count').textContent = `${state[type].options.length} 个选项`;
  $('new-option').placeholder = isFood ? '添加想吃的，比如：寿司' : '添加单品，比如：针织衫';
  $('outfit-fields').hidden = isFood; $('weather').hidden = isFood;
  $('form-hint').textContent = isFood ? '可为每道菜上传、更换或删除图片' : '选择类别和保暖系数（1 最薄，5 最暖）';
  const list = $('options-list'); list.replaceChildren();
  const entries = state[type].options.map((item, index) => ({item, index}));
  const groups = isFood ? [null] : categories;
  groups.forEach(category => {
    const items = category ? entries.filter(e => e.item.category === category) : entries;
    if (category && items.length) { const heading = document.createElement('li'); heading.className = 'category-heading'; heading.textContent = category; list.append(heading); }
    items.forEach(({item, index}) => {
      const li = document.createElement('li');
      if (isFood && item.image) { const thumb = imageElement(item.image, ''); thumb.className = 'thumbnail'; li.append(thumb); }
      const name = document.createElement('span'); name.className = 'option-name'; name.textContent = item.name; li.append(name);
      if (isFood) {
        const label = document.createElement('label'); label.className = 'image-upload'; label.textContent = item.image ? '换图' : '配图';
        const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*'; input.setAttribute('aria-label', `为 ${item.name} 上传图片`); input.addEventListener('change', () => { if (input.files[0]) uploadImage(input.files[0], index, item); }); label.append(input); li.append(label);
        if (item.image) { const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '删图'; remove.addEventListener('click', () => { if (update(s => { s.food.options[index].image = ''; })) { if (currentFood && currentFood.name === item.name) currentFood.image = ''; render(); renderResult(); } }); li.append(remove); }
      } else {
        const label = document.createElement('label'); label.textContent = '保暖 '; const select = document.createElement('select'); select.setAttribute('aria-label', `${item.name}的保暖系数`);
        for (let n = 1; n <= 5; n++) { const option = document.createElement('option'); option.value = n; option.textContent = n; select.append(option); } select.value = item.warmth;
        select.addEventListener('change', () => { const warmth = Number(select.value); if (update(s => { s.outfit.options[index].warmth = warmth; })) { if (currentOutfit) currentOutfit.filter(x => x.name === item.name && x.category === item.category).forEach(x => { x.warmth = warmth; }); renderResult(); } else select.value = item.warmth; }); label.append(select); li.append(label);
      }
      const del = document.createElement('button'); del.className = 'delete-button'; del.type = 'button'; del.textContent = '×'; del.setAttribute('aria-label', `删除 ${item.name}`); del.addEventListener('click', () => { if (update(s => s[type].options.splice(index, 1))) render(); }); li.append(del); list.append(li);
    });
  });
  $('empty').hidden = entries.length > 0; $('draw-button').disabled = rolling || !entries.length;
  $('history-list').replaceChildren(); state[type].history.forEach(item => { const li = document.createElement('li'); li.textContent = item; $('history-list').append(li); }); $('history-empty').hidden = state[type].history.length > 0;
}
// FileReader 读取后使用画布缩放，任何读取、解码或存储失败都保留原图。
function uploadImage(file, index, item) {
  if (!file.type.startsWith('image/')) { notice('请选择图片文件。'); return; }
  const reader = new FileReader(); reader.onerror = () => notice('图片读取失败，请重试。');
  reader.onload = () => { const image = new Image(); image.onerror = () => notice('图片无法解码，请换一张图片。'); image.onload = () => {
    try {
      const scale = Math.min(1, 800 / Math.max(image.width, image.height)); const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
      const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', 0.8);
      if (state.food.options[index] !== item) { notice('清单已变化，请重新选择图片。'); return; }
      if (update(s => { s.food.options[index].image = data; })) { if (currentFood && currentFood.name === item.name) currentFood.image = data; render(); renderResult(); }
    } catch (_) { notice('图片处理失败，请换一张图片。'); }
  }; image.src = reader.result; }; reader.readAsDataURL(file);
}
function resetResult() { currentFood = null; currentOutfit = null; result.textContent = type === 'food' ? '下一顿吃什么' : '今天穿哪一套'; $('result-details').replaceChildren(); $('result-hint').textContent = '准备好了吗？'; $('result-sub').textContent = '按下按钮，让好运来决定'; }
document.querySelectorAll('.tab').forEach(tab => tab.addEventListener('click', () => { if (rolling || type === tab.dataset.type) return; type = tab.dataset.type; $('new-option').value = ''; notice(''); resetResult(); render(); }));
$('add-form').addEventListener('submit', event => { event.preventDefault(); const name = $('new-option').value.trim(); if (!name) { $('new-option').focus(); return; } const item = type === 'food' ? {name, image: ''} : {name, category: $('category').value, warmth: Number($('warmth').value)}; if (update(s => s[type].options.push(item))) { $('new-option').value = ''; render(); } });
$('reset-button').addEventListener('click', () => { if (!confirm(`确定将${type === 'food' ? '美食' : '穿搭'}清单恢复默认吗？最近的选择会保留。`)) return; if (update(s => { s[type].options = type === 'food' ? foodItems() : clothesItems(); })) { resetResult(); render(); } });
$('draw-button').addEventListener('click', () => {
  if (rolling || !state[type].options.length) return;
  const drawType = type, choices = state[type].options.map(x => ({...x}));
  const draw = () => drawType === 'food' ? pick(choices) : categories.map(c => choices.filter(x => x.category === c)).filter(group => group.length).map(pick);
  const text = selected => drawType === 'food' ? selected.name : selected.map(x => x.name).join(' + ');
  rolling = true; render(); result.classList.add('rolling'); $('result-details').replaceChildren(); $('result-hint').textContent = '正在为你挑选…'; $('result-sub').textContent = '好运正在路上';
  const finish = () => { const selected = draw(); result.classList.remove('rolling'); if (drawType === 'food') currentFood = selected; else currentOutfit = selected; $('result-hint').textContent = '今天就选这个'; $('result-sub').textContent = '不满意？再选一次也可以'; update(s => { s[drawType].history.unshift(text(selected)); s[drawType].history = s[drawType].history.slice(0, 5); }); rolling = false; render(); renderResult(); };
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
  const timer = setInterval(() => { result.textContent = text(draw()); }, 80);
  setTimeout(() => { clearInterval(timer); finish(); }, 1000);
});
$('temperature-form').addEventListener('submit', event => { event.preventDefault(); const value = $('temperature').value; const n = Number(value); if (value === '' || !Number.isFinite(n) || n < -90 || n > 60) { $('weather-status').textContent = '请输入 -90 到 60°C 的气温。'; return; } temperature = n; $('weather-status').textContent = `今天的气温：${n}°C（手动输入）`; renderResult(); });
function getWeather() {
  const fallback = () => { $('weather-status').textContent = '无法获取气温，请手动输入今天的气温。'; };
  if (!navigator.geolocation || typeof fetch !== 'function') { fallback(); return; }
  navigator.geolocation.getCurrentPosition(async position => { try { const {latitude, longitude} = position.coords; const response = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m`); if (!response.ok) throw new Error(); const data = await response.json(); if (typeof data.current?.temperature_2m !== 'number') throw new Error(); if (temperature !== null) return; temperature = data.current.temperature_2m; $('weather-status').textContent = `今天的气温：${temperature}°C（Open-Meteo）`; renderResult(); } catch (_) { if (temperature === null) fallback(); } }, () => { if (temperature === null) fallback(); }, {timeout: 10000});
}
render(); if (storageError) notice(storageError); getWeather();
