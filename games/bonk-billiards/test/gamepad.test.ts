import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUTTON, DEADZONE, isActive, newPresses, POINT_PUSH, readPads, RELEASE_DROP, TRIGGER, TriggerWatch } from '../src/gamepad.ts';
import type { PadLike, Triggers } from '../src/gamepad.ts';

function pad(axes: number[], pressed: number[] = [], triggers: Record<number, number> = {}): PadLike {
  return {
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: triggers[i] ?? (pressed.includes(i) ? 1 : 0) })),
  };
}

test('the left stick turns the aim sideways, with a dead middle', () => {
  assert.equal(readPads([pad([DEADZONE * 0.9, 0, 0, 0])]).turn, 0);
  assert.ok(readPads([pad([1, 0, 0, 0])]).turn > 0.99);
  assert.ok(readPads([pad([-0.5, 0, 0, 0])]).turn < 0);
  assert.equal(readPads([pad([0, 1, 0, 0])]).turn, 0, 'up and down do not turn');
});

test('pushed firmly, the left stick points the aim; let go, it leaves it be', () => {
  assert.deepEqual(readPads([pad([0, -1, 0, 0])]).point, [0, -1]);
  const diagonal = readPads([pad([0.6, 0.6, 0, 0])]).point!;
  assert.ok(Math.abs(Math.hypot(...diagonal) - 1) < 1e-9);
  assert.equal(readPads([pad([POINT_PUSH * 0.9, 0, 0, 0])]).point, null);
});

test('✕ or R2 holds the shot', () => {
  assert.equal(readPads([pad([0, 0, 0, 0], [BUTTON.cross])]).swing, true);
  assert.equal(readPads([pad([0, 0, 0, 0], [], { [BUTTON.r2]: 0.6 })]).swing, true);
  assert.equal(readPads([pad([0, 0, 0, 0], [], { [BUTTON.r2]: 0.1 })]).swing, false);
  assert.equal(isActive(readPads([pad([0, 0, 0, 0])])), false);
});

test('△ is the camera and Share the quality, once per press', () => {
  const before = new Set<number>();
  const now = readPads([pad([0, 0, 0, 0], [BUTTON.triangle, BUTTON.share])]).down;
  assert.deepEqual(newPresses(before, now), ['camera', 'quality']);
  assert.deepEqual(newPresses(now, now), []);
});

test('R2 counts as let go once it comes up RELEASE_DROP from its deepest, or under TRIGGER', () => {
  assert.equal(RELEASE_DROP, 0.25);
  const t = new TriggerWatch();
  assert.equal(t.update(0.2, false), false);
  assert.equal(t.update(0.5, true), true, 'pressed past TRIGGER');
  assert.equal(t.update(0.9, true), true);
  assert.equal(t.update(0.7, true), true, 'came up 0.2: still held');
  assert.equal(t.update(0.64, true), false, 'came up 0.26 from 0.9: let go, well above TRIGGER');
  assert.equal(t.update(0.6, true), false, 'stays let go part way up');
  assert.equal(t.update(0.8, true), false, 'a little deeper is not a new press');
  assert.equal(t.update(0.9, true), true, 'RELEASE_DROP deeper than its shallowest is');
  assert.equal(t.update(TRIGGER - 0.01, true), false, 'under TRIGGER is let go');
  assert.equal(t.update(0, false), false);
  // A light press: let go under TRIGGER comes first.
  assert.equal(t.update(0.4, true), true);
  assert.equal(t.update(0.29, false), false);
  // A trigger that's only a button.
  const b = new TriggerWatch();
  assert.equal(b.update(0, true), true);
  assert.equal(b.update(0, false), false);
});

test('readPads follows each trigger from frame to frame when given the triggers', () => {
  const triggers: Triggers = new Map();
  const r2 = (v: number) => readPads([pad([0, 0, 0, 0], [], { [BUTTON.r2]: v })], triggers).swing;
  assert.equal(r2(1), true);
  assert.equal(r2(0.8), true);
  assert.equal(r2(0.7), false, 'a natural release counts straight away');
  assert.equal(r2(0.5), false);
  assert.equal(r2(0), false);
  assert.equal(r2(0.6), true);
  // Without them, simply past TRIGGER.
  assert.equal(readPads([pad([0, 0, 0, 0], [], { [BUTTON.r2]: 0.7 })]).swing, true);
});

test('○ cancels the shot', () => {
  const now = readPads([pad([0, 0, 0, 0], [BUTTON.circle])]).down;
  assert.deepEqual(newPresses(new Set(), now), ['cancel']);
});
