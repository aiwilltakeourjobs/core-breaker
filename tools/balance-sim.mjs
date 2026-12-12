#!/usr/bin/env node
// Core Breaker – balance simulator (design aid, not game code).
//
// Simulates an "average casual player" playing runs back to back with no ads,
// buying the cheapest available upgrade after each run. Prints the pacing
// checkpoints the design targets (first upgrade, zone arrival times, purchase
// cadence, offline + daily value). All tunables live in CFG / ZONES / UPGRADES
// so the game can later import the same numbers.
//
// Usage:  node balance-sim.mjs            (summary)
//         node balance-sim.mjs --runs     (also print every run)
//         node balance-sim.mjs --minutes 90
//         node balance-sim.mjs --table    (upgrade cost table)
//         node balance-sim.mjs --set hpGrowth=1.021 --set drill.growth=1.4   (try a change)

const args = process.argv.slice(2);
const SHOW_RUNS = args.includes('--runs');
const MINUTES = Number(args[args.indexOf('--minutes') + 1]) || 75;

// ---------------------------------------------------------------- tunables
export const CFG = {
  baseFuel: 22,          // fuel units; 1 unit burns per second of active drilling/moving
  basePower: 4,          // drill damage per second (HP/s)
  moveTime: 0.13,        // seconds to travel one tile
  minBreak: 0.07,        // a block never breaks faster than this (keeps the juice readable)
  sideBlocks: 0.6,       // extra blocks a player digs sideways per metre, chasing ore
  steer: 1.25,           // players steer toward visible ore: effective ore chance multiplier
  baseCollect: 0.8,      // share of dropped gems collected without magnet
  hpGrowth: 1.022,      // block HP multiplier per metre
  valueGrowth: 1.0195,   // gem value multiplier per metre
  oreGems: 2.5,            // gems from one common ore at 0 m
  sealRows: 2,           // rows of hard "seal" rock at each zone border
  sealHpMult: 5,
  overdriveAvg: 1.12,    // average speed bonus from the Momentum/Overdrive combo
  recallTime: 2.0,       // winch ride back to the surface (s)
  shopTime: 9,           // average seconds spent in the shop between runs
  // Drones are tied to the player's recent income rate (gems per minute of play,
  // averaged over the last 5 runs) so they stay relevant at every stage.
  droneShare: 0.004,     // each drone earns 0.4% of the recent income rate, online and offline
  dspeedStep: 0.10,      // Drone Overclock: +10% drone output per level (additive)
  offlineCapH: 2,        // base offline cap (hours); Drone Cargo adds 1 h per level
  dailyMinutes: 5,       // daily crate = N minutes of recent income x streak multiplier
};

export const ZONES = [
  { id: 'crust',   name: 'Rustroot Crust',  from: 0,   ore: 0.17, rare: 0.02, hazard: 0.00, hazardFuel: 0 },
  { id: 'prism',   name: 'Prism Caverns',   from: 100, ore: 0.20, rare: 0.03, hazard: 0.03, hazardFuel: 2 },
  { id: 'cinder',  name: 'Cinder Veins',    from: 250, ore: 0.20, rare: 0.03, hazard: 0.05, hazardFuel: 3 },
  { id: 'rime',    name: 'Rimefrost Vault', from: 450, ore: 0.21, rare: 0.04, hazard: 0.05, hazardFuel: 4 },
  { id: 'heart',   name: 'The Heartcore',   from: 700, ore: 0.22, rare: 0.05, hazard: 0.06, hazardFuel: 5 },
];
const RARE_MULT = 6; // a rare ore is worth 6 commons

