/** Everything the server and the browser must agree on. */
import type { Award } from './awards.ts';
import type { Surprise } from './surprise.ts';

export interface PlaneView {
  id: string;
  /** An index into FOLDS. */
  fold: number;
  /** An index into PAPERS. */
  paper: number;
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
  /** How crumpled they are, from 0 (flat) to 3, and the seconds left of being soggy and nose-heavy. */
  crumple: number;
  soggy: number;
  heavy: number;
  /** Seconds left with a sticky note in their face. */
  stuck: number;
  /** Seconds until they can be hit again. */
  safe: number;
  /** The supply they're holding, an index into SUPPLIES, or null. */
  holds: number | null;
  /** Seconds until they're printed again, or 0 while they're flying. */
  gone: number;
  /** The checkpoint they'd be printed at: an index into the office's checkpoints. */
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
  what:
    | 'boost' | 'crash' | 'shred' | 'print' | 'out'
    /** Crumpled, taped flat again, splashed with coffee, dried off, or hit by a sheet of paper. */
    | 'crumple' | 'tape' | 'splash' | 'dry' | 'sheet'
    /** Flew through a switch. */
    | 'switch'
    /** Found a supply or an empty drawer, threw what they had, had nobody near to throw it at, or were hit by one. */
    | 'find' | 'empty' | 'throw' | 'nobody' | 'hit'
    /** Swung at by the boss's putter, batted by the cat, or gobbled up by the vacuum. */
    | 'putt' | 'bat' | 'vacuum'
    /** A surprise is about to start. It isn't about anybody. */
    | 'surprise';
  who: string;
  /** For `out`, their place, from 0. For `crumple`, how crumpled they are now. For `switch`, which one. For supplies, which kind. For `surprise`, which of the race's. */
  num?: number;
  /** For `hit`, who threw it. */
  by?: string;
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

/** A supply on its way to somebody. */
export interface Shot {
  n: number;
  /** An index into SUPPLIES. */
  kind: number;
  from: string;
  to: string;
  x: number;
  y: number;
  z: number;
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
  /** Which area comes when this race: numbers into AREAS. Browsers build the whole office from it. */
  order: readonly number[];
  /** What's going to happen this race, or has. */
  surprises: Surprise[];
  /** Seconds left in this phase. In a race, it drops to LAST_SECONDS when the first plane's out. */
  clock: number;
  /** Seconds this race has been going. */
  time: number;
  /** Whether somebody's out already. */
  last: boolean;
  planes: PlaneView[];
  /** Seconds until each of the office's switches goes back, or 0 if it's as usual. */
  flips: number[];
  shots: Shot[];
  news: Happening[];
  /** Between races, and at the end. */
  results: Result[] | null;
  /** At the very end. */
  awards: Award[] | null;
}

export type Action =
  | { fly: [steer: number, nose: number, easy: 0 | 1]; n: number }
  /** Which fold to be, before each race. */
  | { fold: number }
  /** And what it's made of. */
  | { paper: number }
  /** Throw what you're holding. */
  | { throw: true };
