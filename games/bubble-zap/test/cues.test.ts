import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuesFor } from '../src/cues.ts';
import type { State } from '../src/types.ts';

const state = (changes: Partial<State> = {}): State => ({
  phase: 'zapping',
  msLeft: 10_000,
  bubbles: [{ id: 1, x: 20, y: 20, gold: false }, { id: 2, x: 60, y: 60, gold: true }],
  scores: { a: 0, b: 0 },
  lastZap: null,
  ...changes,
});
const zapped = (bubbleId: number, playerId: string) => state({ lastZap: { bubbleId, playerId } });

test('your pops, friends’ pops, and gold ones all sound different', () => {
  assert.deepEqual(cuesFor(state(), zapped(1, 'a'), 'a'), ['pop']);
  assert.deepEqual(cuesFor(state(), zapped(1, 'b'), 'a'), ['friendPop']);
  assert.deepEqual(cuesFor(state(), zapped(2, 'a'), 'a'), ['gold']);
  assert.deepEqual(cuesFor(state(), zapped(2, 'b'), 'a'), ['friendGold']);
});

test('the same zap is never heard twice', () => {
  assert.deepEqual(cuesFor(zapped(1, 'a'), zapped(1, 'a'), 'a'), []);
});

test('the start and the end have their own sounds', () => {
  assert.deepEqual(cuesFor(state({ phase: 'ready' }), state(), 'a'), ['go']);
  const done = state({ phase: 'done', scores: { a: 5, b: 2 } });
  assert.deepEqual(cuesFor(state(), done, 'a'), ['win']);
  assert.deepEqual(cuesFor(state(), done, 'b'), ['finish']);
});
