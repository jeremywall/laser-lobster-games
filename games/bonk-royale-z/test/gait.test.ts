import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  bodyPose, dutyAt, LEG_LENGTH, LEG_TURN, legPose, newGait, reachAt, settle, stepGait, stepping, stepRate, strideLength,
} from '../src/gait.ts';
import type { Gait } from '../src/gait.ts';
import { AIM_WALK } from '../src/shared.ts';
import { WALK_SPEED } from '../src/physics.ts';
import { SPRINT_SPEED } from '../src/sprint.ts';

const DT = 1 / 60;

/** Walks a gait at `speed` for `seconds`, facing `yaw`, going `heading` (radians, in the world: 0 is +z). */
function walk(g: Gait, speed: number, seconds: number, heading = 0, yaw = 0, each?: (g: Gait) => void) {
  for (let t = 0; t < seconds; t += DT) {
    stepGait(g, Math.sin(heading) * speed * DT, Math.cos(heading) * speed * DT, yaw, DT);
    each?.(g);
  }
}

/** Where a leg's foot is in front of the hip (+) or behind it (-), along the way they face, from the hip and spread turns. */
const footAhead = (g: Gait, leg: number) => -LEG_LENGTH * Math.sin(legPose(g, leg).hip);
/** Where a leg's foot is from under the hip, [x, z] in their own space, with the leg turned. */
function foot(g: Gait, leg: number): [number, number] {
  const pose = legPose(g, leg);
  const x = LEG_LENGTH * Math.sin(pose.spread);
  const z = -LEG_LENGTH * Math.sin(pose.hip) * Math.cos(pose.spread);
  return [x * Math.cos(pose.turn) + z * Math.sin(pose.turn), -x * Math.sin(pose.turn) + z * Math.cos(pose.turn)];
}

test('the walk is in step with the ground: longer, quicker steps the faster you go', () => {
  const speeds = [AIM_WALK * WALK_SPEED, WALK_SPEED, SPRINT_SPEED];
  for (let i = 1; i < speeds.length; i++) {
    assert.ok(strideLength(speeds[i]!) > strideLength(speeds[i - 1]!), 'longer strides');
    assert.ok(stepRate(speeds[i]!) > stepRate(speeds[i - 1]!), 'more steps a second');
  }
  for (const speed of speeds) {
    // A stride goes as far as a planted foot sweeps back, over the share of the stride it's planted.
    assert.ok(Math.abs(strideLength(speed) * dutyAt(speed) - 2 * reachAt(speed)) < 1e-9);
    // Not a frantic shuffle or a slow-motion lope.
    assert.ok(stepRate(speed) > 4 && stepRate(speed) < 9, `${stepRate(speed)} steps a second at ${speed}`);
  }
  // Walking always has a foot down; sprinting has both feet in the air between steps.
  assert.ok(dutyAt(AIM_WALK * WALK_SPEED) > 0.5);
  assert.ok(dutyAt(SPRINT_SPEED) < 0.5);
});

// Forwards is recordings now: test/recorded.test.ts.
test("a planted foot doesn't slide stepping backwards: it goes under the hip as fast as the body goes along", () => {
  for (const speed of [AIM_WALK * WALK_SPEED, WALK_SPEED]) {
    const g = newGait();
    walk(g, speed, 2, Math.PI);
    let checked = 0;
    for (let i = 0; i < 120; i++) {
      const before = legPose(g, 0);
      const at = before.reach * reachAt(g.speed);
      walk(g, speed, DT, Math.PI);
      const after = legPose(g, 0);
      if (!before.planted || !after.planted) continue;
      const moved = after.reach * reachAt(g.speed) - at;
      assert.ok(Math.abs(moved + speed * DT) < 0.02 * speed * DT, `slid ${moved + speed * DT} at ${speed}`);
      checked++;
    }
    assert.ok(checked > 20);
  }
});

test('walking forwards, the planted foot sweeps back; walking backwards, the steps play backwards', () => {
  for (const [heading, way] of [[0, 1], [Math.PI, -1]] as const) {
    const g = newGait();
    walk(g, WALK_SPEED, 2, heading);
    assert.ok(Math.abs(g.ahead - way) < 1e-6);
    let swept = 0;
    let lifted = 0;
    for (let i = 0; i < 60; i++) {
      const before = footAhead(g, 1);
      const pose = legPose(g, 1);
      walk(g, WALK_SPEED, DT, heading);
      if (pose.planted && legPose(g, 1).planted) swept += footAhead(g, 1) - before;
      else lifted = Math.max(lifted, pose.knee);
    }
    // Planted, the foot goes the other way to the body; in the air it's lifted, with the knee bent.
    assert.ok(swept * way < -0.5, `swept ${swept}`);
    assert.ok(lifted > 0.6);
  }
  // Backwards is forwards reversed: the same pose, with the foot in front swapped for behind.
  const ahead = { ...newGait(), phase: 0.05, speed: WALK_SPEED, ahead: 1, vz: WALK_SPEED, was: WALK_SPEED };
  const back = { ...ahead, ahead: -1, vz: -WALK_SPEED };
  assert.ok(legPose(ahead, 0).planted);
  assert.ok(Math.abs(footAhead(back, 0) + footAhead(ahead, 0)) < 1e-9);
  assert.ok(Math.abs(footAhead(ahead, 0)) > 0.1);
});

