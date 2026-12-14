import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/bot.ts';
import { cuesFor } from '../src/cues.ts';
import { Match } from '../src/match.ts';
import { HEIGHT, WIDTH } from '../src/shared.ts';
import type { Laser, Power } from '../src/shared.ts';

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

/** A match that's already dodging, with no lasers, power-ups, or starting shields. */
function quiet(...ids: string[]) {
  const match = new Match(ids, seeded(1));
  (match as any).spawn = () => {};
  while (match.phase !== 'dodge') match.tick();
  match.players.forEach((p, i) => { p.x = 20 + i * 20; p.y = 40; p.powers.clear(); });
  return match;
}
const line = (x: number, warning = false): Laser =>
  ({ id: 1, kind: 'line', warning, left: 0.2, x, y: 0, angle: Math.PI / 2, by: null });
const give = (match: Match, i: number, power: Power) => match.players[i]!.powers.set(power, Infinity);

test('a laser is harmless while warning, then zaps whoever it touches', () => {
  const match = quiet('a', 'b', 'c');
  match.lasers = [line(20, true)];
  run(match, 0.1);
  assert.ok(match.players[0]!.alive);
  run(match, 0.2);
  assert.deepEqual(match.players.map((p) => p.alive), [false, true, true]);
});

test('a sweeping laser spares lobsters in the gap', () => {
  const match = quiet('a', 'b', 'c');
  match.players[0]!.y = 20;
  match.players[1]!.y = 70;
  match.players[2]!.x = 90;
  match.lasers = [{ id: 1, kind: 'sweep', warning: false, left: 3, axis: 'x', dir: 1, at: 10, gap: 20 }];
  run(match, 1.7);
  assert.deepEqual(match.players.map((p) => p.alive), [true, false, true]);
});

test('everyone starts each round with a shield', () => {
  const match = new Match(['a', 'b'], seeded(1));
  assert.deepEqual(match.view().players.map((p) => p.powers), [['shield'], ['shield']]);
});

test('a shield blocks one zap', () => {
  const match = quiet('a', 'b', 'c');
  give(match, 0, 'shield');
  match.lasers = [line(20)];
  run(match, 0.3);
  assert.ok(match.players[0]!.alive);
  assert.ok(!match.players[0]!.powers.has('shield'));
  run(match, 1);
  match.lasers = [line(20)];
  run(match, 0.1);
  assert.ok(!match.players[0]!.alive);
});

test('turbo is faster, and the walls hold', () => {
  const match = quiet('a', 'b');
  match.players[1]!.x = 20;
  give(match, 0, 'turbo');
  match.steer('a', 50, 0);
  match.steer('b', 1, 0);
  run(match, 1);
  assert.ok(match.players[0]!.x > match.players[1]!.x + 10);
  for (let i = 0; i < 5; i++) { match.steer('a', 1, 1); run(match, 1); }
  assert.ok(match.players[0]!.x < WIDTH && match.players[0]!.y < HEIGHT);
});

test('the boxing claw knocks friends away but not its owner', () => {
  const match = quiet('a', 'b');
  match.players[1]!.x = 26;
  give(match, 0, 'claw');
  run(match, 1);
  assert.equal(match.players[0]!.x, 20);
  assert.ok(match.players[1]!.x > 38);
});

test('shrimp mode slips past lasers that would hit a full-size lobster', () => {
  const match = quiet('a', 'b', 'c');
  match.players[1]!.x = 20;
  give(match, 0, 'tiny');
  match.lasers = [line(24)];
  run(match, 0.1);
  assert.deepEqual(match.players.map((p) => p.alive), [true, false, true]);
});

test('swimming over a power-up picks it up, and it wears off', () => {
  const match = quiet('a', 'b');
  match.pickups = [{ id: 1, power: 'turbo', x: 20, y: 40, until: Infinity }];
  run(match, 0.1);
  assert.ok(match.players[0]!.powers.has('turbo'));
  assert.equal(match.pickups.length, 0);
  run(match, 6.1);
  assert.ok(!match.players[0]!.powers.has('turbo'));
});

test('only ghosts can fire, and they have to wait between shots', () => {
  const match = quiet('a', 'b', 'c');
  match.fire('a');
  assert.equal(match.lasers.length, 0);
  match.lasers = [line(20)];
  run(match, 0.3);
  run(match, 1);
  match.fire('a');
  match.fire('a');
  assert.equal(match.lasers.length, 1);
  assert.ok(match.lasers[0]!.warning);
});

test('you score a point for everyone you outlast', () => {
  const match = quiet('a', 'b', 'c');
  match.lasers = [line(20)];
  run(match, 0.3);
  match.lasers = [line(40)];
  run(match, 0.3);
  assert.equal(match.phase, 'roundOver');
  assert.deepEqual(match.players.map((p) => p.score), [0, 1, 2]);
});

