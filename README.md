# benpham-site

Ben Pham's personal site: a three.js world behind liquid-glass UI, with Dew, a glass orb mascot you can play with.

## Deploy

Pushes to `main` build and publish to GitHub Pages via `.github/workflows/pages.yml`. Open items (blog, domain name) are in [TODO.md](TODO.md).

## Run

```
npm install
npm run dev      # http://localhost:5174
npm run build    # static site in dist/
```

Add `?at=HH` to preview the palette for another hour of the day (night, dawn, day, dusk).

## Dew

| Do this | Dew does |
| --- | --- |
| move the cursor | eyes and face follow it |
| hover | jiggles, happy eyes, blushes |
| click | ripple from where you clicked, hop, sparkles |
| drag and let go | flies, bounces off the edges; a hard throw splashes it into droplets that flow back together |
| double-click (or ❄ in the dock) | toggles liquid ↔ frosted; frost spreads from the spot you clicked |
| leave it alone for 25 s | frosts over and falls asleep |
| type `hi` | says hi back |
| type anywhere | small ripples |
| scroll past the hero | floats down to a corner of the page |
| 🎉 in the dock, or the Konami code | party mode |

## Opening

The words show with the style sheet alone. The 3D world and Dew load after the page is drawn, and a press on one of Dew's buttons before then is kept. Without WebGL, or when a file does not arrive, the page keeps a painted sky and Dew's buttons say why nothing moves. The fonts load beside the page and never hold it back.

## Speed

The floor is 30 even pictures a second on an iPhone 11. The page never asks which phone it is. While nobody sees them yet, it times a few pictures of the world and starts on the step of `STEPS` in `src/pace.js` that fits. Later it changes the step only when a quarter of the last 1.5 seconds was slow, and only while something moves, so nobody sees it happen. A lighter step draws the scene coarser behind the same film grain, and from the fourth step on it draws 30 pictures a second instead of 60. After 20 quiet seconds it tries one step finer. A step that failed twice stays off until the page is opened again.

Add `?look=full` to always get the finest pictures. A browser that needs more than 250 ms for one picture gets the painted sky without Dew.

| One picture on an M3 Max, graphics chip only | Before | Now |
| --- | --- | --- |
| phone, 414 × 896 points | 2.4 ms | 0.5 ms |
| desktop, 1440 × 900 points | 10.2 ms | 2.2 ms |

What to keep in mind when you add something:

- Tiles draw only while they are on the screen (`whileSeen` in `src/widgets/tiles.js`).
- Setting the size of a canvas empties it. Do it in the same step as the next drawing.
- The aurora is painted at half size, once for each picture, and the scene and the glass both read that.
- Lights stay in the scene all the time. One that comes or goes makes every glass shader start over.
- With reduced motion everything stands still and nothing is drawn until something changes. `calm` in `src/calm.js` says so. What a visitor sets going must come to rest: `busy` in `scene.js` and `dew.js` says when.
- The browser may take the graphics memory back at any moment. During the start Dew then comes later, once it is given back.

## Pseudocode

The last button in the dock opens the sentence behind each dock button and menu link. Change one, and the button does what it now says. A step the site cannot do shows as "Not built yet". Changes last until the page is reloaded.

The sentences are in `src/pseudo/site.txt`. `src/pseudo/words.js` holds the words the site knows. A sentence can only pick from that list, so nothing a visitor types runs as code. The menu links and the outside links stay plain links until someone changes their sentence.

## Layout

| Path | What |
| --- | --- |
| `src/pace.js` | how finely the world is drawn, from how long its pictures take |
| `src/bg/scene.js` | the WebGL world: aurora backdrop, floating glass keycaps and gems |
| `src/bg/finish.js` | bloom, film tone and lens, in one pass |
| `src/bg/aurora.frag.glsl` | domain-warped aurora with ribbons, caustics and a cursor light |
| `src/bg/lens.frag.glsl` | film tone, chromatic aberration, vignette, film grain |
| `src/mascot/dew.js` | Dew: displaced glass sphere (ripples, frost mask), face, droplets, sparkles, behavior |
| `src/ui/liquid.js` | per-element SVG displacement maps for liquid-glass refraction (Chromium; others get frosted CSS) |
| `src/ui/ui.js` | clock, reveal, sheen and tilt, dock magnification, nav, speech bubble |
| `src/pseudo/` | what each button does, in plain sentences, and the reader that runs them |
| `src/widgets/` | chasm keyboard, live-stems synth, Touch Bar buddies, tides beach, Agent-37 log, LIDAR PAC-MAN, 3n + 1 coral |
