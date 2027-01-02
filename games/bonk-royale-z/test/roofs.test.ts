import assert from 'node:assert/strict';
import { test } from 'node:test';
import { floorAt, groundAt, MAP_KINDS, rayHit, roofAt } from '../src/arena.ts';
import type { Arena, Box } from '../src/arena.ts';
import { stepWalk } from '../src/physics.ts';
import { mapOf } from './maps.ts';

/** An empty field with one house (walls 4 high, ridge along x) in the middle. */
function houseField(): { a: Arena; house: Box } {
  const a = { ...mapOf('suburbs', 1) };
  const house = a.boxes.find((b) => b.look === 'house')!;
  a.boxes = [house];
  a.trees = [];
  return { a, house };
}
const middle = (b: Box) => [(b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2] as const;

test('every pitched roof is a real slope: the eave at the wall top, the ridge above', () => {
  for (const kind of MAP_KINDS) {
    for (const b of mapOf(kind, 5).boxes) {
      if (!['house', 'cabin', 'hut'].includes(b.look)) continue;
      assert.ok(b.roof, `${kind} ${b.look} has a roof`);
      const [mx, mz] = middle(b);
      assert.ok(Math.abs(roofAt(b.roof, mx, mz) - b.roof.top) < 1e-6);
      assert.ok(roofAt(b.roof, mx, b.z0 + 0.1) < b.roof.top - 0.1 || roofAt(b.roof, b.x0 + 0.1, mz) < b.roof.top - 0.1);
    }
  }
});

test('you stand on the slope at the height you see, not on a flat top', () => {
  const { a, house } = houseField();
  const [mx, mz] = middle(house);
  const ridge = floorAt(a, mx, mz, 20);
  const low = floorAt(a, mx, house.z0 + 0.3, 20);
  const high = floorAt(a, mx, mz - 1, 20);
  assert.ok(Math.abs(ridge - house.roof!.top) < 1e-6);
  assert.ok(low < high && high < ridge, `${low} < ${high} < ${ridge}`);
  assert.ok(Math.abs(high - roofAt(house.roof!, mx, mz - 1)) < 1e-6);
});

test('you can walk up a roof, over it and down the other side, staying on the surface', () => {
  const { a, house } = houseField();
  const [mx, mz] = middle(house);
  const body = { x: mx, y: 20, z: house.roof!.z0 + 0.2, vy: 0 };
  for (let i = 0; i < 100; i++) stepWalk(a, body, 0, 0, 0.05, false);
  assert.ok(Math.abs(body.y - roofAt(house.roof!, body.x, body.z)) < 1e-6, 'landed on the eave');
  while (body.z < mz - 0.5) {
    stepWalk(a, body, 0, 1, 0.05, false);
    assert.ok(Math.abs(body.y - roofAt(house.roof!, body.x, body.z)) < 1e-6, `on the slope going up at z=${body.z}`);
  }
  assert.ok(body.z > mz - 0.5, 'got past the ridge');
  let down = 0;
  while (body.z < house.roof!.z1 - 0.5 && down++ < 200) {
    stepWalk(a, body, 0, 1, 0.05, false);
    assert.ok(Math.abs(body.y - roofAt(house.roof!, body.x, body.z)) < 1e-6, `on the slope going down at z=${body.z}`);
  }
  // Off the edge, you fall to the ground.
  for (let i = 0; i < 100; i++) stepWalk(a, body, 0, 1, 0.05, false);
  assert.equal(body.y, groundAt(a, body.x, body.z));
});

test('shots hit the roof where it is drawn, and pass over and under the eaves', () => {
  const { a, house } = houseField();
  const [mx, mz] = middle(house);
  // Straight down onto the ridge.
  assert.ok(Math.abs(rayHit(a, mx, house.roof!.top + 5, mz, 0, -1, 0, 50) - 5) < 1e-6);
  // Down onto the slope, partway up.
  const z = mz - 2;
  assert.ok(Math.abs(rayHit(a, mx, 12, z, 0, -1, 0, 50) - (12 - roofAt(house.roof!, mx, z))) < 1e-6);
  // Sideways at a height between the wall top and the ridge, level with the roof: stopped by the slope.
  const y = house.h + 1.5;
  const hit = rayHit(a, mx, y, house.roof!.z0 - 10, 0, 0, 1, 50);
  assert.ok(Math.abs(hit - (10 + 1.5 / 0.4642857)) < 0.01, `stopped by the slope at ${hit}`);
  // Level with the ridge top plus a bit: clear over the roof.
  assert.equal(rayHit(a, mx, house.roof!.top + 0.5, house.roof!.z0 - 10, 0, 0, 1, 50), 50);
});
