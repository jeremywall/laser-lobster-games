/**
 * Every number worth tuning, for the server and the browser alike. Distances are in units: the
 * whole burrito is 52 long, and an ingredient is 4.8 across. Times are in seconds, and angles in
 * degrees.
 */

export const TICK_MS = 50;
/** The physics takes this many smaller steps in each tick. */
export const STEPS = 3;

// --- The game ---

export const ROUND_CHOICES = [3, 5] as const;
/** Time to pick an ingredient. */
export const PICK_SECONDS = 10;
/** Once everybody's said they're ready, no more than this. */
export const ALL_READY_SECONDS = 1;
/** "3, 2, 1" inside the burrito, before the bites are on their way. */
export const READY_SECONDS = 3;
export const SCORES_SECONDS = 7;
export const DONE_SECONDS = 10;
/** Someone whose browser goes quiet for this long stops, and lets go. */
export const QUIET_SECONDS = 1.5;

// --- Points ---

/** For each player eaten before you. */
export const OUTLAST_POINTS = 1;
/** More, for being last. */
export const LAST_POINTS = 2;
/** To each ghost who nudged or chilled someone in the `HAUNT_SECONDS` before they were eaten. */
export const HAUNT_POINTS = 1;
export const HAUNT_SECONDS = 3;

// --- The food ---

/** What sets one kind of food apart from another. */
export interface MealShape {
  /** Half its length, from the middle to either end, and from the middle to the floor (and to the ceiling, or a taco's rim). */
  half: number;
  high: number;
  /** The two waves that make the lining bumpy: how high, and how close together. */
  bumps: readonly { height: number; every: number }[];
  /** How much of each end is rounded, before it's bitten off, and how far the floor rises there. */
  capLength: number;
  capRise: number;
  /** How much higher the floor is at the ends than in the middle, and how much lower a taco's rim is there. */
  sag: number;
  rim: number;
  /** How far the hands push in the floor and the ceiling when they squeeze. */
  squeezeIn: number;
  /** How many bites eat all of it, and after which ones the eater turns it around. */
  bites: number;
  turns: readonly number[];
  /** These bites (counting from 0) come straight after the one before, and it stays tipped in between. */
  quick: readonly number[];
  /** How far it tips for the first bite, and for the last. */
  tilts: readonly [first: number, last: number];
  /** How long it takes to tip. */
  tiltIn: number;
  /** How far it rocks the wrong way first, as a share of how far it's about to tip. */
  rocks: number;
  /** How many of the gaps between bites have trouble in them each round, with at least one of each kind. */
  troubles: number;
}

/** The burrito's a tube, the taco has no ceiling, and the sub is long and flat. */
export const SHAPES: Record<'burrito' | 'taco' | 'sub', MealShape> = {
  burrito: {
    half: 26, high: 7.5, bumps: [{ height: 0.16, every: 11 }, { height: 0.12, every: 23 }], capLength: 5, capRise: 4.4, sag: 0, rim: 0, squeezeIn: 3.2,
    bites: 10, turns: [5], quick: [], tilts: [15, 32], tiltIn: 0.8, rocks: 0, troubles: 4,
  },
  taco: {
    half: 24, high: 7.5, bumps: [{ height: 0.07, every: 9 }, { height: 0.06, every: 17 }], capLength: 4, capRise: 2.4, sag: 2.4, rim: 3.4, squeezeIn: 3,
    bites: 8, turns: [3, 6], quick: [], tilts: [18, 34], tiltIn: 0.6, rocks: 0.55, troubles: 3,
  },
  sub: {
    half: 29, high: 6.2, bumps: [{ height: 0.14, every: 13 }, { height: 0.1, every: 29 }], capLength: 5, capRise: 3.1, sag: 0, rim: 0, squeezeIn: 2.4,
    bites: 12, turns: [6], quick: [1, 4, 7, 10], tilts: [11, 25], tiltIn: 1.6, rocks: 0, troubles: 4,
  },
};
/** The burrito's own size, which everything else is measured against. */
export const HALF_LENGTH = SHAPES.burrito.half;
export const HALF_HEIGHT = SHAPES.burrito.high;
/** Nobody can go higher than this over an open taco. */
export const SKY = 13;

// --- Bites ---

