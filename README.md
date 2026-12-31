# Only 1% Reach the Core

**[▶ Play it free in your browser](https://aiwilltakeourjobs.github.io/core-breaker/)**

A 2D dig-down incremental game for [CrazyGames](https://www.crazygames.com), built with Phaser 4. You drill down through five zones, chain breaks into OVERDRIVE, get winched up when the fuel runs out, buy permanent upgrades, and dig deeper.

The repo and the internal id keep the old working title, "Core Breaker".

**Final cover: concept C** (testers' vote), polished: `covers/cover-landscape.png` (1920×1080), `covers/cover-portrait.png` (800×1200), `covers/cover-square.png` (800×800), plus `covers/cover-portrait-1080x1620.png` for the portrait video's first frame. Re-render with `/?capture=cover&concept=c&w=1920&h=1080&name=cover-landscape` (and the other sizes).

Covers: `npm run dev`, then open `/?capture=cover&concept=a&w=1920&h=1080&name=cover-a-landscape` (also 800×1200 `-portrait` and 800×800 `-square`). The dev server saves each PNG into `covers/`. Three concepts for the testers' vote: `a` the drill bursting through the strata, `b` "the long way down" (a deep cross-section, tiny pod, the core far below), `c` "almost there" (the pod breaking into the core chamber). The concept files `cover-{a,b,c}-*.png` are kept as voted; concept C's code has since been polished into the final cover.

Preview videos (CrazyGames listing, 18.7 s, silent): `npm run dev`, open `/?capture=video&w=1280&h=720&dir=landscape` and then `/?capture=video&w=720&h=1080&dir=portrait` (each writes 540 frames to `videos/frames/`, gitignored), then `node scripts/encode-video.mjs` (needs ffmpeg; `--cover a|b|c` uses a concept cover instead of the final one). Output: `videos/preview-landscape.mp4` (1920×1080) and `videos/preview-portrait.mp4` (1080×1620), starting on the final cover. The reel is scripted in `src/video.js`.

```bash
npm install
npm run dev       # http://127.0.0.1:8080 (CrazyGames SDK in 'local' mode with demo ads)
npm run build     # dist/ + release/only-1-percent-reach-the-core-<version>.zip, with the upload checks
npm run preview   # build, then serve dist/ (the exact upload)
node tools/balance-sim.mjs --table   # pacing and cost tables from src/data/balance.js
```

| Path | What |
| --- | --- |
| `docs/DESIGN.md` | Game design doc: loop, zones, upgrades, balance, ads, save schema, juice, onboarding |
| `docs/ASSETS.md` | Asset plan and license research |
| `src/data/balance.js` | All tunables (zones, upgrades, costs, effects), shared by the game and the sim |
| `src/save.js` | Save schema v1 through the SDK Data module, offline earnings, daily crate |
| `src/scenes/Base.js` | Surface: shop, daily crate, offline popup, settings, credits, DIG (midgame ad) |
| `src/scenes/Mine.js` | A run: generation, drilling, gems, hazards, Momentum/Overdrive, zones, winch |
| `src/scenes/Results.js` | Run results and the optional rewarded "2× gems" |
| `src/sfx.js` | Kenney sound effects, with a WebAudio synth fallback |
| `src/textures.js` | Code-made textures: pod, icons, cracks, glows |
| `src/cg.js` | CrazyGames SDK wrapper from the template |

Debug (off CrazyGames only): `window.cgDebug` exposes `game`, `base`, `mine`, `endRun()` and `fuel(n)`.

Assets: see `CREDITS.md`.

## Web version

https://aiwilltakeourjobs.github.io/core-breaker/ is this repo's `main` branch, built with `npm run build:web`: the same game without the CrazyGames SDK, ads or tracking. Progress is saved in the player's own browser.

To update it, merge a pull request to `main`; `.github/workflows/pages.yml` builds and publishes it in a minute or two. To see it first on your own computer: `npm run preview -- --web`.
