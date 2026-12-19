/** Everything the server and the browser must agree on. */

export const TICK_MS = 50;

// --- The round (seconds) ---
export const FLYOVER_SECONDS = 4;
export const PLAY_SECONDS = 75;
/** The hole timer the beta's test option can pick instead. */
export const SHORT_PLAY_SECONDS = 20;
export const SCORES_SECONDS = 4;
export const DONE_SECONDS = 8;
/** Once everyone is in, the hole carries on this long so the last ball can be seen dropping. */
export const ALL_IN_SECONDS = 1.5;

// --- Scoring ---
/** After this many strokes on a hole you're picked up... */
export const MAX_STROKES = 8;
/** ...and score this for it. Also the most the timer penalty can make a hole. */
export const PICKED_UP_SCORE = 10;
/** Not in when the timer runs out: your strokes plus this. */
export const TIME_UP_PENALTY = 2;
/** The first ball in on each hole takes this off its strokes. */
export const FIRST_IN_BONUS = 1;

// --- The ball ---
/** Units: about a metre. The ball is big, so it's easy to see and to bonk. */
export const BALL_RADIUS = 0.22;
/** A full-power putt leaves at this speed, in units a second. */
export const MAX_SPEED = 24;
/** A power-meter swing up and back down takes this long. */
export const METER_SECONDS = 1.6;

/** Power-ups from the boxes, for your next shot. */
export type PowerKind = 'big' | 'sticky' | 'magnet' | 'ghost';
export const POWER_KINDS: readonly PowerKind[] = ['big', 'sticky', 'magnet', 'ghost'];
export const POWER_NAMES: Record<PowerKind, string> = { big: 'Big Ball', sticky: 'Sticky', magnet: 'Magnet', ghost: 'Ghost' };

/**
 * What a ball is doing. `roll` covers rolling, flying and resting. `cannon` is inside a cannon's
 * barrel, `loop` is going round a loop-de-loop, `splash` is sinking before it's put back, and `in`
 * is in the cup.
 */
export type BallMode = 'roll' | 'cannon' | 'loop' | 'splash' | 'in';

export type Phase = 'flyover' | 'play' | 'scores' | 'done';

export interface BallView {
  id: string;
  x: number;
  /** Height of the bottom of the ball. */
  y: number;
  z: number;
  /** Speed across the ground, so browsers can tell rolling from resting. */
  vx: number;
  vz: number;
  r: number;
  mode: BallMode;
  /** Resting, so its player may putt again. */
  still: boolean;
  /** How far round a loop-de-loop (0 to 1), or 0. Over 0.5 and failing means rolling back down. */
  loop: number;
  /** Strokes on this hole, penalties included. */
  strokes: number;
  /** Holed out, or picked up after too many strokes. */
  done: 'in' | 'picked' | null;
  /** A power-up waiting for the next shot. */
  held: PowerKind | null;
  /** The power-up this shot is using. */
  active: PowerKind | null;
  /** Where they're aiming, for their person to face it. */
  aim: number;
  /** Holding the putter back, filling the power meter. */
  charging: boolean;
  /** Score on each hole played so far, in order. */
  cards: number[];
  total: number;
  aces: number;
  bonks: number;
  wet: number;
  /** The last `n` the server got from them, so their browser can tell how old states are. */
  seen: number;
}

export type EventKind =
  | 'putt' | 'wall' | 'bonk' | 'splash' | 'lava' | 'void' | 'cup' | 'ace' | 'first' | 'boing' | 'cannon'
  | 'swat' | 'slam' | 'jump' | 'loop' | 'erupt' | 'box' | 'ooh' | 'picked';

/** Something that happened, for sounds and the people's reactions. Kept for a moment so nobody misses it. */
export interface GameEvent {
  /** Counts up, so a browser plays each one once. */
  n: number;
  kind: EventKind;
  /** Whose ball. */
  who: string;
  /** For a bonk, the ball that was hit. */
  other?: string;
  x: number;
  z: number;
  /** For a box, what they got. */
  power?: PowerKind;
}

export interface Awards {
  fewest: string[];
  aces: string[];
  bonks: string[];
  wettest: string[];
}

export interface State {
  phase: Phase;
  /**
   * When this state was due, in milliseconds since the round began. Browsers space states by
   * this rather than by when they arrived (see Pace).
   */
  at: number;
  /** Seconds since this hole's flyover began: where every moving obstacle is (see obstacles.ts). */
  t: number;
  /** Seconds left in this phase. */
  clock: number;
  /** Which hole (index into HOLES). */
  hole: number;
  /** Which of this round's holes it is, from 1, and how many there are. */
  number: number;
  count: number;
  /** The holes of this round, as indexes into HOLES. */
  order: number[];
  /** Who was first in on this hole. */
  firstIn: string | null;
  balls: BallView[];
  /** Which power-up boxes are there to roll over. */
  boxes: boolean[];
  events: GameEvent[];
  awards: Awards | null;
  /** Everyone who won, once it's done. */
  winners: string[];
}

/**
 * What a browser sends. `aim` (with `charging`) only shows others where you're aiming; `shoot`
 * putts, with `power` from 0 to 1.
 */
export type Action =
  | { aim: number; charging: boolean; n: number }
  | { shoot: number; power: number; n: number };

export const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** The power meter: up from 0 to 1 and back down, over and over, while held. */
export function meterAt(held: number): number {
  const u = (held / METER_SECONDS) % 1;
  return u < 0.5 ? u * 2 : 2 - u * 2;
}

/** The angle from a to b the short way round. */
export function angleTo(a: number, b: number): number {
  return Math.atan2(Math.sin(b - a), Math.cos(b - a));
}
