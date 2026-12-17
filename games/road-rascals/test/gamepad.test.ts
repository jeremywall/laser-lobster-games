import assert from 'node:assert/strict';
import { test } from 'node:test';
import { easeSteer } from '../src/controls.ts';
import { BUTTON, DEADZONE, isActive, pressedItem, readPads, shapeAxis } from '../src/gamepad.ts';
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

test('the left stick steers by how far it is pushed', () => {
  assert.equal(readPads([pad([1, 0])]).steer, 1);
  assert.equal(readPads([pad([-1, 0])]).steer, -1);
  const half = readPads([pad([0.575, 0])]).steer;
  assert.ok(half > 0.45 && half < 0.55, `got ${half}`);
});

test('the d-pad steers at full lock', () => {
  assert.equal(readPads([pad([0, 0], { [BUTTON.left]: 1 })]).steer, -1);
  assert.equal(readPads([pad([0.4, 0], { [BUTTON.right]: 1 })]).steer, 1);
});

test('A is gas and B brakes', () => {
  assert.equal(readPads([pad([0, 0], { [BUTTON.a]: 1 })]).gas, 1);
  assert.equal(readPads([pad([0, 0], { [BUTTON.b]: 1 })]).gas, -1);
  assert.equal(readPads([pad([0, 0])]).gas, 0);
});

test('the triggers are gas and brake by how far they are squeezed', () => {
  const part = readPads([pad([0, 0], { [BUTTON.rt]: 0.55 })]).gas;
  assert.ok(part > 0.45 && part < 0.55, `got ${part}`);
  assert.equal(readPads([pad([0, 0], { [BUTTON.rt]: 0.05 })]).gas, 0);
  assert.equal(readPads([pad([0, 0], { [BUTTON.lt]: 1 })]).gas, -1);
  // A trigger that only says it's pressed counts as all the way.
  const flat: PadLike = { axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === BUTTON.rt, value: 0 })) };
  assert.equal(readPads([flat]).gas, 1);
});

test('LB or X uses the item once, when it goes down', () => {
  const none = readPads([pad([0, 0])]).down;
  const lb = readPads([pad([0, 0], { [BUTTON.lb]: 1 })]).down;
  const x = readPads([pad([0, 0], { [BUTTON.x]: 1 })]).down;
  assert.equal(pressedItem(none, lb), true);
  assert.equal(pressedItem(none, x), true);
  assert.equal(pressedItem(lb, lb), false);
  assert.equal(pressedItem(none, readPads([pad([0, 0], { [BUTTON.a]: 1 })]).down), false);
});

test('two pads count as one, and missing ones are skipped', () => {
  const state = readPads([null, pad([0, 0]), pad([-1, 0], { [BUTTON.a]: 1 })]);
  assert.equal(state.steer, -1);
  assert.equal(state.gas, 1);
  assert.equal(isActive(state), true);
});

test('steering eases toward a part-way stick', () => {
  let steer = 0;
  for (let i = 0; i < 60; i++) steer = easeSteer(steer, 0.4, 1 / 60);
  assert.equal(steer, 0.4);
  steer = easeSteer(1, 0.4, 1 / 60);
  assert.ok(steer < 1 && steer > 0.4);
});
