import assert from 'node:assert/strict';
import { test } from 'node:test';
import { autoDrive } from '../src/driver.ts';
import { changes, fromSlab, groundFor, LAST_AGE, noHistory, POND, SPOT_AT, SPOTS, youngSpots } from '../src/history.ts';
import type { Ground } from '../src/history.ts';
import { cellAt, lawnMask } from '../src/lawn.ts';
import { angleTo, HURTS, newBody, stepMower } from '../src/physics.ts';
import type { Body, Drive } from '../src/physics.ts';
import { center, CUT, cutPoint, gap, LENGTH, pointAt } from '../src/track.ts';
import { HALF_WIDTH, HURT_SECONDS, MOWER_RADIUS, RELEASE_SPEED, SAFE_SECONDS } from '../src/tuning.ts';
import { touching } from '../src/wild.ts';
import { auto, DT, put, racing, run } from './help.ts';

const sapling = SPOTS.findIndex((p) => p.kind === 'sapling');
const where = (i: number, back = 0) => (SPOTS[i]!.kind === 'sapling' ? cutPoint(CUT.from + SPOTS[i]!.s - back, SPOTS[i]!.side) : pointAt(SPOTS[i]!.s - back, SPOTS[i]!.side));

test('all five kinds are there in the first age, and there are new spots in every age but the last', () => {
  assert.deepEqual(new Set(SPOTS.filter((p) => p.age === 0).map((p) => p.kind)), new Set(['sapling', 'flowers', 'hedge', 'nest', 'weed']));
  for (let age = 0; age < LAST_AGE; age++) assert.ok(SPOTS.some((p) => p.age === age));
  assert.ok(SPOTS.every((p) => p.age < LAST_AGE), 'a spot in the last age could never matter');
});

for (const [i, spot] of SPOTS.entries()) {
  test(`${spot.name}: whoever drives over it first gets the credit, and it never changes again`, () => {
    const match = racing(['a', 'b'], spot.age);
    for (const id of ['a', 'b']) {
      const m = match.mower(id)!;
      put(match, id, spot.kind === 'sapling' ? CUT.s0 : spot.s - 12, id === 'a' ? spot.side : -spot.side);
      if (id === 'b') continue;
      Object.assign(m, where(i, 8), { speed: 20 });
      m.s = spot.kind === 'sapling' ? CUT.s0 : m.s;
    }
    match.steer('a', 0, 1, false, 1);
    run(match, 2, () => match.history[i] !== null);
    assert.equal(match.history[i], 'a');
    assert.equal(match.view('b').spots[i], 'a');
    Object.assign(match.mower('b')!, SPOT_AT[i], { s: match.mower('a')!.s });
    match.tick();
    assert.equal(match.history[i], 'a');
  });

  test(`${spot.name}: can't be mowed in any other age`, () => {
    for (let age = 0; age <= LAST_AGE; age++) {
      if (age === spot.age) continue;
      const match = racing(['a'], age);
      const m = put(match, 'a', spot.kind === 'sapling' ? CUT.s0 : spot.s, spot.side, 5);
      Object.assign(m, SPOT_AT[i]);
      for (let n = 0; n < 10; n++) match.tick();
      assert.equal(match.history[i], null);
    }
  });

  test(`${spot.name}: what it becomes, mowed and left alone, in every age`, () => {
    for (let age = 0; age <= LAST_AGE; age++) {
      const left = groundFor(age, noHistory());
      const cut = groundFor(age, noHistory().map((_, n) => (n === i ? 'a' : null)));
      const has = (g: typeof left) => (spot.kind === 'sapling' ? !g.open : spot.kind === 'nest' || spot.kind === 'weed' ? g[spot.kind] === age - spot.age && age > spot.age : (spot.kind === 'hedge' ? g.walls : g.strips).some((w) => w.spot === i));
      assert.equal(has(cut), false, `mowed, there's nothing there in age ${age}`);
      assert.equal(has(left), age > spot.age, `left alone, it's grown by age ${age}`);
      assert.equal(youngSpots(age, noHistory()).includes(i), age === spot.age);
    }
  });

  test(`${spot.name}: the storm says what happened and who did it`, () => {
    const mowed = noHistory();
    mowed[i] = 'dave';
    const [then, now] = [changes(spot.age, noHistory()), changes(spot.age, mowed)].map((list) => list.find((c) => c.spot === i)!);
    assert.equal(then!.by, null);
    assert.equal(now!.by, 'dave');
    assert.notEqual(then!.text, now!.text);
  });
}

