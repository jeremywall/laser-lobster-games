import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLUES, MATCHING, ODD_CLUES } from '../src/clues.ts';
import { assignParts, dealRound, themeOrder } from '../src/deal.ts';
import type { Assignment } from '../src/deal.ts';
import { fits, getItem, ITEMS, itemsAgainst, itemsFor, THEMES } from '../src/items.ts';
import { FEET, kindOf, PARTS } from '../src/parts.ts';
import { ROUNDS } from '../src/tuning.ts';
import { dice, ids } from './help.ts';

const KINDS = ['head', 'top', 'pants', 'tail', 'shoe'] as const;

test('every theme has at least 3 items that fit each part, and 3 that don’t', () => {
  for (const theme of THEMES) {
    for (const kind of KINDS) {
      assert.ok(itemsFor(kind, theme).length >= 3, `${theme} ${kind}`);
      assert.ok(itemsAgainst(kind, theme).length >= 3, `not ${theme} ${kind}`);
    }
  }
  assert.equal(new Set(ITEMS.map((i) => i.id)).size, ITEMS.length, 'ids are unique');
  assert.equal(new Set(ITEMS.map((i) => i.name)).size, ITEMS.length, 'names are unique');
});

test('there are 10 themes, no theme repeats within a game, and all of them turn up', () => {
  assert.equal(THEMES.length, 10);
  const seen = new Set<string>();
  for (let seed = 0; seed < 300; seed++) {
    const order = themeOrder(ROUNDS, dice(seed));
    assert.equal(order.length, ROUNDS);
    assert.equal(new Set(order).size, ROUNDS);
    for (const theme of order) seen.add(theme);
  }
  assert.equal(seen.size, THEMES.length);
});

function rounds(players: number, seed: number): Assignment[] {
  const random = dice(seed);
  const past: Assignment[] = [];
  for (let r = 0; r < ROUNDS; r++) past.push(assignParts(ids(players), past, random));
  return past;
}

test('every player count, 1 to 8, covers all 8 parts exactly once, and everyone has one', () => {
  for (let players = 1; players <= 8; players++) {
    for (let seed = 0; seed < 20; seed++) {
      for (const deal of rounds(players, seed)) {
        assert.deepEqual([...deal.keys()], ids(players));
        assert.deepEqual([...deal.values()].flat().sort(), [...PARTS].sort());
        for (const parts of deal.values()) assert.ok(parts.length >= 1);
      }
    }
  }
});

test('parts move round every round: who has which, and how many each has', () => {
  for (let players = 2; players <= 8; players++) {
    for (let seed = 0; seed < 20; seed++) {
      const all = rounds(players, seed);
      for (let r = 1; r < all.length; r++) {
        const counts = (deal: Assignment) => [...deal.values()].map((p) => p.length).join();
        // With 8 it's always one each.
        if (players < 8) assert.notEqual(counts(all[r]!), counts(all[r - 1]!), `${players} players, round ${r}`);
        let kept = 0;
        for (const [id, parts] of all[r]!) {
          const before = all[r - 1]!.get(id)!;
          assert.notDeepEqual(parts, before);
          kept += parts.filter((p) => before.includes(p)).length;
        }
        // Two people with a different number each can't swap everything.
        assert.ok(kept <= (players === 2 ? 2 : players === 3 ? 1 : 0), `${players} players kept ${kept}`);
      }
    }
  }
});

test('over a game, everyone has about as many parts', () => {
  for (let players = 2; players <= 8; players++) {
    const all = rounds(players, players);
    const totals = ids(players).map((id) => all.reduce((n, deal) => n + deal.get(id)!.length, 0));
    assert.ok(Math.max(...totals) - Math.min(...totals) <= 2, `${players}: ${totals}`);
  }
});

test('each part has 6 choices, 3 that fit and 3 that don’t, with the secret among them', () => {
  for (const theme of THEMES) {
    for (let seed = 0; seed < 200; seed++) {
      const { secret, choices } = dealRound(theme, dice(seed));
      for (const part of PARTS) {
        assert.equal(new Set(choices[part]).size, 6);
        assert.equal(choices[part].filter((id) => fits(id, theme)).length, 3);
        assert.ok(choices[part].every((id) => getItem(id).kind === kindOf(part)));
        assert.ok(choices[part].includes(secret[part]));
        assert.ok(fits(secret[part], theme));
      }
    }
  }
});

test('the shoes usually match, are sometimes odd, and the clue always says when they are', () => {
  let odd = 0;
  const seen = new Set<string>();
  for (let seed = 0; seed < 2000; seed++) {
    const { secret, clue } = dealRound(THEMES[seed % THEMES.length]!, dice(seed));
    const kinds = new Set(FEET.map((foot) => secret[foot])).size;
    assert.ok(kinds <= 2);
    if (kinds === 1) continue;
    odd++;
    seen.add(clue);
    assert.ok(Object.values(ODD_CLUES).some((c) => c.text === clue && c.holds(secret)), clue);
  }
  assert.ok(odd > 400 && odd < 600, `${odd} of 2000`);
  assert.equal(seen.size, 3);
});

test('the clue is always true of the secret outfit, and short', () => {
  const all = [...CLUES, MATCHING, ...Object.values(ODD_CLUES)];
  assert.equal(new Set(all.map((c) => c.text)).size, all.length, 'no two clues say the same');
  for (const { text } of all) assert.ok(!/\ba [aeiou]/i.test(text), text);
  const used = new Set<string>();
  for (let seed = 0; seed < 3000; seed++) {
    const { secret, clue } = dealRound(THEMES[seed % THEMES.length]!, dice(seed));
    const found = all.find((c) => c.text === clue);
    assert.ok(found, clue);
    assert.ok(found.holds(secret), `${clue} ${JSON.stringify(secret)}`);
    assert.ok(clue.length <= 50, clue);
    used.add(clue);
  }
  assert.ok(used.size > 40, `only ${used.size} different clues`);
});

test('clues mean what they say', () => {
  // Checked against the items' own colors and looks, not the clues' own code.
  const colorsOf = (id: string) => getItem(id).colors as readonly string[];
  for (let seed = 0; seed < 1500; seed++) {
    const { secret, clue } = dealRound(THEMES[seed % THEMES.length]!, dice(seed));
    const worn = PARTS.map((part) => secret[part]);
    const none = /^Nothing (\w+)!$/.exec(clue);
    if (none) assert.ok(worn.every((id) => !colorsOf(id).includes(none[1]!)), clue);
    const mood = /^She’s in an? (\w+) mood!$/.exec(clue);
    if (mood) assert.ok(worn.filter((id) => colorsOf(id).includes(mood[1]!)).length >= 4, clue);
    const head = /^Something (\w+) on her head!$/.exec(clue);
    if (head) assert.ok(colorsOf(secret.head).includes(head[1]!), clue);
    if (clue.includes('feeling sparkly')) assert.ok(worn.filter((id) => getItem(id).look.includes('sparkly')).length >= 4);
    if (clue.includes('No sparkles')) assert.ok(worn.every((id) => !getItem(id).look.includes('sparkly')));
  }
});
