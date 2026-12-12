// "Only 1%" on screen, honestly.
//
// There is no real player data before launch, so the game never shows a made-up
// "deeper than X% of players". It shows facts: how far the core is, or the core badge.
//
// HOOK: once there is real data (a CrazyGames leaderboard, or our own depth stats),
// make percentileFor() return a real number (0-100) for a depth. Every screen that
// uses rankLine() then shows "Deeper than X% of players" automatically.
import { CORE_DEPTH } from './data/balance.js';
import { fmt } from './format.js';

/** Real percentile of players this depth beats, or null while there is no data. */
export function percentileFor(_depth) {
  return null;
}

/** One honest line about the 1%, e.g. "Only 1% reach the core: you're 740 m away". */
export function rankLine(best, coreReached, { short = false } = {}) {
  const p = percentileFor(best);
  if (p != null) return `Deeper than ${Math.floor(p)}% of players`;
  if (coreReached) return short ? '★ Core reached: you\'re in the 1%' : '★ You reached the core: you\'re in the 1%';
  const left = Math.max(0, CORE_DEPTH - best);
  return short ? `Only 1% reach the core · ${fmt(left)} m to go` : `Only 1% reach the core: you're ${fmt(left)} m away`;
}
