import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ITEMS } from '../src/items.ts';
import { Match, PLAY_SECONDS } from '../src/match.ts';
import { HALF_X, HALF_Z } from '../src/purse.ts';
import { roundsFor, viewFor } from '../src/shared.ts';
import {
  FIRST_POINTS, HAND_APART, HAND_REACH, HAND_WANDER, LATER_POINTS, READY_SECONDS, REACHES, SHADOW_SECONDS, SHOVE_COUNTS, SHOVE_POINTS, SHOVE_WAIT, STAY_POINTS,
} from '../src/tuning.ts';
import { lifted, place, reach, run, seeded, spread, started, until, untilPhase } from './help.ts';

const near = (a: number, b: number, by = 0.06) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const score = (match: Match, id: string) => match.find(id)!.score;
/** Faces +x, right beside each other in the middle, and shoves. */
function shoveNow(match: Match, by: string, rival: string) {
  place(match.find(by)!, 0, 0);
  place(match.find(rival)!, 1.2, 0);
  match.find(by)!.yaw = Math.PI / 2;
  match.shove(by);
  match.tick();
}

// --- The clues ---

test('a round is about 30 seconds, and the clues come out one at a time and stay', () => {
  near(PLAY_SECONDS, 29, 2);
  const match = new Match(['a', 'b'], { random: seeded(1) });
  assert.deepEqual(match.view().clues, []);
  untilPhase(match, 'play');
  const seen: number[] = [];
  until(match, () => {
    const { clues } = match.view();
    if (clues.length !== seen.length) seen.push(match.now - match.startedAt);
    assert.deepEqual(clues, match.clues.slice(0, clues.length));
    return clues.length === 3;
  });
  assert.equal(seen.length, 3);
  assert.equal(match.hand, null, 'the hand waits for the last clue');
  assert.equal(match.view().wanted, null);
});

test('nobody is told who fits, or where the hand is going, before they should be', () => {
  const match = started(['a', 'b', 'c'], ['a']);
  const seen = JSON.stringify(match.view());
  for (const secret of ['fitted', 'spots', 'shovedBy']) assert.ok(!seen.includes(secret), `${secret} is sent`);
});

// --- The hand ---

test('a shadow shows for 2 seconds where the hand then closes', () => {
  const match = started(['a', 'b'], ['a']);
  until(match, () => match.hand !== null);
  assert.equal(match.hand!.stage, 'shadow');
  const [x, z, at] = [match.hand!.x, match.hand!.z, match.now];
  until(match, () => match.hand!.stage === 'drop');
  near(match.now - at, SHADOW_SECONDS);
  until(match, () => match.hand!.stage === 'lift');
  assert.deepEqual([match.hand!.x, match.hand!.z], [x, z]);
});

test('it reaches somewhere different each time, never close to the last, and always inside the purse', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const { spots } = new Match(['a', 'b'], { random: seeded(seed) });
    assert.equal(spots.length, REACHES);
    spots.forEach((s, i) => {
      assert.ok(Math.abs(s.x) < HALF_X && Math.abs(s.z) < HALF_Z);
      const last = spots[i - 1];
      if (last) assert.ok(Math.hypot(s.x - last.x, s.z - last.z) >= HAND_APART - 2 * HAND_WANDER);
    });
  }
});

test('the hand grabs whoever is closest to its palm', () => {
  const match = started(['a', 'b', 'c'], ['a']);
  reach(match, ['b', 'a']);
  assert.equal(match.hand!.caught, 'b');
  assert.equal(match.find('a')!.status, 'in');
});

test('with nobody in reach it grabs nothing', () => {
  const match = started(['a', 'b'], ['a']);
  reach(match);
  assert.equal(match.hand!.caught, null);
  assert.ok(match.players.every((p) => p.status === 'in' && p.score === 0));
  // Just out of reach.
  until(match, () => match.hand?.stage === 'drop');
  place(match.find('a')!, HAND_REACH + 0.1, 0);
  until(match, () => match.hand?.stage === 'lift');
  assert.equal(match.hand!.caught, null);
});

test('a right item is lifted out: 3 for the first and 2 for later ones', () => {
  const match = started(['a', 'b', 'c', 'd', 'e', 'f', 'g'], ['a', 'b', 'c']);
  for (const [id, points] of [['b', FIRST_POINTS], ['a', LATER_POINTS], ['c', LATER_POINTS]] as const) {
    reach(match, [id]);
    assert.deepEqual([match.hand!.caught, match.hand!.right], [id, true]);
    assert.equal(match.find(id)!.status, 'held');
    assert.equal(score(match, id), points);
    lifted(match);
    assert.equal(match.find(id)!.status, 'picked');
  }
});

