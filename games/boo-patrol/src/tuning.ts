/**
 * Every number that sets how Boo Patrol plays, in one place. Distances are in meters, times in
 * seconds, speeds in meters a second and angles in radians.
 */

export const TICK_MS = 50;

// --- Difficulty ---

export type Difficulty = 'easy' | 'normal' | 'hard';
type ByCrew = [number, number, number, number];
/** How many ghosts there are on each floor, for a crew of 1, 2, 3 and 4. A splitter counts as the three it bursts into. */
export const GHOSTS: Record<Difficulty, [ByCrew, ByCrew, ByCrew]> = {
  normal: [[4, 7, 8, 9], [5, 8, 9, 10], [2, 4, 5, 6]],
  easy: [[3, 5, 6, 7], [4, 6, 7, 8], [1, 3, 4, 5]],
  hard: [[4, 7, 8, 9], [5, 8, 9, 10], [2, 5, 6, 7]],
};
/**
 * What kinds of ghost there are. `basic` is the one the first floor is full of, `little` is what a
 * splitter bursts into, and `boss` is Old Grumblewick, who turns up once the third floor's ghosts are in the van.
 */
export type GhostKind = 'basic' | 'thrower' | 'pretender' | 'possessor' | 'splitter' | 'little' | 'boss';
type KindsByCrew = [GhostKind[], GhostKind[], GhostKind[], GhostKind[]];
/** Which of each floor's ghosts aren't basic ones. A possessor or a splitter would be no fun with nobody there to help. */
export const SPECIALS: Record<Difficulty, [KindsByCrew, KindsByCrew, KindsByCrew]> = {
  normal: [[[], [], [], []], [
    ['thrower', 'pretender'],
    ['thrower', 'pretender', 'possessor', 'splitter'],
    ['thrower', 'pretender', 'pretender', 'possessor', 'splitter'],
    ['thrower', 'thrower', 'pretender', 'pretender', 'possessor', 'splitter'],
  ], [
    ['pretender'],
    ['pretender', 'possessor'],
    ['pretender', 'possessor', 'splitter'],
    ['pretender', 'possessor', 'splitter'],
  ]],
  easy: [[[], [], [], []], [
    ['thrower', 'pretender'],
    ['thrower', 'pretender', 'possessor', 'splitter'],
    ['thrower', 'pretender', 'possessor', 'splitter'],
    ['thrower', 'pretender', 'pretender', 'possessor', 'splitter'],
  ], [
    ['pretender'],
    ['pretender', 'possessor'],
    ['pretender', 'possessor'],
    ['pretender', 'possessor'],
  ]],
  hard: [[[], [], [], []], [
    ['thrower', 'thrower', 'pretender', 'pretender'],
    ['thrower', 'thrower', 'pretender', 'pretender', 'possessor', 'splitter'],
    ['thrower', 'thrower', 'pretender', 'pretender', 'possessor', 'possessor', 'splitter'],
    ['thrower', 'thrower', 'pretender', 'pretender', 'pretender', 'possessor', 'possessor', 'splitter'],
  ], [
    ['pretender', 'pretender'],
    ['pretender', 'possessor', 'splitter'],
    ['pretender', 'pretender', 'possessor', 'splitter'],
    ['pretender', 'pretender', 'possessor', 'possessor', 'splitter'],
  ]],
};
/**
 * How fast the fright meter (0 to 100) rises while any ghost is loose, a second, on each floor, for a crew of 1, 2, 3 and 4.
 * The first floor is a warm-up. The boss has a rate of his own, below.
 */
