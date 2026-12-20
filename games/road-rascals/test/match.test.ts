import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import {
  BANANA_ARM, Match, SHIELD_SECONDS, SLIP_SECONDS,
} from '../src/match.ts';
import { BUMP_MIN, collide, GRASS_SPEED, KART_RADIUS, stepKart, TOP_SPEED } from '../src/physics.ts';
import type { Body } from '../src/physics.ts';
import { easeSteer } from '../src/controls.ts';
import { LAPS, READY_SECONDS, VEHICLES } from '../src/shared.ts';
import type { State } from '../src/shared.ts';
import { Self } from '../src/self.ts';
import {
  boxSpots, center, gridSpot, HALF_WIDTH, LENGTH, locate, pointAt, POINT_COUNT, WALL_AT,
} from '../src/track.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}
/** A match whose lights have gone green. */
function started(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  run(match, READY_SECONDS + 0.1);
  assert.equal(match.phase, 'play');
  return match;
}
function put(match: Match, i: number, s: number, side = 0) {
  const p = pointAt(s, side);
  const k = match.karts[i]!;
  Object.assign(k, { x: p.x, z: p.z, yaw: p.yaw, s: ((s % LENGTH) + LENGTH) % LENGTH, speed: 0 });
  k.progress = s;
}

test('the track is a closed loop with room for the road', () => {
  const step = LENGTH / POINT_COUNT;
  const a = center(0);
  const b = center(LENGTH);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.01);
  for (let i = 0; i < POINT_COUNT; i += 3) {
    for (let j = i + 40; j < POINT_COUNT - 40 + i && j < POINT_COUNT; j += 3) {
      const p = center(i * step);
      const q = center(j * step);
      assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > WALL_AT * 2 + 10, `${i} and ${j} are too close`);
    }
  }
});

test('locate says how far along and to which side', () => {
  const p = pointAt(300, 5);
  const spot = locate(p.x, p.z);
  assert.ok(Math.abs(spot.s - 300) < 1);
  assert.ok(Math.abs(spot.side - 5) < 0.3);
  assert.ok(locate(...(Object.values(pointAt(300, -5)).slice(0, 2) as [number, number])).side < 0);
});

test('item boxes and the grid are on the road', () => {
  for (const b of boxSpots) assert.ok(Math.abs(locate(b.x, b.z).side) < HALF_WIDTH);
  for (let i = 0; i < 8; i++) {
    const g = gridSpot(i);
    assert.ok(Math.abs(locate(g.x, g.z).side) < HALF_WIDTH);
  }
});

test('nobody moves before the lights go green', () => {
  const match = new Match(['a'], seeded(1));
  const { x, z } = match.karts[0]!;
  match.steer('a', 0, 1, 1);
  run(match, 2);
  assert.deepEqual([match.karts[0]!.x, match.karts[0]!.z], [x, z]);
  assert.equal(match.phase, 'ready');
});

test('gas speeds you up to a top speed, and the grass is slower', () => {
  const match = started('a');
  match.steer('a', 0, 1, 1);
  run(match, 2);
  const k = match.karts[0]!;
  assert.ok(k.speed > 20 && k.speed <= TOP_SPEED + 0.01);
  const body: Body = { ...pointAt(100, HALF_WIDTH + 3), speed: 30 };
  for (let i = 0; i < 20; i++) stepKart(body, 1, 0, { boost: 0, slip: 0 }, 0.05);
  assert.ok(body.speed <= GRASS_SPEED + 0.01, `${body.speed}`);
});

test('the walls stop you', () => {
  const body: Body = { ...pointAt(100, 0), speed: 30 };
  const c = center(100);
  body.yaw = Math.atan2(c.rx, c.rz);
  let spot = locate(body.x, body.z);
  for (let i = 0; i < 100; i++) spot = stepKart(body, 1, 0, { boost: 0, slip: 0 }, 0.05, spot.s);
  assert.ok(Math.abs(locate(body.x, body.z).side) <= WALL_AT + 0.01);
  assert.ok(body.speed < 10);
});

