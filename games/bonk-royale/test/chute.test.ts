import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CANOPY_RADIUS, CANOPY_REACH, CORDS, chuteCords, cordBetween, HARNESS_HEIGHT, HARNESS_OUT } from '../src/chute.ts';

/** Turns (0, 1, 0) by a quaternion. */
function up(q: { x: number; y: number; z: number; w: number }) {
  const { x, y, z, w } = q;
  return { x: 2 * (x * y - z * w), y: 1 - 2 * (x * x + z * z), z: 2 * (y * z + x * w) };
}

test('each cord runs from the canopy rim down to the player', () => {
  const cords = chuteCords();
  assert.equal(cords.length, CORDS);
  for (const c of cords) {
    const d = up(c.turn);
    const top = { x: c.mid.x + (d.x * c.length) / 2, y: c.mid.y + (d.y * c.length) / 2, z: c.mid.z + (d.z * c.length) / 2 };
    const bottom = { x: c.mid.x - (d.x * c.length) / 2, y: c.mid.y - (d.y * c.length) / 2, z: c.mid.z - (d.z * c.length) / 2 };
    assert.ok(Math.abs(Math.hypot(top.x, top.z) - CANOPY_RADIUS * Math.sin(CANOPY_REACH)) < 1e-9, 'top is on the rim');
    assert.ok(top.y > bottom.y);
    assert.ok(Math.abs(bottom.y - HARNESS_HEIGHT) < 1e-9, 'bottom is at the harness');
    assert.ok(Math.abs(Math.hypot(bottom.x, bottom.z) - HARNESS_OUT) < 1e-9, 'bottom is at the player');
  }
});

test('a cord between two points has the right length and middle', () => {
  const c = cordBetween({ x: 0, y: 0, z: 0 }, { x: 0, y: 2, z: 0 });
  assert.equal(c.length, 2);
  assert.deepEqual(c.mid, { x: 0, y: 1, z: 0 });
  assert.ok(Math.abs(c.turn.w - 1) < 1e-9);
});
