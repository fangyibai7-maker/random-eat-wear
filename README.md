# random-eat-wear

**Decide what to eat and what to wear — in one tap.**

A dependency-free web app that picks a meal and an outfit for you at random, then checks the outfit against today's weather. Built with plain HTML, CSS and JavaScript, styled to Apple's Human Interface Guidelines. No build step, no backend, no account.

**Live demo:** https://fangyibai7-maker.github.io/random-eat-wear/

## Features

- **Two tabs, one decision.** Switch between food and outfits; tap the big button and watch the pick roll in like a draw.
- **Your lists, your rules.** Add, remove and reset dishes and clothing items. Everything persists in your browser's local storage.
- **Photos for dishes.** Upload a photo per dish; it is compressed in-browser (max 480 px, JPEG 0.65) and stored locally with the list.
- **Outfits, built from pieces.** Clothing is managed as individual items by category — outerwear, top, bottoms/skirt, shoes, bag, other — and each draw assembles a full outfit from one item per category. Swap any single piece after the draw and the verdict updates instantly.
- **Warmth rating.** Every item carries a 1–5 warmth rating. The app totals the outfit's warmth and compares it with today's temperature:

  | Temperature | Suggested total warmth |
  | --- | --- |
  | Below 5 °C | 16–25 |
  | 5 °C to below 15 °C | 12–18 |
  | 15 °C to below 25 °C | 8–14 |
  | 25 °C and above | 5–10 |

  Below the range reads "too cold", above it "too hot", inside it "just right".
- **Weather-aware picks.** With your permission the app reads your location and fetches current conditions from [Open-Meteo](https://open-meteo.com/) — temperature, humidity, precipitation probability and amount, snowfall, wind speed and UV index. You can also enter the temperature and conditions manually. Draws then avoid items that don't fit the day: rain steers clear of light-coloured, easily dirtied pieces; snow requires waterproof, slip-resistant shoes and a waterproof outer layer; strong wind, high humidity, strong UV, heat and cold each apply their own filter. If a category has no suitable item, the filter relaxes for that category and says so.
- **Weather advice, not just a verdict.** Hot sun brings a sunscreen reminder; wind and dry air suggest moisturising; rain and snow bring their own tips.
- **Food follows the weather too.** Dishes can be flagged as cold/raw or iced, and as greasy or very hot. Cold days skip the first group, hot days skip the second.
- **Swipe to delete.** Swipe a row left to reveal a red Delete button, per Apple's swipe-action pattern. Keyboard users can focus a row and press Enter or Delete to reveal it, Esc to dismiss.
- **History.** Your last five picks are kept, per tab.

## Getting started

Open `index.html` directly in a browser, or serve the folder:

```sh
python3 -m http.server 3000
# then visit http://localhost:3000
```

`single-file.html` is a self-contained build of the same app (CSS and JS inlined, script at the end of `<body>`) — handy for sharing as one file.

## Project structure

```
index.html        Markup and layout
style.css         Styling, Apple HIG tokens, light/dark via color-scheme
app.js            All application logic (state, storage, weather, draw, gestures)
single-file.html  Standalone build, regenerated after every change
```

No frameworks, no dependencies, no bundler. The app runs entirely in the browser.

## Data and privacy

- All lists, photos and history live in your browser's `localStorage` under the key `random-eat-wear-v2`. Nothing is uploaded anywhere.
- Location is used only to fetch the weather for the current session; it is never stored or sent to any server other than Open-Meteo.
- Clearing site data erases your lists. In some in-app browsers local storage is unavailable; the app then says so once and keeps working in memory for that session.
- Upgrading from v1 migrates your old lists automatically and leaves the old data untouched.

## Design notes

- System font stack and semantic colours; follows the system light/dark appearance.
- Segmented control for the two tabs, grouped lists, prominent draw button, glass toolbar.
- Minimum 44 px touch targets; draw results announced via `aria-live`; reduced-motion and reduced-transparency preferences respected.

## License

MIT — see [LICENSE](LICENSE).
