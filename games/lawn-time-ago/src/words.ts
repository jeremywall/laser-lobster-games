import { changes, SPOTS } from './history.ts';
import type { History } from './history.ts';
import type { MowerView, State } from './shared.ts';

/** What the screen says, worked out from the state, so the tests can read it without a browser. */

export const ordinal = (n: number) => `${n}${['th', 'st', 'nd', 'rd'][n % 100 > 10 && n % 100 < 14 ? 0 : n % 10] ?? 'th'}`;

/** What changed, for the storm: "Dave mowed the sapling: the shortcut stays open". */
export function changeLines(age: number, history: History, nameOf: (id: string) => string): { icon: string; who: string; text: string }[] {
  return changes(age, history).map(({ spot, icon, by, text }) => {
    const { name, age: from } = SPOTS[spot]!;
    if (from < age) return { icon, who: `Nobody ever mowed ${name}`, text };
    return { icon, who: `${by ? nameOf(by) : 'Nobody'} mowed ${name}`, text };
  });
}

/** The big words in the middle. */
export function bannerText(state: State, mine: MowerView | undefined, wrongWay: boolean): string {
  if (state.phase === 'ready') return state.clock > 0.9 ? String(Math.ceil(state.clock - 1)) : 'Mow!';
  if (state.phase !== 'play') return '';
  if (state.age === 0 && state.clock < 1.2) return 'Mow!';
  if (!mine) return '';
  if (mine.finished >= 0) return `${ordinal(mine.place)} place!`;
  if (mine.dunk > 0) return 'Splash!';
  if (state.lastChance >= 0) return `Hurry! ${Math.ceil(state.lastChance)}`;
  return wrongWay ? 'Wrong way!' : '';
}

export function winnerText(state: State, me: string, nameOf: (id: string) => string): string {
  const results = state.results ?? [];
  if (results.length === 1) return 'All mowed!';
  const best = results[0]?.total;
  const winners = results.filter((r) => r.total === best).map((r) => (r.id === me ? 'You' : nameOf(r.id)));
  if (winners.length > 1) {
    // "You and Dave tie!"
    const sorted = winners.sort((a, b) => Number(b === 'You') - Number(a === 'You'));
    return `${sorted.slice(0, -1).join(', ')} and ${sorted.at(-1)} tie!`;
  }
  return winners[0] === 'You' ? 'You win!' : `${winners[0] ?? 'Nobody'} wins!`;
}

export function helpText(using: 'keys' | 'touch' | 'pad'): string {
  if (using === 'pad') return 'Steer with the left stick. R2 (RT) goes and L2 (LT) brakes. Hold ✕ (A) or R1 (RB) in a corner to drift.';
  if (using === 'touch') return 'Drag on the left to steer. You go by yourself! Hold Drift in a corner, and let go for a boost.';
  return 'W A S D or arrow keys to drive. Hold Space in a corner to drift, and let go for a boost.';
}
