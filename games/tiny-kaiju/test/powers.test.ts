import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Match } from '../src/match.ts';
import { lastsFor, MONSTERS, waitFor } from '../src/shared.ts';
import type { MonsterKind } from '../src/shared.ts';
import { cellAt, cells, strengthOf } from '../src/town.ts';
import { CRASH_HITS, GRACE_SECONDS, ROLL_HITS, SODA_HITS, SODA_REACH, SPIN_HITS, TALL, THROW_HITS, TONGUE_HITS } from '../src/tuning.ts';
import { build, dadComes, place, power, run, score, started, until } from './help.ts';

/** `a` in the middle of an empty table facing +x, with the others well out of the way. */
function alone(ids = ['a', 'b']): Match {
  const match = started(ids);
  build(match, [{ x: 7, z: 6 }]);
  match.players.forEach((p, i) => place(p, -7 + i * 1.5, -6));
  place(match.find('a')!, 0, 0, Math.PI / 2);
  return match;
}

test('every power starts, ends, and then has to wait', () => {
  for (const kind of MONSTERS) {
    const match = alone();
    const a = match.find('a')!;
    power(match, 'a', kind);
    const from = match.now;
    const view = () => match.view('a').players[0]!;
    assert.equal(a.powers, 1, kind);
    assert.ok(view().busy > 0 && view().powerWait > lastsFor(kind));
    until(match, () => !a.doing);
    assert.ok(Math.abs(match.now - from - lastsFor(kind)) < 0.06, `${kind} lasted ${match.now - from}`);
    assert.equal(view().busy, 0);
    // Too soon, and then not.
    run(match, waitFor(kind) - lastsFor(kind) - 0.5);
    match.power('a');
    run(match, 0.3);
    assert.equal(a.powers, 1, `${kind} didn’t wait`);
    run(match, 0.3);
    match.power('a');
    match.tick();
    assert.equal(a.powers, 2, kind);
  }
});

test('nobody smashes while they’re using a power, and being knocked over stops it', () => {
  const match = alone();
  const [a, b] = [match.find('a')!, match.find('b')!];
  power(match, 'a', 'lizard');
  match.smash('a');
  match.tick();
  assert.equal(a.smashes, 0);
  match.knock(a, b.id, 1, 0);
  assert.equal(a.doing, null);
  assert.ok(match.view().players[0]!.powerWait > 5, 'the wait should still count');
});

test('lizard: the soda goes through everything in a line, and nothing beside it', () => {
  const match = alone(['a', 'b', 'c']);
  const lots = build(match, [{ x: 1.6, floors: 2 }, { x: 5, floors: 2 }, { x: SODA_REACH + 2.5 }, { x: 1.6, z: 3 }, { x: -2 }]);
  place(match.find('b')!, 3.2, 0);
  place(match.find('c')!, 3.2, 1.6);
  power(match, 'a', 'lizard');
  run(match, 0.1);
  assert.equal(lots[1]!.helpers.size, 0, 'it got there at once');
  run(match, 0.6);
  // The rival's knocked into the second one, which counts too.
  assert.deepEqual(lots.map((b) => b.helpers.get('a') ?? 0), [SODA_HITS, SODA_HITS + CRASH_HITS, 0, 0, 0]);
  assert.deepEqual(match.players.map((p) => p.knocks), [0, 1, 0]);
});

test('crab: picks up what’s to hand, and throws it at a building or a rival', () => {
  const match = alone();
  const [near] = build(match, [{ kind: 'barn', x: 5, w: 1.5, d: 3, floors: 2 }]);
  power(match, 'a', 'crab');
  assert.equal(match.view().players[0]!.holding, 'car');
  until(match, () => match.thrown.length > 0);
  assert.equal(match.view().flying[0]!.what, 'car');
  until(match, () => match.thrown.length === 0);
  assert.equal(near!.helpers.get('a'), THROW_HITS);
  const again = alone();
  const b = again.find('b')!;
  place(b, 4, 0);
  power(again, 'a', 'crab');
  run(again, 1.2);
  assert.equal(b.knocks, 1);
  // By some trees it's a tree.
  const wood = cells(1, 'T')[0]!;
  const at = cellAt(wood.column, wood.row);
  place(again.find('a')!, at.x, at.z);
  power(again, 'a', 'crab');
  assert.equal(again.view().players[0]!.holding, 'tree');
});

