import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { BERG_MIN, BERG_START, Match } from '../src/match.ts';
import { CENTER, RADIUS } from '../src/shared.ts';

/** A repeatable stand-in for Math.random. */
function seeded(seed: number) {
  return () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
}

function run(match: Match, seconds: number, bots: Bot[] = []) {
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    for (const bot of bots) bot.think(match);
    match.tick();
  }
}

/** A match that's already in the sumo phase. */
function started(...ids: string[]) {
  const match = new Match(ids);
  while (match.phase !== 'sumo') match.tick();
  return match;
}
const place = (match: Match, i: number, x: number, y: number) => {
  const p = match.players[i]!;
  p.x = x;
  p.y = y;
  p.vx = 0;
  p.vy = 0;
};

test('nobody moves or shoves before the countdown ends', () => {
  const match = new Match(['a', 'b']);
  const before = match.players.map((p) => [p.x, p.y]);
  match.steer('a', 1, 0);
  match.charge('a');
  run(match, 1);
  assert.deepEqual(match.players.map((p) => [p.x, p.y]), before);
  assert.equal(match.view().players[0]!.charge, -1);
});

test('the ice is slippery: you keep sliding after you let go', () => {
  const match = started('a', 'b');
  place(match, 0, CENTER, CENTER);
  match.steer('a', 1, 0);
  run(match, 0.5);
  match.steer('a', 0, 0);
  const x = match.players[0]!.x;
  run(match, 0.5);
  assert.ok(match.players[0]!.x > x + 3, 'still sliding');
});

test('a longer charge shoves harder', () => {
  const lunge = (seconds: number) => {
    const match = started('a', 'b');
    place(match, 0, CENTER, CENTER);
    place(match, 1, CENTER, CENTER - 30);
    match.steer('a', 1, 0);
    match.steer('a', 0, 0); // Facing right, standing still.
    match.charge('a');
    run(match, seconds);
    match.shove('a');
    return match.players[0]!.vx;
  };
  assert.ok(lunge(1) > lunge(0.1) + 20);
  assert.ok(lunge(0.1) > 15);
});

test('charges top out, and you must wait a moment between shoves', () => {
  const match = started('a', 'b');
  match.charge('a');
  run(match, 3);
  assert.equal(match.view().players[0]!.charge, 1);
  match.shove('a');
  assert.ok(match.view().players[0]!.shoving);
  match.charge('a');
  assert.equal(match.view().players[0]!.charge, -1, 'too soon');
  run(match, 0.6);
  match.charge('a');
  assert.ok(match.view().players[0]!.charge >= 0);
});

test('a shove bumps the other lobster away', () => {
  const match = started('a', 'b');
  place(match, 0, CENTER - 10, CENTER);
  place(match, 1, CENTER, CENTER);
  match.steer('a', 1, 0);
  match.steer('a', 0, 0);
  match.charge('a');
  run(match, 1);
  match.shove('a');
  run(match, 0.4);
  const [a, b] = match.players;
  assert.ok(b!.vx > 20, 'b flies off');
  assert.ok(a!.vx < b!.vx, 'a mostly stops');
  assert.ok(Math.hypot(a!.x - b!.x, a!.y - b!.y) >= RADIUS * 2 - 0.01, 'they never overlap');
  assert.ok(match.view().bumps > 0);
});

test('someone charging is braced and harder to push', () => {
  const hit = (braced: boolean) => {
    const match = started('a', 'b');
    place(match, 0, CENTER - 10, CENTER);
    place(match, 1, CENTER, CENTER);
    if (braced) match.charge('b');
    match.players[0]!.vx = 40;
    run(match, 0.3);
    return match.players[1]!.vx;
  };
  assert.ok(hit(true) < hit(false) - 5);
});

test('slide off the edge and you fall in; the last one on the ice wins the round', () => {
  const match = started('a', 'b', 'c');
  place(match, 0, CENTER + BERG_START - 1, CENTER);
  match.players[0]!.vx = 30;
  run(match, 0.2);
  assert.deepEqual(match.players.map((p) => p.alive), [false, true, true]);
  assert.equal(match.phase, 'sumo');
  // Fallen players can't do anything until the next round.
  match.charge('a');
  assert.equal(match.view().players[0]!.charge, -1);

  place(match, 1, CENTER - BERG_START - 1, CENTER);
  run(match, 0.1);
  assert.equal(match.phase, 'roundOver');
  assert.equal(match.roundWinner, 'c');
  assert.deepEqual(match.players.map((p) => p.score), [0, 0, 1]);

  run(match, 4);
  assert.equal(match.phase, 'ready');
  assert.equal(match.round, 2);
  assert.ok(match.players.every((p) => p.alive), 'everyone is back for the next round');
  assert.equal(match.berg, BERG_START);
});

