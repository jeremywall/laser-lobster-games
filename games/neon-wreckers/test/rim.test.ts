import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bowlAt, bowlSlope, FLAT_RADIUS, RIM_HEIGHT, RIM_RADIUS, solidAt } from '../src/arena.ts';
import { Chase } from '../src/camera.ts';
import { edgeSpot, outOfView } from '../src/finder.ts';
import { angleTo, collide, flatSpeed, IDLE, stepCar, tumble } from '../src/physics.ts';
import type { Body, Drive } from '../src/physics.ts';
import { GENTLE, HEALTH, RIM_OVER, STEP_S, TOP_SPEED, TURBO_SPEED } from '../src/tuning.ts';
import { boltHits, newBolt, stepBolt } from '../src/weapons.ts';
import { drive, GAS, playing, put, rolling, standing, ticks } from './help.ts';

const fast = (b: Body) => Math.hypot(b.vx, b.vy, b.vz);
const from = (b: Body) => Math.hypot(b.x, b.z);
/** A car on the flat near the slope, heading out. `off` is how far from straight out, in radians. */
function heading(off: number, speed: number, at = FLAT_RADIUS - 6): Body {
  const b = rolling(standing(0, at, off), speed);
  b.vy = b.vz * bowlSlope(at);
  return b;
}

/** Drives until it's been up and is back on the slope, checking all the way that nothing stops it or takes it out of the arena. */
function upAndBack(b: Body, d: Drive, seconds = 9) {
  let high = -Infinity;
  let left = 0;
  let landed = 0;
  let nose = 0;
  let was = fast(b);
  let air = 0;
  let turbo = 0;
  for (let t = 0; t < seconds && landed === 0; t += STEP_S) {
    const before = b.turbo;
    stepCar(b, d, STEP_S);
    const [r, now] = [from(b), fast(b)];
    const say = `at ${b.x.toFixed(1)}, ${b.y.toFixed(1)}, ${b.z.toFixed(1)}, going ${now.toFixed(1)}`;
    assert.ok(Number.isFinite(b.x + b.y + b.z + now + b.yaw), say);
    assert.ok(r <= RIM_RADIUS + RIM_OVER + 0.01, `left the arena ${say}`);
    assert.ok(r < RIM_RADIUS || b.y > RIM_HEIGHT - 0.2, `inside the rim ${say}`);
    // Gravity and the engine take about 1 in a step; a hit would take much more.
    if (r > FLAT_RADIUS) assert.ok(was - now < 1.6, `lost ${was - now} at once ${say}`);
    assert.ok(b.roof === 0 && Math.abs(b.roll) < 0.01, `not on its wheels ${say}`);
    if (b.air > 0 && left === 0) left = was;
    if (b.air > 0 && air > 0) turbo += b.turbo - before;
    if (b.air === 0 && air > 0.1) {
      landed = now;
      const [vx, vz] = flatSpeed(b);
      nose = Math.abs(angleTo(b.yaw, Math.atan2(vx, vz)));
      assert.ok(r < RIM_RADIUS, `landed on the rim ${say}`);
    }
    high = Math.max(high, b.y - RIM_HEIGHT);
    was = now;
    air = b.air;
  }
  return { high, left, landed, nose, turbo };
}

test('at any speed and angle, cars stay in, never stop dead, and come down nose first on their wheels', () => {
  let flew = 0;
  for (const turbo of [false, true]) {
    for (let speed = 6; speed <= TURBO_SPEED; speed += 5) {
      for (let off = -1.5; off <= 1.5; off += 0.15) {
        for (const at of [FLAT_RADIUS - 6, FLAT_RADIUS + 20]) {
          const b = heading(off, speed, at);
          const { high, left, landed, nose } = upAndBack(b, { ...GAS, turbo });
          if (landed === 0 || high < 0.5) continue;
          flew++;
          const say = `${speed} at ${off.toFixed(2)}, turbo ${turbo}`;
          assert.ok(landed > left * 0.8, `${say}: left at ${left}, landed at ${landed}`);
          assert.ok(nose < 0.3, `${say}: its nose was ${nose} off`);
          // And back down into the arena, or on round the slope.
          drive(b, GAS, 1);
          assert.ok(fast(b) > 15 && b.roof === 0, `${say}: ${fast(b)} after`);
        }
      }
    }
  }
  assert.ok(flew > 250, `${flew} flew`);
});

