import assert from 'node:assert/strict';
import { test } from 'node:test';
import { spreadSkills } from '../src/bot.ts';
import { COURSES } from '../src/courses.ts';
import { dice } from './help.ts';
import { race } from './races.ts';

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
  const { match } = race(1, 3, { picks: [0, 1, 1] });
  assert.equal(match.race, 2);
  assert.deepEqual(match.winnerIds(), ['bot-0']);
});

test('bots have a spread of skill', () => {
  const ranks = spreadSkills(7, dice(5)).sort((a, b) => a - b);
  assert.ok(ranks[0]! < 0.2 && ranks[6]! > 0.8);
  assert.deepEqual(spreadSkills(0), []);
});
