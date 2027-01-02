import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fly, HANDS_OFF, newPlane, TRICK } from '@lobster/dogfight/flight';
import { BACK, PLANE_SIZE } from '@lobster/dogfight/tuning';
import { touching } from '@lobster/dogfight/world';
import { MOUNTAINS } from '../src/places.ts';
import { GATES, TOWERS, world } from '../src/world.ts';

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

test('there’s room to weave between the towers, and they’re all in reach', () => {
  for (const [i, a] of TOWERS.entries()) {
    assert.ok(Math.hypot(a.x, a.z) + a.r < world.radius - 60, `tower ${i} is at the edge`);
    assert.ok(a.high < world.ceiling - 50, `tower ${i} is too high to fly over`);
    for (const b of TOWERS.slice(i + 1)) {
      const gap = Math.hypot(a.x - b.x, a.z - b.z) - a.r - b.r;
      assert.ok(gap > 25, `${gap.toFixed(1)} between the towers at ${a.x}, ${a.z} and ${b.x}, ${b.z}`);
    }
  }
});

test('every gateway can be flown through, both ways, without touching it', () => {
  for (const [i, g] of GATES.entries()) {
    for (const way of [g.turn, g.turn + Math.PI]) {
      for (const aside of [-10, 0, 10]) {
        const [x, z] = [g.x + Math.cos(g.turn) * aside, g.z - Math.sin(g.turn) * aside];
        const p = newPlane(x - Math.sin(way) * 40, g.y, z - Math.cos(way) * 40, way);
        fly(p, HANDS_OFF, 80 / 42, world);
        assert.equal(p.bumps, 0, `gateway ${i + 1}`);
        assert.ok(Math.hypot(p.x - x, p.z - z) > 30);
      }
    }
  }
});

test('nowhere in the city gets a plane stuck', () => {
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

test('nobody can get to the mountains, as they’re only to look at', () => {
  const foot = Math.min(...MOUNTAINS.map((m) => Math.hypot(m.x, m.z) - m.wide));
  let furthest = 0;
  for (let n = 0; n < 32; n++) {
    const a = (n / 32) * Math.PI * 2;
    // Straight out, boosting, and fighting the turn back one way or the other, with a roll at the end.
    for (const steer of [-1, 0, 1]) {
      for (const trick of [TRICK.none, TRICK.left, TRICK.right]) {
        const p = newPlane(Math.sin(a) * 420, 60, Math.cos(a) * 420, a);
        for (let i = 0; i < 200; i++) {
          fly(p, { steer: Math.hypot(p.x, p.z) > 470 ? steer : 0, climb: 0, boost: true, brake: false, trick }, 0.05, world);
          furthest = Math.max(furthest, Math.hypot(p.x, p.z));
        }
      }
    }
  }
  assert.ok(furthest > 480 && furthest < foot - 15, `got ${furthest.toFixed()} out, and the mountains begin at ${foot.toFixed()}`);
});