/** The first bite is this long after "go". */
export const FIRST_BITE = 8;
/** Each bite comes sooner after the last than the one before: the gap is multiplied by this. */
export const BITE_SPEEDUP = 0.92;
/** How long the tooth marks glow first. */
export const WARNING_SECONDS = 2;
/** The second of two quick bites comes this long after the first one's teeth close, on top of its warning. */
export const QUICK_AFTER = 0.3;
/** How much longer it takes when the eater turns the food around. */
export const TURN_SECONDS = 3.2;
/** How long a quick bite takes to tip it further, how long it stays tipped after the last bite, and how long to come back level. */
export const TILT_QUICK = 0.8;
export const TILT_STAY = 0.2;
export const TILT_OUT = 0.8;

// --- Trouble between bites ---

/** Only while there's at least this much of the food left, so there's always somewhere to go. */
export const TROUBLE_ROOM = 14;
/** Its warning starts this long after a bite, lasts this long, and then the trouble does. */
export const TROUBLE_AFTER = 0.5;
export const TROUBLE_WARNING = 1.7;
export const TROUBLE_SECONDS = 2;
/** It's over at least this long before the next tooth marks show. A gap that's too short for all this gets longer. */
export const TROUBLE_REST = 0.4;
/** How long it takes to get going, and to stop. */
export const TROUBLE_RAMP = 0.35;
/** The sauce pours in this far along from the mouth's end. Past there it stays dry. */
export const SAUCE_FROM = 0.6;
/** How deep it is, how fast it carries you along, and how much faster a grip tires in it. */
export const SAUCE_DEPTH = 2;
export const SAUCE_SPEED = 10;
export const SAUCE_TIRES = 1.4;
/** How much of the food the squeeze takes in, either side of its middle, and at most how far. The flat part in the middle is this share of that. */
export const SQUEEZE_WIDE = 0.3;
export const SQUEEZE_MOST = 8;
export const SQUEEZE_FLAT = 0.5;
/** How fast things squirt out of an open end. */
export const SQUIRT_OUT_SPEED = 15;
/** How firmly all of them carry you. */
export const DRIFT_GRIP = 5;
/** Turning it over: how long it takes to go over, and to come back. */
export const FLIP_SECONDS = 0.55;
/** It's shaken toward the mouth and then back again. This is how fast at most, and how close to an open end that can tip you out. */
export const SHAKE_SPEED = 8;
export const SHAKE_REACH = 5.5;
/** A grip with less left than this slips as it goes over. */
export const FLIP_GRIP = 0.25;

// --- Dropped on the floor ---

/** How many rounds have a drop in them, and it's never before this many bites. */
export const DROP_CHANCE = 0.7;
export const DROP_AFTER = 2;
/** The gloves fumble it (the warning), it falls, everyone who's spilled has this long, and then it's picked up. */
export const FUMBLE_SECONDS = 1.6;
export const FALL_SECONDS = 0.5;
export const FLOOR_SECONDS = 5;
export const PICKUP_SECONDS = 0.7;
/** How much everything weighs while it's falling. */
export const FALL_WEIGHT = 0.1;
/** Of everyone who isn't holding on when it lands, this share spills out, the ones nearest an end first. */
export const SPILL_SHARE = 0.5;
/** How they fly: along, at the least and most, and up. And how everyone else who isn't holding on bounces. */
export const SPILL_SPEED = [18, 25, 13] as const;
export const LAND_BOUNCE = 13;
/** How far the ground is below the bottom of the inside, and how far past the end somebody can go. */
export const GROUND_BELOW = 2.7;
export const FLOOR_ROOM = 16;
/** How fast people are on the sticky floor, next to walking inside, and when a ghost's chilled them as well. */
export const FLOOR_PACE = 0.5;
export const FLOOR_CHILLED = 0.55;
/** How close to the end you have to be to hop back in. */
export const FLOOR_REACH = 5;

// --- Moving ---

export const RADIUS = 2.4;
export const GRAVITY = 62;
export const WALK_SPEED = 13;
/** How firmly feet hold on: higher is quicker to start and turn, and slides less on a slope. */
export const WALK_GRIP = 5;
/** The same with nothing pressed. */
export const SLIDE_GRIP = 3.2;
/** And in the air: steering, and not. */
export const AIR_GRIP = 3;
export const AIR_DRAG = 0.8;
export const HOP_SPEED = 33;
export const MAX_FALL = 45;
/** You can still hop this long after leaving the ground, and a press this early still counts. */
export const COYOTE_SECONDS = 0.1;
export const EARLY_PRESS = 0.15;
/** How bouncy a bump is: 0 is a sandbag and 1 a rubber ball. */
export const BOUNCE = 0.45;

// --- Holding on ---

