import assert from 'node:assert/strict';
import { test } from 'node:test';
import { windAt } from '../src/air.ts';
import { BALL, DART, FOLDS, GLIDER, STUNT } from '../src/folds.ts';
import { inside, officeFor } from '../src/office.ts';
import { angleTo, brush, newBody, STILL, stepPlane as step } from '../src/physics.ts';
import type { Body, Fly } from '../src/physics.ts';
import { BUMP_LEAST, FASTEST, FLOOR, STALL } from '../src/tuning.ts';
import { dice, DT, HOME, PLAIN, spotIn, yawIn } from './help.ts';

const stepPlane = (b: Body, how: Fly, dt: number) => step(HOME, b, how, dt);
const ROOMS = HOME.rooms;
const BREAK = yawIn('break', Math.PI / 2);
const PLANES = [DART, GLIDER, STUNT];

/** Out over the break room, high up, where the air's still, heading +x. */
const still = (fold: number, speed = 14, more: Partial<Body> = {}): Body => ({ ...newBody(fold, { ...spotIn('break', 100, 376), y: 27, yaw: BREAK }, speed), ...more });
function fly(b: Body, seconds: number, how: Partial<Fly> | ((b: Body) => Partial<Fly>) = {}): Body {
  for (let t = 0; t < seconds - 1e-9; t += DT) stepPlane(b, { ...STILL, ...(typeof how === 'function' ? how(b) : how) }, DT);
  return b;
}

test('nose down goes faster, and nose up climbs and slows down', () => {
  for (const fold of PLANES) {
    const level = fly(still(fold, 14), 0.8);
    const down = fly(still(fold, 14), 0.8, { nose: -1 });
    const up = fly(still(fold, 14, { y: 15 }), 0.8, { nose: 1 });
    assert.ok(down.speed > level.speed + 2, `${down.speed} against ${level.speed}`);
    assert.ok(down.y < level.y - 1);
    assert.ok(up.speed < level.speed - 2);
    assert.ok(up.y > 15 && up.vy > 0);
  }
});

test('climb for too long and you stall, dip, and get going again', () => {
  for (const fold of PLANES) {
    const b = still(fold, 14, { y: 14 });
    let stalled = 0;
    let lowest = 0;
    for (let t = 0; t < 6 && !(stalled > 0 && !b.stalled); t += DT) {
      stepPlane(b, { ...STILL, nose: 1 }, DT);
      if (!b.stalled) continue;
      stalled += DT;
      lowest = Math.min(lowest, b.pitch);
    }
    assert.ok(stalled > 0.2 && stalled < 2.5, `${FOLDS[fold]!.id} stalled for ${stalled}`);
    assert.ok(lowest < -0.3, 'the nose drops however hard you pull');
    assert.ok(b.speed > STALL);
  }
});

test('the easy setting stops you stalling and keeps you level', () => {
  for (const fold of PLANES) {
    const b = still(fold, 14, { y: 14 });
    fly(b, 4, () => { assert.equal(b.stalled, false); return { nose: 1, easy: true }; });
    const [easy, hard] = [still(fold, 16, { y: 12, pitch: 0.5 }), still(fold, 16, { y: 12, pitch: 0.5 })];
    fly(easy, 0.7, { easy: true });
    fly(hard, 0.7);
    assert.ok(Math.abs(easy.pitch) < 0.12, `${easy.pitch}`);
    assert.ok(hard.pitch > easy.pitch + 0.15);
  }
});

test('the easy setting pulls you gently toward good air, and only gently', () => {
  // A bit to the right of the way to the first vent.
  const at = { x: 8, y: 12, z: 18, yaw: 0 };
  const [easy, hard] = [newBody(STUNT, at, 15), newBody(STUNT, at, 15)];
  fly(easy, 1.5, { easy: true });
  fly(hard, 1.5);
  assert.ok(easy.x < hard.x - 1.5, `${easy.x} against ${hard.x}`);
  const away = newBody(STUNT, at, 15);
  fly(away, 1.5, { easy: true, steer: -1 });
  assert.ok(away.x > hard.x + 4, 'you can still steer the other way');
});