test('steering turns you the right way', () => {
  const body: Body = { ...pointAt(100, 0), speed: 25 };
  const before = locate(body.x, body.z);
  const c = center(100);
  for (let i = 0; i < 10; i++) stepKart(body, 1, 1, { boost: 0, slip: 0 }, 0.05);
  // Steering right moves you to the right of the center line.
  assert.ok(locate(body.x, body.z).side > before.side + 0.5, `${c.yaw}`);
});

test('laps count up, and finishing three laps ends your race', () => {
  const match = started('a', 'b');
  put(match, 0, LENGTH - 5);
  match.steer('a', 0, 1, 1);
  run(match, 1);
  assert.equal(match.lapOf(match.karts[0]!), 2);
  assert.equal(match.view('a').karts[0]!.lap, 2);

  put(match, 0, LAPS * LENGTH - 5);
  match.karts[0]!.speed = 30;
  run(match, 1);
  const a = match.karts[0]!;
  assert.ok(a.finishedAt > 0);
  assert.equal(match.view('b').karts[0]!.place, 1);
  assert.deepEqual(match.winnerIds(), ['a']);
  assert.equal(match.view('b').karts[0]!.lap, LAPS + 1);
  assert.ok(match.lastChance > 0);
});

test('driving backwards does not count as a lap', () => {
  const match = started('a');
  put(match, 0, 50);
  const c = center(50);
  match.karts[0]!.yaw = c.yaw + Math.PI;
  match.karts[0]!.speed = 10;
  const progress = match.karts[0]!.progress;
  match.steer('a', 0, 0, 1);
  run(match, 2);
  assert.ok(match.karts[0]!.progress < progress);
  assert.equal(match.lapOf(match.karts[0]!), 1);
});

test('places are shown live, and finished karts keep their place', () => {
  const match = started('a', 'b', 'c');
  put(match, 0, 100);
  put(match, 1, 300);
  put(match, 2, 200);
  const places = match.view('a').karts.map((k) => [k.id, k.place]);
  assert.deepEqual(places, [['a', 3], ['b', 1], ['c', 2]]);
  match.karts[2]!.finishedAt = 90;
  assert.equal(match.places().get('c'), 1);
});

test('driving through an item box gives you an item, and the box goes away', () => {
  const match = started('a', 'b');
  const box = boxSpots[1]!;
  Object.assign(match.karts[0]!, { x: box.x, z: box.z });
  run(match, 0.1);
  const item = match.karts[0]!.held;
  assert.ok(item);
  assert.ok(match.view('a').taken.includes(1));
  run(match, 6);
  assert.ok(!match.view('a').taken.includes(1));
});

test('your item is secret from everyone else', () => {
  const match = started('a', 'b');
  match.karts[0]!.held = 'shield';
  assert.equal(match.view('a').held, 'shield');
  assert.equal(match.view('b').held, null);
});

test('a boost makes you faster than top speed', () => {
  const match = started('a');
  match.karts[0]!.held = 'boost';
  match.steer('a', 0, 1, 1);
  match.use('a');
  assert.equal(match.karts[0]!.held, null);
  assert.ok(match.karts[0]!.boost > 0);
  run(match, 1.5);
  assert.ok(match.karts[0]!.speed > TOP_SPEED + 3);
  // Once it runs out, you slow back down to top speed.
  const body: Body = { ...pointAt(100, 0), speed: 50 };
  for (let i = 0; i < 30; i++) stepKart(body, 1, 0, { boost: 0, slip: 0 }, 0.05);
  assert.ok(body.speed <= TOP_SPEED + 0.01);
});

test('a banana drops behind you and trips whoever hits it', () => {
  const match = started('a', 'b');
  put(match, 0, 200);
  put(match, 1, 100);
  match.karts[0]!.held = 'banana';
  match.use('a');
  assert.equal(match.bananas.length, 1);
  assert.equal(match.view('b').bananas.length, 1);
  const banana = match.bananas[0]!;
  // It is behind the one who dropped it.
  const behind = (match.karts[0]!.x - banana.x) * Math.sin(match.karts[0]!.yaw) + (match.karts[0]!.z - banana.z) * Math.cos(match.karts[0]!.yaw);
  assert.ok(behind > 1);
  Object.assign(match.karts[1]!, { x: banana.x, z: banana.z });
  match.karts[0]!.x += 20;
  run(match, BANANA_ARM + 0.2);
  assert.ok(match.karts[1]!.slip > 0 || match.karts[1]!.safe > 0);
  assert.equal(match.bananas.length, 0);
});

