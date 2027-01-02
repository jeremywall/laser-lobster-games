import type { WeaponId } from './weapons.ts';

/** Everything the server and the browser must agree on, beside the numbers in tuning.ts. */

/** The buttons in a drive message, added together. */
export const HELD = { turbo: 1, drift: 2, fire: 4 } as const;

export interface CarView {
  id: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  roll: number;
  spin: number;
  /** Seconds left on its roof. */
  roof: number;
  air: number;
  turbo: number;
  boosting: boolean;
  drifting: boolean;
  health: number;
  /** Seconds until it's back, or 0 while it's driving. */
  wrecked: number;
  /** Seconds it still can't be hurt. */
  safe: number;
  weapon: WeaponId | null;
  /** Uses left of the weapon. */
  uses: number;
  score: number;
  /** How many hard crashes it's had, and how fast the last one closed. */
  crashes: number;
  hit: number;
  /** How many times it's been hurt by a shot, and how many shots of its own have hit somebody. */
  shot: number;
  landed: number;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
}

/** A wreck, for the list of who wrecked whom. */
export interface Wreck {
  n: number;
  who: string;
  /** Who gets it, or null if they wrecked themselves. */
  by: string | null;
  /** 2 in the last 30 seconds. */
  worth: number;
}

/** [id, whose, x, y, z, yaw, climb in radians] */
export type BoltView = [number, string, number, number, number, number, number];

export interface State {
  phase: 'ready' | 'play' | 'done';
  /**
   * When this state was due, in milliseconds since the round began. Browsers space states by this
   * rather than by when they arrived (see pace.ts in the game SDK).
   */
  at: number;
  /** Seconds left in this phase. */
  clock: number;
  cars: CarView[];
  /** What's on each pad, or null while it refills. */
  pads: (WeaponId | null)[];
  bolts: BoltView[];
  /** The last few wrecks, oldest first. */
  wrecks: Wreck[];
  /** Everyone in front. More than one is a tie. */
  leaders: string[];
}

/** Steering and gas, the buttons held (`HELD`), and a number that goes up with every message. */
export type Action = { drive: [steer: number, gas: number, held: number]; n: number };