test('hamster: rolls straight through houses, bounces off big buildings, bowls people over and can’t be knocked over', () => {
  const match = alone();
  const [near, barn] = build(match, [{ x: 2, floors: 2, d: 2 }, { kind: 'barn', x: 7, w: 1.5, d: 4, floors: 2 }]);
  const [a, b] = [match.find('a')!, match.find('b')!];
  place(b, 4.5, 0);
  power(match, 'a', 'hamster');
  match.knock(a, 'b', 1, 0);
  assert.equal(a.knocks, 0);
  until(match, () => !a.doing);
  assert.equal(near!.floors.length, 0);
  assert.equal(score(match, 'a'), 1);
  assert.equal(b.knocks, 1);
  assert.equal(barn!.helpers.get('a'), ROLL_HITS);
  assert.ok(a.x > 4);
});

test('hamster: the ball keeps rolling with nothing pushed, and turns when it is', () => {
  const match = alone();
  const a = match.find('a')!;
  power(match, 'a', 'hamster');
  run(match, 0.5);
  assert.ok(a.x > 2 && Math.abs(a.z) < 0.01);
  match.steer('a', 0, 1, 1);
  run(match, 0.6);
  assert.ok(a.z > 1);
});

test('moth: the gust is most of a topple for tall ones, takes the top off a stack, and pushes rivals without knocking them over', () => {
  const match = alone();
  const [tower, hall] = build(match, [{ kind: 'tower', x: 3.8, z: 1.4, w: 1.2, d: 1.2 }, { kind: 'hall', x: 3.8, z: -1.6, w: 1.5, d: 1.45, floors: 4 }, { x: 7, z: 6 }]);
  const b = match.find('b')!;
  place(b, 1.7, 0);
  power(match, 'a', 'moth');
  run(match, 0.6);
  assert.equal(hall!.floors.length, 3);
  assert.equal(b.knocks, 0);
  assert.ok(b.x > 2, `pushed to ${b.x}`);
  const hits = Math.ceil(strengthOf('tower', match.tough) * TALL.tower.gust);
  assert.equal(tower!.helpers.get('a'), hits);
  // A few of those bring it down, away from the moth.
  for (let i = 1; i * hits < strengthOf('tower', match.tough); i++) {
    power(match, 'a', 'moth');
    until(match, () => !match.find('a')!.doing);
  }
  assert.ok(tower!.fall && Math.abs(tower!.fall.yaw - Math.PI / 2) < 0.01);
});

test('a rival pushed into a building hurts it, to the credit of whoever pushed them', () => {
  const match = alone();
  const [house] = build(match, [{ x: 7, d: 3, kind: 'barn', floors: 2 }]);
  const b = match.find('b')!;
  place(b, 4.6, 0);
  match.push(b, 'a', 1, 0, 9, 0.55);
  run(match, 0.6);
  assert.ok((house!.helpers.get('a') ?? 0) > 0);
});

test('frog: the tongue yanks the first rival, or pulls a whole floor out', () => {
  const match = alone(['a', 'b', 'c']);
  const [b, c] = [match.find('b')!, match.find('c')!];
  const [hall] = build(match, [{ kind: 'hall', x: 5.6, d: 3, floors: 4 }]);
  place(b, 3.8, 0);
  place(c, 2.6, 2);
  power(match, 'a', 'frog');
  run(match, 1);
  assert.deepEqual([b.knocks, c.knocks], [1, 0]);
  assert.ok(b.x > 0.6 && b.x < 2.4, `yanked to ${b.x}`);
  assert.equal(hall!.floors.length, 4, 'it only gets one thing');
  place(b, -7, -6);
  place(match.find('a')!, 2, 0, Math.PI / 2);
  power(match, 'a', 'frog');
  run(match, 0.5);
  assert.deepEqual(hall!.floors.map((f) => f.was), [1, 2, 3]);
});

