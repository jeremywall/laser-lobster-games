import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURSES } from '../src/courses.ts';
import { LAST_AGE, noHistory } from '../src/history.ts';
import { fromMower, Match } from '../src/match.ts';
import {
  BREAK_SECONDS, DONE_SECONDS, DUNK_SECONDS, GRASS_POINTS, LAST_CHANCE_SECONDS, MAX_AGE_SECONDS, PICK_SECONDS, PLACE_POINTS, READY_SECONDS, RELEASE_GAP, RELEASE_SPEED, SET_SECONDS, STORM_SECONDS,
  STUCK_SECONDS,
} from '../src/tuning.ts';
import { auto, course, DT, put, racing, run, pond } from './help.ts';

const { track } = course;
const near = (a: number, b: number, by = 0.11) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const ids = (match: Match) => match.order().map((m) => m.id);

test('nobody moves during the countdown', () => {
  const match = new Match(['a', 'b']);
  const before = { ...match.mower('a')! };
  match.steer('a', 0, 1, false, 1);
  const took = run(match, 30, () => match.phase === 'play');
  near(took, PICK_SECONDS + READY_SECONDS, 0.16);
  assert.deepEqual([match.mower('a')!.x, match.mower('a')!.z], [before.x, before.z]);
});

test('a lap takes about 80 seconds, and a whole race goes through five ages, in about 7 and a half minutes', () => {
  const match = racing(['a']);
  const laps: number[] = [];
  for (let age = 0; age <= LAST_AGE; age++) {
    assert.equal(match.age, age);
    laps.push(run(match, 180, () => match.phase !== 'play', () => auto(match, { a: { cut: true } })));
    run(match, 20, () => match.phase === 'play' || match.phase === 'done');
  }
  assert.equal(laps.length, 5);
  for (const lap of laps) assert.ok(lap > 72 && lap < 88, laps.join(' '));
  const all = laps.reduce((a, b) => a + b) + (STORM_SECONDS + SET_SECONDS) * 4;
  assert.ok(all > 420 && all < 480, `${all} s in all`);
  assert.equal(match.phase, 'done');
  assert.deepEqual(match.winnerIds(), ['a']);
  near(run(match, 30, () => match.finished), DONE_SECONDS, 0.3);
});

test('the storm keeps everyone’s order and closes the gaps', () => {
  const match = racing(['a', 'b', 'c', 'd']);
  put(match, 'c', track.length - 3, 0, 30);
  put(match, 'a', 1000);
  put(match, 'd', 400);
  put(match, 'b', 60);
  run(match, 1, () => match.phase === 'storm', () => match.steer('c', 0, 1, false, 1));
  assert.equal(match.phase, 'storm');
  assert.equal(match.age, 0, 'still the old age, for showing what changed');
  assert.deepEqual(ids(match), ['c', 'a', 'd', 'b']);
  near(run(match, 10, () => match.phase !== 'storm'), STORM_SECONDS);
  assert.deepEqual([match.phase, match.age, match.clock], ['set', 1, SET_SECONDS]);
  assert.deepEqual(ids(match), ['c', 'a', 'd', 'b']);
  near(run(match, 10, () => match.phase !== 'set'), SET_SECONDS);
  assert.deepEqual([match.phase, match.age, match.clock], ['play', 1, 0]);
  assert.deepEqual(ids(match), ['c', 'a', 'd', 'b']);
  assert.deepEqual(match.view('a').mowers.map((m) => m.place), [2, 4, 1, 3]);

  // Out they come, half a second apart, all from the same line.
  const out = new Map<string, number>();
  let clock = 0;
  for (const id of ['a', 'b', 'c', 'd']) match.steer(id, 0, 1, false, 1);
  while (out.size < 4 && clock < 5) {
    for (const m of match.mowers) if (m.hold === 0 && !out.has(m.id)) out.set(m.id, clock);
    match.tick();
    clock += DT;
  }
  assert.deepEqual([...out.keys()], ['c', 'a', 'd', 'b']);
  [...out.values()].forEach((t, i) => near(t, i * RELEASE_GAP, 0.06));
  run(match, 2);
  assert.deepEqual(ids(match), ['c', 'a', 'd', 'b']);
  const at = match.order().map((m) => m.progress);
  for (let i = 1; i < 4; i++) assert.ok(at[i - 1]! - at[i]! > 8 && at[i - 1]! - at[i]! < 22, at.join(' '));
});

