import assert from 'node:assert/strict';
import { test } from 'node:test';
import { endOf, planVisits } from '../src/dad.ts';
import { HALF_X, onTable } from '../src/town.ts';
import {
  BOX_COST, BOX_SECONDS, GRACE_SECONDS, LOOK_SECONDS, PAUSE_SECONDS, QUIET_SECONDS, ROUND_SECONDS, STEPS_SECONDS, VISIT_GAP,
} from '../src/tuning.ts';
import { build, dadComes, find, place, run, seeded, started, until } from './help.ts';

const looking = (match: ReturnType<typeof started>) => until(match, () => match.dad()?.stage === 'look');

test('he comes two or three times a round, never in the first or last 10 seconds, with a breather in between', () => {
  const random = seeded(2);
  const counts = new Set<number>();
  let pauses = 0;
  let starts = 0;
  for (let i = 0; i < 3000; i++) {
    const visits = planVisits(random);
    counts.add(visits.length);
    assert.ok(visits.some((v) => v.looks));
    assert.ok(visits[0]!.starts >= QUIET_SECONDS && endOf(visits.at(-1)!) <= ROUND_SECONDS - QUIET_SECONDS + 1e-6);
    visits.forEach((v, n) => {
      if (v.looks) assert.ok(v.lasts >= LOOK_SECONDS[0] && v.lasts <= LOOK_SECONDS[1]);
      else {
        pauses++;
        assert.equal(v.lasts, PAUSE_SECONDS);
      }
      if (n > 0) assert.ok(v.starts - endOf(visits[n - 1]!) >= VISIT_GAP - 1e-6);
    });
    starts += visits[0]!.starts / 3000;
  }
  assert.deepEqual([...counts].sort(), [2, 3]);
  assert.ok(pauses > 500);
  assert.ok(starts > QUIET_SECONDS + 5, 'always too early');
});

test('footsteps warn you for 2 seconds, and nobody’s caught during them', () => {
  const match = started(['a', 'b']);
  dadComes(match);
  match.tick();
  const from = match.now;
  assert.equal(match.view().dad?.stage, 'steps');
  match.steer('a', 1, 0, 1);
  until(match, () => match.dad()?.stage !== 'steps');
  assert.ok(Math.abs(match.now - from - STEPS_SECONDS) < 0.06);
  assert.equal(match.view().dad?.stage, 'look');
  assert.equal(match.find('a')!.status, 'in');
});

test('whether he’s going to look in stays secret until he does', () => {
  const [looks, pauses] = [true, false].map((look) => {
    const match = started(['a', 'b']);
    dadComes(match, look);
    match.tick();
    return JSON.stringify(match.view('a'));
  });
  assert.equal(looks, pauses);
});

test('moving, hopping or smashing while he looks puts you in the toy box, after a short grace', () => {
  for (const act of ['move', 'hop', 'smash'] as const) {
    const match = started(['a', 'b']);
    const a = match.find('a')!;
    a.score = a.gained = 7;
    dadComes(match);
    looking(match);
    const does = () => (act === 'move' ? match.steer('a', 0, 1, 1) : act === 'hop' ? match.hop('a') : match.smash('a'));
    run(match, 0.1);
    does();
    run(match, GRACE_SECONDS - 0.2);
    assert.equal(a.status, 'in', `${act} was caught during the grace`);
    if (act === 'move') match.steer('a', 0, 0, 2);
    run(match, 0.5);
    assert.equal(a.status, 'in', `${act} was caught for stopping in time`);
    does();
    match.tick();
    assert.equal(a.status, 'box', `${act} got away with it`);
    assert.equal(a.score, 7 - BOX_COST);
    assert.equal(a.gained, 7 - BOX_COST);
    assert.equal(match.find('b')!.status, 'in');
    run(match, BOX_SECONDS - 0.1);
    assert.equal(a.status, 'box');
    run(match, 0.15);
    assert.equal(a.status, 'in');
    assert.ok(onTable(a.x, a.z));
    assert.ok(match.isSafe(a));
  }
});

test('being caught never takes anyone below zero', () => {
  const match = started(['a', 'b']);
  match.find('a')!.score = 2;
  dadComes(match);
  looking(match);
  run(match, GRACE_SECONDS);
  match.steer('a', 1, 0, 1);
  match.steer('b', 1, 0, 1);
  run(match, 0.1);
  assert.deepEqual(match.players.map((p) => [p.status, p.score]), [['box', 0], ['box', 0]]);
});

