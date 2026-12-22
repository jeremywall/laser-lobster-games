import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuesFor } from '../src/cues.ts';
import { Match } from '../src/match.ts';
import { TICK_MS, timeOfDayFor } from '../src/shared.ts';
import type { TimeOfDay } from '../src/shared.ts';
import {
  FIRST_READY_SECONDS, HOP_SECONDS, OVER_SECONDS, READY_SECONDS, ROUND_SECONDS, ROUNDS, SAFE_SECONDS, SCORES_SECONDS,
  SHADE_SECONDS, STOMP_WAIT, STUMBLE_SECONDS, SUN_SECONDS, WALK_SPEED,
} from '../src/tuning.ts';

const DT = TICK_MS / 1000;
function run(match: Match, seconds: number) {
  for (let i = Math.round(seconds / DT); i > 0; i--) {
    match.madeAt += TICK_MS;
    match.tick();
  }
}
/** A match in play in the park, with no clouds. The sun is stuck at sunset unless told otherwise, so shadows are long and point left. */
function playing(ids: string[], time: TimeOfDay = 'sunset') {
  const match = new Match(ids, { time, place: 'park' });
  run(match, FIRST_READY_SECONDS);
  match.clouds = [];
  assert.equal(match.phase, 'play');
  return match;
}
const of = (match: Match, id: string) => match.find(id)!;
const put = (match: Match, id: string, x: number, z: number) => Object.assign(of(match, id), { x, z });
const near = (a: number, b: number, slack = 1e-6) => assert.ok(Math.abs(a - b) <= slack, `${a} is not ${b}`);
/** Stomps and waits for it to land. */
function stomp(match: Match, ...ids: string[]) {
  for (const id of ids) match.stomp(id);
  run(match, HOP_SECONDS + DT);
}

// A clear bit of lawn at sunset: a shadow from here points left, out to x - 4.75.
const OPEN = { x: 0, z: 8 };
// In the wall's shade at sunset.
const SHADY = { x: 1, z: 3 };

test('landing on a rival’s shadow scores 1, and they lose nothing', () => {
  const match = playing(['a', 'b']);
  put(match, 'b', OPEN.x, OPEN.z);
  put(match, 'a', OPEN.x - 3, OPEN.z);
  match.stomp('a');
  run(match, HOP_SECONDS);
  assert.equal(of(match, 'a').score, 0, 'not until it lands');
  run(match, DT);
  assert.equal(of(match, 'a').score, 1);
  assert.equal(of(match, 'b').score, 0);
  assert.equal(of(match, 'b').stomped, 1);
});

test('a stomp that misses every shadow scores nothing', () => {
  const match = playing(['a', 'b']);
  put(match, 'b', OPEN.x, OPEN.z);
  put(match, 'a', OPEN.x + 2, OPEN.z);
  stomp(match, 'a');
  assert.equal(of(match, 'a').stomps, 1);
  assert.equal(of(match, 'a').score, 0);
  put(match, 'a', OPEN.x - 3, OPEN.z - 1.5);
  run(match, STOMP_WAIT);
  stomp(match, 'a');
  assert.equal(of(match, 'a').stomps, 2);
  assert.equal(of(match, 'a').score, 0);
});

test('walking over a shadow does nothing', () => {
  const match = playing(['a', 'b']);
  put(match, 'b', OPEN.x, OPEN.z);
  put(match, 'a', OPEN.x - 3, OPEN.z);
  run(match, 1);
  assert.equal(of(match, 'a').score, 0);
});

test('landing on two shadows scores 1 for each', () => {
  const match = playing(['a', 'b', 'c']);
  put(match, 'b', OPEN.x, OPEN.z);
  put(match, 'c', OPEN.x + 1.5, OPEN.z - 0.5);
  put(match, 'a', OPEN.x - 2, OPEN.z);
  stomp(match, 'a');
  assert.equal(of(match, 'a').score, 2);
  assert.equal(of(match, 'b').stomped, 1);
  assert.equal(of(match, 'c').stomped, 1);
});

test('two players who stomp each other on the same tick both score', () => {
  for (const time of ['noon', 'sunset'] as const) {
    const match = playing(['a', 'b'], time);
    // Shadows all point the same way, so it takes two people side by side, almost touching.
    put(match, 'a', OPEN.x, OPEN.z - 1);
    if (time === 'noon') put(match, 'b', OPEN.x + 1.02, OPEN.z - 1);
    else put(match, 'b', OPEN.x, OPEN.z + 0.02);
    stomp(match, 'a', 'b');
    for (const id of ['a', 'b']) {
      assert.equal(of(match, id).score, 1);
      assert.equal(of(match, id).stomped, 1);
      assert.equal(match.view().players.find((p) => p.id === id)!.stumbling, true);
    }
  }
});

