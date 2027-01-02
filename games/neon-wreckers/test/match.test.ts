import assert from 'node:assert/strict';
import { test } from 'node:test';
import { PADS } from '../src/arena.ts';
import { Match, ramDamage } from '../src/match.ts';
import { HELD } from '../src/shared.ts';
import {
  BACK_SECONDS, CREDIT_SECONDS, DONE_SECONDS, GENTLE, HEALTH, PAD_REFILL, PLAY_SECONDS, RAM_MAX, READY_SECONDS, SAFE_SECONDS, TICK_MS, TURBO_FROM,
} from '../src/tuning.ts';
import { LASER, WEAPONS } from '../src/weapons.ts';
import { playing, put, skipTo, ticks } from './help.ts';

const QUARTER = Math.PI / 2;
/** An open stretch of floor, with room to drive along +x. */
const LANE = 30;

/** Car a drives along +x into car b. */
function ram(m: Match, speed: number, other = 0, yaw = QUARTER) {
  const a = put(m.car('a')!, -4, LANE, QUARTER, speed);
  const b = put(m.car('b')!, 0.5, LANE, yaw, other);
  a.drive = b.drive = { steer: 0, gas: 0, turbo: false, drift: false };
  ticks(m, 0.4);
  return { a, b };
}

test('a whole game: a countdown, 4 minutes, then the winner', () => {
  const m = new Match(['a', 'b'], () => 0);
  const phases: Record<string, number> = {};
  while (!m.finished) {
    phases[m.phase] = (phases[m.phase] ?? 0) + TICK_MS / 1000;
    m.tick();
  }
  for (const [phase, seconds] of Object.entries({ ready: READY_SECONDS, play: PLAY_SECONDS, done: DONE_SECONDS })) {
    assert.ok(Math.abs(phases[phase]! - seconds) < 0.11, `${phase} lasted ${phases[phase]}`);
  }
});

test('nobody moves during the countdown', () => {
  const m = new Match(['a'], () => 0);
  const { x, z } = m.cars[0]!;
  m.drive('a', 1, 1, 7, 1);
  ticks(m, 2);
  assert.deepEqual([m.cars[0]!.x, m.cars[0]!.z], [x, z]);
});

test('driving into somebody hurts them much more than you', () => {
  const { a, b } = ram(playing(), 30);
  const mine = HEALTH - a.health;
  const theirs = HEALTH - b.health;
  assert.ok(theirs > 15, `they lost ${theirs}`);
  assert.ok(mine > 0 && mine < theirs * 0.25, `you lost ${mine}`);
  assert.ok(b.vx > a.vx, 'they get knocked away');
});

test('the faster you close in the more it hurts, and gentle bumps do nothing', () => {
  const lost = [6, 15, 25, 32].map((speed) => HEALTH - ram(playing(), speed).b.health);
  assert.equal(lost[0], 0);
  assert.ok(lost[1]! > 0 && lost[1]! < lost[2]! && lost[2]! < lost[3]!, String(lost));
  // Chasing somebody who's driving away at nearly your speed is a gentle bump too.
  const chase = ram(playing(), 30, 24);
  assert.equal(chase.b.health, HEALTH);
});

test('nose to nose hurts both the same', () => {
  const { a, b } = ram(playing(), 25, 25, -QUARTER);
  assert.ok(a.health < 90 && Math.abs(a.health - b.health) < 1);
});

test('turbo hits harder at the same speed, and one crash never takes everything', () => {
  const crash = { nx: 1, nz: 0, closing: 30, share: 1 };
  const plain = ramDamage(crash, false, false);
  const turbo = ramDamage(crash, true, false);
  assert.ok(turbo.b > plain.b * 1.3);
  assert.equal(turbo.a, plain.a);
  assert.deepEqual(ramDamage({ ...crash, closing: GENTLE }, true, true), { a: 0, b: 0 });
  assert.equal(ramDamage({ ...crash, closing: 200 }, true, false).b, RAM_MAX);
});

