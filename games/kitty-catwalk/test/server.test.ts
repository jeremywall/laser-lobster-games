import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { GameContext, GameResult } from '@lobster/game-sdk';
import { Match } from '../src/match.ts';
import { game } from '../src/server.ts';
import type { ContestState, MysteryState, State } from '../src/shared.ts';
import { ids } from './help.ts';

/**
 * Plays a whole game through the server, with a clock that jumps to its next deadline, and returns
 * how it told the lobby it went. `each` runs at every deadline and can send actions, or have someone leave.
 */
function play(t: { mock: typeof import('node:test').mock }, players: number, mode: string, each: (view: (id: string) => State, act: (id: string, action: unknown) => void, leave: (id: string) => void) => void = () => {}) {
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  let due: { at: number; fn: () => void } | null = null;
  const results: GameResult[] = [];
  let here = ids(players).map((id) => ({ id, name: id, color: '#fff' }));
  const instance = game.create({
    get players() { return here; }, hostId: 'p1', testOptions: {}, options: { mode },
    sync() {}, every: () => () => {}, finish: (result) => { results.push(result); },
    after: (ms, fn) => {
      due = { at: now + ms, fn };
      return () => { due = null; };
    },
  } satisfies GameContext);
  let last = instance.view('p1') as State;
  for (let i = 0; results.length === 0 && i < 200; i++) {
    each((id) => instance.view(id) as State, (id, action) => instance.onAction(id, action), (id) => {
      here = here.filter((p) => p.id !== id);
      instance.onPlayerLeave?.(id);
    });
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
    assert.equal(result.team, true);
    assert.deepEqual(result.stars, { got: (last as MysteryState).stars, outOf: 5, playerIds: ids(players) });
  }
});

test('3 stars or more earns everyone a win, and fewer earns nobody one, in a team or alone', (t) => {
  let got = 0;
  t.mock.getter(Match.prototype, 'stars', () => got);
  for (const players of [1, 2, 8]) {
    for (got = 1; got <= 5; got++) {
      const { result, last } = play(t, players, 'mystery');
      assert.equal((last as MysteryState).stars, got);
      assert.deepEqual(result, { winnerIds: got >= 3 ? ids(players) : [], team: true, stars: { got, outOf: 5, playerIds: ids(players) } });
    }
  }
});

test('someone who left early gets neither the win nor the stars', (t) => {
  t.mock.getter(Match.prototype, 'stars', () => 3);
  for (const phase of ['dress', 'over']) {
    let left = false;
    const { result } = play(t, 3, 'mystery', (view, _act, leave) => {
      if (!left && view('p1').phase === phase) {
        left = true;
        leave('p2');
      }
    });
    assert.ok(left);
    assert.deepEqual(result, { winnerIds: ['p1', 'p3'], team: true, stars: { got: 3, outOf: 5, playerIds: ['p1', 'p3'] } });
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
