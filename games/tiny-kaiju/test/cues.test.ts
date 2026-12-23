import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuesFor } from '../src/cues.ts';
import type { Cue } from '../src/cues.ts';
import type { Match } from '../src/match.ts';
import type { State } from '../src/shared.ts';
import { applyChange, newTown } from '../src/town.ts';
import { PAUSE_SECONDS } from '../src/tuning.ts';
import { dadComes, find, run, started, until } from './help.ts';

/** Everything `me` hears while `play` runs, a tick at a time. */
function listen(match: Match, me: string, done: () => boolean): Cue[] {
  const town = newTown(match.round);
  const heard: Cue[] = [];
  let before: State = match.view(me);
  until(match, () => {
    const after = match.view(me);
    heard.push(...cuesFor(before, after, after.town.changed.flatMap((c) => applyChange(town, c)), me));
    before = after;
    return done();
  });
  return heard;
}

test('Dad’s footsteps, the door, and the all clear', () => {
  const match = started(['a', 'b']);
  dadComes(match);
  match.visits[0]!.starts += 0.1;
  assert.deepEqual(listen(match, 'a', () => match.dad() === null && match.now - match.startedAt > match.visits[0]!.starts + 1), ['steps', 'open', 'clear']);
});

test('if he only stops at the door, it never opens', () => {
  const match = started(['a', 'b']);
  dadComes(match, false, PAUSE_SECONDS);
  match.visits[0]!.starts += 0.1;
  assert.deepEqual(listen(match, 'a', () => match.dad() === null && match.now - match.startedAt > match.visits[0]!.starts + 1), ['steps', 'pause']);
});

test('being caught sounds different when it’s you', () => {
  for (const [me, cue] of [['a', 'box'], ['b', 'boxFar']] as const) {
    const match = started(['a', 'b']);
    dadComes(match);
    until(match, () => match.dad()?.stage === 'look');
    run(match, 0.5);
    const heard = listen(match, me, () => {
      match.steer('a', 1, 0, 1);
      return match.find('a')!.status === 'box';
    });
    match.tick();
    assert.ok(heard.includes(cue), `${me} heard ${heard.join()}`);
  }
});

test('a tall building groans over and then lands, and only the winner of it hears the points', () => {
  for (const me of ['a', 'b']) {
    const match = started(['a', 'b']);
    const tower = find(match, 'tower');
    let felled = false;
    const heard = listen(match, me, () => {
      if (!felled) match.hurt(tower, 99, 'a', 0);
      felled = true;
      return match.now - match.startedAt > 2;
    });
    assert.ok(heard.indexOf('topple') >= 0 && heard.indexOf('land') > heard.indexOf('topple'), heard.join());
    assert.equal(heard.includes('points'), me === 'a');
  }
});

test('the end of the game: a win for the winner', () => {
  const match = started(['a', 'b']);
  const before = match.view('a');
  match.find('a')!.score = 5;
  match.round = 3;
  match.phaseEnds = match.now;
  match.tick();
  assert.equal(match.phase, 'over');
  assert.ok(cuesFor(before, match.view('a'), [], 'a').includes('win'));
  assert.ok(cuesFor(before, match.view('b'), [], 'b').includes('finish'));
});
