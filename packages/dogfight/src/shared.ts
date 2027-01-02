import { TRICK } from './flight.ts';
import type { Plane, Stick, Trick } from './flight.ts';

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
}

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
}

/** Steering, climbing, the buttons held (`HELD`), and a number that goes up with every message. */
export type Action = { fly: [steer: number, climb: number, held: number]; n: number };
