import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot, spreadSkills } from '../src/bot.ts';
import { Match } from '../src/match.ts';
import type { State } from '../src/shared.ts';
import { ALL_HELD } from '../src/shared.ts';
import { TICK_MS, TRUST } from '../src/tuning.ts';
import { checkGames, describe, play, TOURIST } from './bots.ts';
import type { Played } from './bots.ts';
import { BUSY, dice, EMPTY } from './help.ts';
import type { Skill } from './players.ts';

const many = (n: number, one: (seed: number) => Played): Played[] => Array.from({ length: n }, (_, i) => one(i + 1));
const mean = (all: readonly number[]): number => all.reduce((a, b) => a + b, 0) / all.length;

test('bots come in all skills, and a few of them are nearer the middle', () => {
  assert.deepEqual(spreadSkills(1), [0.5]);
  for (const n of [5, 6, 7, 8]) {
    const sorted = spreadSkills(n).sort((a, b) => a - b);
    sorted.forEach((s, i) => assert.ok(Math.abs(s - i / (n - 1)) < 1e-9, `${sorted}`));
  }
  assert.ok(spreadSkills(2).every((s) => s > 0.3 && s < 0.7));
});

test('whole games of 8 bots play to the end, with nobody stuck, going round forever or hugging the edge', (t) => {
  for (const [name, world] of [['open sea', EMPTY], ['a busy world', BUSY]] as const) {
    const games = many(5, (seed) => play(seed, 8, world));
    t.diagnostic(`${name}: ${describe(games)}`);
    checkGames(games);
  }
});

test('somebody who only flies about isn\'t picked on', (t) => {
  const games = many(6, (seed) => play(seed, 7, BUSY, [TOURIST]));
  const [me, rest] = [games.map((g) => g.flown[0]!), games.flatMap((g) => g.flown.slice(1))];
  t.diagnostic(`chased for ${mean(me.map((f) => f.chased)).toFixed(0)} s a game and shot down ${mean(me.map((f) => f.downs)).toFixed(1)} times. Bots: ${mean(rest.map((f) => f.chased)).toFixed(0)} s and ${mean(rest.map((f) => f.downs)).toFixed(1)}`);
  assert.ok(mean(me.map((f) => f.chased)) < mean(rest.map((f) => f.chased)) * 0.8);
  assert.ok(mean(me.map((f) => f.downs)) < 8);
  for (const f of me) assert.ok(f.crowded < 8, `${f.crowded} s with more than 3 after them`);
});

test('they can be beaten: the better somebody plays, the more they get', (t) => {
  const people: [string, Skill][] = [
    ['good', { off: 0.04, late: 0.1, dodges: 0.75, launches: 3 }], ['fair', { off: 0.08, late: 0.15, dodges: 0.5, launches: 2 }], ['poor', { off: 0.16, late: 0.25, dodges: 0.25, launches: 1 }],
  ];
  const got = people.map(([name, skill]) => {
    const games = many(6, (seed) => play(seed, 7, BUSY, [skill]));
    const [mine, bots] = [mean(games.map((g) => g.flown[0]!.score)), mean(games.flatMap((g) => g.flown.slice(1).map((f) => f.score)))];
    t.diagnostic(`somebody ${name}: ${mine.toFixed(1)} takedowns a game, and ${bots.toFixed(1)} for each bot. They came ${games.map((g) => 1 + g.flown.filter((f) => f.score > g.flown[0]!.score).length).join(', ')}`);
    return { mine, bots };
  });
  const [good, fair, poor] = got as [typeof got[0], typeof got[0], typeof got[0]];
  assert.ok(good.mine > good.bots * 1.3, 'somebody good does better than the bots');
  assert.ok(good.mine > fair.mine && fair.mine > poor.mine);
  assert.ok(good.bots > 1.5, 'the bots still get some');
});

test('everything they do gets through the same checks as a player\'s', () => {
  const roll = dice(77);
  const ids = spreadSkills(8).map((_, i) => `b${i}`);
  const m = new Match(ids, BUSY);
  const bots = spreadSkills(8).map((s, i) => new Bot(ids[i]!, s, BUSY, roll));
  const [steer, shoot] = [m.steer.bind(m), m.shoot.bind(m)];
  let [shots, steered] = [0, 0];
  m.steer = (id, s, c, held, n) => {
    steered++;
    assert.ok(Math.abs(s) <= 1 && Math.abs(c) <= 1 && Number.isInteger(held) && held >= 0 && held <= ALL_HELD);
    steer(id, s, c, held, n);
  };
  m.shoot = (id, shot) => {
    shots++;
    assert.ok(shot[6] <= m.madeAt && shot[6] >= m.madeAt - TRUST.back);
    assert.equal(shoot(id, shot), true, 'it shot faster than the guns can');
    return true;
  };
  while (m.phase !== 'done') {
    const now = m.view();
    for (const b of bots) b.think(now, m);
    m.madeAt += TICK_MS;
    m.tick();
    m.sent();
  }
  assert.ok(shots > 300 && steered > 10_000, `${shots} shots`);
});

test('they see things a moment late', () => {
  for (const skill of [0, 1]) {
    // The same bot twice, and the plane it's after jumps to the other side for one of them.
    const go = (jumps: boolean): number[] => {
      const m = new Match(['bot', 'it'], EMPTY);
      const bot = new Bot('bot', skill, EMPTY, dice(5));
      const steers: number[] = [];
      for (let i = 0; i < 200; i++) {
        Object.assign(m.plane('it')!, { x: jumps && i >= 120 ? 60 : -60, y: 78, z: m.plane('bot')!.z - 90 });
        const now: State = m.view();
        const steer = m.steer.bind(m);
        m.steer = (id, s, ...rest) => { steers.push(s); steer(id, s, ...rest); };
        bot.think(now, m);
        m.steer = steer;
        m.madeAt += TICK_MS;
        m.tick();
        m.sent();
      }
      return steers;
    };
    const [a, b] = [go(false), go(true)];
    const late = ((a.findIndex((s, i) => s !== b[i]) - 120) * TICK_MS) / 1000;
    assert.ok(late >= 0.15 && late < 0.8, `skill ${skill} saw it ${late} s later`);
  }
});
