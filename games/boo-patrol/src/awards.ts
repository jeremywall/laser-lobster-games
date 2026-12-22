/** The silly awards on the last board. Everybody in the crew gets one, bots too. */

/** What's counted for each person, all game. */
export type Stat =
  | 'vases' | 'broke' | 'crossed' | 'slimed' | 'hot' | 'haunted' | 'bonked' | 'found' | 'caught' | 'banked' | 'helped' | 'wore'
  | 'walked' | 'beamed' | 'carried';
export type Tally = Record<Stat, number>;
export const noTally = (): Tally => ({
  vases: 0, broke: 0, crossed: 0, slimed: 0, hot: 0, haunted: 0, bonked: 0, found: 0, caught: 0, banked: 0, helped: 0, wore: 0,
  walked: 0, beamed: 0, carried: 0,
});

export type AwardId = Stat | 'colander' | 'tape' | 'socks' | 'knees';
export interface Award {
  /** Whose it is. */
  who: string;
  id: AwardId;
  /** How many of whatever it's for. 0 when it isn't for anything. */
  n: number;
}

const count = (one: string, many = `${one}s`) => (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
/** `why` says what they did to earn it. `big` is how many of it is a lot: the further past that someone is, the more it's theirs. */
interface About { emoji: string; name: string; why: (n: number) => string; big: number }
const EARNED: Record<Stat, About> = {
  vases: { emoji: '🏺', name: 'Most Vases Broken', why: count('vase'), big: 0.7 },
  broke: { emoji: '💥', name: 'Bull in a China Shop', why: count('other thing smashed', 'other things smashed'), big: 2 },
  crossed: { emoji: '⚡', name: 'Crossed the Most Beams', why: count('blast'), big: 1 },
  slimed: { emoji: '🤢', name: 'Slimiest', why: (n) => `Slimed ${times(n)}`, big: 4 },
  hot: { emoji: '🥵', name: 'Hottest Hands', why: (n) => `Overheated ${times(n)}`, big: 16 },
  haunted: { emoji: '😈', name: 'Best Haunted House', why: (n) => `Possessed ${times(n)}`, big: 1 },
  bonked: { emoji: '🛋️', name: 'Furniture Magnet', why: (n) => `Bonked ${times(n)}`, big: 4 },
  found: { emoji: '👃', name: 'Best Nose for Ghosts', why: (n) => `Sniffed out ${n}`, big: 8 },
  caught: { emoji: '🦞', name: 'Strongest Grip', why: count('ghost caught', 'ghosts caught'), big: 11 },
  banked: { emoji: '🚕', name: 'Ghost Taxi', why: count('ride to the van', 'rides to the van'), big: 13 },
  helped: { emoji: '💇', name: 'Top Hairdresser', why: count('blow-dry', 'blow-dries'), big: 3 },
  wore: { emoji: '🥱', name: 'Bedtime Enforcer', why: (n) => `${count('second')(n)} on the boss`, big: 20 },
  walked: { emoji: '👟', name: 'Itchiest Feet', why: (n) => `Walked ${count('meter')(n)}`, big: 1500 },
  beamed: { emoji: '🔦', name: 'Worst for the Batteries', why: (n) => `${count('second')(n)} of beam`, big: 220 },
  carried: { emoji: '🧰', name: 'Lunch Monitor', why: (n) => `Carried lunch ${count('meter')(n)}`, big: 600 },
};
/** For someone who didn't do more of anything than everyone else. */
const SPARE: Record<Exclude<AwardId, Stat>, Omit<About, 'why' | 'big'>> = {
  colander: { emoji: '🥣', name: 'Shiniest Colander' },
  tape: { emoji: '🩹', name: 'Best Use of Duct Tape' },
  socks: { emoji: '🧦', name: 'Bravest Socks' },
  knees: { emoji: '🦵', name: 'Least Wobbly Knees' },
};

/** What an award says: "Slimiest" and "Slimed 4 times". */
export function describe({ id, n }: Award): { emoji: string; name: string; why: string } {
  if (id in SPARE) return { ...SPARE[id as keyof typeof SPARE], why: 'We checked' };
  const { emoji, name, why } = EARNED[id as Stat];
  return { emoji, name, why: why(n) };
}

/** One each, and no two the same. An award for the most of something only goes to someone nobody beat at it. */
export function giveAwards(crew: readonly { id: string; tally: Tally }[], random: () => number): Award[] {
  const whole = (t: Tally, s: Stat) => Math.round(t[s]);
  const stats = Object.keys(EARNED) as Stat[];
  const claims = stats.flatMap((id) => {
    const most = Math.max(...crew.map((p) => whole(p.tally, id)));
    return most <= 0 ? [] : crew.filter((p) => whole(p.tally, id) === most).map((p) => ({ who: p.id, id, n: most, worth: most / EARNED[id].big + random() * 0.01 }));
  }).sort((a, b) => b.worth - a.worth);
  const given = new Map<string, Award>();
  const taken = new Set<AwardId>();
  for (const { who, id, n } of claims) {
    if (given.has(who) || taken.has(id)) continue;
    given.set(who, { who, id, n });
    taken.add(id);
  }
  const spare = (Object.keys(SPARE) as (keyof typeof SPARE)[]).map((id) => [random(), id] as const).sort((a, b) => a[0] - b[0]);
  return crew.map((p) => given.get(p.id) ?? { who: p.id, id: spare.pop()![1], n: 0 });
}
