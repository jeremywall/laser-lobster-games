import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuesFor, winners } from '../src/cues.ts';
import { TRICKS } from '../src/shared.ts';
import type { Drop, State } from '../src/shared.ts';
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

test('each food has its own bite, and every third one’s followed by a happy hum', () => {
  for (const [meal, sound] of [['burrito', 'chomp'], ['taco', 'crunch'], ['sub', 'munch']] as const) {
    assert.deepEqual(cuesFor(...between({}, { meal, bites: 1 }), 'a'), [sound]);
    assert.deepEqual(cuesFor(...between({}, { meal, bites: 3 }), 'a'), [sound, 'yum']);
  }
});

test('dropping it goes whoa, whistles, splats, counts down and is picked up', () => {
  const [before, after] = between();
  const at = (stage: Drop['stage'], left: number): State => ({ ...after, drop: { stage, left } });
  assert.deepEqual(cuesFor(before, at('fumble', 1), 'a'), ['fumble']);
  assert.deepEqual(cuesFor(at('fumble', 0.05), at('fall', 0.5), 'a'), ['fall']);
  assert.deepEqual(cuesFor(at('fall', 0.05), at('floor', 5), 'a'), ['splat']);
  assert.deepEqual(cuesFor(at('floor', 4.05), at('floor', 4), 'a'), ['count']);
  assert.deepEqual(cuesFor(at('floor', 4), at('floor', 3.95), 'a'), []);
  assert.deepEqual(cuesFor(at('floor', 0), at('pickup', 0.7), 'a'), ['pickup']);
  assert.deepEqual(cuesFor(...between({ a: { mode: 'floor' } }), 'a'), ['out']);
  const [inside, spilled] = between({ b: { mode: 'floor' } });
  assert.deepEqual(cuesFor(spilled, inside, 'a'), ['pull']);
});

test('being eaten pops, and nudges giggle', () => {
  assert.deepEqual(cuesFor(...between({ b: { mode: 'ghost' } }), 'a'), ['pop']);
  assert.deepEqual(cuesFor(...between({ a: { mode: 'ghost' } }), 'a'), ['popMe']);
  assert.deepEqual(cuesFor(...between({ b: { nudged: 1 } }), 'a'), ['giggle']);
  assert.deepEqual(cuesFor(...between({ a: { nudged: 1 } }), 'a'), ['nudged', 'giggle']);
});

test('each trick and a ghost’s chill has its own noise, and so does a decoy that’s been popped', () => {
  for (const trick of TRICKS) assert.deepEqual(cuesFor(...between({ b: { tricks: 1, doing: trick } }), 'a'), [trick]);
  assert.deepEqual(cuesFor(...between({ b: { chills: 1 } }), 'a'), ['chill']);
  assert.deepEqual(cuesFor(...between({ a: { chills: 1 } }), 'a'), ['chilled']);
  const [before, after] = between({ b: { doing: 'rice' } });
  before.decoys = [[1, 'b', 0, 0, 1], [2, 'b', 3, 0, 1]];
  assert.deepEqual(cuesFor(before, { ...after, decoys: [[2, 'b', 3, 0, 1]] }, 'a'), ['poof']);
  // They all go quietly when the trick's over.
  for (const p of after.players) p.doing = null;
  assert.deepEqual(cuesFor(before, after, 'a'), []);
});

test('hot sauce drips and then pours, the hands rub together and then squash, and it’s jiggled and then tumbles', () => {
  for (const [kind, warning, going] of [['sauce', 'drip', 'pour'], ['squeeze', 'rub', 'squash'], ['flip', 'jiggle', 'tumble']] as const) {
    const trouble = { kind, side: -1, x: 0, left: 1, force: 0, sway: 0 } as const;
    const [before, after] = between({}, { trouble });
    assert.deepEqual(cuesFor(before, after, 'a'), [warning]);
    assert.deepEqual(cuesFor(after, { ...after, trouble: { ...trouble, left: 0 } }, 'a'), [going]);
  }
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
