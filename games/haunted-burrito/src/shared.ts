/** Everything the server and the browser must agree on. The numbers are in tuning.ts. */

/** Left and right along the burrito, as they are on the screen. */
export type Side = -1 | 1;

export const FOODS = ['bean', 'cheese', 'avocado', 'jalapeno', 'tomato', 'rice', 'lettuce', 'raisin'] as const;
export type Food = (typeof FOODS)[number];
export const FOOD_NAMES: Record<Food, string> = {
  bean: 'Bean', cheese: 'Cheese', avocado: 'Avocado', jalapeno: 'Jalapeño', tomato: 'Tomato', rice: 'Rice', lettuce: 'Lettuce', raisin: 'Raisin',
};

/** Tricks go by the ingredient they belong to. The raisin borrows one of the others', a new one each round. */
export const TRICKS = ['bean', 'cheese', 'avocado', 'jalapeno', 'tomato', 'rice', 'lettuce'] as const;
export type Trick = (typeof TRICKS)[number];
export const TRICK_NAMES: Record<Trick, string> = {
  bean: 'Roll', cheese: 'Stretch', avocado: 'Slime', jalapeno: 'Burn', tomato: 'Squirt', rice: 'Split', lettuce: 'Float',
};
/** What each one does, for the picker. */
export const TRICK_WORDS: Record<Food, string> = {
  bean: 'Roll: goes twice as fast for a moment',
  cheese: 'Stretch: swings far ahead, or pulls someone to you if you’re holding on',
  avocado: 'Slime: leaves a slippery trail nobody else can hold on to',
  jalapeno: 'Burn: everyone close by lets go, but it costs half your grip',
  tomato: 'Squirt: a jet of juice shoves people away, and you back',
  rice: 'Split: hides you among three decoys, and nobody can hold you',
  lettuce: 'Float: up in the air, and slowly down again',
  raisin: 'A mystery! It’s a different trick every round',
};

export const isFood = (value: unknown): value is Food => FOODS.includes(value as Food);

/** What's being eaten. It's a different one each round, in this order. */
export const MEALS = ['burrito', 'taco', 'sub'] as const;
export type Meal = (typeof MEALS)[number];
/** What's different about each one, for the picker. */
export const MEAL_WORDS: Record<Meal, string> = {
  burrito: 'It’s bitten from one end, and then the other',
  taco: 'There’s no ceiling to hold, and it rocks before it tips',
  sub: 'Long and low, with two quick bites at a time',
};
export const mealFor = (round: number): Meal => MEALS[(round - 1) % MEALS.length]!;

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
   * of the whole burrito. It's the same whichever way the burrito is tipped. For someone inside it's the
   * same even while it's turned over; for everyone else, down is always down the screen.
   */
  x: number;
  y: number;
  vx: number;
  vy: number;
  face: Side;
  /** Seconds since they last stood on something. */
  air: number;
  /** In the burrito, hanging from an open end, spilled out on the floor, or a ghost. */
  mode: 'in' | 'hang' | 'floor' | 'ghost';
  /** Which end they're hanging from, or on the floor by. */
  side: Side;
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
  /** Which trick they have, or null for a raisin nobody's seen use it this round. */
  trick: Trick | null;
  /** Seconds until they can use it again, or until a ghost can chill someone again. */
  trickIn: number;
  /** The trick they're in the middle of. */
  doing: Trick | null;
  /** What a cheese's stretched arm has hold of: someone, or a spot on the tortilla. */
  reels: string | null;
  reel: [x: number, y: number] | null;
  /** Seconds left of a ghost's chill, which tires their grip faster. */
  chill: number;
  /** How many times, all game, they've been sent flying by something, so their browser takes on the new speed at once. */
  flung: number;
  /** How many times, all game, they've spilled out on the floor, been nudged, chilled, lost their grip, hopped, been pulled in, shaken someone off and done a trick. */
  spills: number;
  nudged: number;
  chills: number;
  slips: number;
  hops: number;
  pulls: number;
  shakes: number;
  tricks: number;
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

/** A slippery patch: its number, whose it is (they don't slip), where its middle is, and the seconds it's got left. */
export type SlimeView = [n: number, owner: string, x: number, left: number];
/** One of a rice's decoys: its number, whose it is, its spot, and the way it's facing. */
export type DecoyView = [n: number, owner: string, x: number, y: number, face: Side];

export const TROUBLES = ['sauce', 'squeeze', 'flip'] as const;
export type TroubleKind = (typeof TROUBLES)[number];

/** What the eater's up to between two bites. */
export interface Trouble {
  kind: TroubleKind;
  /** The end the mouth's at, which hot sauce runs toward. */
  side: Side;
  /** Where the sauce pours in, or the middle of the squeeze or the flip. */
  x: number;
  /** Seconds until it starts, while there's only a warning, and then 0. */
  left: number;
  /** How hard it's going, 0 to 1. For a flip, how far it's turned over: 1 is upside down. */
  force: number;
  /** How hard a flip is shaking everything along, -1 to 1. More than 0 is toward the mouth. */
  sway: number;
}

/** The burrito's been dropped, or is about to be. */
export interface Drop {
  /** Slipping out of the gloves, falling, on the floor, or being picked up. */
  stage: 'fumble' | 'fall' | 'floor' | 'pickup';
  /** Seconds left of that. */
  left: number;
}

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
  /** What's being eaten this round. */
  meal: Meal;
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
  /** Hot sauce, a squeeze or a flip, from when its warning shows. */
  trouble: Trouble | null;
  drop: Drop | null;
  /** How many bites so far this round. */
  bites: number;
  players: PlayerView[];
  filling: FillingView[];
  slime: SlimeView[];
  decoys: DecoyView[];
}

export type Action =
  | { steer: [number, number]; grab: boolean; n: number }
  | { hop: true }
  | { nudge: true }
  /** Your ingredient's trick, or a ghost's chill. */
  | { trick: true }
  | { food: Food }
  | { ready: true };

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
