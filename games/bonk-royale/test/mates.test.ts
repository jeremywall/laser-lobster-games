import assert from 'node:assert/strict';
import { test } from 'node:test';
import { IncomingFire } from '../src/incoming.ts';
import { isOnScreen, listNames, matesOf, mateStatus, resultText, teamsText } from '../src/mates.ts';
import { Match } from '../src/match.ts';
import type { State } from '../src/shared.ts';
import type { TeamMode } from '../src/teams.ts';

const NAMES: Record<string, string> = { a: 'Ann', b: 'Bob', c: 'Cat', d: 'Dan' };
const nameFor = (me: string) => (id: string) => (id === me ? 'You' : NAMES[id]!);

/** A state with these teams, in the fight. */
function state(teams: Record<string, number>, mode: TeamMode = 'pairs'): State {
  const match = new Match(Object.keys(teams), Math.random, {}, 'limited', mode, mode === 'bots' ? ['d'] : []);
  for (const p of match.players) p.team = teams[p.id]!;
  match.useMap('city', 1);
  while (match.phase !== 'play') match.tick();
  return match.view();
}
const at = (s: State, id: string) => s.players.find((p) => p.id === id)!;

test('names are listed the way you\'d say them', () => {
  assert.equal(listNames(['Ann']), 'Ann');
  assert.equal(listNames(['Ann', 'Bob']), 'Ann and Bob');
  assert.equal(listNames(['Ann', 'Bob', 'Cat']), 'Ann, Bob and Cat');
});

test('it says who you\'re with, or why there are no teams', () => {
  const s = state({ a: 0, b: 0, c: 1, d: 1 });
  assert.deepEqual(matesOf(s.players, 'a').map((p) => p.id), ['b']);
  assert.match(teamsText(s, 'a', nameFor('a'))!, /You're on Team Coral with Bob!/);
  assert.match(teamsText(s, 'c', nameFor('c'))!, /Team Bubble with Dan!/);
  assert.match(teamsText(state({ a: 0, b: 0, c: 1 }), 'c', nameFor('c'))!, /all on your own/);
  assert.match(teamsText({ ...s, teams: { mode: 'bots', off: true } }, 'a', nameFor('a'))!, /needs a bot/);
  assert.equal(teamsText({ ...s, teams: null }, 'a', nameFor('a')), null);
});

test('the end screen names the winning team and everyone on it, you first', () => {
  const s = state({ a: 0, b: 0, c: 1, d: 1 });
  Object.assign(at(s, 'a'), { place: 1 });
  Object.assign(at(s, 'b'), { place: 1, kills: 2, alive: false, ghost: true });
  Object.assign(at(s, 'c'), { place: 2, kills: 1 });
  Object.assign(at(s, 'd'), { place: 2 });
  const [main, sub] = resultText(s, 'b', nameFor('b'));
  assert.match(main, /Team Coral wins! 🏆/);
  assert.match(sub, /^You and Ann · You won with 2 knockouts!/);
  const [lost, how] = resultText(s, 'c', nameFor('c'));
  assert.ok(lost.endsWith('Team Coral wins!'));
  assert.match(how, /^Ann and Bob · Your team came #2. You had 1 knockout\./);
  for (const p of s.players) p.place = 1;
  assert.match(resultText(s, 'a', nameFor('a'))[0], /^Tie! .*Team Coral & .*Team Bubble/);
  const bots = state({ a: 0, b: 0, c: 0, d: 1 }, 'bots');
  at(bots, 'd').place = 1;
  assert.match(resultText(bots, 'a', nameFor('a'))[0], /Team Robot wins!/);
});

test('the list says what each teammate is up to', () => {
  const p = { ...at(state({ a: 0, b: 0, c: 1 }), 'a'), gliding: false, riding: false };
  assert.deepEqual(mateStatus(p), { icon: '', text: '' });
  assert.equal(mateStatus({ ...p, gliding: true }).icon, '🪂');
  assert.equal(mateStatus({ ...p, gliding: true, riding: true }).icon, '🐦');
  assert.deepEqual(mateStatus({ ...p, alive: false, down: 11.2 }), { icon: '💫', text: '12s' });
  assert.equal(mateStatus({ ...p, alive: false, down: 11.2, helper: 'b' }).icon, '🤝');
  assert.equal(mateStatus({ ...p, alive: false }).icon, '👻');
});

test('someone behind you, or off the edge, gets an arrow rather than a sign over their head', () => {
  assert.ok(isOnScreen({ x: 0.5, y: 0.4, front: true }));
  assert.ok(!isOnScreen({ x: 0.5, y: 0.4, front: false }));
  assert.ok(!isOnScreen({ x: 1.2, y: 0.4, front: true }));
});

test('a teammate\'s gunfire close by is no danger, so no marker points at it', () => {
  const before = state({ a: 0, b: 0, c: 1, d: 1 });
  const from = (by: string): State => {
    const { x, y, z } = at(before, 'a');
    return { ...before, shots: [[by, 1, x + 5, y, z, x + 9, y, z]] };
  };
  for (const [by, marks] of [['b', 0], ['c', 1]] as const) {
    const fire = new IncomingFire();
    fire.note(before, from(by), 'a', 1);
    assert.equal(fire.live(1).length, marks, by);
  }
});