// cost(level) = round(base * growth^level); `unlock` = deepest depth (m) needed to see it in the shop
export const UPGRADES = [
  { id: 'drill',    name: 'Drill Bit',        base: 12,   growth: 1.34, max: 999, unlock: 0   },
  { id: 'fuel',     name: 'Fuel Tank',        base: 15,   growth: 1.55, max: 25, unlock: 0   },
  { id: 'polish',   name: 'Gem Polish',       base: 25,   growth: 1.50, max: 999, unlock: 0   },
  { id: 'engine',   name: 'Treads',           base: 40,   growth: 1.55, max: 10, unlock: 20  },
  { id: 'magnet',   name: 'Gem Magnet',       base: 50,   growth: 1.60, max: 8,  unlock: 20  },
  { id: 'drones',   name: 'Drone Bay',        base: 120,  growth: 1.85, max: 10, unlock: 50  },
  { id: 'elevator', name: 'Express Lift',     base: 200,  growth: 2.10, max: 6,  unlock: 60  },
  { id: 'storage',  name: 'Drone Cargo',      base: 400,  growth: 1.80, max: 10, unlock: 100 },
  { id: 'lucky',    name: 'Lucky Strike',     base: 600,  growth: 1.65, max: 10, unlock: 100 },
  { id: 'hull',     name: 'Hull Plating',     base: 800,  growth: 1.70, max: 8,  unlock: 100 },
  { id: 'sense',    name: 'Ore Sense',        base: 1500, growth: 1.70, max: 10, unlock: 150 },
  { id: 'coolant',  name: 'Coolant Loop',     base: 4e3,  growth: 1.75, max: 10, unlock: 250 },
  { id: 'blast',    name: 'Blast Charges',    base: 6e3,  growth: 2.00, max: 5,  unlock: 250 },
  { id: 'dspeed',   name: 'Drone Overclock',  base: 1.2e4, growth: 2.10, max: 15, unlock: 250 },
  { id: 'reserve',  name: 'Reserve Canister', base: 1e5,  growth: 2.20, max: 5,  unlock: 450 },
];

// Overrides for quick tuning:  --set hpGrowth=1.02 --set drill.growth=1.4
for (let i = 0; i < args.length; i++) if (args[i] === '--set') {
  const [k, v] = args[++i].split('=');
  const [a, b] = k.split('.');
  if (b) UPGRADES.find(u => u.id === a)[b] = Number(v); else CFG[a] = Number(v);
}

export const cost = (u, lvl) => Math.round(u.base * u.growth ** lvl);

// Effects – the numbers the shop shows. L = level of that upgrade.
export const fx = {
  power:    L => CFG.basePower * 1.25 ** L.drill,
  fuel:     L => CFG.baseFuel + 3 * L.fuel,
  gemMult:  L => 1 + 0.2 * L.polish + (L.polish >= 10 ? 0.5 : 0) + (L.polish >= 20 ? 1 : 0),
  moveTime: L => CFG.moveTime / (1 + 0.1 * L.engine),
  collect:  L => Math.min(1, CFG.baseCollect + 0.025 * L.magnet), // magnet also pulls loose gems from 1 + 0.5*L tiles
  drones:   L => L.drones,
  liftPct:  L => [0, 0.2, 0.35, 0.5, 0.6, 0.7, 0.75][L.elevator],
  capH:     L => CFG.offlineCapH + L.storage,          // 2 h -> 12 h
  crit:     L => 0.03 * L.lucky,                        // instant break + 3x gems
  hull:     L => 0.1 * L.hull,                          // hazard fuel loss reduction
  oreMult:  L => 1 + 0.06 * L.sense,
  burn:     L => 1 - 0.03 * L.coolant,                  // fuel burn multiplier
  blasts:   L => L.blast,                               // 3x3 charges per run
  droneMul: L => 1 + CFG.dspeedStep * L.dspeed,
  reserve:  L => 0.06 * L.reserve,                      // auto-refill share of tank, once per run
};

const zoneAt = d => { let z = ZONES[0]; for (const zz of ZONES) if (d >= zz.from) z = zz; return z; };
const hp = d => CFG.hpGrowth ** d * (ZONES.some(z => z.from > 0 && d >= z.from && d < z.from + CFG.sealRows) ? CFG.sealHpMult : 1);
const oreValue = d => CFG.oreGems * CFG.valueGrowth ** d;
const droneShare = L => CFG.droneShare * fx.drones(L) * fx.droneMul(L); // share of recent income rate
const incomeRate = runs => { const r = runs.slice(-5); return r.reduce((a, x) => a + x.gems, 0) / r.reduce((a, x) => a + x.t + CFG.recallTime + CFG.shopTime, 0); }; // gems/s

