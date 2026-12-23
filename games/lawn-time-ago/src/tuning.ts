/** Every number worth tuning, in one place. Distances are in units (a mower is about 4 long), times in seconds. */

// --- The race ---
export const TICK_MS = 50;
/** Countdown before the race. */
export const READY_SECONDS = 4;
/** The jump between ages: the storm reaches you for the first part, and the rest shows what changed. */
export const STORM_SECONDS = 3.6;
export const SWEEP_SECONDS = 0.6;
/** After the jump, everyone comes out of the storm this far apart, in their order. */
export const RELEASE_GAP = 0.5;
/** How fast they're already going when they do. */
export const RELEASE_SPEED = 20;
/** Left for everyone else once the first person finishes. */
export const LAST_CHANCE_SECONDS = 20;
/** If nobody gets round in this long, the storm comes anyway (or in the last age, the race ends). */
export const MAX_AGE_SECONDS = 180;
/** The results. */
export const DONE_SECONDS = 11;

// --- Points ---
export const PLACE_POINTS = [10, 8, 6, 5, 4, 3, 2, 1] as const;
export const GRASS_POINTS = [4, 2, 1] as const;

// --- The track ---
/** Half the width of the lawn everyone races on. */
export const HALF_WIDTH = 14;
/** Half the width of the shortcut. */
export const CUT_HALF = 6.5;
/** The middle of a mower stops this far short of the edge. */
export const EDGE = 1.4;

// --- Driving ---
export const TOP_SPEED = 30;
export const BOOST_SPEED = 40;
export const REVERSE_SPEED = 9;
export const GAS = 19;
export const BRAKE = 45;
export const REVERSE_GAS = 14;
/** How quickly you slow down when you let go, per second. */
export const COAST = 0.7;
export const BOOST_GAS = 55;
/** How quickly speed over the limit goes, in units/s². */
export const OVER_SPEED = 26;
/** Turning, in radians a second: standing still, and this much less at top speed. */
export const TURN = 2.2;
export const TURN_FADE = 0.95;
/** With gas on you can always turn as if going this fast, so nobody's stuck nose first in a wall. */
export const PIVOT_SPEED = 3.5;

// --- Drifting ---
/** You need this much speed and steering to start sliding, and this much speed to keep it up. */
export const DRIFT_SPEED = 16;
export const DRIFT_STEER = 0.3;
export const DRIFT_KEEP = 11;
/** A slide turns this fast by itself, and steering adds or takes away this much. */
export const DRIFT_TURN = 1.4;
export const DRIFT_BEND = 0.75;
/** Sliding costs a little speed. */
export const DRIFT_TOP = 28;
/** Charge builds by a second for each second of a hard slide (less for a gentle one). */
export const DRIFT_SMALL = 0.55;
export const DRIFT_BIG = 1.15;
export const SMALL_BOOST = 0.55;
export const BIG_BOOST = 1;

// --- Bumping ---
export const MOWER_RADIUS = 1.5;
/** How bouncy a bump is: 0 is a dead stop together, 1 is a perfect rebound. */
export const BUMP_BOUNCE = 0.7;
/** Touching mowers always part at least this fast. */
export const BUMP_MIN = 5;
/** Every bump gives this much more of a sideways shove, for getting people into the pond. */
export const BUMP_SHOVE = 1.35;
export const KNOCK_FADE = 3;
export const KNOCK_MAX = 24;
/** A bump closing at least this fast makes a sound and a jolt. */
export const BUMP_FELT = 4;

// --- The pond, and getting stuck ---
export const POND_RADIUS = 11;
/** The middle of the pond is this far from the middle of the track. */
export const POND_SIDE = 15;
export const DUNK_SECONDS = 2;
/** Trying to drive for this long while hardly moving puts you back on the track. */
export const STUCK_SECONDS = 2.5;
export const STUCK_DISTANCE = 2;

// --- Grass ---
/** The lawn is a grid of squares this big. */
export const CELL = 1.5;
/** How far from the middle of a mower it cuts. */
export const DECK = 2.1;

// --- History ---
/** How close you have to get to mow each kind of spot, past its own size. */
export const SPOT_REACH = 1.2;
/** Mowing through a hedge costs this share of your speed. */
export const HEDGE_SLOW = 0.45;
/** Half the width of a boost strip, one age and two ages after its flowers. */
export const STRIP_HALF = [2.6, 4.6] as const;
/** Half the length of a boost strip. */
export const STRIP_LENGTH = 7;
export const STRIP_BOOST = 0.9;
/** Half how thick a grown wall is. */
export const WALL_THICK = 1.6;
