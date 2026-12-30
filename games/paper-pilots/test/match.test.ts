import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BALL, DART, GLIDER, STUNT } from '../src/folds.ts';
import { Match } from '../src/match.ts';
import { BAY } from '../src/office.ts';
import { SURPRISES } from '../src/surprise.ts';
import {
  BOOST_SPEED, BREAK_SECONDS, LAST_SECONDS, OVER_SECONDS, PICK_SECONDS, POINTS, PRINT_SECONDS, RACE_MOST, READY_SECONDS, THROW_SPEED,
} from '../src/tuning.ts';
import { ahead } from '../src/place.ts';
import { dice, DT, HOME, ORDERS, pilot, plainMatch, put, racing, run, spotIn } from './help.ts';

const near = (a: number, b: number, by = 0.15) => assert.ok(Math.abs(a - b) <= by, `${a} is not about ${b}`);
const whats = (match: Match) => match.news.map((h) => h.what);
/** Just inside the window, about to be out of it. */
const leave = (match: Match, id: string, away = 1, across = 0) => {
  const { x, z } = ahead(match.office.window, BAY.out - away, across);
  return put(match, id, x, 14, z, { yaw: match.office.outYaw, speed: 20 });
};
const { checkpoints: CHECKPOINTS, finish: FINISH } = HOME;
/** In the cubicles, just past their second printer. */
const CUBICLES = spotIn('cubicles', 0, 300);

test('three races, each with a pick, a countdown and the scores', () => {
  const match = new Match(['a', 'b'], 3, dice(1));
  for (const race of [0, 1, 2]) {
    assert.equal(match.race, race);
    assert.equal(match.phase, 'pick');
    near(run(match, 60, () => match.phase !== 'pick'), PICK_SECONDS);
    near(run(match, 60, () => match.phase !== 'ready'), READY_SECONDS);
    leave(match, 'a');
    near(run(match, 200, () => match.phase !== 'race'), LAST_SECONDS + 0.1, 0.2);
    assert.equal(match.results!.length, 2);
    assert.equal(match.results![0]!.races.length, race + 1);
    if (race < 2) near(run(match, 60, () => match.phase === 'pick'), BREAK_SECONDS);
  }
  assert.equal(match.phase, 'over');
  near(run(match, 60), OVER_SECONDS);
  assert.ok(match.finished);
  assert.deepEqual(match.winnerIds(), ['a']);
});

test('five races go on for five', () => {
  const match = new Match(['a'], 5, dice(2));
  run(match, 2000);
  assert.equal(match.plane('a')!.races.length, 5);
});

test('everyone picks a fold before each race, and not during it', () => {
  const match = new Match(['a', 'b', 'c'], 3, dice(3));
  assert.deepEqual(match.planes.map((p) => p.fold), [DART, GLIDER, STUNT]);
  match.choose('a', BALL);
  match.choose('b', 9);
  assert.deepEqual(match.planes.map((p) => p.fold), [BALL, GLIDER, STUNT]);
  run(match, 60, () => match.phase === 'race');
  match.choose('a', DART);
  assert.equal(match.plane('a')!.fold, BALL);
  leave(match, 'a');
  run(match, 60, () => match.phase === 'pick');
  assert.equal(match.plane('a')!.fold, BALL, 'and keeps it until they change it');
  match.choose('a', STUNT);
  assert.equal(match.plane('a')!.fold, STUNT);
});

test('everyone is thrown together from the cart, all level with each other', () => {
  const match = new Match(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], 3, dice(4));
  for (const p of match.planes) match.steer(p.id, { steer: 1, nose: 0, easy: false }, 1);
  const from = match.planes.map((p) => ({ x: p.x, z: p.z }));
  assert.equal(new Set(from.map((f) => f.z)).size, 1);
  assert.equal(new Set(from.map((f) => f.x)).size, 8);
  run(match, 60, () => match.phase === 'race');
  assert.deepEqual(match.planes.map((p) => ({ x: p.x, z: p.z })), from, 'nobody moves until then');
  for (const p of match.planes) match.steer(p.id, { steer: 0, nose: 0, easy: false }, 2);
  run(match, 0.5);
  for (const p of match.planes) assert.ok(p.z > from[0]!.z + 6);
});