// ---------------------------------------------------------------- one run
function playRun(L, deepest) {
  const P = fx.power(L) * CFG.overdriveAvg;
  const tank = fx.fuel(L);
  let fuel = tank, t = 0, gems = 0;
  let d = Math.floor(deepest * fx.liftPct(L));
  const start = d;
  t += d * 0.02; // lift ride is fast
  let reserveUsed = false, blasts = fx.blasts(L);
  const blocksPerRow = 1 + CFG.sideBlocks;
  for (;;) {
    const z = zoneAt(d);
    let rowT = 0, rowFuel = 0, rowGems = 0;
    // a blast charge clears 9 blocks instantly; assume the player uses them on the hardest rows (~2 rows each)
    const blasted = blasts > 0 && hp(d) / P > 0.6 ? (blasts--, true) : false;
    const breakT = blasted ? 0.05 : Math.max(CFG.minBreak, hp(d) / P) * (1 - fx.crit(L));
    rowT = blocksPerRow * (breakT + fx.moveTime(L));
    rowFuel = rowT * fx.burn(L) + blocksPerRow * z.hazard * z.hazardFuel * (1 - fx.hull(L));
    const oreP = Math.min(0.6, z.ore * CFG.steer * fx.oreMult(L));
    const expOre = oreP + z.rare * CFG.steer * fx.oreMult(L) * RARE_MULT;
    rowGems = blocksPerRow * expOre * oreValue(d) * fx.gemMult(L) * fx.collect(L) * (1 + fx.crit(L) * 2);
    if (fuel < rowFuel) {
      if (!reserveUsed && fx.reserve(L) > 0) { reserveUsed = true; fuel += tank * fx.reserve(L); continue; }
      break;
    }
    fuel -= rowFuel; t += rowT; gems += rowGems; d += 1;
  }
  return { t, gems, depth: d, start };
}

// ---------------------------------------------------------------- session
function simulate(minutes) {
  const L = Object.fromEntries(UPGRADES.map(u => [u.id, 0]));
  let gems = 0, deepest = 0, time = 0, run = 0;
  const purchases = [], zoneTimes = {}, runs = [];
  zoneTimes[ZONES[0].id] = 0;
  while (time < minutes * 60) {
    run++;
    const r = playRun(L, deepest);
    const overhead = CFG.recallTime + CFG.shopTime;
    const droneGems = runs.length ? droneShare(L) * incomeRate(runs) * (r.t + overhead) : 0;
    time += r.t + overhead;
    gems += r.gems + droneGems;
    if (r.depth > deepest) {
      for (const z of ZONES) if (r.depth >= z.from && zoneTimes[z.id] === undefined) zoneTimes[z.id] = time - overhead;
      deepest = r.depth;
    }
    runs.push({ run, time, t: r.t, start: r.start, depth: r.depth, gems: r.gems, droneGems });
    // buy cheapest available upgrade(s) until broke
    for (;;) {
      const opts = UPGRADES.filter(u => deepest >= u.unlock && L[u.id] < u.max).map(u => ({ u, c: cost(u, L[u.id]) }));
      opts.sort((a, b) => a.c - b.c);
      if (!opts.length || opts[0].c > gems) break;
      gems -= opts[0].c; L[opts[0].u.id]++;
      purchases.push({ time, id: opts[0].u.id, lvl: L[opts[0].u.id], cost: opts[0].c });
    }
  }
  return { L, purchases, zoneTimes, runs, deepest, gems };
}

// ---------------------------------------------------------------- report
const fmt = n => n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : Math.round(n).toString();
const mmss = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

const S = simulate(MINUTES);