test('lobsters zapped at the same moment tie', () => {
  const match = quiet('a', 'b');
  match.players[1]!.x = 20;
  match.lasers = [line(20)];
  run(match, 0.1);
  assert.equal(match.phase, 'roundOver');
  assert.deepEqual(match.winnerIds(), []);
});

test('the match wraps up if everyone else leaves', () => {
  const match = quiet('a', 'b');
  match.leave('b');
  run(match, 10);
  assert.ok(match.finished);
});

test('a lobster stops if its player goes quiet', () => {
  const match = quiet('a', 'b');
  match.steer('a', 0, 1);
  run(match, 1.6);
  assert.deepEqual(match.players[0]!.dir, [0, 0]);
});

test('whole matches always finish, whatever the lasers do', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const random = seeded(seed);
    const ids = Array.from({ length: 1 + (seed % 8) }, (_, i) => `p${i}`);
    const match = new Match(ids, random);
    let seconds = 0;
    while (!match.finished && seconds < 400) {
      for (const id of ids) {
        if (random() < 0.5) match.steer(id, random() * 2 - 1, random() * 2 - 1);
        match.fire(id);
      }
      run(match, 0.5);
      seconds += 0.5;
      for (const p of match.view().players) {
        assert.ok(p.x >= 0 && p.x <= WIDTH && p.y >= 0 && p.y <= HEIGHT);
      }
    }
    assert.ok(match.finished, `seed ${seed} never finished`);
    assert.equal(match.round, match.rounds);
  }
});

/** How long each round lasts when only bots play. */
function botRounds(count: number, matches: number) {
  const lengths: number[] = [];
  for (let seed = 1; seed <= matches; seed++) {
    const random = seeded(seed * 977);
    const ids = Array.from({ length: count }, (_, i) => `bot-${i + 1}`);
    const match = new Match(ids, random);
    const bots = ids.map((id) => new Bot(id, random));
    let clock = 0;
    while (!match.finished) {
      bots.forEach((bot) => bot.think(match));
      const before = match.phase;
      if (before === 'dodge') clock = match.view().clock;
      match.tick();
      if (before === 'dodge' && match.phase === 'roundOver') lengths.push(clock);
    }
  }
  return lengths.sort((a, b) => a - b);
}

test('bots put up a fight but can be beaten', () => {
  const lengths = botRounds(4, 30);
  const typical = lengths[lengths.length >> 1]!;
  assert.ok(typical > 15 && typical < 60, `a typical round took ${typical}s`);
});

/** Plays on for a while and lists the sounds player "a" would hear. */
function listen(match: Match, seconds: number) {
  const heard: string[] = [];
  let before = match.view();
  for (let i = 0; i < Math.round(seconds * 20); i++) {
    match.tick();
    const after = match.view();
    heard.push(...cuesFor(before, after, 'a'));
    before = after;
  }
  return heard;
}

test('a countdown ticks three times, then goes', () => {
  const match = new Match(['a', 'b'], seeded(1));
  (match as any).spawn = () => {};
  assert.deepEqual(listen(match, 5.2), ['tick', 'tick', 'tick', 'go']);
});

test('lasers and zaps make sounds, and yours is different from a friend’s', () => {
  const match = quiet('a', 'b', 'c');
  match.lasers = [line(20, true)];
  assert.deepEqual(listen(match, 0.5), ['laser', 'zapMe']);
  match.lasers = [line(40, true)];
  assert.deepEqual(listen(match, 0.5), ['roundOver', 'zapFriend']);
});

test('power-ups, shields, and bumps make sounds', () => {
  const match = quiet('a', 'b', 'c');
  match.pickups = [
    { id: 1, power: 'shield', x: 20, y: 40, until: Infinity },
    { id: 2, power: 'claw', x: 60, y: 40, until: Infinity },
    { id: 3, power: 'turbo', x: 90, y: 10, until: 0 }, // Times out, so it's silent.
  ];
  assert.deepEqual(listen(match, 0.1).sort(), ['friendPower', 'power']);
  match.lasers = [line(20, true)];
  assert.deepEqual(listen(match, 0.3).sort(), ['laser', 'shield']);
  match.players[1]!.x = 56;
  assert.deepEqual(listen(match, 0.5), ['bump']);
});

test('the winner hears a different tune', () => {
  const match = quiet('a', 'b');
  while (match.phase !== 'done') {
    if (match.phase === 'dodge') match.lasers = [line(match.players[1]!.x)];
    const before = match.view();
    match.tick();
    const after = match.view();
    if (after.phase === 'done') {
      assert.deepEqual(cuesFor(before, after, 'a'), ['win']);
      assert.deepEqual(cuesFor(before, after, 'b'), ['finish']);
    }
  }
});
