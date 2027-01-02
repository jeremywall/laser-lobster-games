import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { DrawnMissile, DrawnPlane, State } from '@lobster/dogfight/client';
import { TRICK } from '@lobster/dogfight/flight';
import * as THREE from 'three';
import { BREEDS } from '../src/breeds.ts';
import { beepEvery, CLOSE, cuesFor, EARSHOT, engineOf, hear, Hearing, secondsOff } from '../src/hearing.ts';
import type { Cue, Ear } from '../src/hearing.ts';
import { createSounds, KINDS, MOST, MOST_OTHERS, sizeOf } from '../src/sounds.ts';
import { fakeAudio } from './fake-audio.ts';

const EAR: Ear = { at: [0, 50, 0], right: [-1, 0, 0] };
const white = new THREE.Color();

function plane(id: string, over: Partial<DrawnPlane['plane']> = {}): DrawnPlane {
  return {
    id, color: white, at: new THREE.Matrix4(),
    plane: {
      id, x: 0, y: 50, z: 0, yaw: 0, pitch: 0, bank: 0, turn: 0, speed: 42, boost: 100, boosting: false, trick: TRICK.none, age: 0, rest: 0, touch: 0, bumps: 0, hit: 0,
      seen: 0, health: 100, score: 0, out: 0, safe: 0, missiles: 2, reload: 0, lock: null, ...over,
    },
  };
}
const state = (over: Partial<State> = {}): State => ({ phase: 'play', at: 0, clock: 100, planes: [], missiles: [], news: [], winners: [], ...over });
const kinds = (cues: readonly Cue[]) => cues.map((c) => c.what);

test('close things are loud and far ones quiet, from the side they’re on', () => {
  const at = (x: number, z = 0) => hear(EAR, [x, 50, z]);
  assert.equal(at(-CLOSE / 2).loud, 1);
  let before = Infinity;
  for (let far = 0; far <= EARSHOT + 20; far += 10) {
    const { loud } = at(0, far);
    assert.ok(loud <= before && loud >= 0);
    before = loud;
  }
  assert.equal(at(0, EARSHOT).loud, 0);
  // Right is -x here.
  assert.ok(at(-60).side > 0.5 && at(60).side < -0.5 && at(0, 60).side === 0 && Math.abs(at(-60).side) < 1);
});

test('engines rise with speed and boost', () => {
  const at = (speed: number, boosting = false) => engineOf(plane('a', { speed, boosting }));
  assert.ok(at(27).pitch < at(42).pitch && at(42).pitch < at(72).pitch && at(72).pitch < at(72, true).pitch);
  assert.ok(at(42).loud < at(72, true).loud && at(27).wind < at(72).wind);
});

/** A duck behind you, heading your way. */
const duck = (far: number, lost = false): DrawnMissile => ({ key: 4, color: white, spot: [0, 50, -far], way: [0, 0, 1], age: 1, lost });
const sent = (on: string) => state({ missiles: [{ n: 4, by: 'b', on, lost: false, spot: [0, 50, 0], way: [0, 0, 1], speed: 95, age: 1 }] });

test('ducks after you quack, and the warning gets quicker as they get closer', () => {
  const count = (far: number, on = 'me') => {
    const h = new Hearing('me', () => 0);
    h.hear(sent(on));
    const cues: Cue[] = [];
    for (let t = 0; t < 3; t += 1 / 60) cues.push(...h.step({ planes: [plane('me'), plane('b', { z: -300 })], missiles: [duck(far)] }, 10 + t));
    return { beeps: cues.filter((c) => c.what === 'near').length, quacks: cues.filter((c) => c.what === 'quack').length };
  };
  const [far, close] = [count(150), count(25)];
  assert.ok(close.beeps > far.beeps * 2 && far.beeps >= 3, `${far.beeps} and ${close.beeps}`);
  assert.ok(far.quacks >= 3 && far.quacks <= 5);
  assert.deepEqual(count(25, 'c'), { beeps: 0, quacks: 0 });
  assert.ok(beepEvery(0) < beepEvery(1) && beepEvery(1) < beepEvery(2) && beepEvery(99) < 1);
  // 53 a second faster than you.
  assert.ok(Math.abs(secondsOff({ spot: [0, 50, -57], way: [0, 0, 1], speed: 95 }, plane('me')) - 1) < 0.01);
});

