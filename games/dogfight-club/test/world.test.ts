import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fly, HANDS_OFF, newPlane, TRICK } from '@lobster/dogfight/flight';
import { BACK, PLANE_SIZE } from '@lobster/dogfight/tuning';
import { touching } from '@lobster/dogfight/world';
import { ARCHES, groundAt, ISLANDS, world } from '../src/world.ts';

const ring = (n: number, count: number) => {
  const a = (n / count) * Math.PI * 2;
  return newPlane(Math.sin(a) * world.start.out, world.start.high, Math.cos(a) * world.start.out, Math.atan2(-Math.sin(a), -Math.cos(a)));
};

test('however many play, everyone starts and comes back in the clear, and flies in without hitting anything', () => {
  for (const count of [1, 2, 3, 4, 5, 6, 7, 8, BACK.spots]) {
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
      assert.ok(steep < 1.6, `${steep} at ${x}, ${z}`);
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

test('nowhere round the islands gets a plane stuck', () => {
  let seed = 5;
  const roll = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let n = 0; n < 24; n++) {
    const p = ring(n % 8, 8);
    // Mostly low, where everything is.
    for (let t = 0; t < 60; t += 2) {
      const s = { steer: roll() * 2 - 1, climb: roll() * 2 - (p.y > 50 ? 1.7 : 1), boost: roll() > 0.6, brake: roll() > 0.8, trick: roll() > 0.8 ? TRICK.loop : TRICK.none };
      const [x, y, z] = [p.x, p.y, p.z];
      let wide = 0;
      for (let i = 0; i < 40; i++) {
        fly(p, s, 0.05, world);
        wide = Math.max(wide, Math.hypot(p.x - x, p.y - y, p.z - z));
      }
      assert.ok(wide > 12, `stuck near ${x.toFixed()}, ${y.toFixed()}, ${z.toFixed()}`);
      for (const o of world.obstacles) assert.ok((touching(o, p.x, p.y, p.z, PLANE_SIZE)?.deep ?? 0) < 0.3);
    }
  }
});
