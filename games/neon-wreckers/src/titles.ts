import type { Title } from './shared.ts';

/** The silly title everybody gets at the end, from what they got up to. */

/** What's counted for each player through the game. Times are in seconds. */
export interface Tally {
  air: number;
  /** Hard crashes they drove into somebody. */
  rams: number;
  wrecked: number;
  /** Times they wrecked themselves. */
  own: number;
  drift: number;
  /** Lying on its roof. */
  roof: number;
  slips: number;
  /** Weapon hits given and taken. */
  hits: number;
  taken: number;
  repairs: number;
  weapons: number;
  /** Flights over the rim. */
  rim: number;
  turbo: number;
  /** How far they drove. */
  far: number;
}

export const newTally = (): Tally => ({
  air: 0, rams: 0, wrecked: 0, own: 0, drift: 0, roof: 0, slips: 0, hits: 0, taken: 0, repairs: 0, weapons: 0, rim: 0, turbo: 0, far: 0,
});

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
/** A unit is half a meter. */
const miles = (units: number) => (units / 2 / 1609).toFixed(1);

/** From the one that's handed out first. `from` is the least that earns it. */
export const TITLES: readonly { counts: keyof Tally; from: number; title: string; why(n: number): string }[] = [
  { counts: 'own', from: 1, title: 'Own Worst Enemy', why: (n) => `wrecked themselves ${n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`}` },
  { counts: 'rams', from: 3, title: 'Human Battering Ram', why: (n) => `${n} big rams` },
  { counts: 'air', from: 8, title: 'Frequent Flyer', why: (n) => `${Math.round(n)} s in the air` },
  { counts: 'wrecked', from: 2, title: 'Tire Donor', why: (n) => `lost ${n * 4} tires` },
  { counts: 'hits', from: 4, title: 'Button Masher', why: (n) => `${n} weapon hits` },
  { counts: 'roof', from: 1.5, title: 'Upside-Down Turtle', why: (n) => `${n.toFixed(1)} s on their roof` },
  { counts: 'drift', from: 6, title: 'Sideways Driver', why: (n) => `${Math.round(n)} s of drifting` },
  { counts: 'rim', from: 2, title: 'Over the Edge', why: (n) => `${n} flights over the rim` },
  { counts: 'slips', from: 2, title: 'Hairspray Tester', why: (n) => `slipped ${n === 2 ? 'twice' : `${n} times`}` },
  { counts: 'taken', from: 4, title: 'Target Practice', why: (n) => `hit by ${n} weapons` },
  { counts: 'repairs', from: 2, title: 'Duct Tape Collector', why: (n) => count(n, 'repair kit', 'repair kits') },
  { counts: 'turbo', from: 15, title: 'Lead Foot', why: (n) => `${Math.round(n)} s of turbo` },
  { counts: 'weapons', from: 3, title: 'Gadget Hoarder', why: (n) => `grabbed ${n} weapons` },
  { counts: 'far', from: 400, title: 'Sunday Driver', why: (n) => `drove ${miles(n)} miles` },
];
/** For anybody who hardly moved. Any number of people can have it. */
export const LAST_TITLE = { title: 'Just Here for the Music', why: 'great seat, though' } as const;

/**
 * One title each, and nobody shares one. Whoever did the most of something gets its title before
 * somebody who only came close. Each says how much they did and not that it was the most.
 */
export function giveTitles(tallies: readonly { id: string; tally: Tally }[]): Title[] {
  const claims = TITLES.flatMap(({ counts, from }, i) => {
    const most = Math.max(from, ...tallies.map((t) => t.tally[counts]));
    return tallies.filter((t) => t.tally[counts] >= from).map((t) => ({ id: t.id, i, share: t.tally[counts] / most }));
  }).sort((a, b) => b.share - a.share || a.i - b.i);
  const given = new Map<string, number>();
  const gone = new Set<number>();
  for (const { id, i } of claims) {
    if (given.has(id) || gone.has(i)) continue;
    given.set(id, i);
    gone.add(i);
  }
  return tallies.map(({ id, tally }) => {
    const t = TITLES[given.get(id) ?? -1];
    return t ? { id, title: t.title, why: t.why(tally[t.counts]) } : { id, ...LAST_TITLE };
  });
}
