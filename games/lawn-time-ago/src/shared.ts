/** Everything the server and the browser must agree on. */
import type { Cuts } from './lawn.ts';

export interface MowerView {
  id: string;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  /** The slide from a bump, in units/s, fading away. */
  kx: number;
  kz: number;
  /** Sliding round a corner: -1 left, 1 right, 0 not. */
  drift: number;
  /** How much boost the slide has earned (see `chargeLevel`). */
  charge: number;
  /** Seconds of boost left. */
  boost: number;
  /** Seconds until they come out of the storm. They aren't on the track until then. */
  hold: number;
  /** Seconds left in the pond. */
  dunk: number;
  /** How many hard bumps this mower has had; when it goes up, browsers play a bump. */
  bumps: number;
  /** How hard the last bump was (closing speed, units/s). */
  hit: number;
  /** 1 is in front. */
  place: number;
  /** Squares of grass they've cut all race. */
  cut: number;
  /** Seconds into the race when they finished, or -1. */
  finished: number;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
}

export interface Result {
  id: string;
  place: number;
  cut: number;
  /** Points for the place, for the grass, and in all. */
  forPlace: number;
  forGrass: number;
  total: number;
}

/** News of the lawn: every square cut since the last state this player was sent. */
export interface LawnView {
  /** How many squares had been cut before these, and now. */
  from: number;
  rev: number;
  cuts: Cuts;
}

export interface State {
  phase: 'ready' | 'play' | 'storm' | 'done';
  /**
   * When this state was due, in milliseconds since the round began. Ticks run TICK_MS apart
   * on the clock (see pace.ts), but after a long stall the server skips ahead, so browsers
   * space states by this rather than by counting them or by when they arrived.
   */
  at: number;
  /** An index into AGES. During the storm it's still the one that's ending. */
  age: number;
  /** Seconds left in `ready`, `storm` and `done`; seconds since this age began in `play`. */
  clock: number;
  /** Seconds left to finish, once someone has; otherwise -1. */
  lastChance: number;
  mowers: MowerView[];
  /** Who mowed each of SPOTS, or null. */
  spots: (string | null)[];
  lawn: LawnView;
  /** The numbers `lawn.cuts` uses for people: everyone who started, in order. */
  crew: string[];
  /** Best first, once the race is over. */
  results: Result[] | null;
}

export type Action =
  | { drive: [steer: number, gas: number, drift: 0 | 1]; n: number }
  /** This browser has only this many squares, and has missed some since. */
  | { lawn: number };
