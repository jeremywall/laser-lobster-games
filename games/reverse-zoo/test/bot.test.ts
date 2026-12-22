import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot } from '../src/bot.ts';
import type { Skill } from '../src/bot.ts';
import { Match } from '../src/match.ts';
import { boxDistance, EDGE_X, EDGE_Z } from '../src/room.ts';
import { signs } from '../src/signs.ts';
import { PLAYER_RADIUS, POUR_SECONDS } from '../src/tuning.ts';
import { ids, playing, put, seeded } from './help.ts';

/** Someone who's paying attention, playing the way a bot does but better. */
const PERSON: Skill = {
  reads: [1, 2.2], press: [0.15, 0.45], pace: [0.94, 1], wrong: 0.04, wrongLasts: [1.5, 3], greed: [2, 3],
  mean: [0.01, 0.03], reckless: 0.1, fanciesKeys: 0.9, patience: [4, 7], eats: [7, 14],
};

const botsFor = (match: Match, seed: number, first?: Skill) =>
  match.players.map((p, i) => new Bot(p.id, seeded(seed * 101 + i * 977 + 3), i === 0 ? first : undefined));

function play(match: Match, bots: Bot[], seconds = Infinity, each?: () => void): void {
  const until = match.now + seconds;
  while (!match.finished && match.now < until) {
    for (const bot of bots) bot.think(match);
    match.tick();
    each?.();
  }
}

test('bots finish whole games, joining in with everything and never getting stuck in the furniture', () => {
  const total = { firsts: 0, shoves: 0, faces: 0, timeouts: 0, escapes: 0, binned: 0 };
  for (const [n, days, seed] of [[2, 3, 1], [4, 3, 2], [8, 3, 3], [4, 5, 4], [6, 5, 5], [3, 3, 6]] as const) {
    const match = new Match(ids(n), { days, random: seeded(seed * 7919) });
    let signsUp = 0;
    let done = 0;
    let sign = match.sign;
    let was = false;
    play(match, botsFor(match, seed), Infinity, () => {
      if (match.sign !== sign) {
        sign = match.sign;
        was = false;
        if (sign) signsUp++;
      }
      if (sign && match.firstDone && !was) {
        was = true;
        done++;
      }
      if (match.props.some((p) => p.binned)) total.binned++;
      if (match.phase !== 'play') return;
      for (const p of match.players) {
        if (p.out) continue;
        assert.ok(Math.abs(p.x) <= EDGE_X - PLAYER_RADIUS + 0.01 && Math.abs(p.z) <= EDGE_Z - PLAYER_RADIUS + 0.01, `${p.x}, ${p.z}`);
        for (const b of match.room.solids) assert.ok(boxDistance(p, b) > PLAYER_RADIUS - 0.05, `${p.x}, ${p.z}`);
      }
    });
    assert.equal(match.finished, true);
    assert.ok(match.winners.length > 0);
    assert.ok(done >= signsUp * 0.8, `${done} of ${signsUp} signs done, with ${n}`);
    for (const p of match.players) {
      assert.ok(p.score > 5, `${p.id} only got ${p.score}`);
      for (const key of ['firsts', 'shoves', 'faces', 'timeouts', 'escapes'] as const) total[key] += p[key];
    }
  }
  for (const [what, count] of Object.entries(total)) assert.ok(count > 0, `no ${what}`);
});

test('someone who’s paying attention beats three bots about half the time', () => {
  const games = 60;
  let wins = 0;
  for (let seed = 1; seed <= games; seed++) {
    const match = new Match(ids(4), { random: seeded(seed * 7919) });
    play(match, botsFor(match, seed, PERSON));
    if (match.winners.includes('p1')) wins += 1 / match.winners.length;
  }
  assert.ok(wins > games * 0.35 && wins < games * 0.75, `${wins} of ${games}`);
});

test('a bot takes a moment to read a sign, and sometimes gets it wrong before it gets it right', () => {
  let wrong = 0;
  let right = 0;
  for (let seed = 1; seed <= 60; seed++) {
    const match = playing(2, 3, seed);
    match.startSign(signs.find((s) => s.id === 'wave')!);
    put(match.players[1]!, 5, 3);
    let isWrong = false;
    play(match, [new Bot('p1', seeded(seed * 13))], 12, () => {
      const p = match.players[0]!;
      if (match.signEnds - match.now > 14) assert.equal(p.pose, null, 'nobody reads that fast');
      if (p.pose && p.pose !== 'wave') isWrong = true;
    });
    if (isWrong) wrong++;
    if (match.players[0]!.firsts > 0) right++;
  }
  assert.ok(wrong >= 5 && wrong <= 25, `${wrong} wrong`);
  assert.equal(right, 60);
});

test('bots find each other on a sign for two, and the odd one out goes to the stand-in', () => {
  for (const [n, room] of [[2, 'living'], [3, 'office'], [5, 'living'], [8, 'office']] as const) {
    for (let seed = 1; seed <= 6; seed++) {
      const match = playing(n, 3, seed, room);
      match.startSign(signs.find((s) => s.id === 'feet')!);
      const did = new Set<string>();
      let pairs = 0;
      play(match, botsFor(match, seed), 14.5, () => {
        for (const p of match.players) if (p.doing) did.add(p.id);
        pairs = Math.max(pairs, match.players.filter((p) => p.partner).length / 2);
      });
      assert.ok(pairs >= 1 && did.size >= n - 1, `${pairs} pairs, and ${did.size} of ${n} did it`);
    }
  }
});

test('bots go and eat at feeding time', () => {
  const match = playing(4);
  match.nextSignAt = Infinity;
  match.startFeeding();
  const eaten = new Set<string>();
  play(match, botsFor(match, 3), POUR_SECONDS + 8, () => {
    for (const p of match.players) if (p.eating) eaten.add(p.id);
  });
  assert.equal(eaten.size, 4);
});

test('bots mostly behave while the gorilla’s watching', () => {
  let seen = 0;
  let shoves = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const match = new Match(ids(4), { random: seeded(seed * 7919) });
    play(match, botsFor(match, seed));
    for (const p of match.players) {
      seen += p.timeouts;
      shoves += p.shoves;
    }
  }
  assert.ok(seen > 0 && seen < shoves * 0.1, `caught ${seen} times for ${shoves} shoves`);
});

test('bots stand still outside play, and there’s no harm in one that’s gone', () => {
  const match = new Match(ids(3), { random: seeded(1) });
  const bots = botsFor(match, 1);
  const before = match.players.map(({ x, z }) => ({ x, z }));
  play(match, bots, 5);
  assert.deepEqual(match.players.map(({ x, z }) => ({ x, z })), before);
  play(match, bots, 5);
  match.leave('p2');
  play(match, bots, 5);
  assert.equal(match.phase, 'play');
});
