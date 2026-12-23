import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import { manifest } from '../src/manifest.ts';
import { game } from '../src/server.ts';
import type { State } from '../src/shared.ts';
import { ROUND_CHOICES } from '../src/tuning.ts';

function start(options = {}) {
  let check = () => {};
  let winners: string[] | null = null;
  const players = [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#00f' }];
  const ctx: GameContext = {
    players, hostId: 'a', testOptions: {}, options, sync() {}, after: () => () => {}, every: (_ms, fn) => { check = fn; return () => {}; },
    finish: (result) => { winners = result.winnerIds; },
  };
  const g = game.create(ctx);
  return { g, check: () => check(), view: () => g.view('a') as State, winners: () => winners };
}

test('the lobby’s rounds are the ones the game knows, 3 first', () => {
  assert.deepEqual(manifest.options!.map((o) => o.key), ['rounds']);
  assert.deepEqual(manifest.options![0]!.choices.map((c) => c.value), ROUND_CHOICES.map(String));
  assert.equal(start().view().rounds, 3);
  assert.equal(start({ rounds: '5' }).view().rounds, 5);
  assert.equal(start({ rounds: '99' }).view().rounds, 3);
  assert.deepEqual([manifest.minPlayers, manifest.maxPlayers, manifest.testOnly, manifest.bots], [2, 8, true, true]);
});

test('nonsense from a browser is ignored', () => {
  const { g, view } = start();
  const before = JSON.stringify(view());
  for (const action of [
    null, undefined, 7, 'hop', [], {}, { steer: 'left' }, { steer: [1] }, { steer: [NaN, 0] }, { steer: [1, '1'] }, { steer: [Infinity, 0], grab: true },
    { hop: 1 }, { nudge: 'a' }, { food: 'pizza' }, { food: ['bean'] }, { food: 'toString' }, { ready: 'yes' }, { nudge: true }, { trick: true }, { trick: 'bean' },
  ]) {
    g.onAction('a', action);
    g.onAction('nobody', action);
  }
  assert.equal(JSON.stringify(view()), before);
});

test('it runs on the clock, does what players ask, and finishes with a winner', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { g, check, view, winners } = start();
  const tick = (until: () => boolean) => { for (; !until() && now < 600_000; now += 10) check(); };
  g.onAction('a', { food: 'cheese' });
  g.onAction('b', { food: 'cheese' });
  assert.deepEqual(view().players.map((p) => p.food), ['cheese', 'cheese']);
  g.onAction('a', { ready: true });
  g.onAction('b', { ready: true });
  tick(() => view().phase === 'play');
  assert.ok(Math.abs(now - 4000) < 150, `it began at ${now}`);
  const from = view().players[0]!;
  // Way over the limit counts as flat out.
  g.onAction('a', { steer: [from.x > 0 ? -99 : 99, 0], grab: false, n: 3 });
  const at = now;
  tick(() => now > at + 600);
  const after = view().players[0]!;
  // There might be filling in the way.
  assert.ok(Math.abs(after.x - from.x) > 1.5 && Math.abs(after.x - from.x) < 9);
  assert.equal(after.seen, 3);
  g.onPlayerLeave!('b');
  assert.equal(view().players.length, 1);
  tick(() => winners() !== null);
  assert.deepEqual(winners(), ['a']);
});

test('a whole game with nobody touching anything plays itself out', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { check, view, winners } = start({ rounds: '5' });
  const seen = new Set<string>();
  for (; !winners() && now < 900_000; now += 50) {
    check();
    if (!winners()) seen.add(`${view().round} ${view().phase}`);
  }
  for (const round of [1, 2, 3, 4, 5]) for (const phase of ['pick', 'ready', 'play', round === 5 ? 'done' : 'scores']) assert.ok(seen.has(`${round} ${phase}`), `${round} ${phase}`);
  assert.ok(winners()!.length > 0);
});
