# Only 1% Reach the Core: game design document (v1)

*Name chosen by the user on 2026-12-12. "Core Breaker" was the working title, and the repo still uses it.*

**Elevator pitch.** You pilot a tethered drill pod down through a living planet. Hold to drill, chase glittering ore, chain fast breaks into OVERDRIVE, and get winched back up when the fuel runs dry. Spend your gems on permanent upgrades, then break through the next seal into a stranger zone. One more run, one more metre.

| | |
|---|---|
| Genre | 2D dig-down incremental (active runs plus light idle) |
| Platform | CrazyGames, HTML5 (Phaser), desktop and mobile web |
| Aspect | Responsive, both orientations. The logical size follows the screen: about 1.5 game px per CSS px, short side 480–720 (desktop 16:9 = 1280×720), long side matches the screen's shape. Portrait vs landscape comes from the aspect ratio. Text ≥ 17 game px (~11 CSS px on phones), buttons ≥ 46 CSS px, inside the safe area. Rotating re-lays out in place (a run keeps its state). See `src/config.js`. |
| Inputs | Mouse, keyboard, touch (all three fully supported, no gamepad needed) |
| Session target | 10+ minutes for the first session; 3–5 minute return visits for offline and daily rewards |
| Rating | PEGI 12 compatible: no blood, no creatures harmed, no gambling mechanics (the daily crate has a fixed, visible reward) |
| Language | English (all strings in one `strings.js` so more languages are easy later) |

Balance numbers in this doc come from [`tools/balance-sim.mjs`](../tools/balance-sim.mjs). Run `node tools/balance-sim.mjs --table` to reprint them. The game should import the same `CFG`, `ZONES` and `UPGRADES` objects so the doc, the sim and the game never drift apart.

---

## 1. Moment-to-moment loop

```
hold direction ──► drill spins up (0.1 s) ──► block cracks (3 stages) ──► block shatters
      ▲                                                                       │
      │                                    debris + dust + shake + crunch ◄───┤
      │                                    ore? gems burst out, arc, magnet ◄─┘
      │                                    in, counter ticks with a pop
      └──── steer toward the next glint ◄── Momentum pip fills (break within 0.6 s)
                                            12 pips = OVERDRIVE (3 s, 1.75× drill speed)
```

* **The pod** sits on a 13-column shaft of 64 px blocks (832 px wide, centred). The side walls are unbreakable bedrock, decorated per zone. The camera keeps the pod about 35% from the top of the screen so the player sees ~7 rows ahead.
* **Drilling.** Holding a direction into a block deals `drillPower` damage per second. A block breaks after `HP / drillPower` seconds, but never faster than 0.07 s, so every break stays readable. Cracks show at 33/66% damage.
* **Movement.** Moving into an empty tile takes 0.13 s (Treads upgrade makes it faster). With empty space below, the pod falls, with a little squash on landing.
* **Fuel** burns 1 unit per second only while the motor runs (drilling, driving or hopping). Standing still and falling are free, so players can stop and plan. Hazards take fuel in chunks.
* **Ore and gems.** Ore blocks burst into 3–6 gem sprites that arc out and then home in on the pod (Gem Magnet widens the pickup radius and adds gem value). Gems that are not picked up fly to the pod by themselves, so none are lost.
* **Momentum / OVERDRIVE** (the skill layer). Every block broken fills a pip, as long as the player hasn't stopped drilling for more than 0.6 s (time spent drilling or falling doesn't count). At 12 pips you get OVERDRIVE for 3 s: 1.75× drill speed, +25% gem value, a glowing drill, sparks and a camera kick. Stopping or wandering for more than 0.6 s drains one pip every 0.3 s. Good players keep chaining by picking soft blocks and never letting go. *(Tuned in the build: the first version used "0.6 s between breaks", which hard blocks made almost impossible to chain.)*
* **Special blocks** appear in every zone:
  * **Fuel Cell** (about 1 in 120 blocks): +15% of the tank. It makes runs exciting and rewards side digging.
  * **Geode**: 3× HP, bursts into 10–15 gems.
  * **Boulder / zone hard block**: 6× HP and drops nothing. It is there to make the player route around it.
  * **Seal band**: 2 rows at every zone border with 5× HP and a unique look. Breaking it is the zone-unlock moment (see Juice).

### Controls

| Action | Keyboard | Mouse | Touch |
|---|---|---|---|
| Drill / drive down | ↓ or S (hold) | Hold left button below the pod | Hold a finger below the pod |
| Drill / drive left or right | ← → or A D (hold) | Hold left button left or right of the pod | Hold a finger left or right of the pod |
| Hop up one tile (into an open tile) | ↑ or W | Hold above the pod | Hold above the pod |
| Blast Charge (3×3, once unlocked) | Space | Click the Blast button | Tap the Blast button (bottom right, 96 px) |
| Recall early (keep all gems) | R | Click Recall | Tap Recall (bottom left, 96 px) |
| Pause / settings | Esc or P | Click ⚙ | Tap ⚙ |
| Skip winch ride or results count-up | Any key | Click | Tap |

