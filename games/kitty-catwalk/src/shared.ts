import type { ThemeId } from './items.ts';
import type { PartId, PerPart } from './parts.ts';
import { EXACT_POINTS, ROUNDS, STAR_SHARES } from './tuning.ts';
import { PARTS } from './parts.ts';

/** What the server and the browser both know about, and the messages between them. */

/**
 * - `theme`: the theme, the clue and who has which parts.
 * - `dress`: everyone picks, blind.
 * - `walk`: the finished cat walks out.
 * - `reveal`: the secret outfit comes out beside it, and the points are counted.
 * - `over`: the team's total and stars.
 */
export type Phase = 'theme' | 'dress' | 'walk' | 'reveal' | 'over';

export interface MyPart {
  part: PartId;
  /** Six item ids, in the order to show them. */
  choices: string[];
  /** What you've tried on, which can change until you're done. */
  pick: string | null;
}

export interface TeamMate {
  id: string;
  parts: PartId[];
  done: boolean;
}

/** One part of the finished outfit. */
export interface Worn {
  item: string;
  /** Who dressed it. */
  by: string;
  /** The game picked it, because they ran out of time. */
  random: boolean;
}

export interface State {
  phase: Phase;
  /** From 0. */
  round: number;
  theme: ThemeId;
  clue: string;
  /** Milliseconds left in this phase. While dressing it's your own time, and 0 once you're done. */
  left: number;
  team: TeamMate[];
  /** Your parts, only while dressing. */
  mine: MyPart[] | null;
  /** From the walk on. */
  outfit: PerPart<Worn> | null;
  /** From the reveal on. */
  secret: PerPart<string> | null;
  points: PerPart<number> | null;
  /** The team's points for each round revealed so far. */
  scores: number[];
  /** 1 to 5, once it's over. */
  stars: number | null;
}

export type Action =
  /** Try an item on. `round` keeps a late tap out of the next round. */
  | { pick: { round: number; part: PartId; item: string } }
  | { done: number };

export const MOST_POINTS = ROUNDS * PARTS.length * EXACT_POINTS;

/** The team's star rating, 1 to 5. */
export function starsFor(total: number): number {
  return 1 + STAR_SHARES.filter((share) => total >= share * MOST_POINTS).length;
}
