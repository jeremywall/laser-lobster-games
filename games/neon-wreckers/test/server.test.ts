import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import { game } from '../src/server.ts';
import type { State } from '../src/shared.ts';
import { DONE_SECONDS, PLAY_SECONDS, READY_SECONDS } from '../src/tuning.ts';

function start(bots = false) {
  let check = () => {};
  let winners: string[] | null = null;
  const ctx: GameContext = {
    players: [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#00f', isBot: bots }], hostId: 'a', testOptions: {}, options: {},
    sync() {}, after: () => () => {}, every: (_ms, fn) => { check = fn; return () => {}; }, finish: (result) => { winners = result.winnerIds; },
  };
  const g = game.create(ctx);
  return { g, check: () => check(), view: () => g.view('a') as State, winners: () => winners };
}

test('nonsense from a browser is ignored', () => {
  const { g, view } = start();
  const before = JSON.stringify(view());
  for (const action of [
    null, undefined, 7, 'drive', [], {}, { drive: 'left' }, { drive: [1, 1] }, { drive: [NaN, 0, 0], n: 1 }, { drive: [Infinity, 0, 0], n: 1 },
    { drive: [1, 1, '1'], n: 1 }, { drive: [1, 1, 1.5], n: 1 }, { drive: [1, 1, -1], n: 1 }, { drive: [1, 1, 8], n: 1 }, { press: 'fire' },
  ]) {
    g.onAction('a', action);
    g.onAction('nobody', action);
  }
  assert.equal(JSON.stringify(view()), before);
});

test('it runs on the clock, drives where players steer, and ends with a winner', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { g, check, view, winners } = start();
  const run = (until: () => boolean) => { for (; !until() && now < 1_000_000; now += 10) check(); };
  run(() => view().phase === 'play');
  assert.ok(Math.abs(now - READY_SECONDS * 1000) < 100, `it began at ${now}`);
  const from = view().cars[0]!;
  // Way over the limit counts as flat out.
  g.onAction('a', { drive: [0, 99, 0], n: 3 });
  const at = now;
  run(() => now > at + 1000);
  const after = view().cars[0]!;
  const speed = Math.hypot(after.vx, after.vz);
  assert.ok(speed > 20 && speed < 33, `going ${speed}`);
  assert.ok(Math.hypot(after.x - from.x, after.z - from.z) > 8);
  assert.equal(after.seen, 3);
  g.onPlayerLeave!('b');
  assert.equal(view().cars.length, 1);
  run(() => winners() !== null);
  assert.ok(Math.abs(now - (READY_SECONDS + PLAY_SECONDS + DONE_SECONDS) * 1000) < 200, `it ended at ${now}`);
  assert.deepEqual(winners(), ['a']);
});

test('bots drive themselves, and people are left to drive their own', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { check, view } = start(true);
  const from = view().cars;
  for (; now < (READY_SECONDS + 3) * 1000; now += 10) check();
  const moved = view().cars.map((c, i) => Math.hypot(c.x - from[i]!.x, c.z - from[i]!.z));
  assert.ok(moved[0]! < 1 && moved[1]! > 20, `they moved ${moved}`);
});