test('a boost strip is wider every age, and speeds you up', () => {
  const i = SPOTS.findIndex((p) => p.kind === 'flowers' && p.age === 0);
  const wide = [1, 2, 3, 4].map((age) => groundFor(age, noHistory()).strips.find((s) => s.spot === i)!.wide);
  for (let k = 1; k < 4; k++) assert.ok(wide[k]! > wide[k - 1]!);
  assert.ok(Math.abs(SPOTS[i]!.side) + wide[3]! < HALF_WIDTH, 'it stays on the track');
  assert.ok(changes(1, noHistory()).some((c) => /wider/.test(c.text)));

  const match = racing(['a'], 1);
  const m = put(match, 'a', SPOTS[i]!.s - 10, SPOTS[i]!.side, 28);
  match.steer('a', 0, 1, false, 1);
  run(match, 1);
  assert.ok(m.speed > 35, `only ${m.speed}`);
});

test('a wall stops you, and the gap beside it lets you by', () => {
  const i = SPOTS.findIndex((p) => p.kind === 'hedge' && p.age === 0);
  const match = racing(['a', 'b'], 1);
  const wall = match.ground.walls[0]!;
  const a = put(match, 'a', SPOTS[i]!.s - 10, SPOTS[i]!.side, 30);
  const b = put(match, 'b', SPOTS[i]!.s - 10, -SPOTS[i]!.side, 30);
  run(match, 0.8, undefined, () => ['a', 'b'].forEach((id) => match.steer(id, 0, 1, false, 1)));
  assert.ok(gap(SPOTS[i]!.s, a.s) < 0, 'through the wall');
  assert.ok(gap(SPOTS[i]!.s, b.s) > 4, 'the gap was blocked');
  assert.ok(fromSlab(wall, a.x, a.z) >= MOWER_RADIUS - 0.01);
});

test('mowing through a hedge slows you a little, and leaves a gap for everyone', () => {
  const i = SPOTS.findIndex((p) => p.kind === 'hedge' && p.age === 0);
  const match = racing(['a']);
  const m = put(match, 'a', SPOTS[i]!.s - 6, SPOTS[i]!.side, 28);
  match.steer('a', 0, 1, false, 1);
  run(match, 1, () => match.history[i] !== null);
  assert.ok(m.speed > 10 && m.speed < 22, `${m.speed}`);
  run(match, 0.6);
  assert.ok(gap(SPOTS[i]!.s, m.s) > 4);
});

test('a blocked shortcut is closed at both ends, and there is no grass to cut in it', () => {
  const middle = cutPoint((CUT.from + CUT.to) / 2);
  assert.equal(lawnMask(groundFor(1, noHistory()))[cellAt(middle.x, middle.z)], 0);
  const mowed = noHistory();
  mowed[sapling] = 'a';
  assert.equal(lawnMask(groundFor(1, mowed))[cellAt(middle.x, middle.z)], 1);
  for (const [d, back] of [[CUT.from - 6, 0], [CUT.to + 6, Math.PI]] as const) {
    const match = racing(['a'], 1);
    const m = put(match, 'a', d < 60 ? CUT.s0 : CUT.s1);
    Object.assign(m, cutPoint(d), { speed: 25 });
    m.yaw += back;
    match.steer('a', 0, 1, false, 1);
    let deepest = 0;
    run(match, 1, undefined, () => { deepest = Math.max(deepest, Math.abs(gapSide(m.x, m.z, m.s))); });
    assert.ok(deepest <= HALF_WIDTH, `got ${deepest} from the middle`);
  }
});
function gapSide(x: number, z: number, s: number): number {
  const c = center(s);
  return Math.hypot(x - c.x, z - c.z);
}

/**
 * Drives one lap of every different track an age can have: 4,096 of them in the last one. Tracks are
 * the same until the first spot that differs, so it only drives each stretch once for each history
 * that matters by then: a bit before each spot, it carries on both with it mowed and with it left.
 * Whatever's alive hits the mower as it would in a match. Returns how many laps there were, and the longest.
 */
