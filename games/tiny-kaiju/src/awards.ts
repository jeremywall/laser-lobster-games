/** The silly awards on the toy boxes at the end. Everybody gets one, bots too, and no two are the same. */

/** What's counted for each person, all game. */
export type Stat = 'felled' | 'toppled' | 'good' | 'cat' | 'boxed' | 'knocks' | 'knocked' | 'falls' | 'derails' | 'toys' | 'hops' | 'powers';
export type Tally = Record<Stat, number>;
export const noTally = (): Tally => ({ felled: 0, toppled: 0, good: 0, cat: 0, boxed: 0, knocks: 0, knocked: 0, falls: 0, derails: 0, toys: 0, hops: 0, powers: 0 });

export type AwardId = Stat | 'sealed' | 'batteries' | 'assembly' | 'ages' | 'parts' | 'key' | 'chewed' | 'returns';
export interface Award {
  /** Whose it is. */
  who: string;
  id: AwardId;
  /** How many of whatever it's for. 0 when it isn't for anything. */
  n: number;
}

const count = (one: string, many = `${one}s`) => (n: number) => `${n} ${n === 1 ? one : many}`;
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);
/** `why` says what they did to earn it. `big` is how many of it is a lot: the further past that someone is, the more it's theirs. */
interface About { emoji: string; name: string; why: (n: number) => string; big: number }
const EARNED: Record<Stat, About> = {
  felled: { emoji: '💥', name: 'Biggest Mess', why: (n) => `Flattened ${count('building')(n)}`, big: 11 },
  toppled: { emoji: '🌲', name: 'Timber!', why: (n) => `Toppled ${count('tall one')(n)}`, big: 2.5 },
  good: { emoji: '😇', name: 'Best Behaved', why: (n) => `Fooled Dad ${times(n)}, never caught`, big: 5 },
  cat: { emoji: '🐈', name: 'Blamed the Cat', why: (n) => `The cat got in the way ${times(n)}`, big: 2 },
  boxed: { emoji: '📦', name: 'Mint in Box', why: (n) => `In the toy box ${times(n)}`, big: 2 },
  knocks: { emoji: '🎳', name: 'Not Good at Sharing', why: (n) => `Knocked rivals over ${times(n)}`, big: 22 },
  knocked: { emoji: '🤕', name: 'Wobbliest', why: (n) => `Knocked over ${times(n)}`, big: 20 },
  falls: { emoji: '🪂', name: 'Mind the Edge', why: (n) => `Fell off the table ${times(n)}`, big: 4 },
  derails: { emoji: '🚂', name: 'Train Trouble', why: count('train wreck'), big: 2 },
  toys: { emoji: '🪖', name: 'One-Toy Army', why: (n) => `Smashed ${count('army toy')(n)}`, big: 4 },
  hops: { emoji: '🐇', name: 'Bounciest', why: count('hop'), big: 60 },
  powers: { emoji: '✨', name: 'Showing Off', why: (n) => `Used their power ${times(n)}`, big: 34 },
};
/** For someone who didn't do more of anything than everyone else. It's all on the packaging. */
const SPARE: Record<Exclude<AwardId, Stat>, Omit<About, 'big' | 'why'> & { why: string }> = {
  sealed: { emoji: '🎁', name: 'Factory Sealed', why: 'Not a scratch' },
  batteries: { emoji: '🔋', name: 'Batteries Not Included', why: 'It says so on the box' },
  assembly: { emoji: '🔧', name: 'Some Assembly Required', why: 'Came in a big box' },
  ages: { emoji: '🧒', name: 'Ages 3 and Up', why: 'Well, about three' },
  parts: { emoji: '🧩', name: 'Contains Small Parts', why: 'Mostly from the town' },
  key: { emoji: '🗝️', name: 'Key Included', why: 'Do not lose the key' },
  chewed: { emoji: '🦷', name: 'Slightly Chewed', why: 'It was like that already' },
  returns: { emoji: '🧾', name: 'No Returns', why: 'You broke it, you bought it' },
};

/** What an award says: "Biggest Mess" and "Flattened 12 buildings". */
export function describe({ id, n }: Award): { emoji: string; name: string; why: string } {
  if (id in SPARE) return SPARE[id as keyof typeof SPARE];
  const { emoji, name, why } = EARNED[id as Stat];
  return { emoji, name, why: why(n) };
}

/** An award for the most of something only goes to someone nobody beat at it. */
export function giveAwards(people: readonly { id: string; tally: Tally }[], random: () => number): Award[] {
  const claims = (Object.keys(EARNED) as Stat[]).flatMap((id) => {
    const most = Math.max(0, ...people.map((p) => p.tally[id]));
    return most === 0 ? [] : people.filter((p) => p.tally[id] === most).map((p) => ({ who: p.id, id, n: most, worth: most / EARNED[id].big + random() * 0.01 }));
  }).sort((a, b) => b.worth - a.worth);
  const given = new Map<string, Award>();
  const taken = new Set<AwardId>();
  for (const { who, id, n } of claims) {
    if (given.has(who) || taken.has(id)) continue;
    given.set(who, { who, id, n });
    taken.add(id);
  }
  // There are as many of these as there can be players.
  const spare = (Object.keys(SPARE) as (keyof typeof SPARE)[]).map((id) => [random(), id] as const).sort((a, b) => a[0] - b[0]);
  return people.map((p) => given.get(p.id) ?? { who: p.id, id: spare.pop()![1], n: 0 });
}
