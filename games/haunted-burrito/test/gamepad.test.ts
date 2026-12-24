import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUTTON, DEADZONE, GRAB_BUTTONS, HOP_BUTTONS, isActive, isHeld, newPress, readPads, shapeStick, TRICK_BUTTONS, TRIGGER } from '../src/gamepad.ts';
import type { PadLike } from '../src/gamepad.ts';

/** A pad with its left stick at [x, y] and these buttons held. */
function pad([x, y] = [0, 0], held: number[] = []): PadLike {
  return { axes: [x!, y!, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.includes(i), value: held.includes(i) ? 1 : 0 })) };
}
const close = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} should be ${b}`);

test('a worn stick doesn’t drift, and how far you push sets the speed', () => {
  assert.deepEqual(readPads([pad([DEADZONE * 0.7, -0.05])]).move, [0, 0]);
  close(shapeStick(0.575, 0)[0], 0.5);
  close(readPads([pad([1, 0])]).move[0], 1);
});

test('down on the stick and the d-pad is down the screen, for ghosts', () => {
  close(readPads([pad([0, 1])]).move[1], 1);
  assert.deepEqual(readPads([pad([0, 0], [BUTTON.down])]).move, [0, 1]);
  assert.deepEqual(readPads([pad([0, 0], [BUTTON.up])]).move, [0, -1]);
});

test('the d-pad goes full speed in eight directions, and everything together is capped', () => {
  const [x, y] = readPads([pad([0, 0], [BUTTON.right, BUTTON.up])]).move;
  close(x, Math.SQRT1_2);
  close(y, -Math.SQRT1_2);
  assert.ok(Math.hypot(...readPads([pad([1, 1], [BUTTON.right]), pad([1, 0])]).move) <= 1 + 1e-9);
});

test('✕ hops once a press, and R2 or R1 grabs for as long as it’s held', () => {
  const up = readPads([pad()]).down;
  const cross = readPads([pad([0, 0], [BUTTON.cross])]).down;
  assert.ok(newPress(HOP_BUTTONS, up, cross));
  assert.ok(!newPress(HOP_BUTTONS, cross, cross));
  assert.ok(!isHeld(GRAB_BUTTONS, cross));
  for (const button of [BUTTON.r1, BUTTON.r2]) {
    const down = readPads([pad([0, 0], [button])]).down;
    assert.ok(isHeld(GRAB_BUTTONS, down) && newPress(GRAB_BUTTONS, up, down));
    assert.ok(!newPress(GRAB_BUTTONS, down, down), 'a nudge is once a press');
  }
});

test('□ does your trick, once a press', () => {
  const up = readPads([pad()]).down;
  const square = readPads([pad([0, 0], [BUTTON.square])]).down;
  assert.ok(newPress(TRICK_BUTTONS, up, square) && !newPress(TRICK_BUTTONS, square, square));
  assert.ok(!newPress(HOP_BUTTONS, up, square) && !isHeld(GRAB_BUTTONS, square));
});

test('R2 needs a proper squeeze', () => {
  const squeezed = (value: number): PadLike => ({ axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => (i === BUTTON.r2 ? { pressed: value > 0, value } : { pressed: false, value: 0 })) });
  assert.ok(!isHeld(GRAB_BUTTONS, readPads([squeezed(TRIGGER * 0.8)]).down));
  assert.ok(isHeld(GRAB_BUTTONS, readPads([squeezed(TRIGGER * 1.2)]).down));
});

test('any of several controllers can play, and none is fine', () => {
  assert.deepEqual(readPads([null, pad([0, 0], [BUTTON.left])]).move, [-1, 0]);
  assert.ok(!isActive(readPads([])));
  assert.ok(isActive(readPads([null, pad([0, 0], [BUTTON.cross])])));
});
