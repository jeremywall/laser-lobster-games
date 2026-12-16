/** Everything the server and the browser must agree on. */

/** The sea is a square in made-up units, with the iceberg in the middle. Screens scale it to fit. */
export const SIZE = 100;
export const CENTER = SIZE / 2;
export const TICK_MS = 50;

/** How big a lobster is. */
export const RADIUS = 3.5;

export interface PlayerView {
  id: string;
  x: number;
  y: number;
  /** Which way they face, in radians. Shoves go this way. */
  angle: number;
  /** Still on the ice. */
  alive: boolean;
  /** Rounds won. */
  score: number;
  /** How full their shove is, 0 to 1, while they hold the button. -1 when they aren't. */
  charge: number;
  /** In the middle of a shove. */
  shoving: boolean;
}

export interface State {
  phase: 'ready' | 'sumo' | 'roundOver' | 'done';
  /**
   * When this state was due, in ms since the game began. Browsers space states by this,
   * not by when they arrive, which bunches up on slow laptops.
   */
  at: number;
  /** Seconds left in this phase. Counts up during sumo. */
  clock: number;
  round: number;
  /** Most rounds there can be. */
  rounds: number;
  /** Rounds you need to win the game. */
  toWin: number;
  /** The iceberg's radius right now. */
  berg: number;
  players: PlayerView[];
  /** Who won the last round, or null for nobody. */
  roundWinner: string | null;
  /** Counts hard bumps, so browsers know when to thud. */
  bumps: number;
}

export type Action = { dir: [number, number] } | { charge: true } | { shove: true };

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
