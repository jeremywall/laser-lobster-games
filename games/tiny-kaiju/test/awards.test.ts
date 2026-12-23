import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describe, giveAwards, noTally } from '../src/awards.ts';
import type { Tally } from '../src/awards.ts';
import { build, dadComes, place, run, seeded, started, until } from './help.ts';

const who = (id: string, tally: Partial<Tally> = {}) => ({ id, tally: { ...noTally(), ...tally } });

test('everybody gets one, no two the same, however little anybody did', () => {
  const random = seeded(3);
  for (let n = 1; n <= 8; n++) {
    for (const tally of [{}, { felled: 3, hops: 9 }, { cat: 1 }]) {
      const people = Array.from({ length: n }, (_, i) => who(`p${i}`, tally));
      const awards = giveAwards(people, random);
      assert.deepEqual(awards.map((a) => a.who), people.map((p) => p.id));
      assert.equal(new Set(awards.map((a) => describe(a).name)).size, n);
    }
  }
});

test('the most of something wins its award', () => {
  const awards = giveAwards([who('a', { felled: 20, hops: 3 }), who('b', { felled: 6, cat: 3 }), who('c', { good: 6, hops: 2 })], seeded(1));
  assert.deepEqual(awards.map((a) => describe(a).name), ['Biggest Mess', 'Blamed the Cat', 'Best Behaved']);
  assert.deepEqual(awards.map((a) => describe(a).why), ['Flattened 20 buildings', 'The cat got in the way 3 times', 'Fooled Dad 6 times, never caught']);
});

test('what they’re for is counted as the game goes, and they’re only given out at the end', () => {
  const match = started(['a', 'b']);
  match.round = 3;
  const [house, tower] = build(match, [{ x: -5 }, { kind: 'tower', x: 5, w: 1.2, d: 1.2 }, { z: 7 }]);
  const [a, b] = match.players;
  place(a!, 0, 0);
  place(b!, 0, 3);
  match.hurt(house!, 99, 'a', 0);
  match.hurt(tower!, 99, 'b', Math.PI / 2);
  match.knock(b!, 'a', 0, 1, 1);
  run(match, 4);
  match.bat(b!);
  match.train.reset();
  match.train.derail(match, 'a');
  assert.deepEqual([a!.tally.felled, a!.tally.knocks, a!.tally.derails, b!.tally.toppled, b!.tally.cat], [1, 1, 1, 1, 1]);
  run(match, 5);
  dadComes(match);
  until(match, () => match.dad()?.stage === 'look');
  run(match, 1);
  match.steer('b', 1, 0, 1);
  until(match, () => b!.caught === 1);
  assert.deepEqual(match.view().awards, []);
  match.phaseEnds = match.now;
  match.tick();
  assert.equal(match.phase, 'over');
  const { awards } = match.view();
  assert.deepEqual(awards.map((one) => one.who), ['a', 'b']);
  // Only someone who was never caught can be the best behaved.
  assert.ok(awards.every((one) => one.id !== 'good' || (one.who === 'a' && one.n === 1)));
});
