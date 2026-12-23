import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clockCues, newsCue, noteFor } from '../src/cues.ts';
import { FOLDS } from '../src/folds.ts';
import type { Happening, PlaneView, Result, State } from '../src/shared.ts';
import { BAND, CLIP, STICKY } from '../src/supplies.ts';
import { alertText, awardText, bannerText, boardTitle, clockText, helpText, placeText, resultText, routeText, surpriseText, throwText, timeText, troubles, warningText } from '../src/words.ts';
import { newTally } from '../src/awards.ts';
import type { AwardKind } from '../src/awards.ts';
import { SURPRISES } from '../src/surprise.ts';
import { SURPRISE_WARNS } from '../src/tuning.ts';
import { HOME, PLAIN } from './help.ts';

const plane = (id: string, more: Partial<PlaneView> = {}): PlaneView =>
  ({ id, fold: 0, paper: 0, x: 0, y: 10, z: 0, yaw: 0, pitch: 0, speed: 14, vy: 0, wx: 0, wy: 0, wz: 0, stalled: false, flung: 0, crumple: 0, soggy: 0, heavy: 0, stuck: 0, safe: 0, holds: null, gone: 0, cp: 0, far: 0, place: 0, out: null, total: 0, seen: 0, ...more });
const state = (more: Partial<State> = {}): State =>
  ({ phase: 'race', at: 0, race: 0, races: 3, order: PLAIN, surprises: [], clock: 120, time: 30, last: false, planes: [plane('me'), plane('b')], flips: [0, 0, 0, 0, 0], shots: [], news: [], results: null, awards: null, ...more });
const result = (id: string, place: number, total: number, out: number | null = null, share = 0.5): Result => ({ id, place, total, races: [total], out, share });
const where = { office: HOME, surprises: SURPRISES.map((kind, i) => ({ kind, section: i + 1, at: 10 })) };
const nameOf = (id: string) => id.toUpperCase();

test('the countdown, the throw, and the last five seconds', () => {
  assert.equal(bannerText(state({ phase: 'ready', clock: 2.4 }), undefined), '3');
  assert.equal(bannerText(state({ time: 0.5 }), undefined), 'Fly!');
  assert.equal(bannerText(state(), undefined), '');
  assert.equal(bannerText(state({ last: true, clock: 4.2 }), undefined), '5');
  assert.equal(bannerText(state({ last: true, clock: 12, time: 73 }), plane('me', { out: 71, place: 1 })), 'Out in 2nd!');
  assert.equal(bannerText(state({ last: true, clock: 9, time: 76 }), plane('me', { out: 71, place: 1 })), '');
  assert.equal(bannerText(state({ phase: 'break' }), undefined), '');
});

test('the clock counts up, and then down once somebody is out', () => {
  assert.equal(clockText(state({ time: 71.26 })), '1:11');
  assert.equal(clockText(state({ last: true, clock: 8.2 })), '0:09');
  assert.equal(clockText(state({ phase: 'pick' })), '0:00');
  assert.equal(timeText(71.26), '1:11.2');
  assert.equal(timeText(59.99), '0:59.9');
  assert.deepEqual([0, 1, 2, 3, 7].map(placeText), ['1st', '2nd', '3rd', '4th', '8th']);
});

test('a stall says what to do about it', () => {
  assert.equal(warningText({ stalled: true }), 'Stalling! Nose down');
  assert.equal(warningText({ stalled: false }), '');
  assert.match(warningText({ stalled: false }, true), /Wrong way/);
  assert.match(warningText({ stalled: true }, true), /Stalling/);
});

test('the help matches what you are playing with, and which way up it is', () => {
  assert.match(helpText('keys', false), /W for nose up · S for nose down/);
  assert.match(helpText('keys', true), /S for nose up · W for nose down/);
  assert.match(helpText('touch', true), /down for nose up/);
  assert.match(helpText('pad', false), /up for nose up/);
});

test('the scores say who won', () => {
  const results = [result('b', 0, 10, 65), result('me', 1, 7)];
  assert.equal(boardTitle(state({ phase: 'break', results }), 'me', nameOf), 'Race 1: B got out first!');
  assert.equal(boardTitle(state({ phase: 'break', results: [result('me', 0, 10)] }), 'me', nameOf), 'Race 1: You got the furthest!');
  assert.match(boardTitle(state({ phase: 'over', results }), 'me', nameOf), /^✈️ B wins!/);
  assert.match(boardTitle(state({ phase: 'over', results }), 'b', nameOf), /You win!/);
  assert.match(boardTitle(state({ phase: 'over', results: [result('b', 0, 10), result('me', 1, 10)] }), 'me', nameOf), /B and You tie/);
  assert.equal(resultText(results[0]!), '1:05.0');
  assert.equal(resultText(results[1]!), '50% there');
});

test('what you hear', () => {
  assert.deepEqual(clockCues(state({ phase: 'pick', clock: 0.05 }), state({ phase: 'ready', clock: 3 }), 'me'), ['tick']);
  assert.deepEqual(clockCues(state({ phase: 'ready', clock: 0.05 }), state({ clock: 180 }), 'me'), ['go']);
  assert.deepEqual(clockCues(state(), state({ last: true, clock: 20 }), 'me'), ['hurry']);
  assert.deepEqual(clockCues(state({ last: true, clock: 4.01 }), state({ last: true, clock: 3.96 }), 'me'), ['tick']);
  assert.deepEqual(clockCues(state(), state({ clock: 119.95, planes: [plane('me', { cp: 1 })] }), 'me'), ['checkpoint']);
  assert.deepEqual(clockCues(state({ last: true, clock: 0.05 }), state({ phase: 'over', clock: 15, results: [result('me', 0, 10)] }), 'me'), ['win']);
  assert.equal(newsCue({ n: 1, at: 0, what: 'shred', who: 'b' }, 'me', where), 'shredFar');
  assert.equal(newsCue({ n: 1, at: 0, what: 'print', who: 'b' }, 'me', where), null);
});

