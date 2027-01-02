import type { PadItem, WeaponId } from './weapons.ts';

/** Everything the server and the browser must agree on, beside the numbers in tuning.ts. */

/** How many different cars there are. */
export const KINDS = 6;

/** The buttons in a drive message, added together. */
export const HELD = { turbo: 1, drift: 2, fire: 4 } as const;

export interface CarView {
  id: string;
  /** Which of the six cars it is (see `CARS` in bodies.ts). They only look different. */
  kind: number;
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
  /** Seconds left of sliding on hairspray, and how fast a magnet's dragging it (see Body). */
  slip: number;
  pullX: number;
  pullZ: number;
  /** Who its magnet is pulling. */
  pulls: string | null;
  /** Seconds until the boombox on its roof goes off, or 0. */
  charge: number;
  weapon: WeaponId | null;
  /** Uses left of the weapon. */
  uses: number;
  score: number;
  /** How many hard crashes it's had, and how fast the last one closed. */
  crashes: number;
  hit: number;
  /** How many times it's been hurt by a weapon, and how many times its own have hurt somebody. */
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
  how: How;
}

/** What wrecked somebody: a weapon, or a plain ram. */
export type How = WeaponId | 'ram';

/** Something that went off, for the show. */
export interface Boom {
  n: number;
  what: 'mine' | 'missile' | 'blast';
  by: string;
  x: number;
  y: number;
  z: number;
}

/** What somebody's called at the end, and what they did to earn it. */
export interface Title { id: string; title: string; why: string }

/** [id, whose, x, y, z, yaw, climb in radians] */
export type BoltView = [number, string, number, number, number, number, number];

/** The same, and who it's going for. */
export type MissileView = [...BoltView, string | null];
/** [id, whose, x, y, z, whether it's armed] */
export type DropView = [number, string, number, number, number, boolean];

export interface State {
  /** The seed for this game's music, so everyone hears the same tune (see tune.ts). */
  tune: number;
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
  pads: (PadItem | null)[];
  bolts: BoltView[];
  missiles: MissileView[];
  mines: DropView[];
  puddles: DropView[];
  /** The last few things that went off, oldest first. */
  booms: Boom[];
  /** The last few wrecks, oldest first. */
  wrecks: Wreck[];
  /** Everyone in front. More than one is a tie. */
  leaders: string[];
  /** Everyone's title, once the fight's over. */
  titles: Title[];
}

/** Steering and gas, the buttons held (`HELD`), and a number that goes up with every message. */
export type Action = { drive: [steer: number, gas: number, held: number]; n: number };
