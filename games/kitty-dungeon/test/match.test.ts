import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { Match } from '../src/match.ts';
import { blocked, blockOf, distancesFrom, middleOf, neighbours } from '../src/maze.ts';
import type { State } from '../src/shared.ts';

/** A repeatable stand-in for Math.random. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
}

function run(match: Match, seconds: number) {
  for (let i = 0; i < Math.round(seconds * 20); i++) match.tick();
}

/** A match that's already exploring, with no kittens unless a test adds some. */
function exploring(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  match.kittens = [];
  while (match.phase !== 'explore') match.tick();
  return match;
}

/** Puts a player in the middle of a block, facing a way. */
function put(match: Match, id: string, bx: number, bz: number, yaw = 0) {
  const p = match.find(id)!;
  p.x = middleOf(bx);
  p.z = middleOf(bz);
  p.yaw = yaw;
}

/** The block next to the exit, inside the maze, and the way that faces out. */
function besideExit(match: Match): [number, number, number] {
  const [ex, ez] = match.maze.exit;
  const [bx, bz] = neighbours(match.maze, ex, ez)[0]!;
  return [bx, bz, Math.atan2(ex - bx, ez - bz)];
}

test('everyone starts in the middle room, and nobody can walk until the countdown ends', () => {
  const match = new Match(['a', 'b', 'c'], seeded(2));
  const [sx, sz] = match.maze.start;
  for (const p of match.players) assert.deepEqual([blockOf(p.x), blockOf(p.z)], [sx, sz]);
  const before = { x: match.players[0]!.x, z: match.players[0]!.z };
  match.steer('a', 1, 0.5);
  run(match, 1);
  assert.equal(match.phase, 'ready');
  assert.deepEqual({ x: match.players[0]!.x, z: match.players[0]!.z }, before);
  assert.equal(match.players[0]!.yaw, 0.5, 'looking around is fine');
  run(match, 3.1);
  assert.equal(match.phase, 'explore');
});

test('walking into the way out wins, and the game wraps up', () => {
  const match = exploring('a', 'b');
  const [bx, bz, yaw] = besideExit(match);
  put(match, 'a', bx, bz, yaw);
  match.steer('a', 1, yaw);
  run(match, 1);
  assert.equal(match.phase, 'done');
  assert.deepEqual(match.winnerIds(), ['a']);
  assert.deepEqual(match.view('b').winners, ['a']);
  run(match, 8);
  assert.ok(match.finished);
});

test('two people reaching the exit together share the win', () => {
  const match = exploring('a', 'b', 'c');
  const [bx, bz, yaw] = besideExit(match);
  for (const id of ['a', 'b']) {
    put(match, id, bx, bz, yaw);
    match.steer(id, 1, yaw);
  }
  run(match, 1);
  assert.deepEqual(match.winnerIds().sort(), ['a', 'b']);
});

test('a kitten pounces once on each player, freezing them for a moment', () => {
  const match = exploring('a', 'b');
  const [sx, sz] = match.maze.start;
  const [nx, nz] = neighbours(match.maze, sx, sz)[0]!;
  match.kittens = [{ id: 1, x: middleOf(nx), z: middleOf(nz), look: 'ginger' }];
  const yaw = Math.atan2(nx - sx, nz - sz);
  put(match, 'a', sx, sz, yaw);
  match.steer('a', 1, yaw);
  run(match, 0.4);
  assert.deepEqual(match.view('a').scare?.look, 'ginger');
  assert.ok(match.view('a').players[0]!.startled);
  const frozen = { x: match.players[0]!.x, z: match.players[0]!.z };
  match.steer('a', 1, yaw);
  run(match, 1);
  assert.deepEqual({ x: match.players[0]!.x, z: match.players[0]!.z }, frozen);
  run(match, 0.5);
  match.steer('a', 1, yaw);
  run(match, 0.3);
  assert.equal(match.view('a').scare, null);
  assert.notDeepEqual({ x: match.players[0]!.x, z: match.players[0]!.z }, frozen, 'and then you can carry on');
  // It doesn't pounce on you again, even walking right over it.
  put(match, 'a', nx, nz, yaw);
  run(match, 0.2);
  assert.equal(match.view('a').scare, null);
  // But it hasn't pounced on b yet.
  put(match, 'b', nx, nz);
  run(match, 0.1);
  assert.equal(match.view('b').scare?.id, 1);
});

test('kittens stay secret until they pounce, and then only you can see yours', () => {
  const match = new Match(['a', 'b'], seeded(5));
  assert.ok(match.kittens.length >= 6, `only ${match.kittens.length} kittens`);
  assert.deepEqual(match.view('a').kittens, []);
  const kitten = match.kittens[0]!;
  while (match.phase !== 'explore') match.tick();
  match.find('a')!.x = kitten.x;
  match.find('a')!.z = kitten.z;
  match.tick();
  assert.deepEqual(match.view('a').kittens, [kitten]);
  assert.deepEqual(match.view('b').kittens, []);
});

test('kittens hide away from the start, in dead ends and round corners', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const match = new Match(['a'], seeded(seed));
    const fromStart = distancesFrom(match.maze, ...match.maze.start);
    for (const k of match.kittens) {
      const [bx, bz] = [blockOf(k.x), blockOf(k.z)];
      assert.ok(fromStart[bz * match.maze.grid + bx]! >= 6);
      const ways = neighbours(match.maze, bx, bz);
      const straight = ways.length === 2 && (ways[0]![0] === ways[1]![0] || ways[0]![1] === ways[1]![1]);
      assert.ok(ways.length === 1 || (ways.length === 2 && !straight));
    }
  }
});