test('a duck squeaks once when it loses you, and goes quiet', () => {
  const h = new Hearing('me', () => 0);
  h.hear(sent('me'));
  const planes = [plane('me')];
  h.step({ planes, missiles: [duck(50)] }, 1);
  assert.deepEqual(kinds(h.step({ planes, missiles: [duck(50, true)] }, 1.02)), ['squeak']);
  for (let t = 1.04; t < 3; t += 0.02) assert.deepEqual(h.step({ planes, missiles: [duck(50, true)] }, t), []);
});

test('tricks, boosts, takedowns and locks are each heard once', () => {
  const h = new Hearing('me', () => 4);
  h.hear(state());
  let t = 1;
  const step = (mine: Parameters<typeof plane>[1], other: Parameters<typeof plane>[1] = {}) => h.step({ planes: [plane('me', mine), plane('b', other)], missiles: [] }, (t += 0.05));
  assert.deepEqual(step({}), []);
  assert.deepEqual(kinds(step({ trick: TRICK.left }, { trick: TRICK.loop })), ['roll', 'loop']);
  assert.deepEqual(step({ trick: TRICK.left }, { trick: TRICK.loop }), []);
  assert.deepEqual(kinds(step({ boosting: true })), ['boost']);
  // Two woofs, as high as a poodle's.
  const woofs = step({ boosting: true, score: 1 });
  assert.deepEqual(kinds(woofs), ['woof', 'woof']);
  assert.ok(woofs.every((c) => c.own && c.pitch! > 1.2) && woofs[1]!.wait! > woofs[0]!.wait!);
  const locking = [0.1, 0.3, 0.6, 0.8, 0.99, 1, 1].flatMap((full) => kinds(step({ score: 1, lock: { on: 'b', full } })));
  assert.deepEqual(locking, ['lock', 'lock', 'lock', 'locked']);
  // Somebody locking on to you.
  const caught = [0.1, 0.5, 1, 1].flatMap((full) => kinds(step({ score: 1 }, { lock: { on: 'me', full } })));
  assert.deepEqual(caught, ['spotted', 'caught']);
});

test('what happened while the page was away isn’t heard when it’s back', () => {
  const h = new Hearing('me', () => 0);
  h.hear(state());
  h.step({ planes: [plane('me'), plane('b')], missiles: [] }, 1);
  const back = h.step({ planes: [plane('me', { score: 3, boosting: true, lock: { on: 'b', full: 1 } }), plane('b', { score: 2, trick: TRICK.loop, lock: { on: 'me', full: 1 } })], missiles: [duck(50, true)] }, 60);
  assert.deepEqual(back, []);
});

test('the clock counts in, rings for the last 30 s, ticks the last 5 and whistles at the end', () => {
  const h = new Hearing('me', () => 0);
  const heard: string[] = [];
  const run = (phase: State['phase'], from: number) => { for (let t = Math.round(from * 20); t >= 0; t--) heard.push(...kinds(h.hear(state({ phase, clock: t / 20 })))); };
  run('ready', 4);
  run('play', 240);
  run('done', 8);
  assert.deepEqual(heard, ['count', 'count', 'count', 'go', 'last', ...Array(5).fill('tick'), 'over']);
});

test('your own bones landing are heard once', () => {
  const h = new Hearing('me', () => 0);
  h.hear(state());
  const news: State['news'] = [{ n: 1, what: 'hit', by: 'me', on: 'b', shot: 3 }, { n: 2, what: 'hit', by: 'b', on: 'me', shot: 4 }];
  assert.deepEqual(kinds(h.hear(state({ news }))), ['landed']);
  assert.deepEqual(h.hear(state({ news })), []);
});

