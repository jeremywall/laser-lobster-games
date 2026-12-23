import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import { game } from '../src/server.ts';
import type { State } from '../src/shared.ts';

function start(withBot = false) {
  let check = () => {};
  let winners: string[] | null = null;
  const ctx: GameContext = {
    players: [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#00f', isBot: withBot }],
    hostId: 'a', testOptions: {}, options: {},
    sync() {}, after: () => () => {}, every: (_ms, fn) => { check = fn; return () => {}; }, finish: (result) => { winners = result.winnerIds; },
  };
  const g = game.create(ctx);
  return { g, check: () => check(), view: () => g.view('a') as State, winners: () => winners };
}

test('nonsense from a browser is ignored', () => {
  const { g, view } = start();
  const before = JSON.stringify(view());
  for (const action of [
    null, undefined, 7, 'smash', [], {}, { hop: 1 }, { smash: true }, { smash: NaN }, { power: true }, { power: Infinity }, { pick: 'cat' }, { pick: 'toString' }, { have: 5 }, { have: -1 }, { have: '0' }, { move: 'left' }, { move: [1] },
    { move: [NaN, 0] }, { move: [Infinity, 0], n: 1 },
  ]) {
    g.onAction('a', action);
    g.onAction('nobody', action);
  }
  assert.equal(JSON.stringify(view()), before);
});

test('it runs on the clock, does what players ask, and finishes when only one is left', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { g, check, view, winners } = start();
  g.onAction('a', { pick: 'hamster' });
  assert.equal(view().players[0]!.kind, 'hamster');
  const tick = (until: () => boolean) => { for (; !until() && now < 100_000; now += 10) check(); };
  tick(() => view().phase === 'play');
  assert.ok(Math.abs(now - 12_000) < 100, `it began at ${now}`);
  const from = view().players[0]!;
  g.onAction('a', { move: [0, 1], n: 3 });
  g.onAction('a', { hop: true });
  g.onAction('a', { smash: view().at });
  const at = now;
  tick(() => now > at + 300);
  const after = view().players[0]!;
  assert.ok(Math.hypot(after.x - from.x, after.z - from.z) > 0.5);
  assert.deepEqual([after.hops, after.smashes, after.seen], [1, 1, 3]);
  g.onPlayerLeave!('b');
  tick(() => winners() !== null);
  assert.deepEqual(winners(), ['a']);
});

test('a bot plays, and a power is used when it’s asked for', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const { g, check, view } = start(true);
  const tick = (until: () => boolean) => { for (; !until() && now < 100_000; now += 10) check(); };
  tick(() => view().phase === 'play');
  const from = view().players[1]!;
  g.onAction('a', { power: view().at });
  const at = now;
  tick(() => now > at + 4000);
  const [a, b] = view().players;
  assert.equal(a!.powers, 1);
  assert.ok(Math.hypot(b!.x - from.x, b!.z - from.z) > 0.5 || b!.smashes > 0, 'the bot just stood there');
});
