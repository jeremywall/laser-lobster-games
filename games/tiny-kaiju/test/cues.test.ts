import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cuesFor, powerCue } from '../src/cues.ts';
import type { Cue } from '../src/cues.ts';
import type { Match } from '../src/match.ts';
import { MONSTERS } from '../src/shared.ts';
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

test('each power has a sound of its own, quieter when it isn’t yours', () => {
  for (const kind of MONSTERS) {
    const [mine, theirs] = ['a', 'b'].map((me) => {
      const match = started(['a', 'b']);
      const a = match.find('a')!;
      Object.assign(a, { kind, x: 0, z: -2.85 });
      match.power('a');
      return listen(match, me, () => a.powers === 1);
    });
    assert.ok(mine!.includes(powerCue(kind)), `${kind}: ${mine}`);
    assert.ok(theirs!.includes(`${powerCue(kind)}Far`), `${kind}: ${theirs}`);
  }
});

test('the train coming off and coming back, the army landing, firing and being smashed', () => {
  const match = started(['a', 'b']);
  match.train.reset();
  match.round = 2;
  match.army.start(match);
  let derailed = false;
  const heard = listen(match, 'a', () => {
    if (!derailed) match.train.derail(match, 'a');
    derailed = true;
    if (match.now - match.startedAt > 16) match.army.smash(match, 'a', () => true);
    return match.now - match.startedAt > 24;
  });
  for (const cue of ['derail', 'back', 'army', 'dart', 'toy'] as const) assert.equal(heard.includes(cue), true, `no ${cue}`);
  assert.equal(heard.filter((c) => c === 'army').length, 1);
});