test('right up against someone you can always stomp them, even with their shadow outside the park', () => {
  for (const [x, z] of [[1, 0], [0, 1], [0, -1]] as const) {
    const match = playing(['a', 'b']);
    put(match, 'b', -99, 0);
    run(match, DT);
    const { x: edge, z: row } = of(match, 'b');
    put(match, 'a', edge + x * 1.5, row + z * 1.5);
    match.steer('a', -x, -z, 1);
    run(match, 0.5);
    stomp(match, 'a');
    assert.equal(of(match, 'a').score, 1);
  }
});

test('two people landing on the same shadow at once both score, and it only counts as one stumble', () => {
  const match = playing(['a', 'b', 'c']);
  put(match, 'c', OPEN.x, OPEN.z);
  put(match, 'a', OPEN.x - 1.5, OPEN.z);
  put(match, 'b', OPEN.x - 3.5, OPEN.z - 0.3);
  stomp(match, 'a', 'b');
  assert.equal(of(match, 'c').stomped, 1);
  assert.equal(of(match, 'a').score, 1);
  // b also lands on a's shadow, which reaches past c's.
  assert.equal(of(match, 'b').score, 2);
});

test('being stomped a tick before landing stops your own stomp', () => {
  const match = playing(['a', 'b']);
  put(match, 'a', OPEN.x, OPEN.z - 1);
  put(match, 'b', OPEN.x, OPEN.z + 0.02);
  match.stomp('a');
  run(match, DT);
  match.stomp('b');
  run(match, HOP_SECONDS + DT);
  assert.equal(of(match, 'a').score, 1);
  assert.equal(of(match, 'b').score, 0);
  assert.equal(of(match, 'b').stomps, 0);
});

test('you can stomp about once a second, however often you press', () => {
  const match = playing(['a', 'b']);
  put(match, 'a', -5, 0);
  for (let i = 0; i < 100; i++) {
    match.stomp('a');
    run(match, DT);
  }
  // 5 seconds: the first lands after a quarter of a second, then one a second.
  assert.equal(of(match, 'a').stomps, 5);
  run(match, STOMP_WAIT);
  match.stomp('a');
  run(match, DT);
  near(match.view().players[0]!.wait, STOMP_WAIT, 0.011);
});

test('a press in the middle of the wait is forgotten, but one just before it ends still counts', () => {
  const match = playing(['a', 'b']);
  stomp(match, 'a');
  match.stomp('a');
  run(match, STOMP_WAIT);
  assert.equal(of(match, 'a').stomps, 1);
  stomp(match, 'a');
  run(match, STOMP_WAIT - HOP_SECONDS - DT * 2);
  match.stomp('a');
  run(match, HOP_SECONDS + DT * 3);
  assert.equal(of(match, 'a').stomps, 3);
});

test('a stomp comes down right where it went up', () => {
  const match = playing(['a', 'b']);
  put(match, 'a', -5, 0);
  match.steer('a', 1, 0, 1);
  match.stomp('a');
  run(match, HOP_SECONDS);
  assert.equal(of(match, 'a').x, -5);
  assert.equal(of(match, 'a').landsAt !== null, true);
  run(match, DT * 2);
  assert.ok(of(match, 'a').x > -5);
});

test('being stomped is a short stumble, then 2 seconds when you can’t be stomped', () => {
  const match = playing(['a', 'b', 'c', 'd']);
  const place = () => {
    put(match, 'b', OPEN.x, OPEN.z);
    put(match, 'a', OPEN.x - 3, OPEN.z);
    put(match, 'c', OPEN.x - 1.5, OPEN.z);
    put(match, 'd', 10, -8);
  };
  place();
  stomp(match, 'a');
  assert.equal(of(match, 'b').stomped, 1);
  // Stumbling: no walking and no stomping.
  match.steer('b', 1, 0, 1);
  match.stomp('b');
  run(match, STUMBLE_SECONDS - DT);
  assert.equal(of(match, 'b').x, OPEN.x);
  assert.equal(of(match, 'b').landsAt, null);
  run(match, DT);
  assert.ok(of(match, 'b').x > OPEN.x, 'walking again');
  // Safe: a stomp right on the shadow does nothing.
  match.steer('b', 0, 0, 2);
  place();
  stomp(match, 'c');
  assert.equal(match.view().players.find((p) => p.id === 'b')!.safe, true);
  assert.equal(of(match, 'b').stomped, 1);
  run(match, SAFE_SECONDS - HOP_SECONDS - DT);
  assert.equal(match.view().players.find((p) => p.id === 'b')!.safe, false);
  place();
  stomp(match, 'c');
  assert.equal(of(match, 'b').stomped, 2);
});

