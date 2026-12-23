/** Prizes for more than winning, given out at the end of each race. */

export const AWARDS = {
  lawn: { icon: '🏆', name: 'Best Kept Lawn', why: (n: number) => `${n.toLocaleString('en-US')} squares cut` },
  history: { icon: '📜', name: 'Ruined History', why: (n: number) => `mowed ${n} ${n === 1 ? 'spot' : 'spots'}` },
  menace: { icon: '😈', name: 'Neighborhood Menace', why: (n: number) => `got people ${times(n)}` },
  magnet: { icon: '🎯', name: 'Trouble Magnet', why: (n: number) => `was hit ${times(n)}` },
  pond: { icon: '🦆', name: 'Pond Inspector', why: (n: number) => `fell in ${times(n)}` },
  socks: { icon: '🧦', name: 'Cleanest Socks', why: () => 'not a bump, a hit or a splash' },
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
  const most = (kind: AwardKind, score: (d: Deeds) => number): Award[] => {
    const n = Math.max(0, ...deeds.map(score));
    const ids = deeds.filter((d) => score(d) === n).map((d) => d.id);
    return n > 0 && ids.length <= MOST_SHARING ? [{ kind, ids, n }] : [];
  };
  return [
    ...most('lawn', (d) => d.cut), ...most('history', (d) => d.mowed), ...most('menace', (d) => d.got),
    ...most('magnet', (d) => d.hits), ...most('pond', (d) => d.splashes),
    // Anyone who raced and nothing happened to.
    ...most('socks', (d) => (d.cut > 0 && d.hits + d.splashes + d.bumps === 0 ? 1 : 0)),
  ];
}