test('top speed gets a little over the rim, turbo well over it, and slower cars roll back down', () => {
  const top = upAndBack(heading(0, TOP_SPEED), { ...GAS });
  const turbo = upAndBack(heading(0, TOP_SPEED, FLAT_RADIUS - 20), { ...GAS, turbo: true });
  assert.ok(top.high > 2 && top.high < 9, `top speed: ${top.high} over`);
  assert.ok(turbo.high > 15 && turbo.high < 30, `turbo: ${turbo.high} over`);
  assert.ok(turbo.turbo > 25, `and it filled ${turbo.turbo}`);
  // Letting go, and braking, and setting off half way up.
  for (const [b, d] of [[heading(0, 20), IDLE], [heading(0.3, 30), IDLE], [heading(0, 0, FLAT_RADIUS + 20), GAS]] as const) {
    let high = 0;
    drive(b, d, 9, (c) => { high = Math.max(high, c.y); assert.equal(c.air, 0); });
    assert.ok(high < RIM_HEIGHT - 1, `got to ${high}`);
  }
  // With the gas down it never sits there: the nose comes round and it drives back in.
  for (const off of [0, 0.2, -0.5]) {
    const b = heading(off, 2, FLAT_RADIUS + 20);
    let back = false;
    drive(b, GAS, 8, (c) => { back ||= from(c) < FLAT_RADIUS; });
    assert.ok(back, `stayed up at ${from(b)}`);
  }
});

test('going up at an angle carves round the rim and comes down further round', () => {
  const b = heading(0.8, TOP_SPEED);
  const start = Math.atan2(b.x, b.z);
  const { high, landed } = upAndBack(b, { ...GAS, turbo: true });
  assert.ok(high > 5 && landed > 0);
  const round = Math.abs(angleTo(start, Math.atan2(b.x, b.z))) * RIM_RADIUS;
  assert.ok(round > 50, `${round} further round`);
});

test('a car flying at the rim keeps its speed up and sideways, and however it\'s thrown it stays in', () => {
  const b = Object.assign(standing(0, 140, 0, 32), { vx: 20, vy: 10, vz: 46, air: 0.5 });
  let out = 46;
  drive(b, IDLE, 0.7, (c) => {
    const r = from(c);
    const now = (c.vx * c.x + c.vz * c.z) / r;
    assert.ok(out - now < 1.7, `lost ${out - now} outward in a step`);
    out = now;
  });
  assert.ok(Math.abs(b.vy - (10 - 30 * 0.7)) < 1, `going up at ${b.vy}`);
  assert.ok(Math.hypot(b.vx, b.vz) > 19);
  for (let i = 0; i < 400; i++) {
    const a = i * 2.4;
    const c = Object.assign(standing(0, 120 + (i % 64), a, (i * 7) % 60), { vx: Math.sin(a * 3) * (i % 130), vz: (i * 13) % 140, vy: (i % 50) - 10, air: 0.1 });
    if (i % 3 === 0) tumble(c, 60, i % 2 ? 1 : -1);
    drive(c, { ...GAS, turbo: i % 2 === 0 }, 4, (q) => {
      assert.ok(from(q) <= RIM_RADIUS + RIM_OVER + 0.01, `${i}: ${from(q)}`);
      assert.ok(Number.isFinite(q.y + q.vy) && q.y > -0.01, `${i}: at height ${q.y}`);
    });
  }
});

test('flying off the rim costs no health', () => {
  const m = playing();
  const a = put(m.car('a')!, 0, 130, 0, TURBO_SPEED);
  put(m.car('b')!, 60, -60, 0);
  m.drive('a', 0, 1, 1, 1);
  let high = 0;
  ticks(m, 12, () => { high = Math.max(high, a.y); });
  assert.ok(high > RIM_HEIGHT + 10);
  assert.equal(a.health, HEALTH);
  assert.equal(a.crashes, 0);
});

test('cars ram each other on the slope and over the rim, one above the other too', () => {
  // Side by side on the steep part, one driving into the other.
  const at = RIM_RADIUS - 3;
  const a = Object.assign(standing(-1.6, at, Math.PI / 2), { vx: 30 });
  const b = standing(1.6, at, 0);
  const side = collide(a, b)!;
  assert.ok(side.closing > 25 && b.vx > 15 && a.vx < 15);
  // One coming down on another going up, in the air.
  const up = Object.assign(standing(0, RIM_RADIUS - 0.5, 0, 30), { vy: 20, air: 0.5 });
  const down = Object.assign(standing(0, RIM_RADIUS - 0.5, Math.PI, 33), { vy: -25, air: 0.5 });
  const crash = collide(up, down)!;
  assert.ok(crash.closing > 40 && crash.closing > GENTLE, `closed at ${crash.closing}`);
  assert.ok(up.vy < 0 && down.vy > 0);
  assert.ok(down.y - up.y > 3.2);
  // Far enough apart along the slope, they miss.
  assert.equal(collide(standing(0, RIM_RADIUS - 0.5, 0, 30), standing(0, RIM_RADIUS - 0.5, 0, 36)), null);
  // A car right at the edge that's pushed outward stays on the slope.
  const edge = standing(0.5, RIM_RADIUS - 0.01, 0);
  collide(standing(0.5, RIM_RADIUS - 0.8, 0), edge);
  assert.ok(from(edge) < RIM_RADIUS + 0.01 && edge.y > RIM_HEIGHT - 1, `at ${from(edge)}, ${edge.y}`);
  // In a match, the one that's hit is hurt.
  const m = playing();
  const [c, d] = [m.car('a')!, m.car('b')!];
  put(c, -6, at, Math.PI / 2, 32);
  put(d, 0, at, 0);
  ticks(m, 0.4);
  assert.ok(d.health < HEALTH - 10 && d.health < c.health);
});

