import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nestAt } from '../src/beach.ts';
import type { Match } from '../src/match.ts';
import { PERCH } from '../src/physics.ts';
import { FRIES, HOT_DOG, PIZZA, WATERMELON } from '../src/snacks.ts';
import { ROB_AGAIN, ROB_LEFT, ROB_SECONDS } from '../src/tuning.ts';
import { noMore, playing, put, run } from './help.ts';

const near = (a: number, b: number, by = 0.11) => assert.ok(Math.abs(a - b) <= by, `${a} is not about ${b}`);
const whats = (match: Match) => match.news.map((h) => h.what);

/** b has these at home, and a is about to land on them. */
function start(haul: { kind: number; points: number }[] = [{ kind: FRIES, points: 1 }, { kind: PIZZA, points: 5 }, { kind: HOT_DOG, points: 2 }]) {
  const match = playing(['a', 'b', 'c']);
  noMore(match);
  match.snacks = [];
  const b = put(match, 'b', 60, 20, 0);
  put(match, 'c', -60, 20, 0);
  b.haul = haul;
  b.round = haul.reduce((sum, h) => sum + h.points, 0);
  const nest = nestAt(b.nest);
  const land = () => put(match, 'a', nest.x, nest.y + 1.2, nest.z + 1.5, { yaw: Math.PI });
  land();
  return { match, a: match.gull('a')!, b, c: match.gull('c')!, nest, land };
}

test('sitting in someone else’s nest for a second and a half takes their best snack, and its points', () => {
  const { match, a, b, nest } = start();
  match.tick();
  assert.equal(a.sit, b.nest);
  assert.deepEqual(match.news.map((h) => [h.what, h.who, h.whom]), [['rob', 'a', 'b']], 'the owner hears about it straight away');
  near(run(match, 5, () => a.held !== null, () => { if (a.rob > 1) assert.ok(Math.hypot(a.x - nest.x, a.y - nest.y - PERCH, a.z - nest.z) < 0.1); }), ROB_SECONDS);
  assert.equal(a.held, PIZZA);
  assert.equal(a.sit, -1);
  assert.equal(b.round, 3);
  assert.deepEqual(b.haul.map((h) => h.kind), [FRIES, HOT_DOG]);
  assert.equal(match.view().gulls[1]!.haul, '01');
  assert.deepEqual(whats(match), ['rob', 'robbed']);
  // The thief only gets the points for getting it home.
  assert.equal(a.round, 0);
  const home = nestAt(a.nest);
  put(match, 'a', home.x, home.y, home.z);
  match.tick();
  assert.equal(a.round, 5);
});

test('one that counted double costs double to lose', () => {
  const { match, a, b } = start([{ kind: PIZZA, points: 5 }, { kind: WATERMELON, points: 8 }]);
  run(match, 3, () => a.held !== null);
  assert.equal(a.held, WATERMELON);
  assert.equal(b.round, 5);
});

test('not the same nest again for ten seconds', () => {
  const { match, a, b, land } = start();
  run(match, 3, () => a.held !== null);
  a.held = null;
  const waited = run(match, 20, () => a.sit >= 0, land);
  near(waited, ROB_AGAIN);
  assert.equal(b.haul.length, 2);
});

test('being hit stops you, and you cannot come straight back', () => {
  const { match, a, b, nest, land } = start();
  match.tick();
  run(match, 1);
  assert.equal(a.sit, b.nest);
  put(match, 'c', nest.x, nest.y + 3, nest.z - 0.5, { vy: -12, fly: { steer: 0, push: 0, flap: false, dive: true } });
  match.tick();
  assert.ok(a.tumble > 0 && a.sit === -1 && a.held === null);
  assert.equal(b.haul.length, 3);
  assert.deepEqual(whats(match), ['rob', 'saved', 'bump']);
  put(match, 'c', -60, 20, 0);
  near(run(match, 20, () => a.sit >= 0, land), ROB_AGAIN);
});

test('a snack bomb stops you too', () => {
  const { match, a, nest } = start();
  match.tick();
  put(match, 'c', nest.x, nest.y + 4, nest.z, { held: WATERMELON, speed: 0 });
  match.drop('c');
  run(match, 1, () => a.tumble > 0);
  assert.ok(a.tumble > 0 && a.held === null && a.sit === -1);
});

test('flapping takes off early with nothing', () => {
  const { match, a, b, land } = start();
  run(match, 1);
  match.steer('a', { steer: 0, push: 0, flap: true, dive: false }, 1);
  run(match, 0.5);
  assert.ok(a.sit === -1 && a.speed > 8 && a.held === null);
  assert.equal(b.haul.length, 3);
  assert.equal(match.news.at(-1)!.what, 'saved');
  near(run(match, 20, () => a.sit >= 0, land), ROB_LEFT - 0.5, 0.2);
});

test('nobody lands in an empty nest, their own, one that is being robbed, or with a full beak or while flapping', () => {
  const sits = (more: (s: ReturnType<typeof start>) => void) => {
    const s = start();
    more(s);
    s.match.tick();
    return s.a.sit;
  };
  assert.ok(sits(() => {}) >= 0);
  assert.equal(sits(({ b }) => { b.haul = []; }), -1);
  assert.equal(sits(({ a }) => { a.held = FRIES; }), -1);
  assert.equal(sits(({ a }) => { a.fly = { ...a.fly, flap: true }; }), -1);
  assert.equal(sits(({ c, b }) => { c.sit = b.nest; }), -1);
  assert.equal(sits(({ match, a, b }) => {
    const mine = nestAt(a.nest);
    a.haul = b.haul;
    b.haul = [];
    put(match, 'a', mine.x, mine.y + 1, mine.z);
  }), -1);
});

test('skimming the pier underneath, or flying over the top, does not land you', () => {
  for (const up of [-2.1, 4]) {
    const { match, a, nest } = start();
    put(match, 'a', nest.x, nest.y + up, nest.z);
    match.tick();
    assert.equal(a.sit, -1);
  }
});

test('if the owner leaves, whoever was robbing them takes off', () => {
  const { match, a } = start();
  match.tick();
  match.leave('b');
  run(match, 1);
  assert.ok(a.sit === -1 && a.speed > 8);
});
