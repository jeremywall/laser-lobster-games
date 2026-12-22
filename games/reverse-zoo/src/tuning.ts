/** Every number worth tuning, in one place. Times are in seconds and distances in meters. */

// --- Days ---

/** How many days the host can pick. The first is the default. */
export const DAY_CHOICES = [3, 5] as const;
export const DAY_SECONDS = 75;
/** Everyone stands still while the day is announced. */
export const READY_SECONDS = 4;
/** Longer before the first day, so there's time to read how to play. */
export const FIRST_READY_SECONDS = 8;
/** The scores between days. */
export const SCORES_SECONDS = 7;
/** The winner, at the end. */
export const OVER_SECONDS = 10;

// --- Signs ---

/** How long each sign lasts. */
export const SIGN_SECONDS = 15;
/** The gap before each sign, the first one of the day too. Four signs and their gaps fit in a day. */
export const SIGN_GAP = 3.5;
/** You have to keep doing what the sign says for this long before it counts. */
export const RIGHT_SECONDS = 0.5;
/** Which level of sign each day uses, by how many days there are. See signs.ts. */
export const DAY_LEVELS: Record<number, readonly (1 | 2 | 3)[]> = { 3: [1, 2, 3], 5: [1, 2, 2, 3, 3] };
/** "Close to" a prop is this near its middle. */
export const NEAR_REACH = 1.5;

// --- Moving ---

export const WALK_SPEED = 4.2;
/** How wide a player is, from the middle to the edge. */
export const PLAYER_RADIUS = 0.42;
/** Keep still if a player's browser goes quiet. */
export const INPUT_LASTS = 1.5;

// --- Props ---

/** You can grab a prop this close to its middle. */
export const GRAB_REACH = 1.25;
/** You put it down this far in front of you. */
export const PUT_DOWN = 0.7;
/** Room kept between a prop on the floor and the furniture and walls. */
export const PROP_RADIUS = 0.35;
/** How many of a prop there are while a sign needs it: about one for every two players, and always at least one short. */
export const propCount = (players: number) => Math.max(1, Math.min(players - 1, Math.ceil(players / 2)));
/** Extra props turn up at least this far from everyone, if there's a spot that is. */
export const PROP_CLEAR = 2;

// --- Shoving ---

/** A shove reaches someone whose middle is this close... */
export const SHOVE_REACH = 1.45;
/** ...and this much toward where you're facing: 1 is dead ahead and 0 is right beside you. */
export const SHOVE_FACING = 0.2;
/** From one shove until you can shove again. */
export const SHOVE_WAIT = 1.2;
/** A press this much too early still counts, as soon as it can. */
export const EARLY_PRESS = 0.15;
/** How fast it sends them sliding, and how quickly that dies away. Together, about a meter. */
export const SHOVE_SPEED = 6.5;
export const SHOVE_SLOWS = 6;
/** Being shoved: you can't do anything for this long... */
export const STUN_SECONDS = 0.5;
/** ...and then can't be shoved for this long. */
export const SAFE_SECONDS = 2;
/** The most peanuts a shove knocks out of someone. Only ones they picked up today. */
export const SHOVE_SPILLS = 3;
/** How far away a shoved person's prop lands, and the peanuts they spill. */
export const DROP_FAR = [0.9, 1.5] as const;
export const SPILL_FAR = [0.9, 1.8] as const;

// --- Peanuts ---

/** How many the first to do it right gets. */
export const BURST = 6;
/** After that, everyone doing it right gets one this often. */
export const TRICKLE_EVERY = 1.5;
/** How far from you your peanuts land. */
export const THROW_FAR = [0.3, 1.7] as const;
/** How long a peanut is in the air: thrown by the animals, and spilled by a shove. Nobody can pick it up yet. */
export const THROW_SECONDS = 0.8;
export const SPILL_SECONDS = 0.5;
/** Peanuts on the floor vanish after this long. */
export const PEANUT_LASTS = 6;
/** You pick one up by getting this close. */
export const PICK_REACH = 0.65;
