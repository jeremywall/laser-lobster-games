/** The funny awards at the end: what's counted for each plane over the whole game, and who gets what. Based on Snack Bombers'. */

export interface Tally {
  /** Crumples, times soaked, and times through a shredder. */
  crumpled: number;
  soggy: number;
  shredded: number;
  /** Times it's landed on the floor. */
  crashed: number;
  /** Supplies that hit somebody, and that hit them. */
  threw: number;
  hit: number;
  /** Trips through a duct, switches flown through, and tape used. */
  ducts: number;
  switches: number;
  taped: number;
  /** Got by the cat, the vacuum and the boss's putter, and hit by flying sheets. */
  batted: number;
  vacuumed: number;
  putted: number;
  slapped: number;
}
export const newTally = (): Tally => ({ crumpled: 0, soggy: 0, shredded: 0, crashed: 0, threw: 0, hit: 0, ducts: 0, switches: 0, taped: 0, batted: 0, vacuumed: 0, putted: 0, slapped: 0 });

export type AwardKind = keyof Tally | 'spotless';
export interface Award { what: AwardKind; who: string; num: number }

/** These always go to somebody, if anybody did it at all. */
const MAIN = ['crumpled', 'soggy', 'shredded', 'threw'] as const satisfies readonly AwardKind[];
/** These go to whoever hasn't got one yet. */
const EXTRA = ['ducts', 'batted', 'vacuumed', 'putted', 'crashed', 'switches', 'hit', 'taped', 'slapped'] as const satisfies readonly AwardKind[];

/** Works out who gets what, so that everybody gets something. */
export function pickAwards(planes: readonly { id: string; tally: Tally }[]): Award[] {
  const awards: Award[] = [];
  const has = (id: string) => awards.filter((a) => a.who === id).length;
  for (const what of MAIN) {
    const most = Math.max(0, ...planes.map((p) => p.tally[what]));
    if (most === 0) continue;
    // A tie goes to whoever has the fewest awards so far.
    const [best] = planes.filter((p) => p.tally[what] === most).sort((a, b) => has(a.id) - has(b.id));
    awards.push({ what, who: best!.id, num: most });
  }
  const left = new Set<keyof Tally>(EXTRA);
  for (const p of planes) {
    if (has(p.id) > 0) continue;
    // Whatever they did the most of, next to everybody else.
    let best: keyof Tally | null = null;
    let share = 0;
    for (const what of left) {
      const mine = p.tally[what] / Math.max(1, ...planes.map((o) => o.tally[what]));
      if (mine > share) [best, share] = [what, mine];
    }
    if (best) left.delete(best);
    awards.push(best ? { what: best, who: p.id, num: p.tally[best] } : { what: 'spotless', who: p.id, num: 0 });
  }
  return awards;
}
