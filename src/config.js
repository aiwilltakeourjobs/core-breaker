// Per-game settings.
// Responsive game size. The logical size follows the device: about 1.5 game px per
// CSS px, with the short side between 480 and 720. So every phone gets the same
// density (text and buttons stay readable and tappable), tablets and desktops get
// 720 on the short side (desktop 16:9 is exactly 1280×720), and the long side
// follows the screen's shape, so there are no black bars. Portrait vs landscape
// comes from the aspect ratio, never from touch support. Scenes lay out from
// this.scale.width/height and rebuild on the 'relayout' event (see main.js).
export const view = { css: 1 }; // CSS px per game px, kept current by main.js

/** Size of the game's parent box (the safe area, see style.css) in CSS px. */
export function parentSize() {
  const el = document.getElementById('game');
  return { w: el?.clientWidth || window.innerWidth, h: el?.clientHeight || window.innerHeight };
}

export function viewSize({ w, h } = parentSize()) {
  const portrait = h > w;
  const short = Math.max(1, portrait ? w : h);
  const long = Math.max(1, portrait ? h : w);
  const S = Math.min(720, Math.max(480, Math.round(short * 1.5)));
  const L = Math.round(Math.min(S * 2.4, Math.max(S * 1.25, (long * S) / short)));
  const width = portrait ? S : L;
  const height = portrait ? L : S;
  return { width, height, css: Math.min(w / width, h / height) };
}

/** Smallest touch target, in game px (46 CSS px; guidelines say at least 44). */
export const tapSize = () => Math.ceil(46 / view.css);
/** A touch screen (phone, tablet, touch laptop): say "Tap", hide keyboard hints. */
export const isTouch = () => (window.matchMedia?.('(pointer: coarse)').matches ?? false) || navigator.maxTouchPoints > 0;
/** Smallest font size, in game px (about 11 CSS px on a phone). */
export const MIN_FONT = 17;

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
