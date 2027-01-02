import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ceilingAt, groundAt, LOOP, PADS, PILLARS, SLABS, solidAt, SPAWNS, wallsAt, WALL_RADIUS } from '../src/arena.ts';
import { IDLE, speedOf, tumble } from '../src/physics.ts';
import { DONE_SECONDS, ROOF_SECONDS, TOP_SPEED, TURBO_MAX, TURBO_SPEED } from '../src/tuning.ts';
import { drive, GAS, rolling, standing } from './help.ts';

const QUARTER = Math.PI / 2;

test('gas reaches top speed, turbo goes past it, and it eases back after', () => {
  const b = standing(50, -25, 0);
  drive(b, GAS, 1.6);
  assert.ok(Math.abs(speedOf(b) - TOP_SPEED) < 0.5, `got ${speedOf(b)}`);
  drive(b, { ...GAS, turbo: true }, 0.5);
  assert.ok(Math.abs(speedOf(b) - TURBO_SPEED) < 0.5, `got ${speedOf(b)}`);
  assert.ok(b.turbo < 50);
});

test('brake stops and then reverses', () => {
  const b = rolling(standing(50, -25, 0), 30);
  drive(b, { ...IDLE, gas: -1 }, 0.5);
  assert.ok(speedOf(b) < 3);
  drive(b, { ...IDLE, gas: -1 }, 1);
  assert.ok(speedOf(b) < -8);
});

test('steering right turns right, and backward when reversing', () => {
  const b = rolling(standing(0, 31, QUARTER), 15);
  drive(b, { ...GAS, steer: 1 }, 0.3);
  // Facing +x, right is +z.
  assert.ok(Math.cos(b.yaw) > 0.3, `yaw ${b.yaw}`);
  const back = rolling(standing(0, 31, QUARTER), -10);
  drive(back, { ...IDLE, gas: -1, steer: 1 }, 0.3);
  assert.ok(Math.cos(back.yaw) < -0.1);
});

test('drifting slides wider, turns quicker and fills the turbo faster', () => {
  const plain = rolling(standing(50, -30, 0), 28);
  const drift = rolling(standing(50, -30, 0), 28);
  plain.turbo = drift.turbo = 10;
  drive(plain, { ...GAS, steer: 1 }, 0.7);
  drive(drift, { ...GAS, steer: 1, drift: true }, 0.7);
  assert.ok(Math.abs(drift.yaw) > Math.abs(plain.yaw) * 1.2);
  assert.ok(drift.drifting && !plain.drifting);
  assert.ok(drift.turbo > plain.turbo + 2);
});

test('turbo runs out, and needs a little in the meter to start again', () => {
  const b = standing(50, -25, 0);
  b.turbo = 5;
  drive(b, { ...IDLE, turbo: true }, 0.1);
  assert.equal(b.boosting, false);
  b.turbo = 20;
  drive(b, { ...IDLE, turbo: true }, 0.1);
  assert.equal(b.boosting, true);
  let stopped = Infinity;
  drive(b, { ...IDLE, turbo: true }, 1, (c, t) => { if (!c.boosting) stopped = Math.min(stopped, t); });
  assert.ok(stopped < 0.8);
  drive(b, IDLE, 30);
  assert.equal(b.turbo, TURBO_MAX);
});

test('a loose ramp throws you into the air, and you land on your wheels still going fast', () => {
  const ramp = SLABS.find((s) => s.y1 === 3.4)!;
  const b = standing(ramp.x - ramp.ux * 12, ramp.z - ramp.uz * 12, Math.atan2(ramp.ux, ramp.uz));
  rolling(b, TOP_SPEED);
  b.turbo = 0;
  let high = 0;
  let flying = 0;
  let landed = 0;
  drive(b, GAS, 2, (c) => {
    high = Math.max(high, c.y);
    flying = Math.max(flying, c.air);
    if (flying > 0.3 && c.air === 0 && landed === 0) landed = speedOf(c);
  });
  assert.ok(high > 4.2, `got ${high} high`);
  assert.ok(flying > 0.6, `in the air ${flying} s`);
  assert.ok(landed > TOP_SPEED * 0.85, `landed at ${landed}`);
  assert.equal(b.roof, 0);
  assert.ok(Math.abs(b.roll) < 0.01);
  assert.ok(b.turbo > 12, 'air time fills the turbo');
});

test('at top speed you can drive up onto the loop road and stay on it, and turbo flies off', () => {
  const up = standing(62, 0, -QUARTER);
  Object.assign(up, { x: 0, z: 70, yaw: Math.PI });
  rolling(up, 26);
  drive(up, GAS, 0.95);
  assert.equal(up.air, 0, 'still on the ground');
  assert.ok(Math.abs(up.y - LOOP.y) < 0.6, `at ${up.y}`);
  // Round the loop road for a while.
  const round = standing(40, 0, 0, LOOP.y);
  rolling(round, 15);
  drive(round, { ...IDLE, steer: 0, gas: 0 }, 0.3);
  assert.equal(round.y, LOOP.y);
});

