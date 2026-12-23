import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuesFor } from '../src/cues.ts';
import type { Cue } from '../src/cues.ts';
import { eventAt } from '../src/match.ts';
import type { Match } from '../src/match.ts';
import { paceAt } from '../src/music.ts';
import { EVENTS } from '../src/tuning.ts';
import { place, spread, started, until, untilPhase } from './help.ts';

/** Every sound one player hears until something's true. */
function listen(match: Match, done: () => boolean, me = 'a'): Cue[] {
  const heard: Cue[] = [];
  let before = match.view(me);
  until(match, () => {
    const after = match.view(me);
    heard.push(...cuesFor(before, after, me, () => false));
    before = after;
    return done();
  });
  return heard;
}
const count = (heard: Cue[], cue: Cue) => heard.filter((c) => c === cue).length;

test('each odd event has its own warning, and sounds when it happens', () => {
  for (const kind of Object.keys(EVENTS) as (keyof typeof EVENTS)[]) {
    const match = started(['a', 'b', 'c'], ['a']);
    match.event = eventAt(kind, 1);
    const heard = listen(match, () => match.hand?.stage === 'lift');
    assert.equal(count(heard, `warn-${kind}`), 1);
    assert.deepEqual([count(heard, 'shut'), count(heard, 'open')], kind === 'dark' ? [1, 1] : [0, 0]);
    assert.equal(count(heard, 'jolt'), kind === 'shake' ? 3 : 0);
    // Two hands still make one whoosh.
    assert.deepEqual([count(heard, 'shadow'), count(heard, 'whoosh')], [1, 1]);
  }
});

test('an item makes its own sound when it’s picked up, and yours does when you find out what you are', () => {
  const match = started(['a', 'b', 'c'], ['a']);
  match.event = eventAt('hands', 1);
  match.otherSpots = match.otherSpots.map(() => ({ x: 5, z: 1.5 }));
  until(match, () => match.hand?.stage === 'drop');
  spread(match);
  place(match.find('a')!, 0, 0);
  place(match.find('b')!, 5, 1.5);
  const heard = listen(match, () => match.phase === 'scores');
  for (const cue of ['grab', 'wrongFar', 'item-coin', `item-${match.find('b')!.kind}`, 'toss'] as Cue[]) assert.equal(count(heard, cue), 1, cue);
  untilPhase(match, 'scores');
  const next = listen(match, () => match.phase === 'ready');
  assert.ok(next.includes(`item-${match.find('a')!.kind}`));
});

test('the tune speeds up as the hand gets close', () => {
  const paces = [0, 0.3, 0.6, 1].map(paceAt);
  assert.deepEqual(paces, [...paces].sort((a, b) => a - b));
  assert.ok(paces[3]! > paces[0]! * 1.5);
});
