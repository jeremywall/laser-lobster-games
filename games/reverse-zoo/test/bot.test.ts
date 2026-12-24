import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot, BOT_SKILLS, botSkillOf } from '../src/bot.ts';
import type { BotSkill, Skill } from '../src/bot.ts';
import { Match } from '../src/match.ts';
import { boxDistance, distance, EDGE_X, EDGE_Z } from '../src/room.ts';
import { signs } from '../src/signs.ts';
import { PLAYER_RADIUS, POUR_SECONDS } from '../src/tuning.ts';
import { ids, playing, put, seeded } from './help.ts';

const LEVELS = ['easy', 'normal', 'hard'] as const;

/** Someone who knows the game and is paying attention, playing the way a bot does but better. */
const PERSON: Skill = {
  reads: [1, 2.2], press: [0.15, 0.45], pace: [0.94, 1], wrong: 0.04, wrongLasts: [1.5, 3], greed: [2, 3], spots: [0, 0], pinches: 1,
  mean: [0.01, 0.03], snatches: 1, reckless: 0.1, fanciesKeys: 0.9, patience: [4, 7], eats: [7, 14],
};
/** Someone in their first few games. They take a while over everything, and don't often think of shoving someone for a prop. */
const NEWCOMER: Skill = {
  reads: [2, 3.5], press: [0.3, 0.8], pace: [0.85, 1], wrong: 0.1, wrongLasts: [2, 4], greed: [2, 4], spots: [0.2, 0.6], pinches: 1,
  mean: [0.004, 0.015], snatches: 0.35, reckless: 0.3, fanciesKeys: 0.7, patience: [3, 6], eats: [5, 12],
};

/** A bot for everybody, at this level. The first can play like somebody else instead. */
const botsFor = (match: Match, seed: number, level: BotSkill, first: Skill = BOT_SKILLS[level]) =>
  match.players.map((p, i) => new Bot(p.id, seeded(seed * 101 + i * 977 + 3), i === 0 ? first : BOT_SKILLS[level]));

function play(match: Match, bots: Bot[], seconds = Infinity, each?: () => void): void {
  const until = match.now + seconds;
  while (!match.finished && match.now < until) {
    for (const bot of bots) bot.think(match);
    match.tick();
    each?.();
  }
}

/**
 * Call every tick: fails if anybody keeps trying to walk and gets nowhere. The gorilla can pin someone behind his bin for a few
 * seconds (see Known issues in DESIGN.md), so it allows for that.
 */
function neverStuck(): (match: Match) => void {
  const last = new Map<string, { x: number; z: number; at: number }>();
  return (match) => {
    for (const p of match.players) {
      const was = last.get(p.id);
      const isTrying = Math.hypot(...p.move) > 0.2 && !p.out && !match.isStunned(p);
      if (!was || !isTrying || distance(p, was) > 0.3) last.set(p.id, { x: p.x, z: p.z, at: match.now });
      else assert.ok(match.now - was.at < 10, `${p.id} stuck at ${p.x}, ${p.z}`);
    }
  };
}

for (const level of LEVELS) {
  test(`${level} bots finish whole games, joining in with everything and never getting stuck`, () => {
    const total = { firsts: 0, shoves: 0, faces: 0, escapes: 0, binned: 0 };
    let [signsUp, done] = [0, 0];
    for (const [n, days, seed] of [[2, 3, 1], [4, 3, 2], [8, 3, 3], [4, 5, 4], [6, 5, 5], [3, 3, 6]] as const) {
      const match = new Match(ids(n), { days, random: seeded(seed * 7919) });
      const check = neverStuck();
      let sign = match.sign;
      let was = false;
      play(match, botsFor(match, seed, level), Infinity, () => {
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
        check(match);
        for (const p of match.players) {
          if (p.out) continue;
          assert.ok(Math.abs(p.x) <= EDGE_X - PLAYER_RADIUS + 0.01 && Math.abs(p.z) <= EDGE_Z - PLAYER_RADIUS + 0.01, `${p.x}, ${p.z}`);
          for (const b of match.room.solids) assert.ok(boxDistance(p, b) > PLAYER_RADIUS - 0.05, `${p.x}, ${p.z}`);
        }
      });
      assert.equal(match.finished, true);
      assert.ok(match.winners.length > 0);
      for (const p of match.players) {
        assert.ok(p.score > 5, `${p.id} only got ${p.score}`);
        for (const key of ['firsts', 'shoves', 'faces', 'escapes'] as const) total[key] += p[key];
      }
    }
    assert.ok(done >= signsUp * 0.8, `${done} of ${signsUp} signs done`);
    for (const [what, count] of Object.entries(total)) assert.ok(count > 0, `no ${what}`);
  });
}