for (const { name, number, track: loop } of COURSES) {
  const everyone = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  /** Eight people as the storm clears, a in front and h last. */
  const lined = (age = 1) => {
    const match = racing(everyone, age - 1, [], [number]);
    everyone.forEach((id, i) => put(match, id, loop.length - 1 - i * 40, 0, 30));
    match.steer('a', 0, 1, false, 1);
    run(match, 20, () => match.phase === 'set');
    assert.deepEqual([match.phase, match.age], ['set', age]);
    return match;
  };

  test(`${name}: after every storm nobody can do anything for 3 seconds, whatever they hold`, () => {
    for (let age = 1; age <= LAST_AGE; age++) {
      const match = lined(age);
      for (const id of everyone) Object.assign(match.mower(id)!, { held: 'lance', bag: 1 });
      const where = () => match.mowers.map((m) => [m.id, m.x, m.z, m.yaw, m.speed, m.held, m.bag, m.hits, m.cut, m.boost]);
      const before = where();
      let ticks = 0;
      for (; match.phase === 'set'; ticks++) {
        assert.deepEqual(where(), before);
        for (const id of everyone) {
          match.steer(id, 0.5, 1, true, 1);
          match.spray(id);
          match.use(id);
        }
        match.tick();
      }
      near(ticks * DT, SET_SECONDS, 0.001);
      assert.deepEqual([match.phase, match.clock, match.things.length, match.lawn.log.length], ['play', 0, 0, 0], 'the age begins at Go');
      assert.deepEqual(where().map((m) => m.slice(5)), before.map((m) => m.slice(5)));
    }
  });

  test(`${name}: they wait in their order without overlapping, and cross the line half a second apart at speed`, () => {
    const match = lined();
    const apart = (all: { x: number; z: number }[]) => Math.min(...all.flatMap((m, i) => all.slice(i + 1).map((o) => Math.hypot(m.x - o.x, m.z - o.z))));
    assert.deepEqual(ids(match), everyone);
    assert.deepEqual(match.view('a').mowers.map((m) => m.place), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.ok(apart(match.mowers) > 5, `${apart(match.mowers)} apart`);
    // The camera is 10 or so behind, so there's nobody between it and the mower it's on.
    for (const m of match.mowers) for (const o of match.mowers) {
      const { ahead, right } = fromMower(m, o.x, o.z);
      assert.ok(o === m || ahead > -1 || ahead < -13 || Math.abs(right) > 5, `${o.id} is in the way of ${m.id}'s camera`);
    }
    const back = match.mowers.map((m) => -m.progress);
    assert.ok(back[0] === 0 && back.every((d, i) => i === 0 || d >= back[i - 1]!) && back[7]! < 25, back.join(' '));
    for (const id of everyone) match.steer(id, 0, 1, false, 1);
    run(match, 5, () => match.phase === 'play');
    match.putBoxes([]);
    let clock = 0;
    const out: string[] = [];
    let last = match.mowers.map((m) => ({ ...m }));
    for (; clock < 4; clock += DT) {
      for (const [i, m] of match.mowers.entries()) {
        const was = last[i]!;
        // Rolling up to the line, not jumping there.
        assert.ok(was.hold === 0 || Math.hypot(m.x - was.x, m.z - was.z) < 1.1, `${m.id} jumped at ${clock}`);
        assert.ok(m.hold === 0 || m.progress <= 0, 'nobody is over the line early');
        if (m.hold > 0 || out.includes(m.id)) continue;
        out.push(m.id);
        near(clock, (out.length - 1) * RELEASE_GAP, 0.001);
        const at = loop.pointAt(0, [-3, 3, -9, 9][i % 4]!);
        assert.deepEqual([m.x, m.z, m.yaw, m.speed, m.progress, m.s], [at.x, at.z, at.yaw, RELEASE_SPEED, 0, 0]);
      }
      assert.ok(apart(match.mowers) > 4, `${apart(match.mowers)} apart at ${clock}`);
      assert.deepEqual(ids(match), everyone);
      last = match.mowers.map((m) => ({ ...m }));
      match.tick();
    }
    assert.deepEqual(out, everyone);
    assert.ok(match.mowers.every((m) => m.bumps === 0));
  });
}

test('on your own you wait in the middle of the line, and are off at Go', () => {
  const match = racing(['a']);
  put(match, 'a', track.length - 1, 0, 30);
  run(match, 20, () => match.phase === 'set');
  const m = match.mower('a')!;
  const at = track.pointAt(0, 0);
  assert.deepEqual([m.x, m.z, m.speed], [at.x, at.z, 0]);
  run(match, 20, () => match.phase === 'play');
  assert.deepEqual([m.speed, m.hold], [RELEASE_SPEED, 0]);
});

test('someone in the pond when the storm comes is out of it for the next age', () => {
  const match = racing(['a', 'b']);
  put(match, 'a', track.length - 2, 0, 30);
  Object.assign(match.mower('b')!, { x: pond.x, z: pond.z, s: pond.s });
  match.tick();
  assert.ok(match.mower('b')!.dunk > 0);
  run(match, 10, () => match.age === 1);
  assert.equal(match.mower('b')!.dunk, 0);
  near(track.gap(0, match.mower('b')!.s), 0, 1);
});

test('driving backward over the line, or round the wrong way, is no lap', () => {
  const match = racing(['a']);
  const m = put(match, 'a', 10, 0, 0);
  m.yaw += Math.PI;
  run(match, 3, undefined, () => match.steer('a', 0, 1, false, 1));
  assert.ok(m.progress < -40, `${m.progress}`);
  assert.equal(match.phase, 'play');
  // All the way back round to the line, and forward over it again: still no lap.
  m.progress = -track.length + 5;
  Object.assign(m, track.pointAt(5, 0), { s: 5, speed: 0 });
  m.yaw += Math.PI;
  run(match, 2, undefined, () => match.steer('a', 0, 1, false, 1));
  assert.ok(m.progress < -track.length);
  m.yaw += Math.PI;
  run(match, 4, undefined, () => match.steer('a', 0, 1, false, 1));
  assert.equal(match.phase, 'play');
  assert.ok(m.progress < 0);
});

test('going in and out of the shortcut, either way, never gains anything', () => {
  const match = racing(['a']);
  const m = put(match, 'a', 290, 6, 0);
  const check = () => { near(track.gap(0, m.s) < 0 ? m.progress - track.length : m.progress, track.gap(0, m.s) < 0 ? track.gap(0, m.s) : m.s, 0.01); };
  let turn = 0;
  let biggest = 0;
  let last = m.progress;
  // Wander about at random round the mouth of it.
  let seed = 3;
  const random = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
  run(match, 170, undefined, () => {
    if (random() < 0.05) turn = random() * 2 - 1;
    match.steer('a', turn, random() < 0.2 ? -1 : 1, random() < 0.3, 1);
    biggest = Math.max(biggest, Math.abs(m.progress - last));
    last = m.progress;
    if (match.phase === 'play' && m.progress > 0 && m.progress < track.length) check();
  });
  assert.ok(biggest < 45, `jumped ${biggest}`);
});

test('a mower in the shortcut is always somewhere between its two ends', () => {
  const match = racing(['a']);
  let from = 0;
  let last = 0;
  run(match, 40, () => match.phase !== 'play', () => {
    auto(match, { a: { cut: true } });
    const { progress } = match.mower('a')!;
    if (progress > 250 && progress < 560) {
      assert.ok(progress >= last - 0.5, `went back from ${last} to ${progress}`);
      assert.ok(from === 0 || progress - last < 9, `jumped from ${last} to ${progress}`);
      from = 1;
    }
    last = progress;
  });
});

test('the last lap ends the race: 35 seconds for everyone else, who are placed by how far they got', () => {
  const match = racing(['a', 'b', 'c', 'd'], LAST_AGE);
  put(match, 'a', 700);
  put(match, 'b', track.length - 20, 0, 30);
  put(match, 'c', 300);
  put(match, 'd', track.length - 60, 4, 30);
  for (const id of ['b', 'd']) match.steer(id, 0, 1, false, 1);
  run(match, 5, () => match.mower('b')!.finishedAt >= 0);
  assert.equal(match.phase, 'play');
  const took = run(match, 60, () => match.phase === 'done');
  near(took, LAST_CHANCE_SECONDS, 0.2);
  assert.deepEqual(ids(match), ['b', 'd', 'a', 'c']);
  assert.ok(match.mower('d')!.finishedAt > match.mower('b')!.finishedAt);
  assert.equal(match.mower('a')!.finishedAt, -1);
  assert.deepEqual(match.results!.map((r) => r.forPlace).sort((a, b) => b - a), PLACE_POINTS.slice(0, 4));
});

test('it ends straight away once everyone is home', () => {
  const match = racing(['a', 'b'], LAST_AGE);
  put(match, 'a', track.length - 4, 4, 30);
  put(match, 'b', track.length - 8, -4, 30);
  run(match, 3, () => match.phase === 'done', () => ['a', 'b'].forEach((id) => match.steer(id, 0, 1, false, 1)));
  assert.equal(match.phase, 'done');
  assert.deepEqual(ids(match), ['a', 'b']);
});

test('two over the line in the same tick are still told apart', () => {
  const match = racing(['a', 'b'], LAST_AGE);
  put(match, 'a', track.length - 1, 5, 30);
  put(match, 'b', track.length - 0.3, -5, 30);
  match.tick();
  assert.deepEqual(ids(match), ['b', 'a']);
});

test('if nobody moves, the storm comes anyway, and the race still ends', () => {
  const match = racing(['a', 'b']);
  near(run(match, 999, () => match.phase === 'storm'), MAX_AGE_SECONDS, 0.2);
  run(match, 1999, () => match.phase === 'done');
  assert.equal(match.age, LAST_AGE);
  assert.equal(match.results!.length, 2);
});

/** A finished race with these places and amounts of grass. */
function ended(cut: Record<string, number>): Match {
  const names = Object.keys(cut);
  const match = racing(names, LAST_AGE);
  names.forEach((id, i) => {
    put(match, id, track.length + 5);
    Object.assign(match.mower(id)!, { finishedAt: 100 + i, cut: cut[id] });
  });
  match.tick();
  assert.equal(match.phase, 'done');
  return match;
}

test('points for places, and a bonus for the most grass', () => {
  const match = ended({ a: 10, b: 50, c: 40, d: 30, e: 5, f: 4, g: 3, h: 2 });
  const by = Object.fromEntries(match.results!.map((r) => [r.id, r]));
  assert.deepEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((id) => by[id]!.forPlace), [10, 8, 6, 5, 4, 3, 2, 1]);
  assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map((id) => by[id]!.forGrass), [0, 4, 2, 1, 0]);
  assert.deepEqual(match.results!.map((r) => [r.id, r.total]).slice(0, 3), [['b', 12], ['a', 10], ['c', 8]]);
  assert.deepEqual(match.winnerIds(), ['b']);
});

