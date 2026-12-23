import type { Controls } from './controls.ts';
import type { PlaneView, Result, State } from './shared.ts';

/** What the screen says, worked out from the state, so the tests can read it without a browser. */

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const placeText = (place: number) => ['1st', '2nd', '3rd'][place] ?? `${place + 1}th`;

export const timeText = (seconds: number) => `${Math.floor(seconds / 60)}:${(Math.floor(seconds * 10) / 10 % 60).toFixed(1).padStart(4, '0')}`;

/** The big words in the middle. */
export function bannerText(state: State, mine: PlaneView | undefined): string {
  if (state.phase === 'ready') return String(Math.max(1, Math.ceil(state.clock)));
  if (state.phase !== 'race') return '';
  if (state.time < 1.1) return 'Fly!';
  if (mine?.out != null) return `Out in ${placeText(mine.place)}!`;
  return state.last && state.clock <= 5 && state.clock > 0 ? String(Math.ceil(state.clock)) : '';
}

/** The clock in the corner: how long you've been flying, and how long's left once somebody's out. */
export const clockText = (state: State) => (state.phase !== 'race' ? '0:00' : state.last ? `0:${String(Math.ceil(state.clock)).padStart(2, '0')}` : timeText(state.time).slice(0, -2));

/** A hint about how you're flying, or nothing. */
export function warningText(plane: { stalled: boolean; speed: number; y: number }, fold: number, ball: number): string {
  if (fold === ball) return '';
  if (plane.stalled) return 'Stalling! Nose down';
  return '';
}

/** How to play, for whatever you're playing with. */
export function helpText(using: Controls['using'], flipped: boolean): string {
  const [up, down] = flipped ? ['S', 'W'] : ['W', 'S'];
  const [stickUp, stickDown] = flipped ? ['down', 'up'] : ['up', 'down'];
  if (using === 'pad') return `Left stick steers · ${stickUp} for nose up · ${stickDown} for nose down`;
  if (using === 'touch') return `Drag your thumb to steer · ${stickUp} for nose up · ${stickDown} for nose down`;
  return `A and D steer · ${up} for nose up · ${down} for nose down`;
}

/** Whoever has the most points. More than one is a tie. */
export function winners(results: readonly Pick<Result, 'id' | 'total'>[]): string[] {
  const most = Math.max(0, ...results.map((r) => r.total));
  return most === 0 ? [] : results.filter((r) => r.total === most).map((r) => r.id);
}

export function boardTitle(state: State, me: string, nameOf: (id: string) => string): string {
  const results = state.results ?? [];
  const called = (id: string) => (id === me ? 'You' : nameOf(id));
  if (state.phase === 'break') {
    const first = results.find((r) => r.place === 0);
    if (!first) return `Race ${state.race + 1} is over!`;
    return first.out === null ? `Race ${state.race + 1}: ${called(first.id)} got the furthest!` : `Race ${state.race + 1}: ${called(first.id)} got out first!`;
  }
  const best = winners(results).map(called);
  if (best.length === 0) return 'That’s all the races!';
  if (best.length > 1) return `✈️ ${best.slice(0, -1).join(', ')} and ${best.at(-1)} tie!`;
  return best[0] === 'You' ? '✈️ You win! Top of the paper pile!' : `✈️ ${best[0]} wins! Top of the paper pile!`;
}

/** How somebody did in the race just gone: their time, or how far they got. */
export const resultText = (r: Result) => (r.out !== null ? timeText(r.out) : `${Math.round(r.share * 100)}% there`);
