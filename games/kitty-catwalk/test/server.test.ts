import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext, GameResult } from '@lobster/game-sdk';
import { game } from '../src/server.ts';
import type { ContestState, MysteryState, State } from '../src/shared.ts';
import { ids } from './help.ts';

/**
 * Plays a whole game through the server, with a clock that jumps to its next deadline, and returns
 * how it told the lobby it went. `each` runs at every deadline and can send actions.
 */
function play(t: { mock: typeof import('node:test').mock }, players: number, mode: string, each: (view: (id: string) => State, act: (id: string, action: unknown) => void) => void = () => {}) {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  let due: { at: number; fn: () => void } | null = null;
  const results: GameResult[] = [];
  const instance = game.create({
    players: ids(players).map((id) => ({ id, name: id, color: '#fff' })), hostId: 'p1', testOptions: {}, options: { mode },
    sync() {}, every: () => () => {}, finish: (result) => { results.push(result); },
    after: (ms, fn) => {
      due = { at: now + ms, fn };
      return () => { due = null; };
    },
  } satisfies GameContext);
  let last = instance.view('p1') as State;
  for (let i = 0; results.length === 0 && i < 200; i++) {
    each((id) => instance.view(id) as State, (id, action) => instance.onAction(id, action));
    last = instance.view('p1') as State;
    const { at, fn }: { at: number; fn: () => void } = due!;
    now = at;
    fn();
  }
  assert.equal(results.length, 1);
  assert.equal(last.phase, 'over');
  return { result: results[0]!, last };
}

test('Mystery Makeover finishes as a team, with the stars it showed', (t) => {
  for (const players of [1, 2, 8]) {
    const { result, last } = play(t, players, 'mystery');
    assert.deepEqual(result, { winnerIds: ids(players), team: true, stars: { got: (last as MysteryState).stars, outOf: 5 } });
  }
});

test('a Style Contest finishes with its winner, or everyone who tied, and never as a team', (t) => {
  // Nobody votes, so everyone's level.
  assert.deepEqual(play(t, 3, 'style').result, { winnerIds: ids(3), team: false });
  // p2 and p3 both vote for whichever cat is p1's.
  const { result } = play(t, 3, 'style', (view, act) => {
    const state = view('p1') as ContestState;
    if (state.phase === 'vote') for (const id of ['p2', 'p3']) act(id, { vote: { round: state.round, cat: state.yours } });
  });
  assert.deepEqual(result, { winnerIds: ['p1'], team: false });
});
