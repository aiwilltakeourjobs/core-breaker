#!/usr/bin/env node
// Only 1% Reach the Core – balance simulator (design aid, not game code).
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
// The numbers live in src/data/balance.js (shared with the game).
import { CFG, ZONES, UPGRADES, RARE_MULT, CORE_DEPTH, MILESTONES, milestoneGems, cost, fx } from '../src/data/balance.js';
export { CFG, ZONES, UPGRADES };

// Overrides for quick tuning:  --set hpGrowth=1.02 --set drill.growth=1.4
for (let i = 0; i < args.length; i++) if (args[i] === '--set') {
  const [k, v] = args[++i].split('=');
  const [a, b] = k.split('.');
  if (b) UPGRADES.find(u => u.id === a)[b] = Number(v); else CFG[a] = Number(v);
}

const zoneAt = d => { let z = ZONES[0]; for (const zz of ZONES) if (d >= zz.from) z = zz; return z; };
const hp = d => CFG.hpGrowth ** d * (ZONES.some(z => z.from > 0 && d >= z.from && d < z.from + CFG.sealRows) ? CFG.sealHpMult : 1);
const oreValue = d => CFG.oreGems * CFG.valueGrowth ** d;
const droneShare = L => CFG.droneShare * fx.drones(L) * fx.droneMul(L); // share of recent income rate
const incomeRate = runs => { const r = runs.slice(-5); return r.reduce((a, x) => a + x.gems, 0) / r.reduce((a, x) => a + x.t + CFG.recallTime + CFG.shopTime, 0); }; // gems/s

// ---------------------------------------------------------------- one run
function playRun(L, deepest, best = deepest) {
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
    // bedrock slabs from 45 m: a detour of ~2.5 extra blocks every `bedrockEvery` rows
    const detour = d >= CFG.bedrockFrom ? 2.5 / CFG.bedrockEvery : 0;
    rowT = (blocksPerRow + detour) * (breakT + fx.moveTime(L));
    rowFuel = rowT * fx.burn(L) + blocksPerRow * z.hazard * z.hazardFuel * (1 - fx.hull(L));
    const oreP = Math.min(0.6, z.ore * CFG.steer * fx.oreMult(L));
    // geodes (8 ores each): about half a geode per row at 16 and 19 m (1 in 5 columns, steered to), 1 in 400 blocks deeper
    const geode = d === 16 || d === 19 ? 0.5 / blocksPerRow : d > 20 ? 1 / 400 : 0;
    // ore pockets: 2 ores every `pocketEvery` m, 1-2 columns off the path; a casual player steers to ~half
    const pocket = d >= 4 ? (2 * 0.5) / CFG.pocketEvery / blocksPerRow : 0;
    const expOre = oreP + z.rare * CFG.steer * fx.oreMult(L) * RARE_MULT + geode * 8 + pocket;
    rowGems = blocksPerRow * (expOre * oreValue(d) * (1 + fx.crit(L) * 2) + CFG.rubbleGems * CFG.valueGrowth ** d) * fx.gemMult(L) * fx.collect(L);
    if (fuel < rowFuel) {
      if (!reserveUsed && fx.reserve(L) > 0) { reserveUsed = true; fuel += tank * fx.reserve(L); continue; }
      break;
    }
    // fuel cells every `fuelEvery` m off the path (picked up about half the time); a 1-in-110 cell anywhere
    const fuelBack = CFG.fuelCellFuel * (0.5 / CFG.fuelEvery + 1.6 / 110);
    // depth bonus per new metre, and a milestone bonus the first time past each milestone
    rowGems += CFG.depthBonus * oreValue(d) * fx.gemMult(L);
    if (MILESTONES.includes(d + 1) && d + 1 > best) rowGems += milestoneGems(d + 1);
    fuel -= rowFuel - fuelBack; t += rowT; gems += rowGems; d += 1;
  }
  return { t, gems, depth: d, start };
}

// ---------------------------------------------------------------- session
function simulate(minutes) {
  const L = Object.fromEntries(UPGRADES.map(u => [u.id, 0]));
  let gems = 0, deepest = 0, time = 0, run = 0;
  const purchases = [], zoneTimes = {}, runs = [];
  zoneTimes[ZONES[0].id] = 0;
  let coreTime;
  while (time < minutes * 60) {
    run++;
    const r = playRun(L, deepest);
    const overhead = CFG.recallTime + CFG.shopTime;
    const droneGems = runs.length ? droneShare(L) * incomeRate(runs) * (r.t + overhead) : 0;
    time += r.t + overhead;
    gems += r.gems + droneGems;
    if (r.depth > deepest) {
      for (const z of ZONES) if (r.depth >= z.from && zoneTimes[z.id] === undefined) zoneTimes[z.id] = time - overhead;
      if (r.depth >= CORE_DEPTH && coreTime === undefined) coreTime = { t: time - overhead, run };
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
  return { L, purchases, zoneTimes, runs, deepest, gems, coreTime };
}

// ---------------------------------------------------------------- report
const fmt = n => n >= 1e9 ? (n / 1e9).toFixed(2) + 'B' : n >= 1e6 ? (n / 1e6).toFixed(2) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : Math.round(n).toString();
const mmss = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

const S = simulate(MINUTES);

console.log(`Only 1% Reach the Core balance sim – ${MINUTES} min of play, cheapest-upgrade-first, no ads\n`);
console.log(`First run: ${S.runs[0].t.toFixed(1)} s active, ${S.runs[0].depth} m, ${fmt(S.runs[0].gems)} gems`);
console.log(`First upgrade bought at ${mmss(S.purchases[0]?.time ?? NaN)} (${S.purchases[0]?.id})`);
console.log(`\nZone arrivals:`);
let prev = 0;
for (const z of ZONES) {
  const t = S.zoneTimes[z.id];
  console.log(`  ${z.name.padEnd(16)} ${String(z.from).padStart(4)} m   ${t === undefined ? 'not reached' : mmss(t) + (z.from ? `  (+${((t - prev) / 60).toFixed(1)} min)` : '')}`);
  if (t !== undefined) prev = t;
}
console.log(`  THE CORE         ${String(CORE_DEPTH).padStart(4)} m   ${S.coreTime ? `${mmss(S.coreTime.t)}  (run #${S.coreTime.run})` : 'not reached'}`);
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
