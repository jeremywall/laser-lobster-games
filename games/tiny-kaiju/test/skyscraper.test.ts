import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Lot } from '../src/town.ts';
import { groundAt, lotsFor, strengthOf, underFall } from '../src/town.ts';
import { BUILDINGS, TALL } from '../src/tuning.ts';
import { build, dadComes, find, place, power, run, score, smash, started, until } from './help.ts';

const SKYSCRAPER: Partial<Lot> = { kind: 'skyscraper', w: 1.8, d: 2 };
const { points } = BUILDINGS.skyscraper;

test('it takes a lot of smashes, or several monsters', () => {
  const match = started(['a', 'b', 'c']);
  const [tower] = build(match, [SKYSCRAPER]);
  const need = strengthOf('skyscraper', match.tough);
  assert.ok(need > strengthOf('steeple', match.tough) * 3);
  for (const [i, id] of ['a', 'b', 'c'].entries()) place(match.find(id)!, [0, 1.7, -1.7][i]!, i ? 0 : 1.8, [Math.PI, -Math.PI / 2, Math.PI / 2][i]!);
  // All three at once get there three times as quickly.
  for (let hits = 0; hits < need - 3; hits += 3) {
    for (const id of ['a', 'b', 'c']) match.smash(id);
    run(match, 0.7);
  }
  assert.equal(tower!.fall, null);
  assert.equal(tower!.helpers.size, 3);
});

test('its points are shared by everyone who helped, and nobody else', () => {
  const match = started(['a', 'b', 'c', 'd', 'e']);
  const [tower] = build(match, [SKYSCRAPER]);
  match.hurt(tower!, 9, 'b', 0);
  match.hurt(tower!, 5, 'c', 0);
  match.hurt(tower!, 2, 'd', 0);
  match.hurt(tower!, 999, 'a', 0);
  assert.deepEqual(['a', 'b', 'c', 'd', 'e'].map((id) => score(match, id)), [16, 3, 3, 2, 0]);
  assert.equal(match.players.reduce((sum, p) => sum + p.score, 0), points);
});

test('it falls slowly the way it was hit, right across part of the town, to the credit of whoever felled it', () => {
  const match = started(['a', 'b']);
  match.round = 3;
  match.town = lotsFor(3).map((lot) => ({ lot, floors: Array.from({ length: lot.floors }, (_, was) => ({ was, hurt: 0 })), fall: null, rev: 0, helpers: new Map(), by: null }));
  const tower = find(match, 'skyscraper');
  place(match.find('a')!, -8, 8);
  place(match.find('b')!, 8, 8);
  const under = underFall(match.town, tower, Math.PI / 2).map((i) => match.town[i]!);
  assert.ok(under.length >= 4, `only ${under.length} in the way`);
  match.hurt(tower, 999, 'a', Math.PI / 2);
  assert.equal(tower.fall?.left, TALL.skyscraper.seconds);
  run(match, TALL.skyscraper.seconds - 0.1);
  assert.ok(under.every((b) => b.floors.length === b.lot.floors), 'it landed early');
  assert.equal(score(match, 'a'), points);
  until(match, () => !tower.fall);
  assert.ok(under.every((b) => b.floors.length === 0), `${under.filter((b) => b.floors.length > 0).map((b) => b.lot.kind)} still up`);
  assert.equal(score(match, 'a'), points + under.reduce((sum, b) => sum + BUILDINGS[b.lot.kind].points, 0));
  assert.equal(score(match, 'b'), 0);
  assert.equal(groundAt(match.town, 0, 0), 0);
});

test('whatever it lands on goes down however many are playing, and everyone under it is knocked over', () => {
  const match = started(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']);
  const [tower, office] = build(match, [SKYSCRAPER, { kind: 'office', floors: 5, x: 6, w: 1.4, d: 1.35 }]);
  match.players.forEach((p, i) => place(p, -8, -7 + i * 1.8));
  // One in the middle, one just at its edge, and one beside it.
  for (const [i, z] of [0, 1.4, 2.6].entries()) place(match.players[i + 1]!, 3, z);
  match.hurt(tower!, 999, 'a', Math.PI / 2);
  until(match, () => !tower!.fall);
  assert.equal(office!.floors.length, 0);
  assert.deepEqual(match.players.slice(0, 5).map((p) => p.knocks), [0, 1, 1, 0, 0]);
});

test('another tall one falling on it only gets it part of the way, and so does a gust', () => {
  const match = started(['a', 'b']);
  const [tower, skyscraper] = build(match, [{ kind: 'tower', x: -3, w: 1.2, d: 1.2 }, SKYSCRAPER]);
  match.hurt(tower!, 99, 'a', Math.PI / 2);
  until(match, () => !tower!.fall);
  assert.equal(skyscraper!.floors[0]!.hurt, TALL.tower.hits);
  place(match.find('b')!, 0, 3, Math.PI);
  power(match, 'b', 'moth');
  run(match, 0.6);
  const need = strengthOf('skyscraper', match.tough);
  assert.equal(skyscraper!.floors[0]!.hurt, TALL.tower.hits + Math.ceil(need * TALL.skyscraper.gust));
  smash(match, 'b');
  assert.equal(skyscraper!.fall, null);
});

test('it still lands if Dad’s looking, but doesn’t knock anybody over', () => {
  const match = started(['a', 'b']);
  const [tower, house] = build(match, [SKYSCRAPER, { x: 5 }, { x: -8, z: -7 }]);
  const b = match.find('b')!;
  place(match.find('a')!, 0, 5);
  place(b, 3, 0);
  dadComes(match);
  until(match, () => (match.dad()?.left ?? 9) < 1);
  match.hurt(tower!, 999, 'a', Math.PI / 2);
  until(match, () => !tower!.fall);
  assert.equal(match.dad()?.stage, 'look');
  assert.equal(house!.floors.length, 0);
  assert.equal(b.knocks, 0);
});
