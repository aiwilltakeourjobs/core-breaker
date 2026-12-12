// Background music: one looping track at a time, cross-faded on scene changes.
// Tracks: Kevin MacLeod (incompetech.com), CC BY 4.0. See CREDITS.md.
//
// Music is streamed from an <audio> element instead of going through Phaser's
// loader, which would decode the 3.4-minute dig track to ~78 MB of PCM before the
// game starts. The element is routed into Phaser's WebAudio graph (its master mute
// node), so the CrazyGames mute, ad mute and the sound toggle still silence it, and
// volume works on iOS (where element.volume is ignored).

const TRACKS = {
  'music-surface': { url: 'assets/music/music-surface.m4a', volume: 0.32 },
  'music-dig': { url: 'assets/music/music-dig.m4a', volume: 0.26 },
};

let game = null;
let enabled = true;
let wanted = null;
let current = null; // { key, el, gain, volume }
let hiddenPause = false;
const cache = {}; // one <audio> element (and WebAudio source) per track, reused across scenes

export function initMusic(g, on = true) {
  game = g;
  enabled = on;
  // Autoplay rules: retry on the first gesture if play() was refused.
  const kick = () => current && !hiddenPause && current.el.paused && current.el.play().catch(() => {});
  for (const ev of ['pointerdown', 'keydown', 'touchend']) window.addEventListener(ev, kick, { passive: true });
}

function getTrack(key) {
  if (cache[key]) return cache[key];
  const t = TRACKS[key];
  const el = new Audio(t.url);
  el.loop = true;
  el.preload = 'auto';
  const ctx = game.sound.context;
  let gain = null;
  if (ctx && game.sound.destination) {
    try {
      gain = ctx.createGain();
      gain.gain.value = 0;
      ctx.createMediaElementSource(el).connect(gain); // allowed once per element, hence the cache
      gain.connect(game.sound.destination);
    } catch {
      gain = null;
    }
  }
  if (!gain) el.volume = 0; // HTML5 audio fallback
  cache[key] = { key, el, gain, volume: t.volume, stopTimer: 0 };
  return cache[key];
}

function fadeTo(track, to, ms) {
  if (track.gain) {
    const g = track.gain.gain;
    const now = game.sound.context.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(to, now + ms / 1000);
  } else {
    const from = track.el.volume;
    const t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / ms);
      track.el.volume = (game.sound.mute ? 0 : 1) * (from + (to - from) * k);
      if (k < 1) setTimeout(step, 40);
    };
    step();
  }
}

function stop(track, ms) {
  fadeTo(track, 0, ms);
  clearTimeout(track.stopTimer);
  track.stopTimer = setTimeout(() => track !== current && track.el.pause(), ms + 50);
}

/** Ask for a track; cross-fades from whatever is playing. */
export function playMusic(key) {
  wanted = key;
  if (!game || !enabled || !TRACKS[key]) return;
  if (current && current.key === key) return;
  if (current) stop(current, 600);
  current = getTrack(key);
  clearTimeout(current.stopTimer);
  if (!hiddenPause) current.el.play().catch(() => {}); // refused before the first gesture; retried in initMusic
  fadeTo(current, current.volume, 900);
}

export function setMusicEnabled(on) {
  enabled = on;
  if (!on && current) {
    stop(current, 300);
    current = null;
  } else if (on && wanted) {
    playMusic(wanted);
  }
}

/** Pause the element while the tab is hidden (the WebAudio context is suspended too). */
export function pauseMusic(paused) {
  hiddenPause = paused;
  if (!current) return;
  if (paused) current.el.pause();
  else current.el.play().catch(() => {});
}

/** For debugging: what is playing. `gain` is the fade node; muting happens after it, in Phaser's master node. */
export const musicState = () =>
  current
    ? {
        key: current.key,
        paused: current.el.paused,
        time: current.el.currentTime,
        gain: current.gain?.gain.value ?? current.el.volume,
        muted: !!game?.sound.mute,
        context: game?.sound.context?.state ?? 'none',
      }
    : null;
