import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clockCues, newsCues } from '../src/cues.ts';
import { Match } from '../src/match.ts';
import type { State } from '../src/shared.ts';
import { FRIES, ICE_CREAM, PIZZA, SNACKS, SODA } from '../src/snacks.ts';
import { bannerText, boardTitle, clockText, noteFor, pricesText, shoutFor, splatShout } from '../src/words.ts';

const state = (more: Partial<State> = {}): State => ({ ...new Match(['a', 'b', 'c'], 3).view(), ...more });
const nameOf = (id: string) => ({ a: 'Ann', b: 'Bo', c: 'Cy' })[id] ?? '?';
const happened = { n: 1, at: 0 };

test('the countdown, the clock and the last seconds', () => {
  assert.equal(bannerText(state({ phase: 'ready', clock: 2.4 }), 0), '3');
  assert.equal(bannerText(state({ phase: 'play', clock: 89.5 }), 0.5), 'Swoop!');
  assert.equal(bannerText(state({ phase: 'play', clock: 50 }), 40), '');
  assert.equal(bannerText(state({ phase: 'play', clock: 14 }), 76), 'Double points!');
  assert.equal(bannerText(state({ phase: 'play', clock: 1.2 }), 88.8), '2');
  assert.equal(clockText(state({ phase: 'play', clock: 89.2 })), '1:30');
  assert.equal(clockText(state({ phase: 'play', clock: 8.2 })), '0:09');
});

test('notes are only about you', () => {
  const note = (h: Parameters<typeof noteFor>[0]) => noteFor(h, 'a', nameOf);
  assert.match(note({ ...happened, what: 'steal', who: 'a', kind: FRIES, num: 1 })!, /You’ve got fries! Take them home/);
  assert.match(note({ ...happened, what: 'catch', who: 'a', kind: ICE_CREAM })!, /got an ice cream! Take it home/);
  assert.match(note({ ...happened, what: 'home', who: 'a', kind: FRIES, num: 1 })!, /1 point!/);
  assert.match(note({ ...happened, what: 'home', who: 'a', kind: PIZZA, num: 10 })!, /10 points!/);
  assert.match(note({ ...happened, what: 'bump', who: 'b', whom: 'a', kind: PIZZA })!, /Bo bumped you! There goes your pizza!/);
  assert.match(note({ ...happened, what: 'bump', who: 'a', whom: 'b', kind: -1 })!, /You bumped Bo!$/);
  for (const what of ['steal', 'catch', 'home', 'drop'] as const) assert.equal(note({ ...happened, what, who: 'b', kind: FRIES, num: 1 }), null);
  assert.equal(note({ ...happened, what: 'bump', who: 'b', whom: 'c', kind: FRIES }), null);
});

test('notes about bombs, robbers and whoever fights back', () => {
  const note = (h: Omit<Parameters<typeof noteFor>[0], 'n' | 'at'>) => noteFor({ ...happened, ...h }, 'a', nameOf);
  assert.match(note({ what: 'splat', who: 'a', kind: SODA, num: 1 })!, /Splat! 1 point!/);
  assert.match(note({ what: 'splat', who: 'a', kind: SODA, num: 3 })!, /3 in one go! 3 points!/);
  assert.equal(note({ what: 'splat', who: 'a', kind: SODA, num: 0 }), null);
  assert.match(note({ what: 'bonk', who: 'a', whom: 'b', bomb: ICE_CREAM, kind: PIZZA })!, /You got Bo with an ice cream! Grab the pizza!/);
  assert.match(note({ what: 'bonk', who: 'b', whom: 'a', bomb: FRIES, kind: FRIES })!, /Bo got you with fries! There go your fries!/);
  assert.match(note({ what: 'rob', who: 'b', whom: 'a', kind: -1 })!, /Bo is robbing your nest!/);
  assert.match(note({ what: 'robbed', who: 'b', whom: 'a', kind: PIZZA, num: 5 })!, /Bo took your pizza! You lose 5 points/);
  assert.match(note({ what: 'robbed', who: 'a', whom: 'b', kind: PIZZA, num: 5 })!, /You took Bo’s pizza! Get it home/);
  assert.match(note({ what: 'saved', who: 'b', whom: 'a', kind: -1 })!, /safe/);
  assert.match(note({ what: 'aim', who: '', whom: 'a', kind: -1 })!, /Turn!/);
  assert.match(note({ what: 'soak', who: '', whom: 'a', kind: -1 })!, /can’t flap/);
  assert.match(note({ what: 'bite', who: '', whom: 'a', kind: SODA })!, /dog made you drop your soda/);
  assert.match(note({ what: 'swat', who: '', whom: 'a', kind: PIZZA })!, /Granny swatted you! There goes your pizza!/);
  for (const what of ['aim', 'soak', 'bite', 'swat', 'squirt', 'woof', 'swing'] as const) assert.equal(note({ what, who: '', whom: 'b', kind: -1 }), null);
  for (const kind of SNACKS.keys()) assert.ok(new Set([0, 1, 2].map((who) => splatShout({ ...happened, what: 'splat', who: 'a', kind }, who))).size === 3);
});