/** The share of 3-day games this player wins against this many bots, with ties shared out. */
function winsAgainst(level: BotSkill, bots: number, player: Skill): number {
  const games = 80;
  let wins = 0;
  for (let seed = 1; seed <= games; seed++) {
    const match = new Match(ids(bots + 1), { random: seeded(seed * 7919) });
    play(match, botsFor(match, seed, level, player));
    if (match.winners.includes('p1')) wins += 1 / match.winners.length;
  }
  return wins / games;
}

// The ranges leave about three times the usual luck of 80 games either way. DESIGN.md has the figures from more games.
for (const [who, player, level, bots, least, most] of [
  ['someone new', NEWCOMER, 'easy', 3, 0.65, 0.95],
  ['someone new', NEWCOMER, 'easy', 1, 0.8, 1],
  ['someone new', NEWCOMER, 'normal', 3, 0.33, 0.68],
  ['someone new', NEWCOMER, 'normal', 1, 0.48, 0.82],
  ['someone who’s paying attention', PERSON, 'normal', 3, 0.75, 1],
  ['someone who’s paying attention', PERSON, 'hard', 3, 0.38, 0.72],
] as const) {
  test(`${who} wins about as often as they should against ${bots} ${level} bot${bots > 1 ? 's' : ''}`, () => {
    const share = winsAgainst(level, bots, player);
    assert.ok(share >= least && share <= most, `won ${Math.round(share * 100)}%`);
  });
}

test('the easier the bots, the less they shove and the more they leave other people’s peanuts alone', () => {
  interface Counts { shoves: number; pinched: number }
  const [easy, normal, hard] = LEVELS.map((level): Counts => {
    let [shoves, pinched] = [0, 0];
    for (let seed = 1; seed <= 15; seed++) {
      const match = new Match(ids(4), { random: seeded(seed * 7919) });
      play(match, botsFor(match, seed, level));
      for (const p of match.players) shoves += p.shoves;
    }
    // Someone else's peanuts land right beside it, with no sign up.
    for (let seed = 1; seed <= 60; seed++) {
      const match = playing(2, 3, seed);
      match.nextSignAt = Infinity;
      put(match.players[0]!, 0, 2.5);
      put(match.players[1]!, 5, 3);
      match.peanuts = [{ id: 1, to: 'p2', x: 1.6, z: 2.5, fromX: 0, fromZ: 5, thrownAt: match.now, landsAt: match.now, goneAt: match.now + 6 }];
      play(match, [new Bot('p1', seeded(seed * 13), BOT_SKILLS[level])], 2);
      if (match.players[0]!.score > 0) pinched++;
    }
    return { shoves, pinched };
  }) as [Counts, Counts, Counts];
  const said = JSON.stringify({ easy, normal, hard });
  assert.ok(easy.shoves < normal.shoves * 0.6 && normal.shoves < hard.shoves * 0.85, said);
  assert.ok(easy.pinched < 30 && easy.pinched < normal.pinched && normal.pinched < 45 && hard.pinched > 55, said);
});

test('Hard is as the bots were before there was a choice, and no easier level is better at anything', () => {
  assert.deepEqual(BOT_SKILLS.hard, {
    reads: [1, 2.4], press: [0.12, 0.45], pace: [0.8, 0.95], wrong: 0.18, wrongLasts: [3, 5.5], greed: [2, 4], spots: [0, 0], pinches: 1,
    mean: [0.008, 0.03], snatches: 1, reckless: 0.45, fanciesKeys: 0.7, patience: [3, 6], eats: [4, 12],
  });
  const { easy, normal, hard } = BOT_SKILLS;
  for (const [easier, better] of [[easy, normal], [normal, hard]] as const) {
    for (const end of [0, 1] as const) {
      for (const slow of ['reads', 'press', 'wrongLasts', 'spots'] as const) assert.ok(easier[slow][end] > better[slow][end], slow);
      for (const strong of ['pace', 'mean'] as const) assert.ok(easier[strong][end] < better[strong][end], strong);
    }
    assert.ok(easier.wrong > better.wrong && easier.pinches < better.pinches && easier.snatches < better.snatches);
  }
});

