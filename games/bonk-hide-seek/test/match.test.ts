import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/bot.ts';
import { bikeSpots, isBlocked, LIMIT, line, solids } from '../src/city.ts';
import { Match } from '../src/match.ts';
import { BIKE_SPEED, WALKER_RADIUS } from '../src/physics.ts';
import { cuesFor } from '../src/cues.ts';
import { Self } from '../src/self.ts';
import { CAR_LENGTH, touchCar, Traffic } from '../src/traffic.ts';

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

/** A match that has started, with no traffic. The first player seeks, and the rest hide. */
function quiet(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.traffic.cars = [];
  if (ids.length > 1) for (const p of match.players) p.seeker = p === match.players[0];
  while (match.phase === 'ready') match.tick();
  return match;
}
function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}
function put(match: Match, i: number, x: number, z: number, yaw = 0) {
  Object.assign(match.players[i]!, { x, z, yaw, y: 0 });
}

test('motorcycles are never inside a building', () => {
  for (const { x, z } of bikeSpots) {
    const inside = solids.some((s) => x > s.x0 - 1 && x < s.x1 + 1 && z > s.z0 - 1 && z < s.z1 + 1);
    assert.ok(!inside, `${x},${z}`);
  }
});

test('the seeker waits out the countdown, but hiders can already run', () => {
  const match = new Match(['a', 'b'], seeded(1));
  match.traffic.cars = [];
  const [seeker, hider] = match.players[0]!.seeker ? match.players : [match.players[1]!, match.players[0]!];
  const from = { seeker: [seeker!.x, seeker!.z], hider: [hider!.x, hider!.z] };
  for (const p of [seeker!, hider!]) match.steer(p.id, 1, 0, false, 1);
  run(match, 1);
  assert.deepEqual([seeker!.x, seeker!.z], from.seeker);
  assert.notDeepEqual([hider!.x, hider!.z], from.hider);
  assert.equal(match.phase, 'ready');
  match.bonk(seeker!.id);
  assert.equal(hider!.seeker, false, 'no tagging during the countdown');
});

test('one player seeks to begin with, and playing alone means nobody does', () => {
  for (let seed = 1; seed < 20; seed++) {
    const match = new Match(['a', 'b', 'c', 'd', 'e'], seeded(seed));
    assert.equal(match.players.filter((p) => p.seeker).length, 1);
  }
  assert.equal(new Match(['a'], seeded(1)).players[0]!.seeker, false);
});

test('during the countdown the seeker is not told where anyone else is', () => {
  const match = new Match(['a', 'b', 'c'], seeded(4));
  const seeker = match.players.find((p) => p.seeker)!;
  const hider = match.players.find((p) => !p.seeker)!;
  assert.deepEqual(match.view(seeker.id).players.map((p) => p.id), [seeker.id]);
  assert.equal(match.view(hider.id).players.length, 3);
  assert.equal(match.view(seeker.id).free, 2);
  while (match.phase === 'ready') match.tick();
  assert.equal(match.view(seeker.id).players.length, 3);
});

test('the round ends early with the seekers winning when every hider is tagged', () => {
  const match = quiet('a', 'b', 'c');
  put(match, 0, line(2), 5);
  put(match, 1, line(2), 7);
  put(match, 2, line(2) + 1.5, 7);
  match.bonk('a');
  assert.equal(match.phase, 'play');
  assert.equal(match.view().free, 0);
  match.tick();
  assert.equal(match.phase, 'done');
  assert.deepEqual(match.view().winners.slice().sort(), ['a', 'b', 'c']);
  assert.equal(match.view().free, 0);
});

test('hiders who last until the time runs out win', () => {
  const match = quiet('a', 'b', 'c');
  put(match, 0, line(2), 5);
  put(match, 1, line(2), 7);
  put(match, 2, line(2) + 40, 5);
  match.bonk('a');
  run(match, 160);
  assert.equal(match.phase, 'done');
  assert.deepEqual(match.view().winners, ['c']);
  assert.deepEqual(match.winnerIds(), ['c']);
  assert.equal(match.view().free, 1);
});

