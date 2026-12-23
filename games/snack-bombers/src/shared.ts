/** Everything the server and the browser must agree on. */
import type { Award } from './awards.ts';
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
  /** Seconds left of being soaked (no flapping) and sticky (slow). */
  soak: number;
  sticky: number;
  /** Seconds left of being tangled in a kite string. */
  tangle: number;
  /** 1 if they're spinning round while they tumble. */
  spin: number;
  /** The nest they're sitting in, robbing it, or -1, and how many seconds they've sat there. */
  sit: number;
  rob: number;
  /** The snack they're carrying, or -1. */
  held: SnackKind | -1;
  /** 1 while they're flapping, and -1 while they're diving. */
  wings: number;
  /** Which place on the pier their nest has. */
  nest: number;
  /** Which of FLOCKS they're in, or -1 if it's everyone for themselves. Flockmates share a nest and what's in it. */
  flock: number;
  /** What they've brought home this round, oldest first: a digit for each snack. */
  haul: string;
  /** Points this round, and over all of them so far. These are what they got themselves: a flock's score is everybody's in it. */
  round: number;
  total: number;
  /** The last `n` the server got from them, so their browser can work out the delay. */
  seen: number;
}

/** A snack: its id, what it is, and which of SPOTS it's at, or -1 and where it is if it's been dropped. */
export type SnackView = [id: number, kind: SnackKind, spot: number] | [id: number, kind: SnackKind, spot: -1, x: number, y: number, z: number, left: number];

/** A snack bomb on its way down. */
export type BombView = [id: number, kind: SnackKind, x: number, y: number, z: number];
/** A sticky patch of ice cream. */
export type PatchView = [id: number, x: number, y: number, z: number, left: number];

/** Whoever on the beach fights back. */
export interface TroubleView {
  /** Who the kid's aiming the water gun at, or '', and the seconds until it squirts. */
  kid: { aim: string; yaw: number; left: number };
  /** The front of the squirt. */
  water: [x: number, y: number, z: number] | null;
  dog: { x: number; y: number; z: number; yaw: number; mode: 'trot' | 'crouch' | 'leap' | 'rest' };
  granny: { mode: 'watch' | 'lift' | 'doze'; yaw: number };
}

/** Something that just happened. Each is sent for a couple of seconds, so none is missed. */
export interface Happening {
  n: number;
  /** When, in the same milliseconds as `State.at`. */
  at: number;
  what:
    | 'steal' | 'catch' | 'home' | 'bump'
    /** A snack bomb let go, landing or hitting something, and hitting a gull. */
    | 'drop' | 'splat' | 'bonk'
    /** Someone's landed in a nest, got away with its best snack, or been stopped. */
    | 'rob' | 'robbed' | 'saved'
    /** The kid aims, squirts and gets someone. */
    | 'aim' | 'squirt' | 'soak'
    /** The dog leaps, and gets someone. Granny swings, and gets someone. */
    | 'woof' | 'bite' | 'swing' | 'swat'
    /** Somebody's caught in a kite string. The big wave's horn goes, and then it gets to the beach. */
    | 'tangle' | 'horn' | 'wave';
  /** Whoever did it, or '' if it wasn't a gull. For a drop, whoever let go. */
  who: string;
  /** The snack, or -1 if there wasn't one: the one stolen or dropped, or for anyone who's hit, the one they lost. */
  kind: SnackKind | -1;
  /** For `steal`, the person who was robbed: an index into PEOPLE. For `home` and `splat`, the points, and for `robbed` the points lost. */
  num?: number;
  /** Whoever it was done to: hit, aimed at or robbed. */
  whom?: string;
  /** For robbing a flock's nest: which flock, and everyone in it. `whom` is only one of them. */
  flock?: number;
  mates?: string[];
  /** For `bonk`, what it was that hit them. */
  bomb?: SnackKind;
  /** For `splat`: where, and which PEOPLE and UMBRELLAS got it. */
  at3?: [x: number, y: number, z: number];
  people?: number[];
  umbrella?: number;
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
  /** When the big wave's horn went, in the same seconds as `time`, or -1 if there hasn't been one this round. */
  wave: number;
  /** The time of day, 0 (morning) to 1 (sunset), and how busy the beach is, 0 to 1. */
  day: number;
  crowd: number;
  /** How long a round lasts. */
  lasts: number;
  /** Whether the game's own bot is making up the numbers in a flock. */
  guest: boolean;
  gulls: GullView[];
  snacks: SnackView[];
  bombs: BombView[];
  patches: PatchView[];
  trouble: TroubleView;
  news: Happening[];
  /** Between rounds, and at the end. */
  results: Result[] | null;
  /** At the end of the game. */
  awards: Award[] | null;
}

export type Action =
  | { fly: [steer: number, push: number, flap: 0 | 1, dive: 0 | 1]; n: number }
  /** Let go of your snack, so it falls on somebody. */
  | { press: 'drop' }
  /** Which hat to wear, before the first round. */
  | { hat: number };