test('a banana does not trip anyone until it has settled', () => {
  const match = started('a');
  match.karts[0]!.held = 'banana';
  match.use('a');
  run(match, 0.2);
  assert.equal(match.karts[0]!.slip, 0);
  assert.equal(match.bananas.length, 1);
});

test('slipping spins you out for a moment, with no steering, and you can steer again after', () => {
  const match = started('a');
  match.steer('a', 0, 1, 1);
  run(match, 3);
  const k = match.karts[0]!;
  const speed = k.speed;
  match.bananas.push({ x: k.x + Math.sin(k.yaw) * 4, z: k.z + Math.cos(k.yaw) * 4, arm: 0, age: 0 });
  run(match, 0.4);
  assert.ok(k.slip > 0);
  assert.ok(k.speed < speed);
  run(match, SLIP_SECONDS + 0.2);
  assert.equal(k.slip, 0);
  // Right after, the same spot can't trip you again.
  assert.ok(k.safe > 0);
});

test('a shield soaks up one banana, then goes', () => {
  const match = started('a');
  match.karts[0]!.held = 'shield';
  match.use('a');
  assert.ok(match.karts[0]!.shield > SHIELD_SECONDS - 0.1);
  assert.ok(match.view('a').karts[0]!.shield);
  const k = match.karts[0]!;
  match.bananas.push({ x: k.x, z: k.z, arm: 0, age: 0 });
  run(match, 0.2);
  assert.equal(k.slip, 0);
  assert.equal(k.shield, 0);
  assert.equal(match.bananas.length, 0);
});

test('karts bump instead of driving through each other', () => {
  const match = started('a', 'b');
  put(match, 0, 100);
  put(match, 1, 100);
  match.karts[1]!.x += 0.5;
  match.tick();
  const [a, b] = match.karts;
  assert.ok(Math.hypot(a!.x - b!.x, a!.z - b!.z) >= 2.9);
  // Even a gentle touch sends them apart, so they don't stay stuck together.
  run(match, 0.5);
  assert.ok(Math.hypot(a!.x - b!.x, a!.z - b!.z) > KART_RADIUS * 2 + 0.3);
});

const along = (yaw: number, speed: number, x = 0, z = 0): Body => ({ x, z, yaw, speed, kx: 0, kz: 0 });

test('rear-ending someone pushes them on and slows you', () => {
  const back = along(0, 30, 0, 0);
  const front = along(0, 10, 0, 2.8);
  const hit = collide(back, front);
  assert.ok(Math.abs(hit - 20) < 1e-9);
  assert.ok(back.speed < 20 && front.speed > 20);
  assert.ok(Math.abs(back.kx!) < 1e-9 && Math.abs(front.kx!) < 1e-9);
  assert.ok(Math.hypot(back.x - front.x, back.z - front.z) >= KART_RADIUS * 2 - 1e-9);
});

test('a side hit knocks you sideways, harder the faster it was', () => {
  const knock = (speed: number) => {
    const hitter = along(Math.PI / 2, speed, -2.8, 0);
    const victim = along(0, 20, 0, 0);
    collide(hitter, victim);
    assert.equal(victim.speed, 20);
    return victim.kx!;
  };
  assert.ok(knock(10) > BUMP_MIN / 2);
  assert.ok(knock(30) > knock(10) * 2);
});

test('a head-on crash bounces both karts back', () => {
  const a = along(0, 30, 0, 0);
  const b = along(Math.PI, 30, 0, 2.5);
  collide(a, b);
  assert.ok(a.speed < 0 && b.speed < 0);
  // Moving away from each other.
  const va = Math.cos(a.yaw) * a.speed + a.kz!;
  const vb = Math.cos(b.yaw) * b.speed + b.kz!;
  assert.ok(vb - va > 20);
});