test('lasers follow the bowl up and fly off over the rim, and hit cars in the air there', () => {
  const shooter = standing(0, 150, 0);
  const shot = newBolt(1, 'a', shooter);
  const target = { x: 0, y: RIM_HEIGHT + 12, z: RIM_RADIUS - 0.3 };
  let hit = false;
  let high = 0;
  for (let alive = true; alive;) {
    const { x, y, z } = shot;
    alive = stepBolt(shot, STEP_S);
    hit ||= boltHits(shot, x, y, z, target);
    high = Math.max(high, shot.y);
  }
  assert.ok(hit, 'it hit the car over the rim');
  assert.ok(high > RIM_HEIGHT + 30, `it got to ${high}`);
  // Straight across over the rim, nothing's in the way.
  const level = newBolt(2, 'a', { ...standing(0, 120, 0, RIM_HEIGHT + 5), air: 1 });
  while (stepBolt(level, STEP_S));
  assert.ok(level.life <= 0 && Math.hypot(level.x, level.z) > RIM_RADIUS + 10);
});

test('the camera keeps the car and the arena in view over the rim, and stays inside it', () => {
  for (const off of [0, 0.4, -0.9]) {
    for (const turbo of [false, true]) {
      const b = heading(off, TOP_SPEED, FLAT_RADIUS - 20);
      const eye = new Chase();
      const [dt, tall] = [1 / 60, 34];
      drive(b, { ...GAS, turbo }, 6, (c, t) => {
        eye.follow(c, dt);
        if (from(c) < FLAT_RADIUS) return;
        const say = `${off} ${turbo} at ${t.toFixed(2)} s, car at ${from(c).toFixed(1)}, ${c.y.toFixed(1)}`;
        assert.ok(Math.hypot(eye.x, eye.z) < RIM_RADIUS - 2 && !solidAt(eye.x, eye.y - 0.5, eye.z), `camera in the rim: ${say}`);
        const look = [eye.lookX - eye.x, eye.lookY - eye.y, eye.lookZ - eye.z] as const;
        const to = [c.x - eye.x, c.y + 0.7 - eye.y, c.z - eye.z] as const;
        const [long, far] = [Math.hypot(...look), Math.hypot(...to)];
        const apart = (Math.acos((look[0] * to[0] + look[1] * to[1] + look[2] * to[2]) / long / far) * 180) / Math.PI;
        assert.ok(apart < tall - 6, `the car was ${apart.toFixed(0)}° off the middle: ${say}`);
        assert.ok(far > 3 && far < 24, `it was ${far} away: ${say}`);
        // Some of the arena shows in the lower half of the screen.
        let seen = false;
        for (let down = 0; down <= 30 && !seen; down += 5) {
          const pitch = Math.max(-1.55, Math.asin(look[1] / long) - (down * Math.PI) / 180);
          const turn = Math.atan2(look[0], look[2]);
          for (const aside of [-0.7, -0.35, 0, 0.35, 0.7]) {
            for (let d = 2; d < 150 && !seen; d += 2) {
              const flat = Math.cos(pitch) * d;
              const [x, y, z] = [eye.x + Math.sin(turn + aside) * flat, eye.y + Math.sin(pitch) * d, eye.z + Math.cos(turn + aside) * flat];
              if (Math.hypot(x, z) > RIM_RADIUS) break;
              seen = y < bowlAt(Math.hypot(x, z));
            }
          }
        }
        assert.ok(seen, `no arena in view: ${say}`);
      });
    }
  }
});

test('arrows point at the cars you can\'t see', () => {
  assert.equal(outOfView(1, 0, -10, 1.2, 0.7), null);
  const right = outOfView(30, 1, -10, 1.2, 0.7)!;
  assert.ok(Math.abs(right - Math.PI / 2) < 0.1);
  assert.ok(Math.abs(outOfView(0, 0, 20, 1.2, 0.7)!) > 3, 'behind is down');
  assert.ok(outOfView(-5, 0, 5, 1.2, 0.7)! < -Math.PI / 2);
  for (let a = -3; a < 3; a += 0.3) {
    const { x, y } = edgeSpot(a, 800, 400);
    assert.ok(x > 20 && x < 780 && y > 20 && y < 330);
  }
});
