import { COLORS, getItem } from './items.ts';
import type { Color, Look } from './items.ts';
import { FEET, isFoot, PARTS } from './parts.ts';
import type { PartId, PerPart } from './parts.ts';
import { pickOne } from './random.ts';
import type { Random } from './random.ts';
import { LOTS } from './tuning.ts';

/** The one short clue about the secret outfit. It's always true, and it always helps. */

export type Outfit = PerPart<string>;

/** Which feet differ when the shoes are odd on purpose. */
export type OddShoes = 'frontBack' | 'leftRight' | 'oneOut';
export const ODD_SHOE_KINDS: readonly OddShoes[] = ['frontBack', 'leftRight', 'oneOut'];

export interface Clue {
  /** Clues of a kind say the same sort of thing. The kind is picked first, so no kind crowds out the rest. */
  kind: 'none' | 'lots' | 'paws' | 'part' | 'odd' | 'match';
  text: string;
  holds(outfit: Outfit): boolean;
  /** Whether wearing this there goes against the clue. */
  against(part: PartId, item: string): boolean;
}

const has = (id: string, what: Color | Look): boolean => {
  const { colors, look } = getItem(id);
  return (colors as readonly string[]).includes(what) || (look as readonly string[]).includes(what);
};
const count = (outfit: Outfit, what: Color | Look) => PARTS.filter((part) => has(outfit[part], what)).length;
const capital = (word: string) => word[0]!.toUpperCase() + word.slice(1);

/** Nothing with this on it, anywhere. */
const none = (what: Color | Look, text: string): Clue => ({
  kind: 'none', text,
  holds: (outfit) => count(outfit, what) === 0,
  against: (_part, item) => has(item, what),
});
/** At least LOTS parts have this. */
const lots = (what: Color | Look, text: string): Clue => ({
  kind: 'lots', text,
  holds: (outfit) => count(outfit, what) >= LOTS,
  against: (_part, item) => !has(item, what),
});
const paws = (what: Color | Look, text: string): Clue => ({
  kind: 'paws', text,
  holds: (outfit) => FEET.every((foot) => has(outfit[foot], what)),
  against: (part, item) => isFoot(part) && !has(item, what),
});
const onPart = (part: PartId, what: Color | Look, text: string): Clue => ({
  kind: 'part', text,
  holds: (outfit) => has(outfit[part], what),
  against: (p, item) => p === part && !has(item, what),
});

export const CLUES: readonly Clue[] = [
  ...COLORS.map((c) => none(c, `Nothing ${c}!`)),
  none('sparkly', 'No sparkles today, please!'),
  none('stripy', 'No stripes today!'),
  none('spotty', 'No dots today!'),
  ...COLORS.map((c) => lots(c, `She’s in ${c === 'orange' ? 'an' : 'a'} ${c} mood!`)),
  lots('sparkly', 'She’s feeling sparkly today!'),
  ...COLORS.map((c) => paws(c, `${capital(c)} on every paw!`)),
  paws('sparkly', 'Sparkles on every paw!'),
  paws('stripy', 'Stripes on every paw!'),
  paws('spotty', 'Dots on every paw!'),
  ...COLORS.flatMap((c) => [
    onPart('head', c, `Something ${c} on her head!`),
    onPart('tail', c, `Something ${c} on her tail!`),
    onPart('top', c, `A bit of ${c} on her top!`),
    onPart('pants', c, `A bit of ${c} on her pants!`),
  ]),
];

const allMatch = (o: Outfit) => FEET.every((foot) => o[foot] === o.frontLeft);
const never = () => false;

/** For when nothing else helps. Always true of a matching set. */
export const MATCHING: Clue = { kind: 'match', text: 'All four shoes match today!', holds: allMatch, against: never };

export const ODD_CLUES: Record<OddShoes, Clue> = {
  frontBack: {
    kind: 'odd', text: 'Front and back shoes don’t match!', against: never,
    holds: (o) => o.frontLeft === o.frontRight && o.backLeft === o.backRight && o.frontLeft !== o.backLeft,
  },
  leftRight: {
    kind: 'odd', text: 'Left and right shoes don’t match!', against: never,
    holds: (o) => o.frontLeft === o.backLeft && o.frontRight === o.backRight && o.frontLeft !== o.frontRight,
  },
  oneOut: {
    kind: 'odd', text: 'One shoe is the odd one out!', against: never,
    holds: (o) => FEET.some((odd) => {
      const rest = FEET.filter((foot) => foot !== odd).map((foot) => o[foot]);
      return new Set(rest).size === 1 && rest[0] !== o[odd];
    }),
  },
};

/** A clue has to be worth at least this many more exact items than guessing among those that fit. */
const WORTH = 0.45;

/**
 * How many more exact items a team would get, on average, by going along with the clue rather than
 * guessing among the choices that fit the theme.
 */
export function worth(clue: Clue, outfit: Outfit, fitting: PerPart<readonly string[]>): number {
  let gain = 0;
  for (const part of PARTS) {
    const all = fitting[part];
    const left = all.filter((item) => !clue.against(part, item));
    // With nothing left the clue can't mean this part, so it's still a guess.
    const chance = left.length === 0 ? 1 / all.length : left.includes(outfit[part]) ? 1 / left.length : 0;
    gain += chance - 1 / all.length;
  }
  return gain;
}

/** Picks a clue that's true of the outfit and helps with these choices. Odd shoes are always hinted at. */
export function chooseClue(outfit: Outfit, fitting: PerPart<readonly string[]>, random: Random): Clue {
  const odd = Object.values(ODD_CLUES).find((clue) => clue.holds(outfit));
  if (odd) return odd;
  const good = CLUES.filter((clue) => clue.holds(outfit) && worth(clue, outfit, fitting) >= WORTH);
  if (good.length === 0) return MATCHING;
  const kind = pickOne([...new Set(good.map((clue) => clue.kind))], random);
  return pickOne(good.filter((clue) => clue.kind === kind), random);
}
