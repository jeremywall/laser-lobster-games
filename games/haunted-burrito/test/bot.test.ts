import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/bot.ts';
import { Match } from '../src/match.ts';
import type { Person } from '../src/match.ts';
import { TURN_AFTER } from '../src/tuning.ts';
import { eatNow, ids, place, seeded, started } from './help.ts';

/** A game where everyone past the first `people` is a bot. */
function game(players: number, seed: number, people = 0) {
  const random = seeded(seed);
  const names = ids(players);
  const match = new Match(names, { random });
  const bots = names.slice(people).map((id) => new Bot(id, random));
  const tick = () => {
    for (const bot of bots) bot.think(match);
    match.tick();
  };
  return { match, tick };
}

test('bots finish a game by themselves, alive and as ghosts, in any number', () => {
  const [haunted, slipped] = [new Set<string>(), new Set<string>()];
  let [chills, early, lasted] = [0, 0, 0];
  for (const players of [2, 5, 8]) {
    const { match, tick } = game(players, players);
    const lengths: number[] = [];
    let [before, from] = [match.phase, 0];
    for (let i = 0; !match.finished; i++) {
      assert.ok(i < 20 * 400, 'the game ends');
      tick();
      if (match.phase === 'play' && before !== 'play') from = match.now;
      if (match.phase !== 'play' && before === 'play') lengths.push(match.now - from);
      before = match.phase;
      for (const p of match.players) {
        if (p.haunted > 0) haunted.add(p.id);
        if (p.slips > 0) slipped.add(p.id);
        if (p.mode === 'ghost' && match.phase === 'play' && match.bites < TURN_AFTER) early += 1;
      }
    }
    assert.equal(lengths.length, 3);
    assert.ok(Math.max(...lengths) < 90);
    lasted += Math.max(...lengths) > 30 ? 1 : 0;
    assert.ok(match.winnerIds().length > 0);
    assert.ok(match.players.every((p) => p.hops > 0 && p.tricks > 0), 'everyone hops and does tricks');
    chills += match.players.reduce((sum, p) => sum + p.chills, 0);
  }
  assert.ok(lasted > 0, 'bots last a while');
  assert.ok(haunted.size > 0, 'some scored as ghosts');
  assert.ok(chills > 0 && slipped.size > 0);
  assert.ok(early > 0, 'they make mistakes, so some are out early');
});

test('one person can play with bots, even without touching anything', () => {
  const { match, tick } = game(4, 3, 1);
  for (let i = 0; i < 20 * 400 && !match.finished; i++) tick();
  assert.ok(match.finished);
});

test('bots pick an ingredient and don’t hold anybody up', () => {
  const { match, tick } = game(4, 9, 1);
  match.setReady('a');
  for (let i = 0; i < 20 * 5; i++) tick();
  assert.equal(match.phase, 'ready');
});

/** One bot, with player b far off, until the first bite's teeth close. */
function firstBite(seed: number, watch: (a: Person, match: Match) => void): Person {
  const match = started(3);
  const bot = new Bot('a', seeded(seed));
  match.clock = match.plan.bites[0]!.warnAt - 0.2;
  const a = match.find('a')!;
  place(a, -22);
  place(match.find('b')!, 10);
  place(match.find('c')!, 20);
  while (match.bites === 0) {
    bot.think(match);
    match.tick();
    watch(a, match);
  }
  return a;
}

test('a bot runs from the tooth marks and then holds on while it’s tipped', () => {
  let [safe, held] = [0, 0];
  for (let seed = 0; seed < 40; seed++) {
    const a = firstBite(seed, () => {});
    if (a.mode === 'in') safe += 1;
    if (a.stuck) held += 1;
  }
  assert.ok(safe > 30, `${safe} of 40 got out`);
  assert.ok(held > 15, `${held} held on`);
});

test('a bot doesn’t know about a bite before its tooth marks show, or react at once', () => {
  for (let seed = 0; seed < 10; seed++) {
    firstBite(seed, (a, match) => {
      if (match.clock < match.plan.bites[0]!.warnAt + 0.2) assert.ok(!a.stuck);
    });
  }
});

test('bots don’t hold on between bites, when there’s no trouble', () => {
  const match = started(4);
  const bots = ids(4).map((id, i) => new Bot(id, seeded(i)));
  while (match.clock < match.plan.bites[0]!.warnAt) {
    for (const bot of bots) bot.think(match);
    match.tick();
    assert.ok(match.players.every((p) => !p.stuck));
  }
});

test('a ghost bot goes after whoever’s left', () => {
  const match = started(3);
  eatNow(match, 'a');
  const bot = new Bot('a', seeded(4));
  const ghost = match.find('a')!;
  place(match.find('b')!, 12);
  place(match.find('c')!, 18);
  ghost.x = -20;
  for (let i = 0; i < 20 * 5; i++) {
    bot.think(match);
    match.tick();
  }
  assert.ok(ghost.x > 0, `floated to ${ghost.x}`);
  for (let i = 0; i < 20 * 5 && match.phase === 'play'; i++) {
    bot.think(match);
    match.tick();
  }
  assert.ok(match.players.reduce((n, p) => n + p.nudged + p.chills, 0) > 0);
});