test('a wrong item is tossed out for the rest of the round, scores nothing, and is back for the next', () => {
  const match = started(['a', 'b', 'c'], ['a']);
  reach(match, ['b']);
  assert.deepEqual([match.hand!.caught, match.hand!.right], ['b', false]);
  lifted(match);
  assert.equal(match.find('b')!.status, 'tossed');
  const { x } = match.find('b')!;
  match.steer('b', 1, 0, 1);
  run(match, 0.5);
  assert.equal(match.find('b')!.x, x);
  // Even right under it, it can't be grabbed again.
  place(match.find('b')!, 0, 0);
  until(match, () => match.hand?.stage === 'lift');
  assert.equal(match.hand!.caught, null);
  untilPhase(match, 'scores');
  assert.equal(score(match, 'b'), 0);
  untilPhase(match, 'ready');
  assert.equal(match.find('b')!.status, 'in');
});

// --- Points ---

test('a wrong item still in the purse at the end gets 1, and a right one that was never picked gets 0', () => {
  const match = started(['a', 'b', 'c'], ['a']);
  until(match, () => match.phase !== 'play');
  assert.deepEqual([score(match, 'a'), score(match, 'b'), score(match, 'c')], [0, STAY_POINTS, STAY_POINTS]);
  assert.equal(match.view().wanted, 'coin');
});

test('a wrong item grabbed soon after a shove scores 1 for whoever shoved it, up to the time limit', () => {
  for (const [ago, points] of [[0.5, SHOVE_POINTS], [SHOVE_COUNTS, SHOVE_POINTS], [SHOVE_COUNTS + 0.05, 0]] as const) {
    const match = started(['a', 'b', 'c'], ['a']);
    until(match, () => match.hand?.stage === 'drop');
    // Shove at just the right time, then put everyone where they need to be.
    const closes = match.hand!.ends;
    const other = started(['a', 'b', 'c'], ['a']);
    until(other, () => other.now >= closes - ago - 0.051);
    shoveNow(other, 'c', 'b');
    near(closes - other.find('b')!.shovedAt, ago, 0.001);
    reachWith(other, 'b');
    assert.equal(other.hand!.caught, 'b');
    assert.equal(score(other, 'c'), points, `${ago} s after the shove`);
    assert.equal(score(other, 'b'), 0);
  }
});
/** Holds one player under the hand until it closes. */
function reachWith(match: Match, id: string) {
  until(match, () => {
    if (match.hand?.stage === 'lift') return true;
    spread(match);
    place(match.find(id)!, 0, 0);
    return false;
  });
}

test('shoving a right item into the hand scores nothing extra, and only the last shover counts', () => {
  const match = started(['a', 'b', 'c', 'd'], ['a']);
  until(match, () => match.hand?.stage === 'drop');
  shoveNow(match, 'b', 'a');
  reachWith(match, 'a');
  assert.deepEqual([score(match, 'a'), score(match, 'b')], [FIRST_POINTS, 0]);

  const again = started(['a', 'b', 'c', 'd'], ['a']);
  until(again, () => again.hand?.stage === 'shadow' && again.hand.ends - again.now < 1);
  shoveNow(again, 'c', 'b');
  shoveNow(again, 'd', 'b');
  reachWith(again, 'b');
  assert.deepEqual([score(again, 'c'), score(again, 'd')], [0, SHOVE_POINTS]);
});

// --- Shoving ---

test('a shove sends the rival in front flying, not one behind, and then has to wait', () => {
  const match = started(['a', 'b', 'c'], ['a']);
  place(match.find('c')!, -1.2, 0);
  shoveNow(match, 'a', 'b');
  assert.equal(match.find('b')!.shoved, 1);
  assert.equal(match.find('c')!.shoved, 0);
  assert.ok(match.find('b')!.vx > 3);
  run(match, 0.4);
  assert.ok(match.find('b')!.x > 2.6, `only went to ${match.find('b')!.x}`);
  shoveNow(match, 'a', 'b');
  assert.equal(match.find('b')!.shoved, 1, 'too soon');
  run(match, SHOVE_WAIT);
  shoveNow(match, 'a', 'b');
  assert.equal(match.find('b')!.shoved, 2);
});

test('heavy items are shoved less far', () => {
  const far = (kind: 'mint' | 'keys') => {
    const match = started(['a', 'b'], ['a']);
    match.find('b')!.kind = kind;
    shoveNow(match, 'a', 'b');
    run(match, 0.4);
    return match.find('b')!.x;
  };
  assert.ok(far('mint') > far('keys') + 0.5);
});