function everyTrack(age: number, seconds: number, drive: (b: Body, s: number, ground: Ground, cut: boolean) => Drive, cuts: boolean[]) {
  const old = SPOTS.flatMap((spot, i) => (spot.age < age ? [{ i, from: (spot.kind === 'sapling' ? 270 : spot.s) - 60 }] : [])).sort((a, b) => a.from - b.from);
  let laps = 0;
  let longest = 0;
  const go = (b: Body, s: number, progress: number, clock: number, safe: number, history: (string | null)[], next: number, cut: boolean) => {
    const ground = groundFor(age, history);
    while (progress < LENGTH) {
      const spot = old[next];
      if (spot && progress >= spot.from) {
        const left = history.map((by, i) => (i === spot.i ? null : by));
        go({ ...b }, s, progress, clock, safe, left, next + 1, false);
        // Only an open shortcut is worth trying both ways.
        for (const way of SPOTS[spot.i]!.kind === 'sapling' ? cuts : [cut]) go({ ...b }, s, progress, clock, safe, history, next + 1, way);
        return;
      }
      const to = stepMower(b, drive(b, s, ground, cut), ground, DT, s);
      progress += gap(s, to);
      s = to;
      clock += DT;
      safe -= DT;
      const wild = safe > 0 ? null : touching(ground, clock, b.x, b.z);
      if (wild) {
        Object.assign(b, { hurt: HURT_SECONDS, how: wild === 'animal' ? HURTS.spin : HURTS.slow });
        safe = HURT_SECONDS + SAFE_SECONDS;
      }
      assert.ok(clock < seconds, `stuck at ${s} with ${ground.key}, cut: ${cut}`);
    }
    laps++;
    longest = Math.max(longest, clock);
  };
  // What's still to come counts as mowed until it's near.
  go(newBody(pointAt(0, 0), RELEASE_SPEED), 0, 0, 0, 0, SPOTS.map(() => 'x'), 0, false);
  return { laps, longest };
}

test('every combination of spots leaves a track that can be finished, in every age', () => {
  for (let age = 1; age <= LAST_AGE; age++) {
    const { laps } = everyTrack(age, 55, (b, s, ground, cut) => autoDrive(b, s, ground, noHistory(), { cut }), [false, true]);
    // Half of them have the shortcut open, and those are driven both ways.
    assert.equal(laps, 1.5 * 2 ** SPOTS.filter((p) => p.age < age).length);
  }
});

test('nobody can get stuck: a driver who only ever holds go gets round every version of the last age', () => {
  const { laps } = everyTrack(LAST_AGE, 175, () => ({ steer: 0, gas: 1, drift: false }), [false]);
  assert.equal(laps, 2 ** SPOTS.length);
});

test('they get round in a real race too, with everything left alone and with everything mowed', () => {
  for (const history of [noHistory(), SPOTS.map(() => 'x')]) {
    for (let age = 1; age <= LAST_AGE; age++) {
      const match = racing(['a'], age, history);
      const took = run(match, 70, () => match.phase !== 'play', () => auto(match, { a: {} }));
      assert.ok(took < 50, `${took} s in age ${age}`);
    }
  }
});

test('there is always at least a mower and a half of room beside a wall', () => {
  for (const wall of groundFor(LAST_AGE, noHistory()).walls) {
    const spot = SPOTS[wall.spot]!;
    const inner = Math.abs(Math.abs(spot.side) - spot.wide);
    assert.ok(HALF_WIDTH - inner > MOWER_RADIUS * 6);
    assert.ok(Math.abs(spot.side) + spot.wide > HALF_WIDTH, 'there is no way round behind it');
  }
});

test('spots are spread out, away from the pond and the start', () => {
  const at = SPOTS.map((p) => (p.kind === 'sapling' ? CUT.s0 + p.s : p.s));
  for (const [i, s] of at.entries()) {
    assert.ok(s > 60 && s < LENGTH - 60);
    assert.ok(Math.abs(gap(s, POND.s)) > 40);
    for (const other of at.slice(i + 1)) assert.ok(Math.abs(gap(s, other)) > 40);
  }
});

test('the track never doubles back on itself in one step', () => {
  for (let s = 0; s < LENGTH; s += 5) assert.ok(Math.abs(angleTo(center(s).yaw, center(s + 5).yaw)) < 0.4);
});
