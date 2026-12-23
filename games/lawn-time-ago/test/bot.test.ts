import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Bot, spreadSkills } from '../src/bot.ts';
import { COURSES } from '../src/courses.ts';
import { autoDrive } from '../src/driver.ts';
import { LAST_AGE } from '../src/history.ts';
import { Match } from '../src/match.ts';
import { dice, DT } from './help.ts';

interface Seen { drifts: number; used: Set<string>; sprays: number; hits: Set<string>; mowed: number[]; places: string[] }

/** A whole race of `count` bots, with `drive` driving 'me' as well if there is one. */
function race(count: number, seed: number, drive?: (match: Match) => void, picks = [seed % COURSES.length]): { match: Match; seen: Seen } {
  const random = dice(seed * 7919 + 13);
  for (let i = 0; i < 5; i++) random();
  const ids = [...(drive ? ['me'] : []), ...Array.from({ length: count }, (_, i) => `bot-${i}`)];
  const match = new Match(ids, picks);
  const skills = spreadSkills(count, random);
  const bots = skills.map((skill, i) => new Bot(`bot-${i}`, skill, count, random));
  const seen: Seen = { drifts: 0, used: new Set(), sprays: 0, hits: new Set(), mowed: [], places: [] };
  const sliding = new Map<string, number>();
  while (!match.finished) {
    for (const bot of bots) bot.think(match, DT);
    drive?.(match);
    const before = match.phase;
    match.tick();
    for (const m of match.mowers) {
      if (m.drift && !sliding.get(m.id)) seen.drifts++;
      sliding.set(m.id, m.drift);
      if (m.spraying) seen.sprays++;
      if (m.joust) seen.used.add('lance');
      if (m.hose) seen.used.add('hose');
      if (m.hover) seen.used.add('hover');
      if (m.rope) seen.used.add('lasso');
      if (m.what) seen.hits.add(m.what);
    }
    if (match.things.some((t) => t.kind === 'egg')) seen.used.add('egg');
    if (before === 'play' && match.phase === 'done') {
      seen.places = match.order().map((m) => m.id);
      seen.mowed = match.history.map((by) => (by ? 1 : 0));
      const home = match.mowers.filter((m) => m.finishedAt >= 0).length;
      assert.ok(home >= match.mowers.length - 2, `only ${home} finished`);
      assert.equal(match.age, LAST_AGE);
    }
  }
  return { match, seen };
}

test('bots finish races, and do everything there is to do on the way', () => {
  const all = [1, 2, 3, 4].map((seed) => race(8, seed).seen);
  for (const seen of all) assert.ok(seen.drifts > 30, `${seen.drifts} drifts`);
  assert.deepEqual([...new Set(all.flatMap((s) => [...s.used]))].sort(), ['egg', 'hose', 'hover', 'lance', 'lasso']);
  assert.ok(all.every((s) => s.sprays > 0));
  for (const what of ['egg', 'lasso', 'hose', 'clippings'] as const) assert.ok(all.some((s) => s.hits.has(what)), what);
});

test('bots change some of history and leave some, and not the same every time', () => {
  const all = Array.from({ length: 8 }, (_, seed) => race(7, seed + 20).seen.mowed);
  for (const mowed of all) {
    const count = mowed.reduce((a, b) => a + b);
    assert.ok(count > 1 && count < COURSES[0]!.spots.length, `${count} mowed`);
  }
  assert.ok(new Set(all.map(String)).size > 5);
});

test('one bot is enough for a race, and three races is no trouble', () => {
  const { match } = race(1, 3, undefined, [0, 1, 1]);
  assert.equal(match.race, 2);
  assert.deepEqual(match.winnerIds(), ['bot-0']);
});

test('bots have a spread of skill, and it shows', () => {
  const skills = spreadSkills(7, dice(5)).sort((a, b) => a - b);
  assert.ok(skills[0]! < 0.2 && skills[6]! > 0.8);
  assert.deepEqual(spreadSkills(0), []);
});

/** Somebody new: slow to react, wobbly, never drifts, never takes the shortcut, and doesn't look out for anything. */
function beginner(seed: number): (match: Match) => void {
  const random = dice(seed + 400);
  const late: number[] = [];
  let off = 0;
  return (match) => {
    const m = match.mower('me')!;
    if (random() < 0.03) off = (random() - 0.5) * 1.3;
    late.push(autoDrive(m, m.s, match.ground, match.history).steer + off);
    match.steer('me', late.length > 5 ? late.shift()! : 0, 1, false, 1);
    if (random() < 0.01) match.use('me');
  };
}

test('someone new finishes mid-pack, and a good driver wins more often than not', () => {
  const RACES = 14;
  const place = (seed: number, drive: (match: Match) => void) => race(7, seed, drive).seen.places.indexOf('me') + 1;
  const average = (list: number[]) => list.reduce((a, b) => a + b) / list.length;
  const fresh = Array.from({ length: RACES }, (_, seed) => place(seed, beginner(seed)));
  assert.ok(average(fresh) > 3.5 && average(fresh) < 6, `someone new came ${fresh.join(' ')}`);
  const good = Array.from({ length: RACES }, (_, seed) => {
    // Flat out on a tidy line, with everything the best bot knows.
    const driver = new Bot('me', 1.1, 7, dice(seed + 900));
    return place(seed, (match) => driver.think(match, DT));
  });
  const wins = good.filter((p) => p === 1).length;
  assert.ok(wins > RACES / 2, `a good driver came ${good.join(' ')}`);
});