test('standing still, or nudging the stick a hair, is fine', () => {
  const match = started(['a', 'b']);
  dadComes(match);
  looking(match);
  match.steer('a', 0.03, 0, 1);
  match.steer('b', 0, 0, 1);
  until(match, () => match.dad() === null);
  assert.ok(match.players.every((p) => p.status === 'in' && p.caught === 0));
});

test('sliding, falling and being knocked over aren’t your fault', () => {
  const match = started(['a', 'b', 'c']);
  build(match, [{ x: 7, z: 6 }]);
  const [a, b, c] = match.players as [typeof match.players[0], typeof match.players[0], typeof match.players[0]];
  place(a!, 0, 0, Math.PI / 2);
  place(b!, 1.3, 0);
  place(c!, -HALF_X + 0.2, 0);
  dadComes(match);
  until(match, () => (match.dad()?.left ?? 9) < 0.3);
  match.smash('a');
  // Still pushing the stick when they're knocked over.
  match.steer('b', 1, 0, 1);
  Object.assign(c!, { vx: -6, vy: 5 });
  looking(match);
  assert.ok(match.isDown(b!) && Math.hypot(b!.vx, b!.vz) > 0.5);
  run(match, 0.5);
  assert.deepEqual(match.players.map((p) => p.caught), [0, 0, 0]);
  assert.equal(c!.falls, 1);
});

test('someone who gets up while he’s looking has a moment to let go', () => {
  const match = started(['a', 'b']);
  build(match, [{ x: 7, z: 6 }]);
  const [a, b] = match.players;
  place(a!, 0, 0, Math.PI / 2);
  place(b!, 1.3, 0);
  dadComes(match);
  until(match, () => (match.dad()?.left ?? 9) < 0.3);
  match.smash('a');
  looking(match);
  until(match, () => {
    match.steer('b', 1, 0, 1);
    return !match.isDown(b!);
  });
  match.steer('b', 1, 0, 1);
  run(match, GRACE_SECONDS - 0.1);
  assert.equal(b!.status, 'in');
  match.steer('b', 1, 0, 1);
  run(match, 0.2);
  assert.equal(b!.status, 'box');
});

test('if he only stops at the door, nobody’s caught', () => {
  const match = started(['a', 'b']);
  dadComes(match, false, PAUSE_SECONDS);
  until(match, () => match.dad()?.stage === 'pause');
  until(match, () => {
    match.steer('a', 0, 1, 1);
    match.smash('b');
    return match.dad() === null;
  });
  assert.ok(match.players.every((p) => p.caught === 0 && p.status === 'in'));
});

test('nobody can be hit while he’s looking, by a smash in the grace or a building coming down', () => {
  const match = started(['a', 'b', 'c']);
  const [tower] = build(match, [{ kind: 'tower', w: 1.2, d: 1.2, x: -5 }, { x: 7, z: 6 }]);
  const [a, b, c] = match.players;
  place(a!, 0, 3, Math.PI / 2);
  place(b!, 1.3, 3);
  place(c!, -3, 0);
  dadComes(match);
  until(match, () => (match.dad()?.left ?? 9) < 0.5);
  match.hurt(tower!, 99, 'a', Math.PI / 2);
  looking(match);
  match.smash('a');
  until(match, () => !tower!.fall);
  assert.equal(match.dad()?.stage, 'look');
  assert.deepEqual([a!.smashes, b!.knocks, c!.knocks], [1, 0, 0]);
});

test('the same smash and building do hit people when he isn’t', () => {
  const match = started(['a', 'b', 'c']);
  build(match, [{ kind: 'tower', w: 1.2, d: 1.2, x: -5 }, { x: 7, z: 6 }]);
  const [a, b, c] = match.players;
  place(a!, 0, 3, Math.PI / 2);
  place(b!, 1.3, 3);
  place(c!, -3, 0);
  match.hurt(find(match, 'tower'), 99, 'a', Math.PI / 2);
  match.smash('a');
  run(match, 1.2);
  assert.deepEqual([b!.knocks, c!.knocks], [1, 1]);
});
