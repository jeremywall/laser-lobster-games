import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOOSTS } from '../src/boxes.ts';
import { COURSES } from '../src/courses.ts';
import { cuesFor, driftCues } from '../src/cues.ts';
import { noHistory } from '../src/history.ts';
import type { State } from '../src/shared.ts';
import { DRIFT_BIG, DRIFT_SMALL } from '../src/tuning.ts';
import { awardLines, bannerText, changeLines, gotchaText, historyBook, ordinal, ouchText, PRIZES, winnerText } from '../src/words.ts';
import { course, racing } from './help.ts';

const { spots } = course;
const nameOf = (id: string) => ({ a: 'Anna', d: 'Dave' })[id] ?? 'Someone';
const state = (more: Partial<State> = {}): State => ({ ...racing(['a', 'd']).view('a'), ...more });

test('the storm says who did what', () => {
  const history = noHistory(course);
  history[spots.findIndex((p) => p.kind === 'sapling')] = 'd';
  const first = changeLines(course, 0, history, nameOf);
  assert.equal(first.length, spots.filter((p) => p.age === 0).length);
  assert.deepEqual(first[0], { icon: '✂️', who: 'Dave mowed the sapling', text: 'the shortcut stays open' });
  assert.ok(first.slice(1).every((l) => l.who.startsWith('Nobody mowed')));
  // Later on: the wider strips in one line, and what the nest and the weed are up to now.
  const later = changeLines(course, 1, history, nameOf);
  assert.equal(later.filter((l) => /wider/.test(l.text)).length, 1);
  assert.ok(later.some((l) => /dragon/.test(l.text)));
  for (const each of COURSES) for (let age = 0; age < 4; age++) assert.ok(changeLines(each, age, noHistory(each), nameOf).length <= 6, 'too much to read in 3 seconds');
});

test('the big words', () => {
  const s = state();
  const [mine] = s.mowers;
  assert.equal(bannerText({ ...s, phase: 'ready', clock: 3.6 }, mine, false), '3');
  assert.equal(bannerText({ ...s, clock: 20 }, mine, true), 'Wrong way!');
  assert.equal(bannerText({ ...s, clock: 20, lastChance: 11.2 }, mine, false), 'Hurry! 12');
  assert.equal(bannerText({ ...s, clock: 20 }, { ...mine!, finished: 90, place: 2 }, false), '2nd place!');
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st']);
});

test('who won, alone, clearly and tied', () => {
  const row = (id: string, total: number) => ({ id, total, sum: total, place: 1, cut: 0, forPlace: total, forGrass: 0 });
  assert.equal(winnerText(state({ results: [row('d', 14), row('a', 8)] }), 'a', nameOf), 'Dave wins!');
  assert.equal(winnerText(state({ results: [row('a', 14), row('d', 8)] }), 'a', nameOf), 'You win!');
  assert.equal(winnerText(state({ results: [row('d', 12), row('a', 12)] }), 'a', nameOf), 'You and Dave tie!');
  assert.equal(winnerText(state({ results: [row('a', 14)] }), 'a', nameOf), 'All mowed!');
});

test('with three races, each has its own winner, and the last one is about all of them', () => {
  const row = (id: string, total: number, sum: number) => ({ id, total, sum, place: 1, cut: 0, forPlace: total, forGrass: 0 });
  const results = [row('d', 5, 20), row('a', 10, 15)];
  assert.equal(winnerText(state({ race: 1, races: 3, results }), 'a', nameOf), 'You win race 2!');
  assert.equal(winnerText(state({ race: 2, races: 3, results }), 'a', nameOf), 'Dave wins!');
});

test('it says what hit you, and who you got', () => {
  for (const what of ['egg', 'lance', 'lasso', 'hose', 'clippings'] as const) {
    assert.match(ouchText(what, 'Dave'), /Dave/);
    assert.match(gotchaText(what, 'Dave'), /You .*Dave/);
  }
  for (const what of ['herd', 'dragon', 'chickens', 'vines'] as const) assert.doesNotMatch(ouchText(what, 'Someone'), /Someone/);
});