console.log(`Core Breaker balance sim – ${MINUTES} min of play, cheapest-upgrade-first, no ads\n`);
console.log(`First run: ${S.runs[0].t.toFixed(1)} s active, ${S.runs[0].depth} m, ${fmt(S.runs[0].gems)} gems`);
console.log(`First upgrade bought at ${mmss(S.purchases[0]?.time ?? NaN)} (${S.purchases[0]?.id})`);
console.log(`\nZone arrivals:`);
let prev = 0;
for (const z of ZONES) {
  const t = S.zoneTimes[z.id];
  console.log(`  ${z.name.padEnd(16)} ${String(z.from).padStart(4)} m   ${t === undefined ? 'not reached' : mmss(t) + (z.from ? `  (+${((t - prev) / 60).toFixed(1)} min)` : '')}`);
  if (t !== undefined) prev = t;
}
console.log(`\nPurchases per 5-minute window (target: several early, ~2-4 later):`);
const buckets = {};
for (const p of S.purchases) buckets[Math.floor(p.time / 300)] = (buckets[Math.floor(p.time / 300)] || 0) + 1;
console.log('  ' + Array.from({ length: Math.ceil(MINUTES / 5) }, (_, i) => `${i * 5}-${i * 5 + 5}m:${buckets[i] || 0}`).join('  '));
const gaps = S.purchases.slice(1).map((p, i) => p.time - S.purchases[i].time);
console.log(`  Longest gap between purchases: ${mmss(Math.max(...gaps))}`);

console.log(`\nRun length (active s) at checkpoints:`);
for (const m of [1, 5, 10, 20, 30, 45, 60, MINUTES]) {
  const r = S.runs.find(x => x.time >= m * 60) ?? S.runs.at(-1);
  console.log(`  ~${String(m).padStart(2)} min: run #${String(r.run).padStart(3)}  ${r.t.toFixed(0).padStart(3)} s, ${r.start}→${r.depth} m, ${fmt(r.gems)} gems + ${fmt(r.droneGems)} from drones`);
}

console.log(`\nFinal levels after ${MINUTES} min (deepest ${S.deepest} m):`);
console.log('  ' + UPGRADES.map(u => `${u.id}:${S.L[u.id]}`).join('  '));

// offline + daily, evaluated at a few progress points
console.log(`\nOffline drone value on return after 8 h away, and the daily crate:`);
for (const m of [10, 20, 40, MINUTES]) {
  const sub = simulate(m);
  const rate = droneShare(sub.L) * incomeRate(sub.runs);
  const off = rate * Math.min(8, fx.capH(sub.L)) * 3600;
  const activeMin = droneShare(sub.L) * Math.min(8, fx.capH(sub.L)) * 60;
  const lastRuns = sub.runs.slice(-5);
  const avgRun = lastRuns.reduce((a, r) => a + r.gems + r.droneGems, 0) / lastRuns.length;
  const daily = incomeRate(sub.runs) * 60 * CFG.dailyMinutes;
  console.log(`  after ${String(m).padStart(2)} min: ${sub.L.drones} drones, overclock ${sub.L.dspeed}, cap ${fx.capH(sub.L)} h → ${fmt(off)} gems = ${activeMin.toFixed(1)} min of active play = ${(off / avgRun).toFixed(1)} runs;  day-1 crate ${fmt(daily)} (${(daily / avgRun).toFixed(1)} runs)`);
}

if (args.includes('--table')) {
  console.log('\nUpgrade cost table (cost to buy level N+1 when at level N):');
  const cols = [0, 1, 2, 3, 5, 10, 20, 40];
  console.log('  ' + 'upgrade'.padEnd(18) + cols.map(c => ('L' + c).padStart(9)).join(''));
  for (const u of UPGRADES) console.log('  ' + u.name.padEnd(18) + cols.map(c => (c < u.max ? fmt(cost(u, c)) : '-').padStart(9)).join(''));
}

if (SHOW_RUNS) {
  console.log('\nAll runs:');
  for (const r of S.runs) console.log(`  #${r.run} @${mmss(r.time)}  ${r.t.toFixed(1)}s  ${r.start}→${r.depth} m  ${fmt(r.gems)}+${fmt(r.droneGems)}`);
}
