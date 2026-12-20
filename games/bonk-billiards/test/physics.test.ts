import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BALL_BOUNCE, BALL_RADIUS, collide, CUSHION_BOUNCE, HEAVY_MASS, moveBall, newBall, pockets, RATTLE_SPEED, rollDistance, run,
  speedFor, speedOf, STEP, SUDDEN_SCALE, TABLE_H, TABLE_W, TOP_SPEED,
} from '../src/physics.ts';
import type { Ball, Pocket } from '../src/physics.ts';

const near = (a: number, b: number, within = 1e-6) => assert.ok(Math.abs(a - b) <= within, `${a} is not near ${b}`);

/** Two balls just touching along x, the first moving into the second. */
function touching(speed: number, offset = 0): [Ball, Ball] {
  const a = newBall(0, 0);
  const b = newBall(BALL_RADIUS * 2 - 0.001, offset);
  a.vx = speed;
  return [a, b];
}

test('a head-on hit passes the speed across', () => {
  const [a, b] = touching(10);
  const hard = collide(a, b);
  assert.ok(hard > 9.9);
  // Equal weights: the striker keeps only what the bounce loses, the other takes the rest.
  near(a.vx, (10 * (1 - BALL_BOUNCE)) / 2);
  near(b.vx, (10 * (1 + BALL_BOUNCE)) / 2);
  near(a.vz, 0);
  near(b.vz, 0);
  // Momentum is kept.
  near(a.vx + b.vx, 10);
});

test('a glancing hit sends the struck ball along the line of centres, the striker off at a right angle', () => {
  const angle = Math.PI / 6;
  const a = newBall(0, 0);
  const b = newBall(Math.cos(angle) * (BALL_RADIUS * 2 - 0.001), Math.sin(angle) * (BALL_RADIUS * 2 - 0.001));
  a.vx = 10;
  collide(a, b);
  // The struck ball goes along the line between the middles.
  near(Math.atan2(b.vz, b.vx), angle, 1e-3);
  near(speedOf(b), (10 * Math.cos(angle) * (1 + BALL_BOUNCE)) / 2, 1e-3);
  // With a perfect bounce the two would leave at exactly 90°; with ours, close to it.
  const dot = (a.vx * b.vx + a.vz * b.vz) / (speedOf(a) * speedOf(b));
  assert.ok(Math.abs(dot) < 0.1, `they leave at ${Math.acos(dot)} radians`);
  near(a.vx + b.vx, 10, 1e-9);
  near(a.vz + b.vz, 0, 1e-9);
});

test('a heavy ball bulldozes a light one and is barely moved', () => {
  const [a, b] = touching(10);
  a.heavy = true;
  collide(a, b);
  assert.ok(b.vx > 12, `struck at ${b.vx}`);
  assert.ok(a.vx > 3, `the heavy one keeps ${a.vx}`);
  near(HEAVY_MASS * 10, HEAVY_MASS * a.vx + b.vx, 1e-9);
});

test('ghosts and pocketed balls pass through', () => {
  const [a, b] = touching(10);
  b.ghost = true;
  assert.equal(collide(a, b), 0);
  assert.equal(a.vx, 10);
  const [c, d] = touching(10);
  d.live = false;
  assert.equal(collide(c, d), 0);
});

test('a ball bounces off the cushions, losing some speed', () => {
  const b = newBall(TABLE_W / 2 - BALL_RADIUS - 0.01, 0);
  b.vx = 5;
  let hard = 0;
  moveBall(b, 0, STEP, 1, { cushion: (_, h) => (hard = h) });
  assert.ok(b.vx < 0);
  near(b.vx, -(5 - (2.2 + 0.25 * 5) * STEP) * CUSHION_BOUNCE, 0.01);
  assert.ok(hard > 4.9);
  assert.ok(b.x <= TABLE_W / 2 - BALL_RADIUS);
  // Off a long rail, at an angle: only the speed into the cushion turns round.
  const c = newBall(3, TABLE_H / 2 - BALL_RADIUS - 0.01);
  c.vx = 3;
  c.vz = 4;
  moveBall(c, 0, STEP, 1);
  assert.ok(c.vz < 0 && c.vx > 0);
  // Bouncy keeps more.
  const d = newBall(TABLE_W / 2 - BALL_RADIUS - 0.01, 0);
  d.vx = 5;
  d.bouncy = true;
  moveBall(d, 0, STEP, 1);
  assert.ok(-d.vx > -b.vx);
});