test('a tie is a shared win, and the same grass is the same bonus', () => {
  // 10 + 2 and 8 + 4.
  assert.deepEqual(ended({ a: 20, b: 30, c: 1 }).winnerIds().sort(), ['a', 'b']);
  const same = ended({ a: 30, b: 30, c: 10, d: 0 }).results!;
  assert.deepEqual(['a', 'b', 'c', 'd'].map((id) => same.find((r) => r.id === id)!.forGrass), [GRASS_POINTS[0], GRASS_POINTS[0], GRASS_POINTS[2], 0]);
});

test('the pond: about 2 seconds, then back on the track, no further on than before', () => {
  const match = racing(['a']);
  const m = put(match, 'a', pond.s - 14, -11, 30);
  match.steer('a', 0, 1, false, 1);
  run(match, 2, () => m.dunk > 0);
  assert.ok(m.dunk > 0, 'missed the pond');
  const before = m.progress;
  near(run(match, 5, () => m.dunk === 0), DUNK_SECONDS);
  assert.ok(Math.hypot(m.x - pond.x, m.z - pond.z) > pond.r + 2);
  assert.ok(m.progress <= before + 0.01);
  run(match, 1);
  assert.ok(m.speed > 10 && m.dunk === 0, 'off again');
});

test('someone who can’t get anywhere is put back on the track', () => {
  const match = racing(['a'], 1, noHistory(course));
  const m = put(match, 'a', 600);
  // Held against nothing at all, which no real wall can manage.
  const pin = { x: m.x, z: m.z };
  m.x += 9;
  pin.x += 9;
  let moved = false;
  run(match, STUCK_SECONDS + 1, () => moved, () => {
    match.steer('a', 0, 1, false, 1);
    if (Math.hypot(m.x - pin.x, m.z - pin.z) > 3) moved = true;
    else Object.assign(m, pin, { speed: 0 });
  });
  assert.ok(moved);
});

