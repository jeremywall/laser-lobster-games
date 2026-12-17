import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pullOut, readView, shoulderOffset, THIRD_BACK, THIRD_GAP, THIRD_SIDE, THIRD_UP } from '../src/camera.ts';
import { BUTTON, newPresses } from '../src/gamepad.ts';

const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;

test('the 3rd-person camera sits behind you, over your right shoulder and a little up', () => {
  // Facing +z, behind is -z and your right is -x.
  const [x, y, z] = shoulderOffset(0, 0);
  assert.ok(near(x, -THIRD_SIDE), `x ${x}`);
  assert.ok(near(y, THIRD_UP), `y ${y}`);
  assert.ok(near(z, -THIRD_BACK), `z ${z}`);
  // Facing +x, behind is -x and your right is +z.
  const [x2, , z2] = shoulderOffset(Math.PI / 2, 0);
  assert.ok(near(x2, -THIRD_BACK) && near(z2, THIRD_SIDE), `${x2}, ${z2}`);
});

test('looking up swings the camera down behind you, and looking down swings it up', () => {
  assert.ok(shoulderOffset(0, 0.6)[1] < THIRD_UP);
  assert.ok(shoulderOffset(0, -0.6)[1] > THIRD_UP);
});

test('a wall behind you pulls the camera in at once, and it eases back out', () => {
  assert.equal(pullOut(3, 1.5, 3.3, 0.016), 1.5 - THIRD_GAP);
  const out = pullOut(1, 10, 3.3, 0.016);
  assert.ok(out > 1 && out < 3.3, `out ${out}`);
  assert.equal(pullOut(1, 0, 3.3, 0.016), 0.2);
});

test('the view is 1st person unless 3rd was saved', () => {
  assert.equal(readView(null), 'first');
  assert.equal(readView('nonsense'), 'first');
  assert.equal(readView('third'), 'third');
});

test('triangle switches the view', () => {
  assert.deepEqual(newPresses(new Set(), new Set([BUTTON.triangle])), ['view']);
});
