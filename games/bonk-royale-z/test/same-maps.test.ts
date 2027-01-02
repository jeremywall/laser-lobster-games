import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import { buildArena, groundAt, HALF, MAP_KINDS, seeded } from '../src/arena.ts';
import type { MapKind } from '../src/arena.ts';
import { mapOf, ownMap } from './maps.ts';

/** Boils everything in something down to a few letters, which come out different if any of it is, even in a number's last digit. */
function fingerprint(all: unknown): string {
  const hash = createHash('sha256');
  const add = (it: unknown): void => {
    if (ArrayBuffer.isView(it)) hash.update(new Uint8Array(it.buffer, it.byteOffset, it.byteLength));
    else if (Array.isArray(it)) {
      hash.update(`[${it.length}`);
      for (const each of it) add(each);
    } else if (typeof it === 'object' && it !== null) {
      hash.update('{');
      for (const [name, value] of Object.entries(it)) {
        hash.update(`${name}:`);
        add(value);
      }
      hash.update('}');
    } else hash.update(`${typeof it} ${Object.is(it, -0) ? '-0' : String(it)};`);
  };
  add(all);
  return hash.digest('hex').slice(0, 16);
}

/**
 * Seeds 1 and 5 of every map, as they were before building them was made quicker (issue #607). Making it quicker still mustn't
 * change these. When a map's meant to change, copy the new ones from what the test says.
 */
const WERE: Record<MapKind, readonly [string, string]> = {
  city: ['1400ef414b187064', 'c100d0adc01f59d7'],
  island: ['4aa6bf7a5e36c209', '73e7bb92ccb62c2a'],
  suburbs: ['bf03808b023f7922', 'c7471eb524ca1ecb'],
  forest: ['a9e83981e33d476b', 'd8977ba4bd194587'],
  neon: ['afb83de29796fee6', '4ea4efa387e928a7'],
};

test('every map is the same as it was, to the last digit', () => {
  const are = Object.fromEntries(MAP_KINDS.map((kind) => [kind, [1, 5].map((seed) => fingerprint(mapOf(kind, seed)))]));
  assert.deepEqual(are, WERE, 'a map has changed: if that was the point, these are its new fingerprints');
});

test('the ground is just as high when only the hills nearby are looked at', () => {
  const random = seeded(607);
  for (const kind of MAP_KINDS) {
    // A copied map's hills aren't sorted into squares, so they're all gone through.
    const [a, all] = [mapOf(kind, 5), ownMap(kind, 5)];
    for (let i = 0; i < 20000; i++) {
      // Off the edge of the map too.
      const [x, z] = [(random() * 2 - 1) * (HALF + 40), (random() * 2 - 1) * (HALF + 40)];
      assert.equal(groundAt(a, x, z), groundAt(all, x, z), `${kind} at ${x}, ${z}`);
    }
  }
  // And with hills that hang over the edge, which none of ours do.
  const hills = Array.from({ length: 12 }, () => ({ x: (random() * 2 - 1) * HALF, z: (random() * 2 - 1) * HALF, r: 20 + random() * 60, h: 5 }));
  const over = buildArena('city', 1, true, hills);
  for (let i = 0; i < 20000; i++) {
    const [x, z] = [(random() * 2 - 1) * (HALF + 90), (random() * 2 - 1) * (HALF + 90)];
    assert.equal(groundAt(over, x, z), groundAt({ hills: [...hills] }, x, z), `over the edge at ${x}, ${z}`);
  }
});