test('holding nose-down at the right moment gives a boost, and holding it all along does not', () => {
  const after = (press: number, letGo = 0) => {
    const match = new Match(['a'], 3, dice(5));
    match.choose('a', DART);
    run(match, 60, () => match.phase === 'ready');
    run(match, 60, () => match.phase === 'race', () => match.steer('a', { steer: 0, nose: match.clock <= press + 1e-6 && match.clock > letGo ? -1 : 0, easy: false }, 1));
    return { speed: match.plane('a')!.speed, boosted: whats(match).includes('boost') };
  };
  assert.deepEqual(after(0.5), { speed: THROW_SPEED + BOOST_SPEED, boosted: true });
  assert.deepEqual(after(0.9), { speed: THROW_SPEED + BOOST_SPEED, boosted: true });
  assert.deepEqual(after(2.5), { speed: THROW_SPEED, boosted: false });
  assert.deepEqual(after(0), { speed: THROW_SPEED, boosted: false });
  assert.deepEqual(after(0.8, 0.3), { speed: THROW_SPEED, boosted: false }, 'let go too soon');
});

test('holding on for the boost a bit too long does not fly you into the floor', () => {
  // Whichever way the office goes, and whatever's going on in the first area.
  for (const order of ORDERS) for (const kind of [null, ...SURPRISES]) for (const fold of [DART, GLIDER, STUNT]) {
    const match = plainMatch(['a'], 3, dice(6), order);
    if (kind) match.surprises = [{ kind, section: 1, at: null }];
    match.choose('a', fold);
    const p = match.plane('a')!;
    run(match, 60, () => match.phase === 'race', () => match.steer('a', { steer: 0, nose: match.phase === 'ready' && match.clock < 0.6 ? -1 : 0, easy: false }, 1));
    run(match, 0.9, () => false, () => match.steer('a', { steer: 0, nose: -1, easy: false }, 2));
    run(match, 6, () => false, () => match.steer('a', pilot(p, false, match.office), 3));
    const how = `fold ${fold} with ${kind ?? 'no surprise'} in ${order}`;
    assert.equal(p.out, null, how);
    assert.equal(p.cp, 1, how);
    assert.equal(p.gone, 0, how);
    assert.ok(p.tally.crashed === 0 && p.tally.shredded === 0 && p.tally.vacuumed === 0, how);
  }
});

test('landing on the floor gets you printed at your last checkpoint, 3 seconds later', () => {
  for (const fold of [DART, GLIDER, STUNT]) {
    const match = racing(['a'], { fold });
    const p = put(match, 'a', CUBICLES.x, 14, CUBICLES.z);
    run(match, DT);
    assert.equal(p.cp, 3);
    put(match, 'a', CUBICLES.x, 1, CUBICLES.z + 5, { pitch: -0.8 });
    run(match, 1, () => p.gone > 0);
    assert.ok(whats(match).includes('crash'));
    near(run(match, 10, () => p.gone <= 0), PRINT_SECONDS);
    assert.ok(whats(match).includes('print'));
    const c = CHECKPOINTS[3]!;
    assert.deepEqual([p.x, p.y, p.z, p.fold], [c.x, c.y, c.z, fold]);
    assert.ok(p.speed > 10, 'thrown out of it');
    assert.ok(p.far > c.along, 'and it still counts how far you got');
  }
});

test('the shredder gets everyone, even the ball, which nothing else does', () => {
  const s = HOME.shredders[0]!;
  for (const fold of [DART, BALL]) {
    const match = racing(['a'], { fold });
    const p = put(match, 'a', CUBICLES.x, 14, CUBICLES.z);
    run(match, DT);
    put(match, 'a', s.x - 3, s.high + 4, s.z, { pitch: -0.5, speed: 5 });
    run(match, 2, () => p.gone > 0);
    assert.ok(whats(match).includes('shred'));
    near(run(match, 10, () => p.gone <= 0), PRINT_SECONDS);
    assert.equal(p.z, CHECKPOINTS[3]!.z);
  }
  const match = racing(['a'], { fold: BALL });
  const p = match.plane('a')!;
  run(match, 30, () => false, () => assert.equal(p.gone, 0));
});

