import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuesFor, winners } from '../src/cues.ts';
import type { State } from '../src/shared.ts';
import { calm, eatNow, started } from './help.ts';

/** Two updates, the second with these changes for some players and the rest of the state. */
function between(changes: Record<string, object> = {}, state: Partial<State> = {}): [State, State] {
  const before = calm(started(3)).view();
  const after = structuredClone({ ...before, ...state });
  for (const p of after.players) Object.assign(p, changes[p.id] ?? {});
  return [before, after];
}

test('nothing happening makes no sound', () => {
  assert.deepEqual(cuesFor(...between(), 'a'), []);
});

test('the bites creak, chomp and turn', () => {
  const bite = { side: -1, from: -26, to: -20, left: 2, last: false } as const;
  assert.deepEqual(cuesFor(...between({}, { bite }), 'a'), ['creak']);
  assert.deepEqual(cuesFor(...between({}, { bites: 1 }), 'a'), ['chomp']);
  assert.deepEqual(cuesFor(...between({}, { turning: 0 }), 'a'), ['turn']);
});

test('being eaten pops, and nudges giggle', () => {
  assert.deepEqual(cuesFor(...between({ b: { mode: 'ghost' } }), 'a'), ['pop']);
  assert.deepEqual(cuesFor(...between({ a: { mode: 'ghost' } }), 'a'), ['popMe']);
  assert.deepEqual(cuesFor(...between({ b: { nudged: 1 } }), 'a'), ['giggle']);
  assert.deepEqual(cuesFor(...between({ a: { nudged: 1 } }), 'a'), ['nudged', 'giggle']);
});

test('only your own grip makes a noise', () => {
  assert.deepEqual(cuesFor(...between({ a: { slips: 1 } }), 'a'), ['slip']);
  assert.deepEqual(cuesFor(...between({ b: { slips: 1, stuck: true } }), 'a'), []);
  assert.deepEqual(cuesFor(...between({ a: { stuck: true } }), 'a'), ['grab']);
});

test('the end plays the win jingle for everyone who won, ties included', () => {
  const match = calm(started(3, 1));
  eatNow(match, 'c');
  const before = match.view();
  eatNow(match, 'a', 'b');
  const after = match.view();
  assert.equal(after.phase, 'done');
  assert.deepEqual(winners(after), ['a', 'b']);
  assert.deepEqual(winners(after), match.winnerIds());
  for (const id of ['a', 'b']) assert.ok(cuesFor(before, after, id).includes('win'));
  assert.ok(cuesFor(before, after, 'c').includes('finish'));
});