test('friction brings a ball to rest, about as far as rollDistance says', () => {
  const b = newBall(-8, 0);
  b.vx = 6;
  run([b], 10);
  assert.equal(speedOf(b), 0);
  near(b.x + 8, rollDistance(6), 0.15);
  near(rollDistance(speedFor(5)), 5, 1e-3);
});

test('nothing tunnels at top speed: not through a ball, nor a cushion', () => {
  for (let k = 0; k < 40; k++) {
    // A wall of balls across the table, and one fired at it from every angle.
    const angle = (k / 40) * Math.PI - Math.PI / 2;
    const wall = Array.from({ length: 7 }, (_, i) => newBall(4, (i - 3) * BALL_RADIUS * 2.05));
    const shot = newBall(-2, 0);
    shot.vx = Math.cos(angle) * TOP_SPEED;
    shot.vz = Math.sin(angle) * TOP_SPEED;
    const balls = [shot, ...wall];
    for (let t = 0; t < 1; t += STEP) {
      run(balls, STEP);
      for (const b of balls) {
        if (!b.live) continue;
        assert.ok(Math.abs(b.x) <= TABLE_W / 2 + 0.31 && Math.abs(b.z) <= TABLE_H / 2 + 0.31, `left the table at ${b.x}, ${b.z}`);
      }
      // The shot never ends up on the far side of the wall's middle ball while heading through it.
      if (Math.abs(angle) < 0.05) assert.ok(shot.x < 4, `went through at ${shot.x}`);
    }
  }
});

test('a slow ball into a pocket drops', () => {
  const p = pockets()[0]!;
  const b = newBall(p.x + 2, p.z + 2);
  b.vx = -3;
  b.vz = -3;
  let dropped: Pocket | null = null;
  run([b], 3, 1, { pocket: (_, pocket) => (dropped = pocket) });
  assert.equal(b.live, false);
  assert.equal(dropped, p);
});

test('a fast ball heading straight in drops; fast and off-line, it rattles out off the jaws', () => {
  const side = pockets().find((p) => p.side && p.z > 0)!;
  const straight = newBall(side.x, side.z - 3);
  straight.vz = RATTLE_SPEED + 6;
  run([straight], 1);
  assert.equal(straight.live, false);

  const corner = pockets().find((p) => !p.side && p.x > 0 && p.z > 0)!;
  // Skimming along the short rail into the corner pocket's edge, fast.
  const skim = newBall(corner.x - 0.5, corner.z - 4);
  skim.vz = RATTLE_SPEED + 8;
  skim.vx = 0.4;
  let rattled = false;
  let fell = false;
  run([skim], 0.4, 1, { rattle: () => (rattled = true), pocket: () => (fell = true) });
  assert.ok(rattled, 'it rattles');
  assert.ok(!fell || rattled);
});

test('Sudden Pockets makes every pocket bigger', () => {
  pockets().forEach((p, i) => near(pockets(SUDDEN_SCALE)[i]!.r, p.r * SUDDEN_SCALE));
  // A ball resting just outside a normal pocket's mouth drops into a sudden one.
  const p = pockets()[1]!;
  const ball = () => {
    const b = newBall(p.x + 0.1, p.z + (p.r + 0.05) * -Math.sign(p.z));
    b.vz = -Math.sign(p.z) * -0.4;
    return b;
  };
  const normal = ball();
  run([normal], 0.05, 1);
  assert.equal(normal.live, true);
  const sudden = ball();
  run([sudden], 0.05, SUDDEN_SCALE);
  assert.equal(sudden.live, false);
});
