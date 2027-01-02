import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fly, HANDS_OFF, newPlane } from '@lobster/dogfight/flight';
import { PLANE_SIZE } from '@lobster/dogfight/tuning';
import { touching } from '@lobster/dogfight/world';
import { ARCHES, groundAt, ISLANDS, world } from '../src/world.ts';

const ring = (n: number, count: number) => {
  const a = (n / count) * Math.PI * 2;
  return newPlane(Math.sin(a) * world.start.out, world.start.high, Math.cos(a) * world.start.out, Math.atan2(-Math.sin(a), -Math.cos(a)));
};

test('however many play, everyone starts in the clear and flies in without hitting anything', () => {
  for (let count = 1; count <= 8; count++) {
    for (let n = 0; n < count; n++) {
      const p = ring(n, count);
      fly(p, HANDS_OFF, 5, world);
      assert.equal(p.bumps, 0, `plane ${n + 1} of ${count}`);
    }
  }
});

test('hills are gentle enough to skim over, and the islands are in reach and clear of each other', () => {
  for (const i of ISLANDS) {
    assert.ok(Math.hypot(i.x, i.z) + i.wide < world.radius, 'past the edge');
    for (const o of ISLANDS) assert.ok(o === i || Math.hypot(o.x - i.x, o.z - i.z) > o.wide + i.wide);
    for (const h of i.hills) assert.ok(Math.hypot(h.x, h.z) + h.wide <= i.wide + 1, 'a hill hangs over the sea');
  }
  for (let x = -world.radius; x < world.radius; x += 3) {
    for (let z = -world.radius; z < world.radius; z += 3) {
      const steep = Math.hypot(groundAt(x + 0.5, z) - groundAt(x - 0.5, z), groundAt(x, z + 0.5) - groundAt(x, z - 0.5));
      assert.ok(steep < 1.5, `${steep} at ${x}, ${z}`);
      assert.ok(groundAt(x, z) < world.ceiling - 60);
    }
  }
});

test('every arch can be flown through without touching it', () => {
  for (let i = 0; i < ARCHES.length; i += 3) {
    const [a, b] = [ARCHES[i]!, ARCHES[i + 1]!];
    const [x, z] = [(a.a[0] + b.a[0]) / 2, (a.a[2] + b.a[2]) / 2];
    const across = Math.atan2(b.a[0] - a.a[0], b.a[2] - a.a[2]);
    const way = across + Math.PI / 2;
    const y = groundAt(x, z) + 18;
    const p = newPlane(x - Math.sin(way) * 24, y, z - Math.cos(way) * 24, way);
    for (const o of world.obstacles) assert.equal(touching(o, x, y, z, PLANE_SIZE + 3), null, `arch ${i / 3 + 1} is blocked`);
    fly(p, HANDS_OFF, 48 / 42, world);
    assert.equal(p.bumps, 0, `arch ${i / 3 + 1}`);
  }
});