test('the host’s pick of bot skill is Normal unless it’s one of the others', () => {
  assert.deepEqual(['easy', 'normal', 'hard', 'silly', ''].map((botSkill) => botSkillOf({ botSkill })), ['easy', 'normal', 'hard', 'normal', 'normal']);
  assert.equal(botSkillOf({}), 'normal');
});

for (const [level, reads, fewest, most] of [['easy', 1.8, 8, 32], ['normal', 1.6, 6, 28], ['hard', 1, 5, 25]] as const) {
  test(`${level} bots take a moment to read a sign, and sometimes get it wrong before they get it right`, () => {
    let wrong = 0;
    let right = 0;
    for (let seed = 1; seed <= 60; seed++) {
      const match = playing(2, 3, seed);
      match.startSign(signs.find((s) => s.id === 'wave')!);
      put(match.players[1]!, 5, 3);
      let isWrong = false;
      play(match, [new Bot('p1', seeded(seed * 13), BOT_SKILLS[level])], 13, () => {
        const p = match.players[0]!;
        if (match.signEnds - match.now > 15 - reads) assert.equal(p.pose, null, 'nobody reads that fast');
        if (p.pose && p.pose !== 'wave') isWrong = true;
      });
      if (isWrong) wrong++;
      if (match.players[0]!.firsts > 0) right++;
    }
    assert.ok(wrong >= fewest && wrong <= most, `${wrong} wrong`);
    assert.equal(right, 60);
  });

  test(`${level} bots find each other on a sign for two, and the odd one out goes to the stand-in`, () => {
    for (const [n, room] of [[2, 'living'], [3, 'office'], [5, 'living'], [8, 'office']] as const) {
      for (let seed = 1; seed <= 6; seed++) {
        const match = playing(n, 3, seed, room);
        match.startSign(signs.find((s) => s.id === 'feet')!);
        const did = new Set<string>();
        let pairs = 0;
        play(match, botsFor(match, seed, level), 14.5, () => {
          for (const p of match.players) if (p.doing) did.add(p.id);
          pairs = Math.max(pairs, match.players.filter((p) => p.partner).length / 2);
        });
        assert.ok(pairs >= 1 && did.size >= n - 1, `${pairs} pairs, and ${did.size} of ${n} did it`);
      }
    }
  });

  test(`${level} bots go and eat at feeding time`, () => {
    const match = playing(4);
    match.nextSignAt = Infinity;
    match.startFeeding();
    const eaten = new Set<string>();
    play(match, botsFor(match, 3, level), POUR_SECONDS + 8, () => {
      for (const p of match.players) if (p.eating) eaten.add(p.id);
    });
    assert.equal(eaten.size, 4);
  });
}

test('bots mostly behave while the gorilla’s watching', () => {
  for (const level of LEVELS) {
    let seen = 0;
    let shoves = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const match = new Match(ids(4), { random: seeded(seed * 7919) });
      play(match, botsFor(match, seed, level));
      for (const p of match.players) {
        seen += p.timeouts;
        shoves += p.shoves;
      }
    }
    // Easy bots shove so seldom that none may be caught in ten games.
    assert.ok((seen > 0 || level === 'easy') && seen < shoves * 0.1, `${level}: caught ${seen} times for ${shoves} shoves`);
  }
});

test('bots stand still outside play, and there’s no harm in one that’s gone', () => {
  const match = new Match(ids(3), { random: seeded(1) });
  const bots = botsFor(match, 1, 'normal');
  const before = match.players.map(({ x, z }) => ({ x, z }));
  play(match, bots, 5);
  assert.deepEqual(match.players.map(({ x, z }) => ({ x, z })), before);
  play(match, bots, 5);
  match.leave('p2');
  play(match, bots, 5);
  assert.equal(match.phase, 'play');
});