test('someone else seeks if the seeker leaves, and a lone player just practises', () => {
  const match = quiet('a', 'b', 'c');
  match.leave('a');
  assert.equal(match.players.filter((p) => p.seeker).length, 1);
  match.leave(match.players.find((p) => p.seeker)!.id);
  assert.equal(match.players.length, 1);
  run(match, 5);
  assert.equal(match.phase, 'play', 'a lone player does not end the round');
  const solo = quiet('a');
  assert.deepEqual(solo.view().winners, []);
  run(solo, 160);
  assert.deepEqual(solo.view().winners, ['a']);
});

test('walls stop you', () => {
  const match = quiet('a');
  const wall = solids.find((s) => s.h > 5)!;
  put(match, 0, wall.x0 - 2, (wall.z0 + wall.z1) / 2);
  match.steer('a', 1, 0, false, 1);
  run(match, 1);
  assert.ok(match.players[0]!.x <= wall.x0 - WALKER_RADIUS + 0.01);
});

test('you stop if your browser goes quiet', () => {
  const match = quiet('a');
  put(match, 0, line(2), 0);
  match.steer('a', 0, 1, false, 1);
  run(match, 2);
  const { z } = match.players[0]!;
  run(match, 1);
  assert.equal(match.players[0]!.z, z);
});

test('you can hop on a motorcycle, ride fast, and hop off', () => {
  const match = quiet('a');
  const p = match.players[0]!;
  match.useBike('a');
  assert.equal(p.mode, 'walk', 'too far from any motorcycle');
  Object.assign(match.bikes[0]!, { x: line(2), z: -100, yaw: 0 });
  put(match, 0, line(2) + 2, -100);
  match.useBike('a');
  assert.equal(p.mode, 'ride');
  assert.equal(match.view().bikes.length, bikeSpots.length - 1);
  for (let i = 0; i < 3; i++) {
    match.steer('a', 0, 1, true, 1);
    run(match, 1);
  }
  assert.ok(p.speed > BIKE_SPEED * 0.95);
  match.useBike('a');
  assert.equal(p.mode, 'walk');
  assert.equal(match.view().bikes.length, bikeSpots.length);
});

test('the seeker tags a hider, who flies off and becomes a seeker', () => {
  const match = quiet('a', 'b');
  put(match, 0, line(2), 5);
  put(match, 1, line(2), 7);
  assert.equal(match.view().free, 1);
  match.bonk('a');
  assert.equal(match.players[1]!.mode, 'fly');
  assert.equal(match.players[1]!.seeker, true);
  run(match, 2.5);
  assert.equal(match.players[1]!.mode, 'walk');
});

test('a tagged player is safe for a moment once they are up, and hiders cannot tag', () => {
  const match = quiet('a', 'b', 'c');
  put(match, 0, line(2), 5);
  put(match, 1, line(2), 7);
  put(match, 2, line(2) + 30, 7);
  match.bonk('a');
  run(match, 2.5);
  assert.equal(match.players[1]!.seeker, true);
  // Hiders can't bonk anybody, not even a friend right next to them.
  put(match, 2, line(2) + 30, 7);
  put(match, 0, line(2) + 30, 9);
  match.players[0]!.seeker = false;
  match.bonk('c');
  match.players[0]!.seeker = true;
  assert.equal(match.players[0]!.mode, 'walk');
  assert.equal(match.players[2]!.seeker, false);
  // Seekers can't tag each other.
  put(match, 0, line(2), 5);
  put(match, 1, line(2), 7);
  run(match, 3);
  match.bonk('a');
  assert.equal(match.players[1]!.mode, 'walk');
});

test('a hider who has just got up cannot be tagged straight away', () => {
  const match = quiet('a', 'b');
  const hider = match.players[1]!;
  hider.safeUntil = match.now + 2;
  put(match, 0, line(2), 5);
  put(match, 1, line(2), 7);
  match.bonk('a');
  assert.equal(hider.seeker, false);
});

