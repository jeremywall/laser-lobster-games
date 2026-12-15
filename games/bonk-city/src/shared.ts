/** Everything the server and the browser must agree on. */

export const TICK_MS = 50;
export const GAME_SECONDS = 180;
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
  coins: number;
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
   * When the server made this state, in its own milliseconds, so browsers can space states
   * by when they were made rather than when they arrived. Real time, not ticks times TICK_MS:
   * the server's timer runs late (about 62 ms a tick on Windows) and never catches up.
   */
  at: number;
  /** Seconds left in this phase. */
  clock: number;
  players: PlayerView[];
  /** [x, z, yaw] for each car. */
  cars: [number, number, number][];
  /** Motorcycles nobody is riding. */
  bikes: Place[];
  /** Which of the city's coins are waiting to come back. */
  taken: number[];
  /** Coins that got knocked out of someone: [id, x, y, z]. */
  dropped: Place[];
}

/**
 * `move` is [x, z] across the ground when walking, and [steer, gas] when riding.
 * `ride` says which one was meant, in case it crosses with hopping on or off.
 */
export type Action =
  | { move: [number, number]; ride: boolean; n: number }
  | { press: 'jump' | 'bonk' | 'bike' };
