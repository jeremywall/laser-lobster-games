import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickOptions } from '@lobster/game-sdk';
import type { GameContext } from '@lobster/game-sdk';
import { Bot, BOT_SKILLS, botSkillOf } from '../src/bot.ts';
import type { BotSkill } from '../src/bot.ts';
import { manifest } from '../src/manifest.ts';
import { Match } from '../src/match.ts';
import { game } from '../src/server.ts';
import { MAX_HP, TICK_MS } from '../src/shared.ts';
import type { State } from '../src/shared.ts';
import { giveGuns } from './guns.ts';

const SKILLS: BotSkill[] = ['easy', 'normal', 'hard'];
const DT = TICK_MS / 1000;

function seeded(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

interface Tick { fire: boolean; off: number }

/**
 * A bot against someone standing still 20 away on an empty field, who never gets knocked out.
 * Returns what the bot did each tick from the moment it was allowed to shoot, how far off its aim
 * was, the damage it did, and what a single hit did.
 */
function duel(skill: BotSkill | undefined, seed: number, seconds = 40) {
  // With endless ammo it never holds its fire to save any, so this is all its skill. See ammo.test.ts for the rest.
  const match = new Match(['bot', 'dummy'], seeded(1), {}, 'endless');
  match.useMap('city', 7);
  match.ufoAt = match.chickenAt = Infinity;
  const arena = match.arena!;
  arena.boxes = [];
  arena.trees = [];
  arena.hills = [];
  arena.valleys = [];
  arena.pickups = [];
  arena.loot = [];
  arena.pads = [];
  match.pickupBackAt = [];
  while (match.phase !== 'play') match.tick();
  giveGuns(match.players);
  const [me, dummy] = match.players as [Match['players'][0], Match['players'][0]];
  const bot = skill ? new Bot('bot', seeded(seed), skill) : new Bot('bot', seeded(seed));
  const ticks: Tick[] = [];
  let damage = 0;
  /** The least it did in one go: a single shot landing. */
  let hit = Infinity;
  // Out of sight until it's allowed to shoot (25 s at most), so its reaction counts from here.
  const wait = Math.ceil(26 / DT);
  for (let i = 0; i < wait + seconds / DT; i++) {
    Object.assign(me, { x: 0, z: 0, y: 0, vy: 0, gliding: false });
    Object.assign(dummy, { x: 0, z: i < wait ? 150 : 20, y: 0, vy: 0, gliding: false, hp: 1e6, shield: 0, armor: 0 });
    // Hold the clock still, so the zone stays wide open.
    match.playTime = 0;
    bot.think(match);
    match.tick();
    if (i < wait) continue;
    const hurt = 1e6 - dummy.hp;
    damage += hurt;
    if (hurt > 0) hit = Math.min(hit, hurt);
    ticks.push({ fire: me.firing, off: Math.abs(Math.atan2(Math.sin(me.yaw), Math.cos(me.yaw))) });
  }
  return { ticks, damage, hit, me };
}

/** The lengths in seconds of the stretches of not firing: the first is its reaction, the rest are rests. */
function pauses(ticks: Tick[]) {
  const out: number[] = [];
  let quiet = 0;
  for (const t of ticks) {
    if (!t.fire) quiet++;
    else if (quiet > 0) {
      out.push(quiet * DT);
      quiet = 0;
    }
  }
  return { reaction: out[0]!, rests: out.slice(1) };
}

test('Normal is exactly how bots have always been, and what a bot is if nobody says', () => {
  assert.deepEqual(BOT_SKILLS.normal, { reaction: [0.5, 1.1], rest: [0.8, 1.8], wobbleStart: 0.13, wobbleBest: 0.045 });
  assert.equal(new Bot('bot').skill, 'normal');
  assert.deepEqual(duel(undefined, 3).ticks, duel('normal', 3).ticks);
});

test('each skill is better than the one before in every way', () => {
  for (const [worse, better] of [['easy', 'normal'], ['normal', 'hard']] as const) {
    const [a, b] = [BOT_SKILLS[worse], BOT_SKILLS[better]];
    for (const i of [0, 1] as const) {
      assert.ok(a.reaction[i] > b.reaction[i]);
      assert.ok(a.rest[i] > b.rest[i]);
    }
    assert.ok(a.wobbleStart > b.wobbleStart);
    assert.ok(a.wobbleBest > b.wobbleBest);
  }
  for (const s of SKILLS) {
    assert.ok(BOT_SKILLS[s].reaction[0] < BOT_SKILLS[s].reaction[1] && BOT_SKILLS[s].rest[0] < BOT_SKILLS[s].rest[1]);
    assert.ok(BOT_SKILLS[s].wobbleBest > 0 && BOT_SKILLS[s].wobbleBest < BOT_SKILLS[s].wobbleStart, 'never perfect');
  }
});

for (const skill of SKILLS) {
  test(`${skill} bots react, rest and aim by their own numbers`, () => {
    const { reaction, rest, wobbleStart, wobbleBest } = BOT_SKILLS[skill];
    for (let seed = 1; seed <= 8; seed++) {
      const { ticks } = duel(skill, seed);
      const seen = pauses(ticks);
      // It looks about every 0.25 s, so it can take that much longer to notice, plus a tick or two.
      assert.ok(seen.reaction >= reaction[0] - 2 * DT && seen.reaction <= reaction[1] + 0.25 + 2 * DT, `reacted in ${seen.reaction}`);
      assert.ok(seen.rests.length >= 5, `${seen.rests.length} rests`);
      for (const r of seen.rests) assert.ok(r >= rest[0] - 2 * DT && r <= rest[1] + 2 * DT, `rested ${r}`);
      const settled = Math.max(...ticks.slice(10 / DT).map((t) => t.off));
      assert.ok(settled <= wobbleBest * 1.05 && settled > wobbleBest * 0.9, `${settled} off once settled`);
      const first = Math.max(...ticks.slice(0.3 / DT, 3 / DT).map((t) => t.off));
      assert.ok(first <= wobbleStart, `${first} off at first`);
    }
  });
}

test('skill never changes health or damage, only how much of it lands', () => {
  const total = { easy: 0, normal: 0, hard: 0 };
  const hits = new Set<number>();
  for (const skill of SKILLS) {
    for (let seed = 1; seed <= 8; seed++) {
      const { damage, hit, me } = duel(skill, seed);
      total[skill] += damage;
      if (hit < Infinity) hits.add(Math.round(hit * 100) / 100);
      assert.equal(me.hp, MAX_HP);
    }
  }
  assert.equal(hits.size, 1, `a hit does the same at every skill: ${[...hits].join(', ')}`);
  assert.ok(total.easy < total.normal * 0.6, `easy ${total.easy}, normal ${total.normal}`);
  assert.ok(total.hard > total.normal * 1.4, `hard ${total.hard}, normal ${total.normal}`);
  assert.ok(total.easy > 0, 'easy bots still hit now and then');
});

test('Easy and Hard bots play a whole game to the end', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  /** Plays one whole game, and returns how many knockouts there were. */
  const play = (skill: BotSkill, seed: number) => {
    const random = seeded(seed);
    const match = new Match(ids, random);
    const bots = ids.map((id) => new Bot(id, random, skill));
    for (let i = 0; i < 20 * 420 && !match.finished; i++) {
      for (const bot of bots) bot.think(match);
      if (i === 0) match.useMap('suburbs', 5);
      match.tick();
    }
    assert.ok(match.finished, skill);
    return match.players.reduce((sum, p) => sum + p.kills, 0);
  };
  // Now and then only the zone gets anyone in an Easy game, so it's a few games before that's a worry.
  for (const skill of ['easy', 'hard'] as const) assert.ok([13, 14, 15, 16].some((seed) => play(skill, seed) > 0), `${skill}: nobody was knocked out`);
});

