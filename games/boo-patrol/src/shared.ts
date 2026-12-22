import type { Difficulty } from './tuning.ts';

/** Everything the server and the browser must agree on. The numbers are in tuning.ts. */

export type Phase = 'ready' | 'play' | 'lost' | 'over';

/** Where a beam goes: to the ghost it's locked on, to furniture it's shining at, or off into the air. */
export interface BeamView {
  x: number;
  z: number;
  /** The ghost it's locked on, or null. */
  ghost: number | null;
}

export interface PlayerView {
  id: string;
  x: number;
  z: number;
  yaw: number;
  /** Their beam, or null while it's off. */
  beam: BeamView | null;
  /** The number of the trap they're carrying, or null. */
  carrying: number | null;
  /** Seconds of slime left (0 when clean). */
  slimed: number;
  /** Seconds until their beam works again after a blast (0 when it works). */
  shut: number;
  /** How many times each has happened to them this game, so browsers can tell when it does. */
  slimes: number;
  cleans: number;
  blasted: number;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
}

/**
 * What a ghost you can see is up to. Hidden ghosts aren't sent at all: the scanner is how you
 * find them. `warn` is puffing up, about to swoop. `raid` is after a full trap.
 */
export type GhostMood = 'float' | 'flee' | 'warn' | 'swoop' | 'raid';

export interface GhostView {
  id: number;
  x: number;
  z: number;
  yaw: number;
  mood: GhostMood;
  /** How many beams hold it. */
  beams: number;
  /** How tired it is, from 0 to 1. */
  tired: number;
  /** Worn out, so one person can drag it. */
  sleepy: boolean;
}

export type TrapState = 'closed' | 'open' | 'full';

export interface TrapView {
  id: number;
  x: number;
  z: number;
  state: TrapState;
  /** By the van, where it starts. */
  home: boolean;
  carrier: string | null;
  /** A ghost is on its way to open it, or fiddling with its catch: from 0 to 1, or null. */
  raid: number | null;
}

export interface State {
  phase: Phase;
  /** When this state was due, in milliseconds since the game began. Browsers space states by it. */
  at: number;
  /** Seconds left in this phase (0 during play, which has no clock: the fright meter is the clock). */
  clock: number;
  difficulty: Difficulty;
  /** Which try at the floor this is, from 1, and how many there can be. */
  attempt: number;
  tries: number;
  /** Ghosts on this floor, and how many are in the van. */
  ghostsTotal: number;
  banked: number;
  /** From 0 to 100. Full means the crew has lost the floor. */
  fright: number;
  /** Seconds spent on this floor so far. */
  seconds: number;
  players: PlayerView[];
  ghosts: GhostView[];
  traps: TrapView[];
  /** Furniture (by its number in `hides`) shaking because a beam is flushing a ghost out of it. */
  shaking: number[];
  /** Where beams are crossing, and how close each is to a blast, from 0 to 1. */
  sparks: { x: number; z: number; heat: number }[];
  /** How near this player is to a hidden ghost, from 0 (nothing) to 1 (right here). Only theirs. */
  scan: number;
  /** How many times each has happened this game, and where the last blast was. */
  blast: { n: number; x: number; z: number };
  locks: number;
  wriggles: number;
  flushes: number;
  catches: number;
  breakouts: number;
  slides: number;
  opens: number;
  /** The crew won. Only means something once the game is over. */
  won: boolean;
}

/**
 * `move` is [x, z] across the floor, `aim` is where the camera looks and points the beam, and `beam`
 * is whether the beam button is held. `use` does whatever `whatUse` (use.ts) says.
 */
export type Action =
  | { move: [number, number]; aim: number; beam: boolean; n: number }
  | { press: 'use'; aim: number };
