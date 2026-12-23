/** Prizes for more than winning, given out at the end of each race. */

export const AWARDS = {
  lawn: { icon: '🏆', name: 'Best Kept Lawn', why: (n: number) => `${n.toLocaleString('en-US')} squares cut` },
  history: { icon: '📜', name: 'Ruined History', why: (n: number) => `mowed ${n} ${n === 1 ? 'spot' : 'spots'}` },
  menace: { icon: '😈', name: 'Neighborhood Menace', why: (n: number) => `got people ${times(n)}` },
  magnet: { icon: '🎯', name: 'Trouble Magnet', why: (n: number) => `was hit ${times(n)}` },
  pond: { icon: '🦆', name: 'Pond Inspector', why: (n: number) => `fell in ${times(n)}` },
  socks: { icon: '🧦', name: 'Cleanest Socks', why: (n: number) => (n === 0 ? 'not a scratch' : `only ${n} ${n === 1 ? 'knock' : 'knocks'}`) },
} as const;
export type AwardKind = keyof typeof AWARDS;

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

export interface Award { kind: AwardKind; ids: string[]; n: number }

/** What someone got up to in one race. */
export interface Deeds {
  id: string;
  /** Squares of grass cut, history spots mowed, times they got someone else, times they were hit, falls in the pond, and hard bumps. */
  cut: number;
  mowed: number;
  got: number;
  hits: number;
  splashes: number;
  bumps: number;
}

/** More than this many people with the same score means nobody stood out, so nobody gets the award. */
const MOST_SHARING = 2;

export function awardsFor(deeds: readonly Deeds[]): Award[] {
  const give = (kind: AwardKind, n: number, to: Deeds[]): Award[] => (to.length > 0 && to.length <= MOST_SHARING ? [{ kind, n, ids: to.map((d) => d.id) }] : []);
  const most = (kind: AwardKind, score: (d: Deeds) => number) => {
    const n = Math.max(...deeds.map(score));
    return n > 0 ? give(kind, n, deeds.filter((d) => score(d) === n)) : [];
  };
  // The least trouble, out of everyone who really raced.
  const raced = deeds.filter((d) => d.cut > 0);
  const knocks = (d: Deeds) => d.hits + d.splashes + d.bumps;
  const fewest = Math.min(...raced.map(knocks));
  return [
    ...most('lawn', (d) => d.cut), ...most('history', (d) => d.mowed), ...most('menace', (d) => d.got),
    ...most('magnet', (d) => d.hits), ...most('pond', (d) => d.splashes),
    // On your own there's nobody to be cleaner than.
    ...(raced.length > 1 ? give('socks', fewest, raced.filter((d) => knocks(d) === fewest)) : []),
  ];
}