export const FRIGHT_RATE: Record<Difficulty, [ByCrew, ByCrew, ByCrew]> = {
  normal: [[0.65, 0.62, 0.6, 0.6], [0.97, 0.86, 0.78, 0.73], [0.97, 0.86, 0.78, 0.73]],
  easy: [[0.38, 0.38, 0.38, 0.38], [0.35, 0.35, 0.35, 0.35], [0.35, 0.35, 0.35, 0.35]],
  hard: [[0.7, 0.66, 0.65, 0.65], [0.98, 0.87, 0.82, 0.76], [0.98, 0.87, 0.82, 0.76]],
};
/** Bots leave the best bits to people, which takes longer, so it rises this much slower for each one in the crew. Not for the boss. */
export const BOT_CALM = 0;
/** Banking every ghost would take this much off the fright meter in all, shared between them. */
export const BANK_RELIEF: Record<Difficulty, number> = { normal: 30, easy: 45, hard: 28 };
/** How long a ghost puffs itself up before it swoops: your time to dodge. */
export const SWOOP_WARNING: Record<Difficulty, number> = { normal: 1.2, easy: 1.6, hard: 0.9 };

// --- The shape of a game ---

/** The crew by the van, told how many ghosts there are. */
export const READY_SECONDS = 6;
/** How many rounds a game has: one on each floor. */
export const ROUNDS = GHOSTS.normal.length;
/** After losing a round, before the crew's one more try. */
export const LOST_SECONDS = 7;
/** The result and everyone's award, at the end. */
export const OVER_SECONDS = 16;
/** Losing this many rounds ends the game: one can be tried again. */
export const LOSSES = 2;
/** The pay and the vote for an upgrade, between rounds. */
export const VOTE_SECONDS = 18;
/** Once everyone has voted there's only this long left, in case someone changes their mind. */
export const VOTED_SECONDS = 2.5;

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
export const REST_SECONDS = 12;
/** Beams reel a ghost they can drag to this far in front of you. */
export const HOLD_NEAR = 2.6;
export const HOLD_FAR = 4;

/** A beam overheats after this long, and then takes COOL_SECONDS to cool down. Let go early and it cools as fast. */
export const OVERHEAT_SECONDS = 10;
export const COOL_SECONDS = 3;
/** While two or more beams hold the same ghost, each heats up at this share of the speed. Not on the boss: everyone's always on him. */
export const SHARED_HEAT = 0.5;
/** The warning beeps start at this share of the way to overheating. */
export const HEAT_WARNING = 0.65;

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
/** A worn-out ghost gets away at this share of its speed, so one person can catch it again once their beam cools. */
export const SLEEPY_SLOW = 0.3;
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
export const SWOOP_AFTER: Record<Difficulty, [number, number]> = { normal: [3, 7], easy: [4, 9], hard: [2, 5] };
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

/** Throwers and possessors can't sit still: they stay hidden only this long, and a possessor swoops this soon. */
export const RESTLESS: [number, number] = [6, 14];
export const EAGER: [number, number] = [2, 5];

// --- The food thrower ---

/** How long it takes to help itself in the kitchen, and how much it comes away with. */
export const LOAD_SECONDS = 1.6;
export const ARMFUL = 4;
/** It winds up this long before each throw, and throws again after somewhere between these. */
export const THROW_WARNING: Record<Difficulty, number> = { normal: 0.8, easy: 1.1, hard: 0.6 };
export const THROW_EVERY: [number, number] = [1.6, 3];
export const THROW_SIGHT = 9;
export const FOOD_SPEED = 9;
/** Food lands after this long if it hasn't hit anything. */
export const FOOD_SECONDS = 1.3;
export const FOOD_HIT = 0.75;
/** A plate that hits you knocks you back this fast, and makes you let go of your ghost. */
export const PLATE_BUMP = 4.5;
/** What each thrown plate takes out of the pay, and adds to the fright meter. They all break. */
export const PLATE = { cost: 5, scare: 0.4 };

// --- The pretender ---

/** How many real lamps, chairs and plants stand about, on a floor that has them. */
export const PROPS = 7;
/** Found out, it's too flustered to pretend again for somewhere between these. */
export const FLUSTERED: [number, number] = [16, 26];
/** It won't settle this close to anyone. */
export const SETTLE_AWAY = 4;

// --- The possessor ---

