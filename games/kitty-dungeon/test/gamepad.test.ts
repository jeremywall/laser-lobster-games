import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUTTON, deadzone, DEADZONE, glowPressed, isActive, readPads, turnCurve } from '../src/gamepad.ts';
import type { PadLike } from '../src/gamepad.ts';

/** A pad with its sticks at [lx, ly, rx, ry] and these buttons held. */
function pad(axes: number[] = [0, 0, 0, 0], held: number[] = []): PadLike {
  return {
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.includes(i), value: held.includes(i) ? 1 : 0 })),
  };
}
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} should be ${b}`);

test('the deadzone ignores small pushes and stretches the rest to fill 0 to 1', () => {
  assert.equal(deadzone(0), 0);
  assert.equal(deadzone(0.1), 0);
  assert.equal(deadzone(-DEADZONE), 0);
  close(deadzone(0.575), 0.5);
  close(deadzone(-0.575), -0.5);
  assert.equal(deadzone(1), 1);
  assert.equal(deadzone(-1), -1);
});

test('a stick at rest, or drifting inside the deadzone, does nothing', () => {
  const rest = readPads([pad()]);
  assert.equal(rest.turn, 0);
  assert.equal(rest.forward, 0);
  assert.equal(isActive(rest), false);
  const drift = readPads([pad([0.1, -0.12, 0.14, 0])]);
  assert.equal(drift.turn, 0);
  assert.equal(drift.forward, 0);
  assert.equal(isActive(drift), false);
});

test('turning is gentle near the middle and full at the edge, as the drag stick', () => {
  close(turnCurve(0.575), -0.25);
  close(turnCurve(-0.575), 0.25);
  assert.equal(turnCurve(1), -1);
  assert.equal(turnCurve(-1), 1);
  // Left on the stick turns left (positive).
  close(readPads([pad([-0.575, 0])]).turn, 0.25);
  assert.equal(readPads([pad([1, 0])]).turn, -1);
});

test('the right stick turns too, and the bigger push wins', () => {
  close(readPads([pad([0, 0, 0.575, 0])]).turn, -0.25);
  assert.equal(readPads([pad([0.575, 0, -1, 0])]).turn, 1);
});

test('forward and back walk or don\'t: any push past the deadzone is full speed', () => {
  assert.equal(readPads([pad([0, -0.3])]).forward, 1);
  assert.equal(readPads([pad([0, -1])]).forward, 1);
  assert.equal(readPads([pad([0, 0.3])]).forward, -1);
  assert.equal(readPads([pad([0, 1])]).forward, -1);
  assert.equal(readPads([pad([0, 0.1])]).forward, 0);
});

test('the d-pad walks and turns at full speed, like the arrow keys', () => {
  assert.equal(readPads([pad(undefined, [BUTTON.up])]).forward, 1);
  assert.equal(readPads([pad(undefined, [BUTTON.down])]).forward, -1);
  assert.equal(readPads([pad(undefined, [BUTTON.left])]).turn, 1);
  assert.equal(readPads([pad(undefined, [BUTTON.right])]).turn, -1);
  assert.equal(readPads([pad(undefined, [BUTTON.left, BUTTON.right])]).turn, 0);
  // A gentle stick turn loses to the d-pad's full turn.
  assert.equal(readPads([pad([0.575, 0], [BUTTON.left])]).turn, 1);
});

test('✕ / A glows once per press, not while held', () => {
  let before = new Set<number>();
  let glows = 0;
  for (const held of [[], [BUTTON.cross], [BUTTON.cross], [BUTTON.cross], [], [BUTTON.cross]]) {
    const now = readPads([pad(undefined, held)]).down;
    if (glowPressed(before, now)) glows++;
    before = now;
  }
  assert.equal(glows, 2);
});

test('several controllers add up, capped at 1, and any of them can drive', () => {
  close(readPads([pad([0.3, 0]), pad([0.275, 0])]).turn, -0.25);
  assert.equal(readPads([pad([0.8, 0]), pad([0.8, 0])]).turn, -1);
  assert.equal(readPads([pad([0, 0.1]), pad([0, 0.1])]).forward, -1);
  assert.equal(readPads([pad([0.5, 0]), pad([-0.5, 0])]).turn, 0);
  assert.equal(readPads([null, pad(undefined, [BUTTON.up])]).forward, 1);
  assert.ok(glowPressed(new Set(), readPads([pad(), pad(undefined, [BUTTON.cross])]).down));
});
