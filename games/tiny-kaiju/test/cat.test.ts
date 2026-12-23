import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Match } from '../src/match.ts';
import { HALF_X, HALF_Z, onTable } from '../src/town.ts';
import {
  BATTED_SECONDS, CAT_COMES, CAT_LEAVES, CAT_SWIPES, CLIMB_SECONDS, PAW_REACH, ROUND_SECONDS, SHADOW_SECONDS, SHADOW_STOPS,
} from '../src/tuning.ts';
import { build, dadComes, place, power, run, score, started, until } from './help.ts';

/** It's here and about to play, in a town of a few houses. */
function visited(seed = 7, ids = ['a', 'b']): Match {
  const match = started(ids, seed);
  build(match, [{ x: -6, z: -5 }, { x: 6, z: 5 }, { x: 6, z: -5 }, { kind: 'tower', x: 0, z: 5, w: 1.2, d: 1.2 }]);
  match.cat.comesAt = match.now;
  until(match, () => match.cat.stage === 'plays');
  return match;
}
/** Its paw's shadow, over someone or a building. */
function swipeAt(match: Match, at: { id: string } | { b: Match['town'][number] }): void {
  const spot = 'b' in at ? at.b.lot : match.find(at.id)!;
  match.cat.paw = { x: spot.x, z: spot.z, at, landsAt: match.now + SHADOW_SECONDS, landed: false };
}

test('it comes once in the second and third rounds, never in the first', () => {
  const times = new Set<number>();
  for (let seed = 1; seed <= 12; seed++) {
    for (const round of [1, 2, 3]) {
      const match = started(['a', 'b'], seed);
      match.round = round;
      match.cat.start(match);
      const visits: number[] = [];
      let was = match.cat.stage;
      while (match.phase === 'play' && match.now - match.startedAt < ROUND_SECONDS - 1) {
        match.tick();
        if (match.cat.stage && !was) visits.push(match.now - match.startedAt);
        was = match.cat.stage;
      }
      assert.equal(visits.length, round === 1 ? 0 : 1, `round ${round}`);
      for (const at of visits) {
        assert.ok(at >= CAT_COMES[0] && at <= CAT_COMES[1] + 0.1);
        times.add(Math.round(at));
      }
      assert.equal(match.cat.stage, null, 'it never left');
    }
  }
  assert.ok(times.size > 8, 'always at the same time');
});

test('it waits for Dad to go before it comes in', () => {
  const match = started(['a', 'b']);
  dadComes(match);
  match.cat.comesAt = match.now + 1;
  until(match, () => match.dad() !== null);
  until(match, () => {
    if (match.dad()) assert.equal(match.cat.stage, null);
    return match.dad() === null;
  });
  run(match, 0.2);
  assert.equal(match.cat.stage, 'comes');
});

test('a shadow shows first, and follows you until just before the paw comes down', () => {
  const match = visited();
  const a = match.find('a')!;
  place(a, 0, 0);
  place(match.find('b')!, -8, 7);
  swipeAt(match, { id: 'a' });
  place(a, 2, 0);
  match.tick();
  const { paw } = match.view().cat!;
  assert.deepEqual([paw!.x, paw!.z, paw!.down], [2, 0, false]);
  assert.ok(Math.abs(paw!.lands - SHADOW_SECONDS + 0.05) < 0.011);
  run(match, SHADOW_SECONDS - SHADOW_STOPS + 0.05);
  // Out of the way in time.
  place(a, 2 + PAW_REACH + 0.2, 0);
  until(match, () => match.cat.paw!.landed);
  assert.equal(match.view().cat!.paw!.x, 2);
  assert.equal(match.view().cat!.paw!.down, true);
  assert.deepEqual([a.status, a.batted], ['in', 0]);
});

