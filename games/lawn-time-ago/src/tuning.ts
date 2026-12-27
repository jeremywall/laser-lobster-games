/** Every number worth tuning, in one place. Distances are in units (a mower is about 4 long), times in seconds. */

// --- The race ---
export const TICK_MS = 50;
/** Picking a mower and a dad, before the first race only. */
export const PICK_SECONDS = 10;
/** Countdown before the race. */
export const READY_SECONDS = 4;
/** The jump between ages: the storm reaches you for the first part, and the rest shows what changed. */
export const STORM_SECONDS = 8;
export const SWEEP_SECONDS = 1;
/** Then the countdown at the start line of the next age, before anyone moves. */
export const SET_SECONDS = 3;
/** After it, everyone sets off over the line this far apart, in their order. */
export const RELEASE_GAP = 0.5;
/** How fast they're already going when they do. */
export const RELEASE_SPEED = 20;
/**
 * Until then they wait in pairs, this far from one pair to the next. Pairs take turns at being this
 * far to each side of the middle, so nobody's right behind anyone, where their camera is.
 */
export const QUEUE_SIDES = [3, 9] as const;
export const QUEUE_ROW = 7;
/** Left for everyone else once the first person finishes. */
export const LAST_CHANCE_SECONDS = 35;
/** If nobody gets round in this long, the storm comes anyway (or in the last age, the race ends). */
export const MAX_AGE_SECONDS = 300;
/** The points, awards and history book, at the end of the game and between races. */
export const DONE_SECONDS = 18;
export const BREAK_SECONDS = 15;
/** Where there's no room for both at once, the points show for this much of it, and then the book. */
export const BOARD_SHARE = 0.42;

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
/** Every bump gives this much more of a sideways shove, for getting people into a pond. */
export const BUMP_SHOVE = 1.35;
export const KNOCK_FADE = 3;
export const KNOCK_MAX = 24;
/** A bump closing at least this fast makes a sound and a jolt. */
export const BUMP_FELT = 4;

// --- The ponds, and getting stuck ---
export const POND_RADIUS = 11;
/** The middle of a pond is this far from the middle of the track. */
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
/** One state carries news of at most this many squares, which is about 15 KB. */
export const PART_SQUARES = 5000;

// --- History ---
/** How close you have to get to mow each kind of spot, past its own size. */
export const SPOT_REACH = 1.2;
/** Mowing through a hedge costs this share of your speed. */
export const HEDGE_SLOW = 0.45;
/** Half the width of a boost strip, one age after its flowers, two, three and four. */
export const STRIP_HALF = [2.6, 3.6, 4.6, 5.6] as const;
/** Half the length of a boost strip. */
export const STRIP_LENGTH = 7;
export const STRIP_BOOST = 0.9;
/** Half how thick a grown wall is. */
export const WALL_THICK = 1.6;

// --- What the nest and the weed turn into ---
/** The wanderers go from side to side of the track: this far from the middle each way, and this long there and back. */
export const WANDER_SWING = 8.5;
export const WANDER_SECONDS = 17;
/** The vines come this far in from the edge, give or take, and swing this many radians either way. */
export const VINE_REACH = 11.5;
export const VINE_STRETCH = 2;
export const VINE_SWING = 0.4;
/** How thick a vine is to a mower: a bit less than it looks. */
export const VINE_THICK = 1.3;

// --- Being hit ---
/** Anything that hits you holds you up for this long, and then nothing can hit you for this long. */
export const HURT_SECONDS = 1;
export const SAFE_SECONDS = 2;
/** Spinning: how quickly speed goes, per second, and the least it leaves you with. */
export const SPIN_DRAG = 1.7;
export const SPIN_SPEED = 6;
/** Slowed by clippings, a lasso or a vine: your top speed. */
export const SLOW_TOP = 9;
/** Sliding on water: how quickly speed goes, and the share of your steering that still works. */
export const SLIDE_DRAG = 1.3;
export const SLIDE_STEER = 0.2;

// --- Clippings ---
/** Squares of fresh grass that fill the bag. */
export const BAG_FULL = 600;
/** You can't spray with less than this share of a bag. */
export const BAG_LEAST = 0.25;
/** A full bag takes this much off your top speed. */
export const BAG_SLOW = 0.03;
/** How long a full bag takes to spray, and how often it leaves a puff. */
export const SPRAY_SECONDS = 1;
export const PUFF_EVERY = 0.15;
export const PUFF_RADIUS = 3;
export const PUFF_SECONDS = 1.8;

// --- Items ---
/** A pick-up comes back this long after someone takes it. */
export const PICKUP_SECONDS = 4;
export const PICKUP_REACH = 2.6;
/** The golden ones, for people in the back half, last this much longer. */
export const GOLD = 1.4;
/** An egg hatches this long after it's dropped, and what comes out waits this long for someone. */
export const HATCH_SECONDS = 1;
export const BABY_SECONDS = 20;
export const EGG_REACH = 2.4;
export const LANCE_SECONDS = 1.2;
export const LANCE_REACH = 4;
/** How hard a lance throws someone aside. */
export const LANCE_SHOVE = 17;
export const LASSO_SECONDS = 1.2;
/** How far ahead a lasso can catch someone, along the track. */
export const LASSO_REACH = 75;
/** How hard the rope pulls you toward them, in units/s². */
export const LASSO_PULL = 26;
/** The tug from a fence post, when there's nobody to catch. */
export const POST_SECONDS = 0.7;
export const HOSE_SECONDS = 1;
export const HOSE_REACH = 19;
export const PUDDLE_EVERY = 0.3;
export const PUDDLE_AHEAD = 15;
export const PUDDLE_RADIUS = 2.6;
export const PUDDLE_SECONDS = 2.5;
export const HOVER_SECONDS = 1.5;

// --- Boost boxes ---
/** How many groups of boxes each age has. Each is three boxes, side by side. */
export const BOX_GROUPS = 5;
/** How close the middle of a mower gets to a box to take it. */
export const BOX_REACH = 2.3;
/** From one box in a group to the next: more than twice the reach, so nobody takes two at once. */
export const BOX_GAP = 6;
/** The middle box is at most this far from the middle of the track, so there's always a way past. */
export const BOX_SIDE = 4;
/** A box comes back this long after someone takes it. */
export const BOX_SECONDS = 6;
/** Seconds of boost for each thing that can be inside. */
export const BOX_BOOST = { putt: 0.6, turbo: 1.2, mega: 2.2, rocket: 1.8 } as const;
/** How fast a rocket mower goes. Every other boost is BOOST_SPEED. */
export const ROCKET_SPEED = 48;
/** How often each is inside, for the front half and for the back half. Each adds up to 1. */
export const BOX_ODDS = {
  front: { putt: 0.45, turbo: 0.35, mega: 0.15, rocket: 0.05 },
  back: { putt: 0.315, turbo: 0.315, mega: 0.25, rocket: 0.12 },
} as const;
/** Where groups can be: this far along the track from any spot or row of pick-ups. */
export const BOX_CLEAR = 24;
/** Nothing you could crash into, and no sharp bend, for this far after one. */
export const BOX_RUNWAY = 75;
/** The tightest bend there can be in the runway, as the radius of its middle. */
export const BOX_BEND = 45;
/** Groups are at least this far from each other. */
export const BOX_SPREAD = 120;
