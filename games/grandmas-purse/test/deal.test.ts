import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deal, rightCount, weirdCount } from '../src/deal.ts';
import type { Seat } from '../src/deal.ts';
import { alike, fits, ITEMS, KINDS, ORDINARY, TRAITS, WEIRD } from '../src/items.ts';
import type { Trait } from '../src/items.ts';
import { Match } from '../src/match.ts';
import { ROUND_CHOICES } from '../src/tuning.ts';
import { seeded } from './help.ts';

test('each item has three different traits, no two items share all three, and no trait gives an item away', () => {
  const sets = KINDS.map((k) => [...ITEMS[k].traits].sort().join());
  assert.equal(KINDS.length, 18);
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
          const { kinds, wanted, clues } = deal(seats, rounds - left + 1, rounds, random);
          assert.equal(new Set(clues).size, 3);
          assert.equal(kinds.size, players);
          assert.equal([...kinds.values()].filter((k) => WEIRD.includes(k)).length, weirdCount(rounds - left + 1, rounds, players));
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

test('it gets weirder: ordinary items first, more weird ones each round from partway through, and only weird ones in the last', () => {
  const mix = (rounds: number, players: number) => Array.from({ length: rounds }, (_, i) => weirdCount(i + 1, rounds, players));
  assert.deepEqual(mix(5, 8), [0, 0, 2, 5, 8]);
  assert.deepEqual(mix(8, 8), [0, 0, 0, 1, 3, 5, 6, 8]);
  assert.deepEqual(mix(5, 2), [0, 0, 1, 1, 2]);
  for (const rounds of ROUND_CHOICES) {
    for (let players = 2; players <= 8; players++) {
      const counts = mix(rounds, players);
      assert.deepEqual(counts, [...counts].sort((a, b) => a - b), 'never less weird than the round before');
      assert.deepEqual([counts[0], counts[1], counts.at(-1)], [0, 0, players]);
      // Some of each in between.
      for (const n of counts.slice(rounds === 5 ? 2 : 3, -1)) assert.ok(n >= 1 && n < players);
    }
  }
  assert.deepEqual([ORDINARY.length, WEIRD.length], [12, 6]);
});

test('in a whole game, the first rounds are all ordinary and the last is all weird', () => {
  for (const rounds of ROUND_CHOICES) {
    const match = new Match(['a', 'b', 'c', 'd', 'e'], { rounds, random: seeded(rounds) });
    const weird: number[] = [];
    while (!match.finished) {
      if (match.round > weird.length) weird.push(match.players.filter((p) => WEIRD.includes(p.kind)).length);
      match.tick();
    }
    assert.equal(weird.length, rounds);
    assert.deepEqual([weird[0], weird[1], weird.at(-1)], [0, 0, 5]);
  }
});

test('weird items are dealt fairly: each is wanted about as often, and shares a trait with at least two other weird ones', () => {
  for (const kind of WEIRD) assert.ok(WEIRD.filter((k) => k !== kind && alike(k, kind) > 0).length >= 2, kind);
  const times = new Map<string, number>();
  let [close, all] = [0, 0];
  for (let seed = 1; seed <= 1200; seed++) {
    const seats: Seat[] = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, fitted: 0, kind: WEIRD[(i + seed) % 6]! }));
    const { kinds, wanted } = deal(seats, 5, 5, seeded(seed));
    times.set(wanted, (times.get(wanted) ?? 0) + 1);
    for (const kind of kinds.values()) if (kind !== wanted) { all++; if (alike(kind, wanted) > 0) close++; }
  }
  for (const kind of WEIRD) assert.ok(times.get(kind)! > 140 && times.get(kind)! < 260, `${kind} was wanted ${times.get(kind)} times in 1200`);
  assert.ok(close / all > 0.75, `${close} of ${all} share a trait`);
});

test('the first clue matches at least as many players as the last', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const seats: Seat[] = Array.from({ length: 6 }, (_, i) => ({ id: `p${i}`, fitted: 0, kind: null }));
    const { kinds, clues } = deal(seats, 1, 5, seeded(seed));
    const matching = clues.map((c) => [...kinds.values()].filter((k) => fits(k, [c])).length);
    assert.deepEqual(matching, [...matching].sort((a, b) => b - a));
  }
});

test('most of those who don’t fit share a trait with what she wants, so they think it’s them for a while', () => {
  let [close, all] = [0, 0];
  for (let seed = 1; seed <= 200; seed++) {
    const seats: Seat[] = Array.from({ length: 4 }, (_, i) => ({ id: `p${i}`, fitted: 0, kind: null }));
    const { kinds, wanted } = deal(seats, 1, 5, seeded(seed));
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
    const { kinds, wanted } = deal(seats, 2, 5, seeded(seed));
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
