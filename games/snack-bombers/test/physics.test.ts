import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BACK_Z, CANOPY, FRONT_Z, HALF_X, PIER, STAND, UMBRELLAS } from '../src/beach.ts';
import { brush, ceilingFor, newBody, stepGull, STILL } from '../src/physics.ts';
import type { Body, Fly } from '../src/physics.ts';
import { SNACKS } from '../src/snacks.ts';
import { CRUISE, SKIM } from '../src/tuning.ts';
import { dice, DT } from './help.ts';

const at = (x: number, y: number, z: number, yaw = 0) => newBody({ x, y, z, yaw }, CRUISE);
/** Flies for a while, and says how high and how fast it ever went. */
function fly(b: Body, seconds: number, controls: Partial<Fly> = {}, dt = DT) {
  let [low, high, fast, jump] = [b.y, b.y, b.speed, 0];
  for (let t = 0; t < seconds; t += dt) {
    const was = b.y;
    stepGull(b, { ...STILL, ...controls }, dt);
    [low, high, fast, jump] = [Math.min(low, b.y), Math.max(high, b.y), Math.max(fast, b.speed), Math.max(jump, Math.abs(b.y - was))];
  }
  return { b, low, high, fast, jump };
}

test('hands off, you glide forward and come down to skim the sand', () => {
  const { b, low } = fly(at(-9, 6, -30), 4);
  assert.ok(b.z > 25 && Math.abs(b.x + 9) < 0.1);
  assert.ok(b.y < 1.5 && low >= SKIM - 0.001);
});

test('flapping goes up and stops at the top, and diving comes down faster and gets you speed', () => {
  const up = fly(at(-9, 1, -30), 4, { flap: true });
  assert.ok(up.b.y > 20 && up.high <= ceilingFor(0) + 0.1, `${up.high}`);
  const down = fly(at(-9, 20, -30), 1.6, { dive: true });
  assert.ok(down.b.y < 2 && down.fast > CRUISE + 5, `${down.b.y}, ${down.fast}`);
  assert.ok(down.low >= SKIM - 0.001);
  // What the dive gave you doesn't last, even with dive held.
  assert.ok(Math.abs(fly(down.b, 2, { dive: true }).b.speed - CRUISE) < 0.5);
  // Both at once goes up.
  assert.ok(fly(at(-9, 5, -30), 1, { dive: true, flap: true }).b.y > 8);
});

test('steering turns you right or left, and tighter when you slow down', () => {
  const right = fly(at(0, 9, -30), 0.5, { steer: 1 }).b;
  assert.ok(right.x < 0 && right.yaw < 0);
  assert.ok(Math.abs(fly(at(0, 9, -30), 0.5, { steer: -1 }).b.yaw + right.yaw) < 1e-9);
  assert.ok(fly(at(0, 9, -30), 0.5, { steer: 1, push: -1 }).b.yaw < right.yaw - 0.3);
  assert.ok(fly(at(-9, 9, -30), 2, { push: 1 }).b.speed > fly(at(-9, 9, -30), 2, { push: -1 }).b.speed + 7);
});

test('the big things make you slow, low and wobbly, and fries hardly matter', () => {
  const carry = (load: number, controls = {}) => {
    const b = at(-9, 8, -30);
    b.load = load;
    const { high } = fly(b, 4, controls);
    return { ...b, high };
  };
  const [none, fries, pizza] = [carry(0), carry(SNACKS[0].weight), carry(SNACKS[5].weight)];
  assert.ok(fries.speed > none.speed * 0.97);
  assert.ok(pizza.speed < none.speed * 0.67);
  assert.ok(carry(SNACKS[5].weight, { flap: true }).high < 11 && carry(0, { flap: true }).high > 20);
  // The wobble moves it about, but fries don't.
  assert.ok(Math.abs(fries.x + 9) < 0.1);
  assert.ok(Math.abs(pizza.x + 9) > 0.2);
});

test('tumbling, you have no control for a second', () => {
  const b = at(-9, 10, -30);
  b.tumble = 1;
  fly(b, 0.9, { flap: true, steer: 1 });
  assert.ok(b.y < 10 && b.yaw === 0 && b.speed < 8);
  fly(b, 1, { flap: true, steer: 1 });
  assert.ok(b.vy > 5 && b.yaw < -0.5);
});

