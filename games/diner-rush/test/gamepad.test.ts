import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUTTON, DEADZONE, grabPressed, isActive, readPads, shapeStick, useHeld } from '../src/gamepad.ts';
import type { PadLike } from '../src/gamepad.ts';

/** A pad with its left stick at [x, y] and these buttons held. */
function pad(axes: number[] = [0, 0, 0, 0], held: number[] = []): PadLike {
  return {
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.includes(i), value: held.includes(i) ? 1 : 0 })),
  };
}
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} should be ${b}`);
const length = (d: [number, number]) => Math.hypot(d[0], d[1]);

test('the deadzone ignores small pushes and stretches the rest to fill 0 to 1', () => {
  assert.deepEqual(shapeStick(0, 0), [0, 0]);
  assert.deepEqual(shapeStick(DEADZONE, 0), [0, 0]);
  const drift = readPads([pad([0.1, -0.1])]);
  assert.deepEqual(drift.dir, [0, 0]);
  assert.equal(isActive(drift), false);
  close(shapeStick(0.575, 0)[0], 0.5);
  close(shapeStick(0, -1)[1], -1);
});

test('a part-pushed stick runs slower, in the direction pushed; up is up the screen', () => {
  const half = readPads([pad([0, -0.575])]).dir;
  close(half[0], 0);
  close(half[1], -0.5);
  const full = readPads([pad([1, 0])]).dir;
  assert.deepEqual(full, [1, 0]);
  const slant = readPads([pad([0.4, 0.4])]).dir;
  close(slant[0], slant[1]);
  assert.ok(length(slant) > 0 && length(slant) < 1);
});

test('the push is never longer than 1', () => {
  // A stick pushed into its square corner reads longer than 1.
  const corner = readPads([pad([1, 1])]).dir;
  close(length(corner), 1);
  const stickAndDpad = readPads([pad([1, 0], [BUTTON.up])]).dir;
  close(length(stickAndDpad), 1);
  for (const v of stickAndDpad) assert.ok(v >= -1 && v <= 1);
});

test('the d-pad runs in eight directions at full speed', () => {
  const s = Math.SQRT1_2;
  const cases: [number[], [number, number]][] = [
    [[BUTTON.up], [0, -1]],
    [[BUTTON.down], [0, 1]],
    [[BUTTON.left], [-1, 0]],
    [[BUTTON.right], [1, 0]],
    [[BUTTON.up, BUTTON.right], [s, -s]],
    [[BUTTON.up, BUTTON.left], [-s, -s]],
    [[BUTTON.down, BUTTON.right], [s, s]],
    [[BUTTON.down, BUTTON.left], [-s, s]],
  ];
  for (const [held, [x, y]] of cases) {
    const dir = readPads([pad(undefined, held)]).dir;
    close(dir[0], x);
    close(dir[1], y);
    close(length(dir), 1);
  }
  assert.deepEqual(readPads([pad(undefined, [BUTTON.left, BUTTON.right])]).dir, [0, 0]);
});

test('✕ and R1 pick up or put down once per press, not while held', () => {
  for (const button of [BUTTON.cross, BUTTON.r1]) {
    let before = new Set<number>();
    let grabs = 0;
    for (const held of [[], [button], [button], [button], [], [button]]) {
      const now = readPads([pad(undefined, held)]).down;
      if (grabPressed(before, now)) grabs++;
      before = now;
    }
    assert.equal(grabs, 2, `button ${button}`);
  }
  // Other buttons don't grab.
  assert.equal(grabPressed(new Set(), readPads([pad(undefined, [1, 2, 3, 4, 6, 7])]).down), false);
});

test('□ and R2 use while held, and nothing else does', () => {
  assert.equal(useHeld(readPads([pad(undefined, [BUTTON.square])]).down), true);
  assert.equal(useHeld(readPads([pad(undefined, [BUTTON.r2])]).down), true);
  assert.equal(useHeld(readPads([pad(undefined, [BUTTON.cross, BUTTON.r1, BUTTON.circle])]).down), false);
  assert.equal(useHeld(readPads([pad()]).down), false);
});

test('several controllers add up, capped at 1, and any of them can drive', () => {
  const two = readPads([pad([0.3, 0]), pad([0.3, 0])]).dir;
  close(two[0], 2 * ((0.3 - DEADZONE) / (1 - DEADZONE)));
  close(length(readPads([pad([0.8, 0]), pad([0, 0.8])]).dir), 1);
  assert.deepEqual(readPads([pad([1, 0]), pad([-1, 0])]).dir, [0, 0]);
  assert.deepEqual(readPads([null, pad(undefined, [BUTTON.up])]).dir, [0, -1]);
  assert.ok(grabPressed(new Set(), readPads([pad(), pad(undefined, [BUTTON.r1])]).down));
});
