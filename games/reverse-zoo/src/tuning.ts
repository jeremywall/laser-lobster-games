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
/** On a sign for two, partners have to be this near each other to pair up, and stay this near. */
export const PARTNER_REACH = 1.6;
export const PARTNER_KEEPS = 1.9;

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

// --- Signs that change ---

/** How likely a day is to have one sign that a monkey swaps halfway through. Never the first day. */
export const SWAP_CHANCE = 0.75;
/** How long the monkey peeks out, before and after it swaps the sign. */
export const PEEK_BEFORE = 0.9;
export const PEEK_AFTER = 1.5;

// --- Feeding time ---

/** The bucket takes this long to tip, and then you can eat for the rest of a sign's time. */
export const POUR_SECONDS = 3;
/** You can eat with your middle this close to the trough. */
export const EAT_REACH = 0.95;
/** Eating happily earns something this often: one peanut each for the first few, and then two. */
export const EAT_EVERY = 1.5;
export const EAT_WARMS_UP = 2;
/** Stop, and you pull a face for this long. You can't eat until it's over. */
export const FACE_SECONDS = 1.3;

// --- The gorilla ---

/** He knocks this long before he comes in. */
export const KNOCK_SECONDS = 3;
/** How long he stays. He finishes what he's doing first. */
export const GORILLA_STAYS = [12, 15] as const;
/** When he knocks, in seconds into the day: the first day, and the first visit of the other days. */
export const VISIT_FIRST_DAY = [20, 30] as const;
export const VISIT_EARLY = [6, 10] as const;
/** His second visit from day 2, before feeding time or straight after it. */
export const VISIT_BEFORE_FOOD = [35, 37] as const;
export const VISIT_AFTER_FOOD = [56, 57] as const;
export const GORILLA_WALK = 2.6;
/** How fast he goes with a naughty person to deal with, or keys to find. */
export const GORILLA_RUSH = 7;
/** How fast he turns, in radians a second. */
export const GORILLA_TURN = 3.4;
export const GORILLA_RADIUS = 0.6;
/** How near he has to be to pick something up or put it down. */
export const GORILLA_REACH = 1.3;
/** He sees this far, and this much to either side of where he's looking, in radians. */
export const SIGHT_FAR = 6;
export const SIGHT_WIDE = 0.6;
/** You have to have been in sight this long before a shove counts as seen, since screens are always a little behind. */
export const SIGHT_GRACE = 0.2;
/** Between jobs he stops and looks round for this long, and turns his head this far each way. */
export const LOOK_SECONDS = 2;
export const LOOK_TURN = 1.1;
export const TIMEOUT_SECONDS = 4;

// --- The escape ---

/** How likely he is to drop his keys on the last day. */
export const KEYS_CHANCE = 0.65;
/** He comes back for them this long after. */
export const KEYS_SECONDS = 20;
export const KEYS_BONUS = 15;
/** They're heavy: you walk at this share of your speed with them. */
export const KEYS_SLOW = 0.6;
/** You pick them up by getting this close. */
export const KEYS_REACH = 0.8;
/** How long they're in the air after a shove. Nobody can pick them up yet. */
export const KEYS_FLY = 0.4;
/** You're at the door when you're this near it. */
export const DOOR_REACH = 1;
