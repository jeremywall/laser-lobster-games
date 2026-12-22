/** Every number worth tuning, in one place. Times are in seconds and distances in meters. */

// --- Rounds ---

/** Each has its own layout of the village (see town.ts). */
export const ROUNDS = 3;
export const ROUND_SECONDS = 90;
/** Everyone stands still in the new town. */
export const READY_SECONDS = 4;
/** Longer before the first round, so there's time to pick a monster and read how to play. */
export const FIRST_READY_SECONDS = 12;
/** The scores between rounds. */
export const SCORES_SECONDS = 7;
/** The winner, at the end. */
export const OVER_SECONDS = 9;
/** With the whole town flat, the dust settles for this long before the round ends. */
export const FLAT_SECONDS = 1.6;

// --- Moves ---

export const RADIUS = 0.5;
export const HEIGHT = 1.5;
export const WALK_SPEED = 5;
/** How quickly they get going, stop, and turn in the air. */
export const GRIP = 12;
export const STOP = 14;
export const AIR_GRIP = 0.4;
export const GRAVITY = 20;
export const HOP_SPEED = 7;
/** They walk straight up anything this high. */
export const STEP_UP = 0.3;
/** Buildings are this much wider to walk into than they look, so nobody stands half inside one. */
export const ELBOW_ROOM = 0.38;
/** A press this much too early still counts, as soon as it can. */
export const EARLY_PRESS = 0.15;
/** Keep still if a player's browser goes quiet. It repeats itself twice a second while they move. */
export const INPUT_LASTS = 1;
/** Rivals are judged by where they were on the smasher's screen, up to this far back. */
export const MAX_REWIND = 0.3;

// --- Smashing ---

export const SMASH_WAIT = 0.6;
/** How far a smash reaches, from the middle of the monster to the nearest wall, and to the middle of a rival. */
export const SMASH_REACH = 1.2;
export const SMASH_RIVAL_REACH = 1.75;
/** How far to either side of straight ahead, in radians. */
export const SMASH_ARC = 1.1;
/** A rival who's knocked over goes this fast across and up, skids to a stop this quickly, and stays down this long... */
export const KNOCK_SPEED = 8.5;
export const KNOCK_LIFT = 3.2;
export const DOWN_STOP = 2.6;
export const DOWN_SECONDS = 1;
/** ...and then can't be knocked over again for this long. The same goes after the toy box and after climbing back up. */
export const SAFE_SECONDS = 2;
/** Falling into a building at least this fast hurts it as much as this many smashes. */
export const CRASH_SPEED = 2.5;
export const CRASH_HITS = 3;

// --- Off the table ---

/** This far below the tabletop, they've fallen off... */
export const OFF_DROP = 1.2;
/** ...and they climb back up after this long, with a little jump. */
export const CLIMB_SECONDS = 3;
export const CLIMB_LIFT = 4;

// --- The town ---

export const FLOOR_HEIGHT = 0.75;
/** Points for the whole building, and how many smashes each floor takes with two players (the tall ones are all one piece). */
export const BUILDINGS = {
  house: { points: 1, hits: 3 },
  shop: { points: 2, hits: 4 },
  barn: { points: 5, hits: 8 },
  hall: { points: 5, hits: 5 },
  church: { points: 5, hits: 8 },
  steeple: { points: 10, hits: 12 },
  tower: { points: 10, hits: 12 },
} as const;
/** Each player after the second makes every building this much tougher, so a big group doesn't run out of town. */
export const TOUGHER_EACH = 0.3;
/** Whoever brings a building down gets this share, rounded to a whole point. The rest goes to everyone else who hurt it. */
export const LAST_BLOW_SHARE = 2 / 3;

/** The tall ones take this long to come down... */
export const TOPPLE_SECONDS = 1.1;
/** ...and are this tall, which is how far they reach... */
export const TALL = { steeple: 4.2, tower: 3.7 } as const;
/** ...and this wide either side of the line they fall along. */
export const TOPPLE_WIDTH = 0.55;
/** They hurt whatever they land on as much as this many smashes (more with more players, as buildings get tougher). */
export const TOPPLE_HITS = 12;

// --- Dad ---

/** How many times he comes each round: one or the other, at random. */
export const VISITS = [2, 3] as const;
/** He never comes in the first or last part of the round, and there's always a breather between two visits. */
export const QUIET_SECONDS = 10;
export const VISIT_GAP = 7;
/** Footsteps and a creak... */
export const STEPS_SECONDS = 2;
/** ...then the door opens, and he looks for between this long and this long... */
export const LOOK_SECONDS = [3, 5] as const;
/** ...or he only stops at the door, and goes away again. This is how often. At least one visit a round is a real look. */
export const PAUSE_CHANCE = 0.25;
export const PAUSE_SECONDS = 1.5;
/** Nobody's caught this soon after he starts looking, or after they can move again. */
export const GRACE_SECONDS = 0.3;
/** A push of the stick smaller than this isn't moving. */
export const STILL = 0.08;
export const BOX_SECONDS = 5;
export const BOX_COST = 3;