test('falling in together wins nobody the round', () => {
  const match = started('a', 'b');
  place(match, 0, CENTER + 60, CENTER);
  place(match, 1, CENTER - 60, CENTER);
  run(match, 0.1);
  assert.equal(match.phase, 'roundOver');
  assert.equal(match.roundWinner, null);
  assert.deepEqual(match.players.map((p) => p.score), [0, 0]);
});

test('the iceberg waits, then shrinks to a smallest size', () => {
  const match = started('a', 'b');
  run(match, 5);
  assert.equal(match.berg, BERG_START);
  run(match, 10);
  assert.ok(match.berg < BERG_START);
  for (const p of match.players) place(match, match.players.indexOf(p), CENTER + (p.id === 'a' ? -4 : 4), CENTER);
  run(match, 60);
  assert.equal(match.berg, BERG_MIN);
});

test('the first to win 3 rounds wins the game', () => {
  const match = started('a', 'b');
  for (let round = 1; round <= 3; round++) {
    while (match.phase !== 'sumo') match.tick();
    place(match, 1, CENTER + 60, CENTER);
    run(match, 0.1);
    assert.equal(match.roundWinner, 'a');
  }
  run(match, 4);
  assert.equal(match.phase, 'done');
  assert.deepEqual(match.winnerIds(), ['a']);
  run(match, 7);
  assert.ok(match.finished);
});

test('a player leaving mid-round ends it for the one left', () => {
  const match = started('a', 'b');
  match.leave('b');
  run(match, 0.1);
  assert.equal(match.roundWinner, 'a');
  run(match, 4);
  assert.equal(match.phase, 'done');
});

test('playing alone is one practice round: stay dry to win', () => {
  const match = started('a');
  run(match, 46);
  assert.equal(match.phase, 'roundOver');
  assert.deepEqual(match.winnerIds(), ['a']);
  run(match, 4);
  assert.equal(match.phase, 'done');
});

test('bots shove each other in, and a round ends', () => {
  const random = seeded(7);
  const ids = ['a', 'b', 'c', 'd'];
  const match = new Match(ids);
  const bots = ids.map((id) => new Bot(id, random));
  run(match, 4, bots);
  let rounds = 0;
  for (let i = 0; i < 20 * 200 && !match.finished; i++) {
    for (const bot of bots) bot.think(match);
    const before = match.phase;
    match.tick();
    if (before === 'sumo' && match.phase === 'roundOver') rounds++;
  }
  assert.ok(rounds >= 1);
  assert.ok(match.view().bumps > 0);
});

test('bots stay away from the edge when nobody is near', () => {
  const match = started('a', 'b');
  const bot = new Bot('a', seeded(3));
  place(match, 0, CENTER + BERG_START - 3, CENTER);
  place(match, 1, CENTER - 30, CENTER);
  run(match, 1, [bot]);
  assert.ok(match.players[0]!.alive);
});

test('sounds: shoves, bumps, splashes and the round winner', () => {
  const match = started('a', 'b');
  const before = match.view();
  match.charge('a');
  run(match, 0.5);
  match.shove('a');
  const after = match.view();
  assert.ok(cuesFor(before, after, 'a').includes('shove'));
  assert.ok(cuesFor(before, after, 'b').includes('friendShove'));

  place(match, 1, CENTER + 60, CENTER);
  run(match, 0.1);
  const over = match.view();
  assert.ok(cuesFor(after, over, 'b').includes('splashMe'));
  assert.ok(cuesFor(after, over, 'a').includes('splash'));
  assert.ok(cuesFor(after, over, 'a').includes('roundWin'));
  assert.ok(cuesFor(after, over, 'b').includes('roundOver'));
  assert.deepEqual(cuesFor(over, { ...over, bumps: over.bumps + 1 }, 'a'), ['bump']);
});