test('a bump knock fades and moves you', () => {
  const b: Body = { ...pointAt(200, 0), speed: 0, kx: 10, kz: 0 };
  const x = b.x;
  stepKart(b, 0, 0, { boost: 0, slip: 0 }, 0.05, 200);
  assert.ok(b.x > x + 0.4);
  for (let i = 0; i < 40; i++) stepKart(b, 0, 0, { boost: 0, slip: 0 }, 0.05);
  assert.ok(Math.hypot(b.kx!, b.kz!) < 1);
});

test('a hard bump counts, so both browsers play a bump', () => {
  const match = started('a', 'b');
  put(match, 0, 100);
  put(match, 1, 103);
  match.karts[0]!.speed = 30;
  const before = stateOf(match, 'b');
  run(match, 0.2);
  const after = stateOf(match, 'b');
  assert.equal(match.karts[0]!.bumps, 1);
  assert.equal(match.karts[1]!.bumps, 1);
  assert.ok(after.karts[1]!.hit > 10);
  assert.ok(cuesFor(before, after, 'b').includes('bump'));
});

test('your own kart bumps off where the others are drawn, straight away', () => {
  const match = started('a');
  match.steer('a', 0, 1, 1);
  const self = new Self(match.view('a').karts[0]!);
  self.body.speed = 20;
  const k = self.body;
  const parked = along(k.yaw, 0, k.x + Math.sin(k.yaw) * 4, k.z + Math.cos(k.yaw) * 4);
  let hit = -1;
  for (let i = 0; i < 20; i++) {
    hit = Math.max(hit, self.step([0, 1], 0.02, i * 20, [parked]));
    assert.ok(Math.hypot(self.body.x - parked.x, self.body.z - parked.z) >= KART_RADIUS * 2 - 1e-6);
  }
  assert.ok(hit > 10);
  assert.ok(self.body.speed < 10);
  // The parked kart is only where it's drawn; the browser doesn't move it.
  assert.equal(parked.speed, 0);
});

test('bots in a queue get round each other', () => {
  const match = started('a', 'b');
  put(match, 0, 100);
  put(match, 1, 104);
  const bots = [new Bot('a', seeded(5)), new Bot('b', seeded(9))];
  (match.kart('b') as { skill?: number }).skill = 0.3;
  for (let i = 0; i < 20 * 20; i++) {
    for (const bot of bots) bot.think(match);
    match.kart('b')!.skill = 0.3;
    match.tick();
  }
  const [a, b] = match.karts;
  assert.ok(a!.progress > b!.progress + 50);
});

test('back markers get better items', () => {
  let boosts = [0, 0];
  for (const [i, place] of [[0, 1], [1, 8]] as const) {
    const match = new Match(Array.from({ length: 8 }, (_, n) => String(n)), seeded(3));
    for (let n = 0; n < 400; n++) {
      match.karts[0]!.held = null;
      (match as unknown as { drawItem(p: number): string }).drawItem(place) === 'boost' && boosts[i]!++;
    }
  }
  assert.ok(boosts[1]! > boosts[0]!);
});

test('the race ends when everyone has finished, or the last chance runs out', () => {
  const match = started('a', 'b');
  put(match, 0, LAPS * LENGTH - 2);
  match.karts[0]!.speed = 30;
  run(match, 0.5);
  assert.ok(match.karts[0]!.finishedAt > 0);
  assert.equal(match.phase, 'play');
  run(match, 26);
  assert.equal(match.phase, 'done');
  assert.deepEqual(match.winnerIds(), ['a']);
  run(match, 8);
  assert.ok(match.finished);
});

test('nobody finishing means nobody wins', () => {
  const match = started('a');
  match.clock = 299.99;
  run(match, 0.2);
  assert.equal(match.phase, 'done');
  assert.deepEqual(match.winnerIds(), []);
});

test('leaving removes your kart', () => {
  const match = started('a', 'b');
  match.leave('a');
  assert.equal(match.view('b').karts.length, 1);
  match.steer('a', 1, 1, 1);
  match.use('a');
});

test('bad input is clamped', () => {
  const match = started('a');
  match.steer('a', 99, -99, 1);
  assert.equal(match.karts[0]!.steer, 1);
  assert.equal(match.karts[0]!.gas, -1);
});

