import type { Coat } from './coats.ts';
import type { ThemeId } from './items.ts';
import type { PartId, PerPart } from './parts.ts';
import { EXACT_POINTS, ROUNDS, STAR_SHARES, WIN_STARS } from './tuning.ts';
import { PARTS } from './parts.ts';
import type { StarTitle, TeamTitle } from './titles.ts';

/** What the server and the browser both know about, and the messages between them. */

/** The two games, picked in the lobby. The option's values in `manifest.ts`. */
export type Mode = 'mystery' | 'style';

// --- Mystery Makeover ---

/**
 * - `theme`: the theme, the clue and who has which parts.
 * - `dress`: everyone picks, blind.
 * - `walk`: the finished cat walks out.
 * - `reveal`: the secret outfit comes out beside it, and the points are counted.
 * - `over`: the team's total, stars and titles.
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

export interface MysteryState {
  mode: 'mystery';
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
  /** The silly titles, once it's over. Tied players share one. */
  titles: TeamTitle[] | null;
}

// --- Style Contest ---

/**
 * - `theme`: the theme.
 * - `dress`: everyone dresses their own cat.
 * - `runway`: the cats strut out one by one, without saying whose they are.
 * - `vote`: everyone picks a favorite.
 * - `results`: whose cat was whose, and the votes.
 * - `over`: everyone's points and titles, and who won.
 */
export type ContestPhase = 'theme' | 'dress' | 'runway' | 'vote' | 'results' | 'over';

/** A cat that's ready for the runway. */
export interface Entry {
  items: PerPart<string>;
  coat: Coat;
}

export interface ContestState {
  mode: 'style';
  phase: ContestPhase;
  /** From 0. */
  round: number;
  theme: ThemeId;
  /** Milliseconds left in this phase. */
  left: number;
  /** Everyone still here. `done` is done dressing, or has voted. */
  players: { id: string; points: number; done: boolean }[];
  /** Your own cat so far, until the show starts. */
  mine: { items: Partial<PerPart<string>>; coat: Coat } | null;
  /** Every cat, in the order they walk, from the runway on. A vote is a place in this list. */
  cats: Entry[] | null;
  /** Which of `cats` is yours, so you know you can't vote for it. */
  yours: number | null;
  vote: number | null;
  /** For each of `cats`, whose it was. Only once the votes are in. */
  results: { by: string; votes: number }[] | null;
  /** Once it's over. */
  winners: readonly string[] | null;
  /** One each for everyone still here, once it's over. */
  titles: StarTitle[] | null;
}

export type State = MysteryState | ContestState;

/** What a browser sends. `round` keeps a late tap out of the next round. */
export type Action =
  /** Try an item on. */
  | { pick: { round: number; part: PartId; item: string } }
  | { done: number }
  /** Style Contest only, from here on. */
  | { coat: { round: number } & Coat }
  | { vote: { round: number; cat: number } };

// --- The team's score in Mystery Makeover ---

export const MOST_POINTS = ROUNDS * PARTS.length * EXACT_POINTS;

export const MOST_STARS = STAR_SHARES.length + 1;

/** The team's star rating, 1 to 5. */
export function starsFor(total: number): number {
  return 1 + STAR_SHARES.filter((share) => total >= share * MOST_POINTS).length;
}

/** Whether that many stars earn the team a win. */
export const earnsWin = (stars: number) => stars >= WIN_STARS;
