import assert from 'node:assert/strict';
import { test } from 'node:test';
import { easeSteer, KEYS, readHeld } from '../src/controls.ts';
import { BUTTON, DEADZONE, readPads, shapeAxis } from '../src/gamepad.ts';
import type { PadLike } from '../src/gamepad.ts';
import { manifest } from '../src/manifest.ts';
import { HELD } from '../src/shared.ts';

function pad(stick: number, down: Record<number, number> = {}): PadLike {
  return { axes: [stick, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: (down[i] ?? 0) > 0.5, value: down[i] ?? 0 })) };
}

test('the keys do what the plan says', () => {
  const held = (...codes: string[]) => readHeld(new Set(codes.map((c) => KEYS[c]!)), false);
  assert.deepEqual(held('KeyA', 'KeyW'), { steer: -1, gas: 1, held: 0 });
  assert.deepEqual(held('ArrowRight', 'ArrowDown'), { steer: 1, gas: -1, held: 0 });
  assert.equal(held('ShiftLeft').held, HELD.turbo);
  assert.equal(held('Space').held, HELD.drift);
  assert.equal(held('KeyF').held, HELD.fire);
  assert.equal(held('Enter', 'ShiftRight', 'Space').held, 7);
  // The mic and push-to-talk keys are voice chat's.
  assert.ok(!('KeyM' in KEYS) && !('KeyT' in KEYS));
});

test('on touch the car drives itself unless you brake', () => {
  assert.equal(readHeld(new Set(), true).gas, 1);
  assert.equal(readHeld(new Set(['brake'] as const), true).gas, -1);
  assert.equal(readHeld(new Set(), false).gas, 0);
});

test('a controller steers by the stick or d-pad, and a resting stick does nothing', () => {
  assert.equal(shapeAxis(DEADZONE * 0.9), 0);
  assert.equal(readPads([pad(0.1)]).active, false);
  assert.equal(readPads([pad(-1)]).steer, -1);
  assert.equal(readPads([pad(0.3, { [BUTTON.right]: 1 })]).steer, 1);
});

test('triggers and buttons drive, turbo, drift and fire', () => {
  const half = readPads([pad(0, { [BUTTON.rt]: 0.55 })]).gas;
  assert.ok(half > 0.45 && half < 0.55);
  assert.equal(readPads([pad(0, { [BUTTON.a]: 1 })]).gas, 1);
  assert.equal(readPads([pad(0, { [BUTTON.b]: 1 })]).gas, -1);
  assert.equal(readPads([pad(0, { [BUTTON.lt]: 1 })]).gas, -1);
  assert.equal(readPads([pad(0, { [BUTTON.rb]: 1 })]).held, HELD.turbo);
  assert.equal(readPads([pad(0, { [BUTTON.x]: 1 })]).held, HELD.drift);
  assert.equal(readPads([null, pad(0, { [BUTTON.lb]: 1 })]).held, HELD.fire);
  const share = readPads([pad(0, { [BUTTON.share]: 1 })]);
  assert.deepEqual([share.quality, share.music, share.held], [true, false, 0]);
});

test('steering eases in and comes back to the middle', () => {
  assert.ok(easeSteer(0, 1, 0.05) < 0.5);
  assert.equal(easeSteer(0, 1, 1), 1);
  assert.equal(easeSteer(0.1, 0, 0.1), 0);
});

test('every action has a key, a button and a touch control', () => {
  assert.equal(manifest.controls!.length, 8);
  // The Quality setting has no key, like our other 3D games. Its button can be clicked.
  for (const c of manifest.controls!) assert.ok((c.keys || c.action.startsWith('Quality')) && c.pad && c.touch, c.action);
  assert.equal(manifest.testOnly, true);
});
