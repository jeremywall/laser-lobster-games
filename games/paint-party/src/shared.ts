/** Everything the server and the browser must agree on. */

/** The floor is a grid of tiles. Positions are in made-up units; screens scale them to fit. */
export const COLS = 24;
export const ROWS = 16;
export const TILE = 5;
export const WIDTH = COLS * TILE;
export const HEIGHT = ROWS * TILE;
export const TICK_MS = 50;

export const RADIUS = 2.5;
/** Units a second. */
export const SPEED = 22;
export const DASH_SPEED = 64;
/** Seconds a dash lasts, and from one dash to the next. */
export const DASH_TIME = 0.25;
export const DASH_COOLDOWN = 1.5;

/** A tile nobody has painted. Painted tiles hold the painter's slot, '0' to '7'. */
export const BLANK = '.';

export interface PlayerView {
  id: string;
  x: number;
  y: number;
  /** Which way they face, in radians. */
  angle: number;
  dashing: boolean;
  /** Seconds until they can dash again. */
  dashIn: number;
  /** How many tiles are theirs. */
  tiles: number;
}

export interface State {
  phase: 'ready' | 'paint' | 'done';
  /**
   * When this state was due, in ms since the game began. Browsers space states by this,
   * not by when they arrive, which bunches up on slow laptops.
   */
  at: number;
  /** Seconds left in this phase. */
  clock: number;
  /** Player ids by slot. A slot's digit marks its tiles in `floor`. Never changes. */
  slots: string[];
  players: PlayerView[];
  /** One character per tile, row by row: BLANK or a slot digit. */
  floor: string;
}

export type Action = { dir: [number, number] } | { dash: true };

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Moves something and keeps it on the floor. */
export function move(p: { x: number; y: number }, vx: number, vy: number, dt: number) {
  p.x = clamp(p.x + vx * dt, RADIUS, WIDTH - RADIUS);
  p.y = clamp(p.y + vy * dt, RADIUS, HEIGHT - RADIUS);
}

/** The tile under a spot, as an index into `floor`. */
export function tileAt(x: number, y: number): number {
  const col = clamp(Math.floor(x / TILE), 0, COLS - 1);
  const row = clamp(Math.floor(y / TILE), 0, ROWS - 1);
  return row * COLS + col;
}

/** Every tile a straight path passes over, start and end included. */
export function tilesAlong(x1: number, y1: number, x2: number, y2: number): number[] {
  const steps = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1)));
  const tiles = new Set<number>();
  for (let i = 0; i <= steps; i++) {
    tiles.add(tileAt(x1 + ((x2 - x1) * i) / steps, y1 + ((y2 - y1) * i) / steps));
  }
  return [...tiles];
}
