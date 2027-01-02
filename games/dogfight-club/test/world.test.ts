import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fly, HANDS_OFF, newPlane, TRICK } from '@lobster/dogfight/flight';
import { BACK, PLANE_SIZE } from '@lobster/dogfight/tuning';
import { touching } from '@lobster/dogfight/world';
import { ARCH_PARTS, ARCHES, groundAt, HIDEOUTS, ISLANDS, PALMS, world } from '../src/world.ts';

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
  for (let i = 0; i < ARCHES.length; i += ARCH_PARTS) {
    const [a, b] = [ARCHES[i]!.a, ARCHES[i + ARCH_PARTS - 1]!.b];
    const [x, z] = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2];
    const across = Math.atan2(b[0] - a[0], b[2] - a[2]);
    const way = across + Math.PI / 2;
    const y = groundAt(x, z) + 18;
    const p = newPlane(x - Math.sin(way) * 24, y, z - Math.cos(way) * 24, way);
    for (const o of world.obstacles) assert.equal(touching(o, x, y, z, PLANE_SIZE + 3), null, `arch ${i / ARCH_PARTS + 1} is blocked`);
    fly(p, HANDS_OFF, 48 / 42, world);
    assert.equal(p.bumps, 0, `arch ${i / ARCH_PARTS + 1}`);
  }
});

test('palms stand on beaches, with room to fly between them and anything else solid', () => {
  for (const p of PALMS) {
    const [x, y, z] = p.a;
    assert.ok(y > 2 && y < 8, `a palm's foot is at ${y}`);
    for (const o of world.obstacles) {
      if (o !== p) assert.equal(touching(o, x, y + 6, z, p.r + PLANE_SIZE * 2), null, `a palm at ${x.toFixed()}, ${z.toFixed()} is too near something`);
    }
  }
});

test('clouds to hide in are in reach, and nothing solid is hidden in them', () => {
  for (const [x, y, z, size] of HIDEOUTS) {
    assert.ok(Math.hypot(x, z) < world.radius - 120 && y < world.ceiling - 45, `the one at ${x}, ${z} is out of reach`);
    // As wide as they get, whichever way they're turned, and as low.
    for (const side of [-7, 0, 7]) {
      for (const way of [0, Math.PI / 2]) {
        const [cx, cz] = [x + Math.cos(way) * side * size, z + Math.sin(way) * side * size];
        for (const o of world.obstacles) assert.equal(touching(o, cx, y, cz, 5.2 * size), null, `something's in the one at ${x}, ${z}`);
        assert.ok(groundAt(cx, cz) < y - 5.2 * size, `a hill's in the one at ${x}, ${z}`);
      }
    }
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
