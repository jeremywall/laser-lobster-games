/** Every number worth tuning, in one place. Times are in seconds and distances in meters. */

// --- Rounds ---

/** Each has its own town: a village, a city, and a city with a skyscraper (see town.ts). */
export const ROUNDS = 3;
export const ROUND_SECONDS = 90;
/** Everyone stands still in the new town. */
export const READY_SECONDS = 4;
/** Longer before the first round, so there's time to pick a monster and read how to play. */
export const FIRST_READY_SECONDS = 12;
/** The scores between rounds. */
export const SCORES_SECONDS = 7;
/** The winner, at the end. */
export const OVER_SECONDS = 14;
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
  office: { points: 5, hits: 4 },
  stadium: { points: 10, hits: 10 },
  bridge: { points: 10, hits: 18 },
  skyscraper: { points: 24, hits: 45 },
} as const;
/** Each player after the second makes every building this much tougher, so a big group doesn't run out of town. */
export const TOUGHER_EACH = 0.3;
/** Whoever brings a building down gets this share, rounded to a whole point. The rest goes to everyone else who hurt it. */
export const LAST_BLOW_SHARE = 2 / 3;

/**
 * The tall ones: how `high` they are, which is how far they reach, how `wide` they land either side of the line they fall along,
 * how many `seconds` they take to come down, how many `hits` they're worth to whatever they land on (more with more players, as
 * buildings get tougher), and what share of the way to toppling one `gust` from a moth gets them.
 */
export const TALL = {
  steeple: { high: 4.2, wide: 0.55, seconds: 1.1, hits: 12, gust: 0.4 },
  tower: { high: 3.7, wide: 0.55, seconds: 1.1, hits: 12, gust: 0.4 },
  skyscraper: { high: 7.2, wide: 1.05, seconds: 2.2, hits: 24, gust: 0.15 },
} as const;

// --- Powers ---

/** How long each monster's power lasts, and the wait from starting it until the next. */
export const POWERS = {
  lizard: { lasts: 0.55, wait: 7.5 },
  crab: { lasts: 0.45, wait: 6 },
  hamster: { lasts: 1.6, wait: 8.5 },
  moth: { lasts: 0.55, wait: 7.5 },
  frog: { lasts: 0.5, wait: 5 },
  dino: { lasts: 0.5, wait: 7 },
} as const;
/** Lizard: how far the soda goes, how wide it is either side, how fast it gets there, and how many smashes it's worth to each building. */
export const SODA_REACH = 6;
export const SODA_WIDE = 0.45;
export const SODA_SPEED = 16;
export const SODA_HITS = 4;
/** Crab: how near a tank or some trees must be to be what it picks up (or it's a car), how the throw goes, and what it's worth. */
export const GRAB_REACH = 1.9;
export const THROW_SPEED = 10;
export const THROW_LIFT = 1;
export const THROW_DROP = 5;
export const THROW_HITS = 9;
/** Hamster: how fast the ball goes, how quickly it turns (radians a second), and what it does to a building it can't flatten. */
export const ROLL_SPEED = 7.5;
export const ROLL_TURN = 4;
export const ROLL_HITS = 3;
/** Moth: how far the gust goes, how fast, and how many smashes it's worth to a low building (see TALL for the others). */
export const GUST_REACH = 5;
export const GUST_SPEED = 13;
export const GUST_HITS = 1;
/** Rivals in it are sent this fast, and slide for this long. */
export const GUST_PUSH = 9;
export const GUST_SLIP = 0.55;
/** Frog: how far the tongue goes, how fast, and how thick it is. A tall one can't be pulled apart, so it takes this many smashes instead. */
export const TONGUE_REACH = 5;
export const TONGUE_SPEED = 18;
export const TONGUE_WIDE = 0.35;
export const TONGUE_HITS = 6;
/** Dino: how far the spin reaches to a wall and to a rival, and what it's worth to each building. */
export const SPIN_REACH = 1.7;
export const SPIN_RIVAL_REACH = 2.2;
export const SPIN_HITS = 4;
/** Sliding from a push, they lose speed this quickly. */
export const SLIP_STOP = 3;

// --- The model train ---

export const TRAIN_SPEED = 5.5;
/** An engine and three wagons, this far apart. */
export const TRAIN_PARTS = 4;
export const TRAIN_GAP = 1.15;
/** It knocks over anyone this close to the middle of any part of it. */
export const TRAIN_REACH = 0.8;
/** A smash this close to it, in front of you, knocks it off the rails. */
export const DERAIL_REACH = 1.9;
/** Each part slides in toward the town this fast, slowing down this quickly, for this long at most, and hurts what it hits this much (more with more players). */
export const WRECK_SPEED = 9;
export const WRECK_STOP = 1.4;
export const WRECK_SECONDS = 1;
export const WRECK_HITS = 5;
/** It's back on the track this long after coming off. */
export const TRAIN_BACK = 18;

// --- The toy army ---

/** They come from this round on, this long after "go". */
export const ARMY_ROUND = 2;
export const ARMY_AFTER = 7;
/** This many tanks in the second round, one more in the third, and another with this many players. There's always one helicopter. */
export const TANKS = 2;
export const TANKS_CROWD = 5;
/** Down by parachute, from this high, in this long. */
export const PARACHUTE_HEIGHT = 7;
export const PARACHUTE_SECONDS = 2;
export const TANK_SPEED = 1.5;
export const HELI_SPEED = 2;
export const HELI_HEIGHT = 2.4;
/** They fire at someone within this far, this long after the last time (random each time), after aiming for this long. */
export const FIRE_REACH = 6;
export const FIRE_EVERY = [2.6, 4.6] as const;
export const AIM_SECONDS = 0.75;
/** How much likelier they are to pick whoever's in the lead than anyone else. */
export const LEADER_WEIGHT = 1.7;
/** A dart goes this fast, for this long. Whoever it hits is pushed this fast, and slides for this long. */
export const DART_SPEED = 9;
export const DART_SECONDS = 0.9;
export const DART_PUSH = 5;
export const DART_SLIP = 0.3;
/** What one's worth, and how long until another takes its place. */
export const TOY_POINTS = 1;
export const ARMY_BACK = 20;

// --- The cat ---

/** It wanders in once a round, from this round on, at a random time between these many seconds after "go". */
export const CAT_ROUND = 2;
export const CAT_COMES = [15, 58] as const;
/** It takes this long to arrive and to go, or this long if Dad shoos it away. */
export const CAT_ARRIVES = 2;
export const CAT_LEAVES = 1.6;
export const CAT_BOLTS = 0.8;
/** This many swipes of its paw, and then it's bored, with this long between them (random each time). */
export const CAT_SWIPES = 5;
export const SWIPE_GAP = [0.6, 1.2] as const;
/** How often a swipe is meant for a monster, not a building. */
export const SWIPE_AT_MONSTER = 0.6;
/** The shadow shows for this long before the paw lands. It follows whoever it's meant for, until this long before. */
export const SHADOW_SECONDS = 1.4;
export const SHADOW_STOPS = 0.75;
/** Everyone this close to the middle of the paw is batted off the table. It stays down for this long. */
export const PAW_REACH = 1.4;
export const PAW_STAYS = 0.45;
/** How long they fly for, before the wait to climb back up. */
export const BATTED_SECONDS = 0.7;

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
