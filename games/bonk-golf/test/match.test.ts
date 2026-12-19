import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot, PERFECT } from '../src/bot.ts';
import { HOLES } from '../src/holes.ts';
import { awardsFor, holeScore, Match, NORMAL, SPLASH_SECONDS, testPicks } from '../src/match.ts';
import type { Golfer, TestPicks } from '../src/match.ts';
import { speedFor } from '../src/physics.ts';
import {
  FLYOVER_SECONDS, MAX_SPEED, MAX_STROKES, PICKED_UP_SCORE, PLAY_SECONDS, SCORES_SECONDS, TICK_MS,
} from '../src/shared.ts';

/** The same "random" numbers every run. */
function seeded(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const one = (hole: number, more: Partial<TestPicks> = {}): TestPicks => ({ ...NORMAL, start: hole, one: true, ...more });

function ticks(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds / (TICK_MS / 1000)); i++) match.tick();
}

function toPlay(match: Match) {
  while (match.phase === 'flyover') match.tick();
}

const golfer = (match: Match, id: string) => match.find(id)!;

test('a round: a flyover, then play, then the scores, for each hole, then done', () => {
  const match = new Match(['a'], seeded(1), { ...NORMAL, start: 7 });
  assert.deepEqual(match.order, [7, 8]);
  assert.equal(match.phase, 'flyover');
  ticks(match, FLYOVER_SECONDS);
  assert.equal(match.phase, 'play');
  ticks(match, PLAY_SECONDS);
  assert.equal(match.phase, 'scores');
  ticks(match, SCORES_SECONDS);
  assert.equal(match.phase, 'flyover');
  assert.equal(match.holeIndex, 8);
  assert.equal(match.view().number, 2);
});

test('everyone tees off spread across the tee', () => {
  const match = new Match(['a', 'b', 'c', 'd'], seeded(1));
  const xs = match.golfers.map((g) => g.ball.x);
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i]! - xs[i - 1]! >= 0.79);
  assert.ok(match.golfers.every((g) => g.ball.z === HOLES[0]!.tee.z));
});

test('you can only putt once your ball has stopped', () => {
  const match = new Match(['a'], seeded(1), one(0));
  assert.equal(match.shoot('a', 0, 0.5), false, 'not during the flyover');
  toPlay(match);
  assert.equal(match.shoot('a', 0, 0.5), true);
  assert.equal(match.shoot('a', 0, 0.5), false, 'still rolling');
  ticks(match, 6);
  assert.equal(match.shoot('a', 0, 0.2), true);
  assert.equal(golfer(match, 'a').strokes, 2);
});

test('water resets the ball to where the shot started, plus a stroke', () => {
  // Kraken Cove's causeway: putt off the side into the sea.
  const match = new Match(['a'], seeded(1), one(2));
  toPlay(match);
  const g = golfer(match, 'a');
  // Beside a gap in the rails.
  Object.assign(g.ball, { x: 0, z: 13 });
  const from = { x: g.ball.x, z: g.ball.z };
  match.shoot('a', Math.PI / 2, 0.5);
  ticks(match, 2 + SPLASH_SECONDS);
  assert.equal(g.wet, 1);
  assert.equal(g.strokes, 2, 'the shot and a penalty');
  assert.deepEqual({ x: g.ball.x, z: g.ball.z }, from);
  assert.equal(match.canShoot(g), true);
});

test('after 8 strokes without holing out you are picked up, and score 10', () => {
  const match = new Match(['a', 'b'], seeded(1), one(0));
  toPlay(match);
  const g = golfer(match, 'a');
  for (let i = 0; i < MAX_STROKES; i++) {
    // Tiny taps, back towards the tee wall.
    assert.equal(match.shoot('a', Math.PI, 0.03), true, `stroke ${i + 1}`);
    ticks(match, 1);
  }
  assert.equal(g.done, 'picked');
  assert.equal(match.shoot('a', 0, 0.5), false);
  // b never putts: the timer runs out.
  while (match.phase === 'play') match.tick();
  assert.equal(match.phase, 'scores');
  assert.deepEqual(g.cards, [PICKED_UP_SCORE]);
  assert.deepEqual(golfer(match, 'b').cards, [2], 'no strokes, plus 2 for the timer');
});

test('hole scores: the first-in bonus, the pick-up and the timer penalty', () => {
  assert.equal(holeScore('in', 3, false), 3);
  assert.equal(holeScore('in', 3, true), 2);
  assert.equal(holeScore('in', 1, true), 0, 'a first-in hole-in-one');
  assert.equal(holeScore('picked', 8, false), 10);
  assert.equal(holeScore(null, 4, false), 6);
  assert.equal(holeScore(null, 9, false), 10, 'the timer penalty tops out at 10');
});

