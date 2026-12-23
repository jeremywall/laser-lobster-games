import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Match } from '../src/match.ts';
import { groundAt, HALF_X, HALF_Z, isFlat, onTable, strengthOf } from '../src/town.ts';
import {
  BOX_SECONDS, CLIMB_SECONDS, CRASH_HITS, DOWN_SECONDS, FLAT_SECONDS, HOP_SPEED, OFF_DROP, ROUND_SECONDS, ROUNDS, SAFE_SECONDS, STEP_UP,
} from '../src/tuning.ts';
import { build, dadComes, place, run, score, seeded, smash, started, until, untilPhase } from './help.ts';

/** `a` right behind `b`, facing them, in the middle of an empty table. */
function faceOff(ids = ['a', 'b']): Match {
  const match = started(ids);
  build(match, [{ x: 7, z: 6 }]);
  match.players.forEach((p, i) => place(p, -6 + i * 2, 6));
  place(match.find('a')!, 0, 0, Math.PI / 2);
  place(match.find('b')!, 1.3, 0, 0);
  return match;
}

test('you can walk, and hop', () => {
  const match = started(['a', 'b']);
  build(match, []);
  // An empty town is a flat one, so leave something standing.
  build(match, [{ x: 7, z: 6 }]);
  const a = match.find('a')!;
  place(a, 0, 0);
  match.steer('a', 1, 0, 5);
  match.hop('a');
  run(match, 0.3);
  assert.ok(a.x > 0.7 && a.y > 0.5);
  assert.equal(a.hops, 1);
  assert.equal(match.view('a').players[0]!.seen, 5);
  match.steer('a', 0, 0, 6);
  run(match, 1);
  assert.equal(a.y, 0);
  assert.ok(Math.abs(a.vx) < 0.01);
  assert.ok(HOP_SPEED > 0 && STEP_UP > 0);
});

test('a smash knocks a rival over for about a second, and then they’re safe for two', () => {
  const match = faceOff();
  const [a, b] = [match.find('a')!, match.find('b')!];
  match.smash('a');
  match.tick();
  assert.ok(match.isDown(b));
  assert.equal(b.knocks, 1);
  // They can't do anything while they're down.
  match.steer('b', -1, 0, 1);
  match.hop('b');
  match.smash('b');
  const from = b.x;
  run(match, DOWN_SECONDS - 0.1);
  assert.ok(b.x > from + 1, 'slid the wrong way');
  assert.equal(b.hops + b.smashes, 0);
  match.steer('b', 0, 0, 2);
  run(match, 0.15);
  assert.equal(match.isDown(b), false);
  assert.equal(match.isSafe(b), true);
  place(a, b.x - 1.2, b.z, Math.PI / 2);
  smash(match, 'a');
  assert.equal(b.knocks, 1, 'knocked over while safe');
  run(match, SAFE_SECONDS);
  assert.equal(match.isSafe(b), false);
  place(a, b.x - 1.2, b.z, Math.PI / 2);
  smash(match, 'a');
  assert.equal(b.knocks, 2);
});

test('two players can knock each other over at the same moment', () => {
  const match = faceOff();
  match.find('b')!.yaw = -Math.PI / 2;
  match.smash('a');
  match.smash('b');
  match.tick();
  assert.ok(match.isDown(match.find('a')!) && match.isDown(match.find('b')!));
});

test('a smash is judged by where the rival was on the smasher’s screen', () => {
  const match = faceOff();
  match.madeAt = 10_000;
  match.tick();
  const b = match.find('b')!;
  const { past } = b;
  Object.assign(b, { x: 5, past });
  for (let i = 0; i < 2; i++) match.tick();
  match.smash('a', match.madeAt);
  match.tick();
  assert.equal(b.knocks, 0);
  run(match, 1);
  const again = faceOff();
  again.madeAt = 10_000;
  again.tick();
  const rival = again.find('b')!;
  rival.x = 5;
  again.tick();
  again.smash('a', again.madeAt - 100);
  again.tick();
  assert.equal(rival.knocks, 1);
});

