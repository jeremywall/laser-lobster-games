import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUTTON, DEADZONE, isActive, newPresses, readPads, shapeStick } from '../src/gamepad.ts';
import type { PadLike } from '../src/gamepad.ts';

function pad(axes: number[], down: Record<number, number> = {}): PadLike {
  const buttons = Array.from({ length: 17 }, (_, i) => {
    const value = down[i] ?? 0;
    return { pressed: value > 0.1, value };
  });
  return { axes, buttons };
}

test('a stick resting near the middle does nothing', () => {
  assert.deepEqual(shapeStick(DEADZONE * 0.9, 0), [0, 0]);
  assert.deepEqual(readPads([pad([0.1, -0.1, 0.05, 0.1])]).move, [0, 0]);
  assert.equal(isActive(readPads([pad([0.1, 0.1, 0, 0])])), false);
});

test('pushing the left stick up walks forward, and full tilt is full speed', () => {
  const state = readPads([pad([0, -1, 0, 0])]);
  assert.ok(Math.abs(state.move[0]) < 1e-9);
  assert.equal(state.move[1], 1);
  const corner = readPads([pad([1, 1, 0, 0])]).move;
  assert.ok(Math.abs(Math.hypot(...corner) - 1) < 1e-9);
});

test('the right stick aims finely when pushed a little', () => {
  const [half] = readPads([pad([0, 0, 0.575, 0])]).look;
  assert.ok(half > 0 && half < 0.3, `got ${half}`);
  assert.equal(readPads([pad([0, 0, 1, 0])]).look[0], 1);
});

test('R2 fires and L2 aims and zooms once squeezed past a little', () => {
  assert.equal(readPads([pad([0, 0, 0, 0], { [BUTTON.r2]: 0.2 })]).firing, false);
  assert.equal(readPads([pad([0, 0, 0, 0], { [BUTTON.r2]: 0.8 })]).firing, true);
  assert.equal(readPads([pad([0, 0, 0, 0], { [BUTTON.l2]: 1 })]).zooming, true);
  assert.equal(readPads([pad([0, 0, 0, 0], { [BUTTON.l2]: 0.2 })]).aiming, false);
  assert.equal(readPads([pad([0, 0, 0, 0], { [BUTTON.l2]: 1 })]).aiming, true);
  assert.equal(readPads([pad([0, 0, 0, 0], { [BUTTON.r2]: 1 })]).aiming, false);
});

test('buttons press once when they go down', () => {
  const none = readPads([pad([0, 0, 0, 0])]).down;
  const cross = readPads([pad([0, 0, 0, 0], { [BUTTON.cross]: 1, [BUTTON.r1]: 1 })]).down;
  assert.deepEqual(newPresses(none, cross), ['jump', 'next']);
  assert.deepEqual(newPresses(cross, cross), []);
  const swap = readPads([pad([0, 0, 0, 0], { [BUTTON.l1]: 1, [BUTTON.square]: 1 })]).down;
  assert.deepEqual(newPresses(none, swap), ['reload', 'prev']);
});

test('two pads count as one, and missing ones are skipped', () => {
  const state = readPads([null, pad([0, 0, 0, 0]), pad([0, -1, 0, 0], { [BUTTON.r2]: 1 })]);
  assert.equal(state.move[1], 1);
  assert.equal(state.firing, true);
});
