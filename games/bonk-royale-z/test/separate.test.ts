import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { manifest } from '../src/manifest.ts';

const src = new URL('../src/', import.meta.url);
const files = readdirSync(src).filter((f) => f.endsWith('.ts'));
const read = (f: string) => readFileSync(new URL(f, src), 'utf8');

test('it only uses its own code, so a change to Bonk Royale cannot change it', () => {
  for (const f of files) {
    const froms = [...read(f).matchAll(/^import\b[^;']*'([^']+)'|^export [^;'=(]*from '([^']+)'|\bimport\('([^']+)'/gm)]
      .map((m) => m[1] ?? m[2] ?? m[3]);
    for (const from of froms) {
      assert.ok(/^(\.\/|\.\.\/package\.json$|three(\/|$)|@lobster\/game-sdk(\/|$))/.test(from!), `${f} imports ${from}`);
    }
  }
});

test('every setting it saves on the device is its own, not Bonk Royale\'s', () => {
  const keys = [...read('client.ts').matchAll(/const (\w+_KEY) = '([^']+)'/g)];
  assert.equal(keys.length, 4);
  for (const [, name, key] of keys) assert.ok(key!.startsWith(`${manifest.id}-`), `${name} is ${key}`);
  for (const f of files) {
    for (const [, key] of read(f).matchAll(/localStorage\.\w+\(([^,)]+)/g)) {
      assert.ok(keys.some(([, name]) => name === key), `${f} saves under ${key}`);
    }
  }
});
