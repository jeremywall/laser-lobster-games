import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bodyPose, LEG_TURN, newGait, settle, shortness, SIDE_SHORT, stepGait, stepping, TURN_MOST, TURN_NEAR, waysOf } from '../src/gait.ts';
import type { Gait } from '../src/gait.ts';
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

test('the four ways of going always add up to one, and each is all there is going straight that way', () => {
  for (const [heading, name] of [[0, 'ahead'], [Math.PI, 'back'], [Math.PI / 2, 'left'], [-Math.PI / 2, 'right']] as const) {
    const g = newGait();
    walk(g, WALK_SPEED, 2, heading);
    assert.ok(Math.abs(g.turn) < 0.01, `the legs face the way they do going ${name}`);
    assert.ok(waysOf(g)[name] > 0.999, name);
  }
  for (let heading = -3.1; heading < 3.2; heading += 0.1) {
    const g = newGait();
    walk(g, WALK_SPEED, 1, heading);
    const { ahead, back, left, right } = waysOf(g);
    assert.ok([ahead, back, left, right].every((w) => w >= 0) && Math.abs(ahead + back + left + right - 1) < 1e-9);
    assert.ok(Math.abs(g.turn) <= LEG_TURN + 1e-9);
    assert.ok(shortness(g) >= 0 && shortness(g) <= SIDE_SHORT);
  }
});

test("going a little either side of straight sideways doesn't flicker between ways of stepping", () => {
  for (const side of [1, -1]) {
    const g = newGait();
    walk(g, WALK_SPEED, 1, (side * Math.PI) / 2);
    let [most, turn, was] = [0, g.turn, waysOf(g)];
    for (let i = 0; i < 40; i++) {
      walk(g, WALK_SPEED, 0.05, side * (Math.PI / 2 + (i % 2 ? 0.2 : -0.2)), 0, () => {
        const now = waysOf(g);
        most = Math.max(most, Math.abs(g.turn - turn), ...(['ahead', 'back', 'left', 'right'] as const).map((w) => Math.abs(now[w] - was[w])));
        assert.ok(Math.abs(g.turn) < 0.1 && now[side > 0 ? 'left' : 'right'] > 0.95, `turn ${g.turn}`);
        [turn, was] = [g.turn, now];
      });
    }
    assert.ok(most < 0.05, `changed by ${most} in a frame`);
  }
});

test('turning on the spot, the feet stay put and then step round one at a time', () => {
  for (const [rate, seconds] of [[0.8, 1.5], [3, 1], [-5, 0.6], [9, 1]] as const) {
    const g = newGait();
    let yaw = 0;
    walk(g, 0, 0.1);
    let steps = 0;
    for (let t = 0; t < seconds + 1.5; t += DT) {
      const [before, foot] = [[...g.feet], g.round.foot];
      const by = t < seconds ? rate * DT : 0;
      stepGait(g, 0, 0, yaw += by, DT);
      if (foot < 0 && g.round.foot >= 0) steps++;
      for (const side of [0, 1] as const) {
        assert.ok(Math.abs(g.feet[side]) <= TURN_MOST + 1e-9);
        // A foot that isn't the one stepping stays where it is on the ground, unless they spin too fast for it.
        if (side !== foot && side !== g.round.foot && Math.abs(g.feet[side]) < TURN_MOST) assert.ok(Math.abs(g.feet[side] - (before[side]! - by)) < 1e-9, `slid at ${rate}`);
      }
    }
    assert.ok(steps >= 2, `${steps} steps at ${rate}`);
    assert.ok(g.round.foot === -1 && Math.max(...g.feet.map(Math.abs)) <= TURN_NEAR, `both feet are round: ${g.feet}`);
  }
  // Setting off, they go with the run.
  const g = newGait();
  walk(g, 0, 0.1);
  walk(g, 0, 0.1, 0, 0.5);
  walk(g, WALK_SPEED, 1, 0.5, 0.5);
  assert.deepEqual(g.feet.map(Math.abs), [0, 0]);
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
});

test('a teleport is not a run', () => {
  const g = newGait();
  stepGait(g, 80, 0, 0, DT);
  assert.equal(g.speed, 0);
});