/** A full grip lasts this long, and takes this long to come back. */
export const GRIP_SECONDS = 4;
export const GRIP_BACK_SECONDS = 4;
/** You need at least this much of a grip to grab. */
export const MIN_GRIP = 0.1;
/** How far from you the tortilla can be, and still be grabbed. */
export const TORTILLA_REACH = 2.2;
/** How big the gap to another player can be, and how far apart you can then get. */
export const GRAB_REACH = 1.6;
export const ARM_LENGTH = 2.2;
/** Change direction this many times, this quickly, to shake everyone off. */
export const WIGGLES = 4;
export const WIGGLE_SECONDS = 1.4;
/** Then nobody can grab you for a moment. */
export const SHAKEN_SECONDS = 1.5;

// --- Falling out ---

/** This far past an open end and you're out, hanging from the edge. */
export const FALL_OUT = 0.8;
export const HANG_SECONDS = 2;
/** You can't climb straight back up. */
export const CLIMB_WAIT = 0.35;
/** How you come back in: along, and up, over the head of anyone by the edge. */
export const CLIMB_SPEED = [12, 22] as const;
/** How close someone has to be to pull you in. */
export const RESCUE_REACH = 10.5;

// --- Ghosts ---

export const GHOST_SPEED = 17;
/** How far past the burrito they can float: along it, and above and below its middle. */
export const GHOST_ROOM = [5, 12.5] as const;
/** From the middle of a ghost to the middle of whoever it nudges. */
export const NUDGE_REACH = 7;
export const NUDGE_WAIT = 3;
/** The wait after turning into a ghost. */
export const FIRST_NUDGE_WAIT = 1;
/** How hard a nudge is: along, and up. */
export const NUDGE_SPEED = [16, 8] as const;
/** Nudges from two ghosts this close together work on someone who's gripping. */
export const NUDGE_PAIR_SECONDS = 1;
/** Then they can't grab again for a moment. */
export const LOOSE_SECONDS = 0.6;
/** Someone hanging who's nudged can't climb for this long. */
export const HANG_NUDGE_SECONDS = 0.6;

export const CHILL_WAIT = 6;
export const CHILL_SECONDS = 4;
/** How much faster a chilled grip tires. */
export const CHILL_TIRES = 2;

// --- Tricks ---

/** Nobody can use theirs until this long after "go". */
export const FIRST_TRICK_WAIT = 2;
/** From using it to using it again. */
export const TRICK_WAITS = { bean: 6, cheese: 7, avocado: 8, jalapeno: 9, tomato: 7, rice: 8, lettuce: 8 } as const;
/** How long each one goes on for. The ones that are over at once are only this long to be seen. */
export const TRICK_SECONDS = { bean: 1.2, cheese: 0.8, avocado: 2, jalapeno: 0.5, tomato: 0.4, rice: 2.5, lettuce: 3 } as const;
/** How much faster than walking a bean rolls. */
export const ROLL_PACE = 2.1;
/** How far the cheese stretches, how fast it reels in, and how fast it lets go at the end. */
export const STRETCH_REACH = 16;
export const REEL_SPEED = 36;
export const REEL_END = 9;
/** What it costs someone who's gripping when they're pulled at or squirted, since they don't move. */
export const TUG = 0.25;
/** Each slippery patch is this far to either side of its middle, and lasts this long. */
export const SLIME_SIZE = 1.9;
export const SLIME_SECONDS = 5;
/** How much less feet hold on there. */
export const SLIME_GRIP = 0.28;
/** How far a burn reaches, what it costs the jalapeño, how it makes people jump, and how long before they can grab again. */
export const BURN_REACH = 9;
export const BURN_COST = 0.5;
export const BURN_JUMP = [7, 13] as const;
export const BURN_LOOSE = 1;
/** How far the juice goes, how much higher or lower someone can be, how hard it pushes, and how hard it pushes the tomato back. */
export const JUICE_REACH = 14;
export const JUICE_HIGH = 4.2;
export const JUICE_SPEED = [23, 7] as const;
export const JUICE_BACK = 12;
export const DECOYS = 3;
/** How the lettuce jumps up, how much it weighs while floating, and how fast it can come down. */
export const FLOAT_JUMP = 24;
export const FLOAT_WEIGHT = 0.18;
export const FLOAT_FALL = 4;

// --- Loose filling ---

export const FILLING_COUNT = 9;
export const FILLING_SIZE = [1.2, 1.8] as const;
/** How heavy a piece is, next to a player's 1. */
export const FILLING_WEIGHT = 0.3;
export const FILLING_GRIP = 1.6;
