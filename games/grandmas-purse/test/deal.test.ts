import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deal, rightCount } from '../src/deal.ts';
import type { Seat } from '../src/deal.ts';
import { alike, fits, ITEMS, KINDS, TRAITS } from '../src/items.ts';
import type { Trait } from '../src/items.ts';
import { Match } from '../src/match.ts';
import { ROUND_CHOICES } from '../src/tuning.ts';
import { seeded } from './help.ts';

test('each item has three different traits, no two items share all three, and no trait gives an item away', () => {
  const sets = KINDS.map((k) => [...ITEMS[k].traits].sort().join());
  assert.equal(KINDS.length, 12);
  assert.equal(new Set(sets).size, KINDS.length);
  for (const k of KINDS) assert.equal(new Set(ITEMS[k].traits).size, 3);
  for (const t of Object.keys(TRAITS) as Trait[]) {
    assert.ok(KINDS.filter((k) => ITEMS[k].traits.includes(t)).length >= 2, `only one item is ${t}`);
  }
});

test('about a third of the players fit, and with two or three players exactly one does', () => {
  assert.deepEqual([2, 3, 4, 5, 6, 7, 8].map(rightCount), [1, 1, 1, 2, 2, 2, 3]);
});

test('for 2 to 8 players and every length of game, the right number fit each round and it evens out', () => {
  for (let players = 2; players <= 8; players++) {
    for (const rounds of ROUND_CHOICES) {
      for (let seed = 1; seed <= 150; seed++) {
        const random = seeded(seed * 100 + players);
        const seats: Seat[] = Array.from({ length: players }, (_, i) => ({ id: `p${i}`, fitted: 0, kind: null }));
        for (let left = rounds; left > 0; left--) {
          const { kinds, wanted, clues } = deal(seats, left, random);
          assert.equal(new Set(clues).size, 3);
          assert.equal(kinds.size, players);
          const right = seats.filter((s) => fits(kinds.get(s.id)!, clues));
          assert.equal(right.length, rightCount(players));
          for (const s of right) assert.equal(kinds.get(s.id), wanted);
          for (const s of seats) {
            assert.notEqual(kinds.get(s.id), s.kind, 'the same item twice running');
            s.kind = kinds.get(s.id)!;
            if (right.includes(s)) s.fitted++;
          }
        }
        const turns = seats.map((s) => s.fitted);
        assert.ok(Math.max(...turns) - Math.min(...turns) <= 1, `${players} players over ${rounds} rounds got ${turns}`);
      }
    }
  }
});

test('the first clue matches at least as many players as the last', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const seats: Seat[] = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, fitted: 0, kind: null }));
    const { kinds, clues } = deal(seats, 5, seeded(seed));
    const matching = clues.map((c) => [...kinds.values()].filter((k) => fits(k, [c])).length);
    assert.deepEqual(matching, [...matching].sort((a, b) => b - a));
  }
});

test('most of those who don’t fit share a trait with what she wants, so they think it’s them for a while', () => {
  let [close, all] = [0, 0];
  for (let seed = 1; seed <= 200; seed++) {
    const seats: Seat[] = Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, fitted: 0, kind: null }));
    const { kinds, wanted } = deal(seats, 5, seeded(seed));
    for (const kind of kinds.values()) {
      if (kind === wanted) continue;
      all++;
      if (alike(kind, wanted) > 0) close++;
    }
  }
  assert.ok(close / all > 0.75 && close / all < 0.97, `${close} of ${all}`);
});

test('who is next is not certain: with two players the same one can fit twice running', () => {
  let twice = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const seats: Seat[] = [{ id: 'a', fitted: 1, kind: 'mint' }, { id: 'b', fitted: 0, kind: 'coin' }];
    const { kinds, wanted } = deal(seats, 4, seeded(seed));
    if (kinds.get('a') === wanted) twice++;
  }
  assert.ok(twice > 10 && twice < 80, `${twice} in 200`);
});

test('a match still deals fairly after someone leaves', () => {
  const match = new Match(['a', 'b', 'c'], { random: seeded(4) });
  match.leave('b');
  for (let i = 0; i < 5000 && !match.finished; i++) {
    match.tick();
    if (match.phase === 'ready') assert.equal(match.players.filter((p) => match.isRight(p)).length, 1);
  }
  assert.ok(match.finished);
});
