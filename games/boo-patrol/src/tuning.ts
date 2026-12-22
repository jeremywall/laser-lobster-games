/**
 * Every number that sets how Boo Patrol plays, in one place. Distances are in meters, times in
 * seconds, speeds in meters a second and angles in radians.
 */

export const TICK_MS = 50;

// --- Difficulty ---

export type Difficulty = 'normal' | 'easy';
/** How many ghosts there are, for a crew of 1, 2, 3 and 4. */
export const GHOSTS: Record<Difficulty, [number, number, number, number]> = {
  normal: [4, 7, 8, 9],
  easy: [3, 5, 6, 7],
};
/** How fast the fright meter (0 to 100) rises while any ghost is loose, a second. */
export const FRIGHT_RATE: Record<Difficulty, number> = { normal: 0.55, easy: 0.38 };
/** Banking every ghost would take this much off the fright meter in all, shared between them. */
export const BANK_RELIEF = 45;
/** How long a ghost puffs itself up before it swoops: your time to dodge. */
export const SWOOP_WARNING: Record<Difficulty, number> = { normal: 1.2, easy: 1.6 };

// --- The shape of a game ---

/** The crew by the van, told how many ghosts there are. */
export const READY_SECONDS = 6;
/** After losing the floor, before the crew's one more try. */
export const LOST_SECONDS = 7;
/** The result, at the end. */
export const OVER_SECONDS = 10;
/** How many times a crew may try the floor. */
export const TRIES = 2;

// --- The crew ---

export const WALK_SPEED = 5.5;
/** Walking while your beam is on, and while carrying a lunchbox, as a share of WALK_SPEED. */
export const BEAMING_SLOW = 0.65;
export const CARRY_SLOW = 0.88;
/** Keep still, and let go of the beam, if a player's browser goes quiet. */
export const INPUT_LASTS = 1.5;

// --- Beams ---

export const BEAM_RANGE = 10;
/** A beam locks on to a ghost this far either side of where you point. */
export const LOCK_ANGLE = 0.38;
/** A locked beam stretches this far before it snaps. */
export const SNAP_RANGE = 13;
/** Point this far off the ghost, or let a wall come between, for SNAP_SECONDS, and the beam slips off. */
export const SNAP_ANGLE = 1.2;
export const SNAP_SECONDS = 0.7;
/** After wriggling free, a ghost can't be locked on to again for this long. */
export const SLIPPERY = 1;
/** A fresh ghost held by one beam wriggles free after somewhere between these. */
export const WRIGGLE: [number, number] = [2.2, 6];
/** Every other beam that joins in puts the wriggle off by this much. */
export const WRIGGLE_EXTRA = 5;
/** One beam tires a ghost out in this long. Two do it in half the time. */
export const TIRE_SECONDS = 4;
/** A tired ghost let go is fresh again after this long. */
export const REST_SECONDS = 9;
/** Beams reel a ghost they can drag to this far in front of you. */
export const HOLD_NEAR = 2.6;
export const HOLD_FAR = 4;

// --- Moving ghosts ---

/** How fast one beam's ghost still pulls away. */
export const PULL_SPEED = 1.3;
/** How fast two or more beams drag a ghost, and one beam a tired ghost. */
export const DRAG_SPEED = 3.6;
export const TIRED_DRAG_SPEED = 1.9;
export const FLOAT_SPEED = 1.8;
export const FLEE_SPEED = 4.6;
export const HIDE_SPEED = 3;
/** A fright: fleeing after wriggling free, and the shorter dart when flushed out of the furniture. */
export const FLEE_SECONDS = 1.8;
export const DART_SECONDS = 0.7;
/** How long a ghost stays hidden, and how long it floats about, somewhere between these. */
export const HIDDEN_FOR: [number, number] = [14, 28];
export const OUT_FOR: [number, number] = [9, 16];
/** Shine a beam at a ghost's hiding place this long to flush it out. */
export const FLUSH_SECONDS = 0.7;
export const FLUSH_RANGE = 8;
/** A beam catches on furniture this far either side of where you point. */
export const SHINE_ANGLE = 0.26;

// --- Swooping and slime ---

/** A floating ghost thinks about swooping this long after coming out, or after its last swoop. */
export const SWOOP_AFTER: [number, number] = [4, 9];
export const SWOOP_SIGHT = 8;
export const SWOOP_SPEED = 8.5;
export const SWOOP_SECONDS = 1.1;
/** How fast a swoop can bend toward you, in radians a second. */
export const SWOOP_TURN = 1.1;
export const SWOOP_HIT = 0.95;
export const SLIME_SECONDS = 8;
/** Nobody is slimed again for this long after the slime comes off. */
export const SLIME_SAFE = 4;
/** How close a teammate stands to blow slime off with the hair dryer. */
export const CLEAN_REACH = 2.4;

// --- Crossed beams ---

/** Beams crossed this long blast apart. They spark until then. */
export const CROSS_SECONDS = 1;
/** Uncrossed, the sparks die down this many times faster than they built up. */
export const CROSS_CALM = 2;
export const BLAST_SPEED = 10;
export const BLAST_DRAG = 4;
/** How long a blast shuts off those beams. */
export const SHUT_SECONDS = 3;

// --- Lunchbox traps ---

export const TRAP_COUNT = 2;
export const TRAP_REACH = 2;
/** How close to the van you bank a full trap. */
export const VAN_REACH = 2;
export const SLIDE_SPEED = 9;
export const SLIDE_DRAG = 2.4;
/** A held ghost this close to an open trap is caught. */
export const CATCH_REACH = 1.2;
/** A full trap left on the floor this long tempts another ghost to come and open it. */
export const BREAKOUT_SECONDS = 10;
/** How fast that ghost comes, and how long it fiddles with the catch before the trap opens. */
export const RAID_SPEED = 3.4;
export const RAID_SECONDS = 3;

// --- The scanner ---

/** The scanner starts beeping this far from a hidden ghost, and is at its fastest this close. */
export const SCAN_RANGE = 13;
export const SCAN_CLOSE = 2;
/** A wall between you and the ghost weakens the scanner to this share. */
export const SCAN_WALL = 0.45;
