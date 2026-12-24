import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ease, thumbStick } from '../src/controls.ts';
import { BUTTON, DEADZONE, readPads, shape } from '../src/gamepad.ts';
import type { PadLike } from '../src/gamepad.ts';

function pad(axes: number[], down: Record<number, number> = {}): PadLike {
  return { axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: (down[i] ?? 0) > 0.5, value: down[i] ?? 0 })) };
}

test('a stick resting near the middle does nothing', () => {
  assert.deepEqual(shape(DEADZONE * 0.9, 0), { x: 0, y: 0 });
  assert.equal(readPads([pad([0.1, 0.05])]).active, false);
});

test('the left stick turns and speeds up by how far it is pushed, and the d-pad does it all the way', () => {
  assert.equal(readPads([pad([1, 0])]).steer, 1);
  assert.equal(readPads([pad([0, -1])]).push, 1);
  assert.equal(readPads([pad([0, 1])]).push, -1);
  const half = readPads([pad([0.575, 0])]).steer;
  assert.ok(half > 0.45 && half < 0.55, `got ${half}`);
  const both = readPads([pad([0.4, 0], { [BUTTON.left]: 1, [BUTTON.down]: 1 })]);
  assert.deepEqual([both.steer, both.push], [-1, -1]);
});

test('✕ flaps, R2 dives and □ drops, and nothing else does', () => {
  const keys = (down: Record<number, number>) => {
    const { flap, dive, drop } = readPads([pad([0, 0], down)]);
    return [flap, dive, drop];
  };
  assert.deepEqual(keys({ [BUTTON.a]: 1 }), [true, false, false]);
  assert.deepEqual(keys({ [BUTTON.rt]: 0.4 }), [false, true, false]);
  assert.deepEqual(keys({ [BUTTON.rt]: 0.1 }), [false, false, false]);
  assert.deepEqual(keys({ [BUTTON.x]: 1 }), [false, false, true]);
  assert.deepEqual(keys({ [BUTTON.b]: 1, [BUTTON.y]: 1, [BUTTON.lb]: 1, [BUTTON.rb]: 1, [BUTTON.lt]: 1 }), [false, false, false]);
  // A trigger that only says it's pressed counts too.
  assert.equal(readPads([{ axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === BUTTON.rt, value: 0 })) }]).dive, true);
});

test('two pads count as one, and missing ones are skipped', () => {
  const state = readPads([null, pad([0, 0], { [BUTTON.a]: 1 }), pad([-1, 0])]);
  assert.equal(state.steer, -1);
  assert.equal(state.flap, true);
  assert.equal(state.active, true);
});

test('the thumb joystick goes every way, by how far it is dragged', () => {
  assert.deepEqual(thumbStick(3, -3), { steer: 0, push: 0 });
  assert.ok(Math.abs(thumbStick(300, 0).steer - 1) < 1e-9);
  assert.ok(Math.abs(thumbStick(0, -300).push - 1) < 1e-9);
  const part = thumbStick(-24, 0).steer;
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
