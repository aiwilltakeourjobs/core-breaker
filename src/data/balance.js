// Balance data shared by the game and tools/balance-sim.mjs.
// Numbers and reasoning: docs/DESIGN.md sections 4 and 5. Change them here only.

export const CFG = {
  baseFuel: 22, // fuel units; 1 unit burns per second while the motor runs
  basePower: 4, // drill damage per second (HP/s)
  moveTime: 0.13, // seconds to travel one tile
  minBreak: 0.07, // a block never breaks faster than this
  sideBlocks: 0.6, // (sim) extra blocks dug sideways per metre
  steer: 1.25, // (sim) effective ore-rate multiplier from steering toward ore
  // Round 2: steady income and reasons to steer (see docs/DESIGN.md, Round-2 notes)
  depthBonus: 0.3, // gems per new metre dug this run, x ore value at that depth: a floor, so a run never pays ~0
  pocketEvery: 5, // every 5 m: a 2-ore pocket 1-2 columns off the straight-down path
  fuelEvery: 16, // every 16 m: a fuel cell 2-3 columns off the path
  bedrockFrom: 45, // from 45 m, unbreakable bedrock slabs (3-5 wide) force steering
  bedrockEvery: 8,
  milestoneOres: 8, // first time past a milestone: 8 ores' worth of gems
  rubbleGems: 0.2, // gems per broken block at 0 m (grows with depth like ore); no run pays 0
  hpGrowth: 1.023, // block HP multiplier per metre
  valueGrowth: 1.02, // gem value multiplier per metre
  oreGems: 2.5, // gems from one common ore at 0 m
  sealRows: 2, // rows of hard seal rock at each zone border
  sealHpMult: 5,
  overdriveAvg: 1.25, // (sim) average speed bonus from Momentum/Overdrive (~35% uptime at 1.75x)
  recallTime: 2.0, // winch ride back to the surface (s)
  shopTime: 9, // (sim) seconds spent in the shop between runs
  droneShare: 0.004, // each drone earns 0.4% of the recent income rate
  dspeedStep: 0.1, // Drone Overclock: +10% drone output per level
  offlineCapH: 2, // base offline cap (hours); Drone Cargo adds 1 h per level
  dailyMinutes: 5, // daily crate = N minutes of recent income x streak multiplier
  // In-game only
  momentumWindow: 0.6, // s of not drilling (pauses, walking) before the chain starts to drain
  momentumPips: 12,
  overdriveTime: 3, // s
  overdrivePower: 1.75, // drill power multiplier during Overdrive
  overdriveGems: 1.25,
  fuelCellFuel: 3, // a fuel cell adds this much fuel (fixed, so fast late-game rows can't make runs endless)
};

export const RARE_MULT = 6;

// The goal: the planet's core, at the bottom of The Heartcore. Picked with
// tools/balance-sim.mjs (see docs/DESIGN.md): about 40 min for the sim's efficient
// player, so roughly 45-60 min for a typical one. Digging continues past it (best depth).
export const CORE_DEPTH = 800;
export const MILESTONES = [10, 25, 50, 75, 100, 130, 170, 210, 250, 300, 340, 400, 460, 520, 580, 650, 720, 800];

