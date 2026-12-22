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

// --- It gets weirder ---

/** Rounds are all ordinary items until this far through the game (0 is the first round and 1 the last), and then there are more weird ones each time. */
export const WEIRD_FROM = 1 / 3;
/**
 * Odd events, at most one a round, in the second half of the game. This is how often a round has one. The last always does.
 */
export const EVENT_CHANCE = 0.75;
/** The warning comes this long before. */
export const EVENT_WARNING = 1.5;
/** Each is timed around one of the round's first reaches (the very first, if only one player fits): it starts this long before that shadow shows, and lasts this long. */
export const EVENT_REACHES = 2;
export const EVENTS = {
  /** She shakes the purse. */
  shake: { before: 0.2, lasts: 1.8 },
  /** Her other hand joins in, for two reaches. */
  hands: { before: 0, lasts: 2 * (SHADOW_SECONDS + DROP_SECONDS + LIFT_SECONDS) },
  /** She shuts the purse, and it's dark. The shadow has already begun when she opens it. */
  dark: { before: 0.6, lasts: 1.5 },
} as const;
/** Everyone's thrown the same way each time, this often, this fast across and up. */
export const JOLT_EVERY = 0.6;
export const JOLT_SPEED = 5;
export const JOLT_LIFT = 4.5;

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
  tissues: { speed: 6, grip: 9, stop: 8, weight: 0.85, hop: 7.5, lurch: 0 },
  coupon: { speed: 6.4, grip: 5.5, stop: 3, weight: 0.8, hop: 7.9, lurch: 0 },
  pen: { speed: 6.9, grip: 4.2, stop: 1.5, weight: 1.05, hop: 7.2, lurch: 0 },
  hairpin: { speed: 6.5, grip: 12, stop: 8, weight: 0.95, hop: 8, lurch: 0.35 },
  glasses: { speed: 5.8, grip: 13, stop: 11, weight: 1.05, hop: 7.3, lurch: 0 },
  perfume: { speed: 5.7, grip: 8.5, stop: 6, weight: 1.35, hop: 7, lurch: 0 },
  goldfish: { speed: 6.4, grip: 4.4, stop: 2, weight: 1, hop: 7.9, lurch: 0 },
  grandpa: { speed: 5.8, grip: 14, stop: 14, weight: 0.95, hop: 7.2, lurch: 0 },
  purse: { speed: 5.7, grip: 8, stop: 6, weight: 1.35, hop: 7.1, lurch: 0 },
  sandwich: { speed: 6.1, grip: 7, stop: 5, weight: 1.1, hop: 7.3, lurch: 0 },
  dentures: { speed: 6.6, grip: 12, stop: 8, weight: 0.9, hop: 7.9, lurch: 0.35 },
  phone: { speed: 5.9, grip: 9, stop: 7, weight: 1.35, hop: 7, lurch: 0.2 },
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

// --- Tricks ---

/**
 * How long each trick lasts, and how long from one until the next. Those that last 0 are over at once, though what they
 * leave behind stays. A jump ends when it lands, if that's sooner.
 */
export const TRICK_STATS: Record<ItemKind, { lasts: number; wait: number }> = {
  mint: { lasts: 0, wait: 6 },
  coin: { lasts: 1.2, wait: 6 },
  button: { lasts: 2, wait: 6 },
  keys: { lasts: 0, wait: 7 },
  lipstick: { lasts: 1.4, wait: 6 },
  gum: { lasts: 1.2, wait: 7 },
  tissues: { lasts: 4, wait: 8 },
  coupon: { lasts: 2.4, wait: 5 },
  pen: { lasts: 0, wait: 6 },
  hairpin: { lasts: 1.5, wait: 5 },
  glasses: { lasts: 6, wait: 8 },
  perfume: { lasts: 0, wait: 8 },
  goldfish: { lasts: 0, wait: 7 },
  grandpa: { lasts: 1.8, wait: 8 },
  purse: { lasts: 0.9, wait: 7 },
  sandwich: { lasts: 0, wait: 8 },
  dentures: { lasts: 1.5, wait: 6 },
  phone: { lasts: 1.6, wait: 7 },
};