test('eight bots can race a whole race, and someone wins', () => {
  const ids = Array.from({ length: 8 }, (_, i) => `bot${i}`);
  const match = new Match(ids, seeded(5));
  const bots = ids.map((id, i) => new Bot(id, seeded(i + 10)));
  for (let t = 0; t < 20 * 400 && !match.finished; t++) {
    for (const bot of bots) bot.think(match);
    match.tick();
  }
  assert.ok(match.finished);
  assert.equal(match.winnerIds().length, 1);
  assert.ok(match.karts.filter((k) => k.finishedAt >= 0).length >= 6);
  for (const k of match.karts) assert.ok(Math.abs(locate(k.x, k.z).side) <= WALL_AT + 0.5);
});

test('your own kart, driven in the browser, agrees with the server', () => {
  const match = started('a');
  match.steer('a', 0.3, 1, 1);
  const self = new Self(match.view('a').karts[0]!);
  for (let i = 0; i < 60; i++) {
    match.tick();
    self.step([0.3, 1], 0.05, i * 50);
  }
  const k = match.karts[0]!;
  assert.ok(Math.hypot(self.body.x - k.x, self.body.z - k.z) < 0.5);
});

function stateOf(m: Match, id: string): State {
  return JSON.parse(JSON.stringify(m.view(id)));
}

test('sounds are picked from what changed for you', () => {
  const match = started('a');
  const before = stateOf(match, 'a');
  match.karts[0]!.held = 'boost';
  const got = stateOf(match, 'a');
  assert.deepEqual(cuesFor(before, got, 'a'), ['item']);
  match.use('a');
  assert.deepEqual(cuesFor(got, stateOf(match, 'a'), 'a'), ['boost']);

  const ready = new Match(['a'], seeded(1));
  const first = stateOf(ready, 'a');
  run(ready, READY_SECONDS + 0.1);
  assert.deepEqual(cuesFor(first, stateOf(ready, 'a'), 'a'), ['go']);
});

test('the scene builds without throwing', async () => {
  const { createWorld } = await import('../src/scene.ts');
  const { world } = createWorld(0);
  assert.ok(world.children.length > 0);
});

test('every vehicle builds, and everyone gets their own while there are enough', async () => {
  const { createKart } = await import('../src/scene.ts');
  for (let i = 0; i < VEHICLES.length; i++) assert.ok(createKart('#ff0000', i).root.children.length > 0);
  assert.ok(VEHICLES.length >= 8);
  for (let seed = 1; seed < 20; seed++) {
    const match = new Match(Array.from({ length: 8 }, (_, n) => String(n)), seeded(seed));
    const shapes = match.view().karts.map((k) => k.vehicle);
    assert.equal(new Set(shapes).size, 8);
    assert.ok(shapes.every((v) => Number.isInteger(v) && v >= 0 && v < VEHICLES.length));
  }
  const many = new Match(Array.from({ length: 12 }, (_, n) => String(n)), seeded(2));
  assert.equal(new Set(many.view().karts.map((k) => k.vehicle)).size, VEHICLES.length);
});

test('vehicles are only for looks: every kart drives the same', () => {
  const a = started('a', 'b');
  a.karts[0]!.vehicle = 0;
  a.karts[1]!.vehicle = 5;
  a.steer('a', 0, 1, 1);
  a.steer('b', 0, 1, 1);
  run(a, 3);
  assert.equal(a.karts[0]!.speed, a.karts[1]!.speed);
});

test('steering eases in and out at any frame rate', () => {
  let steer = 0;
  for (let i = 0; i < 3; i++) steer = easeSteer(steer, 1, 1 / 60);
  assert.ok(steer > 0 && steer < 1);
  let slow = 0;
  for (let i = 0; i < 6; i++) slow = easeSteer(slow, 1, 1 / 30);
  let fast = 0;
  for (let i = 0; i < 12; i++) fast = easeSteer(fast, 1, 1 / 60);
  assert.ok(Math.abs(slow - fast) < 1e-9);
  assert.equal(easeSteer(0.9, 1, 1), 1);
  assert.ok(easeSteer(1, -1, 0.1) < 1 && easeSteer(1, -1, 0.1) > 0);
  assert.equal(easeSteer(0.05, 0, 1), 0);
});
