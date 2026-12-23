import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COURSES } from '../src/courses.ts';
import { groundFor, noHistory } from '../src/history.ts';
import { ITEMS } from '../src/items.ts';
import { lawnMask } from '../src/lawn.ts';
import { HALF_WIDTH, HURT_SECONDS, MOWER_RADIUS, SAFE_SECONDS } from '../src/tuning.ts';
import { animals, animalSpan, touching, vines } from '../src/wild.ts';
import { put, racing, run } from './help.ts';

for (const course of COURSES) {
  const { name, track, spots, pickups, nest, weed } = course;
  const race = (ids: string[], age: number, history: (string | null)[]) => racing(ids, age, history, [course.number]);
  const wild = noHistory(course);

  test(`${name}: the nest: a herd, then a dragon, then a chicken farm, unless it was mowed`, () => {
    const mowed = noHistory(course).map((_, i) => (i === nest ? 'a' : null));
    for (let age = 0; age < ITEMS.length; age++) {
      assert.equal(animals(groundFor(course, age, wild), 3).length > 0, age > 0);
      assert.equal(animals(groundFor(course, age, mowed), 3).length, 0);
    }
    for (const [age, what] of [[1, 'herd'], [2, 'dragon'], [3, 'chickens'], [4, 'chickens']] as const) {
      const match = race(['a', 'b'], age, wild);
      match.clock = 20;
      const one = animals(match.ground, 20)[0]!;
      put(match, 'b', 100);
      const a = put(match, 'a', spots[nest]!.s + one.along - 3, one.side, 28);
      match.steer('a', 0, 1, false, 1);
      run(match, 0.5, () => a.hits > 0);
      assert.equal(a.what, what);
      assert.equal(a.by, '');
    }
  });

  test(`${name}: there is always room to get round the wanderers, and time to see which way`, () => {
    for (let age = 1; age <= 4; age++) {
      const ground = groundFor(course, age, wild);
      let last = animalSpan(ground, 0)!;
      let crossed = [0, 0];
      for (let clock = 0; clock < 60; clock += 0.1) {
        const [left, right] = animalSpan(ground, clock)!;
        const room = Math.max(left + HALF_WIDTH, HALF_WIDTH - right);
        assert.ok(room > MOWER_RADIUS * 2 + 5, `only ${room} at ${clock} in age ${age}`);
        // Slower than a brisk walk, for something this size: nothing jumps out.
        assert.ok(Math.abs(left - last[0]) < 1.2 && Math.abs(right - last[1]) < 1.2, `jumped at ${clock} in age ${age}`);
        last = [left, right];
        crossed = [Math.min(crossed[0]!, left), Math.max(crossed[1]!, right)];
      }
      assert.ok(crossed[0]! < -8 && crossed[1]! > 8, 'it goes from one side to the other');
    }
  });

  test(`${name}: the weed does nothing until the far future, and then its vines leave half the track clear`, () => {
    for (let age = 0; age < 4; age++) assert.equal(vines(groundFor(course, age, wild), 5).length, 0);
    assert.equal(vines(groundFor(course, 4, noHistory(course).map((_, i) => (i === weed ? 'a' : null))), 5).length, 0);
    const ground = groundFor(course, 4, wild);
    const { s, side } = spots[weed]!;
    for (let clock = 0; clock < 30; clock += 0.25) {
      assert.equal(vines(ground, clock).length, 3);
      let clear = 0;
      for (const away of [1.5, 4, 8, 12]) {
        let ok = true;
        for (let d = -16; d <= 16; d += 1) {
          const at = track.pointAt(s + d, -Math.sign(side) * away);
          if (touching(ground, clock, at.x, at.z)) ok = false;
        }
        if (ok) clear++;
      }
      assert.equal(clear, 4, `at ${clock}`);
    }
    // Driving right along the edge gets you caught, for about a second.
    const match = race(['a'], 4, wild);
    const a = put(match, 'a', s - 14, side, 28);
    match.steer('a', 0, 1, false, 1);
    run(match, 1.5, () => a.hits > 0);
    assert.equal(a.what, 'vines');
    assert.ok(Math.abs(a.safe - HURT_SECONDS - SAFE_SECONDS) < 0.06);
  });

  test(`${name}: pick-ups are on grass, clear of every spot, in every age`, () => {
    for (let age = 0; age <= 4; age++) {
      for (const ground of [groundFor(course, age, wild), groundFor(course, age, noHistory(course).map(() => 'a'))]) {
        const mask = lawnMask(ground);
        assert.ok(mask.some((g) => g === 1));
        for (const p of pickups) {
          for (const spot of spots) if (spot.kind !== 'sapling') assert.ok(Math.abs(track.gap(p.s, spot.s)) > 30, `${p.s} is by ${spot.name}`);
          assert.equal(touching(ground, 10, p.x, p.z), null);
        }
      }
    }
  });
}