// Visual keys refer to textures loaded in Preload (Kenney Voxel Pack tiles).
// `tint` multiplies the tile colour to give each zone its own palette.
export const ZONES = [
  {
    id: 'crust', name: 'Rustroot Crust', from: 0, ore: 0.17, rare: 0.02, hazard: 0, hazardFuel: 0,
    bg: [0x3a2414, 0x1c110a], glow: 0xffb36b, light: 0xfff1d8,
    blocks: {
      soft: { key: 'dirt', hp: 1 },
      mid: { key: 'gravel_dirt', hp: 1.5 },
      hard: { key: 'stone', hp: 2.5 },
      wall: { key: 'rock', hp: 6 },
      ore: { key: 'stone_browniron', name: 'Copper', gem: 'ore_iron', gemTint: 0xffa25c },
      rare: { key: 'stone_silver', name: 'Silverite', gem: 'ore_silver', gemTint: 0xe8f4ff },
    },
    mix: { soft: 0.55, mid: 0.25, hard: 0.15, wall: 0.05 },
    seal: { key: 'brick_red', tint: 0x9a6a50 },
  },
  {
    id: 'prism', name: 'Prism Caverns', from: 50, ore: 0.2, rare: 0.03, hazard: 0.03, hazardFuel: 2,
    bg: [0x1c1640, 0x0a0820], glow: 0x9f7bff, light: 0xd9ccff,
    blocks: {
      soft: { key: 'greystone', hp: 1, tint: 0xb8b0e0 },
      mid: { key: 'greystone_sand', hp: 2, tint: 0xa89ed8 },
      hard: { key: 'ice', hp: 1.5, crystal: true },
      wall: { key: 'rock', hp: 6, tint: 0x7a64c8 },
      ore: { key: 'greystone_ruby', name: 'Amethyne', tint: 0xd2c4ff, gem: 'ore_ruby', gemTint: 0xc77dff },
      rare: { key: 'stone_diamond', name: 'Prismite', tint: 0xc8c0ff, gem: 'ore_diamond', gemTint: 0x8ff7ff },
      hazard: { key: 'lava', tint: 0xff7ae0, name: 'Shard cluster' },
    },
    mix: { soft: 0.45, mid: 0.2, hard: 0.3, wall: 0.05 },
    crystalTints: [0x5ff0ff, 0xff6ad5, 0xffc04a],
    seal: { key: 'brick_grey', tint: 0x8a7cff },
  },
  {
    id: 'cinder', name: 'Cinder Veins', from: 170, ore: 0.2, rare: 0.03, hazard: 0.05, hazardFuel: 3,
    bg: [0x2a0d06, 0x120402], glow: 0xff5a1f, light: 0xffd2a8,
    blocks: {
      soft: { key: 'redstone', hp: 1, tint: 0x8a5a4a },
      mid: { key: 'redsand', hp: 1.5, tint: 0xd06a3a },
      hard: { key: 'redstone_sand', hp: 2.5, tint: 0x6a4a40 },
      wall: { key: 'rock', hp: 6, tint: 0x3a3040 },
      ore: { key: 'stone_gold', name: 'Ember garnet', tint: 0xb07a6a, gem: 'ore_ruby', gemTint: 0xff6a3a },
      rare: { key: 'stone_gold', name: 'Sunstone', tint: 0xffd090, gem: 'ore_gold', gemTint: 0xffe066 },
      hazard: { key: 'lava', name: 'Lava pocket' },
    },
    mix: { soft: 0.5, mid: 0.25, hard: 0.2, wall: 0.05 },
    seal: { key: 'rock', tint: 0x241c24 },
  },
  {
    id: 'rime', name: 'Rimefrost Vault', from: 340, ore: 0.21, rare: 0.04, hazard: 0.05, hazardFuel: 4,
    bg: [0x0e2a40, 0x061420], glow: 0x7fe0ff, light: 0xe6f8ff,
    blocks: {
      soft: { key: 'ice', hp: 1, ice: true },
      mid: { key: 'brick_grey', hp: 1.5, tint: 0xc8e4f4 },
      hard: { key: 'stone_snow', hp: 2 },
      wall: { key: 'snow', hp: 6, tint: 0x9cc8e8 },
      ore: { key: 'stone_silver', name: 'Frostpearl', tint: 0xcfe8ff, gem: 'ore_silver', gemTint: 0xbff0ff },
      rare: { key: 'stone_diamond', name: 'Runecut sapphire', tint: 0xa8c8ff, gem: 'ore_diamond', gemTint: 0x5aa8ff },
      hazard: { key: 'lava', tint: 0x9ff0ff, name: 'Frost vent' },
    },
    mix: { soft: 0.45, mid: 0.25, hard: 0.25, wall: 0.05 },
    seal: { key: 'snow', tint: 0x6aa0d0 },
  },
  {
    id: 'heart', name: 'The Heartcore', from: 580, ore: 0.22, rare: 0.05, hazard: 0.06, hazardFuel: 5,
    bg: [0x34082e, 0x12020f], glow: 0xff3fa8, light: 0xffc8ec,
    blocks: {
      soft: { key: 'cotton_red', hp: 1, tint: 0xa04880 },
      mid: { key: 'lava', hp: 1, tint: 0xff5ac8, vein: true },
      hard: { key: 'cotton_blue', hp: 2, tint: 0x2f8f8c },
      wall: { key: 'rock', hp: 6, tint: 0x1f5a60 },
      ore: { key: 'redstone_emerald', name: 'Corestone', tint: 0x9affd8, gem: 'ore_emerald', gemTint: 0x5affb0 },
      rare: { key: 'stone_diamond', name: 'Void opal', tint: 0xff9ae8, gem: 'ore_diamond', gemTint: 0xff6ad8 },
      hazard: { key: 'cotton_green', tint: 0x302048, name: 'Void pocket' },
    },
    mix: { soft: 0.45, mid: 0.25, hard: 0.25, wall: 0.05 },
    seal: { key: 'cotton_blue', tint: 0x5a2a70 },
  },
];

