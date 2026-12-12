// Save data (schema v1, docs/DESIGN.md section 8), stored under one key through
// cg.save/cg.load: SDK.data on CrazyGames, localStorage elsewhere.
import cg from '@cg';
import { CFG, UPGRADES, STREAK_MULT, droneShare, fx } from './data/balance.js';

export const SAVE_KEY = 'cb_save';
export const SAVE_VERSION = 1;

function fresh() {
  const now = Date.now();
  return {
    v: SAVE_VERSION,
    seed: (Math.random() * 2 ** 31) | 0,
    createdAt: now,
    lastSeen: now,
    gems: 0,
    lifetimeGems: 0,
    bestDepth: 0,
    bestDepthAt: 0,
    zonesSeen: 1,
    upgrades: Object.fromEntries(UPGRADES.map((u) => [u.id, 0])),
    incomeRate: 0,
    recentRuns: [],
    daily: { lastClaimDay: '', streak: 0 },
    ads: { lastAdAt: 0, lastRewardOfferRun: -99 },
    stats: { runs: 0, blocks: 0, overdrives: 0, playSec: 0, rewardedWatched: 0 },
    tutorial: { step: 0 },
    settings: { shake: 1, flashes: true, music: true },
  };
}

// Older versions are upgraded one step at a time. v1 is the first.
function migrate(s) {
  if (!s || typeof s !== 'object') return null;
  if (typeof s.v !== 'number') return null;
  // if (s.v === 1) { ...; s.v = 2; }
  return s;
}

const num = (v, d = 0) => (Number.isFinite(v) ? v : d);

function validate(s) {
  const f = fresh();
  const out = { ...f, ...s };
  out.gems = Math.max(0, num(out.gems));
  out.lifetimeGems = Math.max(0, num(out.lifetimeGems));
  out.bestDepth = Math.max(0, Math.floor(num(out.bestDepth)));
  out.zonesSeen = Math.min(5, Math.max(1, Math.floor(num(out.zonesSeen, 1))));
  out.incomeRate = Math.max(0, num(out.incomeRate));
  out.lastSeen = num(out.lastSeen, Date.now());
  out.upgrades = { ...f.upgrades };
  for (const u of UPGRADES) out.upgrades[u.id] = Math.min(u.max, Math.max(0, Math.floor(num(s.upgrades?.[u.id]))));
  out.recentRuns = Array.isArray(s.recentRuns) ? s.recentRuns.filter((r) => Array.isArray(r) && r.length === 2).slice(-5) : [];
  out.daily = { ...f.daily, ...(s.daily || {}) };
  out.ads = { ...f.ads, ...(s.ads || {}) };
  out.stats = { ...f.stats, ...(s.stats || {}) };
  out.tutorial = { ...f.tutorial, ...(s.tutorial || {}) };
  out.settings = { ...f.settings, ...(s.settings || {}) };
  return out;
}

let save = null;
let bootOffline = null;

export function getSave() {
  if (save) return save;
  const raw = cg.load(SAVE_KEY, null);
  const m = migrate(raw);
  if (raw && !m) cg.save('cb_save_corrupt', raw);
  save = m ? validate(m) : fresh();
  // Work out offline earnings now, before any save can move lastSeen
  // (a hidden tab saves on visibilitychange while the game is still loading).
  bootOffline = computeOffline();
  return save;
}

/** The offline earnings found when the save was loaded; returns them once. */
export function takeOffline() {
  const o = bootOffline || { gems: 0, seconds: 0, capped: false };
  bootOffline = null;
  return o;
}

export function writeSave() {
  if (!save) return;
  save.lastSeen = Date.now();
  cg.save(SAVE_KEY, save);
}

export function resetSave() {
  save = fresh();
  writeSave();
}

/** Record a finished run for the rolling income rate (gems per second incl. shop time). */
export function recordRun(seconds, gems) {
  const s = getSave();
  s.recentRuns.push([Math.round((seconds + CFG.recallTime + CFG.shopTime) * 10) / 10, gems]);
  s.recentRuns = s.recentRuns.slice(-5);
  const t = s.recentRuns.reduce((a, r) => a + r[0], 0);
  const g = s.recentRuns.reduce((a, r) => a + r[1], 0);
  s.incomeRate = t > 0 ? g / t : 0;
}

/** Offline drone earnings since lastSeen. Returns { gems, seconds, capped } (gems 0 if nothing to show). */
export function computeOffline(now = Date.now()) {
  const s = getSave();
  const away = (now - s.lastSeen) / 1000;
  if (!(away > 0)) return { gems: 0, seconds: 0, capped: false }; // clock went backwards
  const L = s.upgrades;
  const capS = fx.capH(L) * 3600;
  const secs = Math.min(away, capS);
  const gems = s.incomeRate * droneShare(L) * secs;
  if (away < 120 || L.drones < 1 || gems < 1) return { gems: 0, seconds: away, capped: false };
  return { gems, seconds: secs, capped: away > capS };
}

// ---------------------------------------------------------------- daily crate
export const dayKey = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const dayDiff = (a, b) => Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);

/** Daily crate state: available after the 3rd run, once per local calendar day. */
export function dailyState(now = Date.now()) {
  const s = getSave();
  const today = dayKey(now);
  const unlocked = s.stats.runs >= 3;
  const claimedToday = s.daily.lastClaimDay === today;
  let streak = s.daily.streak; // streak after claiming today
  if (!s.daily.lastClaimDay) streak = 1;
  else if (!claimedToday) {
    const gap = dayDiff(s.daily.lastClaimDay, today);
    streak = gap === 1 ? s.daily.streak + 1 : Math.max(1, s.daily.streak - 2); // a missed day drops 2, not to 1
  }
  const mult = STREAK_MULT[Math.min(streak, STREAK_MULT.length) - 1] ?? 1;
  const gems = Math.max(50, s.incomeRate * 60 * CFG.dailyMinutes) * mult;
  return { unlocked, available: unlocked && !claimedToday, streak, mult, gems };
}

export function claimDaily(now = Date.now()) {
  const st = dailyState(now);
  if (!st.available) return 0;
  const s = getSave();
  s.daily = { lastClaimDay: dayKey(now), streak: st.streak };
  addGems(st.gems);
  writeSave();
  return st.gems;
}

export function addGems(n) {
  const s = getSave();
  s.gems += n;
  s.lifetimeGems += n;
}
