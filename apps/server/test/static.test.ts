import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { staticHandler } from '../src/static.ts';

test('serves files, falls back to index.html, and stays inside the folder', async () => {
  const root = mkdtempSync(join(tmpdir(), 'web-'));
  const dist = join(root, 'dist');
  mkdirSync(join(dist, 'assets'), { recursive: true });
  writeFileSync(join(dist, 'index.html'), '<p>home</p>');
  writeFileSync(join(dist, 'assets', 'a.js'), 'x');
  writeFileSync(join(root, 'secret.txt'), 'secret');
  const handle = staticHandler(dist);
  const server = createServer((req, res) => void handle(req, res));
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  try {
    const home = await fetch(base + '/');
    assert.equal(home.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(await (await fetch(base + '/lobby/route')).text(), '<p>home</p>');
    // The About page is a path, so loading or refreshing it gets the app.
    const about = await fetch(base + '/about');
    assert.equal(about.status, 200);
    assert.equal(about.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(await about.text(), '<p>home</p>');
    const js = await fetch(base + '/assets/a.js');
    assert.equal(js.headers.get('content-type'), 'text/javascript; charset=utf-8');
    // A reload after a deploy must get the new page, which names the new hashed files.
    assert.equal(home.headers.get('cache-control'), 'no-cache');
    assert.equal(about.headers.get('cache-control'), 'no-cache');
    assert.equal(js.headers.get('cache-control'), 'public, max-age=31536000, immutable');
    assert.equal((await fetch(base + '/missing.js')).status, 404);
    for (const p of ['/../secret.txt', '/%2e%2e/secret.txt', '/..%2fsecret.txt']) {
      const res = await fetch(base + p);
      assert.notEqual(await res.text(), 'secret');
    }
  } finally {
    server.close();
  }
});
