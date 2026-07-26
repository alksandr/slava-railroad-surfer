import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync, rmSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';

/**
 * The review harness's capture sink writes browser-supplied PNGs to disk. Both halves of the
 * destination — the directory AND the view name — come from a web page, and a dev server
 * accepts cross-origin POSTs, so this endpoint is reachable by any page open at the time.
 * These tests pin the containment rules.
 */
const ROOT = resolve(import.meta.dirname, '..');

const server = await createServer({
  configFile: resolve(ROOT, 'vite.config.ts'),
  root: ROOT,
  server: { host: '127.0.0.1', port: 0 },
});
await server.listen();
const base = `http://127.0.0.1:${server.httpServer.address().port}`;
test.after(async () => server.close());

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const post = (payload) =>
  fetch(`${base}/__capture-sink`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(payload),
  });

test('a traversing view name cannot escape the repo', async () => {
  // `render-../../../..` — the first segment is an ordinary directory name, so it is pushed
  // and each following `..` pops a REAL level. Confining only `dir` misses this entirely.
  const escaped = resolve(ROOT, '..', 'capture-sink-escape.png');
  const response = await post({
    dir: 'artifacts',
    images: { '../../../capture-sink-escape': PNG },
  });

  assert.equal(response.status, 400);
  assert.ok(!existsSync(escaped), `sink wrote outside the repo to ${escaped}`);
});

test('a traversing dir cannot escape the repo', async () => {
  const escaped = resolve(ROOT, '..', 'capture-sink-dir-escape');
  const response = await post({ dir: '../capture-sink-dir-escape', images: { match: PNG } });

  assert.equal(response.status, 400);
  assert.ok(!existsSync(escaped), `sink wrote outside the repo to ${escaped}`);
});

test('an ordinary capture still lands where it was asked to', async () => {
  const dir = 'artifacts/.capture-sink-test';
  const written = resolve(ROOT, dir, 'render-match.png');
  try {
    const response = await post({ dir, images: { match: PNG } });
    assert.equal(response.status, 200);
    assert.deepEqual((await response.json()).written, [`${dir}/render-match.png`]);
    assert.ok(existsSync(written), 'a well-formed capture should be written');
  } finally {
    rmSync(resolve(ROOT, dir), { recursive: true, force: true });
  }
});
