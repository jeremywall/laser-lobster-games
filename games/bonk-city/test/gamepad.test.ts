import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUTTON, DEADZONE, isActive, lookTurn, newPresses, PAD_TILT, PAD_TURN, readPads } from '../src/gamepad.ts';
import type { PadLike } from '../src/gamepad.ts';

function pad(axes: number[] = [0, 0, 0, 0], pressed: number[] = [], values: Record<number, number> = {}): PadLike {
  return {
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: values[i] ?? (pressed.includes(i) ? 1 : 0) })),
  };
}
const near = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);

test('sticks inside the deadzone do nothing', () => {
  const state = readPads([pad([DEADZONE * 0.9, 0, 0, -DEADZONE * 0.9])]);
  assert.deepEqual(state.move, [0, 0]);
  assert.deepEqual(state.look, [0, 0]);
  assert.equal(isActive(state), false);
  assert.notDeepEqual(readPads([pad([0.2, 0, 0, 0])]).move, [0, 0]);
});

test('a part-pushed stick moves slower than a full push', () => {
  const half = readPads([pad([0, -0.5])]).move;
  const full = readPads([pad([0, -1])]).move;
  near(full[1], 1);
  assert.ok(half[1] > 0 && half[1] < 0.6, `half push gave ${half[1]}`);
  near(half[0], 0);
});

test('stick pushes are capped at length 1', () => {
  const [x, y] = readPads([pad([1, -1])]).move;
  near(Math.hypot(x, y), 1);
  const both = readPads([pad([0, -1], [BUTTON.up, BUTTON.right])]).move;
  near(Math.hypot(...both), 1);
});

test('the d-pad moves at full speed in eight directions', () => {
  const cases: [number[], [number, number]][] = [
    [[BUTTON.up], [0, 1]],
    [[BUTTON.down], [0, -1]],
    [[BUTTON.left], [-1, 0]],
    [[BUTTON.right], [1, 0]],
    [[BUTTON.up, BUTTON.right], [Math.SQRT1_2, Math.SQRT1_2]],
    [[BUTTON.up, BUTTON.left], [-Math.SQRT1_2, Math.SQRT1_2]],
    [[BUTTON.down, BUTTON.right], [Math.SQRT1_2, -Math.SQRT1_2]],
    [[BUTTON.down, BUTTON.left], [-Math.SQRT1_2, -Math.SQRT1_2]],
  ];
  for (const [buttons, [x, y]] of cases) {
    const move = readPads([pad(undefined, buttons)]).move;
    near(move[0], x);
    near(move[1], y);
  }
});

test('the right stick looks faster the further it is pushed, and up looks up', () => {
  const small = lookTurn(readPads([pad([0, 0, 0.4, 0])]).look, 1);
  const big = lookTurn(readPads([pad([0, 0, 0.8, 0])]).look, 1);
  const full = lookTurn(readPads([pad([0, 0, 1, 0])]).look, 1);
  near(full[0], -PAD_TURN);
  // A little speed-up toward the edge: doubling the push more than doubles the speed.
  assert.ok(Math.abs(big[0]) > 2 * Math.abs(small[0]));
  assert.ok(Math.abs(small[0]) > 0);
  // Pushing up tips the view up (pitch goes down); nothing is inverted.
  const up = lookTurn(readPads([pad([0, 0, 0, -1])]).look, 0.5);
  near(up[1], -PAD_TILT * 0.5);
});

test('each button acts once per press, not while held', () => {
  const before = readPads([]).down;
  const pressed = readPads([pad(undefined, [BUTTON.cross, BUTTON.square, BUTTON.triangle])]).down;
  assert.deepEqual(newPresses(before, pressed, false).sort(), ['bike', 'jump', 'view']);
  assert.deepEqual(newPresses(pressed, pressed, false), []);
  // A trigger counts once it's past its threshold.
  const light = readPads([pad(undefined, [], { [BUTTON.r2]: 0.1 })]).down;
  const hard = readPads([pad(undefined, [], { [BUTTON.r2]: 0.9 })]).down;
  assert.deepEqual(newPresses(before, light, true), []);
  assert.deepEqual(newPresses(light, hard, true), ['bonk']);
  assert.deepEqual(newPresses(hard, hard, true), []);
  // R2 and R1 together bonk once.
  const both = readPads([pad(undefined, [BUTTON.r1, BUTTON.r2])]).down;
  assert.deepEqual(newPresses(before, both, true), ['bonk']);
});

test('R2 and R1 bonk only when bonking is allowed (not for Hide & Seek hiders)', () => {
  const before = readPads([]).down;
  const r2 = readPads([pad(undefined, [BUTTON.r2])]).down;
  const r1 = readPads([pad(undefined, [BUTTON.r1])]).down;
  assert.deepEqual(newPresses(before, r2, false), []);
  assert.deepEqual(newPresses(before, r1, false), []);
  assert.deepEqual(newPresses(before, r1, true), ['bonk']);
});

test('several controllers add up, capped at length 1, and any can press', () => {
  const a = pad([0.5, 0]);
  const b = pad([0, -0.5], [BUTTON.cross]);
  const one = readPads([a]).move;
  const both = readPads([a, null, b]);
  near(both.move[0], one[0]);
  near(both.move[1], one[0]);
  assert.ok(both.down.has(BUTTON.cross));
  const capped = readPads([pad([1, 0]), pad([1, 0])]).move;
  near(capped[0], 1);
  const looks = readPads([pad([0, 0, 0.6, 0]), pad([0, 0, 0.6, 0])]).look;
  assert.ok(looks[0] > readPads([pad([0, 0, 0.6, 0])]).look[0]);
});