test('a really hard ram flips the car that was hit, and it comes back onto its wheels', () => {
  const m = playing();
  const a = put(m.car('a')!, -5, LANE, QUARTER, 46);
  const b = put(m.car('b')!, 0, LANE, 0);
  a.drive = { steer: 0, gas: 1, turbo: true, drift: false };
  let rolled = 0;
  ticks(m, 4, () => {
    rolled = Math.max(rolled, Math.abs(b.roll));
    if (rolled > 0.5) a.drive = { steer: 0, gas: 0, turbo: false, drift: false };
  });
  assert.ok(rolled > 2, `it rolled ${rolled}`);
  assert.ok(b.roof === 0 && Math.abs(b.roll) < 0.05);
  assert.ok(Math.abs(a.roll) < 0.05);
});

test('a wreck goes to whoever rammed, and the car comes back after 3 s away from the others', () => {
  const m = playing(['a', 'b', 'c']);
  m.car('b')!.health = 10;
  const { a, b } = ram(m, 30);
  put(m.car('c')!, 50, -25, 0);
  assert.equal(b.health, 0);
  assert.equal(a.score, 1);
  assert.deepEqual(m.wrecks.map(({ who, by, worth }) => [who, by, worth]), [['b', 'a', 1]]);
  ticks(m, BACK_SECONDS - 0.6);
  assert.ok(b.wrecked > 0);
  ticks(m, 0.7);
  assert.equal(b.wrecked, 0);
  assert.equal(b.health, HEALTH);
  assert.ok(b.turbo >= TURBO_FROM);
  for (const o of ['a', 'c']) assert.ok(Math.hypot(b.x - m.car(o)!.x, b.z - m.car(o)!.z) > 40);
});

test('a car that just came back can\'t be hurt for 2 s, or until it attacks', () => {
  const m = playing();
  const b = m.car('b')!;
  b.safe = SAFE_SECONDS;
  ram(m, 32);
  assert.equal(b.health, HEALTH);
  ticks(m, SAFE_SECONDS);
  assert.equal(b.safe, 0);
  ram(m, 32);
  assert.ok(b.health < HEALTH);
  // Ramming ends it.
  ticks(m, 0.2);
  const a = m.car('a')!;
  a.safe = SAFE_SECONDS;
  ram(m, 32);
  assert.equal(a.safe, 0);
  // So does shooting.
  a.safe = SAFE_SECONDS;
  Object.assign(a, { weapon: 'laser', uses: 3 });
  m.drive('a', 0, 0, HELD.fire, 1);
  m.tick();
  assert.equal(a.safe, 0);
});

test('wrecking yourself takes 1 off, never below 0, unless somebody hurt you in the last 8 s', () => {
  const m = playing(['a', 'b', 'c']);
  const [a, b, c] = m.cars as [typeof m.cars[0], typeof m.cars[0], typeof m.cars[0]];
  a.score = 2;
  a.health = 1;
  ram(m, 30);
  assert.ok(a.wrecked > 0, 'ramming with no health left wrecks you');
  assert.equal(a.score, 1);
  assert.equal(b.score, 0);
  assert.equal(m.wrecks.at(-1)!.by, null);
  c.health = 1;
  m.hurt(c, 5, null);
  assert.equal(c.score, 0);
  // Hurt by somebody a moment ago: they get it.
  ticks(m, BACK_SECONDS + SAFE_SECONDS + 0.2);
  m.hurt(a, 10, c);
  ticks(m, CREDIT_SECONDS - 0.2);
  m.hurt(a, 200, null);
  assert.equal(c.score, 1);
  // Too long ago: nobody does.
  m.hurt(b, 10, c);
  ticks(m, CREDIT_SECONDS + 0.2);
  m.hurt(b, 200, null);
  assert.equal(c.score, 1);
});

test('the last one to hurt a car gets the wreck', () => {
  const m = playing(['a', 'b', 'c']);
  m.hurt(m.car('a')!, 60, m.car('b')!);
  m.hurt(m.car('a')!, 60, m.car('c')!);
  assert.deepEqual(m.cars.map((c) => c.score), [0, 0, 1]);
});

test('wrecks count double in the last 30 s, and a tie for first is shared', () => {
  const m = playing(['a', 'b', 'c']);
  m.hurt(m.car('c')!, 200, m.car('a')!);
  ticks(m, BACK_SECONDS + SAFE_SECONDS + 0.2);
  m.hurt(m.car('c')!, 200, m.car('a')!);
  assert.deepEqual(m.leaders(), ['a']);
  ticks(m, BACK_SECONDS + SAFE_SECONDS + 0.2);
  skipTo(m, 29.9);
  m.hurt(m.car('c')!, 200, m.car('b')!);
  assert.equal(m.wrecks.at(-1)!.worth, 2);
  assert.deepEqual(m.leaders(), ['a', 'b']);
});

