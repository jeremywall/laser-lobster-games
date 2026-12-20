import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUTTON, DEADZONE, isActive, newPresses, POINT_PUSH, readPads } from '../src/gamepad.ts';
import type { PadLike } from '../src/gamepad.ts';
import { meterAt, METER_SECONDS } from '../src/shared.ts';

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

test('the power meter swings up and back down', () => {
  assert.equal(meterAt(0), 0);
  assert.equal(meterAt(METER_SECONDS / 2), 1);
  assert.ok(Math.abs(meterAt(METER_SECONDS / 4) - 0.5) < 1e-9);
  assert.ok(meterAt(METER_SECONDS * 0.99) < 0.05);
});