test('everything the engine shows makes a sound, and yours are your own', () => {
  const [me, b] = [plane('me'), plane('b')];
  assert.deepEqual(kinds(cuesFor({ what: 'down', plane: b }, 'me')), ['confetti', 'parachute']);
  assert.deepEqual(kinds(cuesFor({ what: 'down', plane: me }, 'me')), ['confetti', 'parachute', 'mine-down']);
  assert.deepEqual(kinds(cuesFor({ what: 'hit', plane: me, spot: [0, 0, 0] }, 'me')), ['hurt']);
  assert.deepEqual(kinds(cuesFor({ what: 'hit', plane: b, spot: [0, 0, 0] }, 'me')), ['bonk']);
  assert.deepEqual(kinds(cuesFor({ what: 'pop', spot: [0, 0, 0], hit: true, color: white }, 'me')), ['splat']);
  assert.ok(cuesFor({ what: 'shot', plane: me }, 'me')[0]!.own && !cuesFor({ what: 'shot', plane: b }, 'me')[0]!.own);
  assert.equal(BREEDS.length, 6);
});

test('there’s a limit on sounds at once, with room kept for yours, and old ones are let go of', () => {
  const { audio, context, played, links } = fakeAudio();
  const sounds = createSounds(audio);
  const empty = links();
  const now = () => played.filter((p) => p.at <= context.currentTime && p.end > context.currentTime).length;
  let most = 0;
  for (let i = 0; i < 400; i++) {
    context.currentTime += 0.011;
    for (const what of KINDS) sounds.play({ what, at: [0, 50, 0], own: false }, EAR);
    most = Math.max(most, now());
  }
  assert.ok(most > MOST_OTHERS / 2 && most <= MOST_OTHERS, `${most} at once`);
  for (let i = 0; i < 400; i++) {
    context.currentTime += 0.011;
    for (const what of KINDS) sounds.play({ what, at: null, own: true }, EAR);
    most = Math.max(most, now());
  }
  assert.ok(most > MOST_OTHERS && most <= MOST, `${most} at once`);
  for (const p of played) p.over();
  // Each wave's own volume is let go of, and each sound's place.
  assert.ok(links() < empty + played.length * 3, `${links()} links`);
  context.currentTime += 10;
  assert.equal(sounds.playing, 0);
  assert.ok(played.every((p) => p.end < Infinity));
});

test('nothing plays in the background, or before the browser allows sound', () => {
  const { audio, context, played } = fakeAudio();
  const sounds = createSounds(audio);
  sounds.setHidden(true);
  sounds.play({ what: 'woof', at: null, own: true }, EAR);
  sounds.setHidden(false);
  context.state = 'suspended';
  sounds.play({ what: 'woof', at: null, own: true }, EAR);
  assert.equal(played.length, 0);
  context.state = 'running';
  // Too far off to hear.
  sounds.play({ what: 'bone', at: [0, 50, EARSHOT + 1], own: false }, EAR);
  assert.equal(played.length, 0);
  sounds.play({ what: 'woof', at: null, own: true }, EAR);
  assert.equal(played.length, sizeOf('woof').waves);
});

test('every sound is short, starts from nothing and fades away', () => {
  for (const what of KINDS) {
    const { audio, played, changes } = fakeAudio();
    createSounds(audio).play({ what, at: null, own: true }, EAR);
    const { waves, lasts } = sizeOf(what);
    assert.equal(played.length, waves, what);
    assert.ok(lasts < 2 && waves <= 8, `${what} is ${waves} waves for ${lasts} s`);
    // Each wave's volume starts at 0 and ends at next to nothing just as it stops.
    assert.equal(changes.filter((c) => c.call === 'setValueAtTime' && c.value === 0).length, waves, what);
    const ends = changes.filter((c) => c.call === 'exponentialRampToValueAtTime' && c.value < 0.001).map((c) => c.at);
    for (const p of played) assert.ok(ends.some((at) => Math.abs(at - p.end) < 1e-6), `${what} stops short`);
  }
});
