import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dealCars, Match } from '../src/match.ts';
import { HELD, KINDS } from '../src/shared.ts';
import { giveTitles, LAST_TITLE, newTally, TITLES } from '../src/titles.ts';
import type { Tally } from '../src/titles.ts';
import { DONE_SECONDS, STAGE_AFTER, TICK_MS } from '../src/tuning.ts';
import { GAS, playing, put, skipTo, ticks } from './help.ts';

const who = (id: string, tally: Partial<Tally>) => ({ id, tally: { ...newTally(), ...tally } });

test('a random car each: all six are used before any is used twice, and it changes from game to game', () => {
  const seen = new Set<string>();
  for (let seed = 0; seed < 200; seed++) {
    const cars = dealCars(8, seed);
    assert.equal(cars.length, 8);
    assert.equal(new Set(cars.slice(0, KINDS)).size, KINDS);
    assert.ok(cars.every((k) => Number.isInteger(k) && k >= 0 && k < KINDS));
    seen.add(String(cars[0]));
  }
  assert.equal(seen.size, KINDS);
  for (const seed of [2 ** 31 - 2, 2 ** 31 - 1]) assert.equal(new Set(dealCars(6, seed)).size, KINDS);
  // Everyone sees the same one, and keeps it all game.
  const m = new Match(['a', 'b'], () => 0, 7);
  assert.deepEqual(m.view().cars.map((c) => c.kind), dealCars(2, 7));
});

test('the one who did the most of something gets its title, and nobody shares one', () => {
  const given = giveTitles([
    who('flyer', { air: 40, far: 3000 }), who('rammer', { rams: 20, air: 12, far: 5000 }), who('loser', { own: 2, wrecked: 9, far: 4000 }), who('other', { air: 30, far: 4500 }),
  ]);
  const of = (id: string) => given.find((t) => t.id === id)!;
  assert.equal(of('flyer').title, 'Frequent Flyer');
  assert.equal(of('flyer').why, '40 s in the air');
  assert.equal(of('rammer').title, 'Human Battering Ram');
  assert.equal(of('loser').title, 'Own Worst Enemy');
  assert.equal(of('loser').why, 'wrecked themselves twice');
  assert.equal(new Set(given.map((t) => t.title)).size, 4);
});

test('everybody gets a title, even for doing nothing', () => {
  const given = giveTitles([who('a', {}), who('b', {}), who('c', { far: 2000 })]);
  assert.deepEqual(given.map((t) => t.title), [LAST_TITLE.title, LAST_TITLE.title, 'Sunday Driver']);
  for (const { counts, from, why } of TITLES) {
    assert.match(why(from), /\d|once|twice/, counts);
    assert.ok(why(from * 9.37 | 0).length < 32, `${counts} is short enough to read at a glance`);
  }
});

test('what everyone gets up to is counted, and the titles come when the fight is over', () => {
  const m = playing();
  const a = put(m.car('a')!, -4, 30, Math.PI / 2, 40);
  const b = put(m.car('b')!, 1, 30, Math.PI / 2);
  ticks(m, 0.3);
  assert.equal(a.tally.rams, 1);
  assert.equal(b.tally.rams, 0);
  // Far from any pads.
  put(a, 60, 60, 0);
  m.drive('a', 0, GAS.gas, HELD.turbo, 1);
  ticks(m, 1);
  assert.ok(a.tally.turbo > 0.8 && a.tally.far > 20, JSON.stringify(a.tally));
  m.hurt(a, 999, null);
  assert.deepEqual([a.tally.wrecked, a.tally.own], [1, 1]);
  const { far } = a.tally;
  ticks(m, 1);
  assert.equal(a.tally.far, far, 'nothing counts while it\'s wrecked');
  assert.deepEqual(m.view().titles, []);
  skipTo(m, TICK_MS / 1000);
  ticks(m, 0.05);
  assert.equal(m.phase, 'done');
  assert.deepEqual(m.view().titles.map((t) => t.id), ['a', 'b']);
  assert.equal(m.view().titles[0]!.title, 'Own Worst Enemy');
  m.leave('a');
  assert.deepEqual(m.view().titles.map((t) => t.id), ['b']);
  assert.ok(DONE_SECONDS - STAGE_AFTER >= 8, 'there\'s time to read them');
});