/** Mint: how far away it blows people back, and how fast and high it sends an item of weight 1. */
export const BLAST_REACH = 2.7;
export const BLAST_SPEED = 8.5;
export const BLAST_LIFT = 3.5;
/** Coin: times its usual top speed and grip, and how fast it sends people it hits while it's going faster than this. */
export const ROLL_SPEED = 1.6;
export const ROLL_GRIP = 1.7;
export const ROLL_KNOCK = 6.5;
export const ROLL_KNOCKS_ABOVE = 5;
/** Button: how fast it leaves the ground, and how high above it is out of the hand's reach. */
export const BOUNCE_UP = 13;
export const OVER_HAND = 1.9;
/** Keys: how far the jingle carries, how long it freezes people, and how quickly they stop. */
export const JINGLE_REACH = 3;
export const FREEZE_SECONDS = 0.9;
export const FREEZE_STOP = 14;
/** Lipstick: times its top speed while it draws. Spots of the streak are this big, this far apart, and last this long. */
export const DRAW_SPEED = 1.3;
export const STREAK_SIZE = 0.6;
export const STREAK_APART = 0.45;
export const STREAK_LASTS = 6;
/** Rivals on a streak have this share of their grip, so they can't turn or stop. */
export const STREAK_GRIP = 0.12;
/** Gum: `lasts` is how long it's sticky. It sticks to whoever comes this close, for this long, on a strand this long. */
export const STICK_REACH = 1.7;
export const STICK_SECONDS = 2;
export const STICK_ROPE = 1.3;
/** It comes unstuck if they get this far apart, such as either side of a ledge. */
export const STICK_SNAPS = 2.8;
/** Times their top speed: the gum pulling, and whoever it's pulling. */
export const PULLING_SPEED = 0.95;
export const PULLED_SPEED = 0.3;
/** Coupon: how fast it hops up, its slowest fall, and times its top speed in the air. */
export const FLOAT_UP = 8.6;
export const FLOAT_FALL = 1.3;
export const FLOAT_SPEED = 1.25;
/** Pen: the blot lands this far ahead, and is this big. Rivals in it go at this share of their speed. */
export const INK_AHEAD = 1.7;
export const INK_SIZE = 1.35;
export const INK_LASTS = 5;
export const INK_SPEED = 0.4;
/** Hairpin: how fast it springs up and forward, and the share of its grip until it lands. */
export const LEAP_UP = 7.6;
export const LEAP_SPEED = 11;
export const LEAP_GRIP = 0.3;
/** Perfume: how big the cloud is, and how long it hangs about. */
export const CLOUD_SIZE = 2.1;
export const CLOUD_LASTS = 5;
/** Goldfish: how far the splash washes people back, how fast and high, and the puddle it leaves, which is as slippery as a streak. */
export const SPLASH_REACH = 2.3;
export const SPLASH_SPEED = 6.5;
export const SPLASH_LIFT = 3;
export const PUDDLE_SIZE = 1.9;
export const PUDDLE_LASTS = 4;
/** Tiny Grandpa: anyone who comes this close while he shakes his cane is sent back this fast. */
export const SHOO_REACH = 1.7;
export const SHOO_SPEED = 7;
export const SHOO_LIFT = 2.5;
/** Smaller purse: `lasts` is how long its mouth is open. It swallows whoever comes this close, for this long, and spits them this fast. */
export const GULP_REACH = 1.6;
export const GULP_SECONDS = 1;
export const SPIT_SPEED = 8.5;
export const SPIT_LIFT = 4;
/** Sandwich: how far the smell reaches, how long it hangs about, and how fast it drives rivals out, in meters a second. */
export const STINK_SIZE = 2.3;
export const STINK_LASTS = 3.5;
export const STINK_DRIVES = 4.2;
/** Dentures: times their top speed, and how fast and high whoever they nip jumps. */
export const NIP_RUN = 1.3;
export const NIP_SPEED = 4.5;
export const NIP_LIFT = 7;
/** Phone: times its top speed, and how far away the ringing stops people shoving and doing tricks (and for this long after). */
export const RING_SPEED = 1.35;
export const RING_REACH = 2.6;
export const RING_AFTER = 0.4;

// --- Loose junk ---

/** How many pieces are lying about at the start of a round. Popped tissues add to it, up to the most. */
export const JUNK_COUNT = 9;
export const JUNK_MOST = 14;
/** How wide a piece is, from the middle to the edge, as far as pushing it goes. */
export const JUNK_RADIUS = 0.4;
/** How quickly it slides to a stop, and how gently it falls. */
export const JUNK_STOP = 4;
export const JUNK_GRAVITY = 11;
export const JUNK_FALL = 4;
/** Land a hop this close to a piece and you're under it. Falling on someone this close, it covers them. */
export const JUNK_COVERS = 0.8;
/** How fast a shove or a blast sends it, across and up. */
export const JUNK_SHOVED = 6.5;
export const JUNK_LIFT = 5;
