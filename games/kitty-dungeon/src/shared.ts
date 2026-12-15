/** Everything the server and the browser must agree on, apart from the maze itself (maze.ts). */

export const TICK_MS = 50;
/** Rooms across and down. */
export const MAZE_SIZE = 9;
/** Radians a second, for people turning with the arrow keys. */
export const TURN_SPEED = 2.4;
/** Seconds your lantern blazes, and how long from lighting it until it can blaze again. */
export const GLOW_LASTS = 4;
export const GLOW_RECHARGE = 14;

/** How each kitten looks. The browser draws them. */
export const KITTEN_LOOKS = ['ginger', 'grey', 'black', 'calico', 'white', 'tabby'] as const;
export type KittenLook = (typeof KITTEN_LOOKS)[number];

export interface PlayerView {
  id: string;
  x: number;
  z: number;
  /** Which way they face. 0 is +z, and turning left adds to it. */
  yaw: number;
  walking: boolean;
  /** Their lantern is blazing. */
  glow: boolean;
  /** A kitten just pounced on them, and they're frozen to the spot. */
  startled: boolean;
}

/** A kitten that has already pounced on you, now sitting there looking pleased with itself. */
export interface KittenView { id: number; x: number; z: number; look: KittenLook }

export interface State {
  phase: 'ready' | 'explore' | 'done';
  /**
   * When this state was due, in ms since the game began. Browsers space states by this,
   * not by when they arrive, which bunches up on slow laptops.
   */
  at: number;
  /** Seconds left while getting ready or at the end. Counts up while exploring. */
  clock: number;
  /** Seconds until the game gives up and the nearest to the exit wins. */
  timeLeft: number;
  /** Builds the maze with buildMaze(seed, MAZE_SIZE). */
  seed: number;
  /** Past the hint time, so the browser shows which way the exit is. */
  hint: boolean;
  players: PlayerView[];
  /** Only the kittens that have pounced on you: the rest are still hiding. */
  kittens: KittenView[];
  /** The kitten pouncing on you right now. */
  scare: { id: number; look: KittenLook; left: number } | null;
  /** Seconds until your lantern can blaze again. */
  glowIn: number;
  /** The last move of yours the server has heard, so the browser can time its answers. */
  seen: number;
  /** Who escaped, or who got nearest if time ran out. Empty until the end. */
  winners: string[];
  /** Everyone who actually got out. */
  escaped: string[];
}

export type Action =
  /** forward: 1 is walk, -1 is back up. yaw is where you're looking. n counts up with each one. */
  | { move: number; yaw: number; n: number }
  | { glow: true };
