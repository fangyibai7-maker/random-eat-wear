# 今天选什么 · random-eat-wear

[在线体验](https://fangyibai7-maker.github.io/random-eat-wear/) · [独立单文件版](https://fangyibai7-maker.github.io/random-eat-wear/single-file.html) · [English](#how-it-works)

**选一顿饭，搭一身衣服。** 先按天气筛选，再从合适的结果中随机挑选。所有推荐都在浏览器内计算，无需账号、后端或模型密钥。

## 4.0 版怎么用

1. 点右上角的天气按钮手动输入气温，或允许定位获取当地天气。没有天气也能抽选。
2. 在「吃什么」或「穿什么」里抽选。可以换一道菜、换一件衣服，或者重抽整套。
3. 点「就吃这个」或「就穿这套」记下实际选择。近 72 小时选过的菜品或单品会降低抽中概率。单纯重抽只会更新「最近抽过」。
4. 在结果下方或「最近的选择」中评价。再点已选评价可以撤回。点「我的偏好」查看口味、体感调整和清除评价。
5. 当天 18:00 后，若最近确认的穿搭还没评价，打开或回到页面时会在页内提醒一次。页面关闭时不会推送通知。

### 试试「一键优化」

在「穿什么」里手动设为 2°C，使用默认衣柜搭一套，再把气温改为 28°C。新建议会列出具体要换的单品和保暖分变化。确认优化之前，原搭配保持不变。也可以从选择记录点「按今天的天气试穿」，前提是原单品还在衣柜里。

例如，灰色卫衣、米白衬衫、复古牛仔裤、短靴和白色双肩包共 12 分。28°C 时，去掉 3 分的卫衣就能进入建议范围，其余四件都保留。

## How it works

A dependency-free picker for meals and outfits. Open `index.html` in a modern browser, visit the [live app](https://fangyibai7-maker.github.io/random-eat-wear/), or download `single-file.html` and open it offline. Manual weather and local recommendations work offline. Automatic location usually requires HTTPS or localhost.

### Outfits

Each garment has a category, a warmth score of 1–5 and optional weather flags. Edit these under **管理 → 编辑**. The selector filters each category for rain, snow, wind, humidity, UV, heat and cold. It explains when a category has no suitable piece. At 25°C or warmer, an outfit with a top may omit outerwear.

| Temperature | Starting warmth range |
| --- | --- |
| Below 5°C | 16–25 |
| 5°C to below 15°C | 12–18 |
| 15°C to below 25°C | 8–14 |
| 25°C and above | 5–10 |

These scores are adjustable heuristics. A **有点冷** rating shifts the target up one point. **有点热** shifts it down one point. **刚刚好** keeps the current adjustment. The accumulated shift stays between −2 and +2. The app recalculates it from the retained feedback whenever a rating changes.

The engine groups candidates by total warmth and the number of changed categories. Weighted sampling within each group avoids generating the full Cartesian product. It prefers the closest attainable range, then minimizes edits for **一键优化** or avoids the previous outfit on a redraw when possible. A piece worn *n* times in the last 72 hours has relative weight 1 / (1 + 2*n*). **换一件** keeps the other categories fixed.

### Food

Cold weather filters out dishes tagged cold or iced, and hot weather filters out dishes tagged greasy or very hot. If no dish fits, the picker relaxes the filter and displays a warning. The latest rating for a dish sets its weight to 2 for **喜欢**, 1 for **一般**, or 0.5 for **不喜欢**. It is multiplied by 0.25 for a selection in the last 72 hours. Redrawing excludes the current dish if alternatives exist.

Use **添加** to add an item. Upload or replace dish photos with **配图**. They are compressed locally. Swipe left or focus a row and press Enter or Delete to reveal the delete action. Esc closes it. **管理** also supports editing, deleting and restoring the default list.

### Data and privacy

- Lists, photos, five recent draws and up to 30 confirmed choices per tab live in `localStorage` under `random-eat-wear-v2`. A separate `-check-in` key stores the last evening reminder date. Choices store names, identifiers and relevant outfit attributes, temperature and ratings. Photos are kept only in the dish list.
- Existing lists and draw history are preserved. Old draws do not count as confirmed choices. Confirming the same selection twice within five minutes reuses the last record. Removing a choice removes its feedback. Resetting a list replaces the items and their photos, but keeps the history.
- Browser storage belongs to the current origin and browser profile. Downloads and the hosted site may have separate histories. Clearing site data removes saved choices. If storage is blocked, the page can still run in memory.
- With permission, the browser sends coordinates to [Open-Meteo](https://open-meteo.com/) to fetch the weather. The app does not save coordinates or send your lists, photos or feedback to a server.

### Development

The site runs directly from the repository. To serve it locally:

```sh
python -m http.server 3000
```

Open http://localhost:3000. For tests and the offline build, use a current Node.js release. There are no npm packages to install.

```sh
node --test
node build.cjs
node build.cjs --check
```

| File | Role |
| --- | --- |
| `index.html`, `style.css`, `assets/` | Responsive UI, native dialogs, original SVG art, dark mode and reduced motion |
| `app.js` | Collection management, weather, storage, history and feedback UI |
| `recommend.js` | Whole-outfit selection, single-item swaps and minimum-change optimization |
| `preferences.js` | Stable IDs, confirmations, ratings, recent-use weighting and food selection |
| `tests/` | Node tests for the recommendation and preference logic |
| `build.cjs` | Inlines scripts, CSS and illustrations into `single-file.html` |

Regenerate and commit `single-file.html` with any change to the page or its runtime assets.

## License

MIT — see [LICENSE](LICENSE).
