import assert from 'node:assert/strict';
import { test } from 'node:test';
import { groundFor, noHistory, SPOTS } from '../src/history.ts';
import { ITEMS, PICKUPS } from '../src/items.ts';
import { lawnMask } from '../src/lawn.ts';
import { gap, pointAt } from '../src/track.ts';
import { HALF_WIDTH, HURT_SECONDS, MOWER_RADIUS, SAFE_SECONDS } from '../src/tuning.ts';
import { animals, animalSpan, NEST, touching, vines, WEED } from '../src/wild.ts';
import { put, racing, run } from './help.ts';

const wild = noHistory();

test('the nest: a herd, then a dragon, then a chicken farm, unless it was mowed', () => {
  const mowed = noHistory().map((_, i) => (i === NEST ? 'a' : null));
  for (let age = 0; age < ITEMS.length; age++) {
    assert.equal(animals(groundFor(age, wild), 3).length > 0, age > 0);
    assert.equal(animals(groundFor(age, mowed), 3).length, 0);
  }
  for (const [age, what] of [[1, 'herd'], [2, 'dragon'], [3, 'chickens'], [4, 'chickens']] as const) {
    const match = racing(['a', 'b'], age, wild);
    match.clock = 20;
    const one = animals(match.ground, 20)[0]!;
    put(match, 'b', 100);
    const a = put(match, 'a', SPOTS[NEST]!.s + one.along - 3, one.side, 28);
    match.steer('a', 0, 1, false, 1);
    run(match, 0.5, () => a.hits > 0);
    assert.equal(a.what, what);
    assert.equal(a.by, '');
  }
});

test('there is always room to get round the wanderers, and time to see which way', () => {
  for (let age = 1; age <= 4; age++) {
    const ground = groundFor(age, wild);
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

test('the weed does nothing until the far future, and then its vines leave half the track clear', () => {
  for (let age = 0; age < 4; age++) assert.equal(vines(groundFor(age, wild), 5).length, 0);
  assert.equal(vines(groundFor(4, noHistory().map((_, i) => (i === WEED ? 'a' : null))), 5).length, 0);
  const ground = groundFor(4, wild);
  const { s, side } = SPOTS[WEED]!;
  for (let clock = 0; clock < 30; clock += 0.25) {
    assert.equal(vines(ground, clock).length, 3);
    let clear = 0;
    for (const away of [1.5, 4, 8, 12]) {
      let ok = true;
      for (let d = -16; d <= 16; d += 1) {
        const at = pointAt(s + d, -Math.sign(side) * away);
        if (touching(ground, clock, at.x, at.z)) ok = false;
      }
      if (ok) clear++;
    }
    assert.equal(clear, 4, `at ${clock}`);
  }
  // Driving right along the edge gets you caught, for about a second.
  const match = racing(['a'], 4, wild);
  const a = put(match, 'a', s - 14, side, 28);
  match.steer('a', 0, 1, false, 1);
  run(match, 1.5, () => a.hits > 0);
  assert.equal(a.what, 'vines');
  assert.ok(Math.abs(a.safe - HURT_SECONDS - SAFE_SECONDS) < 0.06);
});

test('pick-ups are on grass, clear of every spot, in every age', () => {
  for (let age = 0; age <= 4; age++) {
    for (const ground of [groundFor(age, wild), groundFor(age, noHistory().map(() => 'a'))]) {
      const mask = lawnMask(ground);
      assert.ok(mask.some((g) => g === 1));
      for (const p of PICKUPS) {
        for (const spot of SPOTS) if (spot.kind !== 'sapling') assert.ok(Math.abs(gap(p.s, spot.s)) > 30, `${p.s} is by ${spot.name}`);
        assert.equal(touching(ground, 10, p.x, p.z), null);
      }
    }
  }
});
