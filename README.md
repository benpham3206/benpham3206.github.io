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

## Pseudocode

The last button in the dock opens the sentence behind each dock button and menu link. Change one, and the button does what it now says. A step the site cannot do shows as "Not built yet". Changes last until the page is reloaded.

The sentences are in `src/pseudo/site.txt`. `src/pseudo/words.js` holds the words the site knows. A sentence can only pick from that list, so nothing a visitor types runs as code. The menu links and the outside links stay plain links until someone changes their sentence.

## Layout

| Path | What |
| --- | --- |
| `src/bg/scene.js` | the WebGL world: aurora backdrop, floating glass keycaps and gems, bloom, lens pass |
| `src/bg/aurora.frag.glsl` | domain-warped aurora with ribbons, caustics and a cursor light |
| `src/bg/lens.frag.glsl` | chromatic aberration, vignette, film grain |
| `src/mascot/dew.js` | Dew: displaced glass sphere (ripples, frost mask), face, droplets, sparkles, behavior |
| `src/ui/liquid.js` | per-element SVG displacement maps for liquid-glass refraction (Chromium; others get frosted CSS) |
| `src/ui/ui.js` | clock, reveal, sheen and tilt, dock magnification, nav, speech bubble |
| `src/pseudo/` | what each button does, in plain sentences, and the reader that runs them |
| `src/widgets/` | chasm keyboard, live-stems synth, Touch Bar buddies, tides beach, Agent-37 log, LIDAR PAC-MAN, 3n + 1 coral |
