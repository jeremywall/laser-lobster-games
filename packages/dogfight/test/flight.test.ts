import assert from 'node:assert/strict';
import { test } from 'node:test';
import { angleTo, fly, newPlane, noseOf, TRICK } from '../src/flight.ts';
import type { Stick } from '../src/flight.ts';
import { BANK, BOOST, BOOST_MAX, CEILING, CLIMB, LOOP, PLANE_SIZE, ROLL, SPEED, TURN } from '../src/tuning.ts';
import { touching } from '../src/world.ts';
import type { World } from '../src/world.ts';
import { BUSY, dice, EMPTY, plane, run, stick, trick } from './help.ts';

const near = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a} isn't ${b}`);

test('it flies itself forward, level', () => {
  const p = run(plane(), {}, 2);
  near(p.z, SPEED.cruise * 2, 0.5);
  near(p.x, 0, 0.01);
  near(p.y, 90, 0.01);
});

test('steering right turns it right with its right wing down, and left the other way', () => {
  const right = run(plane(), { steer: 1 }, 1);
  assert.ok(right.yaw < -0.9, `turned ${right.yaw}`);
  assert.ok(right.x < -5, 'right is -x when facing +z');
  near(right.bank, BANK.most, 0.05);
  const left = run(plane(), { steer: -1 }, 1);
  near(left.yaw, -right.yaw, 1e-9);
  near(left.bank, -right.bank, 1e-9);
});

test('braking slows down and turns tighter, and boosting turns wider', () => {
  const turned = (s: Partial<Stick>) => Math.abs(run(plane(), { steer: 1, ...s }, 1).yaw);
  assert.ok(turned({ brake: true }) > turned({}) * 1.3);
  assert.ok(turned({ boost: true }) < turned({}) * 0.85);
  near(run(plane(), { brake: true }, 4).speed, SPEED.brake, 0.5);
});

test('letting go levels it out, without stalling or dropping', () => {
  for (const climb of [1, -1]) {
    const p = run(plane(), { climb, steer: 1 }, 1.5);
    near(p.pitch, CLIMB.most * climb, 0.01);
    run(p, {}, 1.5);
    near(p.pitch, 0, 1e-9);
    near(p.bank, 0, 0.01);
    near(p.turn, 0, 0.01);
    near(p.speed, SPEED.cruise, 0.01);
    const { y, yaw } = p;
    run(p, {}, 1);
    near(p.y, y, 0.01);
    near(p.yaw, yaw, 0.001);
  }
});

test('boost goes faster until the meter runs out, then it fills again', () => {
  const p = run(plane(), { boost: true }, 2);
  assert.ok(p.boosting && p.speed > 70, `going ${p.speed}`);
  run(p, { boost: true }, BOOST.lasts - 2 + 0.05);
  assert.equal(p.boosting, false);
  assert.ok(p.boost < 2);
  // It needs a little in it to start again.
  run(p, { boost: true }, 0.5);
  assert.equal(p.boosting, false);
  run(p, {}, BOOST.fills);
  assert.equal(p.boost, BOOST_MAX);
  // Braking wins over boosting.
  assert.equal(run(p, { boost: true, brake: true }, 0.5).boosting, false);
});

test('a roll goes right round, moves you across and leaves you flying the same way', () => {
  for (const [which, way] of [[TRICK.right, -1], [TRICK.left, 1]] as const) {
    const p = trick(plane(), which);
    near(p.x, ROLL.side * way, 0.5);
    near(p.z, SPEED.cruise * ROLL.lasts, 1.5);
    near(p.y, 90, 0.01);
    near(p.yaw, 0, 1e-9);
    assert.ok(p.rest > 0);
    // Not another straight after.
    assert.equal(run(p, { trick: which }, 0.1).trick, TRICK.none);
  }
});

