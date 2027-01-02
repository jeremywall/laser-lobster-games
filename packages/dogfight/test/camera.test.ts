import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Chase } from '../src/camera.ts';
import { angleTo, fly, TRICK } from '../src/flight.ts';
import type { Plane, Stick } from '../src/flight.ts';
import { touching } from '../src/world.ts';
import type { World } from '../src/world.ts';
import { BUSY, dice, EMPTY, plane, stick } from './help.ts';

/** Flies with the camera behind, calling `look` after each frame. */
function film(p: Plane, s: (t: number) => Partial<Stick>, seconds: number, world: World, look: (c: Chase, p: Plane, t: number) => void): Chase {
  const c = new Chase(world);
  c.follow(p, 1 / 60);
  for (let t = 0; t < seconds; t += 1 / 60) {
    fly(p, stick(s(t)), 1 / 60, world);
    c.follow(p, 1 / 60);
    look(c, p, t);
  }
  return c;
}
/** Which way it's looking: round, and up. */
const facing = (c: Chase): [number, number] => {
  const [x, y, z] = [c.lookX - c.x, c.lookY - c.y, c.lookZ - c.z];
  return [Math.atan2(x, z), Math.atan2(y, Math.hypot(x, z))];
};

test('it follows from behind and a little above, leaning only a little in a turn', () => {
  const c = film(plane(), () => ({}), 2, EMPTY, () => {});
  assert.ok(c.y > 92 && c.y < 97);
  assert.ok(Math.abs(facing(c)[0]) < 0.01);
  let p = plane();
  const turning = film(p, () => ({ steer: 1 }), 2, EMPTY, (_, q) => { p = q; });
  assert.ok(turning.lean > 0.05 && turning.lean < 0.2, `leaning ${turning.lean}`);
  const far = Math.hypot(turning.x - p.x, turning.y - p.y, turning.z - p.z);
  assert.ok(far > 9 && far < 22, `${far} away`);
});

test('it stays upright and steady in rolls and loops, with the plane in view', () => {
  for (const which of [TRICK.left, TRICK.right, TRICK.loop]) {
    let before: [number, number] | null = null;
    film(plane(), (t) => ({ trick: t > 1 && t < 1.2 ? which : TRICK.none }), 5, EMPTY, (c, p) => {
      const now = facing(c);
      assert.ok(Math.abs(now[0]) < 0.35, `it swung ${now[0]} round`);
      assert.ok(Math.abs(now[1]) < 0.8, `it tipped ${now[1]}`);
      assert.ok(Math.abs(c.lean) < 0.17, `it leaned ${c.lean}`);
      if (before) assert.ok(Math.hypot(angleTo(before[0], now[0]), now[1] - before[1]) < 0.05, 'it jerked');
      before = now;
      // How far the plane is from the middle of the view.
      const [x, y, z] = [p.x - c.x, p.y - c.y, p.z - c.z];
      const off = Math.acos(((c.lookX - c.x) * x + (c.lookY - c.y) * y + (c.lookZ - c.z) * z) / (Math.hypot(c.lookX - c.x, c.lookY - c.y, c.lookZ - c.z) * Math.hypot(x, y, z)));
      assert.ok(off < 0.75, `the plane is ${off} from the middle`);
      assert.ok(Math.hypot(x, y, z) > 5, 'it got too close');
    });
  }
});

test('it stays out of the ground and obstacles', () => {
  for (let seed = 1; seed <= 12; seed++) {
    const roll = dice(seed * 411);
    let s: Partial<Stick> = {};
    let until = 0;
    film(plane((roll() - 0.5) * 400, 60, (roll() - 0.5) * 400, roll() * 6), (t) => {
      if (t > until) {
        until = t + roll() * 2;
        s = { steer: roll() * 2 - 1, climb: roll() * 2 - 1.3, boost: roll() > 0.5, trick: roll() > 0.8 ? TRICK.loop : TRICK.none };
      }
      return s;
    }, 40, BUSY, (c) => {
      assert.ok(c.y > BUSY.groundAt(c.x, c.z) + 1.2, 'in the ground');
      for (const o of BUSY.obstacles) assert.ok((touching(o, c.x, c.y, c.z, 0)?.deep ?? 0) < 0.5, 'inside something');
    });
  }
});
