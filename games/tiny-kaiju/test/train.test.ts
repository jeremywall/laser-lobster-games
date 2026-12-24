import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Match } from '../src/match.ts';
import { groundAt, HALF_X, HALF_Z, newTown, startsFor } from '../src/town.ts';
import { inward, nearestTrack, partAt, TRACK_LONG, trackAhead, trackAt } from '../src/track.ts';
import { RADIUS, SAFE_SECONDS, TRAIN_BACK, TRAIN_PARTS, TRAIN_REACH, TRAIN_SPEED, WRECK_HITS } from '../src/tuning.ts';
import { build, dadComes, place, run, score, smash, started, until } from './help.ts';

/** The train's running, and the engine is this far round. */
function running(at: number, ids = ['a', 'b']): Match {
  const match = started(ids);
  build(match, [{ x: 0, z: 0 }]);
  match.players.forEach((p, i) => place(p, -2 + i * 2, 3));
  match.train.reset();
  match.train.at = at;
  return match;
}

test('the track goes once round the town without a gap, on the table and clear of the buildings', () => {
  let last = trackAt(0);
  let turned = 0;
  for (let far = 0.05; far <= TRACK_LONG + 1e-6; far += 0.05) {
    const at = trackAt(far);
    assert.ok(Math.hypot(at.x - last.x, at.z - last.z) < 0.06, `a gap at ${far}`);
    turned += Math.atan2(Math.sin(at.yaw - last.yaw), Math.cos(at.yaw - last.yaw));
    assert.ok(Math.abs(at.x) < HALF_X - 0.5 && Math.abs(at.z) < HALF_Z - 0.5);
    for (const round of [1, 2, 3]) assert.equal(groundAt(newTown(round), at.x, at.z), 0);
    // In is toward the town.
    const side = inward(at);
    assert.ok(Math.hypot(at.x + side.x, at.z + side.z) < Math.hypot(at.x, at.z));
    last = at;
  }
  assert.ok(Math.abs(Math.abs(turned) - Math.PI * 2) < 0.02);
  assert.ok(Math.abs(nearestTrack(trackAt(12)).far - 12) < 0.4);
  assert.equal(trackAhead(TRACK_LONG - 1, 2), 3);
});

test('nobody starts a round on the track', () => {
  for (const round of [1, 2, 3]) for (const s of startsFor(round, 8)) assert.ok(nearestTrack(s).gap > TRAIN_REACH + 0.2);
});

test('it goes round and round', () => {
  const match = running(0);
  const from = match.now;
  until(match, () => match.train.at > TRACK_LONG / 2);
  until(match, () => match.train.at < 1);
  assert.ok(Math.abs(match.now - from - TRACK_LONG / TRAIN_SPEED) < 0.3);
});

test('it knocks over anyone in the way, but only once while they’re getting up, and not somebody up above', () => {
  const match = running(10);
  const [a, b] = match.players;
  const at = trackAt(16);
  place(a!, at.x, at.z);
  until(match, () => a!.knocks === 1);
  assert.equal(score(match, 'b'), 0);
  assert.equal(match.town[0]!.helpers.size, 0);
  run(match, 1 + SAFE_SECONDS - 0.2);
  assert.equal(a!.knocks, 1);
  assert.equal(b!.knocks, 0);
});

test('a smash in time knocks it off the rails into the buildings, to the smasher’s credit', () => {
  const match = running(0);
  // Halfway down the right-hand side, with a row of barns just inside the track.
  const far = nearestTrack({ x: HALF_X, z: 0 }).far;
  const at = trackAt(far);
  const lots = build(match, [-6, -4, -2, 0, 2, 4].map((z) => ({ kind: 'barn' as const, x: at.x - 1.8, z, w: 1.5, d: 1.9, floors: 2 })));
  const a = match.find('a')!;
  place(a, at.x - 0.2, at.z + 2.4, Math.PI);
  match.train.at = far - 1.2;
  // Not in reach yet.
  match.smash('a');
  match.tick();
  assert.equal(match.train.derails, 0);
  match.train.at = far - 10;
  run(match, 0.7);
  match.train.at = far + 0.8;
  smash(match, 'a');
  assert.equal(match.train.derails, 1);
  run(match, 1);
  assert.equal(match.train.view(true).away, true);
  const hurt = lots.reduce((sum, b) => sum + (b.helpers.get('a') ?? 0), 0);
  assert.equal(hurt, WRECK_HITS * TRAIN_PARTS);
  assert.equal(a.knocks, 0);
});

test('it’s back on the track after a while, and can come off again', () => {
  const match = running(20);
  match.train.derail(match, 'a');
  match.train.derail(match, 'a');
  assert.equal(match.train.derails, 1, 'it was already off');
  const from = match.now;
  const { x, z } = partAt(match.train.at, 0);
  place(match.find('b')!, x, z);
  until(match, () => match.train.onTrack);
  assert.ok(Math.abs(match.now - from - TRAIN_BACK) < 0.1);
  match.train.derail(match, 'b');
  assert.equal(match.train.derails, 2);
});

test('coming off, it knocks over rivals but not whoever did it', () => {
  const match = running(0);
  const at = partAt(0, 0);
  const side = inward(at);
  place(match.find('a')!, at.x + side.x * 1.4, at.z + side.z * 1.4);
  place(match.find('b')!, at.x + side.x * 1.4 + RADIUS * 2.2, at.z + side.z * 1.4 + 0.4);
  match.train.derail(match, 'a');
  run(match, 0.6);
  assert.deepEqual(match.players.map((p) => p.knocks), [0, 1]);
});

test('it stops for Dad, on the track or halfway off it, and doesn’t hurt anybody', () => {
  for (const off of [false, true]) {
    const match = running(5);
    const a = match.find('a')!;
    dadComes(match);
    until(match, () => (match.dad()?.left ?? 9) < 0.11);
    if (off) match.train.derail(match, 'b');
    until(match, () => match.dad()?.stage === 'look');
    const before = JSON.stringify([match.train.at, match.train.wreck]);
    const at = off ? match.train.wreck![0]! : partAt(match.train.at, 0);
    place(a, at.x, at.z);
    run(match, 1);
    assert.equal(JSON.stringify([match.train.at, match.train.wreck]), before);
    assert.equal(match.view().train.running, false);
    assert.equal(a.knocks, 0);
    until(match, () => match.dad() === null);
    run(match, 0.2);
    assert.notEqual(JSON.stringify([match.train.at, match.train.wreck]), before);
  }
});
