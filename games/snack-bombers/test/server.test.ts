import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import { game } from '../src/server.ts';
import type { State } from '../src/shared.ts';

function start(options: Record<string, string> = { rounds: '3' }, players: GameContext['players'] = [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#00f' }]) {
  let check = () => {};
  let winners: string[] | null = null;
  const ctx: GameContext = {
    players, hostId: 'a', testOptions: {}, options,
    sync() {}, after: () => () => {}, every: (_ms, fn) => { check = fn; return () => {}; }, finish: (result) => { winners = result.winnerIds; },
  };
  const g = game.create(ctx);
  return { g, check: () => check(), view: () => g.view('a') as State, winners: () => winners };
}

test('nonsense from a browser is ignored', () => {
  const { g, view } = start();
  const before = JSON.stringify(view());
  for (const action of [
    null, undefined, 7, 'fly', [], {}, { fly: 'up' }, { fly: [1, 1] }, { fly: [NaN, 0, 0, 0] }, { fly: [Infinity, 0, 0, 0], n: 1 }, { fly: [1, 1, '1', 0] },
    { press: 'everything' }, { press: 1 }, { hat: 'crown' }, { hat: -1 }, { hat: 8 }, { hat: 1.5 }, { hat: null }, { press: 'drop' },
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
  g.onAction('a', { hat: 3 });
  assert.equal(view().gulls[0]!.hat, 3);
  const tick = (until: () => boolean) => { for (; !until() && now < 900_000; now += 10) check(); };
  tick(() => view().phase === 'play');
  assert.ok(Math.abs(now - 13_000) < 100, `it began at ${now}`);
  const from = view().gulls[0]!;
  // Way over the limit counts as flat out.
  g.onAction('a', { fly: [0, 99, 1, 0], n: 3 });
  const at = now;
  tick(() => now > at + 1000);
  const after = view().gulls[0]!;
  assert.ok(from.z - after.z > 12 && from.z - after.z < 20);
  assert.ok(after.y > from.y + 4);
  assert.equal(after.seen, 3);
  assert.equal(after.wings, 1);
  g.onPlayerLeave!('b');
  assert.equal(view().gulls.length, 1);
  tick(() => winners() !== null);
  assert.deepEqual(winners(), [], 'nobody brought anything home');
});

test('the host picks three rounds or five', () => {
  assert.equal(start().view().rounds, 3);
  assert.equal(start({ rounds: '5' }).view().rounds, 5);
  assert.deepEqual(game.manifest.options![0]!.choices.map((c) => c.value), ['3', '5']);
});

test('bots play for whoever the lobby says is one', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { check, view, winners } = start({ rounds: '3' }, [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#00f', isBot: true }]);
  for (; winners() === null && now < 900_000; now += 10) check();
  assert.deepEqual(winners(), ['b']);
  assert.ok(view().gulls.find((g) => g.id === 'b')!.total > 20);
});