test('the lobby offers Bot skill on every site, starting on Normal', () => {
  const option = manifest.options?.find((o) => o.key === 'botSkill');
  assert.equal(option?.label, 'Bot skill');
  assert.deepEqual([...option!.choices.map((c) => c.value)].sort(), [...SKILLS].sort());
  assert.ok(!manifest.testOptions?.some((o) => o.key === 'botSkill'));
  for (const people of [1, 4, 8]) assert.equal(pickOptions(manifest.options!, undefined, people).botSkill, 'normal');
  assert.equal(pickOptions(manifest.options!, { botSkill: 'hard' }, 3).botSkill, 'hard');
  assert.deepEqual([{ botSkill: 'easy' }, { botSkill: 'normal' }, { botSkill: 'hard' }, { botSkill: 'silly' }, {}].map((o) => botSkillOf(o as Record<string, string>)),
    ['easy', 'normal', 'hard', 'normal', 'normal']);
});

test('the server gives its bots the skill the host picked', (t) => {
  /** The skill of every bot that thinks in the first moments of a real round. */
  const used = (options: Record<string, string>) => {
    const skills: BotSkill[] = [];
    const think = t.mock.method(Bot.prototype, 'think', function (this: Bot) { skills.push(this.skill); });
    let now = 0;
    const clock = t.mock.method(performance, 'now', () => now);
    let check = () => {};
    const live = game.create({
      players: [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#0f0', isBot: true }, { id: 'c', name: 'C', color: '#00f', isBot: true }],
      hostId: 'a', testOptions: {}, options,
      sync() {}, after: () => () => {}, every: (_ms, fn) => { check = fn; return () => {}; }, finish() {},
    } satisfies GameContext);
    now += TICK_MS * 1.5;
    check();
    assert.equal((live.view('a') as State).phase, 'pick');
    think.mock.restore();
    clock.mock.restore();
    return skills;
  };
  for (const skill of SKILLS) assert.deepEqual([...new Set(used({ botSkill: skill }))], [skill]);
  assert.deepEqual([...new Set(used({}))], ['normal']);
});
