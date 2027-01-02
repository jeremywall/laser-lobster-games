import { TRICK } from './flight.ts';
import type { Plane, Stick, Trick } from './flight.ts';
import type { Spot } from './world.ts';

/** Everything the server and the browser must agree on, beside the numbers in tuning.ts. */

/** The buttons in a message, added together. */
export const HELD = { boost: 1, brake: 2, left: 4, right: 8, loop: 16 } as const;
export const ALL_HELD = 31;

const trickIn = (held: number): Trick =>
  held & HELD.loop ? TRICK.loop : held & HELD.left ? TRICK.left : held & HELD.right ? TRICK.right : TRICK.none;

export const stickFrom = (steer: number, climb: number, held: number): Stick => ({
  steer, climb, boost: (held & HELD.boost) !== 0, brake: (held & HELD.brake) !== 0, trick: trickIn(held),
});

export interface PlaneView extends Plane {
  id: string;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
  /** What's left of 100. */
  health: number;
  /** Takedowns. */
  score: number;
  /** Seconds until they're back, or 0 if they're flying. */
  out: number;
  /** Seconds that nothing hurts them for, after coming back. */
  safe: number;
}

/** What happened in a tick. Each goes in one state only, and `n` goes up by one each time. */
export type News = { n: number } & (
  /** A shot, from where it began, and which way it's going. */
  | { what: 'shot'; by: string; from: Spot; way: Spot }
  /** The shot numbered `shot` hit somebody. */
  | { what: 'hit'; by: string; on: string; shot: number }
  /** Somebody was taken down. Nobody gets it if `by` is null. */
  | { what: 'down'; by: string | null; on: string }
);

export interface State {
  phase: 'ready' | 'play' | 'done';
  /**
   * When this state was due, in milliseconds since the round began. Browsers space states by this
   * rather than by when they arrived (see pace.ts in the game SDK).
   */
  at: number;
  /** Seconds left in this phase. */
  clock: number;
  planes: PlaneView[];
  news: News[];
  /** Once it's over, everyone with the most takedowns. */
  winners: string[];
}

/**
 * A shot as the browser sends it: where it began, which way, and the time (`at`) of the state its
 * player was looking at, so that hits can be judged by what they saw.
 */
export type SentShot = [x: number, y: number, z: number, dx: number, dy: number, dz: number, saw: number];

/** Steering, climbing, the buttons held (`HELD`), a number that goes up with every message, and any shots since the last. */
export type Action = { fly: [steer: number, climb: number, held: number]; n: number; shots?: SentShot[] };
