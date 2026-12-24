import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import { GUEST } from '../src/flocks.ts';
import { game } from '../src/server.ts';
import type { State } from '../src/shared.ts';

function start(options: Record<string, string> = { rounds: '3' }, players: GameContext['players'] = [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#00f' }], testOptions: Record<string, string> = {}) {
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

test('with two flocks the game evens them up, and a bot takes over for whoever leaves', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const players = ['a', 'b', 'c'].map((id) => ({ id, name: id, color: '#f00' }));
  const { g, check, view, winners } = start({ rounds: '3', flocks: 'two' }, players, { length: 'short' });
  assert.deepEqual(view().gulls.map((o) => [o.id, o.flock]), [['a', 0], ['b', 1], ['c', 0], [GUEST.id, 1]]);
  assert.equal(view().guest, true);
  g.onPlayerLeave!('b');
  assert.equal(view().gulls.length, 4);
  for (; winners() === null && now < 900_000; now += 10) check();
  const totals = Object.fromEntries(view().gulls.map((o) => [o.id, o.total]));
  assert.ok(totals.b! > 5 && totals[GUEST.id]! > 5, JSON.stringify(totals));
  assert.deepEqual(winners()!.sort(), ['b', GUEST.id].sort());
  // Two bots are enough for two people, so nobody else comes.
  assert.equal(start({ rounds: '3', flocks: 'two' }).view().guest, false);
  assert.ok(start().view().gulls.every((o) => o.flock === -1));
});

test('the test options bring the wave and the troubles on, set the time of day, and make it short', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { check, view } = start(undefined, undefined, { wave: 'soon', trouble: 'always', day: 'sunset', length: 'short' });
  assert.deepEqual([view().day, view().crowd, view().lasts], [1, 1, 30]);
  const seen = new Set<string>();
  for (; view().phase !== 'break' && now < 100_000; now += 10) {
    check();
    for (const h of view().news) seen.add(h.what);
    if (view().phase === 'play' && 30 - view().clock > 6) assert.ok(view().wave > 0);
  }
  assert.ok(seen.has('horn') && seen.has('wave') && view().phase === 'break' && now < 60_000);
  // Without them it's a normal game, and every option's first choice means that.
  const { day, crowd, lasts } = start().view();
  assert.deepEqual([day, crowd, lasts], [0, 0, 90]);
  assert.ok(game.manifest.testOptions!.every((o) => o.choices[0]!.value === 'normal'));
});
