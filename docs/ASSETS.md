# Only 1% Reach the Core: asset plan

**Status:** research only. **Nothing has been downloaded.** Each download in §5 needs the user's OK first.
**Researched:** 2026-12-12. Licenses were read on each source page, either the pack page itself or the site's license page.

## Caveats
* **Kenney download sizes** are not shown on kenney.nl. Sizes marked *(OGA)* come from OpenGameArt mirror zips, and *(itch)* from kenney-assets.itch.io, so the current zips may differ a little.
* **Kenney sprite names** come from public GitHub mirrors of older pack versions. We check them against the real zip after download.
* **Pixabay music:** the site blocked automated reading, so there are no specific Pixabay tracks here. Its license is summarised in §3.

## Decision: one style family, flat vector (Kenney)

**Recommended look: flat, un-outlined Kenney vector art at 128 px, drawn at 64 px on a 16:9 Phaser grid, with code-made lighting and juice on top.**

**Why:**
* **Kenney Voxel Pack** is the only free pack with all of these in one consistent style and one size (128×128):
  * square, diggable blocks
  * ore-in-rock tiles
  * lava, ice, snow and brick
  * a pickaxe tier ladder
* Kenney's Industrial, Space Shooter, UI Sci-Fi and Particle packs share that flat look.
* Everything is CC0: no credit is needed, and we can tint, recolour and combine freely.

**Style rules that keep it consistent:**
* Use flat, un-outlined sprites only. Prefer **UI Pack Sci-Fi** over UI Pack 2.0, whose thick outlines would clash.
* Each zone gets one palette via Phaser tint and colour-matrix, applied to the same base tiles. The base tiles carry the shapes; code carries the mood: additive glow, vignettes, heat haze and the heartbeat pulse.
* Gems shown flying in the air are all one sprite family (Voxel `ore_*`), recoloured per zone.

**Alternative B (pixel art)**, listed in §4. It has less coverage, and the best pixel pack is a side-view dig game whose look is close to the genre classic. We'd have to work harder to look original, so it is **not recommended**.

---

## 1. Recommended set

### 1a. Visuals