test('a shove is judged by where the shover saw the rival', () => {
  for (const [lag, hits] of [[250, 1], [0, 0]] as const) {
    const match = started(['a', 'b'], ['a']);
    place(match.find('a')!, 0, 0);
    match.find('a')!.yaw = Math.PI / 2;
    place(match.find('b')!, 1.5, 0);
    match.tick();
    // It's since got away.
    for (let i = 0; i < 4; i++) {
      place(match.find('b')!, 3.5, 0);
      match.tick();
    }
    match.madeAt = 1000;
    match.shove('a', 1000 - lag);
    match.tick();
    assert.equal(match.find('b')!.shoved, hits);
  }
});

// --- Rounds ---

test('the round ends early once every right item has been picked', () => {
  const match = started(['a', 'b', 'c', 'd', 'e'], ['a', 'b']);
  reach(match, ['a']);
  lifted(match);
  assert.equal(match.phase, 'play');
  reach(match, ['b']);
  lifted(match);
  assert.equal(match.phase, 'scores');
  assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map((id) => score(match, id)), [3, 2, 1, 1, 1]);
});

test('otherwise it ends after the last reach', () => {
  const match = started(['a', 'b'], ['a']);
  const go = match.startedAt;
  let reaches = 0;
  let last = 0;
  until(match, () => {
    if (match.hand && match.hand.n !== last) { last = match.hand.n; reaches++; }
    return match.phase !== 'play';
  });
  assert.equal(reaches, REACHES);
  near(match.now - go, PLAY_SECONDS, 0.2);
  untilPhase(match, 'ready');
  near(match.phaseEnds - match.now, READY_SECONDS);
});

test('the host picks 5 or 8 rounds, and 5 is the default', () => {
  assert.deepEqual([roundsFor(undefined), roundsFor('5'), roundsFor('8'), roundsFor('99')], [5, 5, 8, 5]);
  assert.deepEqual([viewFor(undefined), viewFor('cutaway'), viewFor('x')], ['above', 'cutaway', 'above']);
  for (const rounds of [5, 8]) {
    const match = new Match(['a', 'b', 'c'], { rounds, random: seeded(rounds) });
    untilPhase(match, 'over');
    assert.equal(match.round, rounds);
    until(match, () => match.finished);
  }
});

test('the most points wins, and a tie is a shared win', () => {
  const finish = (scores: number[]) => {
    const match = new Match(['a', 'b', 'c'], { rounds: 5, random: seeded(3) });
    until(match, () => match.round === 5 && match.phase === 'play');
    // Nobody left to pick, and everyone out of the purse, so the round adds nothing.
    match.players.forEach((p, i) => { p.score = scores[i]!; p.status = 'tossed'; });
    untilPhase(match, 'over');
    return match.winners;
  };
  assert.deepEqual(finish([4, 9, 2]), ['b']);
  assert.deepEqual(finish([7, 3, 7]), ['a', 'c']);
});

// --- Leaving ---

test('if the only one who fits leaves, the round ends and the rest get their point', () => {
  const match = started(['a', 'b', 'c'], ['a']);
  run(match, 2);
  match.leave('a');
  match.tick();
  assert.equal(match.phase, 'scores');
  assert.deepEqual(match.players.map((p) => p.score), [STAY_POINTS, STAY_POINTS]);
  untilPhase(match, 'play');
  assert.equal(match.players.filter((p) => match.isRight(p)).length, 1);
});

test('if one of two who fit leaves, the round carries on for the other', () => {
  const match = started(['a', 'b', 'c', 'd', 'e'], ['a', 'b']);
  match.leave('a');
  reach(match, ['b']);
  assert.equal(score(match, 'b'), FIRST_POINTS);
});

test('someone can leave while they’re in the hand, and a shover who left scores nothing', () => {
  const match = started(['a', 'b', 'c'], ['a']);
  reach(match, ['b']);
  match.leave('b');
  assert.equal(match.view().hand!.caught, null);
  lifted(match);
  assert.equal(match.phase, 'play');

  const other = started(['a', 'b', 'c', 'd'], ['a']);
  until(other, () => other.hand?.stage === 'drop');
  shoveNow(other, 'c', 'b');
  other.leave('c');
  reachWith(other, 'b');
  assert.ok(other.players.every((p) => p.score === 0));
});

test('when only one player is left the game is over and they win', () => {
  const match = started(['a', 'b'], ['a']);
  match.leave('a');
  assert.equal(match.phase, 'over');
  assert.deepEqual(match.winners, ['b']);
});

test('every item in a dealt round really has the clues it says', () => {
  const match = new Match(['a', 'b', 'c', 'd'], { random: seeded(11) });
  for (const p of match.players) assert.equal(match.isRight(p), match.clues.every((c) => ITEMS[p.kind].traits.includes(c)));
});