/** How long it stays in someone, if nobody blows it out. */
export const POSSESS_SECONDS = 8;
/** Nobody is possessed again for this long afterward. */
export const POSSESS_SAFE = 10;
/** Blown out with the hair dryer, it's this tired already, from 0 to 1. */
export const BLOWN_TIRED = 0.5;

// --- The splitter ---

/** Two beams burst it in this long. One does nothing but slow it down. */
export const BURST_SECONDS = 4;
/** It bursts at once if it's held this close to an open trap. */
export const BURST_REACH = 2;
export const LITTLE_ONES = 3;
/** How fast each kind moves by itself, as a share of a basic ghost's speed. */
export const KIND_SPEED: Record<GhostKind, number> = { basic: 1, thrower: 1.1, pretender: 1.1, possessor: 1.05, splitter: 0.75, little: 1.3, boss: 1 };
/** The little ones tire this many times faster. */
export const LITTLE_TIRES = 2;

// --- The boss: Old Grumblewick ---

/** He takes this long to get up, with a warning, before anything happens. */
export const WAKE_SECONDS = 5;
/** The fright meter comes down to this as he does, if it was higher, so nobody meets him with the hotel nearly lost. */
export const BOSS_CALM: Record<Difficulty, number> = { normal: 35, easy: 20, hard: 40 };
/** And then rises this fast, a second, until he's caught. */
export const BOSS_FRIGHT: Record<Difficulty, ByCrew> = {
  normal: [1.08, 1.0, 0.86, 0.82], easy: [0.28, 0.28, 0.28, 0.28], hard: [1.1, 1.02, 0.88, 0.84],
};
/** How many seconds of beam wear him out, added up over everyone's, for a crew of 1, 2, 3 and 4. */
export const BOSS_GRIT: Record<Difficulty, ByCrew> = { normal: [18, 44, 68, 88], easy: [12, 31, 48, 64], hard: [20, 47, 73, 92] };
export const BOSS_SPEED = 1.7;
/** Held by a beam, he moves at this share of that. */
export const BOSS_HELD = 0.45;
/** He does something nasty again after somewhere between these, this many times sooner once he's half worn out, and later for one person alone. */
export const BOSS_EVERY: [number, number] = [2.2, 3.8];
export const BOSS_CROSS = 0.72;
export const BOSS_ALONE = 1.3;
/** He puffs up this long before he spits slime. */
export const SPIT_WARNING: Record<Difficulty, number> = { normal: 1, easy: 1.4, hard: 0.75 };
/** Three blobs at whoever's closest, this far apart (in radians), and one at everyone else he can see within SPIT_SIGHT. */
export const SPIT_SPREAD = 0.42;
export const SPIT_SIGHT = 15;
export const GOO_SPEED = 7.5;
export const GOO_SECONDS = 2;
/** He raises his arms this long before he bangs on the roof and furniture falls out of the sky. */
export const SLAM_WARNING: Record<Difficulty, number> = { normal: 0.8, easy: 0.8, hard: 0.6 };
/** Its shadow shows where, for this long. */
export const DROP_SECONDS: Record<Difficulty, number> = { normal: 1.5, easy: 2, hard: 1.2 };
/** One piece for everyone on the roof, and this many more. */
export const DROP_EXTRAS = 2;
export const DROP_HIT = 1.3;
/** A piece that hits you knocks you away this fast. */
export const DROP_BUMP = 7;
/** What each hit, from slime or furniture, adds to the fright meter, for a crew of 1, 2, 3 and 4: he aims at everyone at once. */
export const HIT_SCARE: ByCrew = [3.5, 1.6, 1.1, 0.7];
/** Worn out, he sits down in a daze for this long, for a crew of 1, 2, 3 and 4 (and EASY_DAZE more on Easy). */
export const DAZE_SECONDS: ByCrew = [40, 32, 28, 28];
export const EASY_DAZE = 10;
/** If nobody catches him in time, he gets up this worn out, and adds this to the fright meter. */
export const DAZE_KEEPS = 0.55;
export const DAZE_SCARE = 5;
/** He's heavy: beams drag him at this share of the speed of another ghost. */
export const BOSS_HEAVY = 0.75;
/** It takes both traps, open and this close to him at once. */
export const BOSS_REACH = 3;