test('shade hides a shadow for 3 seconds, and then it can be stomped even in the shade', () => {
  const match = playing(['a', 'b']);
  put(match, 'b', SHADY.x, SHADY.z);
  put(match, 'a', SHADY.x - 2, SHADY.z);
  run(match, DT);
  const b = () => match.view().players.find((p) => p.id === 'b')!;
  assert.equal(b().hidden, true);
  stomp(match, 'a');
  assert.equal(of(match, 'a').score, 0);
  run(match, SHADE_SECONDS - HOP_SECONDS - DT * 3);
  assert.equal(b().hidden, true);
  near(b().shade, DT, 0.011);
  run(match, DT);
  assert.equal(b().hidden, false);
  assert.equal(b().usedUp, true);
  stomp(match, 'a');
  assert.equal(of(match, 'a').score, 1);
});

test('shade works again after 3 seconds in the sun, and not before', () => {
  const match = playing(['a', 'b']);
  const b = () => match.view().players.find((p) => p.id === 'b')!;
  put(match, 'b', SHADY.x, SHADY.z);
  run(match, SHADE_SECONDS + 1);
  assert.equal(b().usedUp, true);
  put(match, 'b', OPEN.x, OPEN.z);
  run(match, SUN_SECONDS - DT * 2);
  put(match, 'b', SHADY.x, SHADY.z);
  run(match, 1);
  assert.equal(b().hidden, false, 'too soon');
  put(match, 'b', OPEN.x, OPEN.z);
  run(match, DT * 2);
  assert.equal(b().usedUp, false);
  put(match, 'b', SHADY.x, SHADY.z);
  run(match, DT);
  assert.equal(b().hidden, true);
});

test('shade time you haven’t used up comes back bit by bit', () => {
  const match = playing(['a', 'b']);
  put(match, 'b', SHADY.x, SHADY.z);
  run(match, 2);
  near(of(match, 'b').shade, SHADE_SECONDS - 2);
  put(match, 'b', OPEN.x, OPEN.z);
  run(match, 1);
  near(of(match, 'b').shade, SHADE_SECONDS - 1);
  assert.equal(of(match, 'b').usedUp, false);
});

test('a stomp is judged by where the stomper’s screen showed the rival, but only so far back', () => {
  // b walks away to the right (out of reach) while a's stomp is in the air.
  const chase = (behindMs: number) => {
    const match = playing(['a', 'b']);
    put(match, 'a', OPEN.x - 4.95, OPEN.z);
    put(match, 'b', OPEN.x - 0.85, OPEN.z);
    match.steer('b', 1, 0, 1);
    run(match, DT);
    match.stomp('a', match.madeAt - behindMs);
    run(match, HOP_SECONDS + DT);
    return of(match, 'a').score;
  };
  assert.equal(chase(0), 0);
  assert.equal(chase(200), 1);
  // Asking for longer ago than the limit (or for the future) gets the limit (or now).
  const match = playing(['a', 'b']);
  match.stomp('a', -1e9);
  assert.equal(of(match, 'a').behind, 6);
  match.stomp('a', 1e12);
  assert.equal(of(match, 'a').behind, 0);
});

test('people walk at one speed whatever they send, and stop when they let go', () => {
  const match = playing(['a', 'b']);
  put(match, 'a', -5, 0);
  match.steer('a', 30, 0, 1);
  run(match, 1);
  near(of(match, 'a').x, -5 + WALK_SPEED, 0.01);
  match.steer('a', 0, 0, 2);
  run(match, 1);
  near(of(match, 'a').x, -5 + WALK_SPEED, 0.01);
});

