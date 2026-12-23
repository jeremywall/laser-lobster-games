import assert from 'node:assert/strict';
import { test } from 'node:test';
import { easeSteer, thumbSteer } from '../src/controls.ts';
import { BUTTON, DEADZONE, isActive, newPresses, readPads, shapeAxis } from '../src/gamepad.ts';
import type { PadLike } from '../src/gamepad.ts';

function pad(axes: number[], down: Record<number, number> = {}): PadLike {
  const buttons = Array.from({ length: 17 }, (_, i) => {
    const value = down[i] ?? 0;
    return { pressed: value > 0.5, value };
  });
  return { axes, buttons };
}

test('a stick resting near the middle does nothing', () => {
  assert.equal(shapeAxis(DEADZONE * 0.9), 0);
  const state = readPads([pad([0.1, 0.3, 0, 0])]);
  assert.equal(state.steer, 0);
  assert.equal(isActive(state), false);
});

test('the left stick steers by how far it is pushed, and the d-pad at full lock', () => {
  assert.equal(readPads([pad([1, 0])]).steer, 1);
  assert.equal(readPads([pad([-1, 0])]).steer, -1);
  const half = readPads([pad([0.575, 0])]).steer;
  assert.ok(half > 0.45 && half < 0.55, `got ${half}`);
  assert.equal(readPads([pad([0.4, 0], { [BUTTON.left]: 1 })]).steer, -1);
  assert.equal(readPads([pad([0, 0], { [BUTTON.right]: 1 })]).steer, 1);
});

test('the triggers go and brake by how far they are squeezed', () => {
  const part = readPads([pad([0, 0], { [BUTTON.rt]: 0.55 })]).gas;
  assert.ok(part > 0.45 && part < 0.55, `got ${part}`);
  assert.equal(readPads([pad([0, 0], { [BUTTON.rt]: 0.05 })]).gas, 0);
  assert.equal(readPads([pad([0, 0], { [BUTTON.lt]: 1 })]).gas, -1);
  // A trigger that only says it's pressed counts as all the way.
  const flat: PadLike = { axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === BUTTON.rt, value: 0 })) };
  assert.equal(readPads([flat]).gas, 1);
});

test('A or R1 drifts while it is held, and nothing else does', () => {
  assert.equal(readPads([pad([0, 0], { [BUTTON.a]: 1 })]).drift, true);
  assert.equal(readPads([pad([0, 0], { [BUTTON.rb]: 1 })]).drift, true);
  assert.equal(readPads([pad([0, 0], { [BUTTON.b]: 1, [BUTTON.lb]: 1, [BUTTON.rt]: 1 })]).drift, false);
});

test('two pads count as one, and missing ones are skipped', () => {
  const state = readPads([null, pad([0, 0]), pad([-1, 0], { [BUTTON.rt]: 1 })]);
  assert.equal(state.steer, -1);
  assert.equal(state.gas, 1);
  assert.equal(isActive(state), true);
});

test('steering eases toward a part-way stick, and back', () => {
  let steer = 0;
  for (let i = 0; i < 60; i++) steer = easeSteer(steer, 0.4, 1 / 60);
  assert.equal(steer, 0.4);
  steer = easeSteer(1, 0.4, 1 / 60);
  assert.ok(steer < 1 && steer > 0.4);
});

test('the thumb joystick steers by how far it goes, up to full lock', () => {
  assert.equal(thumbSteer(3), 0);
  assert.ok(thumbSteer(20) > 0.2 && thumbSteer(20) < 0.6);
  assert.equal(thumbSteer(200), 1);
  assert.equal(thumbSteer(-200), -1);
});

test('X sprays and B uses the item, once each time they are pressed', () => {
  const presses: Record<number, number>[] = [{}, { [BUTTON.x]: 1 }, { [BUTTON.x]: 1, [BUTTON.b]: 1 }];
  const [off, x, both] = presses.map((down) => readPads([pad([0, 0], down)]));
  assert.deepEqual(newPresses(off!, x!), ['spray']);
  assert.deepEqual(newPresses(x!, x!), []);
  assert.deepEqual(newPresses(x!, both!), ['item']);
  assert.deepEqual(newPresses(both!, off!), []);
  assert.equal(both!.drift, false);
});