// --- Crossed beams ---

/** Beams crossed this long blast apart. They spark until then. */
export const CROSS_SECONDS = 1;
/** Uncrossed, the sparks die down this many times faster than they built up. */
export const CROSS_CALM = 2;
export const BLAST_SPEED = 10;
export const BLAST_DRAG = 4;

// --- Lunchbox traps ---

export const TRAP_COUNT = 2;
export const TRAP_REACH = 2;
/** How close to the van you bank a full trap. */
export const VAN_REACH = 2;
export const SLIDE_SPEED = 9;
export const SLIDE_DRAG = 2.4;
/** Slower than this, it has stopped, and opens if there's room in it. */
export const SLIDE_STOP = 0.5;
/** Use won't pick up a trap that opened less than this long ago, so an extra press doesn't shut it again. */
export const JUST_OPENED = 1;
/** A held ghost this close to an open trap is caught. */
export const CATCH_REACH = 1.2;
/** An open trap pulls a held ghost toward it from this close, this fast, so nobody has to aim perfectly. */
export const TUG_REACH = 2.5;
export const TUG_SPEED = 1;
/** A full trap left on the floor this long tempts another ghost to come and open it. */
export const BREAKOUT_SECONDS = 10;
/** How fast that ghost comes, and how long it fiddles with the catch before the trap opens. */
export const RAID_SPEED = 3.4;
export const RAID_SECONDS = 3;

// --- Pay, and things that break ---

/** Pay for each ghost in the van. */
export const GHOST_PAY = 100;
/** And for the boss. */
export const BOSS_PAY = 500;
export type Fragile = 'plates' | 'vase' | 'lamp' | 'chandelier';
/** What each thing takes out of the pay, and adds to the fright meter, when it breaks. */
export const FRAGILE: Record<Fragile, { cost: number; scare: number }> = {
  plates: { cost: 15, scare: 1 },
  vase: { cost: 30, scare: 1.5 },
  lamp: { cost: 40, scare: 1.5 },
  chandelier: { cost: 100, scare: 5 },
};
/** A ghost this close to something can knock it over. */
export const SMASH_REACH = 0.8;
/** The chance that a loose ghost does, each time it rushes by. One held by a beam always does. */
export const SMASH_CHANCE: Record<Difficulty, number> = { normal: 0.6, easy: 0.4, hard: 0.7 };
/** A blast breaks everything this close to it, unless a wall is in the way. */
export const BLAST_REACH = 4.5;

// --- Upgrades ---

/** At this share of the pay for a round with nothing broken, or more, the upgrades on offer are the super kind. */
export const GOOD_PAY = 0.9;
/** How many upgrades there are to vote on. */
export const OFFERS = 3;
// What each upgrade does: without it, with it, and with the super kind.
/** How many times longer a beam lasts before it overheats. */
export const COOLER_BEAMS = [1, 1.3, 1.6] as const;
/** How many times faster beams drag a ghost. */
export const STRONGER_PULL = [1, 1.35, 1.7] as const;
/** How many of the crew's two traps hold two ghosts. */
export const DOUBLE_TRAPS = [0, 1, 2] as const;
/** How many times faster everyone walks. */
export const FASTER_SHOES = [1, 1.15, 1.3] as const;
/** How many splats each raincoat shrugs off in a round. */
export const RAINCOATS = [0, 2, 99] as const;

// --- The scanner ---

/** The scanner starts beeping this far from a hidden ghost, and is at its fastest this close. */
export const SCAN_RANGE = 13;
export const SCAN_CLOSE = 2;
/** A wall between you and the ghost weakens the scanner to this share. */
export const SCAN_WALL = 0.45;
