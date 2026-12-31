// Vite config shared by every starter.
//
// In the template repo the game lives in starters/<engine>/ and scripts/dev.mjs
// or scripts/build.mjs set STARTER=<engine>. In a game repo (after
// `npm run new-game`) the game lives at the repo root and STARTER is unset.
//
// Every starter imports the CrazyGames layer as `import cg from '@cg'`, which
// always resolves to the one shared src/cg.js.

import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const starter = process.env.STARTER;
const root = starter ? path.join(HERE, 'starters', starter) : HERE;

// Dev server only: the cover scene (src/scenes/Cover.js) POSTs its snapshot here and
// it is saved as covers/<name>.png. Nothing of this is in the build.
const coverCapture = {
  name: 'cover-capture',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__capture', (req, res) => {
      const name = new URL(req.url, 'http://local').searchParams.get('name') || '';
      if (req.method !== 'POST' || !/^[a-z0-9-]+\.png$/.test(name)) {
        res.statusCode = 400;
        return res.end('POST /__capture?name=<a-z0-9->.png');
      }
      const chunks = [];
      let size = 0;
      req.on('data', (c) => {
        size += c.length;
        if (size > 30 * 1024 * 1024) req.destroy();
        else chunks.push(c);
      });
      req.on('end', () => {
        fs.mkdirSync(path.join(HERE, 'covers'), { recursive: true });
        fs.writeFileSync(path.join(HERE, 'covers', name), Buffer.concat(chunks));
        res.end('saved');
      });
    });
  },
};

// Dev server only: the preview-video capture (src/video.js) POSTs batches of frames here
// ([{ i, png: base64 }]); each is saved as videos/frames/<dir>/f00000.png (gitignored).
// Nothing of this is in the build.
const frameCapture = {
  name: 'frame-capture',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/__frame', (req, res) => {
      const q = new URL(req.url, 'http://local').searchParams;
      const dir = q.get('dir') || '';
      if (req.method !== 'POST' || !/^[a-z0-9-]+$/.test(dir)) {
        res.statusCode = 400;
        return res.end('POST /__frame?dir=<a-z0-9-> with [{ i, png }]');
      }
      const chunks = [];
      let size = 0;
      req.on('data', (c) => {
        size += c.length;
        if (size > 200 * 1024 * 1024) req.destroy();
        else chunks.push(c);
      });
      req.on('end', () => {
        let frames;
        try {
          frames = JSON.parse(Buffer.concat(chunks).toString());
        } catch {
          res.statusCode = 400;
          return res.end('bad JSON');
        }
        const out = path.join(HERE, 'videos', 'frames', dir);
        fs.mkdirSync(out, { recursive: true });
        for (const f of frames) {
          if (!Number.isInteger(f.i) || f.i < 0 || f.i > 99999 || typeof f.png !== 'string') continue;
          fs.writeFileSync(path.join(out, `f${String(f.i).padStart(5, '0')}.png`), Buffer.from(f.png, 'base64'));
        }
        res.end('saved');
      });
    });
  },
};

// `npm run build:web` (mode 'web') is the version for GitHub Pages: no CrazyGames SDK, no ads.
// __WEB__ switches the SDK off in src/cg.js; this plugin takes its script tag out of the page.
const FAVICON = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>⛏️</text></svg>";
const DESCRIPTION = 'Drill down through five zones, chain breaks into Overdrive, upgrade your drill and try to reach the core. Free in your browser.';
const webPage = {
  name: 'web-page',
  transformIndexHtml: {
    order: 'pre',
    handler(html) {
      const out = html.replace(/\s*<!-- CrazyGames SDK[\s\S]*?<\/script>/, '');
      if (/crazygames/i.test(out)) throw new Error('index.html still mentions CrazyGames');
      return out.replace('</title>', `</title>\n    <meta name="description" content="${DESCRIPTION}" />\n    <link rel="icon" href="${FAVICON}" />`);
    },
  },
};

export default defineConfig(({ mode }) => ({
  define: { __WEB__: JSON.stringify(mode === 'web') },
  plugins: mode === 'web' ? [webPage] : [coverCapture, frameCapture],
  root,
  base: './', // relative URLs in the built index.html (CrazyGames requires relative paths)
  publicDir: 'public', // copied as-is: public/assets/x.png -> dist/assets/x.png
  resolve: {
    alias: [{ find: /^@cg$/, replacement: path.join(HERE, 'src/cg.js') }],
  },
  // 127.0.0.1 => SDK 'local' mode (demo ads); captured frames and covers are not watched
  server: { host: '127.0.0.1', port: 8080, watch: { ignored: ['**/videos/**', '**/covers/**'] } },
  preview: { host: '127.0.0.1', port: 8080 },
  build: {
    outDir: path.join(HERE, 'dist'),
    emptyOutDir: true,
    assetsDir: 'bundle', // Vite's JS/CSS go to dist/bundle/, your files stay in dist/assets/
    chunkSizeWarningLimit: 2048, // Phaser alone is ~1.2 MB minified; that's expected
    sourcemap: false,
  },
}));