test('notes about what happened', () => {
  assert.match(noteFor({ n: 1, at: 0, what: 'out', who: 'b', num: 0 }, 'me', nameOf, where)!, /B is out of the window! 20 seconds left/);
  assert.match(noteFor({ n: 1, at: 0, what: 'crash', who: 'me' }, 'me', nameOf, where)!, /Printing you again/);
  assert.equal(noteFor({ n: 1, at: 0, what: 'crash', who: 'b' }, 'me', nameOf, where), null);
});

test('what has been done to you is on the screen', () => {
  assert.deepEqual(troubles(plane('me')), []);
  assert.deepEqual(troubles(plane('me', { crumple: 2, soggy: 3.2, heavy: 0.4 })), ['📄 Crumpled ●●○', '💧 Soggy 4', '📎 Nose-heavy 1']);
  assert.match(throwText('keys'), /Space/);
  assert.match(throwText('pad'), /✕/);
  assert.match(throwText('touch'), /Throw button/);
});

test('supplies, switches and coffee say what happened, to whoever it happened to', () => {
  const news = (what: Happening['what'], more: Partial<Happening> = {}): Happening => ({ n: 1, at: 0, what, who: 'me', ...more });
  const say = (h: Happening) => noteFor(h, 'me', nameOf, where);
  assert.match(say(news('hit', { num: STICKY, by: 'b' }))!, /B stuck a note on you/);
  assert.match(say(news('hit', { num: BAND, by: 'b' }))!, /B pinged you/);
  assert.match(say(news('hit', { num: CLIP, by: 'b' }))!, /B clipped your nose/);
  assert.match(say(news('hit', { who: 'b', num: BAND, by: 'me' }))!, /Got B/);
  assert.equal(say(news('hit', { who: 'b', num: BAND, by: 'c' })), null);
  assert.match(say(news('find', { num: CLIP }))!, /Paper clip/);
  HOME.switches.forEach((s, i) => {
    assert.match(say(news('switch', { num: i }))!, s.fan.off ? /Fan on/ : /Fan off/);
    assert.equal(newsCue(news('switch', { num: i }), 'me', where), s.fan.off ? 'switchOn' : 'switchOff');
  });
  for (const what of ['crumple', 'tape', 'splash', 'dry', 'sheet', 'empty', 'nobody'] as const) {
    assert.ok(say(news(what, { num: 1 })), what);
    assert.equal(newsCue(news(what), 'me', where), what);
    assert.equal(say(news(what, { who: 'b', num: 1 })), null);
    assert.equal(newsCue(news(what, { who: 'b' }), 'me', where), null);
  }
});

test('four folds, each with stars that match how it flies', () => {
  assert.deepEqual(FOLDS.map((f) => f.name), ['Dart', 'Glider', 'Stunt', 'Crumpled Ball']);
  const best = (key: 'speed' | 'turning' | 'floating') => FOLDS.reduce((a, b) => (b[key] > a[key] ? b : a)).id;
  assert.deepEqual([best('speed'), best('floating'), best('turning')], ['dart', 'glider', 'stunt']);
});

test('every surprise has a warning that says where, and stays on the screen while it lasts', () => {
  where.surprises.forEach((s, i) => {
    const place = ['the cubicles', 'the break room', 'the copy room', 'the boss’s office'][i]!;
    assert.ok(surpriseText(s, HOME).includes(place));
    assert.equal(noteFor({ n: 1, at: 0, what: 'surprise', who: '', num: i }, 'me', nameOf, where), surpriseText(s, HOME));
    assert.equal(newsCue({ n: 1, at: 0, what: 'surprise', who: '', num: i }, 'me', where), s.kind);
    assert.equal(alertText([s], 9, HOME), '');
    assert.ok(alertText([s], 11, HOME).includes(`Watch out: ${place}`));
    assert.ok(alertText([s], 11 + SURPRISE_WARNS, HOME).includes(place) && !alertText([s], 11 + SURPRISE_WARNS, HOME).includes('Watch out'));
    assert.equal(alertText([s], 60, HOME), '');
  });
  assert.match(noteFor({ n: 1, at: 0, what: 'bat', who: 'me' }, 'me', nameOf, where)!, /cat/);
  assert.match(noteFor({ n: 1, at: 0, what: 'vacuum', who: 'b' }, 'me', nameOf, where)!, /vacuum got B/);
  assert.match(noteFor({ n: 1, at: 0, what: 'putt', who: 'me' }, 'me', nameOf, where)!, /putter/);
});

test('the way through is spelled out, and every award has something to say', () => {
  assert.equal(routeText([4, 0, 1, 2, 3]), '💾 Server room → 🗄️ Cubicles → ☕ Break room → 🖨️ Copy room → ⛳ Boss’s office → 🪟 Window');
  const kinds = [...Object.keys(newTally()), 'spotless'] as AwardKind[];
  const said = kinds.map((what) => awardText({ what, who: 'me', num: 1 }));
  assert.equal(new Set(said.map((s) => s.title)).size, kinds.length);
  for (const { title, says } of said) assert.ok(title.length > 4 && says.length > 4 && !/\b1 \w+s\b/.test(says), says);
});
