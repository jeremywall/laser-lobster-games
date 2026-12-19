import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Hole } from '../src/holes.ts';
import {
  bonkBalls, floorAt, GRIP, newBall, rollDistance, simulate, SLOPE_PULL, speedAfter, speedFor, STEP, stepBall,
} from '../src/physics.ts';
import type { Ball } from '../src/physics.ts';

/** A plain flat box, 20 wide and 60 long, with walls round it. */
function box(more: Partial<Hole> = {}): Hole {
  return {
    name: 'Test', par: 2, scene: 'beach', tee: { x: 0, z: 0, yaw: 0 }, cup: { x: 0, z: 1000 },
    pads: [{ x0: -10, z0: -5, x1: 10, z1: 55, y: 0 }],
    walls: [{ pts: [[-10, -5], [10, -5], [10, 55], [-10, 55]], closed: true }],
    hazards: [], movers: [], boxes: [], path: [{ x: 0, z: 0 }, { x: 0, z: 50 }],
    ...more,
  };
}

function run(ball: Ball, hole: Hole, seconds: number, events: string[] = []) {
  for (let t = 0; t < seconds; t += STEP) stepBall(ball, hole, t, STEP, (kind) => events.push(kind));
}

test('a putt rolls to a stop about as far as rollDistance says', () => {
  const hole = box();
  const ball = newBall(0, 0, 0);
  ball.vz = 12;
  ball.still = false;
  run(ball, hole, 10);
  assert.equal(ball.still, true);
  assert.ok(Math.abs(ball.z - rollDistance(12)) < 0.3, `stopped at ${ball.z}, expected about ${rollDistance(12)}`);
  assert.equal(ball.x, 0);
});

test('speedFor and speedAfter agree', () => {
  const v = speedFor(15, 3);
  assert.ok(Math.abs(speedAfter(v, 15) - 3) < 0.05);
  assert.ok(rollDistance(24) > 30, 'a full putt goes a good way');
});

test('a ball bounces off a wall and loses some speed', () => {
  const hole = box();
  const ball = newBall(8, 0, 10);
  ball.vx = 10;
  ball.still = false;
  const events: string[] = [];
  run(ball, hole, 0.4, events);
  assert.ok(ball.vx < 0, 'heading back');
  assert.ok(Math.abs(ball.vx) < 10 * 0.8);
  assert.ok(ball.x < 10 - ball.r + 1e-3, 'stays inside');
  assert.ok(events.includes('wall'));
});

test('two equal balls bonk: the moving one stops and the other carries on, sharing the momentum', () => {
  const hole = box();
  const a = newBall(0, 0, 0);
  const b = newBall(0, 0, 0.43);
  a.vz = 10;
  a.still = false;
  const hits: [number, number][] = [];
  bonkBalls([a, b], hole, (x, y) => hits.push([x, y]));
  assert.deepEqual(hits, [[0, 1]], 'the faster ball gets the bonk');
  assert.ok(Math.abs(a.vz + b.vz - 10) < 1e-9, 'momentum is kept');
  assert.ok(b.vz > 9 && a.vz < 1);
});

test('a Big Ball bonks harder and barely slows', () => {
  const hole = box();
  const a = newBall(0, 0, 0);
  const b = newBall(0, 0, 0.6);
  a.power = 'big';
  a.r = 0.44;
  a.vz = 10;
  bonkBalls([a, b], hole, () => {});
  assert.ok(b.vz > 14, `knocked away at ${b.vz}`);
  assert.ok(a.vz > 5);
});

test('ghost balls pass through each other', () => {
  const hole = box();
  const a = newBall(0, 0, 0);
  const b = newBall(0, 0, 0.3);
  a.power = 'ghost';
  a.vz = 10;
  bonkBalls([a, b], hole, () => assert.fail('no bonk'));
  assert.equal(b.vz, 0);
});

test('a ball rolls down a steep slope, and rests on a gentle one', () => {
  const steep = box({ pads: [{ x0: -10, z0: -5, x1: 10, z1: 55, y: 10, sz: -(GRIP / SLOPE_PULL) * 2 }] });
  const ball = newBall(0, floorAt(steep, 0, 10, 0)!, 10);
  ball.still = false;
  run(ball, steep, 3);
  assert.ok(ball.z > 12, `rolled downhill to ${ball.z}`);
  assert.equal(ball.still, false);

  const gentle = box({ pads: [{ x0: -10, z0: -5, x1: 10, z1: 55, y: 10, sz: -(GRIP / SLOPE_PULL) * 0.5 }] });
  const resting = newBall(0, floorAt(gentle, 0, 10, 0)!, 10);
  run(resting, gentle, 2);
  assert.equal(resting.still, true);
  assert.equal(resting.z, 10);
});

test('a putt uphill comes up short of the same putt on the flat', () => {
  const flat = simulate(box(), { x: 0, y: 0, z: 0 }, 0, 14, 0);
  const hill = box({ pads: [{ x0: -10, z0: -5, x1: 10, z1: 55, y: 0, sz: 0.1 }] });
  const up = simulate(hill, { x: 0, y: floorAt(hill, 0, 0, 0)!, z: 0 }, 0, 14, 0);
  assert.ok(up.ball.z < flat.ball.z - 2);
});

test('the cup catches a slow ball, but a fast one skips over', () => {
  const hole = box({ cup: { x: 0, z: 10 } });
  const slow = simulate(hole, { x: 0, y: 0, z: 0 }, 0, speedFor(10, 2), 0);
  assert.equal(slow.ball.mode, 'in');
  const fast = simulate(hole, { x: 0, y: 0, z: 0 }, 0, 24, 0);
  assert.notEqual(fast.ball.mode, 'in');
});

test('rolling off the edge falls into the void', () => {
  const hole = box({ walls: [] });
  const shot = simulate(hole, { x: 0, y: 0, z: 40 }, 0, 20, 0);
  assert.equal(shot.splashed, true);
  assert.equal(shot.ball.splash, 'void');
});

test('a Sticky ball stops dead on its first bounce', () => {
  const hole = box();
  const ball = newBall(8, 0, 10);
  ball.power = 'sticky';
  ball.vx = 10;
  ball.vz = 3;
  ball.still = false;
  run(ball, hole, 0.5);
  assert.equal(ball.still, true);
  assert.ok(ball.x > 9.5);
});

test('a Magnet ball is pulled into the cup from a near miss', () => {
  const hole = box({ cup: { x: 1.2, z: 10 } });
  const plain = simulate(hole, { x: 0, y: 0, z: 0 }, 0, speedFor(10, 0.5), 0);
  assert.notEqual(plain.ball.mode, 'in');
  const magnet = simulate(hole, { x: 0, y: 0, z: 0 }, 0, speedFor(10, 0.5), 0, 12, 'magnet');
  assert.equal(magnet.ball.mode, 'in');
});
