import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blocks, PARK_X, PARK_Z, pushOut, starts, trees, wall } from '../src/park.ts';
import { inCapsule, inShade, landsOn, outline, playerShadow, shadeAt, sunAt } from '../src/sun.ts';
import { FOOT_REACH, LONGEST, PLAYER_HEIGHT, PLAYER_RADIUS, SHADOW_RADIUS, SHORTEST } from '../src/tuning.ts';

const near = (a: number, b: number, slack = 1e-9) => assert.ok(Math.abs(a - b) <= slack, `${a} is not ${b}`);
/** How far a shadow's tip is from the feet. */
const tip = (day: number) => {
  const s = playerShadow({ x: 0, z: 0 }, sunAt(day));
  return Math.hypot(s.x1, s.z1) + s.r;
};

test('at sunrise shadows point right and are at their longest', () => {
  const sun = sunAt(0);
  near(sun.dx, 1);
  near(sun.dz, 0);
  near(tip(0), PLAYER_HEIGHT * LONGEST);
});

test('at noon shadows point toward the camera and are at their shortest, but still there', () => {
  const sun = sunAt(0.5);
  near(sun.dx, 0);
  near(sun.dz, 1);
  near(tip(0.5), PLAYER_HEIGHT * SHORTEST);
  // Sticking out past the player's own body, far enough to stomp without standing inside them.
  assert.ok(tip(0.5) > PLAYER_RADIUS * 2);
  assert.ok(landsOn(playerShadow({ x: 0, z: 0 }, sun), { x: 0, z: PLAYER_RADIUS * 2 + 0.5 }));
});

test('at sunset shadows point left and are at their longest again', () => {
  const sun = sunAt(1);
  near(sun.dx, -1);
  near(sun.dz, 0);
  near(tip(1), PLAYER_HEIGHT * LONGEST);
});

test('the sun moves smoothly, and no shadow ever crosses the park', () => {
  for (let day = 0; day < 1; day += 0.01) {
    const a = sunAt(day);
    const b = sunAt(day + 0.01);
    near(Math.hypot(a.dx, a.dz), 1);
    assert.ok(Math.hypot(b.dx - a.dx, b.dz - a.dz) < 0.04);
    assert.ok(Math.abs(b.stretch - a.stretch) < 0.08);
    assert.ok(a.stretch >= SHORTEST - 1e-9 && a.stretch <= LONGEST + 1e-9);
    assert.ok(tip(day) < PARK_Z);
  }
});

test('the shade of the wall and a tree moves from one side to the other', () => {
  const middle = (wall.z0 + wall.z1) / 2;
  const right = { x: wall.x1 + 1, z: middle };
  const left = { x: wall.x0 - 1, z: middle };
  assert.equal(inShade(shadeAt(sunAt(0)), right), true);
  assert.equal(inShade(shadeAt(sunAt(0)), left), false);
  assert.equal(inShade(shadeAt(sunAt(1)), right), false);
  assert.equal(inShade(shadeAt(sunAt(1)), left), true);
  const t = trees[2]!;
  const reach = (t.low + t.high) / 2;
  assert.equal(inShade(shadeAt(sunAt(0.5)), { x: t.x, z: t.z + reach * SHORTEST }), true);
  assert.equal(inShade(shadeAt(sunAt(0.5)), { x: t.x, z: t.z - 1 }), false);
});

test('the drawn edge of every shadow is the edge the rules use', () => {
  for (const day of [0, 0.2, 0.5, 0.8, 1]) {
    const sun = sunAt(day);
    const shadow = playerShadow({ x: 1, z: 2 }, sun);
    for (const p of outline(shadow)) {
      assert.equal(inCapsule(shadow, p.x, p.z, 0.001), true);
      assert.equal(inCapsule(shadow, p.x, p.z, -0.001), false);
    }
    for (const shape of shadeAt(sun)) {
      const points = outline(shape);
      const x = points.reduce((sum, p) => sum + p.x, 0) / points.length;
      const z = points.reduce((sum, p) => sum + p.z, 0) / points.length;
      for (const p of points) {
        const at = (share: number) => ({ x: x + (p.x - x) * share, z: z + (p.z - z) * share });
        assert.equal(inShade([shape], at(0.99)), true);
        assert.equal(inShade([shape], at(1.01)), false);
      }
    }
  }
});

test('nobody can stand in anything solid or leave the park, and nobody gets stuck', () => {
  for (let x = -PARK_X - 1; x <= PARK_X + 1; x += 0.25) {
    for (let z = -PARK_Z - 1; z <= PARK_Z + 1; z += 0.25) {
      const p = { x, z };
      pushOut(p);
      assert.ok(Math.abs(p.x) <= PARK_X - PLAYER_RADIUS + 1e-6 && Math.abs(p.z) <= PARK_Z - PLAYER_RADIUS + 1e-6);
      for (const t of trees) assert.ok(Math.hypot(p.x - t.x, p.z - t.z) >= t.trunk + PLAYER_RADIUS - 1e-6);
      for (const b of blocks) {
        const far = Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.z0 - p.z, 0, p.z - b.z1));
        assert.ok(far >= PLAYER_RADIUS - 1e-6, `${x}, ${z} ended up in a building`);
      }
    }
  }
});

test('everyone starts somewhere clear, apart from each other and in the sun', () => {
  assert.equal(starts.length, 8);
  for (const [i, s] of starts.entries()) {
    const p = { ...s };
    pushOut(p);
    assert.deepEqual(p, s);
    assert.equal(inShade(shadeAt(sunAt(0)), s), false);
    for (const [j, other] of starts.entries()) {
      if (i === j) continue;
      assert.ok(Math.hypot(s.x - other.x, s.z - other.z) > 3);
      assert.equal(landsOn(playerShadow(s, sunAt(0)), other), false);
    }
  }
});

test('a player’s shadow is as wide as it says', () => {
  const s = playerShadow({ x: 0, z: 0 }, sunAt(0));
  assert.equal(landsOn(s, { x: 2, z: SHADOW_RADIUS + FOOT_REACH - 0.01 }), true);
  assert.equal(landsOn(s, { x: 2, z: SHADOW_RADIUS + FOOT_REACH + 0.01 }), false);
});