test('falling into a building counts as the smasher’s hit, and only once', () => {
  const match = faceOff();
  const [house] = build(match, [{ x: 3.4, z: 0, floors: 2, d: 3 }]);
  match.smash('a');
  run(match, DOWN_SECONDS + 0.2);
  assert.equal(house!.floors.length, CRASH_HITS >= strengthOf('house', match.tough) ? 1 : 2);
  assert.deepEqual([...house!.helpers], [['a', Math.min(CRASH_HITS, strengthOf('house', match.tough))]]);
});

test('bringing a building down with a rival scores its points', () => {
  const match = faceOff();
  build(match, [{ x: 3.4, z: 0, d: 3 }]);
  match.smash('a');
  run(match, 0.6);
  assert.equal(score(match, 'a'), 1);
  assert.equal(score(match, 'b'), 0);
});

test('walking into a building does nothing to it', () => {
  const match = started(['a', 'b']);
  const [house] = build(match, [{ x: 2 }]);
  place(match.find('a')!, 0, 0);
  match.steer('a', 1, 0, 1);
  run(match, 0.8);
  assert.equal(house!.floors[0]!.hurt, 0);
});

test('off the table, you climb back up after about 3 seconds, and then can’t be knocked over for a moment', () => {
  const match = faceOff();
  const b = match.find('b')!;
  place(match.find('a')!, HALF_X - 1.8, 1, Math.PI / 2);
  place(b, HALF_X - 0.6, 1);
  match.smash('a');
  until(match, () => b.status === 'off');
  assert.equal(b.falls, 1);
  assert.ok(b.y < -OFF_DROP);
  match.steer('b', -1, 0, 1);
  run(match, CLIMB_SECONDS - 0.1);
  assert.equal(b.status, 'off');
  run(match, 0.15);
  assert.equal(b.status, 'in');
  assert.ok(onTable(b.x, b.z) && b.x > HALF_X - 2, 'came back somewhere else');
  assert.ok(match.isSafe(b));
});

test('you come back on a free spot, even at a crowded edge', () => {
  const match = started(['a', 'b', 'c']);
  const a = match.find('a')!;
  place(match.find('b')!, 0, HALF_Z - 0.5);
  place(match.find('c')!, 1, HALF_Z - 0.5);
  place(a, 0.5, HALF_Z + 0.2);
  until(match, () => a.status === 'off');
  until(match, () => a.status === 'in');
  assert.equal(groundAt(match.town, a.x, a.z), 0);
  for (const o of match.players.slice(1)) assert.ok(Math.hypot(o.x - a.x, o.z - a.z) >= 0.99);
});

test('three rounds of 90 seconds, a new town each time, and then the winner', () => {
  const match = new Match(['a', 'b'], seeded(3));
  const towns: number[] = [];
  for (let round = 1; round <= ROUNDS; round++) {
    untilPhase(match, 'play');
    assert.equal(match.round, round);
    assert.ok(match.players.every((p) => p.gained === 0));
    towns.push(match.town.length);
    const from = match.now;
    if (round === 2) match.hurt(match.town[0]!, 99, 'b', 0, 0, true);
    until(match, () => match.phase !== 'play');
    assert.ok(Math.abs(match.now - from - ROUND_SECONDS) < 0.06, `${match.now - from}`);
  }
  assert.deepEqual(towns, [25, 28, 31]);
  assert.equal(match.phase, 'over');
  assert.deepEqual(match.winners, ['b']);
  until(match, () => match.finished);
});

test('the round ends early once the whole town is flat, after the dust settles', () => {
  const match = started(['a', 'b']);
  build(match, [{ kind: 'tower', w: 1.2, d: 1.2 }, { z: 2.4 }]);
  match.hurt(match.town[0]!, 99, 'a', 0);
  assert.equal(match.phase, 'play');
  until(match, () => isFlat(match.town));
  const from = match.now;
  match.tick();
  assert.equal(match.view().flat, true);
  until(match, () => match.phase !== 'play');
  assert.ok(Math.abs(match.now - from - FLAT_SECONDS) < 0.11);
  assert.equal(match.phase, 'scores');
  assert.equal(score(match, 'a'), 11);
  untilPhase(match, 'ready');
  assert.equal(match.town.length, 28);
  assert.equal(match.view().flat, false);
});