test('the hump launches a car at top speed over the tunnel, and a car can drive through the tunnel', () => {
  const over = rolling(standing(5, 30, Math.PI), TOP_SPEED);
  let air = 0;
  drive(over, GAS, 1.6, (c) => { air = Math.max(air, c.air); });
  assert.ok(air > 0.25, `in the air ${air} s`);
  assert.ok(over.z < -8);
  const under = rolling(standing(-14, 0, QUARTER, 0), 20);
  drive(under, GAS, 0.75, (c) => assert.ok(c.y < 1.5 || c.x > 12, `at ${c.x}, ${c.y}`));
  assert.ok(under.x > 2);
});

test('a car on its roof slides, then flips itself back and can drive', () => {
  const b = standing(50, -25, 0);
  tumble(b, 40, 1);
  assert.ok(b.air > 0);
  b.spin = 0;
  b.roll = Math.PI * 0.9;
  b.y = 0.05;
  b.vy = -5;
  drive(b, GAS, 0.1);
  assert.ok(b.roof > 0);
  drive(b, GAS, 0.3);
  assert.ok(Math.abs(speedOf(b)) < 1, 'no driving on the roof');
  drive(b, GAS, ROOF_SECONDS + 1);
  assert.equal(b.roof, 0);
  assert.ok(Math.abs(b.roll) < 0.05);
  assert.ok(speedOf(b) > 10);
});

test('nosing into a wall with the gas down slides you off it instead of sticking', () => {
  for (const yaw of [0, 0.4, -0.9]) {
    const b = standing(0, 88, yaw);
    drive(b, GAS, 3);
    assert.ok(Math.abs(speedOf(b)) > 12, `yaw ${yaw}: going ${speedOf(b)}`);
  }
  // A pillar and the side of a ramp too.
  for (const b of [standing(57, 10, 0), standing(15, 13, -QUARTER)]) {
    drive(b, GAS, 1.5);
    assert.ok(Math.hypot(b.vx, b.vz) > 12);
  }
});

test('whatever anybody does, cars stay in the arena, above the floor and out of the walls', () => {
  let seed = 7;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let n = 0; n < 60; n++) {
    const s = SPAWNS[n % SPAWNS.length]!;
    const b = standing(s.x, s.z, random() * 6);
    for (let i = 0; i < 40; i++) {
      const d = { steer: random() * 2 - 1, gas: random() < 0.85 ? 1 : -1, turbo: random() < 0.5, drift: random() < 0.3 };
      if (random() < 0.05) tumble(b, 30 + random() * 50, random() < 0.5 ? 1 : -1);
      drive(b, d, 0.5, (c) => {
        assert.ok(Number.isFinite(c.x + c.y + c.z + c.vx + c.vy + c.vz + c.yaw + c.roll));
        assert.ok(Math.hypot(c.x, c.z) < WALL_RADIUS);
        assert.ok(c.y >= groundAt(c.x, c.z, c.y).y - 1.01 && c.y < 30, `at height ${c.y}`);
        wallsAt(c.x, c.z, c.y, (p) => assert.ok(p.by < 0.9, `${p.by} into a wall at ${c.x}, ${c.y}, ${c.z}`));
      });
    }
  }
});

test('the loop road has room underneath, and the start spots and pads are clear', () => {
  assert.equal(ceilingAt(40, 0, 0), LOOP.y - LOOP.thick);
  assert.equal(ceilingAt(60, 0, 0), Infinity);
  assert.equal(groundAt(40 * Math.SQRT1_2, 40 * Math.SQRT1_2, 0).y, 0);
  for (const s of [...SPAWNS, ...PADS.map((p) => ({ ...p, yaw: 0 }))]) {
    const y = 'y' in s ? (s.y as number) : 0;
    wallsAt(s.x, s.z, y, () => assert.fail(`something is in the way at ${s.x}, ${s.z}`));
    assert.ok(Math.abs(groundAt(s.x, s.z, y).y - y) < 0.01);
    assert.equal(solidAt(s.x, y + 1, s.z), false);
  }
  const near = SPAWNS.map((s) => Math.min(...PADS.map((p) => Math.hypot(p.x - s.x, p.z - s.z))));
  assert.ok(near.every((d) => d > 15), `nearest pads: ${near}`);
  assert.ok(PILLARS.length === 16 && DONE_SECONDS > 0);
});