test('a seeker on a motorcycle tags a hider by riding into them', () => {
  const match = quiet('a', 'b');
  Object.assign(match.bikes[0]!, { x: line(2), z: -100, yaw: 0 });
  put(match, 0, line(2) + 2, -100);
  match.useBike('a');
  put(match, 1, line(2), -80);
  for (let i = 0; i < 80 && !match.players[1]!.seeker; i++) {
    match.steer('a', 0, 1, true, i);
    match.tick();
  }
  assert.equal(match.players[1]!.seeker, true);
});

test('a hider riding into another hider does nothing', () => {
  const match = quiet('a', 'b', 'c');
  Object.assign(match.bikes[0]!, { x: line(2), z: -100, yaw: 0 });
  put(match, 1, line(2) + 2, -100);
  match.useBike('b');
  put(match, 2, line(2), -80);
  put(match, 0, line(2) + 60, 100);
  for (let i = 0; i < 80; i++) {
    match.steer('b', 0, 1, true, i);
    match.tick();
  }
  assert.equal(match.players[2]!.seeker, false);
  assert.equal(match.players[2]!.mode, 'walk');
});

test('a bonk misses someone behind you', () => {
  const match = quiet('a', 'b');
  put(match, 0, line(2), 5);
  put(match, 1, line(2), 3);
  match.bonk('a');
  assert.equal(match.players[1]!.mode, 'walk');
});

test('a car sends you flying, high and far, and off your motorcycle', () => {
  for (const riding of [false, true]) {
    const match = new Match(['a'], seeded(3));
    while (match.phase === 'ready') match.tick();
    const car = match.traffic.cars.find((c) => !c.turn && c.speed > 8 && c.along < 15)!;
    match.traffic.cars = [car];
    const p = match.players[0]!;
    if (riding) {
      Object.assign(match.bikes[0]!, { x: p.x, z: p.z });
      match.useBike('a');
    }
    const x = car.x + Math.sin(car.yaw) * 4;
    const z = car.z + Math.cos(car.yaw) * 4;
    put(match, 0, x, z);
    let top = 0;
    for (let i = 0; i < 60; i++) {
      match.tick();
      top = Math.max(top, p.y);
    }
    assert.ok(top > 4, `only got ${top} high`);
    assert.ok(Math.hypot(p.x - x, p.z - z) > 8);
    assert.equal(p.bike, null);
  }
});

test('you can jump high enough to clear a car', () => {
  const match = quiet('a');
  match.jump('a');
  let top = 0;
  for (let i = 0; i < 20; i++) {
    match.tick();
    top = Math.max(top, match.players[0]!.y);
  }
  assert.ok(top > 1.6, `only got ${top} high`);
});

test('leaving on a motorcycle leaves the motorcycle behind', () => {
  const match = quiet('a', 'b');
  put(match, 0, match.bikes[0]!.x, match.bikes[0]!.z);
  match.useBike('a');
  match.leave('a');
  assert.equal(match.players.length, 1);
  assert.equal(match.view().bikes.length, bikeSpots.length);
});

test('traffic keeps moving for ten minutes without crashing', () => {
  const traffic = new Traffic(20, seeded(5));
  const still = new Map(traffic.cars.map((c) => [c, 0]));
  for (let i = 0; i < 12_000; i++) {
    traffic.step(0.05);
    for (const car of traffic.cars) {
      still.set(car, car.speed < 0.1 ? still.get(car)! + 0.05 : 0);
      assert.ok(still.get(car)! < 30, 'a car is stuck');
      assert.ok(Math.abs(car.x) < LIMIT && Math.abs(car.z) < LIMIT);
      const noseX = car.x + (Math.sin(car.yaw) * CAR_LENGTH) / 2;
      const noseZ = car.z + (Math.cos(car.yaw) * CAR_LENGTH) / 2;
      for (const other of traffic.cars) {
        assert.ok(other === car || !touchCar(other, noseX, noseZ, 0), `crash at step ${i}`);
      }
    }
  }
});