test('people shout different things, and the prices are all there', () => {
  assert.ok(new Set(Array.from({ length: 6 }, (_, n) => shoutFor({ ...happened, n, what: 'steal', who: 'a', kind: PIZZA }))).size >= 5);
  assert.equal(pricesText().match(/\d/g)!.join(''), '122245');
});

test('the scores say who is in front, who won, and who tied', () => {
  const after = (phase: State['phase'], ...totals: number[]) => {
    const s = state({ phase });
    s.gulls.forEach((g, i) => { g.total = totals[i]!; });
    return (me: string) => boardTitle(s, me, nameOf);
  };
  assert.equal(after('break', 9, 3, 1)('a'), 'Round 1: You are in front!');
  assert.equal(after('break', 9, 3, 1)('b'), 'Round 1: Ann is in front!');
  assert.equal(after('break', 9, 9, 1)('b'), 'Round 1: Ann and You are level!');
  assert.match(after('over', 9, 3, 1)('a'), /You win!/);
  assert.match(after('over', 9, 3, 1)('c'), /Ann wins!/);
  assert.match(after('over', 9, 9, 9)('c'), /Ann, Bo and You tie!/);
  assert.match(after('over', 0, 0, 0)('c'), /Nobody/);
});

test('noises for the clock, once each', () => {
  const cues = (before: Partial<State>, after: Partial<State>) => clockCues(state(before), state(after), 'a');
  assert.deepEqual(cues({ phase: 'pick', clock: 0.05 }, { phase: 'ready', clock: 3 }), ['tick']);
  assert.deepEqual(cues({ phase: 'ready', clock: 2.05 }, { phase: 'ready', clock: 2 }), ['tick']);
  assert.deepEqual(cues({ phase: 'ready', clock: 1.95 }, { phase: 'ready', clock: 1.9 }), []);
  assert.deepEqual(cues({ phase: 'ready', clock: 0 }, { phase: 'play', clock: 90 }), ['go']);
  assert.deepEqual(cues({ phase: 'play', clock: 15.05 }, { phase: 'play', clock: 15 }), ['rush']);
  assert.deepEqual(cues({ phase: 'play', clock: 14 }, { phase: 'play', clock: 13.95 }), []);
  assert.deepEqual(cues({ phase: 'play', clock: 0.05 }, { phase: 'break', clock: 9 }), ['whistle']);
  assert.deepEqual(cues({ phase: 'play', clock: 0.05 }, { phase: 'over', clock: 15 }), ['lose']);
});

test('what happens to you is louder than what happens to other people', () => {
  const cues = (h: Omit<Parameters<typeof newsCues>[0], 'n' | 'at'>, near = false) => newsCues({ ...happened, ...h }, 'a', near);
  assert.deepEqual(cues({ what: 'steal', who: 'a', kind: FRIES }), ['steal']);
  assert.deepEqual(cues({ what: 'steal', who: 'b', kind: FRIES }), ['stealFar']);
  assert.deepEqual(cues({ what: 'home', who: 'a', kind: PIZZA }), ['homeBig']);
  assert.deepEqual(cues({ what: 'bump', who: 'b', whom: 'a', kind: -1 }), ['ouch']);
  assert.deepEqual(cues({ what: 'drop', who: 'b', kind: FRIES }), []);
  assert.deepEqual(cues({ what: 'splat', who: 'a', kind: SODA, num: 1 }), ['splat-soda', 'point']);
  assert.deepEqual(cues({ what: 'splat', who: 'b', kind: SODA, num: 1 }), ['splatFar']);
  assert.deepEqual(cues({ what: 'rob', who: 'b', whom: 'a', kind: -1 }), ['alarm']);
  assert.deepEqual(cues({ what: 'aim', who: '', whom: 'a', kind: -1 }), ['glint']);
  assert.deepEqual(cues({ what: 'aim', who: '', whom: 'b', kind: -1 }, true), []);
  assert.deepEqual(cues({ what: 'woof', who: '', kind: -1 }, true), ['woof']);
  assert.deepEqual(cues({ what: 'woof', who: '', kind: -1 }), []);
});
