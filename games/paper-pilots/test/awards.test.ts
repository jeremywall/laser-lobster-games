import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newTally, pickAwards } from '../src/awards.ts';
import type { Tally } from '../src/awards.ts';
import { PAPERS } from '../src/papers.ts';
import { DT, plainMatch, put, racing, run } from './help.ts';

const plane = (id: string, tally: Partial<Tally> = {}) => ({ id, tally: { ...newTally(), ...tally } });

test('the main awards go to whoever did it most, and everybody gets something', () => {
  const awards = pickAwards([plane('a', { crumpled: 5, soggy: 1 }), plane('b', { crumpled: 2, soggy: 4, shredded: 1 }), plane('c', { ducts: 3, crumpled: 1 }), plane('d')]);
  const who = (what: string) => awards.find((a) => a.what === what)?.who;
  assert.deepEqual([who('crumpled'), who('soggy'), who('shredded')], ['a', 'b', 'b']);
  assert.equal(who('ducts'), 'c');
  assert.equal(who('spotless'), 'd');
  assert.equal(who('threw'), undefined, 'nobody hit anybody');
  assert.deepEqual(new Set(awards.map((a) => a.who)), new Set(['a', 'b', 'c', 'd']));
});

test('a tie goes to whoever has fewer', () => {
  const awards = pickAwards([plane('a', { crumpled: 3, soggy: 2 }), plane('b', { soggy: 2 })]);
  assert.deepEqual(awards.map((a) => [a.what, a.who]), [['crumpled', 'a'], ['soggy', 'b']]);
});

test('they are counted over the whole game and given out at the very end', () => {
  const match = racing(['a', 'b'], { races: 3 });
  const s = match.office.shredders[0]!;
  put(match, 'a', s.x, s.high + 1, s.z);
  run(match, DT);
  for (let race = 0; race < 3; race++) {
    run(match, 60, () => match.phase === 'race');
    assert.equal(match.view().awards, null);
    match.clock = DT;
    run(match, 1, () => match.phase !== 'race');
  }
  assert.equal(match.phase, 'over');
  const { awards } = match.view();
  assert.deepEqual(awards!.find((a) => a.what === 'shredded'), { what: 'shredded', who: 'a', num: 1 });
  match.leave('a');
  assert.ok(match.view().awards!.every((a) => a.who === 'b'));
});

test('six papers, picked before a race like a fold, and they change nothing but the look', () => {
  assert.equal(PAPERS.length, 6);
  const match = plainMatch(['a', 'b']);
  match.dress('a', 4);
  match.dress('b', 9);
  assert.deepEqual(match.view().planes.map((p) => p.paper), [4, 1]);
  match.choose('b', match.plane('a')!.fold);
  run(match, 60, () => match.phase === 'race');
  match.dress('a', 2);
  assert.equal(match.plane('a')!.paper, 4, 'not during a race');
  const [a, b] = [put(match, 'a', 0, 20, 60), put(match, 'b', 0, 20, 60)];
  b.gone = 0;
  run(match, DT);
  assert.equal(a.speed, b.speed);
});
