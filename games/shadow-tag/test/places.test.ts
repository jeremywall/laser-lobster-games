import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clockTower, EDGE_X, EDGE_Z, PLACE_IDS, places, pushOut, wall } from '../src/places.ts';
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

test('the sun moves smoothly, and no shadow ever crosses the ground', () => {
  for (let day = 0; day < 1; day += 0.01) {
    const a = sunAt(day);
    const b = sunAt(day + 0.01);
    near(Math.hypot(a.dx, a.dz), 1);
    assert.ok(Math.hypot(b.dx - a.dx, b.dz - a.dz) < 0.04);
    assert.ok(Math.abs(b.stretch - a.stretch) < 0.08);
    assert.ok(a.stretch >= SHORTEST - 1e-9 && a.stretch <= LONGEST + 1e-9);
    assert.ok(tip(day) < EDGE_Z);
  }
});

test('the shade of the wall and a tree moves from one side to the other', () => {
  const middle = (wall.z0 + wall.z1) / 2;
  const right = { x: wall.x1 + 1, z: middle };
  const left = { x: wall.x0 - 1, z: middle };
  assert.equal(inShade(shadeAt(sunAt(0), places.park), right), true);
  assert.equal(inShade(shadeAt(sunAt(0), places.park), left), false);
  assert.equal(inShade(shadeAt(sunAt(1), places.park), right), false);
  assert.equal(inShade(shadeAt(sunAt(1), places.park), left), true);
  const t = places.park.trees[2]!;
  const reach = (t.low + t.high) / 2;
  assert.equal(inShade(shadeAt(sunAt(0.5), places.park), { x: t.x, z: t.z + reach * SHORTEST }), true);
  assert.equal(inShade(shadeAt(sunAt(0.5), places.park), { x: t.x, z: t.z - 1 }), false);
});

test('the drawn edge of every shadow is the edge the rules use', () => {
  for (const day of [0, 0.2, 0.5, 0.8, 1]) {
    const sun = sunAt(day);
    const shadow = playerShadow({ x: 1, z: 2 }, sun);
    for (const p of outline(shadow)) {
      assert.equal(inCapsule(shadow, p.x, p.z, 0.001), true);
      assert.equal(inCapsule(shadow, p.x, p.z, -0.001), false);
    }
    for (const shape of PLACE_IDS.flatMap((id) => shadeAt(sun, places[id]))) {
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

test('nobody can stand in anything solid or get outside, and nobody gets stuck, in every place', () => {
  for (const id of PLACE_IDS) {
    const { trees, blocks } = places[id];
    for (let x = -EDGE_X - 1; x <= EDGE_X + 1; x += 0.25) {
      for (let z = -EDGE_Z - 1; z <= EDGE_Z + 1; z += 0.25) {
        const p = { x, z };
        pushOut(p, places[id]);
        assert.ok(Math.abs(p.x) <= EDGE_X - PLAYER_RADIUS + 1e-6 && Math.abs(p.z) <= EDGE_Z - PLAYER_RADIUS + 1e-6);
        for (const t of trees) assert.ok(Math.hypot(p.x - t.x, p.z - t.z) >= t.trunk + PLAYER_RADIUS - 1e-6);
        for (const b of blocks) {
          const far = Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.z0 - p.z, 0, p.z - b.z1));
          assert.ok(far >= PLAYER_RADIUS - 1e-6, `${id}: ${x}, ${z} ended up in a building`);
        }
      }
    }
  }
});

test('everyone starts somewhere clear, apart from each other and in the sun, in every place', () => {
  for (const id of PLACE_IDS) {
    const { starts } = places[id];
    assert.equal(starts.length, 8);
    for (const [i, s] of starts.entries()) {
      const p = { ...s };
      pushOut(p, places[id]);
      assert.deepEqual(p, s, `${id} ${i}`);
      assert.equal(inShade(shadeAt(sunAt(0), places[id]), s), false, `${id} ${i} is in the shade`);
      for (const [j, other] of starts.entries()) {
        if (i === j) continue;
        assert.ok(Math.hypot(s.x - other.x, s.z - other.z) > 3, `${id} ${i} and ${j}`);
        assert.equal(landsOn(playerShadow(s, sunAt(0)), other), false, `${id} ${j} is on the shadow of ${i}`);
      }
    }
  }
});

test('every place has plenty of sun and plenty of shade, all day', () => {
  for (const id of PLACE_IDS) {
    for (let day = 0; day <= 1; day += 0.1) {
      const shade = shadeAt(sunAt(day), places[id]);
      let shaded = 0;
      let all = 0;
      for (let x = -EDGE_X + 0.25; x < EDGE_X; x += 0.5) {
        for (let z = -EDGE_Z + 0.25; z < EDGE_Z; z += 0.5) {
          all++;
          if (inShade(shade, { x, z })) shaded++;
        }
      }
      assert.ok(shaded / all > 0.06 && shaded / all < 0.3, `${id} at ${day.toFixed(1)}: ${(shaded / all).toFixed(3)}`);
    }
  }
});

test('the clock tower’s shade sweeps round like a sundial’s, with its point furthest out', () => {
  const x = (clockTower.x0 + clockTower.x1) / 2;
  const z = (clockTower.z0 + clockTower.z1) / 2;
  for (const day of [0, 0.25, 0.5, 0.75, 1]) {
    const sun = sunAt(day);
    const tip = (height: number) => ({ x: x + sun.dx * sun.stretch * height, z: z + sun.dz * sun.stretch * height });
    // Two shapes for each tree come first, and then the tower's.
    const shade = [shadeAt(sun, places.town)[places.town.trees.length * 2]!];
    assert.equal(inShade(shade, tip(clockTower.peak! - 0.05)), true);
    assert.equal(inShade(shade, tip(clockTower.peak! + 0.05)), false);
  }
});

test('a player’s shadow is as wide as it says', () => {
  const s = playerShadow({ x: 0, z: 0 }, sunAt(0));
  assert.equal(landsOn(s, { x: 2, z: SHADOW_RADIUS + FOOT_REACH - 0.01 }), true);
  assert.equal(landsOn(s, { x: 2, z: SHADOW_RADIUS + FOOT_REACH + 0.01 }), false);
});