| # | Asset | URL | License (as read) | Approx. size | What we use it for |
|---|---|---|---|---|---|
| V1 | **Kenney Voxel Pack** (190 assets, 128 px) | https://kenney.nl/assets/voxel-pack | "CC0 License" (CC0 1.0); Kenney support: "free to use them, even in commercial projects", attribution not required | ~1.3 MB zip (OGA) | **The core of the mine.** Block tiles for every zone, ore-in-rock blocks, gem/ore pickups, pickaxe icons for Drill Bit tiers, debris squares, surface sky. |
| V2 | **Kenney Platformer Pack Industrial** (110) | https://kenney.nl/assets/platformer-pack-industrial | CC0 | ~0.5–1 MB *(estimate)* | Surface rig and base: metal blocks, hazard-stripe beams, pipes, warning lights. A **circular saw blade** becomes the spinning drill head. |
| V3 | **Kenney Space Shooter Remastered** (295) | https://kenney.nl/assets/space-shooter-remastered | CC0 | ~1.1 MB (OGA) | **Drones** (`ufo*`, tinted), meteor chunks as big debris, power-up glyphs (fuel cell), laser glows. |
| V4 | **Kenney Space Shooter Extension** (270) | https://kenney.nl/assets/space-shooter-extension | CC0 | ~2.8 MB (OGA) | **Pod body** built from rocket and part pieces (`spaceParts_*`, `spaceRocketParts_*`). Station and building modules for the base. Heartcore tech props. |
| V5 | **Kenney UI Pack: Sci-fi 2.0** (740 PNG; the zip is named `kenney_ui-pack-space-expansion.zip`) | https://kenney.nl/assets/ui-pack-sci-fi | CC0 | ~1 MB | Shop cards, panels with header tabs, buttons, the **fuel gauge** and Momentum bars, cursors. |
| V6 | **Kenney Particle Pack** (80, 512 px, white) | https://kenney.nl/assets/particle-pack | CC0 | ~9.8 MB zip (OGA). We ship about 12 textures scaled to 64–128 px, ≈ 150 KB. | Dust, sparks, embers, glow flares, magic swirls (OVERDRIVE), scorch marks (cracks), stars (Lucky Strike). |
| V7 | **Kenney Smoke Particles** (70) | https://kenney.nl/assets/smoke-particles | CC0 | ~13.2 MB zip (OGA). We ship about 8 frames, ≈ 150 KB. | Exhaust puffs, the Blast Charge explosion, steam on lava hits. |
| V8 | **Kenney Light Masks** (150) | https://kenney.nl/assets/light-masks | CC0 | ~1–3 MB *(estimate)* | Headlamp cone and soft glow masks for the darkness-at-depth look and the crystal/lava glow. |
| V9 | **Kenney Game Icons** (105) | https://kenney.nl/assets/game-icons | CC0 | ~1 MB (OGA) | Settings, pause, sound/music on/off, home, info. |
| V10 | **Kenney Input Prompts** (1,500, 64 px) | https://kenney.nl/assets/input-prompts | CC0 (itch also: "CC0 1.0 Universal") | ~4.8 MB (itch) | Tutorial glyphs: arrow keys and WASD, mouse hold, touch hold, Space and R keys. |
| V11 | **CraftPix Free Crystal Caves 2D Platformer Tileset** (128 px vector) | https://craftpix.net/freebies/free-crystal-caves-2d-platformer-tileset/ | CraftPix Freebie license: commercial use OK; "No attribution … required"; may modify; **may not resell or redistribute the source art**; **no AI or ML use** | not shown (est. 5–15 MB with AI/EPS sources) | **Zone 2 crystal clusters** and the cave background. Voxel has no crystal clusters. Flatten and desaturate them to match the Kenney look. **Needs a free CraftPix account** (the user signs in). We ship only the PNGs we use. |
| V12 | **game-icons.net upgrade icons** (15 SVGs) | https://game-icons.net (individual URLs in §5) | **CC BY 3.0**. Credit line: "Icons made by Lorc, Delapouite, sbed, Skoll, Faithtoken. Available on https://game-icons.net" | ~2–5 KB each | Single-colour silhouettes for the 15 upgrade cards (drill, jerrycan, magnet, gem, drone, lift, crate, clover/bolt, shield, radar, snowflake/coolant, bomb, overclock, canister). **This set requires a credits screen.** |