test('a loop goes up and over, and comes out level behind whoever was chasing', () => {
  const p = plane();
  const chaser = plane(0, 90, -25);
  let top = 0;
  let over = false;
  trick(p, TRICK.loop, EMPTY, (q) => {
    top = Math.max(top, q.y);
    over ||= noseOf(q)[2] < -0.9;
    run(chaser, {}, 1 / 60);
  });
  assert.ok(over, 'it was never upside down');
  assert.ok(top > 105 && top < 130, `it got to ${top}`);
  near(p.y, 90, 3);
  near(p.pitch, 0, 1e-6);
  assert.ok(chaser.z - p.z > 15, `the chaser is ${chaser.z - p.z} ahead`);
  assert.ok(noseOf(p)[2] > 0.99);
});

test('holding a trick button only ever does one thing at a time, and a loop can be steered a little', () => {
  const p = plane();
  run(p, { trick: TRICK.loop, steer: 1 }, LOOP.lasts - 0.1);
  assert.equal(p.trick, TRICK.loop);
  assert.ok(p.yaw < -0.3 && p.yaw > -TURN.rate * LOOP.lasts * 0.5, `it turned ${p.yaw}`);
});

test('diving into the ground skims along it, slower', () => {
  const p = plane(0, 30);
  let lowest = Infinity;
  run(p, (t) => ({ climb: t < 2 ? -1 : 0 }), 2, EMPTY, (q) => { lowest = Math.min(lowest, q.y); });
  assert.ok(lowest >= PLANE_SIZE - 1e-9);
  assert.ok(p.bumps >= 1 && p.hit > 20, `${p.bumps} bumps, at ${p.hit}`);
  assert.ok(p.speed < SPEED.cruise - 1, `going ${p.speed}`);
  run(p, {}, 3);
  assert.ok(p.z > 120);
  near(p.speed, SPEED.cruise, 1);
});

test('a hill is skimmed over', () => {
  const p = plane(120, 10, -110);
  run(p, {}, 6, BUSY, (q) => assert.ok(q.y >= BUSY.groundAt(q.x, q.z) + PLANE_SIZE - 1e-6));
  assert.ok(p.z > 75, `it got to ${p.z}`);
  assert.ok(p.bumps > 0);
});

test('obstacles are skimmed round, even head on', () => {
  for (const x of [0, 0.001, -4, 6]) {
    for (const steer of [0, 1, -1]) {
      const p = plane(x, 60, 80);
      run(p, (t) => ({ steer: t < 1.2 ? 0 : steer }), 4, BUSY, (q) => {
        for (const o of BUSY.obstacles) assert.ok((touching(o, q.x, q.y, q.z, PLANE_SIZE)?.deep ?? 0) < 0.01);
      });
      assert.ok(p.bumps > 0 && p.speed > SPEED.least);
      assert.ok(Math.hypot(p.x, p.z - 150) > 20, `still at it, ${p.x}, ${p.z}`);
    }
  }
});

test('running into something in a loop ends it, and it rights itself', () => {
  const wall: World = { ...EMPTY, obstacles: [{ a: [-50, 118, -14], b: [50, 118, -14], r: 12 }] };
  const p = plane(0, 90, -20);
  run(p, { trick: TRICK.loop }, 0.05, wall);
  let hit = false;
  run(p, {}, LOOP.lasts, wall, (q) => { hit ||= q.bumps > 0 && q.trick === TRICK.none; });
  assert.ok(hit, 'it never hit it');
  run(p, {}, 3, wall);
  near(p.bank, 0, 0.01);
  near(p.pitch, 0, 0.01);
});

test('the edge turns it gently back, however it\'s being steered', () => {
  for (const s of [{}, { steer: 1 }, { steer: -0.3 }, { boost: true }, { steer: 0.5, boost: true }, { brake: true }, { steer: -0.15, boost: true }]) {
    for (const lean of [0, 0.4, -1.2]) {
      const p = plane(0, 90, 330, lean);
      let out = 0;
      let quickest = 0;
      let yaw = p.yaw;
      run(p, s, 12, EMPTY, (q) => {
        out = Math.max(out, Math.hypot(q.x, q.z));
        quickest = Math.max(quickest, Math.abs(angleTo(yaw, q.yaw)) * 60);
        yaw = q.yaw;
      });
      assert.ok(out < EMPTY.radius - 5, `${JSON.stringify(s)} from ${lean} got ${out} out`);
      assert.ok(quickest < 2.2, `it turned at ${quickest}`);
    }
  }
  // Left alone, it comes back in.
  const p = run(plane(0, 90, 380), {}, 9);
  assert.ok(Math.hypot(p.x, p.z) < 400);
});

