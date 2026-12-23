import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext } from '@lobster/game-sdk';
import { game } from '../src/server.ts';
import type { State } from '../src/shared.ts';
import { signById } from '../src/signs.ts';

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

test('the test options pick the room and the strangest signs', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  for (const room of ['living', 'office']) assert.equal((start('3', { room }).view('a') as State).room, room);
  assert.ok(['living', 'office'].includes((start('3', { room: 'random' }).view('a') as State).room));
  let check = () => {};
  const g = game.create({
    players: [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#00f' }],
    hostId: 'a', testOptions: { signs: 'strange' }, options: { days: '3' },
    sync() {}, after: () => () => {}, every: (_ms, fn) => { check = fn; return () => {}; }, finish() {},
  });
  now = 0;
  while (!(g.view('a') as State).sign && now < 20_000) {
    now += 10;
    check();
  }
  assert.equal(signById((g.view('a') as State).sign?.id)?.level, 3);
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

test('bots play by themselves, and the test option brings on the trouble', (t) => {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  let check = () => {};
  const ctx: GameContext = {
    players: [{ id: 'a', name: 'A', color: '#f00' }, { id: 'b', name: 'B', color: '#00f', isBot: true }],
    hostId: 'a', testOptions: { trouble: 'all' }, options: { days: '3' },
    sync() {}, after: () => () => {}, every: (_ms, fn) => { check = fn; return () => {}; }, finish() {},
  };
  const g = game.create(ctx);
  const spots = (s: State) => s.players.map((p) => [p.x, p.z]);
  const before = g.view('a') as State;
  let sawGorilla = false;
  for (; now < 30_000; now += 10) {
    check();
    if ((g.view('a') as State).gorilla) sawGorilla = true;
  }
  const after = g.view('a') as State;
  assert.equal(after.phase, 'play');
  assert.notDeepEqual(spots(after)[1], spots(before)[1]);
  assert.equal(sawGorilla, true);
  g.onPlayerLeave!('b');
  check();
  assert.deepEqual((g.view('a') as State).winners, ['a']);
});
