import { AWARDS } from './awards.ts';
import type { Award } from './awards.ts';
import type { BoostKind } from './boxes.ts';
import type { Course, Kind } from './courses.ts';
import { AGES, becameOf, changes, KINDS, LAST_AGE } from './history.ts';
import type { History } from './history.ts';
import type { Harm } from './items.ts';
import type { MowerView, Result, State } from './shared.ts';

/** What the screen says, worked out from the state, so the tests can read it without a browser. */

export const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;

/** The sign over a spot: what it is, and what it becomes if nobody mows it. */
export function signFor(kind: Kind): { text: string; trouble: boolean } {
  const { icon, left, trouble = false } = KINDS[kind];
  return { text: `${icon}→${left.icon}${trouble ? ' ⚠️' : ''}`, trouble };
}

/** What changed, for the storm: "Dave mowed the sapling: the shortcut stays open". The ones that are `trouble` stand out. */
export function changeLines(course: Course, age: number, history: History, nameOf: (id: string) => string): { icon: string; who: string; text: string; trouble: boolean }[] {
  return changes(course, age, history).map(({ spot, icon, by, text, trouble }) => {
    const who = spot === null ? 'The flowers nobody mowed' : `${by ? nameOf(by) : 'Nobody'} mowed ${course.spots[spot]!.name}`;
    return { icon, who, text, trouble };
  });
}

export interface Chapter {
  icon: string;
  title: string;
  /** As in "Dave mowed the sapling" and ", so there was…". */
  lines: { icon: string; who: string; spot: string; tale: string }[];
}

/** The history book: what happened to every spot, age by age, and whose fault it was. `reached` is the age the race got to. */
export function historyBook(course: Course, history: History, nameOf: (id: string) => string, reached: number = LAST_AGE): Chapter[] {
  return AGES.slice(0, LAST_AGE).map(({ icon, name }, age) => ({
    icon,
    title: name,
    lines: course.spots.flatMap((spot, i) => {
      if (spot.age !== age) return [];
      const by = history[i];
      const { icon, tale } = by ? KINDS[spot.kind].mowed : becameOf(spot.kind, spot.age, reached);
      return [{ icon, who: by ? nameOf(by) : 'Nobody', spot: spot.name, tale }];
    }),
  }));
}

/** The awards, as "🏆 Best Kept Lawn", who got it, and what for. */
export function awardLines(awards: readonly Award[], nameOf: (id: string) => string): { icon: string; name: string; who: string; why: string }[] {
  return awards.map(({ kind, ids, n }) => {
    const { icon, name, why } = AWARDS[kind];
    return { icon, name, who: ids.map(nameOf).join(' and '), why: why(n) };
  });
}

/** The big words in the middle. */
export function bannerText(state: State, mine: MowerView | undefined, wrongWay: boolean): string {
  if (state.phase === 'ready') return state.clock > 0.9 ? String(Math.ceil(state.clock - 1)) : 'Mow!';
  if (state.phase === 'set') return String(Math.max(1, Math.ceil(state.clock)));
  if (state.phase !== 'play') return '';
  if (state.clock < 1.2) return state.age === 0 ? 'Mow!' : 'Go!';
  if (!mine) return '';
  if (mine.finished >= 0) return `${ordinal(mine.place)} place!`;
  if (mine.dunk > 0) return 'Splash!';
  if (state.lastChance >= 0) return `Hurry! ${Math.ceil(state.lastChance)}`;
  return wrongWay ? 'Wrong way!' : '';
}

/** What was in the boost box. */
export const PRIZES: Record<BoostKind, string> = { putt: '💨 Putt-putt!', turbo: '⚡ Turbo!', mega: '🔥 Mega boost!', rocket: '🚀 ROCKET MOWER!' };

/** What just hit you, and whose fault it was. */
export function ouchText(what: Harm, who: string): string {
  switch (what) {
    case 'egg': return `🐣 ${who} hatched something in your way!`;
    case 'lance': return `🏇 ${who} knocked you aside!`;
    case 'lasso': return `🤠 ${who} lassoed you!`;
    case 'hose': return `💦 ${who} soaked the grass!`;
    case 'clippings': return `🌿 ${who} covered you in clippings!`;
    case 'herd': return '🦕 You ran into the herd!';
    case 'dragon': return '🐉 You ran into the dragon!';
    case 'chickens': return '🐔 You ran into the chicken farm!';
    case 'vines': return '👾 The weed grabbed you!';
  }
}

/** What you just did to someone else, or null if it wasn't you. */
export function gotchaText(what: Harm, who: string): string {
  const icon = { egg: '🐣', lance: '🏇', lasso: '🤠', hose: '💦', clippings: '🌿' }[what as string] ?? '';
  const did = { egg: 'tripped', lance: 'knocked over', lasso: 'lassoed', hose: 'soaked', clippings: 'covered' }[what as string] ?? 'got';
  return `${icon} You ${did} ${who}!`;
}

export const lastRace = (state: State) => state.race + 1 >= state.races;

/** Whoever won: this race, or at the end the whole game. */
export function winners(state: State): Result[] {
  const results = state.results ?? [];
  const points = (r: Result) => (lastRace(state) ? r.sum : r.total);
  const best = Math.max(...results.map(points));
  return results.filter((r) => points(r) === best);
}

export function winnerText(state: State, me: string, nameOf: (id: string) => string): string {
  const prize = lastRace(state) ? '' : ` race ${state.race + 1}`;
  if (state.results?.length === 1) return prize ? `That’s${prize} mowed!` : 'All mowed!';
  const names = winners(state).map((r) => (r.id === me ? 'You' : nameOf(r.id)));
  if (names.length > 1) {
    // "You and Dave tie!"
    const sorted = names.sort((a, b) => Number(b === 'You') - Number(a === 'You'));
    return `${sorted.slice(0, -1).join(', ')} and ${sorted.at(-1)} tie${prize}!`;
  }
  return names[0] === 'You' ? `You win${prize}!` : `${names[0] ?? 'Nobody'} wins${prize}!`;
}

export function helpText(using: 'keys' | 'touch' | 'pad'): string {
  if (using === 'pad') return 'Steer with the left stick. R2 (RT) goes and L2 (LT) brakes. Hold ✕ (A) or R1 (RB) in a corner to drift. □ (X) sprays clippings and ○ (B) uses your item.';
  if (using === 'touch') return 'Drag on the left to steer. You go by yourself! Hold Drift in a corner, and let go for a boost. Tap 🌿 to spray clippings and the box to use your item.';
  return 'W A S D or arrow keys to drive. Hold Space in a corner to drift, and let go for a boost. F or click sprays clippings, and E uses your item.';
}
