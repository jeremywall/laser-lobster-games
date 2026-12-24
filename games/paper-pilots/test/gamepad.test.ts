import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ease, thumbStick } from '../src/controls.ts';
import { BUTTON, DEADZONE, readPads, shape } from '../src/gamepad.ts';
import type { PadLike } from '../src/gamepad.ts';

function pad(axes: number[], down: number[] = []): PadLike {
  return { axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down.includes(i), value: down.includes(i) ? 1 : 0 })) };
}

test('a stick resting near the middle does nothing', () => {
  assert.deepEqual(shape(DEADZONE * 0.9, 0), { x: 0, y: 0 });
  assert.equal(readPads([pad([0.1, 0.05])]).active, false);
});

test('the left stick steers and points by how far it is pushed, and the d-pad does it all the way', () => {
  assert.equal(readPads([pad([1, 0])]).steer, 1);
  assert.equal(readPads([pad([0, -1])]).up, 1);
  assert.equal(readPads([pad([0, 1])]).up, -1);
  const half = readPads([pad([0.575, 0])]).steer;
  assert.ok(half > 0.45 && half < 0.55, `got ${half}`);
  const both = readPads([pad([0.4, 0], [BUTTON.left, BUTTON.down])]);
  assert.deepEqual([both.steer, both.up], [-1, -1]);
});

test('✕ throws, △ is the easy setting and □ flips, and nothing else is any of them', () => {
  const keys = (...down: number[]) => {
    const { throw: thrown, easy, flip } = readPads([pad([0, 0], down)]);
    return [thrown, easy, flip];
  };
  assert.deepEqual(keys(BUTTON.a), [true, false, false]);
  assert.deepEqual(keys(BUTTON.y), [false, true, false]);
  assert.deepEqual(keys(BUTTON.x), [false, false, true]);
  assert.deepEqual(keys(BUTTON.b, BUTTON.lb, BUTTON.rb, BUTTON.lt, BUTTON.rt), [false, false, false]);
});

test('two pads count as one, and missing ones are skipped', () => {
  const state = readPads([null, pad([0, 0], [BUTTON.y]), pad([-1, 0])]);
  assert.equal(state.steer, -1);
  assert.equal(state.easy, true);
  assert.equal(state.active, true);
});

test('the thumb joystick goes every way, by how far it is dragged', () => {
  assert.deepEqual(thumbStick(3, -3), { steer: 0, up: 0 });
  assert.ok(Math.abs(thumbStick(300, 0).steer - 1) < 1e-9);
  assert.ok(Math.abs(thumbStick(0, -300).up - 1) < 1e-9);
  const part = thumbStick(-26, 0).steer;
  assert.ok(part < -0.3 && part > -0.6, `got ${part}`);
});

test('steering eases in and comes back faster, at any frame rate', () => {
  let slow = 0;
  for (let i = 0; i < 2; i++) slow = ease(slow, 1, 0.05);
  let quick = 0;
  for (let i = 0; i < 10; i++) quick = ease(quick, 1, 0.01);
  assert.ok(Math.abs(slow - quick) < 1e-9 && slow > 0.5 && slow < 0.7);
  assert.equal(ease(1, 0, 0.2), 0);
  assert.equal(ease(0.39, 0.4, 0.1), 0.4);
});