test('bots play whole games without getting stuck or ending up in walls', () => {
  let rode = 0;
  let tagged = 0;
  for (let seed = 1; seed <= 4; seed++) {
    const random = seeded(seed);
    const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
    const match = new Match(ids, random);
    const bots = ids.map((id) => new Bot(id, random));
    // How far each one got, to make sure nobody sat still.
    const travelled = new Map(ids.map((id) => [id, 0]));
    const last = new Map(match.players.map((p) => [p.id, { x: p.x, z: p.z }]));
    while (!match.finished) {
      for (const bot of bots) bot.think(match);
      match.tick();
      for (const p of match.players) {
        const was = last.get(p.id)!;
        travelled.set(p.id, travelled.get(p.id)! + Math.hypot(p.x - was.x, p.z - was.z));
        last.set(p.id, { x: p.x, z: p.z });
        if (p.mode === 'ride') rode++;
        assert.ok(Math.abs(p.x) <= LIMIT + 0.01 && Math.abs(p.z) <= LIMIT + 0.01 && p.y >= 0);
        assert.ok(!isBlocked(p.x, p.z, p.x, p.z, p.y + 0.31, -0.05), 'inside a building');
      }
    }
    tagged += match.players.filter((p) => p.seeker).length - 1;
    // The first seeker has nowhere to go until the countdown ends, but still gets about.
    assert.ok(Math.min(...travelled.values()) >= 30, `someone got stuck: ${[...travelled.values()]}`);
    assert.ok(match.winnerIds().length > 0);
  }
  assert.ok(rode > 0 && tagged > 0, `${rode} rides, ${tagged} tags`);
});

test('tags, crashes, and hopping on make the right sounds', () => {
  const match = quiet('a', 'b');
  const hear = (id: string, act: () => void) => {
    const before = match.view();
    act();
    return cuesFor(before, match.view(), id);
  };
  put(match, 0, match.bikes[0]!.x, match.bikes[0]!.z);
  assert.deepEqual(hear('a', () => match.useBike('a')), ['hopOn']);
  assert.deepEqual(hear('a', () => match.useBike('a')), ['hopOff']);
  put(match, 0, line(2), 5);
  put(match, 1, line(2), 7);
  const before = match.view();
  match.bonk('a');
  assert.deepEqual(cuesFor(before, match.view(), 'a'), ['swing', 'tag', 'friendFly']);
  assert.deepEqual(cuesFor(before, match.view(), 'b'), ['tag', 'fly']);
});

test('the browser’s guess stays close to the server, even with a slow connection', () => {
  const match = quiet('a');
  Object.assign(match.bikes[0]!, { x: line(2), z: -110, yaw: 0 });
  put(match, 0, line(2), -110);
  match.useBike('a');
  const self = new Self(match.view().players[0]!, 'ride');
  const LAG = 4; // Ticks for a message to get there and back.
  const waiting: [number, number][] = Array.from({ length: LAG }, () => [0, 0]);
  let worst = 0;
  const trail: { x: number; z: number }[] = [];
  for (let i = 0; i < 160; i++) {
    const move: [number, number] = [i > 70 && i < 78 ? -1 : 0, i < 140 ? 1 : -1];
    // Two unequal frames for each server tick, like a real screen.
    self.step(move, 0.02, i * 50 - 30);
    self.step(move, 0.03, i * 50);
    trail.push({ x: self.body.x, z: self.body.z });
    waiting.push(move);
    const [a, b] = waiting.shift()!;
    match.steer('a', a, b, true, i);
    match.tick();
    const view = match.view().players[0]!;
    const was = trail[i - LAG];
    if (was) worst = Math.max(worst, Math.hypot(view.x - was.x, view.z - was.z));
    self.correct(view, (i - LAG) * 50);
  }
  assert.ok(worst < 2, `drifted ${worst.toFixed(2)} apart`);
});
