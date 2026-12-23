/** Everything the server and the browser must agree on. The numbers are in tuning.ts. */

/** Left and right along the burrito, as they are on the screen. */
export type Side = -1 | 1;

export const FOODS = ['bean', 'cheese', 'avocado', 'jalapeno'] as const;
export type Food = (typeof FOODS)[number];
export const FOOD_NAMES: Record<Food, string> = { bean: 'Bean', cheese: 'Cheese', avocado: 'Avocado', jalapeno: 'Jalapeño' };

export const isFood = (value: unknown): value is Food => FOODS.includes(value as Food);

export const FILLINGS = ['corn', 'onion', 'olive'] as const;
export type FillingKind = (typeof FILLINGS)[number];

export type Phase = 'pick' | 'ready' | 'play' | 'scores' | 'done';

export interface PlayerView {
  id: string;
  food: Food;
  /** They've said they're ready to start the round. */
  ready: boolean;
  /**
   * Where they are and how fast they're going, along the burrito and down across it, from the middle
   * of the whole burrito. It's the same whichever way the burrito is tipped.
   */
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: Side;
  /** Seconds since they last stood on something. */
  air: number;
  /** In the burrito, hanging from an open end, or a ghost. */
  mode: 'in' | 'hang' | 'ghost';
  /** How much grip they've left, 0 to 1. */
  grip: number;
  /** Holding on to the tortilla. */
  stuck: boolean;
  /** Who they're holding, if anyone. */
  holds: string | null;
  /** Seconds left before they drop, while hanging. */
  hang: number;
  /** Seconds until a ghost can nudge again. */
  nudgeIn: number;
  /** How many times, all game, they've been nudged, lost their grip, hopped, been pulled in and shaken someone off. */
  nudged: number;
  slips: number;
  hops: number;
  pulls: number;
  shakes: number;
  score: number;
  /** This round's points: for outlasting others, for being last, and for haunting. */
  outlasted: number;
  last: number;
  haunted: number;
  /** The number of the last `steer` the server heard from them. */
  seen: number;
}

/** One loose piece of filling: its number, kind, spot and size. */
export type FillingView = [n: number, kind: FillingKind, x: number, y: number, size: number];

export interface BiteView {
  side: Side;
  /** It takes everything between these. */
  from: number;
  to: number;
  /** Seconds until the teeth close. */
  left: number;
  /** It takes all that's left of the burrito. */
  last: boolean;
}

export interface State {
  phase: Phase;
  /**
   * When this state was due, in ms since the game began. Browsers space states by this, not by when
   * they arrive, which bunches up on slow laptops.
   */
  at: number;
  /** Seconds left in this phase. Counts up during play. */
  clock: number;
  round: number;
  rounds: number;
  /** What's left of the burrito, and which ends are open. */
  left: number;
  right: number;
  leftOpen: boolean;
  rightOpen: boolean;
  /** Radians. More than 0 tips the right end down. */
  tilt: number;
  /** Which end the mouth is at. */
  mouth: Side;
  /** How far through turning the burrito around, from 0 to 1, or null. */
  turning: number | null;
  /** The next bite, once its tooth marks show. */
  bite: BiteView | null;
  /** How many bites so far this round. */
  bites: number;
  players: PlayerView[];
  filling: FillingView[];
}

export type Action =
  | { steer: [number, number]; grab: boolean; n: number }
  | { hop: true }
  | { nudge: true }
  | { food: Food }
  | { ready: true };

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