test('a pad gives its weapon to an empty-handed car, then refills', () => {
  const m = playing();
  const a = put(m.car('a')!, PADS[3]!.x, PADS[3]!.z, 0);
  m.tick();
  assert.equal(a.weapon, 'laser');
  assert.equal(a.uses, WEAPONS.laser.uses);
  assert.equal(m.view().pads[3], null);
  ticks(m, PAD_REFILL - 0.2);
  assert.equal(m.view().pads[3], null);
  ticks(m, 0.3);
  // Already holding one, so it stays on the pad.
  assert.equal(m.view().pads[3], 'laser');
  // The pad on the loop road isn't for cars driving underneath it.
  const b = put(m.car('b')!, PADS[1]!.x, PADS[1]!.z, 0);
  b.y = 0;
  m.tick();
  assert.equal(b.weapon, null);
});

test('the laser shoots straight ahead while it\'s held, until it\'s empty', () => {
  const m = playing();
  const a = put(m.car('a')!, -12, LANE, QUARTER);
  const b = put(m.car('b')!, 12, LANE, 0);
  Object.assign(a, { weapon: 'laser', uses: 5 });
  m.drive('a', 0, 0, HELD.fire, 1);
  ticks(m, 2);
  assert.equal(a.weapon, null);
  assert.equal(b.health, HEALTH - 5 * LASER.damage);
  assert.equal(a.landed, 5);
  assert.equal(b.shot, 5);
  // And it gives credit.
  Object.assign(a, { weapon: 'laser', uses: 14 });
  b.health = 5;
  ticks(m, 0.6);
  assert.equal(a.score, 1);
});

test('a quick tap fires once, and a press with nothing in hand is forgotten', () => {
  const m = playing();
  const a = put(m.car('a')!, -12, LANE, QUARTER);
  m.drive('a', 0, 0, HELD.fire, 1);
  m.drive('a', 0, 0, 0, 2);
  m.tick();
  Object.assign(a, { weapon: 'laser', uses: 5 });
  m.tick();
  assert.equal(a.uses, 5);
  m.drive('a', 0, 0, HELD.fire, 3);
  m.drive('a', 0, 0, 0, 4);
  ticks(m, 1);
  assert.equal(a.uses, 4);
});

test('lasers stop at pillars and ramps, miss a car off to the side, and climb the bowl', () => {
  const shoot = (ax: number, az: number, yaw: number, bx: number, bz: number) => {
    const m = playing();
    const a = put(m.car('a')!, ax, az, yaw);
    const b = put(m.car('b')!, bx, bz, 0);
    Object.assign(a, { weapon: 'laser', uses: 1 });
    m.drive('a', 0, 0, HELD.fire, 1);
    ticks(m, 1);
    return HEALTH - b.health;
  };
  // Through a cover pillar at (57, 16).
  assert.equal(shoot(57, 2, 0, 57, 30), 0);
  // Across the hump, which stands between them.
  assert.equal(shoot(0, 24, Math.PI, 20, -24), 0);
  // 5 units off to the side.
  assert.equal(shoot(-12, LANE, QUARTER, 5, LANE + 5), 0);
  // Somebody part way up the bowl.
  const D = Math.SQRT1_2;
  assert.ok(shoot(64 * D, -64 * D, Math.PI * 0.75, 80 * D, -80 * D) > 0);
});

test('a player who leaves is gone, with their shots, and the rest play on', () => {
  const m = playing(['a', 'b', 'c']);
  Object.assign(m.car('a')!, { weapon: 'laser', uses: 5 });
  m.drive('a', 0, 0, HELD.fire, 1);
  m.tick();
  m.leave('a');
  assert.equal(m.view().bolts.length, 0);
  assert.equal(m.view().cars.length, 2);
  m.leave('b');
  m.leave('c');
  ticks(m, 1);
  assert.deepEqual(m.leaders(), []);
});

test('eight cars start apart from each other', () => {
  const { cars } = new Match(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  for (const a of cars) for (const b of cars) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 25);
});
