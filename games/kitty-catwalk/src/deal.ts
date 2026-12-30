import { chooseClue, ODD_SHOE_KINDS } from './clues.ts';
import type { OddShoes, Outfit } from './clues.ts';
import { fits, itemsAgainst, itemsFor, THEMES } from './items.ts';
import type { ThemeId } from './items.ts';
import { isFoot, kindOf, PARTS, perPart } from './parts.ts';
import type { FootId, Kind, PartId, PerPart } from './parts.ts';
import { pickOne, shuffled } from './random.ts';
import type { Random } from './random.ts';
import { FIT_CHOICES, ODD_SHOES, WRONG_CHOICES } from './tuning.ts';

/** What the server sets up for each round: the themes, who dresses what, the secret outfit and the choices. */

/** A theme for each round: every theme once before any repeats, and never the same twice in a row. */
export function themeOrder(rounds: number, random: Random): ThemeId[] {
  const order: ThemeId[] = [];
  while (order.length < rounds) {
    let next = shuffled(THEMES, random);
    while (next[0] === order.at(-1)) next = shuffled(THEMES, random);
    order.push(...next);
  }
  return order.slice(0, rounds);
}

export type Assignment = Map<string, PartId[]>;

const TRIES = 300;
/** In a round, nobody has more than this many parts more than anyone else. */
const MOST_APART = 2;

/** How many parts each player gets: at least one each, and all eight between them. */
function shareCounts(players: number, random: Random): number[] {
  for (;;) {
    const counts = Array.from({ length: players }, () => 1);
    for (let left = PARTS.length - players; left > 0; left--) counts[Math.floor(random() * players)]!++;
    if (Math.max(...counts) - Math.min(...counts) <= MOST_APART) return counts;
  }
}

/**
 * Shares out all eight parts, for 1 to 8 players. `past` is the earlier rounds. It tries lots of
 * random ways and keeps the one that best moves the parts round (nobody keeps a part if that can be
 * helped), changes how many each player has, and evens out who has had more.
 */
export function assignParts(ids: readonly string[], past: readonly Assignment[], random: Random): Assignment {
  if (ids.length < 1 || ids.length > PARTS.length) throw new Error(`Can't share ${PARTS.length} parts between ${ids.length}`);
  const last = past.at(-1);
  let best: Assignment | null = null;
  let bestCost = Infinity;
  for (let i = 0; i < TRIES; i++) {
    const counts = shareCounts(ids.length, random);
    const parts = shuffled(PARTS, random);
    const deal: Assignment = new Map();
    ids.forEach((id, p) => {
      const mine = parts.splice(0, counts[p]!);
      deal.set(id, PARTS.filter((part) => mine.includes(part)));
    });
    let cost = 0;
    let sameCounts = true;
    const totals: number[] = [];
    for (const [id, mine] of deal) {
      const before = last?.get(id);
      if (before?.length !== mine.length) sameCounts = false;
      cost += 10 * mine.filter((part) => before?.includes(part)).length;
      // Having a part again from longer ago is fine, but something new is nicer.
      cost += 0.5 * past.reduce((n, round) => n + mine.filter((part) => round.get(id)?.includes(part)).length, 0);
      totals.push(mine.length + past.reduce((n, round) => n + (round.get(id)?.length ?? 0), 0));
    }
    if (last && sameCounts) cost += 100;
    cost += Math.max(...totals) - Math.min(...totals);
    if (cost < bestCost) {
      best = deal;
      bestCost = cost;
    }
  }
  return best!;
}

export interface Dealt {
  /** What the cat secretly wants. */
  secret: Outfit;
  clue: string;
  /** Six items for each part, shuffled. The four feet have the same six. */
  choices: PerPart<string[]>;
}

/** Which of two shoes goes on each foot. */
function oddFeet(odd: OddShoes, random: Random): (foot: FootId) => 0 | 1 {
  if (odd === 'frontBack') return (foot) => (foot.startsWith('front') ? 0 : 1);
  if (odd === 'leftRight') return (foot) => (foot.endsWith('Left') ? 0 : 1);
  const out = pickOne(['frontLeft', 'frontRight', 'backLeft', 'backRight'] as const, random);
  return (foot) => (foot === out ? 1 : 0);
}

export function dealRound(theme: ThemeId, random: Random): Dealt {
  const fitting = {} as Record<Kind, string[]>;
  const choices = {} as Record<Kind, string[]>;
  for (const kind of ['head', 'top', 'pants', 'tail', 'shoe'] as const) {
    fitting[kind] = shuffled(itemsFor(kind, theme), random).slice(0, FIT_CHOICES).map((i) => i.id);
    const wrong = shuffled(itemsAgainst(kind, theme), random).slice(0, WRONG_CHOICES).map((i) => i.id);
    choices[kind] = shuffled([...fitting[kind], ...wrong], random);
  }
  // `fitting` is already shuffled, so the first ones are as random as any.
  const [shoe, other] = fitting.shoe as [string, string];
  const which = random() < ODD_SHOES ? oddFeet(pickOne(ODD_SHOE_KINDS, random), random) : () => 0 as const;
  const secret = perPart((part) => (isFoot(part) ? [shoe, other][which(part)]! : fitting[kindOf(part)][0]!));
  return {
    secret,
    clue: chooseClue(secret, perPart((part) => fitting[kindOf(part)]), random).text,
    choices: perPart((part) => [...choices[kindOf(part)]]),
  };
}

/** Points for wearing `item` where the secret outfit has `secret`. */
export function pointsFor(item: string, secret: string, theme: ThemeId, exact: number, fit: number): number {
  return item === secret ? exact : fits(item, theme) ? fit : 0;
}