For pointer input, the direction is the angle from the pod to the pointer, split into four 90° sectors. Down gets a slightly wider sector (110°) because it is the main action. Holding anywhere works, so it plays well one-handed on a phone. While the pointer is held, a direction arrow above the pod shows the chosen direction.

---

## 2. Run structure

1. **Base (surface).** The pod sits on the drill rig. On the right is the upgrade shop with large cards. In the middle is the big **DIG** button. On the left are the daily crate (when ready), a best-depth plaque and settings. Hitting DIG starts the run.
2. **Drop.** The rig opens and the pod drops. With Express Lift it rides the lift straight down to a share of the best depth (no gems from skipped rows) in about 1 s.
3. **Dig** until the fuel runs out, or press Recall.
4. **Winch.** At 0 fuel the pod sputters and the tether goes taut. The camera whooshes up through every zone passed while the depth counter spins down (2 s, skippable).
5. **Results card.** Depth reached (with a **NEW BEST!** stamp if it is), gems mined, drone gems, Overdrive count, blocks broken. Buttons: **Collect** (primary) and, when eligible, **2× Gems (ad)**.
6. **Back at the base**, cards you can afford pulse gently. Buy, then DIG again. A midgame ad may play here when DIG is pressed (see §7).

The mine is **procedurally generated each run** from a seeded RNG (seed = run number plus the save's seed). There's no persistent grid to save, every run stays fresh, and Express Lift skips the dull top part. Ore, hazards and specials are placed per row using the zone tables below.

**Pacing from the sim** (cheapest-upgrade-first player, no ads):

| Play time | Run # | Active run length | Depth (start → end) | Notes |
|---|---|---|---|---|
| 0:33 | 1 | 22 s | 0 → 32 m | 51 gems, first upgrade bought (Drill Bit, 12) |
| ~1 min | 2 | 24 s | 0 → 42 m | |
| ~5 min | 8 | 39 s | 0 → 105 m | **Prism Caverns at 5:25** |
| ~10 min | 14 | 45 s | 88 → 198 m | Express Lift is doing its job |
| ~13 min | 16 | ~55 s | → 250 m | **Cinder Veins at 13:07** |
| ~20 min | 21 | 107 s | 289 → 435 m | |
| ~22 min | 22 | ~150 s | → 480 m | **Rimefrost Vault at 21:48** |
| ~37 min | 26 | 168 s | → 720 m | **The Heartcore at 36:46**, endless from here |
| 60 min | 35 | 162 s | 666 → 900 m | |
| 75 min | 40 | 159 s | 704 → 949 m | still 1–5 purchases per 5 min |

Zone gaps are 5.4, 7.7, 8.7 and 15.0 minutes. Purchases per 5-minute window: 28, 33, 63, 57, 17, 22, 14, then 2–9. The longest wait between purchases in 75 minutes is 3:02. Runs grow from about 20 s to about 2.7 min, which also suits the 3-minute ad interval.

---

## 3. Zones

Each zone has its own palette, background parallax, block set, ore pair, hazard, music layer and seal. The first zone has no hazards (onboarding). Every later zone adds **one** new rule, so each unlock feels new without a tutorial.

| # | Zone | Depth | Look | Blocks (HP multiplier) | Ores (gem value multiplier) | New rule / hazard |
|---|---|---|---|---|---|---|
| 1 | **Rustroot Crust** | 0–49 m | Warm browns and ochre. Grass and the rig at the top, roots and buried rusty pipes in the strata, soft daylight fading out. | Soil 1×, Clay 1.5×, Stone 2.5×, Boulder 6× | Copper 1×, Silverite 6× (rare) | None. Teaches drill, steer, fuel, Momentum. |
| 2 | **Prism Caverns** | 50–169 m | Deep indigo dark with glowing crystal clusters in cyan, magenta and amber. Light comes from the crystals (additive glow sprites). | Shale 1×, Geode shell 2×, **Resonant crystal** 1.5×, Spire 6× | Amethyne 1×, Prismite 6× | **Resonance:** breaking a crystal cracks touching crystals of the same colour, which can chain-shatter (big, satisfying). Hazard: ceiling **shard spikes** drop when the block under them breaks and cost 2 fuel on a hit. |
| 3 | **Cinder Veins** | 170–339 m | Black basalt with orange cracks, magma glow from below, heat-haze shader, floating embers. | Basalt 1×, Magma rock 1.5× (glows), Obsidian 6× | Ember garnet 1×, Sunstone 6× | **Lava pockets:** breaking a lava block releases lava that flows down 2–3 tiles over 1 s. Touching it burns 3 fuel per second. Vents puff every few seconds. |
| 4 | **Rimefrost Vault** | 340–579 m | Pale blue ice with frozen ruins of an ancient machine civilisation (pillars, carved glyph panels, dead lamps). Snow dust drifts in. | Packed ice 1× (**slippery**), Permafrost 2×, Ruin brick 1.5×, Glacier plate 6× | Frostpearl 1×, Runecut sapphire 6×, **Relic cache** (gem burst of 25) | **Ice slide:** driving sideways on ice keeps sliding until hitting a block. **Frost vents** freeze the drill for 1 s (motor still burns fuel). |
| 5 | **The Heartcore** | 580 m+ (endless) | An alien, organic world in magenta and teal. Sinew-like rock, glowing veins, and a slow heartbeat pulse that lights the whole screen. | Sinew rock 1×, **Vein** 1× (0.25× during a pulse), Chitin plate 6× | Corestone 1×, Void opal 6× | **Heartbeat:** every 8 s the core pulses. Veins go soft for 1 s (timing reward), the screen throbs and the pod is nudged up 1 tile. **Void pockets** drain 4 fuel per second while inside. Depth is endless, which feeds the leaderboard later. |

**Seals** between zones: Riveted cap rock (1→2), Crystal lattice (2→3), Obsidian crust (3→4), Glacier plate (4→5). Each is 2 rows at 5× HP, and the next zone's glow shows through the cracks as you drill.

**Ore density** (chance per block, before Ore Sense): 17% / 20% / 20% / 21% / 22%, plus rare ores at 2% / 3% / 3% / 4% / 5%.
**Hazard rate** (chance per block of costing fuel): 0 / 3% / 5% / 5% / 6%. Each hit costs 2 / 3 / 4 / 5 fuel, reduced by Hull Plating.

---

## 4. Upgrades

**Cost formula:** `cost(L) = round(base × growth^L)`, where L is the current level. Numbers show with suffixes (1.23K, 4.5M, 7.8B, 1.2T, then aa, ab…).
Upgrades appear in the shop when the player first reaches their **unlock depth**. A "NEW" tag and a slide-in reveal turn each unlock into a small reward and stop the shop from overwhelming new players (3 cards at the start).

| # | Upgrade | Unlock | Base | Growth | Max | Effect per level | L1 → L5 → L10 cost |
|---|---|---|---|---|---|---|---|
| 1 | **Drill Bit** | start | 12 | 1.34 | ∞ | Drill power ×1.25 (compounding). Base 4 HP/s. | 12 → 52 → 224 |
| 2 | **Fuel Tank** | start | 15 | 1.55 | 25 | +3 fuel (22 → 97) | 15 → 134 → 1.2K |
| 3 | **Gem Polish** | start | 25 | 1.50 | ∞ | +20% gem value; milestone bonus +50% at L10 and +100% at L20 | 25 → 190 → 1.4K |
| 4 | **Treads** | 25 m | 40 | 1.55 | 10 | +10% move speed | 40 → 358 |
| 5 | **Gem Magnet** | 25 m | 50 | 1.60 | 8 | Pickup radius 1 + 0.5 tiles; +5% gems per level | 50 → 524 |
| 6 | **Drone Bay** | 50 m | 120 | 1.85 | 10 | +1 drone. Each drone earns 0.4% of your recent income, online and offline. Drones fly around the pod collecting stray gems. | 120 → 2.6K |
| 7 | **Express Lift** | 75 m | 200 | 2.10 | 6 | Start at 20 / 35 / 50 / 60 / 70 / 75% of best depth | 200 → 8.2K |
| 8 | **Drone Cargo** | 100 m | 400 | 1.80 | 10 | Offline cap 2 h + 1 h (up to 12 h) | 400 → 7.6K |
| 9 | **Lucky Strike** | 100 m | 600 | 1.65 | 10 | 3% chance a block shatters instantly with 3× gems (gold flash) | 600 → 7.3K |
| 10 | **Hull Plating** | 100 m | 800 | 1.70 | 8 | Hazards cost 10% less fuel | 800 → 11.4K |
| 11 | **Ore Sense** | 130 m | 1.5K | 1.70 | 10 | +6% ore chance; ore glints show through 2 tiles of rock | 1.5K → 21K |
| 12 | **Coolant Loop** | 170 m | 4K | 1.75 | 10 | −3% fuel burn; Overdrive lasts +0.3 s | 4K → 66K |
| 13 | **Blast Charges** | 170 m | 6K | 2.00 | 5 | +1 charge per run. Space or button clears 3×3 instantly. | 6K → 96K (L5) |
| 14 | **Drone Overclock** | 170 m | 12K | 2.10 | 15 | +10% drone output | 12K → 490K → 20M |
| 15 | **Reserve Canister** | 340 m | 100K | 2.20 | 5 | Once per run, auto-refill 6% of the tank when empty | 100K → 1.06M (L4) |

Drill Bit and Gem Polish have no level cap: they carry the endless Heartcore tail and the deepest-depth chase. Everything else caps, so the shop "completes" bit by bit, which gives players visible milestones.

**Why it works:** block HP grows ×1.023 per metre and gem value grows ×1.02 per metre. Each Drill Bit level (×1.25 power) buys about +10 m of depth, which is worth about ×1.22 gems, while its cost grows ×1.34. So income never runs away from costs, and the side upgrades (fuel, polish, lift, crit) fill the gap. Without that balance, the first tuning pass ran away to 1,000 m in 10 minutes.

---

## 5. Fuel, gems and pricing balance

**The core (goal).** `CORE_DEPTH = 800` m, two rows of glowing core rock 220 m into The Heartcore. The sim's efficient player (cheapest upgrade first, no ads) reaches it at about **38 min, run 17** (Round-2 numbers); a typical player who shops less well lands around 45–60 min. Reaching it shows the Core screen ("You reached the core! You're in the 1%", badge, best depth, runs, time played); digging then continues for best depth. The run HUD shows a depth gauge (5 zones, best-depth tick, the core) and the next milestone; the base shows a compact strip.

**Early payouts (Round-1 fix).** Every broken block now pays a little rubble (`rubbleGems` = 0.2 at 0 m, growing with depth like ore), every gem flies to the pod (nothing fades away; Gem Magnet now adds +5% gems per level and pulls them in sooner), and the first run puts ore right under the pod at 3, 6 and 12 m. A first run drilled straight down pays ~80–125 gems against a 12-gem first upgrade, and no run pays 0. Gems are whole numbers everywhere: each drop is split into whole pieces, and the results card lists ore types, rubble and drones that add up to the total.

**Geodes (Round-1 fix).** A pink gem-burst block (8 ores' worth) sits in rows 16 and 19, one or two columns beside the start (never straight down), so a first dive meets something new by 15–20 m. Deeper, about 1 block in 400 is a geode. They are picked by a hash, not the row RNG, so the rest of the layout is unchanged.

**Round 2: active runs, steady income.** Testers said runs were "tap once and watch", the Crust lasted too long and payouts swung from 138 to 9 gems. Changes (all numbers in `CFG`):
* **Zones sooner.** Prism 50 m (reached on run 2), Cinder 170, Rimefrost 340, Heartcore 580, core still 800. Sim: Prism 1:16, Cinder 4:20, Rime 10:07, Heart 19:41, core 37:35 at run 17; first run about 38 m and 255 gems.
* **Steering pays.** Every 5 m a 2-ore pocket sits 1–2 columns off the straight-down column, every 16 m a fuel block sits 2–3 columns off it, and geodes are never straight down. After run 1, half of the ore in the start column turns to plain rock.
* **Steering is forced.** From 46 m, every 8 m a bedrock slab 3–5 blocks wide (dark, bolted, can't be drilled or blasted) blocks part of the row. Hitting it buzzes, shows "Bedrock! Tap beside the pod to go around" and a one-time tip.
* **Tight steering.** Tapping a column (beside or below the pod) steers the pod to that column, then auto-drill carries on, so a fuel can diagonally below is reached instead of slid past. Keys: a quick ↓ starts auto-drill, ↑ stops it, ← → move one column.
* **A floor on income.** Each new metre dug in a run pays 0.3 ores' worth at that depth ("Depth" row on the results). Gems count the moment the block breaks, so the HUD never lags.
* **Fuel blocks** add a fixed 3 fuel (not a share of the tank), so late runs don't stretch forever.
* **Milestones** at 10, 25, 50, 75, 100, 130, 170, 210, 250, 300, 340, 400, 460, 520, 580, 650, 720 and 800 m. The first time past one pays 8 ores' worth, and the HUD names the reward ("50 m: Prism zone", "75 m: Express Lift", "130 m: +… gems") with a short bar from the last milestone to the next. Upgrade unlocks sit on milestones (Engine and Magnet 25, Drones 50, Lift 75, Sensor 130, Coolant/Blast/Overclock 170, Reserve 340).
* **"Only 1%", honestly.** No player data yet, so no made-up percentile. Results and the base show "Only 1% reach the core: you're X m away" (or the core badge). `src/rank.js` `percentileFor()` is the hook for a real percentile or CrazyGames leaderboard later.

**Round 2: UI and input fixes.**
* **Toasts** have two lanes. Short shouts (OVERDRIVE!, GEODE!, LUCKY) replace each other in the top lane. Messages and tips queue one at a time just below it, and the pod hint hides while a message shows.
* **Tablet portrait base:** the Daily button joins the left HUD stack, the rig stands in the freed column with the logo centred above it, and the shop gets the rest of the height.
* **Phones sideways:** HUD columns are `clamp(W × 0.17, 150, 180)` game px (34% of a 640×360 screen, was 37.5%), with short labels on narrow columns ("75 m: Upgrade", "CORE"). Recall shows "(R)" only with a keyboard and no touch screen.
* **Input:** before the first block, a tap on or above the pod means "go". Closing a popup frees input at once. The shop list keeps its top spacing for the whole visit, so cards don't jump after the first buy.
* **Portrait run:** a dark band behind the thumb buttons, so nothing hides under Pause.
* **Shop:** an unaffordable price stays readable (gem in colour) with "need N" under it, and stat numbers are bigger on phones.
* **Daily crate:** unlocks after run 2 (was 3) and opens by itself the first time, with a line saying a free crate comes every day.
* **Results:** "2× Gems" explains itself ("Offered after a new best or a big haul"). "No gems this time" gets its own row.
* **Sound:** one wording everywhere: "Muted by site", or "Sound off" when the player muted it.

**Run camera (Round-1 fix).** The run screen has two cameras: the world camera zooms, the HUD camera does not. Desktop landscape zooms tiles up to 1.4× between slimmer HUD columns; landscape screens under 640 game px tall zoom out to show about 10 rows, with the pod higher up.

| Tunable (`CFG`) | Value | Meaning |
|---|---|---|
| `baseFuel` | 22 | Starting tank (≈ 20 s of motor time) |
| `basePower` | 4 HP/s | Starting drill power (Soil at 0 m breaks in 0.25 s) |
| `moveTime` | 0.13 s | Time per tile moved |
| `minBreak` | 0.07 s | Fastest possible break |
| `hpGrowth` | 1.023 / m | Block HP growth with depth |
| `valueGrowth` | 1.02 / m | Gem value growth with depth |
| `oreGems` | 2.5 | Gems from one common ore at 0 m (shown as 2–3 gem sprites) |
| `sealRows` / `sealHpMult` | 2 / 5× | Zone border bands |
| `RARE_MULT` | 6 | A rare ore is worth 6 commons |
| `droneShare` | 0.4% per drone | Share of the recent income rate |
| `dailyMinutes` | 5 | Daily crate = 5 min of recent income × streak |

The sim's player model: digs 1.6 blocks per metre (chasing ore sideways), steers toward visible ore (×1.25 effective ore rate), collects 80% of gems without the magnet, gets about 1.25× average speed from Overdrive (~35% uptime at 1.75×), spends about 9 s in the shop, and buys the cheapest upgrade first. Skilled players will be faster, which is fine, because the targets are set for the casual player.

**Pacing targets vs the sim:**

| Target | Sim result | Status |
|---|---|---|
| First upgrade within about 1 min | 0:33 | ✅ |
| New zone every 5–10 min | +5.4, +7.7, +8.7, +15.0 min | ✅ (the last gap is longer on purpose: it is the "final" zone) |
| 10+ minute first session | Zone 3 lands at about 13 min, with 30–60 purchases per 5 min before that | ✅ |
| No dead stretches | Longest gap between purchases is 3:02 over 75 min | ✅ |
| Runs short early, longer later | 21 s → 45 s (10 min) → 160 s (25 min+) | ✅ |

Rewarded 2× is **not** counted in the sim, so the game is fully balanced without ads and ads only speed it up.

---

## 6. Offline earnings and daily bonus

Both are tied to `incomeRate`, a rolling average of gems per second over the last 5 runs, including shop time. It is stored in the save, so the rewards stay meaningful from minute 1 to hour 10 without extra tuning.

**Offline drones**
* `offlineGems = incomeRate × droneShare × drones × (1 + 0.10 × overclock) × min(timeAway, cap)`, where cap = 2 h + 1 h per Drone Cargo level (12 h max).
* The popup appears on load when the player was away ≥ 2 minutes and owns ≥ 1 drone: "Your drones mined **41.9K** gems while you were away (5h 00m)". If the cap was hit, it adds "Cargo full! Upgrade Drone Cargo to store more." One **Collect** button with a gem-fountain tween.
* `lastSeen` is saved on every save, on `visibilitychange` (hidden) and on `pagehide`. If the clock went backwards (`now < lastSeen`), the player gets no offline earnings and the stored value is reset.
* Sim check for 8 h away: after 10 min of play (5 drones, cap 5 h) that is **6 min** of active income. After 20 min (10 drones) it is **31 min**. Fully upgraded it is **48 min**. That's a real reason to come back the next day (D1) without making active play pointless.

**Daily crate**
* It unlocks after the 3rd run, so onboarding stays clean. After that, one claim per local calendar day.
* `crate = max(50, incomeRate × 60 × 5) × streakMult[streak]`, with the streak multiplier for days 1–7 = **1, 1.5, 2, 2.5, 3, 4, 6** (day 7+ stays at 6).
* Missing a day drops the streak by 2 (minimum 1) instead of resetting it, which is gentler and keeps people trying.
* The UI shows a crate on the base with a 7-pip streak bar and a countdown to the next one. The reward is shown before opening, so there's no gambling feel.

---

## 7. Ads (CrazyGames rules)

All ad calls go through the template's `src/cg.js` wrapper. We always pass `adStarted`, `adFinished` and `adError`, mute audio and pause the game in `adStarted`, and resume in both `adFinished` and `adError`.

**Midgame ad (between runs)**
* **Where:** after the player presses **DIG** at the base, before the pod drops. That's a natural break the player started themselves, and it never interrupts a run or a results screen.
* **When:** only if **all** of these are true:
  1. ≥ 180 s since the last ad of **any** type ended (the rewarded ad counts toward the midgame timer). We track this ourselves as well as relying on the SDK.
  2. The player has finished ≥ 3 runs in this save and played ≥ 3 minutes this session.
  3. The previous run was not ended by the rewarded ad flow (no ads back to back).
* `adError` (any code, including `adCooldown`, `unfilled` and `adblock`) means just continue silently.
* `gameplayStop()` is called on the results card and `gameplayStart()` when the next run drops, so the ad already sits outside gameplay.

**Rewarded "2× Gems" (after a run)**
* A secondary button on the results card under the main **Collect** button, with a small video icon. It is never automatic.
* **Shown only when:** run number ≥ 2, **and** the haul is worth it (≥ 40% of the cheapest upgrade the player cannot afford yet, or a new best depth), **and** it was not offered in either of the last 2 runs. That makes it roughly every 3rd run at most, never after every run. It is also hidden when `hasAdblock()` is true or the environment is `disabled`.
* **Reward only on `adFinished`:** the haul doubles with a "×2" stamp and a second gem fountain. On `adError` the toast says "Ad unavailable, gems collected", the player gets 1×, and the button disappears. No reward without a finished ad.
* Never offered elsewhere in v1. Two ideas for later, behind a design review: "2× offline earnings" and "free Blast Charge" (see Open questions).

**SDK events:** `loadingStart/Stop` around the asset load. `gameplayStart` when a run starts, `gameplayStop` at the results card, pause and ads. `happytime()` on a zone unlock and on a new best depth.

---

## 8. Save schema (SDK Data module)

One key, `cb_save`, holding a JSON string (about 1 KB, far under the 1 MB limit), written through the `cg.js` data wrapper. The SDK falls back to localStorage for guests and syncs on login.

```jsonc
{
  "v": 2,                        // schema version (v2: whole gems, `core`, `tips`): migrate(save) upgrades older versions step by step
  "seed": 918273,                // per-save RNG seed for mine generation
  "createdAt": 1765530000000,
  "lastSeen": 1765531234000,     // ms epoch, for offline earnings
  "gems": 1234,                  // whole number; can reach 1e15+, JSON numbers are fine up to 1e308
  "lifetimeGems": 98765.4,
  "bestDepth": 312,              // integer metres: the future leaderboard value
  "bestDepthAt": 1765531200000,
  "zonesSeen": 3,                // 1–5, for first-time zone cards
  "upgrades": { "drill": 12, "fuel": 8, "polish": 9, "engine": 4, "magnet": 3, "drones": 2,
                "elevator": 2, "storage": 1, "lucky": 0, "hull": 0, "sense": 0,
                "coolant": 0, "blast": 0, "dspeed": 0, "reserve": 0 },
  "incomeRate": 41.7,            // gems/s, rolling average of the last 5 runs
  "recentRuns": [[52.1, 1880], [49.0, 1702]],  // [seconds incl. shop, gems] × 5 for incomeRate
  "daily": { "lastClaimDay": "2026-12-12", "streak": 3 },
  "ads": { "lastAdAt": 0, "lastRewardOfferRun": 37 },
  "stats": { "runs": 42, "blocks": 12345, "overdrives": 33, "playSec": 3600, "rewardedWatched": 4 },
  "tutorial": { "step": 99 },     // 99 = done
  "settings": { "sfx": 1, "music": 0.7, "shake": 1, "flashes": true }
}
```

* **Load:** parse, then `migrate()`, then validate (clamp levels to `[0, max]`, NaN → defaults). A corrupt save falls back to a fresh save, and the old string is kept under `cb_save_corrupt` for debugging.
* **Save:** on every purchase, run end, daily claim, settings change, `visibilitychange` (hidden) and `pagehide`. The SDK debounces writes, so frequent saves are fine.
* `bestDepth` is written from day one, so a CrazyGames leaderboard can read it later without a migration.
* Muting follows `SDK.game.settings.muteAudio` and its change listener, on top of our own sliders.

---

## 9. Juice list

Code-made effects (particles, shake, tweens) on top of the art. Everything respects **Settings → Screen shake** (0 / 50 / 100%) and **Flashes** on/off.

| Event | Sound | Particles | Shake / camera | Tweens / other |
|---|---|---|---|---|
| Drill biting a block | Drill loop; pitch rises with drill power; muffled while idle | Tiny dust specks from the contact point | Micro-jitter of the pod (1 px) | Drill bit sprite spins; crack overlay steps 1→2→3 |
| Block break (soft) | Crunch, 3 variants, ±10% pitch | 4–6 debris chunks in the block's palette (gravity, bounce once, fade) plus a dust puff | 2 px, 60 ms | Block scales 1→1.15 and fades in 60 ms (pop) |
| Block break (hard / stone) | Heavier impact plus a rock rumble | 8 chunks plus sparks | 4 px, 90 ms | Hit-stop of 30 ms on hard blocks |
| Crystal break / Resonance chain | Glass shatter; each step in the chain is a semitone higher | Shards in the crystal's colour, additive glow | 3 px per step | Chain is staggered 50 ms per crystal, with a light flash |
| Ore break / gem burst | Bright "ding" + sparkle | Gems arc out, then home in (magnet curve) | — | Gem counter scales 1→1.25→1 per pickup; ding pitch climbs with quick pickups |
| Momentum pip | Soft tick rising in pitch | — | — | Pip pops in (back-ease) |
| **OVERDRIVE** start | Whoosh + power chord sting | Speed lines, drill trail, sparks | 6 px kick | Camera zoom 1.0→1.05, chromatic tint, music high-pass opens |
| Fuel cell pickup | Glug + refill rise | Green bubbles | — | Fuel bar refills with an elastic ease |
| Fuel low (25% / 10%) | Beep / faster beep | — | — | Fuel bar blinks; red vignette pulse at 10% |
| Hazard hit (shard, lava, void) | Sizzle / clank | Steam or sparks | 5 px | Pod flashes white for 80 ms; floating "−3 ⛽" text |
| Lava flow | Bubbling loop (positional) | Ember particles | — | Lava tile animation and flow tween |
| Heartcore pulse | Deep heartbeat thump (also under the music) | Ring wave | 3 px long and low | Screen vignette breathes; veins glow |
| Blast Charge | Explosion | Fireball, smoke, 9-block debris storm | 10 px, 250 ms | Hit-stop 60 ms, white flash (if flashes are on) |
| **Seal break / zone unlock** | Fanfare jingle, then the music switches to the zone layer | Seal shatters into big slabs; new zone glow floods in | 12 px | Freeze-frame 120 ms; zone name card slides in; `happytime()` |
| Out of fuel / winch | Sputter, then cable twang, then rising whoosh | Exhaust smoke puffs | — | Camera zooms out and races up; depth counter spins down |
| Results count-up | Coin-counter ticks, then a "ka-ching" | Gem fountain | — | Numbers count up (0.8 s), NEW BEST stamp slams in |
| Upgrade purchase | Satisfying "chunk-ching" | Sparkles from the card | 2 px | Card squash and stretch; the level number flips; price rolls to the new value |
| Can't afford | Soft "nuh-uh" thud | — | — | Price shakes horizontally |
| UI hover / click | Click / soft tick | — | — | Buttons scale 1.05 on hover, 0.95 on press |
| Daily crate / offline popup | Chest open + sparkle | Gem fountain | — | Bouncy pop-in panel |

Music: a calm, groovy surface/shop loop and a driving dig loop. Each zone gets its own tint, done with a filter and a heartbeat layer rather than extra tracks (to keep the download small).

---

## 10. First 30 seconds (onboarding)

The goal is **one click to gameplay**: the first input starts digging, with no menus and no text walls.

| Time | What happens |
|---|---|
| 0 s | The loading bar fills (target < 3 s, 4–6 MB build). The base scene appears with the pod on the rig, the title logo above and a big pulsing **DIG** button. |
| ~1 s | The player clicks or taps DIG, or presses any key. The rig opens and the pod drops into the soil with a thump. `gameplayStart()`. |
| 1–4 s | A hint bubble over the pod: "**Hold** ↓ / hold below to drill" with an animated hand or key glyph that matches the last input type used. It hides after 3 blocks are broken. |
| 4–10 s | **Scripted first rows** (first run only): copper ore is guaranteed 1 tile to the side at rows 3 and 6. A second hint, "Steer ← → to grab ore", shows once, when the first ore is visible beside the pod. |
| 10–18 s | A fuel cell sits at row 9, so the first pickup feels great. The rows are soft enough that Momentum fills by about 15 s. The hint "OVERDRIVE!" explains itself through the effect. |
| ~20 s | Fuel runs out at about 30–40 m, followed by the winch ride and the results card: "+50 gems". |
| ~25 s | Shop: the Drill Bit card (12 gems) pulses with an arrow and "Buy". The player buys it. The card squashes, sparkles and the level flips to 1. |
| ~30 s | DIG pulses. Run 2 starts (no midgame ad until run 3 and 3 minutes). |

After that, hints appear only when something new appears: the first new shop card ("NEW"), the first zone ("Prism Caverns: crystals of one colour shatter together"), the first hazard, the first drones ("Drones mine while you're away!"). Each one appears once, as a single line.

---

## 11. What makes it clearly original

* **Mechanics.** The tethered winch-pod is unusual: no flying, no underground shops, no selling ore, and fuel never strands you because the winch always brings you home. It is built around **Momentum/OVERDRIVE chaining** and **zone rules** (crystal Resonance chains, flowing lava, ice slides, Heartcore pulse timing). It is not a puzzle of falling coloured blocks and has no air meter, and unlike pure idle miners the core is active, skill-based runs.
* **World.** An original setting: a living planet whose heartbeat grows louder as you dig. All zone names, ores (Amethyne, Prismite, Sunstone, Frostpearl, Void opal…), seals and the frozen-ruins backstory are ours.
* **Presentation.** CC0 and freebie art is recoloured per zone, combined into our own pod design, and layered with code-made lighting (additive glows, a heat-haze shader, pulse vignette). No pack's look is used as-is, and there is no recognisable character or IP from another game.
* **Name.** "Only 1% Reach the Core" (chosen 2026-12-12; checked against CrazyGames drill and dig titles), set in the bundled Lilita One (OFL). Before submitting, check the CrazyGames catalogue for name clashes.

---

## 12. Cover concept (title is the only text)

**Key art:** a cut-away cross-section of the planet. The pod, drill first, smashes down through a crystal seal. Shards and gems burst towards the camera. The strata change colour from warm brown at the top, through indigo crystal and orange magma, to a glowing magenta Heartcore at the bottom. There is strong contrast and a bright focal point on the drill tip. The **ONLY 1% / REACH THE CORE** title is chunky Lilita One with a gold gradient, with "1%" in hot red.

| Size | Composition |
|---|---|
| **1920×1080** | Pod at the right third, angled down-left. The strata run diagonally behind it. The logo sits top left. The crystal explosion fills the lower middle. |
| **800×1200** | The natural fit: vertical strata from grass at the top to core glow at the bottom. The logo is in the top 20%. The pod is in the middle third, breaking a crystal seal, with gems flying outward. |
| **800×800** | A close-up of the drill tip shattering crystal. The logo arches over the top. Core glow fills the bottom edge. |

We render the covers from a `?capture=cover` scene in the game itself at 2× resolution, using our real sprites with extra particles. Then we polish them (glow, vignette, logo). That keeps the art consistent and avoids needing outside illustration. Every cover should be readable at thumbnail size (about 200 px wide). Test that before uploading.

---

## 13. Preview video shot list (15–20 s, silent, 16:9 and 2:3)

Captured from a scripted demo (`?capture=video`): fixed seed, upgraded save, no HUD hints. Recorded with the user's screen recorder or OBS, then cut with ffmpeg. The **2:3** version uses `?capture=portrait`, which renders a narrower 7-column shaft framed for 800×1200, so we never crop the 16:9 version.

| # | Time | Shot |
|---|---|---|
| 1 | 0.0–2.0 s | Hook: the pod slams into soil, chunks explode, shake. Fast from the very first frame. |
| 2 | 2.0–4.5 s | A fast dig zig-zag. An ore bursts and gems spiral into the counter, which climbs. |
| 3 | 4.5–7.0 s | Momentum fills, then OVERDRIVE: glow, speed lines, a block-shredding blur. |
| 4 | 7.0–9.5 s | The crystal seal shatters, the "Prism Caverns" card appears, and a Resonance chain cascades. |
| 5 | 9.5–11.5 s | Cinder Veins: lava flows past, the pod dodges sideways, a Sunstone burst. |
| 6 | 11.5–13.0 s | Blast Charge 3×3 explosion in the Rimefrost ruins. |
| 7 | 13.0–15.0 s | Out of fuel, then the winch whoosh up and the results card stamping "NEW BEST 712 m". |
| 8 | 15.0–17.0 s | Shop: three quick upgrade purchases with flipping numbers. |
| 9 | 17.0–19.0 s | The Heartcore pulse throbs and the pod drills into the glowing core. Cut on the beat, so it loops cleanly back to shot 1. |

---

## 14. Tech notes for the build (when the go-ahead comes)

* Art follows [ASSETS.md](ASSETS.md): flat Kenney vector tiles at 128 px, drawn at 64 px. Zone moods come from tint and colour-matrix plus additive glow, not from extra art.
* Phaser starter from `crazygames-template`; all SDK calls go through `src/cg.js`.
* Scenes: `Boot` (SDK init, `loadingStart`), `Preload` (one texture atlas per zone plus a UI atlas, audio sprite), `Base`, `Mine`, `Results` (overlay), `Pause` (overlay).
* Mine rendering: a pooled set of about 14×13 block sprites, recycled as the camera moves. Rows are generated lazily from the seeded RNG. Particles come from a few shared emitters (Phaser 3.60+ API).
* Data: `CFG`, `ZONES`, `UPGRADES` and `fx` are moved from `balance-sim.mjs` into `src/data/balance.js`. The sim then imports from there, so the numbers stay in one place.
* Audio: OGG plus an M4A/MP3 fallback for older Safari, music around 96 kbps, SFX packed into one audio sprite. Build target is under 8 MB (the limit is 20 MB).
* QA matrix (from GAMES-TODO): Chrome, Edge, Safari, a phone, and an 800×450 window.

---

## 15. Open questions for the user

1. **Art style:** approve the recommended flat-vector Kenney set (ASSETS.md, "Decision") over the pixel-art alternative? Note: GAMES-TODO still says "Neon code-drawn art" for Core Breaker; this plan follows the newer "real assets plus code juice" rule instead.
2. **Rewarded ads beyond 2× gems:** add "2× offline earnings" on the welcome-back popup later? It is common and good for revenue, but it is a second rewarded placement.
3. **Name check:** keep "Core Breaker"? We should search CrazyGames for similar titles before making the covers.
4. **Prestige after the core.** The core at 800 m is the goal and digging stays endless afterwards. A "start over with a bonus" option is left for later.
5. **Music:** Kevin MacLeod tracks (CC BY 4.0, strong theme fit, but widely heard) or the CC0 OpenGameArt pair (credit-free, less polished)?
6. **CraftPix crystals for Zone 2:** OK to use them (it needs a CraftPix sign-in by you, and we ship only the PNGs), or tint Kenney glass and ice instead?
