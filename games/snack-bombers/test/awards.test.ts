import assert from 'node:assert/strict';
import { test } from 'node:test';
import { newTally, pickAwards } from '../src/awards.ts';
import type { AwardKind, Tally } from '../src/awards.ts';
import { FRIES } from '../src/snacks.ts';
import { awardText } from '../src/words.ts';
import { noMore, playing, put, run } from './help.ts';

const gull = (id: string, tally: Partial<Tally> = {}) => ({ id, tally: { ...newTally(), ...tally } });
const given = (...gulls: ReturnType<typeof gull>[]) => pickAwards(gulls).map((a) => [a.what, a.who, a.num]);

test('most snacks stolen, best splat, most soaked and biggest thief', () => {
  assert.deepEqual(given(gull('a', { stolen: 9, splat: 1 }), gull('b', { stolen: 4, splat: 3, soaked: 1 }), gull('c', { soaked: 2, robbed: 1 })), [
    ['stolen', 'a', 9], ['splat', 'b', 3], ['soaked', 'c', 2], ['robbed', 'c', 1],
  ]);
});

test('nobody gets one for something nobody did', () => {
  assert.deepEqual(given(gull('a', { stolen: 2 }), gull('b', { stolen: 1, bitten: 1 })), [['stolen', 'a', 2], ['bitten', 'b', 1]]);
});

test('everybody gets something, even if it is only for behaving', () => {
  const awards = given(gull('a', { stolen: 9, splat: 3, soaked: 3, robbed: 3, tangled: 9 }), gull('b', { tangled: 2 }), gull('c', { tangled: 1, swatted: 1 }), gull('d'));
  assert.deepEqual(awards.slice(4), [['tangled', 'b', 2], ['swatted', 'c', 1], ['angel', 'd', 0]]);
});

test('a tie goes to whoever has fewer', () => {
  assert.deepEqual(given(gull('a', { stolen: 5, splat: 2 }), gull('b', { stolen: 1, splat: 2 })), [['stolen', 'a', 5], ['splat', 'b', 2]]);
});

test('every award has a name and a reason', () => {
  const kinds: AwardKind[] = [...(Object.keys(newTally()) as (keyof Tally)[]), 'angel'];
  const names = kinds.map((what) => awardText({ what, who: 'a', num: 2 }));
  assert.equal(new Set(names.map((n) => n.title)).size, kinds.length);
  assert.ok(names.every((n) => n.icon && n.why));
  assert.equal(awardText({ what: 'stolen', who: 'a', num: 1 }).why, '1 snack stolen');
  assert.equal(awardText({ what: 'soaked', who: 'a', num: 2 }).why, 'Soaked twice');
});

test('they come at the end of the game, for what really happened', () => {
  const match = playing(['a', 'b'], 3);
  noMore(match);
  const spot = match.snacks.find((s) => s.spot >= 0)!;
  match.snacks = [spot];
  const at = match.whereIs(spot);
  put(match, 'b', 60, 20, 50);
  put(match, 'a', at.x, 1, at.z);
  match.tick();
  assert.equal(match.gull('a')!.tally.stolen, 1);
  match.gull('a')!.held = FRIES;
  run(match, 200, () => match.phase === 'break');
  assert.equal(match.view().awards, null);
  run(match, 900, () => match.phase === 'over');
  const awards = match.view().awards!;
  assert.ok(awards.some((a) => a.what === 'stolen' && a.who === 'a'));
  assert.ok(awards.some((a) => a.who === 'b'));
});
