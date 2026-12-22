import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuesFor } from '../src/cues.ts';
import { Match } from '../src/match.ts';
import { PLACE_IDS } from '../src/places.ts';
import { placeFor, TICK_MS } from '../src/shared.ts';
import {
  CLOUD_LASTS, CLOUD_TIMES, CLOUD_WARNING, FIRST_READY_SECONDS, HOP_SECONDS, READY_SECONDS, ROUND_SECONDS, ROUNDS, SCORES_SECONDS,
  SHADE_SECONDS,
} from '../src/tuning.ts';

const DT = TICK_MS / 1000;
function run(match: Match, seconds: number) {
  for (let i = Math.round(seconds / DT); i > 0; i--) {
    match.madeAt += TICK_MS;
    match.tick();
  }
}
/** In play in the park at sunset, with one cloud covering the sun this long from now. */
function playing(cloudIn: number) {
  const match = new Match(['a', 'b'], { time: 'sunset', place: 'park' });
  run(match, FIRST_READY_SECONDS);
  match.nextPowerAt = Infinity;
  match.clouds = [match.now + cloudIn];
  return match;
}
const of = (match: Match, id: string) => match.find(id)!;
const put = (match: Match, id: string, x: number, z: number) => Object.assign(of(match, id), { x, z, past: [] });
const near = (a: number, b: number, slack = 0.011) => assert.ok(Math.abs(a - b) <= slack, `${a} is not ${b}`);
const hidden = (match: Match) => match.view().players.map((p) => p.hidden);

test('a cloud gives a warning, then hides every shadow for a moment', () => {
  const match = playing(CLOUD_WARNING + 1);
  put(match, 'b', 0, 8);
  put(match, 'a', -3, 8);
  run(match, 1 - DT);
  assert.equal(match.view().cloud, null);
  run(match, DT);
  near(match.view().cloud!.wait, CLOUD_WARNING);
  near(match.view().cloud!.left, CLOUD_WARNING + CLOUD_LASTS);
  assert.deepEqual(hidden(match), [false, false]);
  run(match, CLOUD_WARNING - DT);
  assert.deepEqual(hidden(match), [false, false]);
  assert.ok(match.view().cloud!.wait > 0);
  run(match, DT);
  assert.equal(match.view().cloud!.wait, 0);
  assert.deepEqual(hidden(match), [true, true]);
  match.stomp('a');
  run(match, HOP_SECONDS + DT);
  assert.equal(of(match, 'a').stomps, 1);
  assert.equal(of(match, 'a').score, 0, 'nothing to land on');
  run(match, CLOUD_LASTS - HOP_SECONDS - DT * 2);
  assert.deepEqual(hidden(match), [true, true]);
  run(match, DT);
  assert.equal(match.view().cloud, null);
  assert.deepEqual(hidden(match), [false, false]);
  match.stomp('a');
  run(match, HOP_SECONDS + DT);
  assert.equal(of(match, 'a').score, 1);
});

test('a stomp that landed on a shadow on your screen still counts just after the cloud arrives', () => {
  for (const [behindMs, score] of [[200, 1], [0, 0]] as const) {
    const match = playing(HOP_SECONDS + DT);
    put(match, 'b', 0, 8);
    put(match, 'a', -3, 8);
    match.stomp('a', match.madeAt - behindMs);
    run(match, HOP_SECONDS + DT);
    assert.equal(of(match, 'a').score, score, `${behindMs} ms behind`);
  }
});

test('shade time stands still under a cloud, in the shade and out of it', () => {
  const match = playing(2);
  put(match, 'a', 1, 3);
  put(match, 'b', 0, 8);
  of(match, 'b').shade = 0;
  of(match, 'b').usedUp = true;
  run(match, 2 - DT);
  const before = match.players.map((p) => p.shade);
  near(before[0]!, SHADE_SECONDS - 2 + DT);
  run(match, CLOUD_LASTS);
  assert.deepEqual(match.players.map((p) => p.shade), before);
  assert.equal(match.view().players[1]!.hidden, true, 'even with no shade time left');
  run(match, DT);
  assert.ok(of(match, 'a').shade < before[0]! && of(match, 'b').shade > before[1]!);
});

test('clouds come at their times every round, never at the end of the day or outside play', () => {
  for (let i = 0; i < 20; i++) {
    const match = new Match(['a', 'b']);
    let covered = 0;
    for (let r = 0; r < ROUNDS; r++) {
      run(match, r === 0 ? FIRST_READY_SECONDS : READY_SECONDS);
      const start = match.now;
      assert.equal(match.clouds.length, CLOUD_TIMES.length);
      match.clouds.forEach((at, n) => assert.ok(at >= start + CLOUD_TIMES[n]![0] - DT && at <= start + CLOUD_TIMES[n]![1] + DT));
      for (let t = 0; t < ROUND_SECONDS / DT; t++) {
        run(match, DT);
        if (match.cloudy) covered += DT;
      }
      assert.equal(match.view().cloud, null);
      run(match, SCORES_SECONDS);
    }
    near(covered, ROUNDS * CLOUD_TIMES.length * CLOUD_LASTS, 0.5);
  }
  for (const [i, [, to]] of CLOUD_TIMES.entries()) {
    assert.ok(to + CLOUD_LASTS + CLOUD_WARNING < (CLOUD_TIMES[i + 1]?.[0] ?? ROUND_SECONDS - 10));
  }
});

test('the sounds for a cloud: coming, overhead and gone', () => {
  const match = playing(CLOUD_WARNING + 0.5);
  const heard: string[] = [];
  for (let i = 0; i < (CLOUD_WARNING + CLOUD_LASTS + 1) / DT; i++) {
    const before = match.view();
    run(match, DT);
    heard.push(...cuesFor(before, match.view(), 'a'));
  }
  assert.deepEqual(heard, ['cloudComing', 'cloudOver', 'cloudGone']);
});

test('every game visits all three places, in any order, and the test option stays in one', () => {
  const visits = (match: Match) => {
    const seen = [match.view().place];
    run(match, FIRST_READY_SECONDS + ROUND_SECONDS + SCORES_SECONDS);
    seen.push(match.view().place);
    assert.equal(match.round, 2);
    run(match, READY_SECONDS + ROUND_SECONDS + SCORES_SECONDS);
    seen.push(match.view().place);
    return seen;
  };
  const firsts = new Set<string>();
  for (let i = 0; i < 40; i++) {
    const seen = visits(new Match(['a', 'b']));
    firsts.add(seen[0]!);
    assert.deepEqual([...seen].sort(), [...PLACE_IDS].sort());
  }
  assert.equal(firsts.size, 3);
  for (const place of PLACE_IDS) assert.deepEqual(visits(new Match(['a', 'b'], { place })), [place, place, place]);
  assert.equal(placeFor('beach'), 'beach');
  for (const pick of [undefined, 'each', 'moon', 'toString', 1]) assert.equal(placeFor(pick), null);
});

test('everyone is put somewhere clear in the new place each round', () => {
  const match = new Match(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  for (let r = 1; r <= ROUNDS; r++) {
    assert.equal(match.round, r);
    const { starts } = match.place;
    assert.equal(new Set(match.players.map((p) => starts.findIndex((s) => s.x === p.x && s.z === p.z))).size, 8);
    run(match, (r === 1 ? FIRST_READY_SECONDS : READY_SECONDS) + ROUND_SECONDS + SCORES_SECONDS);
  }
});
