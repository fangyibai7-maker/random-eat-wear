'use strict';

// 每个类别独立保存清单和历史，结果始终以完整字符串为单位抽取。
const defaults = {
  food: ['中餐', '日料', '拉面', '火锅', '轻食', '饺子', '烤肉', '麻辣烫', '披萨', '粤菜', '米线', '咖喱饭'],
  outfit: ['深蓝外套 + 米白衬衫 + 复古牛仔裤 + 大黄靴 + 白色双肩包', '灰色卫衣 + 白色T恤 + 黑色直筒裤 + 帆布鞋 + 帆布包', '卡其风衣 + 条纹衫 + 深蓝牛仔裤 + 乐福鞋 + 棕色单肩包', '奶油色针织衫 + 格纹半身裙 + 短靴 + 小斜挎包', '黑色西装外套 + 白色T恤 + 阔腿裤 + 小白鞋 + 托特包']
};
const storageKey = 'random-eat-wear-v1';
const freshState = () => ({ food: { options: [...defaults.food], history: [] }, outfit: { options: [...defaults.outfit], history: [] } });
let state = freshState();
try {
  const saved = JSON.parse(localStorage.getItem(storageKey));
  for (const type of ['food', 'outfit']) {
    if (saved && saved[type] && Array.isArray(saved[type].options) && saved[type].options.every(item => typeof item === 'string') && Array.isArray(saved[type].history) && saved[type].history.every(item => typeof item === 'string')) {
      state[type] = { options: saved[type].options, history: saved[type].history.slice(0, 5) };
    }
  }
} catch (_) { /* 存储不可用或数据损坏时使用默认值。 */ }
let type = 'food';
let rolling = false;
const $ = id => document.getElementById(id);
const result = $('result');
function save() {
  try { localStorage.setItem(storageKey, JSON.stringify(state)); }
  catch (_) { $('form-hint').textContent = '浏览器无法保存数据，本次更改可能在刷新后丢失。'; }
}
function render() {
  const isFood = type === 'food';
  document.querySelectorAll('.tab').forEach(tab => {
    const active = tab.dataset.type === type;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  });
  $('main-panel').setAttribute('aria-labelledby', `tab-${type}`);
  $('draw-label').textContent = isFood ? '今天吃点什么' : '今天穿点什么';
  $('list-title').firstChild.textContent = isFood ? '美食清单 ' : '穿搭清单 ';
  $('count').textContent = `${state[type].options.length} 个选项`;
  $('new-option').placeholder = isFood ? '添加想吃的，比如：寿司' : '添加一整套搭配，用 + 分隔单品';
  $('form-hint').textContent = isFood ? '把想吃的都放进清单里' : '填写完整搭配，例如：衬衫 + 牛仔裤 + 运动鞋';
  $('options-list').replaceChildren();
  state[type].options.forEach((option, index) => {
    const li = document.createElement('li');
    const name = document.createElement('span'); name.className = 'option-name'; name.textContent = option;
    const button = document.createElement('button'); button.className = 'delete-button'; button.type = 'button'; button.textContent = '×'; button.setAttribute('aria-label', `删除 ${option}`);
    button.addEventListener('click', () => { state[type].options.splice(index, 1); render(); save(); });
    li.append(name, button); $('options-list').append(li);
  });
  $('empty').hidden = state[type].options.length > 0;
  $('draw-button').disabled = rolling || state[type].options.length === 0;
  $('history-list').replaceChildren();
  state[type].history.forEach(item => { const li = document.createElement('li'); li.textContent = item; $('history-list').append(li); });
  $('history-empty').hidden = state[type].history.length > 0;
}
function resetResult() {
  result.textContent = type === 'food' ? '下一顿吃什么' : '今天穿哪一套';
  $('result-hint').textContent = '准备好了吗？';
  $('result-sub').textContent = '按下按钮，让好运来决定';
}
document.querySelectorAll('.tab').forEach(tab => tab.addEventListener('click', () => {
  if (rolling || type === tab.dataset.type) return;
  type = tab.dataset.type; $('new-option').value = ''; resetResult(); render();
}));
$('add-form').addEventListener('submit', event => {
  event.preventDefault();
  const value = $('new-option').value.trim();
  if (!value) { $('new-option').focus(); return; }
  state[type].options.push(value); $('new-option').value = ''; render(); save();
});
$('reset-button').addEventListener('click', () => {
  if (!confirm(`确定将${type === 'food' ? '美食' : '穿搭'}清单恢复默认吗？最近的选择会保留。`)) return;
  state[type].options = [...defaults[type]]; resetResult(); render(); save();
});
$('draw-button').addEventListener('click', () => {
  if (rolling || !state[type].options.length) return;
  // 抽奖期间固定候选列表，避免操作清单影响最终结果。
  const drawType = type, choices = [...state[type].options];
  const pick = () => choices[Math.floor(Math.random() * choices.length)];
  rolling = true; render(); result.classList.add('rolling'); $('result-hint').textContent = '正在为你挑选…'; $('result-sub').textContent = '好运正在路上';
  const timer = setInterval(() => { result.textContent = pick(); }, 80);
  setTimeout(() => {
    clearInterval(timer); const selected = pick(); result.textContent = selected; result.classList.remove('rolling');
    $('result-hint').textContent = '今天就选这个'; $('result-sub').textContent = '不满意？再选一次也可以';
    state[drawType].history.unshift(selected); state[drawType].history = state[drawType].history.slice(0, 5);
    rolling = false; render(); save();
  }, 1000);
});
render();
