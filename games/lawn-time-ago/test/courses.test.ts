import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURSES, pickCourses } from '../src/courses.ts';
import { LAST_AGE } from '../src/history.ts';
import { cellAt } from '../src/lawn.ts';
import { Match } from '../src/match.ts';
import { CUT_HALF, HALF_WIDTH, MOWER_RADIUS } from '../src/tuning.ts';
import { dice } from './help.ts';

const tally = (list: number[]) => COURSES.map((c) => list.filter((n) => n === c.number).length);

test('one race can be on any track, about as often as any other', () => {
  const random = dice(4);
  const counts = tally(Array.from({ length: 1000 }, () => pickCourses(1, random)[0]!));
  for (const n of counts) assert.ok(n > 1000 / COURSES.length - 100, counts.join(' '));
});

test('three races are never all on the same track, and any other mix can come up', () => {
  const random = dice(9);
  const mixes = new Map<string, number>();
  for (let i = 0; i < 2000; i++) {
    const picks = pickCourses(3, random);
    assert.equal(picks.length, 3);
    assert.ok(picks.every((n) => COURSES[n]));
    assert.ok(new Set(picks).size > 1, `all on ${picks[0]}`);
    mixes.set(picks.join(''), (mixes.get(picks.join('')) ?? 0) + 1);
  }
  assert.equal(mixes.size, COURSES.length ** 3 - COURSES.length);
  assert.ok([...mixes.values()].every((n) => n > 200), JSON.stringify([...mixes]));
  // Even with the most stubborn dice.
  for (const stuck of [0, 0.5, 0.999999, 1]) assert.ok(new Set(pickCourses(3, () => stuck)).size > 1);
});

test('a forced track is used for every race', () => {
  assert.deepEqual(pickCourses(3, Math.random, 1), [1, 1, 1]);
  assert.deepEqual(pickCourses(1, Math.random, 0), [0]);
});

test('each race is on the track picked for it, with everyone behind its line', () => {
  const match = new Match(['a', 'b', 'c'], [1, 0]);
  for (const number of [1, 0]) {
    assert.equal(match.course, COURSES[number]);
    assert.equal(match.ground.course, COURSES[number]);
    assert.equal(match.view('a').track, number);
    assert.equal(match.view('a').pickups.length, COURSES[number]!.pickups.length);
    for (const m of match.mowers) assert.ok(m.progress < 0 && m.progress > -20 && Math.abs(match.course.track.locate(m.x, m.z).side) < 5);
    while (match.phase !== 'done') match.tick();
    while (match.phase === 'done' && !match.finished) match.tick();
  }
  assert.ok(match.finished);
});

for (const { name, track, ponds, pickups, spots } of COURSES) {
  test(`${name}: every bend is wide enough for the lawn, and no two parts of it touch`, () => {
    for (let s = 0; s < track.length; s += 4) {
      const [a, b] = [track.center(s).yaw, track.center(s + 12).yaw];
      const turn = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
      assert.ok(12 / Math.max(turn, 1e-9) > HALF_WIDTH + 4, `too tight at ${s}`);
      const at = track.center(s);
      assert.ok(cellAt(at.x, at.z) >= 0, 'off the edge of the grid');
      for (let far = 100; far < track.length - 100; far += 4) {
        const to = track.center(s + far);
        assert.ok(Math.hypot(at.x - to.x, at.z - to.z) > HALF_WIDTH * 2 + 6, `${s} and ${track.wrap(s + far)} are too close`);
      }
    }
    // Only the bit of track beside it gets wet.
    for (const pond of ponds) assert.ok(Math.abs(track.locate(pond.x, pond.z).side) > pond.r);
  });

  test(`${name}: it's long, and there's something to do in both halves`, () => {
    assert.ok(track.length > 2100 && track.length < 2700, `${track.length}`);
    assert.equal(ponds.length, 2);
    assert.equal(pickups.length, 10 * 3);
    // Never far from the next row of pick-ups.
    const rows = [...new Set(pickups.map((p) => p.s))];
    rows.forEach((s, i) => assert.ok(track.wrap(rows[(i + 1) % rows.length]! - s) < 360, `nothing for a while after ${s}`));
    for (const things of [ponds, spots.filter((p) => p.kind !== 'sapling')]) {
      const first = things.filter((p) => p.s < track.length / 2).length;
      assert.ok(first > 0 && first < things.length);
    }
    for (let age = 0; age < LAST_AGE; age++) {
      const at = spots.filter((p) => p.age === age).map((p) => (p.kind === 'sapling' ? track.cut.s0 : p.s) < track.length / 2);
      assert.ok(at.includes(true) && at.includes(false), `all of age ${age}'s spots are in one half`);
    }
  });

  test(`${name}: the shortcut is clear of the loop, saves about 4 seconds, and takes a mower`, () => {
    const { from, to, s0, s1 } = track.cut;
    const saved = track.gap(s0, s1) - (to - from);
    assert.ok(saved > 100 && saved < 150, `${saved}`);
    assert.ok(CUT_HALF > MOWER_RADIUS * 3);
    const middle = track.cutPoint((from + to) / 2);
    assert.ok(Math.abs(track.locate(middle.x, middle.z).side) > HALF_WIDTH + CUT_HALF + 5, 'there’s nothing between it and the track');
  });
}