test('the race ends 20 seconds after the first plane is out, and the rest are placed by how far they got', () => {
  const match = racing(['a', 'b', 'c', 'd'], { fold: BALL });
  put(match, 'a', 0, 1, 250);
  put(match, 'b', 0, 1, 90);
  const [copy, far] = [match.office.checkpoints[7]!, match.office.routeAt(match.office.checkpoints[7]!.along)];
  put(match, 'c', far.x, 14, far.z, { yaw: copy.yaw });
  run(match, 5);
  leave(match, 'd');
  run(match, 5, () => match.plane('d')!.out !== null);
  near(match.clock, LAST_SECONDS, 0.06);
  // Nobody else moves from here.
  for (const p of match.planes) if (p.id !== 'd') p.gone = 99;
  near(run(match, 60, () => match.phase !== 'race'), LAST_SECONDS);
  assert.deepEqual([...match.results!].sort((x, y) => x.place - y.place).map((r) => r.id), ['d', 'c', 'a', 'b']);
  assert.deepEqual(match.results!.map((r) => r.total), [10, 7, 5, 4]);
  assert.equal(match.results![0]!.share, 1);
  assert.ok(match.results![1]!.out === null && match.results![1]!.share < 1);
});

test('two out in the same moment: whoever got there sooner', () => {
  const match = racing(['a', 'b']);
  leave(match, 'a', 0.6);
  leave(match, 'b', 0.1, 10);
  run(match, DT);
  assert.deepEqual(match.order().map((p) => p.id), ['b', 'a']);
  assert.ok(match.plane('b')!.out! < match.plane('a')!.out!);
  near(match.clock, 1.5, 0.06);
});

test('points by place are 10, 7, 5, 4, 3, 2, 1, 1, and they add up over the races', () => {
  assert.deepEqual(POINTS, [10, 7, 5, 4, 3, 2, 1, 1]);
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const match = racing(ids);
  const finish = (order: string[]) => {
    for (const id of order) {
      leave(match, id);
      run(match, DT * 2);
    }
    run(match, 60, () => match.results !== null);
  };
  finish(ids);
  assert.deepEqual(match.results!.map((r) => r.total), POINTS);
  run(match, 60, () => match.phase === 'race');
  finish([...ids].reverse());
  assert.deepEqual(match.plane('a')!.races, [10, 1]);
  assert.deepEqual(match.plane('b')!.races, [7, 1]);
  assert.deepEqual(match.winnerIds().sort(), ['a', 'h']);
});

test('a race nobody finishes ends by itself, and still counts', () => {
  const match = racing(['a', 'b'], { fold: BALL });
  for (const p of match.planes) p.gone = 999;
  match.plane('b')!.far = 300;
  near(run(match, 400, () => match.phase !== 'race'), RACE_MOST);
  assert.deepEqual(match.results!.map((r) => r.id), ['b', 'a']);
});

test('leaving takes you out of the race, and it ends if everyone else is out', () => {
  const match = racing(['a', 'b', 'c']);
  leave(match, 'a');
  leave(match, 'b', 1, 10);
  run(match, 1);
  assert.ok(match.clock > 10);
  match.leave('c');
  assert.equal(match.planes.length, 2);
  assert.ok(run(match, 60, () => match.phase !== 'race') < 2);
  match.leave('a');
  assert.deepEqual(match.results!.map((r) => r.id), ['b']);
  assert.deepEqual(match.winnerIds(), ['b']);
});

test('eight planes race the whole way and everybody gets out or gets points', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
  const match = plainMatch(ids);
  ids.forEach((id, i) => match.choose(id, i % 4));
  run(match, 60, () => match.phase === 'race');
  let biggest = 0;
  const seconds = run(match, 300, () => match.phase !== 'race', () => {
    for (const p of match.planes) match.steer(p.id, pilot(p), 1);
    biggest = Math.max(biggest, JSON.stringify(match.view()).length);
  });
  assert.ok(seconds > 60 && seconds < 110, `about 90 seconds, not ${seconds}`);
  assert.ok(match.planes.filter((p) => p.out !== null).length >= 6);
  assert.ok(match.planes.every((p) => p.far > FINISH * 0.7));
  assert.ok(biggest < 4000, `${biggest} bytes`);
});
