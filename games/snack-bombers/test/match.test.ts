import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nestAt, spotAt, SPOTS } from '../src/beach.ts';
import { Match } from '../src/match.ts';
import { FRIES, isBig, PIZZA, SNACKS, WATERMELON } from '../src/snacks.ts';
import {
  BREAK_SECONDS, DROPPER_WAIT, LOOSE_SECONDS, OVER_SECONDS, PICK_SECONDS, READY_SECONDS, ROUND_SECONDS, RUSH_SECONDS, SNACKS_MOST, TUMBLE_SECONDS,
} from '../src/tuning.ts';
import { dice, DT, lying, noMore, playing, put, run, toward } from './help.ts';

const near = (a: number, b: number, by = 0.15) => assert.ok(Math.abs(a - b) <= by, `${a} is not about ${b}`);
const whats = (match: Match) => match.news.map((h) => h.what);

test('three rounds of 90 seconds, with the scores between them and at the end', () => {
  const match = new Match(['a', 'b']);
  near(run(match, 60, () => match.phase !== 'pick'), PICK_SECONDS);
  assert.equal(match.phase, 'ready');
  for (const round of [0, 1, 2]) {
    assert.equal(match.round, round);
    near(run(match, 60, () => match.phase === 'play'), READY_SECONDS);
    near(run(match, 200, () => match.phase !== 'play'), ROUND_SECONDS);
    assert.equal(match.results!.length, 2);
    assert.deepEqual(match.results![0]!.rounds.length, round + 1);
    if (round < 2) near(run(match, 60, () => match.phase === 'ready'), BREAK_SECONDS);
  }
  assert.equal(match.phase, 'over');
  near(run(match, 60), OVER_SECONDS);
  assert.ok(match.finished);
});

test('five rounds go on for five', () => {
  const match = new Match(['a'], 5);
  run(match, 900);
  assert.equal(match.results![0]!.rounds.length, 5);
  near(match.time, PICK_SECONDS + 5 * (READY_SECONDS + ROUND_SECONDS) + 4 * BREAK_SECONDS + OVER_SECONDS, 1);
});

test('nobody moves until the round starts, and then everyone glides off their nest', () => {
  const match = new Match(['a', 'b']);
  const [a] = match.gulls;
  match.steer('a', { steer: 1, push: 1, flap: true, dive: false }, 1);
  const from = { ...a! };
  run(match, 60, () => match.phase === 'play');
  assert.equal(a!.x, from.x);
  match.steer('a', { steer: 0, push: 0, flap: false, dive: false }, 2);
  run(match, 1);
  assert.ok(a!.z < from.z - 14, 'toward the beach');
});

test('flying low through a snack takes it by itself, one at a time', () => {
  const match = playing(['a']);
  noMore(match);
  const spot = SPOTS.findIndex((s) => !s.held && s.z > -8);
  match.snacks = [{ id: 1, kind: FRIES, spot, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, by: '' }];
  const { x, z } = SPOTS[spot]!;
  const a = put(match, 'a', x, 8, z - 6);
  run(match, 0.8);
  assert.equal(a.held, null, 'too high');
  put(match, 'a', x + 1, 1, z - 6);
  run(match, 0.8);
  assert.equal(a.held, FRIES);
  assert.equal(match.snacks.length, 0);
  assert.deepEqual(match.news.map((h) => [h.what, h.who, h.kind, h.num]), [['steal', 'a', FRIES, SPOTS[spot]!.owner]]);
  // With a full beak it goes straight past the next one.
  lying(match, WATERMELON, x, 0.35, z);
  put(match, 'a', x, 1, z - 6);
  run(match, 0.8);
  assert.equal(a.held, FRIES);
  assert.equal(match.snacks.length, 1);
});

test('a snack in a walker’s hand is wherever they are', () => {
  const match = playing(['a']);
  noMore(match);
  const spot = SPOTS.findIndex((s) => s.held && s.z === 0);
  match.snacks = [{ id: 1, kind: FRIES, spot, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, by: '' }];
  const at = spotAt(SPOTS[spot]!, match.time);
  const a = put(match, 'a', at.x, at.y, at.z - 1);
  run(match, DT);
  assert.equal(a.held, FRIES);
});

test('two gulls at one snack: the nearest gets it, whoever is first in the list', () => {
  for (const [first, second] of [['a', 'b'], ['b', 'a']] as const) {
    const match = playing(['a', 'b']);
    noMore(match);
    lying(match, FRIES, 20, 0.35, 0);
    put(match, first, 20, 1, -1.4);
    put(match, second, 21.9, 1, -1.4);
    run(match, DT);
    assert.equal(match.gull(first)!.held, FRIES);
    assert.equal(match.gull(second)!.held, null);
  }
});

