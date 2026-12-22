import type { ItemKind } from './items.ts';

/** Every number worth tuning, in one place. Times are in seconds and distances in meters. */

// --- Rounds ---

/** What the "Rounds" lobby option offers. The first is the default. */
export const ROUND_CHOICES = [5, 8] as const;
/** You see your new item, and everyone stands still. */
export const READY_SECONDS = 4;
/** Longer before the first round, so there's time to read how to play. */
export const FIRST_READY_SECONDS = 8;
/** The scores between rounds. */
export const SCORES_SECONDS = 6;
/** The winner, at the end. */
export const OVER_SECONDS = 9;
/** Grandma gives her three clues this long after "go". */
export const CLUE_TIMES = [0.5, 3.5, 6.5] as const;

// --- The hand ---

/** How many times it reaches in each round, unless everyone right has been picked sooner. */
export const REACHES = 5;
/** The first shadow shows this long after "go", once all the clues are out. */
export const FIRST_REACH = 8.5;
/** The shadow shows where it's coming for this long... */
export const SHADOW_SECONDS = 2;
/** ...then it drops, and closes at the end of this... */
export const DROP_SECONDS = 0.3;
/** ...and then lifts whatever it caught, before the next shadow. */
export const LIFT_SECONDS = 1.7;
/** With this much of the lift left, a wrong item goes flying out. */
export const TOSS_LEFT = 0.95;
/** It grabs whoever is closest to its palm, up to this far away across the floor. */
export const HAND_REACH = 1.7;
/** How far from one of its spots it can land, so it's never quite the same place. */
export const HAND_WANDER = 0.45;
/** Each reach is at least this far from the last one. */
export const HAND_APART = 3.5;

// --- Points ---

export const FIRST_POINTS = 3;
export const LATER_POINTS = 2;
/** Not what she wanted, and still in the purse when the round ends. */
export const STAY_POINTS = 1;
/** A wrong item you shoved is grabbed this soon after. */
export const SHOVE_POINTS = 1;
export const SHOVE_COUNTS = 2;
/** About this share of the players fit all three clues. */
export const FIT_SHARE = 1 / 3;

// --- Moving ---

export interface ItemStats {
  /** Top speed, in meters a second. */
  speed: number;
  /** How quickly it gets up to speed and turns: bigger is sharper. */
  grip: number;
  /** How quickly it stops when you let go: smaller rolls on further. */
  stop: number;
  /** How hard it is to shove. */
  weight: number;
  /** How fast it leaves the ground in a hop, in meters a second. */
  hop: number;
  /** How uneven its speed is: 0 is smooth, and 1 stops dead between lurches. */
  lurch: number;
}

/** None should be clearly worse: quick ones are easy to shove or hard to steer, and slow ones hold their ground. */
export const ITEM_STATS: Record<ItemKind, ItemStats> = {
  mint: { speed: 6.3, grip: 7, stop: 2.4, weight: 0.85, hop: 7.6, lurch: 0 },
  coin: { speed: 7, grip: 3.2, stop: 1.3, weight: 1, hop: 7.1, lurch: 0 },
  button: { speed: 6.2, grip: 4.6, stop: 1.8, weight: 0.95, hop: 8.4, lurch: 0 },
  keys: { speed: 5.6, grip: 10, stop: 8, weight: 1.35, hop: 7, lurch: 0 },
  lipstick: { speed: 6.8, grip: 11, stop: 6, weight: 1.15, hop: 7.3, lurch: 0.45 },
  gum: { speed: 5.7, grip: 15, stop: 16, weight: 1.2, hop: 7.7, lurch: 0 },
};

/** How wide an item is, from the middle to the edge, and how tall. */
export const ITEM_RADIUS = 0.55;
export const ITEM_HEIGHT = 1.2;
export const GRAVITY = 20;
/** How much of its grip an item has in the air. */
export const AIR_GRIP = 0.35;
/** How strongly slopes pull items down. Holding still on the steepest part slides slowly. */
export const SLIDE = 3.2;
/** You can walk up a ledge this high. Anything higher needs a hop. */
export const STEP_UP = 0.3;
/** How much speed is kept when bouncing off the sides. */
export const BOUNCE = 0.35;
/** A press this much too early still counts, as soon as it can. */
export const EARLY_PRESS = 0.15;
/** Keep still if a player's browser goes quiet. */
export const INPUT_LASTS = 1.5;

// --- Shoving ---

/** From one shove until the next. */
export const SHOVE_WAIT = 1.2;
/** How far away a rival's middle can be, and how far to either side of straight ahead, in radians. */
export const SHOVE_REACH = 1.75;
export const SHOVE_ARC = 1.2;
/** How fast it sends an item of weight 1, across and up. */
export const SHOVE_SPEED = 9.5;
export const SHOVE_LIFT = 3;
/** The shoved item can't steer for this long, and skids with this much `stop`. */
export const DIZZY_SECONDS = 0.4;
export const DIZZY_STOP = 2;
/** Shoves are judged by where the shover's screen showed everyone, up to this long ago. */
export const MAX_REWIND = 0.3;
