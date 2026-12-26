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
// 存储可用性只在启动时探测一次：iPhone 应用内浏览器 / file:// 环境下
// localStorage 可能完全不可用或配额极小，之后的操作按此标志走内存模式，
// 不再每点一次就弹一次错误。
let storageAvailable = true, storageNoticeShown = false;
try { localStorage.setItem('__random-eat-wear-probe__', '1'); localStorage.removeItem('__random-eat-wear-probe__'); }
catch (_) { storageAvailable = false; }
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
  // 存储完全不可用时用默认清单以内存模式运行，不要反复报错；
  // 读取损坏时同样显示默认清单，原数据未删除。
  if (!storageAvailable) storageError = '本环境无法保存，改动仅在本次打开内有效。';
  else storageError = '读取本地数据失败，本次显示默认清单；原数据未删除。';
}
// 旧数据仅补充缺失字段，保留用户内容、图片和历史。
for (const item of state.food.options) item.weather = {...foodWeather(item.name), ...item.weather};
for (const item of state.outfit.options) item.weather = {...clothingWeather(item.name, item.category), ...item.weather};
let weather = null, fallbackCategories = [];
let type = 'food', rolling = false, currentFood = null, currentOutfit = null, temperature = null;
const $ = id => document.getElementById(id);
const result = $('result');
function notice(message) { $('notice').textContent = message; }
// 存储不可用的提示只显示一次：之后的操作都在内存里正常进行。
function storageNoticeOnce() {
  if (storageNoticeShown) return;
  storageNoticeShown = true;
  notice('本环境无法保存，改动仅在本次打开内有效。');
}
// 先写入再替换内存状态，避免容量不足时界面误报保存成功。
// 图片那条文案只属于图片上传：其他操作失败时用调用方给的准确文案，
// 不要把“图片太大”扣到删除、添加等操作头上。
function commit(next, errorMessage) {
  if (!storageAvailable) { state = next; storageNoticeOnce(); return true; }
  try { localStorage.setItem(key, JSON.stringify(next)); state = next; notice(''); return true; }
  catch (_) { notice(errorMessage || '保存失败：存储已满或不可用，请稍后重试。'); return false; }
}
function update(fn, errorMessage) { const next = JSON.parse(JSON.stringify(state)); fn(next); return commit(next, errorMessage); }
// 删除是释放空间的操作，不应因“存储已满”而失败：先在内存和界面上删掉，
// 再尽力保存；保存失败也不把已删的条目恢复回来，只给出准确的提示。
function deleteOption(index, name) {
  state[type].options.splice(index, 1);
  render();
  if (!storageAvailable) {
    if (storageNoticeShown) notice(`已删除 ${name}。`);
    else { storageNoticeShown = true; notice(`已删除 ${name}。本环境无法保存，刷新后可能恢复。`); }
    return;
  }
  try { localStorage.setItem(key, JSON.stringify(state)); notice(`已删除 ${name}。`); }
  catch (_) { notice(`已删除 ${name}，但保存失败：存储已满或不可用，刷新后可能恢复。`); }
}
function pick(items) { return items[Math.floor(Math.random() * items.length)]; }
function imageElement(src, alt) { const img = document.createElement('img'); img.src = src; img.alt = alt; img.className = 'food-image'; return img; }
// 自动和手动天气都使用此判断；缺失的观测值不作推测。
function flags(w) {
  if (!w) return {};
  const known = value => typeof value === 'number' && Number.isFinite(value);
  return {rain: w.condition === 'rain' || w.precipitation >= 1 || w.rainProbability >= 60, snow: w.condition === 'snow' || w.snowfall > 0, wind: w.condition === 'wind' || w.wind >= 30, humid: known(w.humidity) && w.humidity >= 80, dry: known(w.humidity) && w.humidity <= 40, uv: w.uv >= 6, hot: w.temperature >= 30 || w.max >= 35, cold: w.temperature <= 5 || known(w.min) && w.min <= 0};
}
function suitable(item, kind) {
  const f = flags(weather), a = item.weather;
  if (kind === 'food') return !(f.cold && a.cold || f.hot && a.hot);
  return !(f.rain && (!a.rainSafe || a.lightDirty) || f.snow && (item.category === '鞋子' && (!a.waterproof || !a.slipResistant) || item.category === '外套' && !a.waterproof) || f.wind && item.category === '外套' && item.warmth < 2 || f.humid && item.category === '上衣' && item.warmth >= 5 || f.uv && item.category === '外套' && item.warmth === 1 || f.hot && item.warmth >= 4 || f.cold && item.category !== '包' && item.warmth === 1);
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
        let alternatives = state.outfit.options.filter(x => x.category === item.category && x.name !== item.name);
        const suitableAlternatives = alternatives.filter(x => suitable(x, 'outfit'));
        fallbackCategories = fallbackCategories.filter(c => c !== item.category);
        if (suitableAlternatives.length) alternatives = suitableAlternatives; else if (alternatives.length) fallbackCategories.push(item.category);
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
  if ((type === 'food' && currentFood) || (type === 'outfit' && currentOutfit)) {
    const messages = [];
    if (fallbackCategories.length) messages.push(`${fallbackCategories.join('、')}：今天没有更合适的，已放宽条件。`);
    if (type === 'food' && !suitable(currentFood, 'food')) messages.push('这道食物不太适合今天的天气。');
    if (type === 'outfit' && currentOutfit.some(x => !suitable(x, 'outfit'))) messages.push('部分单品不太适合今天的天气，请留意。');
    messages.push(...advice());
    messages.forEach(message => { const p = document.createElement('p'); p.className = 'weather-advice'; p.textContent = message; details.append(p); });
  }
}
function render() {
  const isFood = type === 'food';
  document.querySelectorAll('.tab').forEach(tab => { const active = tab.dataset.type === type; tab.classList.toggle('active', active); tab.setAttribute('aria-selected', String(active)); });
  $('main-panel').setAttribute('aria-labelledby', `tab-${type}`); $('draw-label').textContent = isFood ? '今天吃点什么' : '今天穿点什么';
  $('list-title').firstChild.textContent = isFood ? '美食清单 ' : '单品清单 '; $('count').textContent = `${state[type].options.length} 个选项`;
  $('new-option').placeholder = isFood ? '添加想吃的，比如：寿司' : '添加单品，比如：针织衫';
  $('outfit-fields').hidden = isFood; $('food-fields').hidden = !isFood; $('clothes-fields').hidden = isFood; $('weather').hidden = false;
  $('form-hint').textContent = isFood ? '可为每道菜上传、更换或删除图片' : '选择类别和保暖系数（1 最薄，5 最暖）';
  const list = $('options-list'); list.replaceChildren();
  const entries = state[type].options.map((item, index) => ({item, index}));
  const groups = isFood ? [null] : categories;
  groups.forEach(category => {
    const items = category ? entries.filter(e => e.item.category === category) : entries;
    if (category && items.length) { const heading = document.createElement('li'); heading.className = 'category-heading'; heading.textContent = category; list.append(heading); }
    items.forEach(({item, index}) => {
      const li = document.createElement('li'); li.className = 'swipe-row'; li.tabIndex = 0;
      const content = document.createElement('div'); content.className = 'swipe-content';
      if (isFood && item.image) { const thumb = imageElement(item.image, ''); thumb.className = 'thumbnail'; content.append(thumb); }
      const name = document.createElement('span'); name.className = 'option-name'; name.textContent = item.name; content.append(name);
      if (isFood) {
        const label = document.createElement('label'); label.className = 'image-upload'; label.textContent = item.image ? '换图' : '配图';
        const input = document.createElement('input'); input.type = 'file'; input.accept = 'image/*'; input.setAttribute('aria-label', `为 ${item.name} 上传图片`); input.addEventListener('change', () => { if (input.files[0]) uploadImage(input.files[0], index, item); }); label.append(input); content.append(label);
        if (item.image) { const remove = document.createElement('button'); remove.type = 'button'; remove.textContent = '删图'; remove.addEventListener('click', () => { if (update(s => { s.food.options[index].image = ''; })) { if (currentFood && currentFood.name === item.name) currentFood.image = ''; render(); renderResult(); } }); content.append(remove); }
      } else {
        const label = document.createElement('label'); label.textContent = '保暖 '; const select = document.createElement('select'); select.setAttribute('aria-label', `${item.name}的保暖系数`);
        for (let n = 1; n <= 5; n++) { const option = document.createElement('option'); option.value = n; option.textContent = n; select.append(option); } select.value = item.warmth;
        select.addEventListener('change', () => { const warmth = Number(select.value); if (update(s => { s.outfit.options[index].warmth = warmth; })) { if (currentOutfit) currentOutfit.filter(x => x.name === item.name && x.category === item.category).forEach(x => { x.warmth = warmth; }); renderResult(); } else select.value = item.warmth; }); label.append(select); content.append(label);
      }
      const del = document.createElement('button'); del.className = 'delete-button'; del.type = 'button'; del.textContent = '删除'; del.tabIndex = -1; del.setAttribute('aria-label', `删除 ${item.name}`);
      // 删除只执行一次：iOS 上一次点按会依次触发 touchend、pointerup 和合成 click，
      // 三条路径都走到这里，guard 保证只删一条；存储失败时放开 guard 允许重试。
      let deleteDone = false;
      const doDelete = () => {
        if (deleteDone) return;
        deleteDone = true;
        // 删除先改内存再保存：保存失败也不回滚，文案见 deleteOption。
        deleteOption(index, item.name);
      };
      del.addEventListener('click', doDelete);
      li.append(del, content); list.append(li);
      const open = () => { closeSwipes(); li.classList.add('open'); del.tabIndex = 0; };
      const closeRow = () => { li.classList.remove('open'); del.tabIndex = -1; };
      // 左滑删除的手势：真机上一次触摸几乎不会是干净的 pointerdown→pointerup，
      // 手指稍有上下抖动 iOS Safari 就会接管滚动并发出 pointercancel，旧代码在
      // pointercancel 里直接丢弃手势，所以行永远滑不开。这里用 pointer 和 touch
      // 两套事件驱动同一个状态机（iOS 两套都会触发，状态机是幂等的，重复触发无害）：
      // 移动 10px 后锁定方向，横向锁定后跟手移动内容并阻止页面滚动接管，
      // 松手/取消时按当前位置吸附开合，而不是丢弃。
      const SWIPE_WIDTH = 72, OPEN_AT = 36, LOCK_AT = 10, TAP_AT = 12;
      let gesture = null, tapStart = null;
      const pointOf = e => {
        const t = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);
        return t ? {x: t.clientX, y: t.clientY} : {x: e.clientX, y: e.clientY};
      };
      const startGesture = e => {
        if (gesture) return;
        const p = pointOf(e);
        // 记录点按起点：删除按钮上的点按也要记下来。iOS 上一次点按不一定
        // 会合成 click（滚动接管、手势干扰等原因），只靠 click 删不掉；
        // 行上的滑动手势仍从这里开始，按钮上的点按只记录不启动滑动。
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
        // 点按删除按钮：手指起落位置几乎没动就是一次点按，直接删除，
        // 不等 iOS 合成 click；移动过大则当作没点中，不删除。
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
          // 没有移动事件（旧的合成事件路径）：沿用原来的整段位移判定。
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
    });
  });
  $('empty').hidden = entries.length > 0; $('draw-button').disabled = rolling || !entries.length;
  $('history-list').replaceChildren(); state[type].history.forEach(item => { const li = document.createElement('li'); li.textContent = item; $('history-list').append(li); }); $('history-empty').hidden = state[type].history.length > 0;
}
function closeSwipes() { document.querySelectorAll('.swipe-row.open').forEach(row => { row.classList.remove('open'); row.querySelector('.delete-button').tabIndex = -1; }); }
document.addEventListener('pointerdown', e => { if (e.target.closest('.delete-button')) return; if (!e.target.closest('.swipe-row.open')) closeSwipes(); });
// FileReader 读取后使用画布缩放，任何读取、解码或存储失败都保留原图。
// 压缩目标：最长边 480px、JPEG 0.65；压缩后仍超过约 350KB 时再压到
// 320px、0.5，仍超限就拦截不保存（手机上 localStorage 配额很小，
// 大图一存就满，连删除都会被连累）。图片文案只属于这里。
function uploadImage(file, index, item) {
  if (!file.type.startsWith('image/')) { notice('请选择图片文件。'); return; }
  const reader = new FileReader(); reader.onerror = () => notice('图片读取失败，请重试。');
  reader.onload = () => { const image = new Image(); image.onerror = () => notice('图片无法解码，请换一张图片。'); image.onload = () => {
    try {
      const compress = (maxSide, quality) => {
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height)); const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(image.width * scale)); canvas.height = Math.max(1, Math.round(image.height * scale));
        const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', quality);
      };
      let data = compress(480, 0.65);
      if (Math.floor(data.length * 3 / 4) > 350 * 1024) data = compress(320, 0.5);
      if (Math.floor(data.length * 3 / 4) > 350 * 1024) { notice('图片压缩后仍然超过约 350KB，请换更小的图片。'); return; }
      if (state.food.options[index] !== item) { notice('清单已变化，请重新选择图片。'); return; }
      if (update(s => { s.food.options[index].image = data; }, '图片太大或存储已满/不可用，请换更小的图片或删除旧图片后重试。')) { if (currentFood && currentFood.name === item.name) currentFood.image = data; render(); renderResult(); }
    } catch (_) { notice('图片处理失败，请换一张图片。'); }
  }; image.src = reader.result; }; reader.readAsDataURL(file);
}
function resetResult() { fallbackCategories = []; currentFood = null; currentOutfit = null; result.textContent = type === 'food' ? '下一顿吃什么' : '今天穿哪一套'; $('result-details').replaceChildren(); $('result-hint').textContent = '准备好了吗？'; $('result-sub').textContent = '按下按钮，让好运来决定'; }
document.querySelectorAll('.tab').forEach(tab => tab.addEventListener('click', () => { if (rolling || type === tab.dataset.type) return; type = tab.dataset.type; $('new-option').value = ''; notice(''); resetResult(); render(); }));
$('add-form').addEventListener('submit', event => { event.preventDefault(); const name = $('new-option').value.trim(); if (!name) { $('new-option').focus(); return; } const item = type === 'food' ? {name, image: '', weather: {cold: $('food-cold').checked, hot: $('food-hot').checked}} : {name, category: $('category').value, warmth: Number($('warmth').value), weather: {rainSafe: $('rain-safe').checked, waterproof: $('waterproof').checked, slipResistant: $('slip-resistant').checked, lightDirty: $('light-dirty').checked}}; if (update(s => s[type].options.push(item))) { $('new-option').value = ''; render(); } });
$('reset-button').addEventListener('click', () => { if (!confirm(`确定将${type === 'food' ? '美食' : '穿搭'}清单恢复默认吗？最近的选择会保留。`)) return; if (update(s => { s[type].options = type === 'food' ? foodItems() : clothesItems(); })) { resetResult(); render(); } });
$('draw-button').addEventListener('click', () => {
  if (rolling || !state[type].options.length) return;
  const drawType = type, choices = state[type].options.map(x => ({...x}));
  const groups = drawType === 'food' ? [choices] : categories.map(c => choices.filter(x => x.category === c)).filter(group => group.length);
  fallbackCategories = [];
  const pools = groups.map(group => { const filtered = group.filter(x => suitable(x, drawType)); if (filtered.length) return filtered; fallbackCategories.push(drawType === 'food' ? '美食' : group[0].category); return group; });
  const draw = () => drawType === 'food' ? pick(pools[0]) : pools.map(pick);
  const text = selected => drawType === 'food' ? selected.name : selected.map(x => x.name).join(' + ');
  rolling = true; render(); result.classList.add('rolling'); $('result-details').replaceChildren(); $('result-hint').textContent = '正在为你挑选…'; $('result-sub').textContent = '好运正在路上';
  const finish = () => { const selected = draw(); result.classList.remove('rolling'); if (drawType === 'food') currentFood = selected; else currentOutfit = selected; $('result-hint').textContent = '今天就选这个'; $('result-sub').textContent = '不满意？再选一次也可以'; update(s => { s[drawType].history.unshift(text(selected)); s[drawType].history = s[drawType].history.slice(0, 5); }); rolling = false; render(); renderResult(); };
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { finish(); return; }
  const timer = setInterval(() => { result.textContent = text(draw()); }, 80);
  setTimeout(() => { clearInterval(timer); finish(); }, 1000);
});
$('temperature-form').addEventListener('submit', event => { event.preventDefault(); const value = $('temperature').value; const n = Number(value); if (value === '' || !Number.isFinite(n) || n < -90 || n > 60) { $('weather-status').textContent = '请输入 -90 到 60°C 的气温。'; return; } temperature = n; weather = {temperature: n, condition: $('weather-condition').value}; $('weather-status').textContent = `今天的气温：${n}°C（手动输入）`; renderResult(); });
function getWeather() {
  const fallback = () => { $('weather-status').textContent = '无法获取天气，请手动输入气温并选择天气。'; };
  if (!navigator.geolocation || typeof fetch !== 'function') { fallback(); return; }
  navigator.geolocation.getCurrentPosition(async position => { try {
    const {latitude, longitude} = position.coords;
    const response = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m&daily=precipitation_probability_max,precipitation_sum,snowfall_sum,wind_speed_10m_max,uv_index_max,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1`);
    if (!response.ok) throw new Error(); const data = await response.json(); if (typeof data.current?.temperature_2m !== 'number') throw new Error(); if (weather) return;
    const d = data.daily || {}, first = key => d[key]?.[0]; temperature = data.current.temperature_2m;
    weather = {temperature, humidity: data.current.relative_humidity_2m, rainProbability: first('precipitation_probability_max'), precipitation: first('precipitation_sum'), snowfall: first('snowfall_sum'), wind: first('wind_speed_10m_max'), uv: first('uv_index_max'), max: first('temperature_2m_max'), min: first('temperature_2m_min')};
    $('weather-status').textContent = `今天的气温：${temperature}°C（Open-Meteo）`; renderResult();
  } catch (_) { if (!weather) fallback(); } }, () => { if (!weather) fallback(); }, {timeout: 10000});
}
render(); if (storageError) { storageNoticeShown = true; notice(storageError); } getWeather();