test('nothing on the beach can stop you or trap you', () => {
  const random = dice(3);
  for (let n = 0; n < 400; n++) {
    const b = at((random() - 0.5) * 2 * HALF_X, 1 + random() * 20, BACK_Z + random() * (FRONT_Z - BACK_Z), random() * 7);
    let still = 0;
    let controls: Fly = STILL;
    for (let i = 0; i < 400; i++) {
      if (i % 12 === 0) controls = { steer: random() * 2 - 1, push: random() * 2 - 1, flap: random() < 0.25, dive: random() < 0.35 };
      const was = { ...b };
      stepGull(b, controls, DT);
      still = Math.hypot(b.x - was.x, b.z - was.z) < 0.05 ? still + 1 : 0;
      assert.ok(still < 14, `stuck at ${b.x}, ${b.y}, ${b.z}`);
      assert.ok(Math.abs(b.x) <= HALF_X && b.z >= BACK_Z && b.z <= FRONT_Z && b.y >= SKIM - 0.001 && b.y <= ceilingFor(0) + 0.1);
      const inStand = Math.abs(b.x - STAND.x) < STAND.halfX && Math.abs(b.z - STAND.z) < STAND.halfZ && b.y < STAND.high - 1;
      assert.ok(!inStand, 'inside the stand');
    }
  }
});

test('flying straight at the edge, the wind brings you round', () => {
  for (const [x, z, yaw] of [[50, 0, Math.PI / 2], [-50, 0, -Math.PI / 2], [0, 50, 0], [20, -30, Math.PI]] as const) {
    for (const steer of [0, 0.4, -0.4]) {
      const { b } = fly(at(x, 8, z, yaw), 2.5, { steer });
      assert.ok(Math.abs(b.x) < HALF_X + 0.1 && b.z > BACK_Z - 0.1 && b.z < FRONT_Z + 0.1);
      const outward = Math.sin(b.yaw) * Math.sin(yaw) + Math.cos(b.yaw) * Math.cos(yaw);
      if (steer === 0) assert.ok(outward < 0.3, `still heading out from ${x}, ${z}`);
    }
  }
});

test('you go over or under the pier and the umbrellas, without a jolt', () => {
  const stem = PIER[0]!;
  const under = fly(at(stem.x - 12, SKIM, stem.z, Math.PI / 2), 1.5);
  assert.ok(under.high < stem.low, `${under.high}`);
  const top = fly(at(stem.x - 3, 6, stem.z, Math.PI / 2), 0.3, { dive: true });
  assert.ok(top.low >= stem.high + SKIM - 0.7, `${top.low}`);
  const u = UMBRELLAS[0]!;
  assert.ok(fly(at(u.x, SKIM, u.z - 8), 1).high < CANOPY.low);
  assert.ok(fly(at(u.x, 5.6, u.z - 8), 0.55).low > CANOPY.high);
  for (const y of [2, 2.3, 2.6, 3.2, 3.8, 4.2]) for (const start of [at(u.x, y, u.z - 8), at(-12, y, stem.z, Math.PI / 2)]) assert.ok(fly(start, 1.2).jump < 1, `a jump from ${y}`);
});

test('it flies the same however long the steps are', () => {
  const [a, b] = [at(-20, 12, -30), at(-20, 12, -30)];
  for (const [body, dt] of [[a, 1 / 20], [b, 1 / 60]] as const) {
    fly(body, 0.999, { dive: true, steer: 0.3 }, dt);
    fly(body, 0.999, { flap: true, steer: -0.6 }, dt);
  }
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < 1.2, `${Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)} apart`);
});

test('gulls who brush against each other are eased apart', () => {
  const [a, b] = [at(0, 5, 0), at(0.5, 5, 0)];
  for (let i = 0; i < 12; i++) brush(a, b);
  assert.ok(b.x - a.x > 1.8);
  const above = at(0, 9, 0);
  brush(above, a);
  assert.equal(above.x, 0);
});