test('taking it to your own nest scores what it is worth, and it goes on the pile', () => {
  for (const [kind, { points }] of SNACKS.entries()) {
    const match = playing(['a', 'b']);
    const a = match.gull('a')!;
    const [mine, theirs] = [nestAt(a.nest), nestAt(match.gull('b')!.nest)];
    a.held = kind;
    put(match, 'a', theirs.x, theirs.y + 1, theirs.z);
    match.tick();
    assert.equal(a.held, kind, 'someone else’s nest is no use');
    put(match, 'a', mine.x, mine.y + 1, mine.z);
    match.tick();
    assert.equal(a.held, null);
    assert.equal(a.round, points);
    assert.equal(match.view().gulls[0]!.haul, String(kind));
    assert.equal(match.view().gulls[0]!.total, points);
    assert.equal(match.news.at(-1)!.num, points);
  }
});

test('in the last 15 seconds it counts double', () => {
  const match = playing(['a']);
  const a = match.gull('a')!;
  const nest = nestAt(a.nest);
  const home = () => {
    a.held = PIZZA;
    put(match, 'a', nest.x, nest.y, nest.z);
    match.tick();
  };
  run(match, 200, () => match.clock <= RUSH_SECONDS + 0.2);
  home();
  assert.equal(a.round, 5);
  run(match, 0.5);
  home();
  assert.equal(a.round, 15);
});

test('diving onto someone from above makes them tumble for a second and drop their snack', () => {
  const match = playing(['a', 'b']);
  noMore(match);
  match.snacks = [];
  const b = put(match, 'b', -20, 9, -10, { held: PIZZA });
  const a = put(match, 'a', -20, 11, -10.5, { vy: -12, fly: { steer: 0, push: 0, flap: false, dive: true } });
  match.tick();
  assert.ok(b.tumble > 0 && b.held === null);
  assert.ok(a.vy > 0 && a.tumble === 0 && a.held === null, 'nobody just takes it in the same moment');
  assert.deepEqual(match.news.map((h) => [h.what, h.who, h.whom, h.kind]), [['bump', 'a', 'b', PIZZA]]);
  assert.equal(match.snacks[0]!.spot, -1);
  near(run(match, 5, () => b.tumble === 0), TUMBLE_SECONDS, 0.11);
  // Nobody can bump them again straight away.
  a.held = null;
  put(match, 'b', -20, 9, -10, { safe: 1 });
  put(match, 'a', -20, 11, -10.5, { vy: -12, fly: a.fly });
  match.tick();
  assert.equal(b.tumble, 0);
});

test('only a dive from above bumps: not from below, the side or just drifting down', () => {
  for (const [y, vy] of [[7, -12], [9.1, -12], [10.5, -2], [10.5, 5]] as const) {
    const match = playing(['a', 'b']);
    const b = put(match, 'b', -20, 9, -10, { held: PIZZA });
    put(match, 'a', -20, y, -10.5, { vy });
    match.tick();
    assert.equal(b.tumble, 0, `from ${y} at ${vy}`);
    assert.equal(b.held, PIZZA);
  }
});

test('it works on someone skimming the sand too', () => {
  const match = playing(['a', 'b']);
  const b = put(match, 'b', -9, 1, -30, { held: FRIES });
  put(match, 'a', -9, 10, -30.5, { fly: { steer: 0, push: 0, flap: false, dive: true } });
  // Diving is faster, so start a bit behind.
  match.gull('a')!.z -= 4;
  run(match, 1.2, () => b.tumble > 0);
  assert.ok(b.tumble > 0);
});

test('a snack that is knocked loose falls, anyone can have it, and whoever had it has to wait', () => {
  const match = playing(['a', 'b']);
  noMore(match);
  match.snacks = [];
  const a = put(match, 'a', -20, 5, -30, { held: WATERMELON });
  put(match, 'b', 60, 15, 40);
  match.fright(a);
  assert.equal(a.held, null);
  assert.deepEqual(whats(match), ['bite']);
  const [s] = match.snacks;
  run(match, 1.2);
  near(s!.y, 0.35);
  a.safe = 0;
  put(match, 'a', s!.x, 1, s!.z, { speed: 0 });
  s!.age = DROPPER_WAIT - 0.2;
  match.tick();
  assert.equal(a.held, null);
  put(match, 'b', s!.x, 1, s!.z);
  match.tick();
  assert.equal(match.gull('b')!.held, WATERMELON);
  assert.equal(match.news.at(-1)!.what, 'catch');
});

test('a loose snack lands on the pier or slides off an umbrella, floats, and is gone after a while', () => {
  const match = playing(['a']);
  noMore(match);
  put(match, 'a', 60, 15, 40);
  for (const [x, z, y] of [[20, 43.5, 2.95], [40, 30, 0.35]] as const) {
    const s = lying(match, FRIES, x, 9, z);
    s.age = 0;
    run(match, 3);
    near(s.y, y);
  }
  const spot = SPOTS.find((o) => !o.held)!;
  // Over an umbrella, wherever it goes it ends up on the sand.
  const s = lying(match, FRIES, spot.x - 4.6, 9, spot.z - 3.1);
  s.age = 0;
  run(match, 4);
  near(s.y, 0.35);
  run(match, LOOSE_SECONDS);
  assert.equal(match.snacks.length, 0);
});

