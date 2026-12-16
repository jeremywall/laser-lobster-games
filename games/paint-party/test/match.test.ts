import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { Match } from '../src/match.ts';
import { BLANK, COLS, HEIGHT, RADIUS, ROWS, tileAt, WIDTH } from '../src/shared.ts';
import type { State } from '../src/shared.ts';

/** A repeatable stand-in for Math.random. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
}

function run(match: Match, seconds: number, each?: () => void) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    each?.();
    match.tick();
  }
}

/** A match that's already painting, with nothing painted yet and everyone at a known spot. */
function painting(...ids: string[]) {
  const match = new Match(ids);
  while (match.phase !== 'paint') match.tick();
  match.floor.fill(BLANK);
  match.players.forEach((p, i) => { p.x = 12.5; p.y = 12.5 + i * 20; });
  return match;
}

/** Keeps steering, the way a browser repeats itself. */
const hold = (match: Match, id: string, x: number, y: number) => () => match.steer(id, x, y);

test('the game counts down, paints for 90 seconds, then shows the results', () => {
  const match = new Match(['a', 'b']);
  assert.equal(match.phase, 'ready');
  run(match, 3);
  assert.equal(match.phase, 'paint');
  assert.equal(match.view().clock, 90);
  run(match, 90);
  assert.equal(match.phase, 'done');
  run(match, 6);
  assert.ok(match.finished);
});

test('nobody moves or paints before the start', () => {
  const match = new Match(['a']);
  const start = { x: match.players[0]!.x, y: match.players[0]!.y };
  run(match, 2, hold(match, 'a', 1, 0));
  assert.deepEqual({ x: match.players[0]!.x, y: match.players[0]!.y }, start);
  assert.equal(match.tilesOf('a'), 0);
  match.dash('a');
  assert.equal(match.view().players[0]!.dashing, false);
});

test('everyone starts on their own tile, spread apart', () => {
  const match = new Match(['a', 'b', 'c', 'd']);
  run(match, 3);
  const tiles = match.players.map((p) => tileAt(p.x, p.y));
  assert.equal(new Set(tiles).size, 4);
  assert.deepEqual(match.players.map((p) => match.tilesOf(p.id)), [1, 1, 1, 1]);
});

test('running paints the tiles you cross', () => {
  const match = painting('a');
  // 22 units a second for 1 second, from the middle of column 2: columns 2 to 6.
  run(match, 1, hold(match, 'a', 1, 0));
  const row = Math.floor(12.5 / 5);
  for (let col = 2; col <= 6; col++) assert.equal(match.floor[row * COLS + col], '0', `column ${col}`);
  assert.equal(match.tilesOf('a'), 5);
});

test('you can paint over other players’ tiles', () => {
  const match = painting('a', 'b');
  const tile = tileAt(30, 12.5);
  match.floor[tile] = '1';
  assert.equal(match.tilesOf('b'), 1);
  run(match, 1, hold(match, 'a', 1, 0));
  assert.equal(match.floor[tile], '0');
  assert.equal(match.tilesOf('a'), 5);
});

test('a dash goes much further, paints every tile it crosses, then waits to recharge', () => {
  const match = painting('a');
  match.steer('a', 1, 0);
  match.dash('a');
  run(match, 0.3, hold(match, 'a', 1, 0));
  // A dash covers 64 × 0.25 = 16 units, plus a little running.
  assert.ok(match.players[0]!.x > 12.5 + 16, `got to ${match.players[0]!.x}`);
  const row = Math.floor(12.5 / 5);
  const painted = match.floor.slice(row * COLS, row * COLS + COLS);
  const first = painted.indexOf('0');
  const last = painted.lastIndexOf('0');
  assert.ok(painted.slice(first, last + 1).every((t) => t === '0'), 'no gaps in the stripe');
  assert.ok(match.view().players[0]!.dashIn > 0);

  // Too soon: no second dash.
  match.dash('a');
  const x = match.players[0]!.x;
  run(match, 0.2, hold(match, 'a', 1, 0));
  assert.ok(match.players[0]!.x - x < 5);
  // Recharged.
  run(match, 1.2, hold(match, 'a', -1, 0));
  assert.equal(match.view().players[0]!.dashIn, 0);
});

test('standing still, a dash goes the way you face', () => {
  const match = painting('a');
  run(match, 0.1, hold(match, 'a', 0, 1));
  match.steer('a', 0, 0);
  const y = match.players[0]!.y;
  match.dash('a');
  run(match, 0.25, hold(match, 'a', 0, 0));
  assert.ok(match.players[0]!.y - y > 14);
});

test('the walls stop you', () => {
  const match = painting('a');
  match.steer('a', -1, -1);
  match.dash('a');
  run(match, 2, hold(match, 'a', -1, -1));
  assert.equal(match.players[0]!.x, RADIUS);
  assert.equal(match.players[0]!.y, RADIUS);
  run(match, 10, hold(match, 'a', 1, 1));
  assert.equal(match.players[0]!.x, WIDTH - RADIUS);
  assert.equal(match.players[0]!.y, HEIGHT - RADIUS);
});