test('frog: a tall one takes a few smashes’ worth, and falls the frog’s way', () => {
  const match = alone();
  const [tower] = build(match, [{ kind: 'tower', x: 4, w: 1.2, d: 1.2 }, { x: -7, z: 6 }]);
  power(match, 'a', 'frog');
  run(match, 0.6);
  assert.equal(tower!.helpers.get('a'), TONGUE_HITS);
  match.hurt(tower!, strengthOf('tower', match.tough) - TONGUE_HITS - 1, 'a', 0);
  power(match, 'a', 'frog');
  until(match, () => tower!.fall !== null);
  assert.ok(Math.sin(tower!.fall!.yaw) < -0.99);
});

test('dino: the spin hits everything all around, once', () => {
  const match = alone(['a', 'b', 'c']);
  const lots = build(match, [{ kind: 'barn', x: 2.2, floors: 2 }, { kind: 'barn', x: -2.2, floors: 2 }, { kind: 'barn', x: 6 }]);
  place(match.find('b')!, 0, 1.6);
  place(match.find('c')!, 0, -1.6);
  power(match, 'a', 'dino');
  run(match, 0.6);
  assert.deepEqual(lots.map((b) => b.helpers.get('a') ?? 0), [SPIN_HITS, SPIN_HITS, 0]);
  assert.deepEqual(match.players.map((p) => p.knocks), [0, 1, 1]);
});

test('a power is judged by where the rival was on the screen of whoever used it', () => {
  const match = alone();
  match.madeAt = 10_000;
  const b = match.find('b')!;
  place(b, 3, 0);
  run(match, 0.3);
  match.power('a', match.madeAt - 150);
  Object.assign(match.find('a')!, { kind: 'dino' as MonsterKind });
  place(match.find('a')!, 1.2, 0);
  const { past } = b;
  Object.assign(b, { x: 6, past });
  match.tick();
  assert.equal(b.knocks, 1);
});

test('Dad stops every power, pressing the button gets you caught, and nothing pushes or hits anybody', () => {
  for (const kind of MONSTERS) {
    const match = alone();
    const [a, b] = [match.find('a')!, match.find('b')!];
    place(b, 1.8, 0);
    dadComes(match);
    until(match, () => (match.dad()?.left ?? 9) < 0.06);
    // It only just starts before the door opens.
    a.kind = kind;
    match.power('a');
    match.tick();
    until(match, () => match.dad()?.stage === 'look');
    b.downUntil = 0;
    const { flung } = b;
    run(match, GRACE_SECONDS + 0.4);
    assert.equal(a.doing, null, kind);
    assert.equal(b.flung, flung, `${kind} still hit somebody`);
    assert.equal(a.status, 'in', `${kind} was caught for something from before`);
    a.powerReadyAt = 0;
    match.power('a');
    match.tick();
    assert.equal(a.status, 'box', kind);
  }
});

test('something already in the air when he looks still lands, but goes through people', () => {
  const match = alone();
  const b = match.find('b')!;
  const [barn] = build(match, [{ kind: 'barn', x: 6, d: 3, w: 1.5, floors: 2 }]);
  place(b, 4, 0);
  dadComes(match);
  until(match, () => (match.dad()?.left ?? 9) < 0.7);
  power(match, 'a', 'crab');
  until(match, () => match.dad()?.stage === 'look');
  assert.equal(match.thrown.length, 1);
  until(match, () => match.thrown.length === 0);
  assert.equal(match.dad()?.stage, 'look');
  assert.equal(b.knocks, 0);
  assert.equal(barn!.helpers.get('a'), THROW_HITS);
});
