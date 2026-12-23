import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUTTON, DEADZONE, HOP_BUTTONS, isActive, newPress, POWER_BUTTONS, readPads, SMASH_BUTTONS } from '../src/gamepad.ts';
import type { PadLike } from '../src/gamepad.ts';

function pad(axes: number[] = [0, 0, 0, 0], pressed: number[] = [], values: Record<number, number> = {}): PadLike {
  return {
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: values[i] ?? (pressed.includes(i) ? 1 : 0) })),
  };
}
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
const down = (...pressed: number[]) => readPads([pad(undefined, pressed)]).down;

test('a stick inside the deadzone does nothing', () => {
  const state = readPads([pad([DEADZONE * 0.9, 0])]);
  assert.deepEqual(state.move, [0, 0]);
  assert.equal(isActive(state), false);
  assert.notDeepEqual(readPads([pad([0.2, 0])]).move, [0, 0]);
});

test('a part-pushed stick moves slower than a full push, and up is up', () => {
  const half = readPads([pad([0, -0.5])]).move;
  near(readPads([pad([0, -1])]).move[1], 1);
  assert.ok(half[1] > 0 && half[1] < 0.6, `half push gave ${half[1]}`);
});

test('the d-pad moves at full speed in eight directions', () => {
  assert.deepEqual(readPads([pad(undefined, [BUTTON.up])]).move, [0, 1]);
  assert.deepEqual(readPads([pad(undefined, [BUTTON.left])]).move, [-1, 0]);
  const [x, y] = readPads([pad(undefined, [BUTTON.down, BUTTON.right])]).move;
  near(x, Math.SQRT1_2);
  near(y, -Math.SQRT1_2);
});

test('pushes add up across the stick, the d-pad and several controllers, capped at length 1', () => {
  near(Math.hypot(...readPads([pad([0, -1], [BUTTON.up, BUTTON.right])]).move), 1);
  const both = readPads([pad([0.5, 0]), null, pad([0, -0.5], [BUTTON.cross])]);
  near(both.move[0], both.move[1]);
  assert.ok(both.down.has(BUTTON.cross));
});

test('□ uses your power, and nothing else', () => {
  assert.equal(newPress(POWER_BUTTONS, down(), down(BUTTON.square)), true);
  assert.equal(newPress(POWER_BUTTONS, down(BUTTON.square), down(BUTTON.square)), false);
  assert.equal(newPress(POWER_BUTTONS, down(), down(BUTTON.cross, BUTTON.r2, BUTTON.r1, BUTTON.circle, BUTTON.triangle)), false);
});

test('✕ hops, and R2 or R1 smashes, once per press', () => {
  assert.equal(newPress(HOP_BUTTONS, down(), down(BUTTON.cross)), true);
  assert.equal(newPress(HOP_BUTTONS, down(BUTTON.cross), down(BUTTON.cross)), false);
  for (const button of [BUTTON.r2, BUTTON.r1]) {
    assert.equal(newPress(SMASH_BUTTONS, down(), down(button)), true);
    assert.equal(newPress(SMASH_BUTTONS, down(button), down(button)), false);
    assert.equal(newPress(HOP_BUTTONS, down(), down(button)), false);
  }
  for (const button of [BUTTON.circle, BUTTON.square, BUTTON.triangle, BUTTON.l1, BUTTON.l2]) {
    assert.equal(newPress([...HOP_BUTTONS, ...SMASH_BUTTONS], down(), down(button)), false);
  }
});

test('a trigger has to go down a little way to count', () => {
  assert.equal(readPads([pad(undefined, [], { [BUTTON.r2]: 0.1 })]).down.has(BUTTON.r2), false);
  assert.equal(readPads([pad(undefined, [], { [BUTTON.r2]: 0.6 })]).down.has(BUTTON.r2), true);
});