// cost(level) = round(base * growth^level); `unlock` = best depth (m) needed to see it in the shop
export const UPGRADES = [
  { id: 'drill', summary: 'Faster drilling', name: 'Drill Bit', base: 12, growth: 1.34, max: 999, unlock: 0, desc: 'Drill power ×1.25' },
  { id: 'fuel', summary: 'Longer runs', name: 'Fuel Tank', base: 15, growth: 1.55, max: 25, unlock: 0, desc: '+3 fuel' },
  { id: 'polish', summary: 'More gems from ore', name: 'Gem Polish', base: 25, growth: 1.5, max: 999, unlock: 0, desc: '+20% gem value' },
  { id: 'engine', summary: 'Move faster', name: 'Treads', base: 40, growth: 1.55, max: 10, unlock: 25, desc: '+10% move speed' },
  { id: 'magnet', summary: 'Bonus gems, wider pull', name: 'Gem Magnet', base: 50, growth: 1.6, max: 8, unlock: 25, desc: '+5% gems, pulls gems in sooner' },
  { id: 'drones', summary: 'Earn gems while away', name: 'Drone Bay', base: 120, growth: 1.85, max: 10, unlock: 50, desc: '+1 drone (mines offline)' },
  { id: 'elevator', summary: 'Start each run deeper', name: 'Express Lift', base: 200, growth: 2.1, max: 6, unlock: 75, desc: 'Start deeper each run' },
  { id: 'storage', summary: 'Drones store more while away', name: 'Drone Cargo', base: 400, growth: 1.8, max: 10, unlock: 100, desc: '+1 h offline storage' },
  { id: 'lucky', summary: 'Chance of instant 3× breaks', name: 'Lucky Strike', base: 600, growth: 1.65, max: 10, unlock: 100, desc: '+3% instant break, 3× gems' },
  { id: 'hull', summary: 'Hazards hurt less', name: 'Hull Plating', base: 800, growth: 1.7, max: 8, unlock: 100, desc: 'Hazards cost 10% less' },
  { id: 'sense', summary: 'More ore in the rock', name: 'Ore Sense', base: 1500, growth: 1.7, max: 10, unlock: 130, desc: '+6% ore chance' },
  { id: 'coolant', summary: 'Less fuel burn, longer Overdrive', name: 'Coolant Loop', base: 4e3, growth: 1.75, max: 10, unlock: 170, desc: '−3% fuel burn, longer Overdrive' },
  { id: 'blast', summary: 'Blast a 3×3 hole (Space)', name: 'Blast Charges', base: 6e3, growth: 2.0, max: 5, unlock: 170, desc: '+1 3×3 blast per run (Space)' },
  { id: 'dspeed', summary: 'Drones earn more', name: 'Drone Overclock', base: 1.2e4, growth: 2.1, max: 15, unlock: 170, desc: '+10% drone output' },
  { id: 'reserve', summary: 'Free refill once per run', name: 'Reserve Canister', base: 1e5, growth: 2.2, max: 5, unlock: 340, desc: 'Auto-refill 6% once per run' },
];

export const cost = (u, lvl) => Math.round(u.base * u.growth ** lvl);

// Effects. L = map of upgrade id -> level.
export const fx = {
  power: (L) => CFG.basePower * 1.25 ** L.drill,
  fuel: (L) => CFG.baseFuel + 3 * L.fuel,
  gemMult: (L) => 1 + 0.2 * L.polish + (L.polish >= 10 ? 0.5 : 0) + (L.polish >= 20 ? 1 : 0),
  moveTime: (L) => CFG.moveTime / (1 + 0.1 * L.engine),
  collect: (L) => 1 + 0.05 * L.magnet, // every gem is collected (they fly to the pod); Magnet adds value
  magnetRadius: (L) => 1 + 0.5 * L.magnet, // tiles
  drones: (L) => L.drones,
  liftPct: (L) => [0, 0.2, 0.35, 0.5, 0.6, 0.7, 0.75][L.elevator] ?? 0.75,
  capH: (L) => CFG.offlineCapH + L.storage,
  crit: (L) => 0.03 * L.lucky,
  hull: (L) => 0.1 * L.hull,
  oreMult: (L) => 1 + 0.06 * L.sense,
  burn: (L) => 1 - 0.03 * L.coolant,
  overdriveTime: (L) => CFG.overdriveTime + 0.3 * L.coolant,
  blasts: (L) => L.blast,
  droneMul: (L) => 1 + CFG.dspeedStep * L.dspeed,
  reserve: (L) => 0.06 * L.reserve,
};

/** Share of the recent income rate the drones earn (online and offline). */
export const droneShare = (L) => CFG.droneShare * fx.drones(L) * fx.droneMul(L);

export const zoneAt = (d) => {
  let z = ZONES[0];
  for (const zz of ZONES) if (d >= zz.from) z = zz;
  return z;
};
export const zoneIndex = (d) => ZONES.indexOf(zoneAt(d));
export const isSealRow = (d) => ZONES.some((z) => z.from > 0 && d >= z.from && d < z.from + CFG.sealRows);
export const blockHp = (d, mult = 1) => CFG.hpGrowth ** d * mult * (isSealRow(d) ? CFG.sealHpMult : 1);
export const oreValue = (d) => CFG.oreGems * CFG.valueGrowth ** d;
export const milestoneGems = (m) => Math.round(CFG.milestoneOres * oreValue(m));
/** Bedrock slab in row depth d (or null): { from, len } columns. `h` = the row's hash. */
export const bedrockAt = (d, h) => (d >= CFG.bedrockFrom && d % CFG.bedrockEvery === 6 ? { from: h % 9, len: 3 + ((h >>> 4) % 3) } : null);

export const STREAK_MULT = [1, 1.5, 2, 2.5, 3, 4, 6];