test('noises for what just happened to you', () => {
  const s = state();
  const [a, d] = s.mowers;
  const me = (more: object) => ({ ...s, mowers: [{ ...a!, ...more }, d!] });
  assert.deepEqual(cuesFor(s, s, 'a'), []);
  assert.deepEqual(cuesFor(s, me({ dunk: 2 }), 'a'), ['splash']);
  assert.deepEqual(cuesFor(s, me({ dunk: 2 }), 'd'), ['splashFar']);
  assert.deepEqual(cuesFor(s, me({ bumps: 1 }), 'a'), ['bump']);
  assert.deepEqual(cuesFor(s, { ...s, phase: 'storm' }, 'a'), ['storm']);
  const mowed = { ...s, spots: s.spots.map((_, i) => (i === 0 ? 'a' : null)) };
  assert.deepEqual(cuesFor(s, mowed, 'a'), ['snip']);
  assert.deepEqual(cuesFor(s, mowed, 'd'), []);
  assert.deepEqual(cuesFor(s, me({ held: 'egg' }), 'a'), ['grab']);
  assert.deepEqual(cuesFor(me({ held: 'egg' }), s, 'a'), ['egg']);
  for (const prize of BOOSTS) {
    assert.deepEqual(cuesFor(s, me({ boxes: 1, prize }), 'a'), ['pop', prize]);
    assert.deepEqual(cuesFor(s, me({ boxes: 1, prize }), 'd'), []);
  }
  assert.equal(new Set(BOOSTS.map((prize) => PRIZES[prize])).size, BOOSTS.length);
  assert.deepEqual(cuesFor(s, me({ spray: 1 }), 'a'), ['spray']);
  assert.deepEqual(cuesFor(s, me({ hits: 1, what: 'lance', by: 'd' }), 'a'), ['ouch']);
  assert.deepEqual(cuesFor(s, me({ hits: 1, what: 'lance', by: 'd' }), 'd'), ['gotcha']);
  const slide = (charge: number, drift = 1, boost = 0) => ({ drift, charge, boost });
  assert.deepEqual(driftCues(slide(DRIFT_SMALL - 0.1), slide(DRIFT_SMALL)), ['charged']);
  assert.deepEqual(driftCues(slide(DRIFT_BIG), slide(DRIFT_BIG + 0.1)), []);
  assert.deepEqual(driftCues(slide(DRIFT_BIG), slide(0, 0, 1)), ['boost']);
});

test('the history book has every spot, in its age, and who’s to blame', () => {
  for (const each of COURSES) {
    const history = noHistory(each);
    history[each.sapling] = 'd';
    const book = historyBook(each, history, nameOf);
    assert.deepEqual(book.map((c) => c.title), ['Dinosaurs', 'Castles', 'Wild West', 'Today']);
    assert.equal(book.flatMap((c) => c.lines).length, each.spots.length);
    const [first] = book[0]!.lines;
    assert.deepEqual([first!.icon, `${first!.who} mowed ${first!.spot}${first!.tale}`], ['✂️', `Dave mowed ${each.spots[0]!.name} and saved the shortcut`]);
    assert.ok(book.flatMap((c) => c.lines).slice(1).every((l) => l.who === 'Nobody' && l.icon !== '✂️' && l.tale));
    // By the end the weed wears a crown, and the nest is a chicken farm.
    assert.ok(book[0]!.lines.some((l) => l.icon === '👑') && book[0]!.lines.some((l) => l.icon === '🐔'));
  }
});

test('the awards say who got them and why', () => {
  const lines = awardLines([{ kind: 'history', ids: ['d'], n: 3 }, { kind: 'pond', ids: ['a', 'd'], n: 1 }], nameOf);
  assert.deepEqual(lines, [
    { icon: '📜', name: 'Ruined History', who: 'Dave', why: 'mowed 3 spots' },
    { icon: '🦆', name: 'Pond Inspector', who: 'Anna and Dave', why: 'fell in once' },
  ]);
});