test('stepping sideways turns the legs toward the way they go, and swings them that way', () => {
  // Facing +z (yaw 0) and going +x: their left.
  const g = newGait();
  walk(g, WALK_SPEED, 2, Math.PI / 2);
  assert.ok(Math.abs(g.side - 1) < 1e-6 && Math.abs(g.ahead) < 1e-6);
  assert.ok(Math.abs(g.turn - LEG_TURN) < 0.01, `turn ${g.turn}`);
  // A planted foot, in their own space, goes the opposite way to them: to their right.
  let swept = 0;
  for (let i = 0; i < 60; i++) {
    const before = foot(g, 0);
    const planted = legPose(g, 0).planted;
    walk(g, WALK_SPEED, DT, Math.PI / 2);
    if (planted && legPose(g, 0).planted) {
      const after = foot(g, 0);
      swept += after[0] - before[0];
      assert.ok(Math.abs(after[1] - before[1]) < 0.01, 'not forwards or back');
    }
  }
  assert.ok(swept < -0.5, `swept ${swept}`);
});

test("sidestepping doesn't flicker between stepping forwards and backwards", () => {
  const g = newGait();
  walk(g, WALK_SPEED, 1, Math.PI);
  assert.ok(g.back);
  // A little either side of straight sideways, the legs stay turned the same way.
  walk(g, WALK_SPEED, 1, Math.PI / 2 + 0.2);
  const turn = g.turn;
  for (const wobble of [-0.2, 0.2, -0.2, 0.2]) {
    walk(g, WALK_SPEED, 0.2, Math.PI / 2 + wobble);
    assert.ok(g.back);
    assert.ok(Math.abs(g.turn - turn) < 0.45, `turn ${g.turn} from ${turn}`);
  }
  walk(g, WALK_SPEED, 1, 0);
  assert.ok(!g.back && Math.abs(g.turn) < 0.01);
});

test('which way they go is in their own space, whichever way they face', () => {
  const g = newGait();
  // Facing +x (yaw a quarter turn) and going +x is going forwards.
  walk(g, WALK_SPEED, 1, Math.PI / 2, Math.PI / 2);
  assert.ok(Math.abs(g.ahead - 1) < 1e-6, `ahead ${g.ahead}`);
  // Facing +x and going +z is stepping to the right (-x in their own space).
  walk(g, WALK_SPEED, 1, 0, Math.PI / 2);
  assert.ok(Math.abs(g.side + 1) < 1e-3, `side ${g.side}`);
});

test('standing, walking and sprinting blend smoothly, with a settle as they stop', () => {
  const g = newGait();
  assert.equal(stepping(g), 0);
  assert.equal(bodyPose(g).size, 0);
  let last = 0;
  let jump = 0;
  walk(g, WALK_SPEED, 1, 0, 0, (g) => {
    jump = Math.max(jump, stepping(g) - last);
    last = stepping(g);
  });
  assert.equal(stepping(g), 1);
  assert.ok(jump < 0.3, `jumped ${jump}`);
  // The body bobs more sprinting, lowest as each foot plants.
  const size = bodyPose(g).size;
  walk(g, SPRINT_SPEED, 1);
  assert.ok(bodyPose(g).size > size);
  const planting = { ...g, phase: 0 };
  const between = { ...g, phase: 0.25 };
  assert.ok(bodyPose(planting).bob < bodyPose(between).bob - 0.02);
  // Stopping: a settle that eases off, then standing still.
  walk(g, 0, 0.2);
  assert.ok(settle(g) > 0.1, `settle ${settle(g)}`);
  walk(g, 0, 3);
  assert.ok(settle(g) < 0.01);
  for (const leg of [0, 1]) {
    const pose = legPose(g, leg);
    assert.ok(Math.abs(pose.hip) < 0.01 && Math.abs(pose.knee) < 0.01 && Math.abs(pose.ankle) < 0.01, JSON.stringify(pose));
  }
});

test('a teleport is not a run', () => {
  const g = newGait();
  stepGait(g, 80, 0, 0, DT);
  assert.equal(g.speed, 0);
});