test('mowers knock each other aside, and a good shove reaches the pond', () => {
  const match = racing(['a', 'b']);
  const b = put(match, 'b', pond.s - 4, -2, 0);
  const a = put(match, 'a', pond.s - 4, 5, 0);
  a.yaw = Math.atan2(b.x - a.x, b.z - a.z);
  a.speed = 30;
  match.steer('a', 0, 1, false, 1);
  const before = { x: b.x, z: b.z };
  run(match, 2, () => b.dunk > 0);
  assert.ok(b.bumps > 0 && a.bumps > 0);
  assert.ok(Math.hypot(b.x - before.x, b.z - before.z) > 3 && b.dunk > 0, 'b stayed dry');
});

test('drifting round a corner earns a boost when you let go', () => {
  const boost = (seconds: number) => {
    const match = racing(['a']);
    const m = put(match, 'a', 20, -11, 28);
    match.steer('a', 0.4, 1, true, 1);
    run(match, seconds);
    assert.equal(m.drift, 1);
    match.steer('a', 0, 1, false, 2);
    match.tick();
    assert.equal(m.drift, 0);
    return m.boost;
  };
  assert.equal(boost(0.2), 0);
  const [small, big] = [boost(0.5), boost(1)];
  assert.ok(small > 0 && big > small, `${small} ${big}`);
});