**Optional V13: Kenney Puzzle Pack 2** (https://kenney.nl/assets/puzzle-pack-2, CC0, ~4 MB). Glossy gem shapes for the Zone 2 Resonance crystals. Its outlines are slightly thicker, so use it only if V11 is declined.

### 1b. Audio

| # | Asset | URL | License (as read) | Approx. size | What we use it for |
|---|---|---|---|---|---|
| A1 | **Kenney Impact Sounds** (130 ogg) | https://kenney.nl/assets/impact-sounds | CC0 | ~1.0 MB | Block breaks by material: `impactMining_000–004` (stone), `impactSoft_*` (soil), `impactGlass_*` (crystal), `impactMetal_*` and `impactPlate_*` (Heartcore chitin, seals), snow footsteps (ice). |
| A2 | **Kenney Interface Sounds** (100 ogg) | https://kenney.nl/assets/interface-sounds | CC0 | ~0.8 MB (OGA) | UI clicks and hover, `confirmation_*` (purchase), `error_*` (can't afford, fuel low), `glass_*` (gem ding, pitch-shifted), `tick_*` (Momentum pips). |
| A3 | **Kenney Sci-fi Sounds** (70 ogg) | https://kenney.nl/assets/sci-fi-sounds | CC0 | ~5.9 MB (loops are large; we ship about 6 files) | `explosion_crunch_*` (Blast), `low_frequency_explosion` (seal break), `space_engine_small` and `force_field` (drone whir), `engine_circular` (backup drill hum). |
| A4 | **Kenney Music Jingles** (85 ogg) | https://kenney.nl/assets/music-jingles | CC0 | ~1.25 MB | Zone-unlock fanfare, run-end, NEW BEST and daily crate stings (Steel or NES set, one set for consistency). |
| A5 | **Kenney Digital Audio** (60 ogg) | https://kenney.nl/assets/digital-audio | CC0 | ~0.5 MB | `power_up_*` (OVERDRIVE, upgrade), `low_three_tone` (fuel 10%), `phaser_up` (winch whoosh layer). |
| A6 | **Freesound "Futuristic Drill Machine"** by IENBA (0:25.6 WAV) | https://freesound.org/people/IENBA/sounds/611356/ | "Creative Commons 0" | ~2–4 MB WAV; we ship a 2 s loop as ogg, ~40 KB | **The drill loop**, pitch-shifted by drill power. Freesound needs a free login (the user signs in). |
| A7 | **Freesound "Lava Loop 1"** by Fission9 (0:20, "Loops perfectly") | https://freesound.org/people/Fission9/sounds/474849/ | "Creative Commons 0" | ~2–3 MB WAV; ~150 KB as ogg | Lava bubbling in Cinder Veins. |
| A8 | **Music: "Funk Game Loop"**, Kevin MacLeod (0:57, a loop) | https://incompetech.filmmusic.io/song/3787-funk-game-loop/ | **CC BY 4.0**. Credit: `"Funk Game Loop" Kevin MacLeod (incompetech.com) Licensed under Creative Commons: By Attribution 4.0 https://creativecommons.org/licenses/by/4.0/` | ~1.4 MB mp3; ~700 KB at 96 kbps | Surface and shop music. |
| A9 | **Music: "Mining by Moonlight"**, Kevin MacLeod (3:24, 160 bpm, bouncy and grooving) | https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1200089 | **CC BY 4.0** (credit line as above, with this title) | ~8 MB mp3; ~2.4 MB at 96 kbps | Dig music. Low-pass and high-pass filters give each zone's mood. Loop points must be checked by ear. |

**Credit-free music alternative (CC0):**
* **"Exploration Theme"** by CleytonKauffman. "Loops seamlessly: Yes", 2:14. https://opengameart.org/content/exploration-theme. The zip is **32.5 MB** (WAV/OGG/FLAC).
* **"Crystal Cave (song18)"** by cynicmusic. "Easy for perfect loop", mp3 535 KB. https://opengameart.org/content/crystal-cave-song18. The author asks for a credit even though CC0 doesn't require one.

Pick these if you'd rather not lean on the well-known MacLeod catalogue (see open questions).

### 1c. Font

| # | Asset | URL | License (as read) | Size | Use |
|---|---|---|---|---|---|
| F1 | **Lilita One** (Google Fonts) | https://fonts.google.com/specimen/Lilita+One (file: github.com/google/fonts/tree/main/ofl/lilitaone) | **SIL OFL 1.1**, with Reserved Font Name "Lilita" | `LilitaOne-Regular.ttf` ~28 KB | All UI text, numbers and the logo base. It is chunky, rounded and very readable at small sizes. Ship the **unmodified TTF** with its `OFL.txt`, loaded via a local `@font-face`. Because of the reserved name, don't subset or rename it. |

**Backup:** Bungee (OFL, no reserved name, so it can be subset to WOFF2), ~119 KB.

---

## 2. Which zone each source covers

| Zone | Base tiles (V1 Voxel) | Extras | Made in code |
|---|---|---|---|
| 1 Rustroot Crust | `dirt`, `dirt_grass` (top row), `gravel_dirt`, `stone`, `rock` (boulder), `stone_coal`, `stone_iron` → Copper, `stone_silver` → Silverite | V2 pipes as buried scrap, V1 sky and clouds for the surface | Strata parallax (tinted dirt tiles at 50% alpha), root decals |
| 2 Prism Caverns | `greystone` (shale), `glass` (crystal block, tinted in 3 colours), `stone_diamond` → Prismite, `greystone_ruby` → Amethyne | **V11 crystal clusters**, cave background | Additive glow under crystals, Resonance shard particles |
| 3 Cinder Veins | `redstone` (basalt, darkened), `redsand`, `lava`, `stone_gold` → Ember garnet (tinted) | V6 `fire_*`, `flame_*`, `spark_*` | Lava flow tween, heat-haze shader, emissive cracks overlay |
| 4 Rimefrost Vault | `ice`, `snow`, `stone_snow`, `brick_grey` (ruin brick), `greystone` (permafrost), `stone_diamond` → Runecut sapphire | V2 panels tinted icy as "dead machines", V4 station parts as frozen ruins | Snow dust particles, frost tint, glyph glow |
| 5 The Heartcore | `redstone_emerald`, `glass`, `cotton_*` and `redstone` tinted magenta and teal | V4 parts as alien growths, V3 meteors as chitin plates | **Most code-heavy zone:** heartbeat vignette, pulsing vein glow (sine tint), void pocket shader |

---

## 3. Sources checked and not chosen (with reasons)

| Source | License (as read) | Why not |
|---|---|---|
| Kenney Platformer Pack Remastered (ex-Redux) https://kenney.nl/assets/platformer-pack-remastered | CC0 | Edge-based platform terrain, not square diggable blocks; no ores. We may still pull `lava`/`lavaTop_*` and `gem*` sprites if Voxel lava looks flat. |
| Kenney New Platformer Pack https://kenney.nl/assets/new-platformer-pack | CC0 | Thick-outline style that clashes with the flat set; no ores. |
| Kenney UI Pack 2.0 https://kenney.nl/assets/ui-pack | CC0 | Outlined style; UI Sci-Fi fits better. |
| Kenney pixel packs (Pixel Platformer, 1-Bit, Tiny Dungeon) | CC0 | 16–18 px pixel art with no ores, lava or crystals. |
| Kenney Fonts https://kenney.nl/assets/kenney-fonts | CC0 | Pixel and techno faces, not chunky enough for a casual cover look. |
| CraftPix Gems Games GUI https://craftpix.net/freebies/gems-games-gui/ | CraftPix Freebie | Glossy cartoon UI that clashes with UI Sci-Fi. |
| pzUH / gameart2d CC0 vector tilesets (OpenGameArt: Winter, Sci-fi, Free Platformer) | CC0 | Nice 128 px vector art, but edge-based platform tiles in a different shading style. Spare option for Zone 5 decor. |
| itch packs tagged "AI Assisted" (Sownddddd Mining Icons, StewV Minerals, Worlds Without End Cave & Mine) | commercial OK | **Excluded:** AI-assisted art, licenses that limit redistribution, and a style mismatch. |
| itch packs showing no license text (Mountain Heart, 16Bit Miner, Mines & Caves 16x16) | not stated | **Excluded:** no verifiable license. |
| Pixabay Music https://pixabay.com/service/terms/ | Pixabay Content License: use in a game is allowed, no attribution needed, but you "cannot sell or distribute the Content … on a Standalone basis"; some tracks are registered with Content ID | No tracks could be reviewed (the site blocks automated reading). An HTML5 build exposes the raw audio files, and Content ID claims could hit streamers. We'd only use it if you pick tracks yourself. |
| CC-BY OpenGameArt art (Ansimuz Grotto Escape II, Colorful Gem Crystals, LudicArts Volcano, Drilling Rig) | CC-BY / BY-SA | Attribution or share-alike burden, and different styles. |

---

## 4. Alternative B: pixel-art set (not recommended)

| Asset | URL | License | Size | Covers |
|---|---|---|---|---|
| Mining Pixel Game Asset (acdrnx) | https://opengameart.org/content/mining-pixel-game-asset | CC0 | 5.7 MB | A side-view dig grid with ores, a surface base and a rocket. **It looks very close to the classic fuel-and-dig game, which is an originality risk.** |
| OPP2017 Cave and mine cart (Hapiel), 32 px | https://opengameart.org/content/opp2017-cave-and-mine-cart | CC0 among several license options | 195 KB | Crystals, cave rock |
| Various stones and ore/gem veins 16x16 (Senmou) | https://opengameart.org/content/various-stones-and-oregem-veins-16x16 | CC0 | 22 KB | Ores |
| 2D Platformer Volcano Pack 1.1 and Snow Pack (Tio Aimar) | https://opengameart.org/content/2d-platformer-volcano-pack-11 | CC0 | 0.8 MB each | Lava and ice zones |
| Minery Icons (thekingphoenix) | https://opengameart.org/content/minery-icons | CC0 | 9 KB | Pixel drill, picks, TNT, gems |

The tile sizes are mixed (16 and 32 px), the authors differ, and nothing covers the alien zone. This set would need much more re-pixelling to look like one game.

---

## 5. Exact downloads to approve

**Rules for every download:**
* Each zip goes into its own new folder under `core-breaker-prep/_downloads/<pack>/`, which is never committed and never shipped.
* We extract only the files listed into the game repo's `assets/`.
* Every source and license is logged in `CREDITS.md`.
* **Kenney:** the kenney.nl Download button may show a "donate" page first. We choose the free download (no payment).

| # | File | From | Approx. size | Sign-in? | Files we will keep |
|---|---|---|---|---|---|
| D1 | `kenney_voxel-pack.zip` | https://kenney.nl/assets/voxel-pack | ~1.3 MB | no | ~35 tiles (the §2 tiles plus `_alt` variants), `ore_*` ×7, `pick_*` ×5, `square_*` debris |
| D2 | `kenney_platformer-pack-industrial.zip` | https://kenney.nl/assets/platformer-pack-industrial | ~1 MB (est.) | no | saw blade, ~10 metal/beam/pipe/light tiles for the rig |
| D3 | `kenney_space-shooter-remastered.zip` | https://kenney.nl/assets/space-shooter-remastered | ~1.1 MB | no | `ufo*` ×4, 4 meteors, 2 power-ups, 2 laser glows |
| D4 | `kenney_space-shooter-extension.zip` | https://kenney.nl/assets/space-shooter-extension | ~2.8 MB | no | ~10 rocket and part pieces for the pod, ~6 station modules |
| D5 | `kenney_ui-pack-sci-fi.zip` | https://kenney.nl/assets/ui-pack-sci-fi | ~0.8 MB | no | ~20 panels, buttons and bars |
| D6 | `kenney_particle-pack.zip` | https://kenney.nl/assets/particle-pack | ~9.8 MB | no | ~12 textures, downscaled |
| D7 | `kenney_smoke-particles.zip` | https://kenney.nl/assets/smoke-particles | ~13.2 MB | no | ~8 frames, downscaled |
| D8 | `kenney_light-masks.zip` | https://kenney.nl/assets/light-masks | ~1–3 MB (est.) | no | 3–4 masks |
| D9 | `kenney_game-icons.zip` | https://kenney.nl/assets/game-icons | ~1 MB | no | ~8 icons |
| D10 | `kenney_input-prompts.zip` | https://kenney.nl/assets/input-prompts | ~4.8 MB | no | ~12 glyphs (arrows, WASD, Space, R, mouse-hold, touch-hold) |
| D11 | Free Crystal Caves tileset zip | https://craftpix.net/freebies/free-crystal-caves-2d-platformer-tileset/ | ~5–15 MB (est.) | **yes, CraftPix account (the user signs in)** | ~10 crystal and cluster PNGs, 1 background. No .ai/.eps kept. Never shown to AI tools: we only place and tint these PNGs in the engine, and Claude won't view the image content. |
| D12 | 15 SVGs from game-icons.net: [drill](https://game-icons.net/1x1/delapouite/drill.html), [jerrycan](https://game-icons.net/1x1/delapouite/jerrycan.html), [cut-diamond](https://game-icons.net/1x1/lorc/cut-diamond.html), [gas-pump](https://game-icons.net/1x1/delapouite/gas-pump.html), [magnet](https://game-icons.net/1x1/lorc/magnet.html), [delivery-drone](https://game-icons.net/1x1/delapouite/delivery-drone.html), [plain-arrow](https://game-icons.net/1x1/delapouite/plain-arrow.html) (lift), [mine-wagon](https://game-icons.net/1x1/delapouite/mine-wagon.html) (cargo), [lightning-arc](https://game-icons.net/1x1/lorc/lightning-arc.html) (lucky strike), [shield](https://game-icons.net/1x1/sbed/shield.html), [radar-sweep](https://game-icons.net/1x1/lorc/radar-sweep.html), [ice-cube](https://game-icons.net/1x1/lorc/ice-cube.html) (coolant), [fire-ring](https://game-icons.net/1x1/lorc/fire-ring.html) (blast), [cog](https://game-icons.net/1x1/lorc/cog.html) (overclock), [fuel-tank](https://game-icons.net/1x1/delapouite/fuel-tank.html) (reserve) | game-icons.net | ~50 KB total | no | all 15, recoloured white |
| D13 | `kenney_impact-sounds.zip` | https://kenney.nl/assets/impact-sounds | ~1 MB | no | ~15 ogg |
| D14 | `kenney_interface-sounds.zip` | https://kenney.nl/assets/interface-sounds | ~0.8 MB | no | ~10 ogg |
| D15 | `kenney_sci-fi-sounds.zip` | https://kenney.nl/assets/sci-fi-sounds | ~5.9 MB | no | ~6 ogg |
| D16 | `kenney_music-jingles.zip` | https://kenney.nl/assets/music-jingles | ~1.25 MB | no | ~5 ogg (one instrument set) |
| D17 | `kenney_digital-audio.zip` | https://kenney.nl/assets/digital-audio | ~0.5 MB | no | ~5 ogg |
| D18 | `611356__ienba__futuristic-drill-machine.wav` | https://freesound.org/people/IENBA/sounds/611356/ | ~2–4 MB | **yes, Freesound account** | a 2 s loop, re-encoded |
| D19 | `474849__fission9__lava-loop-1.wav` | https://freesound.org/people/Fission9/sounds/474849/ | ~2–3 MB | **yes, Freesound account** | re-encoded loop |
| D20 | `Funk Game Loop.mp3` | https://incompetech.filmmusic.io/song/3787-funk-game-loop/ | ~1.4 MB | no | re-encoded at 96 kbps |
| D21 | `Mining by Moonlight.mp3` | https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1200089 | ~8 MB | no | re-encoded at 96 kbps |
| D22 | `LilitaOne-Regular.ttf` + `OFL.txt` | https://github.com/google/fonts/tree/main/ofl/lilitaone | ~32 KB | no | both, unmodified |

**Totals:**
* **Total download:** about **70–85 MB**.
* **Shipped in the build:** about **4–6 MB**: one texture atlas per zone plus a UI atlas, one audio sprite, and two music files. That is well under the 20 MB limit and fits the < 10 s load target.

---

## 6. Gaps filled with code-made effects or compositing

| Gap | Plan |
|---|---|
| **No drill-pod sprite anywhere** | Combine V4 rocket and part pieces (body and cockpit) with the V2 saw blade as the drill head, spun in code. Add a V1 `minecart` lower half or tread bits, and a headlamp from V8. Assemble it once into one atlas frame and keep the parts separate for animation (bit spin, tread roll, exhaust). |
| Block crack stages | Code-drawn crack overlays: 3 procedural polyline stages, generated once to a RenderTexture. V6 `scorch_*` can serve as a fallback. |
| Crystal clusters (Zone 2) | V11. If it is declined: V1 `glass` and `ice` tinted, plus V13 gems plus additive glow. |
| Heartcore terrain (Zone 5) | Tint V1 tiles magenta and teal, add a sine-pulsed emissive overlay and a vein decal drawn in code. |
| Seal bands | Use the next zone's base tile darkened, with riveted V2 strips and code cracks that leak the next zone's glow. |
| Lava flow, heat haze, void pockets | Phaser tweens and a small pipeline shader (heat-haze displacement); void pockets are a radial-gradient RenderTexture. |
| Fuel cell pickup | A V3 power-up (bolt) recoloured green inside a V1 `glass` tile. |
| Logo / cover title | Lilita One set in code with a bevel, gradient and a crack through the "O". Exported from the `?capture=cover` scene. |
| All juice | Particles, screen shake, hit-stop, tweens and the Momentum/OVERDRIVE effects (DESIGN.md §9). |

---

## 7. Credits screen and `CREDITS.md`

A credits screen is **required**, for the game-icons.net CC BY 3.0 icons and the MacLeod CC BY 4.0 music.

**Required credits:**
* Kenney (CC0, credit optional but nice)
* Freesound authors IENBA and Fission9 (CC0, optional)
* game-icons.net authors Lorc, Delapouite and sbed
* Kevin MacLeod, track lines
* Lilita One (OFL, copyright line copied from its `OFL.txt`)
* CraftPix (no credit required; listed per our own rule in GAMES-TODO)

**Avoiding the credits screen:** possible only by drawing our own upgrade icons and choosing the CC0 music alternative. Not worth it: a small "Credits" button in Settings is enough.
