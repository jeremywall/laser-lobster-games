import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import { Bot, BOT_SKILLS, botSkillOf } from '../src/bot.ts';
import type { BotSkill } from '../src/bot.ts';
import { manifest } from '../src/manifest.ts';
import { game } from '../src/server.ts';
import { beginner, cleanDriver, race } from './races.ts';

/** The host's pick of Easy, Normal or Hard bots, and how hard each one is to beat. */

const LEVELS: readonly BotSkill[] = ['easy', 'normal', 'hard'];
const average = (list: number[]) => list.reduce((a, b) => a + b) / list.length;

test('the host can pick the bot skill in the lobby, and anything else is Normal', () => {
  const option = manifest.options?.find((o) => o.key === 'botSkill');
  assert.equal(option?.label, 'Bot skill');
  assert.deepEqual(option.choices.map((c) => [c.value, c.label]), [['normal', 'Normal'], ['easy', 'Easy'], ['hard', 'Hard']]);
  assert.ok(!manifest.testOptions?.some((o) => o.key === 'botSkill'));
  assert.deepEqual(['easy', 'normal', 'hard', 'silly', ''].map((botSkill) => botSkillOf({ botSkill })), ['easy', 'normal', 'hard', 'normal', 'normal']);
  assert.equal(botSkillOf({}), 'normal');
});

test('the server gives every bot the skill the host picked', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const used = (options: Record<string, string>) => {
    const seen = new Set<BotSkill>();
    const think = t.mock.method(Bot.prototype, 'think', function (this: Bot) { seen.add(this.level); });
    let check = () => {};
    const players = [{ id: 'a', name: 'A', color: '#f00' }, ...['b', 'c'].map((id) => ({ id, name: id, color: '#0f0', isBot: true }))];
    game.create({ players, hostId: 'a', options, testOptions: {}, sync() {}, after: () => () => {}, every: (_ms, fn) => { check = fn; return () => {}; }, finish() {} } satisfies GameContext);
    now += 100;
    check();
    think.mock.restore();
    return [...seen];
  };
  for (const botSkill of LEVELS) assert.deepEqual(used({ botSkill }), [botSkill]);
  assert.deepEqual(used({}), ['normal']);
});

test('Easy bots are as they were before there was a choice', () => {
  assert.deepEqual(BOT_SKILLS.easy, { skill: [0, 1], pace: [0.71, 0.95], curve: 2.3, waits: [2, 9], bag: 0.5, rests: [22, 48], saves: false });
  const skills = [0, 0.5, 1].map((rank) => new Bot('a', rank, 7, Math.random, 'easy').skill);
  assert.deepEqual(skills, [0, 0.5, 1]);
});

/**
 * What each level is for, against the two made-up people. Over hundreds of races, the clean driver wins about 80%, 45% and 20%,
 * and the beginner comes about 5th, 6th or 7th, and 8th (DESIGN.md has what was measured). These are far fewer races, so there's room for
 * a change elsewhere in the game to deal them different luck: each of these would still pass at least 99 times in 100.
 */
const TARGETS: Record<BotSkill, { wins: [least: number, most: number]; place: [best: number, worst: number]; hits: number }> = {
  easy: { wins: [0.5, 1], place: [3.5, 5.7], hits: 13 },
  normal: { wins: [0.1, 0.8], place: [5, 7.6], hits: 14 },
  hard: { wins: [0, 0.55], place: [6.6, 8], hits: 17 },
};
const RACES = 14;
const FEWER = 8;

/** How far back the two of them come, added up. */
const behind: Partial<Record<BotSkill, number>> = {};
for (const level of LEVELS) {
  test(`${level} bots are as hard to beat as they should be, and aren't a pile-on`, () => {
    const target = TARGETS[level];
    const good = Array.from({ length: RACES }, (_, seed) => race(7, seed, { drive: cleanDriver(seed), level }));
    const fresh = Array.from({ length: FEWER }, (_, seed) => race(7, seed, { drive: beginner(seed), level }));
    const placeOf = ({ seen }: ReturnType<typeof race>) => seen.places.indexOf('me') + 1;
    const places = [good.map(placeOf), fresh.map(placeOf)] as const;
    const wins = places[0].filter((p) => p === 1).length / RACES;
    const place = average(places[1]);
    assert.ok(wins >= target.wins[0] && wins <= target.wins[1], `the clean driver came ${places[0].join(' ')}`);
    assert.ok(place >= target.place[0] && place <= target.place[1], `the beginner came ${places[1].join(' ')}`);
    const hits = average(fresh.map(({ match }) => match.mower('me')!.hits));
    assert.ok(hits < target.hits, `the beginner was hit ${hits} times a race`);
    // History can still go either way.
    const mowed = average([...good, ...fresh].map(({ seen, match }) => seen.mowed.reduce((a, b) => a + b) / match.history.length));
    assert.ok(mowed > 0.35 && mowed < 0.65, `${mowed} of the spots were mowed`);
    if (level !== 'easy') assert.ok(average(good.map(({ seen }) => seen.drifters.size)) > 6, 'nearly all of them drift');
    behind[level] = average(places[0]) + place;
  });
}

test('each level is harder than the one before', () => {
  const { easy, normal, hard } = behind as Record<BotSkill, number>;
  assert.ok(easy < normal && normal < hard, JSON.stringify(behind));
});