test('drift needs speed and steering', () => {
  const match = racing(['a']);
  const m = put(match, 'a', 20, 0, 5);
  match.steer('a', 1, 0, true, 1);
  match.tick();
  assert.equal(m.drift, 0);
  m.speed = 28;
  match.steer('a', 0, 1, true, 1);
  match.tick();
  assert.equal(m.drift, 0);
});

test('someone leaving, even the leader, doesn’t stop the race', () => {
  const match = racing(['a', 'b', 'c']);
  put(match, 'a', 800, 0, 20);
  put(match, 'b', 500);
  put(match, 'c', 200);
  match.leave('a');
  assert.deepEqual(ids(match), ['b', 'c']);
  put(match, 'b', track.length - 2, 0, 30);
  match.steer('b', 0, 1, false, 1);
  run(match, 1, () => match.phase === 'storm');
  assert.equal(match.phase, 'storm');
  // The leader goes during the storm: the next one's at the front, and starts right away.
  match.leave('b');
  run(match, 20, () => match.phase === 'play');
  assert.equal(match.mower('c')!.hold, 0);
  assert.deepEqual(match.view('c').mowers.map((m) => m.place), [1]);
  assert.equal(match.view('c').crew.length, 3, 'the lawn still knows people by number');
});

test('the winner leaving during the results makes it the next one’s win', () => {
  const match = ended({ a: 30, b: 20, c: 10 });
  assert.deepEqual(match.winnerIds(), ['a']);
  match.leave('a');
  assert.deepEqual(match.winnerIds(), ['b']);
  match.leave('nobody');
  run(match, 20);
  assert.ok(match.finished);
});

