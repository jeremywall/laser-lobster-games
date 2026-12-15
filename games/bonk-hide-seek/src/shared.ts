/**
 * Everything the server and the browser must agree on.
 * During the countdown the seeker is told about nobody else, so they can't see where the
 * hiders run to.
 */

export const TICK_MS = 50;
export const GAME_SECONDS = 150;
/** How close you must be to hop on a motorcycle. */
export const MOUNT_REACH = 3.2;
export const BONK_REACH = 3;

/** `fly` is tumbling through the air, and `dizzy` is sitting down with stars. */
export type Mode = 'walk' | 'ride' | 'fly' | 'dizzy';

export interface PlayerView {
  id: string;
  mode: Mode;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  speed: number;
  /** Looking for hiders. Everyone who gets tagged becomes one. */
  seeker: boolean;
  /** Swinging a boxing glove right now. */
  bonking: boolean;
  /** Just got up, so nothing can knock them over yet. */
  safe: boolean;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
}

/** [x, y, z, yaw] */
export type Place = [number, number, number, number];

export interface State {
  phase: 'ready' | 'play' | 'done';
  /**
   * When this state was due, in milliseconds since the round began. Ticks run TICK_MS apart
   * on the clock (see pace.ts), but after a long stall the server skips ahead, so browsers
   * space states by this rather than by counting them or by when they arrived.
   */
  at: number;
  /** Hiders still free, for the score. */
  free: number;
  /** Seconds left in this phase. */
  clock: number;
  players: PlayerView[];
  /** [x, z, yaw] for each car. */
  cars: [number, number, number][];
  /** Motorcycles nobody is riding. */
  bikes: Place[];
  /** Who won, once the round is over. Hiders if any are left, otherwise the seekers. */
  winners: string[];
}

/**
 * `move` is [x, z] across the ground when walking, and [steer, gas] when riding.
 * `ride` says which one was meant, in case it crosses with hopping on or off.
 */
export type Action =
  | { move: [number, number]; ride: boolean; n: number }
  | { press: 'jump' | 'bonk' | 'bike' };
