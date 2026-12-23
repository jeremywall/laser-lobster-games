/** Everything the server and the browser must agree on. */
import type { SnackKind } from './snacks.ts';

export interface GullView {
  id: string;
  /** An index into HATS. */
  hat: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  vy: number;
  /** Seconds left of tumbling. */
  tumble: number;
  /** Seconds until someone can bump them again. */
  safe: number;
  sway: number;
  /** The snack they're carrying, or -1. */
  held: SnackKind | -1;
  /** 1 while they're flapping, and -1 while they're diving. */
  wings: number;
  /** Which place on the pier their nest has. */
  nest: number;
  /** What they've brought home this round, oldest first: a digit for each snack. */
  haul: string;
  /** Points this round, and over all of them so far. */
  round: number;
  total: number;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
}

/** A snack: its id, what it is, and which of SPOTS it's at, or -1 and where it is if it's been dropped. */
export type SnackView = [id: number, kind: SnackKind, spot: number] | [id: number, kind: SnackKind, spot: -1, x: number, y: number, z: number, left: number];

/** Something that just happened. Each is sent for a couple of seconds, so none is missed. */
export interface Happening {
  n: number;
  /** When, in the same milliseconds as `State.at`. */
  at: number;
  what: 'steal' | 'catch' | 'home' | 'bump' | 'drop';
  /** Whoever did it. For a drop, whoever let go. */
  who: string;
  /** The snack, or -1 if there wasn't one. */
  kind: SnackKind | -1;
  /** For `steal`, the person who was robbed: an index into PEOPLE. For `home`, the points. */
  num?: number;
  /** For `bump`, who was hit. */
  whom?: string;
}

/** How everybody did, the most points first. */
export interface Result { id: string; rounds: number[]; total: number }

export interface State {
  phase: 'pick' | 'ready' | 'play' | 'break' | 'over';
  /**
   * When this state was due, in milliseconds since the game began. Ticks run TICK_MS apart on the clock (see pace.ts), but
   * after a long stall the server skips ahead, so browsers space states by this rather than by when they arrived.
   */
  at: number;
  /** Which round this is, from 0, and how many there are. */
  round: number;
  rounds: number;
  /** Seconds left in this phase. */
  clock: number;
  /** Seconds the beach has been going, which says where the walkers are. */
  time: number;
  gulls: GullView[];
  snacks: SnackView[];
  news: Happening[];
  /** Between rounds, and at the end. */
  results: Result[] | null;
}

export type Action =
  | { fly: [steer: number, push: number, flap: 0 | 1, dive: 0 | 1]; n: number }
  /** Let go of your snack. */
  | { press: 'drop' }
  /** Which hat to wear, before the first round. */
  | { hat: number };
