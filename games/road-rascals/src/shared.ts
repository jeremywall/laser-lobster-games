/** Everything the server and the browser must agree on. */

export const TICK_MS = 50;
export const LAPS = 3;
/** Seconds of countdown before the lights go green. */
export const READY_SECONDS = 4;
/** Seconds left for everyone else once the first kart finishes. */
export const LAST_CHANCE_SECONDS = 25;
/** The race stops here even if nobody finishes. */
export const MAX_RACE_SECONDS = 300;
export const DONE_SECONDS = 7;

export type Item = 'boost' | 'banana' | 'shield';
export const ITEMS: Item[] = ['boost', 'banana', 'shield'];

/** The wacky vehicles, in the order `KartView.vehicle` counts them. Drawn in `vehicles.ts`. */
export const VEHICLES = [
  'bathtub', 'hot dog', 'giant shoe', 'toaster', 'shopping cart',
  'rubber duck', 'armchair', 'teacup', 'bumper car', 'rocket',
] as const;

export interface KartView {
  id: string;
  /** Which vehicle they drive (an index into VEHICLES). Only looks; it never changes how they drive. */
  vehicle: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  /** The slide from a bump, in units/s, fading away. */
  kx: number;
  kz: number;
  /** How many hard bumps this kart has had; when it goes up, browsers play a bump. */
  bumps: number;
  /** How hard the last bump was (closing speed, units/s). */
  hit: number;
  /** Seconds of speed boost left. */
  boost: number;
  /** Seconds of spinning out left. */
  slip: number;
  /** A shield is up. */
  shield: boolean;
  /** 1 to LAPS while racing, LAPS + 1 once over the line. */
  lap: number;
  /** 1 is in front. */
  place: number;
  /** Seconds into the race when they crossed the line, or -1. */
  finished: number;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
}

export interface State {
  phase: 'ready' | 'play' | 'done';
  /**
   * When this state was due, in milliseconds since the round began. Ticks run TICK_MS apart
   * on the clock (see pace.ts), but after a long stall the server skips ahead, so browsers
   * space states by this rather than by counting them or by when they arrived.
   */
  at: number;
  /** Seconds left in `ready` and `done`; seconds raced in `play`. */
  clock: number;
  /** Seconds left to finish, once someone has; otherwise -1. */
  lastChance: number;
  karts: KartView[];
  /** Item boxes that are waiting to come back. */
  taken: number[];
  /** [x, z] of each banana on the road. */
  bananas: [number, number][];
  /** What you're holding. Other players' items are never sent. */
  held: Item | null;
}

export type Action =
  | { drive: [number, number]; n: number }
  | { press: 'item' };
