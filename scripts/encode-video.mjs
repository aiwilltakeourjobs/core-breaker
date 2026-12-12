#!/usr/bin/env node
// Encode the CrazyGames preview videos from the captured frames (see src/video.js).
//
//   node scripts/encode-video.mjs            (the final cover: covers/cover-landscape.png,
//                                             covers/cover-portrait-1080x1620.png)
//   node scripts/encode-video.mjs --cover a  (one of the concept covers a|b|c instead)
//
// Each video: the cover still for 0.7 s, then the 30 fps reel, scaled 1.5x (Lanczos)
// from the game's layout size to 1920x1080 / 1080x1620. H.264, yuv420p, no audio,
// +faststart. Output: videos/preview-landscape.mp4 and videos/preview-portrait.mp4.
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const cover = args.includes('--cover') ? (args[args.indexOf('--cover') + 1] || '').toLowerCase() : '';
if (cover && !/^[abc]$/.test(cover)) throw new Error('--cover a|b|c');
const FFMPEG = fs.existsSync('/opt/homebrew/bin/ffmpeg') ? '/opt/homebrew/bin/ffmpeg' : 'ffmpeg';

const JOBS = [
  { dir: 'landscape', w: 1920, h: 1080, still: cover ? `cover-${cover}-landscape.png` : 'cover-landscape.png' },
  // the final portrait cover is also rendered at the video's own size, so it is not upscaled
  { dir: 'portrait', w: 1080, h: 1620, still: cover ? `cover-${cover}-portrait.png` : 'cover-portrait-1080x1620.png' },
];

for (const j of JOBS) {
  const frames = path.join(ROOT, 'videos', 'frames', j.dir);
  if (!fs.existsSync(path.join(frames, 'f00000.png'))) throw new Error(`no frames in ${frames}: capture them first (src/video.js)`);
  const out = path.join(ROOT, 'videos', `preview-${j.dir}.mp4`);
  const fit = `scale=${j.w}:${j.h}:flags=lanczos,setsar=1,fps=30,format=yuv420p`;
  const r = spawnSync(FFMPEG, [
    '-y', '-loglevel', 'error',
    '-loop', '1', '-framerate', '30', '-t', '0.7', '-i', path.join(ROOT, 'covers', j.still),
    '-framerate', '30', '-i', path.join(frames, 'f%05d.png'),
    '-filter_complex', `[0:v]${fit}[c];[1:v]${fit}[g];[c][g]concat=n=2:v=1:a=0[v]`,
    '-map', '[v]', '-an',
    '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', '30',
    '-movflags', '+faststart',
    out,
  ], { stdio: 'inherit' });
  if (r.status !== 0) process.exit(r.status ?? 1);
  console.log(`${path.relative(ROOT, out)}  ${(fs.statSync(out).size / 1048576).toFixed(1)} MB`);
}
