import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Dev-only sink for the img2threejs review harness.
 *
 * `review.html` renders each asset to a canvas and reads it back with `toDataURL`, but a
 * browser page cannot write those PNGs anywhere the pipeline can measure them — the renders
 * were previously moved by hand, which is why they drifted out of sync with the code. POST
 * `{ dir, images: { view: dataUrl } }` here and the captures land on disk.
 *
 * `apply: 'serve'` keeps this out of the production build entirely; `review.html` is not a
 * build input either, so nothing here ships with the game.
 */
function captureSink(): Plugin {
  return {
    name: 'img2threejs-capture-sink',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__capture-sink', (request, response) => {
        if (request.method !== 'POST') return response.writeHead(405).end();
        let body = '';
        request.on('data', (chunk) => { body += chunk; });
        request.on('end', () => {
          try {
            const { dir, images } = JSON.parse(body) as { dir: string; images: Record<string, string> };
            // Confine writes to the repo: BOTH halves of the path arrive from a browser page,
            // and any page open while `vite serve` runs can POST here cross-origin.
            //
            // Checking `dir` alone is not enough. A view named `../../../tmp/evil` makes
            // `render-../../../tmp/evil.png`, whose FIRST segment `render-..` is an ordinary
            // directory name — so it is pushed, and every following `..` then pops a real
            // level and walks out of the repo. Constrain the view name, then re-check the
            // fully resolved file rather than trusting either part on its own.
            const root = resolve(server.config.root);
            const target = resolve(root, dir);
            const inside = (path: string) => path === root || path.startsWith(root + '/');
            if (!inside(target)) throw new Error(`refusing to write outside the repo: ${dir}`);
            const written: string[] = [];
            for (const [view, dataUrl] of Object.entries(images)) {
              if (!/^[A-Za-z0-9_-]+$/.test(view)) throw new Error(`refusing unsafe view name: ${view}`);
              const file = resolve(target, `render-${view}.png`);
              if (!inside(file)) throw new Error(`refusing to write outside the repo: ${view}`);
              mkdirSync(dirname(file), { recursive: true });
              writeFileSync(file, Buffer.from(dataUrl.split(',', 2)[1], 'base64'));
              written.push(file.slice(root.length + 1));
            }
            response.setHeader('content-type', 'application/json');
            response.end(JSON.stringify({ written }));
          } catch (error) {
            response.writeHead(400).end(String(error));
          }
        });
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [captureSink()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      input: {
        game: 'index.html',
        assets: 'assets.html',
      },
    },
  },
});
