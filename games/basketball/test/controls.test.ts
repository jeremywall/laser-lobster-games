import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BUTTON, DEADZONE, isActive, padPresses, readPads, shapeStick } from '../src/gamepad.ts';
import type { PadLike } from '../src/gamepad.ts';
import { FrameWatch, nextChoice, readChoice, SETTINGS, startingLevel, stepDown } from '../src/quality.ts';
import { RUN_SPEED, SPRINT_BOOST, speedFor, stepMove } from '../src/physics.ts';
import type { Mover } from '../src/physics.ts';

function pad(axes: number[] = [0, 0, 0, 0], pressed: number[] = [], values: Record<number, number> = {}): PadLike {
  return {
    axes,
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i) || (values[i] ?? 0) > 0.5, value: values[i] ?? (pressed.includes(i) ? 1 : 0) })),
  };
}

test('the sticks ignore a little drift and reach full push', () => {
  assert.deepEqual(shapeStick(DEADZONE * 0.9, 0), [0, 0]);
  const [x, y] = shapeStick(1, 0);
  assert.equal(x, 1);
  assert.equal(y, 0);
  // Up on the stick is up the screen.
  assert.deepEqual(readPads([pad([0, -1, 0, 0])]).move, [0, 1]);
  assert.deepEqual(readPads([pad([0, 0, 0, 0], [BUTTON.right])]).move, [1, 0]);
  assert.ok(readPads([pad([0, 0, 1, 0])]).look[0] > 0.9);
  assert.equal(isActive(readPads([pad()])), false);
});

test('controller buttons: ✕ and R2 shoot, ○ and R1 pass, □ spins, L1 switches, L3 sprints', () => {
  const none = new Set<number>();
  assert.deepEqual(padPresses(none, readPads([pad([], [BUTTON.cross])]).down), ['primaryDown']);
  assert.deepEqual(padPresses(new Set([BUTTON.cross]), none), ['primaryUp']);
  assert.deepEqual(padPresses(none, readPads([pad([], [], { [BUTTON.r2]: 0.9 })]).down), ['shootDown']);
  assert.deepEqual(padPresses(none, readPads([pad([], [], { [BUTTON.r2]: 0.1 })]).down), []); // A resting trigger.
  assert.deepEqual(padPresses(none, readPads([pad([], [BUTTON.r1])]).down), ['secondary']);
  assert.deepEqual(padPresses(none, readPads([pad([], [BUTTON.circle])]).down), ['secondary']);
  assert.deepEqual(padPresses(none, readPads([pad([], [BUTTON.square])]).down), ['spin']);
  assert.deepEqual(padPresses(none, readPads([pad([], [BUTTON.l1])]).down), ['switch']);
  assert.deepEqual(padPresses(none, readPads([pad([], [BUTTON.l3])]).down), ['sprintClick']);
  // Held buttons don't press again.
  assert.deepEqual(padPresses(new Set([BUTTON.square]), new Set([BUTTON.square])), []);
});

test('sprinting is faster while the bar lasts, then it refills', () => {
  const m: Mover = { x: 0, z: 7, vx: 0, vz: 0, yaw: 0, sprint: 1, sprintRest: 0 };
  for (let i = 0; i < 10; i++) stepMove(m, [0, 1], true, speedFor(false, 'none'), 0.05);
  assert.ok(Math.hypot(m.vx, m.vz) > RUN_SPEED * 1.2);
  assert.ok(m.sprint < 1);
  for (let i = 0; i < 60; i++) stepMove(m, [0, 1], true, RUN_SPEED, 0.05);
  assert.equal(m.sprint, 0);
  assert.ok(Math.hypot(m.vx, m.vz) <= RUN_SPEED + 1e-9, 'out of sprint');
  for (let i = 0; i < 100; i++) stepMove(m, [0, 0], false, RUN_SPEED, 0.05);
  assert.ok(m.sprint > 0.5);
  assert.ok(SPRINT_BOOST > 1);
  // Never off the court.
  for (let i = 0; i < 100; i++) stepMove(m, [1, -1], false, RUN_SPEED, 0.05);
  assert.ok(m.x < 7.5 && m.z > 0);
  assert.ok(speedFor(true, 'windup') < speedFor(true, 'none'));
  assert.ok(speedFor(true, 'spin') > speedFor(true, 'none'));
});

test('quality: Auto starts low on Chromebooks, steps down when slow, and the button cycles', () => {
  assert.equal(startingLevel({ userAgent: 'Mozilla/5.0 (X11; CrOS x86_64)', cores: 8, handheld: false }), 'low');
  assert.equal(startingLevel({ userAgent: 'Mozilla/5.0 (iPhone)', cores: 6, handheld: true }), 'medium');
  assert.equal(startingLevel({ userAgent: 'Mozilla/5.0 (Windows NT 10.0)', cores: 8, handheld: false }), 'high');
  assert.equal(nextChoice('auto'), 'low');
  assert.equal(nextChoice('high'), 'auto');
  assert.equal(readChoice('medium'), 'medium');
  assert.equal(readChoice('ultra'), 'auto');
  assert.equal(stepDown('high'), 'medium');
  assert.equal(stepDown('low'), 'low');
  assert.ok(SETTINGS.low.shadows === 0 && SETTINGS.high.shadows > 0);
  const slow = new FrameWatch();
  let dropped = false;
  for (let i = 0; i < 200 && !dropped; i++) dropped = slow.add(40);
  assert.equal(dropped, true);
  const quick = new FrameWatch();
  for (let i = 0; i < 400; i++) assert.equal(quick.add(16), false);
});
