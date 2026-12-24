import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUTTON, DEADZONE, GRAB_BUTTONS, isActive, newPress, POSE_BUTTONS, readPads, SHOVE_BUTTONS } from '../src/gamepad.ts';
import type { PadLike } from '../src/gamepad.ts';
import { POSES } from '../src/signs.ts';

function pad(axes: number[] = [0, 0, 0, 0], pressed: number[] = []): PadLike {
  return {
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })),
  };
}
const down = (...pressed: number[]) => readPads([pad(undefined, pressed)]).down;

test('a stick inside the deadzone does nothing, and up is up', () => {
  const still = readPads([pad([DEADZONE * 0.9, 0])]);
  assert.deepEqual(still.move, [0, 0]);
  assert.equal(isActive(still), false);
  const half = readPads([pad([0, -0.5])]).move[1];
  assert.ok(half > 0 && half < 0.6);
  assert.ok(Math.abs(readPads([pad([0, -1])]).move[1] - 1) < 1e-9);
});

test('the d-pad strikes poses and never moves you', () => {
  for (const button of [BUTTON.up, BUTTON.down, BUTTON.left, BUTTON.right]) {
    assert.deepEqual(readPads([pad(undefined, [button])]).move, [0, 0]);
    assert.ok(Object.values(POSE_BUTTONS).includes(button));
  }
  assert.equal(POSE_BUTTONS.jump, BUTTON.cross);
});

test('every pose, grabbing and shoving have buttons of their own', () => {
  const all = [...POSES.map((p) => POSE_BUTTONS[p]), ...GRAB_BUTTONS, ...SHOVE_BUTTONS];
  assert.equal(new Set(all).size, all.length);
});

test('a press counts once, however long it’s held', () => {
  assert.equal(newPress(SHOVE_BUTTONS, down(), down(BUTTON.r2)), true);
  assert.equal(newPress(SHOVE_BUTTONS, down(), down(BUTTON.r1)), true);
  assert.equal(newPress(SHOVE_BUTTONS, down(BUTTON.r1), down(BUTTON.r1)), false);
  assert.equal(newPress(GRAB_BUTTONS, down(), down(BUTTON.square)), true);
  assert.equal(newPress(GRAB_BUTTONS, down(), down(BUTTON.r1)), false);
});
