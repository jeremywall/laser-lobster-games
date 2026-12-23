import { alike, ITEMS, ORDINARY, WEIRD } from './items.ts';
import type { ItemKind, Trait } from './items.ts';
import { FIT_SHARE, WEIRD_FROM } from './tuning.ts';

/** Who is which item in a round, and what Grandma says she's looking for. */

export interface Seat {
  id: string;
  /** How many rounds this game they've been the right item. */
  fitted: number;
  /** What they were last round. */
  kind: ItemKind | null;
}

export interface Deal {
  kinds: Map<string, ItemKind>;
  /** What she wants. Everyone who is this fits all three clues, and nobody else does. */
  wanted: ItemKind;
  clues: Trait[];
}

/** In this many rounds at the end of a game, turns are evened out exactly. */
const EVEN_ROUNDS = 2;
/**
 * Before that, someone one turn ahead can still be picked now and then, so nobody can be sure from the
 * last rounds that it's them. Between 1 and 2, so nobody ever gets more than two turns ahead.
 */
const LUCK = 1.5;

/**
 * How often someone who doesn't fit is something quite unlike what she wants. The rest share a trait or two with it,
 * so they think it's them for a while.
 */
const ODD_ONES = 0.25;

/** How many players are the right item: about a third, and at least one. */
export const rightCount = (players: number) => Math.max(1, Math.round(players * FIT_SHARE));

/**
 * How weird a round is, from 0 to 1: nothing but ordinary items at first, more and more weird ones from partway through, and
 * nothing else in the last. `round` counts from 1.
 */
export const weirdness = (round: number, rounds: number) => Math.max(0, ((round - 1) / (rounds - 1) - WEIRD_FROM) / (1 - WEIRD_FROM));

/** How many players are weird items. A round that's a bit weird always has some of each. */
export function weirdCount(round: number, rounds: number, players: number): number {
  const share = weirdness(round, rounds);
  return share <= 0 ? 0 : share >= 1 ? players : Math.min(players - 1, Math.max(1, Math.round(share * players)));
}

/** `round` counts from 1. */
export function deal(seats: readonly Seat[], round: number, rounds: number, random: () => number): Deal {
  const roundsLeft = rounds - round + 1;
  const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
  const luck = roundsLeft > EVEN_ROUNDS ? LUCK : 0.5;
  const order = seats.map((seat) => ({ seat, turn: seat.fitted + random() * luck })).sort((a, b) => a.turn - b.turn);
  const right = order.slice(0, rightCount(seats.length)).map((o) => o.seat);

  // Everyone who fits is the same thing, so either there are enough weird items to go round them or she wants something ordinary.
  let weird = weirdCount(round, rounds, seats.length);
  const wantsWeird = seats.length - weird < right.length || (weird >= right.length && random() < weirdness(round, rounds));
  // Nobody is the same thing twice running. There are never more than three right players, and plenty of items.
  const wanted = pick((wantsWeird ? WEIRD : ORDINARY).filter((k) => right.every((s) => s.kind !== k)));
  const kinds = new Map<string, ItemKind>(right.map((s) => [s.id, wanted]));
  if (wantsWeird) weird -= right.length;
  // Everyone else is spread over the other items, so there's a good mix, but mostly ones a bit like it.
  const used = new Map<ItemKind, number>();
  const others = order.slice(right.length).map((o) => ({ ...o, by: random() })).sort((a, b) => a.by - b.by);
  for (const [i, { seat }] of others.entries()) {
    const odd = random() < ODD_ONES;
    const pool = (i < weird ? WEIRD : ORDINARY).filter((k) => k !== wanted && k !== seat.kind);
    const close = pool.filter((k) => alike(k, wanted) > 0);
    // Some ordinary things have nothing in common with anything weird.
    const free = odd || close.length === 0 ? pool : close;
    const fewest = Math.min(...free.map((k) => used.get(k) ?? 0));
    const kind = pick(free.filter((k) => (used.get(k) ?? 0) === fewest));
    used.set(kind, (used.get(kind) ?? 0) + 1);
    kinds.set(seat.id, kind);
  }

  // The clue most players match comes first, so several think it's them until the last one.
  const matches = (t: Trait) => [...kinds.values()].filter((k) => ITEMS[k].traits.includes(t)).length;
  const clues = ITEMS[wanted].traits.map((trait) => ({ trait, by: matches(trait) + random() * 0.5 }))
    .sort((a, b) => b.by - a.by).map((c) => c.trait);
  return { kinds, wanted, clues };
}
