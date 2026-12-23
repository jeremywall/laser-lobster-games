import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BACK_Z, CANOPY, HALF_X, nestAt, NEST_SLOTS, nestFor, PEOPLE, personAt, PIER, SHORE_Z, spotAt, SPOTS, STAND, UMBRELLAS } from '../src/beach.ts';
import { angleTo, newBody, stepGull } from '../src/physics.ts';
import { isBig, SNACKS } from '../src/snacks.ts';
import { CRUISE, GRAB_HIGH, GRAB_REACH, NEST_REACH, NEST_TALL, SKIM } from '../src/tuning.ts';
import { DT, toward } from './help.ts';

test('every snack is in reach of a gull who only skims, and clear of the umbrellas', () => {
  for (const spot of SPOTS) {
    for (let time = 0; time < 60; time += 2.5) {
      const at = spotAt(spot, time);
      assert.ok(Math.abs(at.x) < HALF_X - 2 && at.z > BACK_Z + 2);
      assert.ok(Math.abs(at.y - SKIM) < GRAB_HIGH, `too high at ${at.x}, ${at.z}`);
      for (const u of UMBRELLAS) assert.ok(Math.hypot(u.x - at.x, u.z - at.z) > CANOPY.radius + 0.5, `under an umbrella at ${at.x}, ${at.z}`);
      if (!spot.held) break;
    }
  }
});

test('snacks are far enough apart to pick one', () => {
  SPOTS.forEach((a, i) => SPOTS.slice(i + 1).forEach((b) => {
    if (a.held || b.held) return;
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 2, `${a.x}, ${a.z}`);
  }));
});

test('the big things are at the back, and there is room for plenty', () => {
  for (const spot of SPOTS) {
    if (spot.held) assert.ok(!spot.kinds.some(isBig));
    if (spot.kinds.some(isBig)) assert.ok(spot.z < -8);
  }
  assert.ok(SPOTS.filter((s) => s.kinds.some(isBig)).length >= 8);
  // Every kind turns up somewhere.
  assert.equal(new Set(SPOTS.flatMap((s) => s.kinds)).size, SNACKS.length);
});

test('people are on the sand, unless they are swimming, and not in each other or the stand', () => {
  for (const [i, p] of PEOPLE.entries()) {
    assert.equal(p.z > SHORE_Z, p.stance === 'swim', `${p.stance} at ${p.x}, ${p.z}`);
    assert.ok(!PIER.some((d) => Math.abs(p.x - d.x) < d.halfX + 1 && Math.abs(p.z - d.z) < d.halfZ + 1));
    if (p.stance !== 'serve') assert.ok(Math.abs(p.x - STAND.x) > STAND.halfX + 1 || Math.abs(p.z - STAND.z) > STAND.halfZ + 1);
    for (const o of PEOPLE.slice(i + 1)) assert.ok(Math.hypot(p.x - o.x, p.z - o.z) > 1.6, `${p.x}, ${p.z}`);
  }
});

test('walkers go there and back without a jump, turning round at each end', () => {
  for (const p of PEOPLE.filter((o) => o.to)) {
    let was = personAt(p, 0);
    let far = 0;
    for (let t = 0.05; t < 90; t += 0.05) {
      const now = personAt(p, t);
      assert.ok(Math.hypot(now.x - was.x, now.z - was.z) < 0.12);
      assert.ok(Math.abs(angleTo(was.yaw, now.yaw)) < 0.2, `spun round at ${t}`);
      far = Math.max(far, Math.hypot(now.x - p.x, now.z - p.z));
      was = now;
    }
    assert.ok(Math.abs(far - Math.hypot(p.to!.x - p.x, p.to!.z - p.z)) < 0.2);
  }
});

test('everybody has a nest of their own, near the middle, and moves along each round', () => {
  for (let players = 1; players <= NEST_SLOTS; players++) {
    for (let round = 0; round < 5; round++) {
      const nests = Array.from({ length: players }, (_, i) => nestFor(i, players, round));
      assert.equal(new Set(nests).size, players);
      for (const n of nests) assert.ok(Math.abs(nestAt(n).x) <= Math.ceil(players / 2) * 10);
    }
  }
  assert.notEqual(nestFor(0, 4, 0), nestFor(0, 4, 1));
});

test('from any nest, every snack can be fetched home, and the big ones take longer', () => {
  const trip = (slot: number, spot: (typeof SPOTS)[number], weight: number) => {
    const nest = nestAt(slot);
    const b = newBody({ x: nest.x, y: nest.y + 0.9, z: nest.z, yaw: Math.PI }, CRUISE);
    let t = 0;
    for (const home of [false, true]) {
      for (; ; t += DT) {
        const to = home ? nest : spotAt(spot, t);
        const [side, up] = [Math.hypot(b.x - to.x, b.z - to.z), Math.abs(b.y - to.y)];
        if (home ? side < NEST_REACH && up < NEST_TALL : side < GRAB_REACH && up < GRAB_HIGH) break;
        assert.ok(t < 30, `never got ${home ? 'home from' : 'to'} ${to.x}, ${to.z}`);
        stepGull(b, toward(b, home ? { ...nest, y: nest.y + 0.5 } : to), DT);
      }
      b.load = weight;
    }
    return t;
  };
  const times = { small: 0, big: 0 };
  for (const spot of SPOTS) {
    const big = spot.kinds.some(isBig);
    for (const slot of [0, 3, 7]) times[big ? 'big' : 'small'] = Math.max(times[big ? 'big' : 'small'], trip(slot, spot, big ? SNACKS[5].weight : SNACKS[1].weight));
  }
  assert.ok(times.small < 18 && times.big < 21, JSON.stringify(times));
  const pizza = trip(3, SPOTS.find((s) => s.kinds.some(isBig))!, SNACKS[5].weight);
  assert.ok(pizza > trip(3, SPOTS.find((s) => s.kinds.some(isBig))!, SNACKS[0].weight) + 1.5);
});