test('the sun goes from sunrise to sunset once a round, or sticks where the test option says', () => {
  const match = new Match(['a', 'b']);
  assert.equal(match.view().day, 0);
  run(match, FIRST_READY_SECONDS + ROUND_SECONDS / 2);
  near(match.view().day, 0.5, 0.001);
  run(match, ROUND_SECONDS / 2 - DT);
  assert.ok(match.view().day > 0.99);
  run(match, DT);
  assert.equal(match.phase, 'scores');
  assert.equal(match.view().day, 1);
  run(match, SCORES_SECONDS);
  assert.equal(match.view().day, 0);
  const noon = new Match(['a', 'b'], { time: 'noon' });
  assert.equal(noon.view().day, 0.5);
  run(noon, FIRST_READY_SECONDS + 60);
  assert.equal(noon.view().day, 0.5);
  assert.equal(timeOfDayFor('noon'), 'noon');
  for (const pick of [undefined, 'midnight', 'toString', 3]) assert.equal(timeOfDayFor(pick), 'normal');
});

test('three rounds, with scores between them, and then the winner', () => {
  const match = playing(['a', 'b']);
  near(match.view().clock, ROUND_SECONDS, 0.01);
  of(match, 'b').score = 2;
  for (let r = 1; r < ROUNDS; r++) {
    assert.equal(match.round, r);
    run(match, ROUND_SECONDS);
    assert.equal(match.phase, 'scores');
    run(match, SCORES_SECONDS);
    assert.equal(match.phase, 'ready');
    run(match, READY_SECONDS);
    assert.equal(match.phase, 'play');
  }
  assert.equal(match.round, ROUNDS);
  run(match, ROUND_SECONDS);
  assert.equal(match.phase, 'over');
  assert.deepEqual(match.winners, ['b']);
  assert.equal(match.finished, false);
  run(match, OVER_SECONDS);
  assert.equal(match.finished, true);
});

test('points add up over the rounds, and each round starts afresh', () => {
  const match = playing(['a', 'b']);
  put(match, 'b', OPEN.x, OPEN.z);
  put(match, 'a', OPEN.x - 3, OPEN.z);
  stomp(match, 'a');
  of(match, 'b').usedUp = true;
  run(match, ROUND_SECONDS);
  assert.equal(match.view().players[0]!.gained, 1);
  run(match, SCORES_SECONDS);
  const [a, b] = match.view().players;
  assert.equal(a!.score, 1);
  assert.equal(a!.gained, 0);
  assert.equal(b!.safe, false);
  assert.equal(b!.usedUp, false);
  assert.equal(b!.shade, SHADE_SECONDS);
});

test('a tie is a shared win', () => {
  const match = playing(['a', 'b', 'c']);
  of(match, 'a').score = 4;
  of(match, 'b').score = 3;
  of(match, 'c').score = 4;
  run(match, (ROUND_SECONDS + SCORES_SECONDS + READY_SECONDS) * ROUNDS);
  assert.equal(match.phase, 'over');
  assert.deepEqual(match.winners, ['a', 'c']);
});

test('stomping does nothing outside play', () => {
  const match = new Match(['a', 'b'], { time: 'sunset' });
  match.stomp('a');
  run(match, FIRST_READY_SECONDS + 1);
  assert.equal(of(match, 'a').stomps, 0);
});

test('when only one player is left, the game ends and they win', () => {
  const match = playing(['a', 'b', 'c']);
  match.leave('b');
  assert.equal(match.phase, 'play');
  match.leave('a');
  assert.equal(match.phase, 'over');
  assert.deepEqual(match.winners, ['c']);
});

test('the sounds: a hit, a stumble, and the shade warnings', () => {
  const match = playing(['a', 'b']);
  put(match, 'b', OPEN.x, OPEN.z);
  put(match, 'a', OPEN.x - 3, OPEN.z);
  match.stomp('a');
  run(match, HOP_SECONDS);
  const before = match.view();
  run(match, DT);
  assert.deepEqual(cuesFor(before, match.view(), 'a'), ['hit']);
  assert.deepEqual(cuesFor(before, match.view(), 'b').sort(), ['stompFar', 'stumble']);
  put(match, 'b', SHADY.x, SHADY.z);
  const heard: string[] = [];
  let last = match.view();
  for (let i = 0; i < SHADE_SECONDS / DT + 5; i++) {
    run(match, DT);
    heard.push(...cuesFor(last, match.view(), 'b'));
    last = match.view();
  }
  assert.deepEqual(heard, ['shadeLow', 'shadeOut']);
});
