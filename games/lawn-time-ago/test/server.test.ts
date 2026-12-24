import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import { COURSES } from '../src/courses.ts';
import { game } from '../src/server.ts';
import type { State } from '../src/shared.ts';

function start(players: GameContext['players'] = [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#00f' }], options = {}, testOptions = {}) {
  let check = () => {};
  let winners: string[] | null = null;
  const ctx: GameContext = {
    players, hostId: 'a', testOptions, options,
    sync() {}, after: () => () => {}, every: (_ms, fn) => { check = fn; return () => {}; }, finish: (result) => { winners = result.winnerIds; },
  };
  const g = game.create(ctx);
  return { g, check: () => check(), view: () => g.view('a') as State, winners: () => winners };
}

test('nonsense from a browser is ignored', () => {
  const { g, view } = start();
  const before = JSON.stringify(view());
  for (const action of [
    null, undefined, 7, 'drive', [], {}, { drive: 'left' }, { drive: [1, 1] }, { drive: [NaN, 0, 0] }, { drive: [Infinity, 0, 0], n: 1 },
    { drive: [1, 1, '1'] }, { lawn: -1 }, { lawn: 'all' }, { lawn: 1.5 }, { press: 'everything' }, { press: 1 }, { outfit: 'goat' }, { outfit: [1] }, { outfit: [4, 0] }, { outfit: [0, -1] }, { outfit: [0, 0.5] }, { outfit: ['1', 1] }, { outfit: [1, 1, 1] }, { press: 'spray' }, { press: 'item' },
  ]) {
    g.onAction('a', action);
    g.onAction('nobody', action);
  }
  assert.equal(JSON.stringify(view()), before);
});

test('it runs on the clock and does what players ask', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { g, check, view, winners } = start();
  const tick = (until: () => boolean) => { for (; !until() && now < 1_800_000; now += 10) check(); };
  tick(() => view().phase === 'play');
  assert.ok(Math.abs(now - 14_000) < 100, `it began at ${now}`);
  const from = view().mowers[0]!;
  // Way over the limit counts as flat out.
  g.onAction('a', { drive: [0, 99, 0], n: 3 });
  const at = now;
  tick(() => now > at + 1000);
  const after = view().mowers[0]!;
  assert.ok(Math.hypot(after.x - from.x, after.z - from.z) > 5);
  assert.ok(after.speed <= 30);
  assert.equal(after.seen, 3);
  g.onPlayerLeave!('b');
  assert.equal(view().mowers.length, 1);
  tick(() => winners() !== null);
  assert.deepEqual(winners(), ['a']);
});

test('bots drive by themselves, and the host can pick three races', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { check, view, winners } = start([{ id: 'a', name: 'A', color: '#f00' }, { id: 'bot-1', name: 'Bolt', color: '#0f0', isBot: true }], { races: '3' });
  const seen = new Set<string>();
  for (; !winners() && now < 2_400_000; now += 50) {
    check();
    if (!winners()) seen.add(`${view().race} ${view().phase}`);
  }
  assert.deepEqual(winners(), ['bot-1']);
  for (const race of [0, 1, 2]) for (const phase of ['ready', 'play', 'storm', 'done']) assert.ok(seen.has(`${race} ${phase}`), `${race} ${phase}`);
});

test('which mower and dad to be can be picked until the first race starts', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { g, check, view } = start();
  const mine = () => view().mowers.find((m) => m.id === 'a')!.outfit;
  assert.equal(view().phase, 'pick');
  g.onAction('a', { outfit: [3, 2] });
  assert.deepEqual(mine(), [3, 2]);
  assert.notDeepEqual(view().mowers[1]!.outfit, [3, 2]);
  for (; view().phase !== 'play'; now += 10) check();
  g.onAction('a', { outfit: [0, 0] });
  assert.deepEqual(mine(), [3, 2], 'too late');
});

test('the test option puts every race on one track, and nonsense in it is ignored', () => {
  for (const { number } of COURSES) for (let i = 0; i < 8; i++) assert.equal((start(undefined, { races: '3' }, { track: String(number) }).g.view('a') as State).track, number);
  const seen = new Set(Array.from({ length: 60 }, () => (start(undefined, {}, { track: 'moon' }).g.view('a') as State).track));
  assert.equal(seen.size, COURSES.length);
});

test('the test option offers every track there is', () => {
  const values = game.manifest.testOptions!.find((o) => o.key === 'track')!.choices;
  assert.deepEqual(values.slice(1).map((c) => [c.value, c.label]), COURSES.map((c) => [String(c.number), c.name]));
});
