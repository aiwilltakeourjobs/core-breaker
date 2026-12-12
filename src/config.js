// Per-game settings.
// Two layouts: landscape 1280×720 and portrait 720×1280, picked from the viewport's
// aspect ratio (not from touch support). See main.js for the live switch.
export const LANDSCAPE = { width: 1280, height: 720 };
export const PORTRAIT = { width: 720, height: 1280 };
export const isPortraitView = () => window.innerHeight > window.innerWidth;
/** Portrait is 720 wide; its height follows the screen's shape (tall phones get more shaft). */
export function viewSize() {
  if (!isPortraitView()) return { ...LANDSCAPE };
  const h = Math.round((720 * window.innerHeight) / Math.max(1, window.innerWidth));
  return { width: 720, height: Math.max(1100, Math.min(1600, h)) };
}

export const GAME_ID = 'core-breaker'; // internal id (the game's old working title); keep it so saves survive. Namespaces the localStorage fallback so games on one origin don't share saves
export const WIDTH = 1280; // logical 16:9 resolution; the Scale manager letterboxes it to any screen
export const HEIGHT = 720;
// Lilita One (OFL) replaces this once it is bundled; until then a bold system stack.
export const FONT = '"Lilita One", "Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif';

// Mine layout
export const TILE = 64; // on-screen block size (Kenney tiles are 128 px, drawn at 0.5)
export const COLS = 13;
export const SHAFT_X = (WIDTH - COLS * TILE) / 2; // left edge of column 0
export const SURFACE_Y = 300; // world y of the top of row 0 (depth 1 m)

// UI palette (sci-fi navy + amber, matches the pod)
export const C = {
  panel: 0x101a2e,
  panelLight: 0x1b2a46,
  edge: 0x3b5b8a,
  accent: 0xffc83d,
  accentDark: 0xd99a10,
  good: 0x2fd07a,
  bad: 0xe8453c,
  text: '#f2f6ff',
  dim: '#93a4c3',
  gold: '#ffd23f',
  cyan: '#6ff2ff',
};