test('nobody can drop or steal between rounds, while tumbling, or with nothing', () => {
  const match = playing(['a']);
  match.drop('a');
  assert.deepEqual(whats(match), []);
  const a = put(match, 'a', 0, 9, 0, { held: FRIES, tumble: 0.5 });
  match.drop('a');
  assert.equal(a.held, FRIES);
  run(match, 200, () => match.phase === 'break');
  a.held = FRIES;
  match.drop('a');
  assert.equal(a.held, FRIES);
});

test('new snacks keep coming, near nobody, and there are always some big ones', () => {
  for (const ids of [['a'], ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']]) {
    const match = playing(ids);
    const plenty = Math.min(SNACKS_MOST, 9 + ids.length * 2);
    assert.equal(match.snacks.length, plenty);
    assert.ok(match.snacks.filter((s) => isBig(s.kind)).length >= 2);
    for (let n = 0; n < 6; n++) {
      match.snacks.splice(0, 3);
      run(match, 6);
    }
    assert.ok(match.snacks.length >= plenty - 2, `${match.snacks.length} of ${plenty}`);
    assert.ok(match.snacks.filter((s) => isBig(s.kind)).length >= 2);
    assert.equal(new Set(match.snacks.map((s) => s.spot)).size, match.snacks.length, 'one in each place');
  }
});

test('someone who was just robbed has nothing new for a while', () => {
  const match = playing(['a'], 3, 4);
  const spot = SPOTS.findIndex((s) => s.held && s.z === 0);
  const at = spotAt(SPOTS[spot]!, match.time);
  match.snacks = [{ id: 1, kind: FRIES, spot, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, by: '' }];
  put(match, 'a', at.x, at.y, at.z);
  match.tick();
  assert.equal(match.gull('a')!.held, FRIES);
  put(match, 'a', 60, 20, 60);
  run(match, 5, () => match.snacks.some((s) => s.spot === spot));
  assert.ok(!match.snacks.some((s) => s.spot === spot));
});

test('points add up over the rounds, and the most wins', () => {
  const match = playing(['a', 'b', 'c']);
  const give = (id: string, n: number) => { match.gull(id)!.round = n; };
  give('a', 9);
  give('b', 5);
  run(match, 100, () => match.phase === 'break');
  assert.deepEqual(match.view().results!.map((r) => [r.id, r.total]), [['a', 9], ['b', 5], ['c', 0]]);
  assert.equal(match.view().gulls[0]!.total, 9);
  run(match, 60, () => match.phase === 'play');
  assert.equal(match.view().gulls[0]!.round, 0);
  assert.equal(match.view().gulls[0]!.total, 9);
  assert.equal(match.view().gulls[0]!.haul, '');
  give('b', 4);
  assert.deepEqual(match.winnerIds(), ['a', 'b'], 'a tie');
  give('b', 5);
  run(match, 400);
  assert.deepEqual(match.winnerIds(), ['b']);
});

test('nobody wins if nobody gets anything', () => {
  const match = playing(['a', 'b']);
  run(match, 900);
  assert.deepEqual(match.winnerIds(), []);
});

test('leaving drops your snack and takes you out of the scores', () => {
  const match = playing(['a', 'b']);
  noMore(match);
  match.snacks = [];
  put(match, 'a', 0, 9, 0, { held: PIZZA, round: 50 });
  match.gull('b')!.round = 1;
  match.leave('a');
  assert.deepEqual(match.view().gulls.map((g) => g.id), ['b']);
  assert.equal(match.snacks[0]!.kind, PIZZA);
  run(match, 900);
  assert.deepEqual(match.winnerIds(), ['b']);
  assert.equal(match.results!.length, 1);
  match.leave('b');
  assert.deepEqual(match.winnerIds(), []);
});

test('a hat each, all different, which can be changed until the first round', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const match = new Match(ids);
  assert.equal(new Set(match.gulls.map((g) => g.hat)).size, 8);
  match.dress('a', 5);
  assert.equal(match.view().gulls[0]!.hat, 5);
  run(match, 60, () => match.phase === 'play');
  match.dress('a', 2);
  assert.equal(match.view().gulls[0]!.hat, 5);
});

test('eight simple gulls play a whole game, and everyone gets something', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const match = new Match(ids, 3, dice(11));
  let most = 0;
  run(match, 900, () => false, () => {
    if (match.phase !== 'play') return;
    for (const g of match.gulls) {
      const nest = nestAt(g.nest);
      const spots = match.snacks.map((s) => match.whereIs(s)).sort((p, q) => Math.hypot(p.x - g.x, p.z - g.z) - Math.hypot(q.x - g.x, q.z - g.z));
      const to = g.held !== null ? { ...nest, y: nest.y + 0.5 } : spots[g.number % Math.max(1, Math.min(3, spots.length))] ?? nest;
      match.steer(g.id, toward(g, to), 1);
    }
    most = Math.max(most, JSON.stringify(match.view()).length);
  });
  for (const { id, total } of match.results!) assert.ok(total >= 15, `${id} got ${total}`);
  assert.ok(most < 6000, `a state of ${most} bytes`);
});
