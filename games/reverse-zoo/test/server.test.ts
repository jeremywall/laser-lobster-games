import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import { game } from '../src/server.ts';
import type { State } from '../src/shared.ts';

function start(days: string, testOptions: Record<string, string> = {}) {
  const ctx: GameContext = {
    players: [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#00f' }],
    hostId: 'a', testOptions, options: { days },
    sync() {}, after: () => () => {}, every: () => () => {}, finish() {},
  };
  return game.create(ctx);
}

test('the lobby option sets how many days there are', () => {
  assert.equal((start('3').view('a') as State).days, 3);
  assert.equal((start('5').view('a') as State).days, 5);
});

test('nonsense from a browser is ignored', () => {
  const g = start('3');
  const before = JSON.stringify(g.view('a'));
  for (const action of [null, undefined, 7, 'grab', [], {}, { pose: 'explode' }, { pose: 3 }, { grab: 'yes' }, { hold: 1 }, { hold: 'yes' }, { shove: 1 }, { move: 'left' }, { move: [1] }, { move: [NaN, 0] }, { move: [Infinity, 0], n: 1 }]) {
    g.onAction('a', action);
    g.onAction('nobody', action);
  }
  assert.equal(JSON.stringify(g.view('a')), before);
});
