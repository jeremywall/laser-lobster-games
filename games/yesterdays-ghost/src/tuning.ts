/** Every number worth tuning, in one place. Times are in seconds and distances in meters. */

// --- Rounds ---

export const ROUND_SECONDS = 30;
/** The countdown before each round, with everyone at their own door. */
export const READY_SECONDS = 4;
/** Longer before the first round, so there's time to read how to play. */
export const FIRST_READY_SECONDS = 9;
/** The night running backward on screen between rounds. */
export const REWIND_SECONDS = 3;
/** The scores between rounds. */
export const SCORES_SECONDS = 5;
/** The winner, at the end. */
export const OVER_SECONDS = 9;
/** What treasure is multiplied by in the last round. */
export const LAST_ROUND_WORTH = 2;

// --- Moving ---

export const WALK_SPEED = 5.2;
/** How wide a player is, from the middle to the edge. */
export const PLAYER_RADIUS = 0.4;
/** Keep still if a player's browser goes quiet. */
export const INPUT_LASTS = 1.5;

// --- Treasure ---

export const SMALL_WORTH = 1;
export const BIG_WORTH = 3;
/** How many pieces appear each round: so many, and so many more for each player. */
export const SMALL_PIECES = { base: 4, each: 2 } as const;
export const BIG_PIECES = { base: 1, each: 1 } as const;
/** The most you can carry. */
export const CARRY_MOST = 3;
/** How much of your speed each piece you carry takes away. */
export const CARRY_SLOWS = 0.12;
/** You pick up treasure by getting this close to its middle. */
export const PICK_REACH = 0.8;
/** You score by getting this close to the middle of your own doormat. */
export const DOOR_REACH = 1.1;
/** Dropped treasure can't be picked up again for this long, so it doesn't jump straight back. */
export const DROP_WAIT = 0.4;
/** How far dropped treasure scatters, when knocked down and when knocked loose by a dash. */
export const SCATTER = 0.6;
export const LOOSE_FLIES = 1.5;
/** No two pieces start closer together than this, or closer than this to a doormat, if there's room. */
export const PIECE_GAP = 1.6;
export const PIECE_FROM_DOOR = 2.6;

// --- Dashing ---

export const DASH_SPEED = 12;
export const DASH_SECONDS = 0.2;
/** From the start of one dash until you can start the next. */
export const DASH_WAIT = 3;
/** A press this much too early still counts, as soon as it can. */
export const EARLY_PRESS = 0.15;
/** A dash hits a rival who comes this close, middle to middle. */
export const DASH_REACH = 0.95;
/** Dashes are judged by where the dasher's screen showed everyone, up to this long ago. */
export const MAX_REWIND = 0.3;

// --- Ghosts ---

/** A ghost knocks down a rival who comes this close, middle to middle. */
export const GHOST_REACH = 0.75;
/** A ghost slower than this, in meters a second, counts as standing still, and can't knock anyone down. */
export const STILL_SPEED = 0.6;
/** Ghosts can't knock anyone down for this long at the start of a round. */
export const HARMLESS_SECONDS = 2;
/** Being knocked down: you can't move or dash for this long... */
export const DOWN_SECONDS = 1;
/** ...and then ghosts and dashes can't touch you for this long. */
export const SAFE_SECONDS = 2;
/** With more players than CROWD, only each player's last CROWD_GHOSTS ghosts stay. */
export const CROWD = 4;
export const CROWD_GHOSTS = 3;
/** How far ahead a ghost's trail shows. */
export const TRAIL_SECONDS = 1;