test('the first person home leaving still leaves everyone their 35 seconds', () => {
  const match = racing(['a', 'b'], LAST_AGE);
  put(match, 'a', track.length - 1, 0, 30);
  put(match, 'b', 300);
  run(match, 1, () => match.lastChance > 0);
  match.leave('a');
  run(match, 60, () => match.phase === 'done');
  assert.deepEqual(match.winnerIds(), ['b']);
});

test('three races: points add up, and history and the grass start over each time', () => {
  const match = racing(['a', 'b', 'c'], LAST_AGE, ['a'], [0, 1, 0]);
  const finish = (order: string[], cut: Record<string, number>) => {
    match.age = LAST_AGE;
    order.forEach((id, i) => {
      put(match, id, track.length + 5);
      Object.assign(match.mower(id)!, { finishedAt: 100 + i, cut: cut[id] });
    });
    match.tick();
    assert.equal(match.phase, 'done');
    return Object.fromEntries(match.results!.map((r) => [r.id, [r.total, r.sum]]));
  };
  match.mower('b')!.held = 'egg';
  // 10 + 1, 8 + 2 and 6 + 4.
  assert.deepEqual(finish(['a', 'b', 'c'], { a: 1, b: 2, c: 3 }), { a: [11, 11], b: [10, 10], c: [10, 10] });
  near(run(match, 30, () => match.phase === 'ready'), BREAK_SECONDS);
  assert.equal(match.finished, false);
  assert.deepEqual([match.race, match.age, match.clock, match.results], [1, 0, READY_SECONDS, null]);
  assert.deepEqual(match.history, noHistory(course));
  assert.equal(match.lawn.log.length, 0);
  assert.ok(match.mowers.every((m) => m.cut === 0 && m.held === null && m.bag === 0 && m.finishedAt < 0));
  // Whoever came last is at the front, and the lawn still knows everyone by the same number.
  assert.deepEqual(ids(match), ['c', 'b', 'a']);
  assert.deepEqual(['a', 'b', 'c'].map((id) => match.mower(id)!.number), [0, 1, 2]);

  run(match, 30, () => match.phase === 'play');
  assert.deepEqual(finish(['c', 'b', 'a'], { a: 3, b: 2, c: 1 }), { a: [10, 21], b: [10, 20], c: [11, 21] });
  run(match, 30, () => match.phase === 'play');
  assert.equal(match.view('a').race, 2);
  assert.deepEqual(finish(['b', 'a', 'c'], { a: 0, b: 0, c: 0 }), { a: [8, 29], b: [10, 30], c: [6, 27] });
  assert.deepEqual(match.results!.map((r) => r.id), ['b', 'a', 'c']);
  assert.deepEqual(match.winnerIds(), ['b']);
  // b wins on points over all three, unless they've gone.
  match.leave('b');
  assert.deepEqual(match.winnerIds(), ['a']);
  near(run(match, 30, () => match.finished), DONE_SECONDS);
});
