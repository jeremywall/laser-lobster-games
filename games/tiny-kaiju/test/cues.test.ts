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

test('the skyscraper has a groan and a crash of its own, and cars hoot when something comes down in the city', () => {
  const match = started(['a', 'b']);
  match.round = 3;
  match.town = newTown(3).map((b) => ({ ...b, rev: 0, helpers: new Map(), by: null }));
  const from = match.now;
  let felled = false;
  const heard = listen(match, 'b', () => {
    if (!felled) match.hurt(find(match, 'skyscraper'), 999, 'a', Math.PI / 2);
    felled = true;
    return match.now - from > 3;
  });
  assert.ok(heard.indexOf('quake') >= 0 && heard.indexOf('crash') > heard.indexOf('quake'), heard.join());
  assert.ok(heard.includes('honk') && !heard.includes('topple'), heard.join());
});

test('nobody hoots in the village', () => {
  const match = started(['a', 'b']);
  let hit = false;
  const heard = listen(match, 'a', () => {
    if (!hit) match.hurt(find(match, 'house'), 99, 'a', 0, 0, true);
    hit = true;
    return match.now - match.startedAt > 1;
  });
  assert.ok(heard.includes('pop') && !heard.includes('honk'), heard.join());
});

test('the cat: a meow, its paw’s shadow and then the paw, and a yowl if Dad shoos it or a bored mew if not', () => {
  for (const shooed of [true, false]) {
    const match = started(['a', 'b']);
    match.cat.comesAt = match.now + 0.2;
    if (shooed) match.visits = [{ starts: match.now - match.startedAt + 5, looks: true, lasts: 3 }];
    let was = match.cat.stage;
    const heard = listen(match, 'a', () => {
      const left = was !== null && match.cat.stage === null;
      was = match.cat.stage;
      return left;
    });
    const order = (['meow', 'shadow', 'paw', shooed ? 'yowl' : 'bored'] as const).map((cue) => heard.indexOf(cue));
    assert.ok(order.every((at, i) => at >= 0 && at > (order[i - 1] ?? -1)), heard.join());
    assert.ok(!heard.includes(shooed ? 'bored' : 'yowl'));
  }
});

test('only the one who’s batted hears themselves go', () => {
  for (const me of ['a', 'b']) {
    const match = started(['a', 'b']);
    const before = match.view(me);
    match.bat(match.find('a')!);
    const heard = cuesFor(before, match.view(me), [], me);
    assert.equal(heard.includes('batted'), me === 'a');
    assert.ok(!heard.includes('fall'));
  }
});
