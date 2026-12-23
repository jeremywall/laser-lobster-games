import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clockCues, newsCue } from '../src/cues.ts';
import { Match } from '../src/match.ts';
import type { State } from '../src/shared.ts';
import { FRIES, ICE_CREAM, PIZZA } from '../src/snacks.ts';
import { bannerText, boardTitle, clockText, noteFor, pricesText, shoutFor } from '../src/words.ts';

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
  assert.equal(newsCue({ ...happened, what: 'steal', who: 'a', kind: FRIES }, 'a'), 'steal');
  assert.equal(newsCue({ ...happened, what: 'steal', who: 'b', kind: FRIES }, 'a'), 'stealFar');
  assert.equal(newsCue({ ...happened, what: 'home', who: 'a', kind: PIZZA }, 'a'), 'homeBig');
  assert.equal(newsCue({ ...happened, what: 'bump', who: 'b', whom: 'a', kind: -1 }, 'a'), 'ouch');
  assert.equal(newsCue({ ...happened, what: 'drop', who: 'b', kind: FRIES }, 'a'), null);
});