test('a painter whose browser goes quiet stops', () => {
  const match = painting('a');
  match.steer('a', 1, 0);
  run(match, 2);
  const x = match.players[0]!.x;
  run(match, 1);
  assert.equal(match.players[0]!.x, x);
});

test('directions longer than 1 are trimmed, and strangers are ignored', () => {
  const match = painting('a');
  run(match, 1, hold(match, 'a', 50, 0));
  assert.ok(Math.abs(match.players[0]!.x - (12.5 + 22)) < 0.01);
  match.steer('nobody', 1, 0);
  match.dash('nobody');
});

test('most floor wins, ties share, and no paint means no winner', () => {
  const match = painting('a', 'b', 'c');
  assert.deepEqual(match.winnerIds(), []);
  match.floor[0] = '0';
  match.floor[1] = '0';
  match.floor[2] = '1';
  assert.deepEqual(match.winnerIds(), ['a']);
  match.floor[3] = '1';
  assert.deepEqual(match.winnerIds(), ['a', 'b']);
  assert.deepEqual(match.view().players.map((p) => p.tiles), [2, 2, 0]);
});

test('a player who leaves has their paint wiped and drops out', () => {
  const match = painting('a', 'b');
  match.floor[0] = '0';
  match.floor[1] = '1';
  match.floor[2] = '1';
  match.leave('b');
  assert.equal(match.floor.filter((t) => t === '1').length, 0);
  assert.deepEqual(match.winnerIds(), ['a']);
  // Slots stay put, so colours don't shuffle.
  assert.deepEqual(match.view().slots, ['a', 'b']);
});

test('the floor is sent as one character per tile', () => {
  const match = painting('a');
  const view = match.view();
  assert.equal(view.floor.length, COLS * ROWS);
  assert.match(view.floor, /^[.0-7]+$/);
});

test('bots paint plenty of floor, but leave room to beat them', () => {
  const ids = ['b1', 'b2', 'b3'];
  const match = new Match(ids);
  const random = seeded(7);
  const bots = ids.map((id) => new Bot(id, random));
  run(match, 93, () => bots.forEach((b) => b.think(match)));
  assert.equal(match.phase, 'done');
  for (const id of ids) {
    const tiles = match.tilesOf(id);
    assert.ok(tiles > 20, `${id} painted ${tiles}`);
  }
  const painted = match.floor.filter((t) => t !== BLANK).length;
  assert.ok(painted > COLS * ROWS * 0.4, `painted ${painted}`);
});

// --- Sounds ---

const state = (changes: Partial<State> = {}): State => ({
  phase: 'paint', at: 0, clock: 30, slots: ['a', 'b'], floor: BLANK.repeat(COLS * ROWS),
  players: [
    { id: 'a', x: 10, y: 10, angle: 0, dashing: false, dashIn: 0, tiles: 0 },
    { id: 'b', x: 30, y: 10, angle: 0, dashing: false, dashIn: 0, tiles: 0 },
  ],
  ...changes,
});

test('the countdown and the last 5 seconds tick, once a second', () => {
  assert.deepEqual(cuesFor(state({ phase: 'ready', clock: 2.5 }), state({ phase: 'ready', clock: 2.45 }), 'a'), []);
  assert.deepEqual(cuesFor(state({ phase: 'ready', clock: 3.05 }), state({ phase: 'ready', clock: 3 }), 'a'), ['tick']);
  assert.deepEqual(cuesFor(state({ clock: 6.02 }), state({ clock: 5.97 }), 'a'), []);
  assert.deepEqual(cuesFor(state({ clock: 5.02 }), state({ clock: 4.97 }), 'a'), ['tick']);
});

test('the start, dashes and the end have their own sounds', () => {
  assert.deepEqual(cuesFor(state({ phase: 'ready', clock: 0.05 }), state({ clock: 90 }), 'a'), ['go']);
  const dashed = (id: string) => state({ players: state().players.map((p) => ({ ...p, dashing: p.id === id })) });
  assert.deepEqual(cuesFor(state(), dashed('a'), 'a'), ['dash']);
  assert.deepEqual(cuesFor(state(), dashed('b'), 'a'), ['friendDash']);
  assert.deepEqual(cuesFor(dashed('a'), dashed('a'), 'a'), []);
  const done = state({ phase: 'done', clock: 6, players: state().players.map((p, i) => ({ ...p, tiles: 5 - i })) });
  assert.deepEqual(cuesFor(state({ clock: 0.05 }), done, 'a'), ['win']);
  assert.deepEqual(cuesFor(state({ clock: 0.05 }), done, 'b'), ['finish']);
});
