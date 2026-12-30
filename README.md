# What to Eat / Wear Today · random-eat-wear

[Live demo](https://fangyibai7-maker.github.io/random-eat-wear/) · [Offline single-file build](https://fangyibai7-maker.github.io/random-eat-wear/single-file.html)

**Pick a meal. Put together an outfit.** The picker filters by the
weather first, then draws at random from what fits. Everything is
computed in the browser — no account, no backend, no API key.

## How to use

1. Tap the weather button and enter the temperature by hand, or allow
   location access to fetch local weather. Drawing works without
   weather too.
2. Draw in **Eat** or **Wear**. Swap one dish or one garment, or redraw
   the whole outfit.
3. Tap **Just eat this** or **Just wear this** to record the choice you
   actually went with. Dishes and garments confirmed in the last
   72 hours become less likely to be drawn again. Merely redrawing
   only updates "Recently drawn".
4. Rate the result below it, or later under **Recent choices**. Tap a
   rating again to retract it. **My Preferences** shows your food
   tastes, your comfort adjustment, and a way to clear all ratings.
5. After 18:00, if today's confirmed outfit still has no rating,
   opening or returning to the page shows a one-time, in-page reminder.
   The page never sends push notifications.

### Try one-tap optimize

In **Wear**, set the temperature to 2°C, draw an outfit from the
default wardrobe, then change the temperature to 28°C. The new
suggestion lists exactly which pieces to change and how the warmth
score moves. The original outfit stays put until you confirm the
optimization. From a saved choice you can also tap **Try on with
today's weather**, as long as those pieces are still in your wardrobe.

For example, a grey hoodie, cream shirt, retro jeans, ankle boots and
a white backpack add up to 12 points. At 28°C, dropping the 3-point
hoodie brings the outfit into the recommended range, and the other
four pieces stay.

## How it works

A dependency-free picker for meals and outfits. Open `index.html` in a
modern browser, visit the [live app](https://fangyibai7-maker.github.io/random-eat-wear/),
or download `single-file.html` and open it offline. Manual weather and
local recommendations work offline. Automatic location usually requires
HTTPS or localhost.

### Outfits

Each garment has a category, a warmth score of 1–5 and optional weather
flags. Edit these under **Manage → Edit**. The selector filters each
category for rain, snow, wind, humidity, UV, heat and cold. It explains
when a category has no suitable piece. At 25°C or warmer, an outfit
with a top may omit outerwear.

| Temperature | Starting warmth range |
| --- | --- |
| Below 5°C | 16–25 |
| 5°C to below 15°C | 12–18 |
| 15°C to below 25°C | 8–14 |
| 25°C and above | 5–10 |

These scores are adjustable heuristics. A **Too cold** rating shifts
the target up one point. **Too hot** shifts it down one point.
**Just right** keeps the current adjustment. The accumulated shift
stays between −2 and +2. The app recalculates it from the retained
feedback whenever a rating changes.

The engine groups candidates by total warmth and the number of changed
categories. Weighted sampling within each group avoids generating the
full Cartesian product. It prefers the closest attainable range, then
minimizes edits for **one-tap optimize** or avoids the previous outfit
on a redraw when possible. A piece worn *n* times in the last 72 hours
has relative weight 1 / (1 + 2*n*). **Swap one item** keeps the other
categories fixed.

### Food

Cold weather filters out dishes tagged cold or iced, and hot weather
filters out dishes tagged greasy or very hot. If no dish fits, the
picker relaxes the filter and displays a warning. The latest rating
for a dish sets its weight to 2 for **Love it**, 1 for **Fine**, or
0.5 for **Not for me**. It is multiplied by 0.25 for a selection in
the last 72 hours. Redrawing excludes the current dish if alternatives
exist.

Use **Add** to add an item. Upload or replace dish photos with the
photo button. They are compressed locally. Swipe left, or focus a row
and press Enter or Delete, to reveal the delete action. Esc closes it.
A deleted item can be restored with **Undo**. **Manage** also supports
editing, deleting and restoring the default list.

### Accessibility

Controls are at least 44 px, dialogs have a labelled Cancel button as
well as a close button, and the draw card, lists and dialogs all work
from the keyboard. The interface follows the system light/dark
appearance and honours reduced motion and reduced transparency.

### Data and privacy

- Lists, photos, five recent draws and up to 30 confirmed choices per
  tab live in `localStorage` under `random-eat-wear-v2`. A separate
  `-check-in` key stores the last evening reminder date. Choices store
  names, identifiers and relevant outfit attributes, temperature and
  ratings. Photos are kept only in the dish list.
- Existing lists and draw history are preserved. Old draws do not count
  as confirmed choices. Confirming the same selection twice within five
  minutes reuses the last record. Removing a choice removes its
  feedback. Resetting a list replaces the items and their photos, but
  keeps the history.
- Browser storage belongs to the current origin and browser profile.
  Downloads and the hosted site may have separate histories. Clearing
  site data removes saved choices. If storage is blocked, the page can
  still run in memory.
- With permission, the browser sends coordinates to
  [Open-Meteo](https://open-meteo.com/) to fetch the weather. The app
  does not save coordinates or send your lists, photos or feedback to
  a server.

### Development

The site runs directly from the repository. To serve it locally:

```sh
python -m http.server 3000
```

Open http://localhost:3000. For tests and the offline build, use a
current Node.js release. There are no npm packages to install.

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

Regenerate and commit `single-file.html` with any change to the page or
its runtime assets.

## License

MIT — see [LICENSE](LICENSE).
