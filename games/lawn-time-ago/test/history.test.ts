import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURSES } from '../src/courses.ts';
import { autoDrive } from '../src/driver.ts';
import { changes, fromSlab, groundFor, LAST_AGE, noHistory, youngSpots } from '../src/history.ts';
import type { Ground } from '../src/history.ts';
import { cellAt, lawnMask } from '../src/lawn.ts';
import { angleTo, HURTS, newBody, stepMower } from '../src/physics.ts';
import type { Body, Drive } from '../src/physics.ts';
import { HALF_WIDTH, HURT_SECONDS, MOWER_RADIUS, RELEASE_SPEED, SAFE_SECONDS } from '../src/tuning.ts';
import { touching } from '../src/wild.ts';
import { auto, DT, put, racing, run } from './help.ts';

for (const course of COURSES) {
  const { name, track, spots, spotAt, ponds } = course;
  const race = (ids: string[], age = 0, history: (string | null)[] = []) => racing(ids, age, history, [course.number]);
  const where = (i: number, back = 0) => (spots[i]!.kind === 'sapling' ? track.cutPoint(track.cut.from + spots[i]!.s - back, spots[i]!.side) : track.pointAt(spots[i]!.s - back, spots[i]!.side));

  test(`${name}: all five kinds are there in the first age, and there are new spots in every age but the last`, () => {
    assert.deepEqual(new Set(spots.filter((p) => p.age === 0).map((p) => p.kind)), new Set(['sapling', 'flowers', 'hedge', 'nest', 'weed']));
    for (let age = 0; age < LAST_AGE; age++) assert.ok(spots.some((p) => p.age === age));
    assert.ok(spots.every((p) => p.age < LAST_AGE), 'a spot in the last age could never matter');
  });

  for (const [i, spot] of spots.entries()) {
    test(`${name}, ${spot.name}: whoever drives over it first gets the credit, and it never changes again`, () => {
      const match = race(['a', 'b'], spot.age);
      for (const id of ['a', 'b']) {
        const m = match.mower(id)!;
        put(match, id, spot.kind === 'sapling' ? track.cut.s0 : spot.s - 12, id === 'a' ? spot.side : -spot.side);
        if (id === 'b') continue;
        Object.assign(m, where(i, 8), { speed: 20 });
        m.s = spot.kind === 'sapling' ? track.cut.s0 : m.s;
      }
      match.steer('a', 0, 1, false, 1);
      run(match, 2, () => match.history[i] !== null);
      assert.equal(match.history[i], 'a');
      assert.equal(match.view('b').spots[i], 'a');
      Object.assign(match.mower('b')!, spotAt[i], { s: match.mower('a')!.s });
      match.tick();
      assert.equal(match.history[i], 'a');
    });

    test(`${name}, ${spot.name}: can't be mowed in any other age`, () => {
      for (let age = 0; age <= LAST_AGE; age++) {
        if (age === spot.age) continue;
        const match = race(['a'], age);
        const m = put(match, 'a', spot.kind === 'sapling' ? track.cut.s0 : spot.s, spot.side, 5);
        Object.assign(m, spotAt[i]);
        for (let n = 0; n < 10; n++) match.tick();
        assert.equal(match.history[i], null);
      }
    });

    test(`${name}, ${spot.name}: what it becomes, mowed and left alone, in every age`, () => {
      for (let age = 0; age <= LAST_AGE; age++) {
        const left = groundFor(course, age, noHistory(course));
        const cut = groundFor(course, age, noHistory(course).map((_, n) => (n === i ? 'a' : null)));
        const has = (g: typeof left) => (spot.kind === 'sapling' ? !g.open : spot.kind === 'nest' || spot.kind === 'weed' ? g[spot.kind] === age - spot.age && age > spot.age : (spot.kind === 'hedge' ? g.walls : g.strips).some((w) => w.spot === i));
        assert.equal(has(cut), false, `mowed, there's nothing there in age ${age}`);
        assert.equal(has(left), age > spot.age, `left alone, it's grown by age ${age}`);
        assert.equal(youngSpots(course, age, noHistory(course)).includes(i), age === spot.age);
      }
    });

    test(`${name}, ${spot.name}: the storm says what happened and who did it`, () => {
      const mowed = noHistory(course);
      mowed[i] = 'dave';
      const [then, now] = [changes(course, spot.age, noHistory(course)), changes(course, spot.age, mowed)].map((list) => list.find((c) => c.spot === i)!);
      assert.equal(then!.by, null);
      assert.equal(now!.by, 'dave');
      assert.notEqual(then!.text, now!.text);
    });
  }

  test(`${name}: a boost strip is wider every age, and speeds you up`, () => {
    const i = spots.findIndex((p) => p.kind === 'flowers' && p.age === 0);
    const wide = [1, 2, 3, 4].map((age) => groundFor(course, age, noHistory(course)).strips.find((s) => s.spot === i)!.wide);
    for (let k = 1; k < 4; k++) assert.ok(wide[k]! > wide[k - 1]!);
    assert.ok(Math.abs(spots[i]!.side) + wide[3]! < HALF_WIDTH, 'it stays on the track');
    assert.ok(changes(course, 1, noHistory(course)).some((c) => /wider/.test(c.text)));

    const match = race(['a'], 1);
    const m = put(match, 'a', spots[i]!.s - 10, spots[i]!.side, 28);
    match.steer('a', 0, 1, false, 1);
    run(match, 1);
    assert.ok(m.speed > 35, `only ${m.speed}`);
  });

  test(`${name}: a wall stops you, and the gap beside it lets you by`, () => {
    const i = spots.findIndex((p) => p.kind === 'hedge' && p.age === 0);
    const match = race(['a', 'b'], 1);
    const wall = match.ground.walls[0]!;
    const a = put(match, 'a', spots[i]!.s - 10, spots[i]!.side, 30);
    const b = put(match, 'b', spots[i]!.s - 10, -spots[i]!.side, 30);
    run(match, 0.8, undefined, () => ['a', 'b'].forEach((id) => match.steer(id, 0, 1, false, 1)));
    assert.ok(track.gap(spots[i]!.s, a.s) < 0, 'through the wall');
    assert.ok(track.gap(spots[i]!.s, b.s) > 4, 'the gap was blocked');
    assert.ok(fromSlab(wall, a.x, a.z) >= MOWER_RADIUS - 0.01);
  });

  test(`${name}: mowing through a hedge slows you a little, and leaves a gap for everyone`, () => {
    const i = spots.findIndex((p) => p.kind === 'hedge' && p.age === 0);
    const match = race(['a']);
    const m = put(match, 'a', spots[i]!.s - 6, spots[i]!.side, 28);
    match.steer('a', 0, 1, false, 1);
    run(match, 1, () => match.history[i] !== null);
    assert.ok(m.speed > 10 && m.speed < 22, `${m.speed}`);
    run(match, 0.6);
    assert.ok(track.gap(spots[i]!.s, m.s) > 4);
  });

  test(`${name}: a blocked shortcut is closed at both ends, and there is no grass to cut in it`, () => {
    const middle = track.cutPoint((track.cut.from + track.cut.to) / 2);
    assert.equal(lawnMask(groundFor(course, 1, noHistory(course)))[cellAt(middle.x, middle.z)], 0);
    const mowed = noHistory(course);
    mowed[course.sapling] = 'a';
    assert.equal(lawnMask(groundFor(course, 1, mowed))[cellAt(middle.x, middle.z)], 1);
    for (const [d, back] of [[track.cut.from - 6, 0], [track.cut.to + 6, Math.PI]] as const) {
      const match = race(['a'], 1);
      const m = put(match, 'a', d < 60 ? track.cut.s0 : track.cut.s1);
      Object.assign(m, track.cutPoint(d), { speed: 25 });
      m.yaw += back;
      match.steer('a', 0, 1, false, 1);
      let deepest = 0;
      run(match, 1, undefined, () => { deepest = Math.max(deepest, Math.abs(gapSide(m.x, m.z, m.s))); });
      assert.ok(deepest <= HALF_WIDTH, `got ${deepest} from the middle`);
    }
  });
  function gapSide(x: number, z: number, s: number): number {
    const c = track.center(s);
    return Math.hypot(x - c.x, z - c.z);
  }

  /**
   * Drives one lap of every different track an age can have: 4,096 of them in the last one, with
   * none left out. Tracks are the same until the first spot that differs, so it only drives each
   * stretch once for each history that matters by then: a bit before each spot, it carries on both
   * with it mowed and with it left. And once two of them are past what differed, and get to the next
   * spot at the same place, speed and heading, the rest of the lap is the same for both, so it's
   * driven once and counts for both.
   * Whatever's alive hits the mower as it would in a match. Returns how many laps there were, and the longest.
   */
  function everyTrack(age: number, seconds: number, drive: (b: Body, s: number, ground: Ground, cut: boolean) => Drive, cuts: boolean[]) {
    const { s0, s1 } = track.cut;
    const old = spots
      .flatMap((spot, i) => {
        if (spot.age >= age) return [];
        const [first, last] = spot.kind === 'sapling' ? [s0 - 60, s1] : [spot.s, spot.s];
        // It's on the way from here to here.
        return [{ i, from: first - 60, to: last + 30 }];
      })
      .sort((a, b) => a.from - b.from);
    const alive = old.filter(({ i }) => i === course.nest || i === course.weed);
    /** The rest of the lap from each spot, for each way of getting there: how many laps it makes, and how long the longest takes. */
    const driven = new Map<string, { laps: number; longest: number }>();
    const go = (b: Body, s: number, progress: number, clock: number, safe: number, history: (string | null)[], next: number, cut: boolean): { laps: number; longest: number } => {
      const ground = groundFor(course, age, history);
      const began = clock;
      while (progress < track.length) {
        const spot = old[next];
        if (spot && progress >= spot.from) {
          // Everything that makes a difference to the rest of the lap. Where the wanderers and the vines are depends on the time.
          const near = (n: number, by: number) => Math.round(n / by);
          const key = [
            next, near(progress, 0.5), near(track.locate(b.x, b.z, s).side, 0.1), near(b.yaw, 0.02), near(b.speed, 0.25), near(Math.hypot(b.kx, b.kz), 0.1), near(b.boost, 0.05), near(b.hurt, 0.05), b.how, near(Math.max(0, safe), 0.05),
            alive.some(({ to }) => to > progress) ? near(clock, 0.1) : '',
            ...old.slice(0, next).map((o) => (o.to > progress ? `${history[o.i] ? 'x' : 'o'}${cut}` : '')),
          ].join(' ');
          let rest = driven.get(key);
          if (!rest) {
            const left = history.map((by, i) => (i === spot.i ? null : by));
            const ways = [go({ ...b }, s, progress, clock, safe, left, next + 1, false)];
            // Only an open shortcut is worth trying both ways.
            for (const way of spots[spot.i]!.kind === 'sapling' ? cuts : [cut]) ways.push(go({ ...b }, s, progress, clock, safe, history, next + 1, way));
            rest = { laps: ways.reduce((sum, w) => sum + w.laps, 0), longest: Math.max(...ways.map((w) => w.longest)) };
            driven.set(key, rest);
          }
          assert.ok(clock + rest.longest < seconds, `${clock + rest.longest} s with ${ground.key}`);
          return { laps: rest.laps, longest: clock - began + rest.longest };
        }
        const to = stepMower(b, drive(b, s, ground, cut), ground, DT, s);
        progress += track.gap(s, to);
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
      return { laps: 1, longest: clock - began };
    };
    // What's still to come counts as mowed until it's near.
    return go(newBody(track.pointAt(0, 0), RELEASE_SPEED), 0, 0, 0, 0, spots.map(() => 'x'), 0, false);
  }

  test(`${name}: every combination of spots leaves a track that can be finished, in every age`, () => {
    for (let age = 1; age <= LAST_AGE; age++) {
      const { laps } = everyTrack(age, 105, (b, s, ground, cut) => autoDrive(b, s, ground, noHistory(course), { cut }), [false, true]);
      // Half of them have the shortcut open, and those are driven both ways.
      assert.equal(laps, 1.5 * 2 ** spots.filter((p) => p.age < age).length);
    }
  });

  test(`${name}: nobody can get stuck: a driver who only ever holds go gets round every version of the last age`, () => {
    const { laps } = everyTrack(LAST_AGE, 295, () => ({ steer: 0, gas: 1, drift: false }), [false]);
    assert.equal(laps, 2 ** spots.length);
  });

  test(`${name}: they get round in a real race too, with everything left alone and with everything mowed`, () => {
    for (const history of [noHistory(course), spots.map(() => 'x')]) {
      for (let age = 1; age <= LAST_AGE; age++) {
        const match = race(['a'], age, history);
        const took = run(match, 130, () => match.phase !== 'play', () => auto(match, { a: {} }));
        assert.ok(took < 95, `${took} s in age ${age}`);
      }
    }
  });

  test(`${name}: there is always at least a mower and a half of room beside a wall`, () => {
    for (const wall of groundFor(course, LAST_AGE, noHistory(course)).walls) {
      const spot = spots[wall.spot]!;
      const inner = Math.abs(Math.abs(spot.side) - spot.wide);
      assert.ok(HALF_WIDTH - inner > MOWER_RADIUS * 6);
      assert.ok(Math.abs(spot.side) + spot.wide > HALF_WIDTH, 'there is no way round behind it');
    }
  });

  test(`${name}: spots are spread out, away from the ponds and the start`, () => {
    const at = spots.map((p) => (p.kind === 'sapling' ? track.cut.s0 + p.s : p.s));
    for (const [i, s] of at.entries()) {
      assert.ok(s > 60 && s < track.length - 60);
      for (const pond of ponds) assert.ok(Math.abs(track.gap(s, pond.s)) > 40);
      for (const other of at.slice(i + 1)) assert.ok(Math.abs(track.gap(s, other)) > 40);
    }
  });

  test(`${name}: the track never doubles back on itself in one step`, () => {
    for (let s = 0; s < track.length; s += 5) assert.ok(Math.abs(angleTo(track.center(s).yaw, track.center(s + 5).yaw)) < 0.4);
  });
}