test('a lantern blazes for a while, then has to recharge', () => {
  const match = exploring('a', 'b');
  match.glow('a');
  assert.ok(match.view('a').players[0]!.glow);
  assert.ok(match.view('a').glowIn > 13);
  run(match, 4.1);
  assert.ok(!match.view('a').players[0]!.glow);
  match.glow('a');
  assert.ok(!match.view('a').players[0]!.glow, 'not ready yet');
  run(match, 10);
  match.glow('a');
  assert.ok(match.view('a').players[0]!.glow);
});

test('when time runs out, whoever is nearest the exit wins', () => {
  const match = exploring('a', 'b', 'c');
  const [bx, bz] = besideExit(match);
  put(match, 'b', bx, bz);
  run(match, 120.1);
  assert.ok(match.view('a').hint);
  assert.equal(match.phase, 'explore');
  run(match, 121);
  assert.equal(match.phase, 'done');
  assert.deepEqual(match.winnerIds(), ['b']);
  assert.deepEqual(match.view('a').escaped, []);
});

test('alone, running out of time is not a win', () => {
  const match = exploring('a');
  run(match, 241);
  assert.equal(match.phase, 'done');
  assert.deepEqual(match.winnerIds(), []);
});

test('someone stops if their player goes quiet', () => {
  const match = exploring('a', 'b');
  match.steer('a', 1, 0);
  run(match, 1.6);
  assert.equal(match.find('a')!.forward, 0);
});

test('players who leave drop out, and an empty maze ends', () => {
  const match = exploring('a', 'b');
  match.leave('b');
  assert.deepEqual(match.view('a').players.map((p) => p.id), ['a']);
  match.leave('a');
  run(match, 8);
  assert.ok(match.finished);
});

test('bad input is clamped rather than trusted', () => {
  const match = exploring('a', 'b');
  match.steer('a', 50, 100);
  assert.equal(match.find('a')!.forward, 1);
  assert.ok(Math.abs(match.find('a')!.yaw) <= Math.PI);
  match.steer('nobody', 1, 0);
  match.glow('nobody');
});

/** Plays a whole game with only bots, and says how long it took to get out. */
function botGame(count: number, seed: number) {
  const random = seeded(seed);
  const ids = Array.from({ length: count }, (_, i) => `bot-${i + 1}`);
  const match = new Match(ids, random);
  const bots = ids.map((id) => new Bot(id, random));
  let seconds = 0;
  while (!match.finished) {
    bots.forEach((bot) => bot.think(match));
    match.tick();
    if (match.phase === 'explore') seconds = match.view(ids[0]!).clock;
    for (const p of match.players) assert.ok(!blocked(match.maze, p.x, p.z));
  }
  return { seconds, escaped: match.escaped.length > 0 };
}

test('bots find their way out, but not too fast', () => {
  const games = Array.from({ length: 16 }, (_, i) => botGame(1 + (i % 4), (i + 1) * 977));
  const escaped = games.filter((g) => g.escaped).length;
  assert.ok(escaped >= 13, `only ${escaped} of 16 bot games got out`);
  const times = games.map((g) => g.seconds).sort((a, b) => a - b);
  const typical = times[times.length >> 1]!;
  assert.ok(typical > 30 && typical < 180, `a typical game took ${typical}s`);
});

/** Plays on for a while and lists the sounds player "a" would hear. */
function listen(match: Match, seconds: number, me = 'a') {
  const heard: string[] = [];
  let before: State = match.view(me);
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    match.tick();
    const after = match.view(me);
    heard.push(...cuesFor(before, after, me));
    before = after;
  }
  return heard;
}

test('a countdown ticks three times, then goes', () => {
  const match = new Match(['a', 'b'], seeded(1));
  assert.deepEqual(listen(match, 4.2), ['tick', 'tick', 'tick', 'go']);
});

test('a pounce roars at you, and a friend’s nearby is a quieter growl', () => {
  const match = exploring('a', 'b');
  const [sx, sz] = match.maze.start;
  match.kittens = [{ id: 1, x: middleOf(sx), z: middleOf(sz), look: 'grey' }];
  put(match, 'a', sx, sz);
  put(match, 'b', sx, sz);
  assert.deepEqual(listen(match, 0.1, 'a'), ['scare']);
  run(match, 2);
  // Only b gets the second one.
  match.kittens.push({ id: 2, x: middleOf(sx), z: middleOf(sz), look: 'white' });
  match.find('a')!.scaredBy.add(2);
  assert.deepEqual(listen(match, 0.1, 'a'), ['friendScare']);
});

test('glowing and winning make sounds', () => {
  const match = exploring('a', 'b');
  let before = match.view('a');
  match.glow('a');
  assert.deepEqual(cuesFor(before, match.view('a'), 'a'), ['glow']);
  const [bx, bz, yaw] = besideExit(match);
  put(match, 'a', bx, bz, yaw);
  match.steer('a', 1, yaw);
  before = match.view('a');
  const beforeB = match.view('b');
  while (match.phase !== 'done') match.tick();
  assert.deepEqual(cuesFor(before, match.view('a'), 'a'), ['win']);
  assert.deepEqual(cuesFor(beforeB, match.view('b'), 'b'), ['finish']);
});

test('the hint chimes once when it appears', () => {
  const match = exploring('a', 'b');
  match.players.forEach((p) => { p.heardAt = Infinity; });
  const heard = listen(match, 121);
  assert.deepEqual(heard, ['hint']);
});