test('a tie is a shared win', () => {
  const match = new Match(['a', 'b', 'c'], seeded(1));
  match.players[0]!.score = match.players[2]!.score = 12;
  match.players[1]!.score = 11;
  for (let round = 1; round <= ROUNDS; round++) {
    untilPhase(match, 'play');
    match.visits = [];
    until(match, () => match.phase !== 'play');
  }
  assert.deepEqual(match.winners, ['a', 'c']);
});

test('you can pick a monster before the first round, and not after', () => {
  const match = new Match(['a', 'b'], seeded(1));
  match.pick('a', 'hamster');
  assert.equal(match.find('a')!.kind, 'hamster');
  untilPhase(match, 'play');
  match.pick('a', 'crab');
  match.visits = [];
  until(match, () => match.phase === 'ready' && match.round === 2);
  match.pick('a', 'crab');
  assert.equal(match.find('a')!.kind, 'hamster');
});

test('people can leave at any time, and the last one left wins', () => {
  const match = started(['a', 'b', 'c']);
  const [steeple] = build(match, [{ kind: 'steeple' }, { x: 6 }]);
  match.hurt(steeple!, 2, 'b', 0);
  match.leave('b');
  match.leave('nobody');
  assert.equal(match.phase, 'play');
  match.hurt(steeple!, 99, 'a', 0);
  assert.equal(score(match, 'a'), 10, 'someone who’s left shouldn’t get a share');
  // Whoever felled it has gone by the time it lands.
  match.leave('a');
  assert.equal(match.phase, 'over');
  assert.deepEqual(match.winners, ['c']);
  until(match, () => match.finished);
});

test('a building felled by someone who’s left still lands', () => {
  const match = started(['a', 'b', 'c']);
  const [tower, house] = build(match, [{ kind: 'tower', w: 1.2, d: 1.2 }, { z: 2.4 }, { x: 7 }]);
  match.hurt(tower!, 99, 'a', 0);
  match.leave('a');
  until(match, () => !tower!.fall);
  assert.equal(house!.floors.length, 0);
  assert.equal(score(match, 'b') + score(match, 'c'), 0);
});

test('someone can leave from the toy box or from off the table', () => {
  const match = started(['a', 'b', 'c', 'd']);
  dadComes(match);
  until(match, () => match.dad()?.stage === 'look');
  match.steer('a', 1, 0, 1);
  until(match, () => match.find('a')!.status === 'box');
  match.leave('a');
  place(match.find('b')!, 0, HALF_Z + 0.5);
  until(match, () => match.find('b')!.status === 'off');
  match.leave('b');
  run(match, BOX_SECONDS + CLIMB_SECONDS);
  assert.deepEqual(match.players.map((p) => [p.id, p.status]), [['c', 'in'], ['d', 'in']]);
  assert.equal(match.phase, 'play');
});

test('eight players mashing every button never leaves anyone stuck in a wall', () => {
  const random = seeded(11);
  const match = new Match(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], seeded(5));
  let scored = 0;
  for (let i = 0; !match.finished && i < 20_000; i++) {
    for (const p of match.players) {
      if (random() < 0.08) match.steer(p.id, random() * 2 - 1, random() * 2 - 1, i);
      if (random() < 0.1) match.smash(p.id);
      if (random() < 0.03) match.hop(p.id);
      if (random() < 0.05) match.power(p.id);
    }
    match.tick();
    for (const p of match.onTop()) {
      assert.ok([p.x, p.y, p.z, p.vx, p.vy, p.vz].every(Number.isFinite));
      if (onTable(p.x, p.z) && p.y >= 0) assert.ok(p.y >= groundAt(match.town, p.x, p.z) - 1e-6, 'inside a building');
      assert.ok(p.score >= 0);
    }
    scored = Math.max(scored, ...match.players.map((p) => p.score));
  }
  assert.ok(match.finished);
  assert.ok(scored > 0 && match.players.some((p) => p.caught > 0) && match.players.some((p) => p.knocks > 0));
});