test('each fold flies its own way', () => {
  const after = (fold: number, how: Partial<Fly>) => fly(still(fold), 2, how);
  const speed = PLANES.map((f) => fly(still(f, 14), 1.4, { nose: -0.4 }).speed);
  assert.ok(speed[DART]! > speed[STUNT]! && speed[STUNT]! > speed[GLIDER]!, 'the Dart is fastest and the Glider slowest');
  const lost = PLANES.map((f) => 27 - fly(still(f, 12), 2).y);
  assert.ok(lost[GLIDER]! < lost[STUNT]! - 1 && lost[GLIDER]! < lost[DART]! - 1, `the Glider floats: ${lost}`);
  const turned = PLANES.map((f) => Math.abs(after(f, { steer: 1 }).yaw - Math.PI / 2));
  assert.ok(turned[STUNT]! > turned[GLIDER]! * 1.3 && turned[GLIDER]! > turned[DART]! * 1.2, `${turned}`);
});

test('vents and hot copiers lift you, and fans push you along', () => {
  for (const fold of PLANES) {
    const over = newBody(fold, { x: -8, y: 6, z: 40, yaw: 0 }, 12);
    const beside = newBody(fold, { x: -28, y: 26, z: 40, yaw: 0 }, 12);
    fly(over, 1.4);
    fly(beside, 1.4);
    assert.ok(over.y - 6 > beside.y - 26 + 6, `${over.y - 6}`);
    // The fan before the first door.
    const blown = newBody(fold, { x: -8, y: 9, z: 131, yaw: 0.3 }, 12);
    fly(blown, 1);
    assert.ok(blown.speed > 14 && blown.wz > 2, `${blown.speed}`);
  }
  assert.ok(windAt(HOME, 8, 9, 80).y > 5, 'over a copier');
  assert.ok(windAt(HOME, 0, 27, 95).y === 0);
});

test('ducts blow you along, round the corners and out the other side, wherever they are', () => {
  for (const order of [PLAIN, [4, 2, 0, 3, 1], [3, 1, 2, 4, 0]]) {
    const office = officeFor(order);
    assert.equal(office.ducts.length, 3);
    for (const { points, line, to } of office.ducts) for (const fold of PLANES) {
      const [a, b] = [line[0]!, line[1]!];
      const yaw = Math.atan2(b.x - a.x, b.z - a.z);
      const p = newBody(fold, { x: a.x - Math.sin(yaw) * 4, y: 19, z: a.z - Math.cos(yaw) * 4, yaw }, 14);
      let next = 1;
      let t = 0;
      let last = office.progressAt(p.x, p.y, p.z);
      for (; t < 10 && last < to; t += DT) {
        const aim = points[next]!;
        if (next < points.length - 1 && Math.hypot(aim.x - p.x, aim.z - p.z) < 7) next++;
        step(office, p, { ...STILL, steer: Math.max(-1, Math.min(1, -2.5 * angleTo(p.yaw, Math.atan2(aim.x - p.x, aim.z - p.z)))) }, DT);
        last = office.progressAt(p.x, p.y, p.z);
      }
      assert.ok(t < 7, `${FOLDS[fold]!.id} took ${t} in ${order}`);
      assert.ok(p.y > 6, `and still up in the air: ${p.y}`);
    }
  }
});

test('bumping into things slows you down and turns you, and never stops you', () => {
  // Straight at the wall of the mail room, away from everything else.
  const b = newBody(STUNT, { x: 24, y: 24, z: 95, yaw: Math.PI / 2 }, 20);
  let hard = 0;
  let slowest = Infinity;
  for (let t = 0; t < 1.5; t += DT) {
    hard = Math.max(hard, stepPlane(b, STILL, DT));
    slowest = Math.min(slowest, b.speed);
  }
  assert.ok(hard > 0.9);
  assert.ok(slowest < 14 && slowest >= BUMP_LEAST - 1, `${slowest}`);
  assert.ok(b.x < 34 && Math.sin(b.yaw) < 0, 'heading away again');
});

