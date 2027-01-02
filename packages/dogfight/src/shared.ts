import { TRICK } from './flight.ts';
import type { Plane, Stick, Trick } from './flight.ts';
import type { Missile } from './missiles.ts';
import type { Spot } from './world.ts';

/** Everything the server and the browser must agree on, beside the numbers in tuning.ts. */

/** The buttons in a message, added together. */
export const HELD = { boost: 1, brake: 2, left: 4, right: 8, loop: 16, launch: 32 } as const;
export const ALL_HELD = 63;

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
  /** Missiles left, and how much of the next one is back, 0 to 1. */
  missiles: number;
  reload: number;
  /** Who they're locking on to, and how far that's got. At 1 they can launch. */
  lock: { on: string; full: number } | null;
}

/** A missile in the air (see missiles.ts). */
export type MissileView = Omit<Missile, 'left' | 'turned'>;

/** What happened in a tick. Each goes in one state only, and `n` goes up by one each time. */
export type News = { n: number } & (
  /** A shot, from where it began, and which way it's going. */
  | { what: 'shot'; by: string; from: Spot; way: Spot }
  /** The shot numbered `shot` hit somebody. */
  | { what: 'hit'; by: string; on: string; shot: number }
  /** A missile left. It's in `missiles` from now on, with this number. */
  | { what: 'launch'; by: string; on: string }
  /** The missile numbered `missile` is gone: it hit who it was after, or it popped. */
  | { what: 'pop'; by: string; on: string; missile: number; spot: Spot; hit: boolean }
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
  missiles: MissileView[];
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
