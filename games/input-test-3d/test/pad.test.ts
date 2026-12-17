import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUTTON, DEADZONE, isActive, pressed, readPads, shapeStick, squeeze, stickLook, STICK_LOOK } from '../src/pad.ts';

const pad = (axes: number[], down: number[] = [], values: Record<number, number> = {}) => ({
  axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: values[i] ?? (down.includes(i) ? 1 : 0) })),
});

test('sticks ignore the dead middle and still reach full', () => {
  assert.deepEqual(shapeStick(DEADZONE * 0.9, 0), [0, 0]);
  assert.deepEqual(shapeStick(1, 0), [1, 0]);
  const [x, y] = shapeStick(0.7, 0.7);
  assert.ok(Math.abs(x - y) < 1e-9 && x > 0.6, 'diagonals stay diagonal');
});

test('triggers read by how far they are squeezed', () => {
  assert.equal(squeeze({ pressed: false, value: 0.05 }), 0);
  assert.equal(squeeze({ pressed: true, value: 0 }), 1);
  assert.equal(squeeze({ pressed: true, value: 1 }), 1);
});

test('both sticks, triggers and buttons come through', () => {
  const s = readPads([pad([0.5, 0, 0, -1], [BUTTON.y], { [BUTTON.rt]: 1 })]);
  assert.ok(s.move[0] > 0);
  assert.deepEqual(s.aim, [0, -1]);
  assert.equal(s.rt, 1);
  assert.ok(s.down.has(BUTTON.y));
  assert.ok(pressed(new Set(), s.down, BUTTON.y));
  assert.ok(!pressed(s.down, s.down, BUTTON.y));
});

test('the d-pad moves when the stick is still', () => {
  assert.deepEqual(readPads([pad([0, 0], [BUTTON.up])]).move, [0, -1]);
});

test('no pads, or a pad at rest, is idle', () => {
  assert.ok(!isActive(readPads([])));
  assert.ok(!isActive(readPads([null, pad([0.05, -0.05, 0, 0])])));
});

test('the right stick turns you, slowly for small pushes and slower still when scoped', () => {
  const full = stickLook([1, 0], 1);
  assert.ok(Math.abs(full[0] - STICK_LOOK.yaw) < 1e-9 && full[1] === 0);
  const half = stickLook([0.5, 0], 1);
  assert.ok(half[0] < full[0] / 2, 'a half push turns less than half as fast');
  assert.ok(stickLook([0, -1], 1)[1] > 0, 'pushing up looks up');
  assert.ok(Math.abs(stickLook([1, 0], 1, 0.2)[0] - STICK_LOOK.yaw * 0.2) < 1e-9);
  assert.deepEqual(stickLook([0, 0], 1), [0, 0]);
});