test('anyone still under it is batted off the nearest edge, scores nobody anything, and climbs back up', () => {
  const match = visited();
  const [a, b] = match.players;
  place(a!, 5, 0);
  place(b!, 5.5, 0.9);
  b!.score = 4;
  swipeAt(match, { id: 'a' });
  until(match, () => match.cat.paw!.landed);
  for (const p of [a!, b!]) {
    assert.deepEqual([p.status, p.batted, p.falls, p.knocks], ['off', 1, 0, 0]);
    assert.ok(p.x > HALF_X && Math.abs(p.z) < HALF_Z);
  }
  assert.deepEqual(match.players.map((p) => p.score), [0, 4]);
  match.cat.clear();
  run(match, BATTED_SECONDS + CLIMB_SECONDS - 0.1);
  assert.equal(a!.status, 'off');
  run(match, 0.2);
  const back = match.view().players[0]!;
  assert.ok(back.status === 'in' && onTable(back.x, back.z) && back.x > HALF_X - 2);
  assert.ok(match.isSafe(a!));
  // Just back, so it can't get them again yet.
  match.bat(a!);
  assert.equal(match.view().players[0]!.status, 'in');
  assert.equal(match.view().players[0]!.batted, 1);
});

test('it can flatten a building, which scores for nobody, however much they’d done', () => {
  const match = visited();
  place(match.find('a')!, -7, 7);
  const [barn] = build(match, [{ kind: 'barn', floors: 2, w: 3.1, d: 1.45 }, { x: 7, z: 6 }]);
  const b = match.find('b')!;
  place(b, 1.4, 0, 0, match);
  assert.ok(b.y > 1);
  match.hurt(barn!, 7, 'a', 0);
  const { rev } = match;
  swipeAt(match, { b: barn! });
  until(match, () => match.cat.paw!.landed);
  assert.equal(barn!.floors.length, 0);
  assert.deepEqual([score(match, 'a'), score(match, 'b')], [0, 0]);
  assert.equal(b.status, 'off', 'they were standing on it');
  assert.ok(match.rev > rev, 'browsers are told');
  assert.equal(match.find('a')!.tally.cat, 1);
});

test('it never goes for the tall ones, and gets bored after a few swipes', () => {
  for (let seed = 1; seed < 8; seed++) {
    const match = visited(seed);
    const from = match.cat.swipes;
    const begun = match.now;
    until(match, () => {
      const at = match.cat.paw?.at;
      if (at && 'b' in at) assert.notEqual(at.b.lot.kind, 'tower');
      return match.cat.stage === 'leaves';
    });
    assert.equal(match.cat.shooed, false);
    assert.equal(match.cat.swipes - from, CAT_SWIPES);
    assert.ok(match.now - begun < 20);
    run(match, CAT_LEAVES + 0.1);
    assert.equal(match.view().cat, null);
  }
});

test('Dad shoos it away, even with its paw in the air', () => {
  const match = visited();
  const a = match.find('a')!;
  place(a, 0, 0);
  dadComes(match);
  until(match, () => (match.dad()?.left ?? 9) < 0.5);
  swipeAt(match, { id: 'a' });
  const { batted } = a;
  until(match, () => match.dad()?.stage === 'look');
  match.tick();
  assert.deepEqual([match.view().cat?.stage, match.view().cat?.shooed, match.view().cat?.paw], ['leaves', true, null]);
  until(match, () => match.dad() === null);
  run(match, 10);
  assert.equal(match.cat.stage, null, 'it came back');
  assert.equal(a.batted, batted);
});

test('if he only stops at the door, it stays', () => {
  const match = visited();
  dadComes(match, false, 1.5);
  until(match, () => match.dad()?.stage === 'pause');
  run(match, 0.5);
  assert.equal(match.cat.stage, 'plays');
});

test('a hamster in its ball just rolls on under it', () => {
  const match = visited();
  const a = match.find('a')!;
  place(a, 0, 0, 0);
  power(match, 'a', 'hamster');
  match.bat(a);
  assert.equal(a.status, 'in');
});

test('it’s gone by the scores', () => {
  const match = visited();
  match.phaseEnds = match.now;
  match.tick();
  assert.equal(match.phase, 'scores');
  assert.equal(match.view().cat, null);
});