test('the first ball in gets a stroke off, and the hole ends once everyone is in', () => {
  const match = new Match(['a', 'b'], seeded(1), one(0));
  const bots = [new Bot('a', seeded(2), PERFECT), new Bot('b', seeded(3), PERFECT)];
  while (match.phase !== 'scores') {
    for (const bot of bots) bot.think(match);
    match.tick();
  }
  assert.ok(match.t < 40, 'ended early, once both were in');
  const first = golfer(match, match.firstIn!);
  const other = match.golfers.find((g) => g !== first)!;
  assert.deepEqual(first.cards, [first.strokes - 1]);
  assert.deepEqual(other.cards, [other.strokes]);
});

test('the fewest strokes wins, and ties share it', () => {
  const match = new Match(['a', 'b', 'c'], seeded(1));
  const set = (id: string, cards: number[]) => { golfer(match, id).cards = cards; };
  set('a', [2, 3]);
  set('b', [3, 3]);
  set('c', [3, 2]);
  assert.deepEqual(match.winnerIds(), ['a', 'c']);
  set('c', [3, 3]);
  assert.deepEqual(match.winnerIds(), ['a']);
});

test('awards: fewest strokes, hole-in-ones, bonks and the wettest', () => {
  const g = (id: string, cards: number[], aces: number, bonks: number, wet: number) => ({ id, cards, aces, bonks, wet }) as Golfer;
  const awards = awardsFor([g('a', [3], 1, 0, 2), g('b', [2], 0, 4, 2), g('c', [4], 1, 1, 0)]);
  assert.deepEqual(awards, { fewest: ['b'], aces: ['a', 'c'], bonks: ['b'], wettest: ['a', 'b'] });
  const none = awardsFor([g('a', [3], 0, 0, 0)]);
  assert.deepEqual(none.aces, []);
  assert.deepEqual(none.wettest, []);
});

test('rolling over a box gives a power-up for the next shot', () => {
  const match = new Match(['a'], seeded(1), one(0, { power: 'big' }));
  toPlay(match);
  const g = golfer(match, 'a');
  const [bx, bz] = HOLES[0]!.boxes[0]!;
  g.ball.x = bx;
  g.ball.z = bz - 3;
  match.shoot('a', 0, speedFor(3) / MAX_SPEED);
  ticks(match, 3);
  assert.equal(g.held, 'big');
  assert.deepEqual(match.view().boxes, [false]);
  match.shoot('a', Math.PI, 0.2);
  assert.equal(g.ball.power, 'big');
  assert.equal(g.ball.r, 0.44);
  assert.equal(g.held, null);
  ticks(match, 6);
  assert.equal(g.ball.power, null, 'only for that shot');
});

test('test options are read safely', () => {
  assert.deepEqual(testPicks({}), NORMAL);
  assert.deepEqual(testPicks({ start: '5', holes: 'one', timer: 'short', power: 'ghost' }), { start: 4, one: true, timer: 20, power: 'ghost' });
  assert.equal(testPicks({ start: '12' }).start, 0);
  assert.equal(testPicks({ power: 'rocket' }).power, null);
});

test('every hole can be holed out by a bot that never misses', () => {
  HOLES.forEach((hole, i) => {
    const match = new Match(['a'], seeded(7), one(i));
    const bot = new Bot('a', seeded(8), PERFECT);
    while (match.phase !== 'scores') {
      bot.think(match);
      match.tick();
    }
    const g = golfer(match, 'a');
    assert.equal(g.done, 'in', `${hole.name}: ${g.done} after ${g.strokes}`);
    assert.ok(g.strokes <= hole.par + 1, `${hole.name} took ${g.strokes}`);
  });
});

test('bots finish a whole course without getting stuck', () => {
  for (const seed of [1, 2, 3]) {
    const random = seeded(seed);
    const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
    const match = new Match(ids, random);
    const bots = ids.map((id) => new Bot(id, random));
    let before = match.phase;
    while (!match.finished) {
      for (const bot of bots) bot.think(match);
      const allDone = match.golfers.every((g) => g.done);
      match.tick();
      if (before === 'play' && match.phase === 'scores') assert.ok(allDone, `seed ${seed}: someone was still out on hole ${match.holeIndex + 1}`);
      before = match.phase;
    }
    assert.ok(match.golfers.every((g) => g.cards.length === HOLES.length));
    assert.ok(match.winnerIds().length >= 1);
  }
});