test('a plane slides off the top of a desk instead of sticking to it', () => {
  // The first sorting table.
  const b = newBody(GLIDER, { x: 12, y: 6.6, z: 49, yaw: 0 }, 8);
  fly(b, 2.5);
  assert.ok(b.z > 57, `${b.z}`);
});

test('nothing gets out of the building, whatever it does', () => {
  const random = dice(3);
  for (let n = 0; n < 60; n++) {
    const b = newBody(n % 4, { x: 0, y: 14, z: 60 + random() * 50, yaw: random() * 7 }, 20);
    let how: Fly = STILL;
    for (let i = 0; i < 1500; i++) {
      if (random() < 0.1) how = { steer: random() * 2 - 1, nose: random() * 2 - 1, easy: random() < 0.3 };
      stepPlane(b, how, DT);
      if (b.y < FLOOR) Object.assign(b, { y: 14, pitch: 0.2, speed: 18 });
      assert.ok([b.x, b.y, b.z, b.yaw, b.speed, b.pitch].every(Number.isFinite));
      assert.ok(ROOMS.some((r) => inside(r, b.x, b.y, b.z, 0.3)), `out at ${b.x}, ${b.y}, ${b.z}`);
      assert.ok(b.speed <= FASTEST);
    }
  }
});

test('the ball drops like a ball, bounces, and then rolls along the floor for good', () => {
  const b = newBody(BALL, { x: 0, y: 12, z: 18, yaw: 0 }, 19);
  let bounced = 0;
  let before = b.vy;
  for (let t = 0; t < 1.9; t += DT) {
    stepPlane(b, STILL, DT);
    if (before < -3 && b.vy > 2) bounced++;
    before = b.vy;
    assert.ok(b.y >= FLOOR);
  }
  assert.ok(bounced >= 1);
  const roll = newBody(BALL, { ...spotIn('break', 80, 402), y: FLOOR, yaw: BREAK }, 0);
  fly(roll, 1.5);
  assert.ok(roll.speed > 10 && HOME.progressAt(roll.x, 1, roll.z) > HOME.sectionOf('break').from + 5, `${roll.speed}`);
});

test('the ball bounces higher nose-up than nose-down, off the floor and off walls', () => {
  const top = (nose: number) => {
    const b = newBody(BALL, { ...spotIn('break', 100, 385), y: 14, yaw: BREAK });
    let hit = false;
    let most = 0;
    for (let t = 0; t < 2.6; t += DT) {
      // Held in one place, over still air.
      Object.assign(b, { ...spotIn('break', 100, 385), wx: 0, wz: 0, speed: 0 });
      stepPlane(b, { ...STILL, nose }, DT);
      hit ||= b.vy > 0;
      if (hit) most = Math.max(most, b.y);
    }
    return most;
  };
  assert.ok(top(1) > top(0) + 1.5, `${top(1)} against ${top(0)}`);
  assert.ok(top(0) > top(-1) + 1.5, `${top(0)} against ${top(-1)}`);
  const b = newBody(BALL, { x: 24, y: 24, z: 95, yaw: Math.PI / 2 }, 20);
  fly(b, 1);
  assert.ok(Math.sin(b.yaw) < -0.5, 'straight back off the wall');
  assert.ok(b.speed > 12);
});

test('two planes that brush are eased apart', () => {
  const [a, b] = [still(DART), still(DART)];
  b.z += 0.4;
  for (let i = 0; i < 30; i++) brush(a, b);
  assert.ok(Math.abs(b.z - a.z) > 1.2);
  const c = { ...b, z: b.z + 0.3 };
  const was = { ...c };
  brush(b, c, true);
  assert.deepEqual(c, was);
});
