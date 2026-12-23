/** The funny awards at the end: what's counted for each gull, and who gets what. */

export interface Tally {
  /** Snacks snatched from people. */
  stolen: number;
  /** The most points from one snack bomb. */
  splat: number;
  /** Times soaked by the kid with the water gun. */
  soaked: number;
  /** Snacks taken from other nests. */
  robbed: number;
  /** Times tangled in a kite, swatted by granny, and got by the dog. */
  tangled: number;
  swatted: number;
  bitten: number;
  /** Gulls bumped or bombed, and times another gull did it to them. */
  bonked: number;
  ouch: number;
  /** Pizzas and watermelons brought home. */
  big: number;
  /** Snacks grabbed out of the sea. */
  fished: number;
}
export const newTally = (): Tally => ({ stolen: 0, splat: 0, soaked: 0, robbed: 0, tangled: 0, swatted: 0, bitten: 0, bonked: 0, ouch: 0, big: 0, fished: 0 });

export type AwardKind = keyof Tally | 'angel';
export interface Award { what: AwardKind; who: string; num: number }

/** These always go to somebody, if anybody did it at all. */
const MAIN = ['stolen', 'splat', 'soaked', 'robbed'] as const satisfies readonly AwardKind[];
/** These go to whoever hasn't got one yet. */
const EXTRA = ['tangled', 'swatted', 'bitten', 'fished', 'big', 'bonked', 'ouch'] as const satisfies readonly AwardKind[];

/** Works out who gets what, so that everybody gets something. */
export function pickAwards(gulls: readonly { id: string; tally: Tally }[]): Award[] {
  const awards: Award[] = [];
  const has = (id: string) => awards.filter((a) => a.who === id).length;
  for (const what of MAIN) {
    const most = Math.max(0, ...gulls.map((g) => g.tally[what]));
    if (most === 0) continue;
    // A tie goes to whoever has the fewest awards so far.
    const [best] = gulls.filter((g) => g.tally[what] === most).sort((a, b) => has(a.id) - has(b.id));
    awards.push({ what, who: best!.id, num: most });
  }
  const left = new Set<keyof Tally>(EXTRA);
  for (const g of gulls) {
    if (has(g.id) > 0) continue;
    // Whatever they did the most of, next to everybody else.
    let best: keyof Tally | null = null;
    let share = 0;
    for (const what of left) {
      const mine = g.tally[what] / Math.max(1, ...gulls.map((o) => o.tally[what]));
      if (mine > share) [best, share] = [what, mine];
    }
    if (best) left.delete(best);
    awards.push(best ? { what: best, who: g.id, num: g.tally[best] } : { what: 'angel', who: g.id, num: 0 });
  }
  return awards;
}