test('the ceiling levels it out', () => {
  const p = plane(0, 120);
  let top = 0;
  run(p, { climb: 1 }, 12, EMPTY, (q) => { top = Math.max(top, q.y); });
  assert.ok(top > EMPTY.ceiling - CEILING.band && top <= EMPTY.ceiling + 1, `it got to ${top}`);
  assert.ok(Math.abs(p.pitch) < 0.2);
  // A loop can go over a bit, and comes back down.
  trick(p, TRICK.loop, EMPTY, (q) => { top = Math.max(top, q.y); });
  assert.ok(top < EMPTY.ceiling + CEILING.over, `the loop got to ${top}`);
  assert.ok(run(p, {}, 5).y <= EMPTY.ceiling + 1);
});

test('no mix of controls gets a plane stuck or out of the world', () => {
  const tricks = [TRICK.none, TRICK.none, TRICK.left, TRICK.right, TRICK.loop];
  for (let seed = 1; seed <= 60; seed++) {
    const roll = dice(seed * 977);
    const p = newPlane((roll() - 0.5) * 500, 20 + roll() * 150, (roll() - 0.5) * 500, roll() * 6);
    let s = stick({});
    let until = 0;
    let since = 0;
    /** Where it's been in the last 4 seconds. */
    const spots: [number, number, number][] = [];
    run(p, (t) => {
      if (t >= until) {
        until = t + 0.1 + roll() * 2.5;
        const all = () => [-1, 0, 1, roll() * 2 - 1][Math.floor(roll() * 4)]!;
        s = { steer: all(), climb: all(), boost: roll() < 0.4, brake: roll() < 0.3, trick: tricks[Math.floor(roll() * 5)]! };
      }
      return s;
    }, 90, BUSY, (q, t) => {
      for (const v of [q.x, q.y, q.z, q.yaw, q.pitch, q.bank, q.turn, q.speed, q.boost]) assert.ok(Number.isFinite(v));
      assert.ok(Math.hypot(q.x, q.z) <= BUSY.radius + 1e-6 && q.y <= BUSY.ceiling + CEILING.over, 'out of the world');
      assert.ok(q.y >= BUSY.groundAt(q.x, q.z) + PLANE_SIZE - 1e-6, 'under the ground');
      assert.ok(q.speed >= SPEED.least - 1e-6, `going ${q.speed}`);
      if (t - since < 0.5) return;
      since = t;
      spots.push([q.x, q.y, q.z]);
      if (spots.length > 8) spots.shift();
      if (spots.length < 8) return;
      const wide = Math.max(...spots.map(([x, y, z]) => Math.hypot(x - q.x, y - q.y, z - q.z)));
      assert.ok(wide > 12, `seed ${seed} at ${t.toFixed(1)}: stuck near ${q.x.toFixed()}, ${q.y.toFixed()}, ${q.z.toFixed()}`);
    });
    // And hands off, it always flies on level.
    run(p, {}, 6, BUSY);
    assert.ok(Math.abs(p.pitch) < 1.1 && p.speed > SPEED.least);
  }
});

test('it flies the same in big steps as in small ones', () => {
  const s = (t: number) => stick({ steer: Math.sin(t), climb: Math.cos(t * 1.3), boost: t % 4 > 2, trick: t % 5 < 0.1 ? TRICK.loop : TRICK.none });
  const small = plane();
  const big = plane();
  for (let t = 0; t < 12; t += 0.05) {
    for (let i = 0; i < 6; i++) fly(small, s(t), 0.05 / 6, EMPTY);
    fly(big, s(t), 0.05, EMPTY);
  }
  assert.ok(Math.hypot(small.x - big.x, small.y - big.y, small.z - big.z) < 8);
});
