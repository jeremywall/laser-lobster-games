/** Everything the server and the browser must agree on. */

export interface PlaneView {
  id: string;
  /** An index into FOLDS. */
  fold: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  speed: number;
  vy: number;
  wx: number;
  wy: number;
  wz: number;
  stalled: boolean;
  flung: number;
  /** Seconds until they're printed again, or 0 while they're flying. */
  gone: number;
  /** The checkpoint they'd be printed at: an index into CHECKPOINTS. */
  cp: number;
  /** The furthest along the way they've been. */
  far: number;
  /** Their place right now, from 0. */
  place: number;
  /** Seconds they took to get out of the window, or null if they haven't. */
  out: number | null;
  /** Points over all the races so far. */
  total: number;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
}

/** Something that just happened. Each is sent for a couple of seconds, so none is missed. */
export interface Happening {
  n: number;
  /** When, in the same milliseconds as `State.at`. */
  at: number;
  what: 'boost' | 'crash' | 'shred' | 'print' | 'out';
  who: string;
  /** For `out`, their place, from 0. */
  num?: number;
}

/** How everybody did, the most points first. */
export interface Result {
  id: string;
  /** Points for each race so far. */
  races: number[];
  total: number;
  /** In this race: their place from 0, and how long they took, or how far they got as a share of the way. */
  place: number;
  out: number | null;
  share: number;
}

export interface State {
  phase: 'pick' | 'ready' | 'race' | 'break' | 'over';
  /**
   * When this state was due, in milliseconds since the game began. Ticks run TICK_MS apart on the clock (see pace.ts), but
   * after a long stall the server skips ahead, so browsers space states by this rather than by when they arrived.
   */
  at: number;
  /** Which race this is, from 0, and how many there are. */
  race: number;
  races: number;
  /** Seconds left in this phase. In a race, it drops to LAST_SECONDS when the first plane's out. */
  clock: number;
  /** Seconds this race has been going. */
  time: number;
  /** Whether somebody's out already. */
  last: boolean;
  planes: PlaneView[];
  news: Happening[];
  /** Between races, and at the end. */
  results: Result[] | null;
}

export type Action =
  | { fly: [steer: number, nose: number, easy: 0 | 1]; n: number }
  /** Which fold to be, before each race. */
  | { fold: number };
