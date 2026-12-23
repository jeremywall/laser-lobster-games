/** Every number worth tuning, in one place. Distances are in units (a grown-up is about 2.6 tall), times in seconds. */

// --- The game ---
export const TICK_MS = 50;
/** Picking a hat, before the first round only. */
export const PICK_SECONDS = 10;
/** Countdown before each round: 3, 2, 1, and then a moment of "Go!" once it's begun. */
export const READY_SECONDS = 3;
export const ROUND_SECONDS = 90;
/** Snacks brought home in the last part of a round count this many times over. */
export const RUSH_SECONDS = 15;
export const RUSH_TIMES = 2;
/** The scores, between rounds and at the end. */
export const BREAK_SECONDS = 9;
export const OVER_SECONDS = 15;

// --- Flying ---
/** You're always gliding forward at about this speed. */
export const CRUISE = 16;
/** Pushing forward goes this much faster, and pulling back this much slower. */
export const FASTER = 2.5;
export const SLOWER = 5.5;
/** Flapping up costs this much speed, and a flat-out dive adds this much. */
export const CLIMB_COST = 2;
export const DIVE_BOOST = 10;
/** How quickly speed comes and goes, in units/s². What a dive gives you fades slowly. */
export const SPEED_UP = 24;
export const SLOW_DOWN = 9;
/** Turning, in radians a second, and how much tighter it is when you're pulling all the way back. */
export const TURN = 2;
export const TURN_SLOW = 0.8;
/** Going up while you flap, down while you dive, and down when you do neither. */
export const CLIMB = 8.5;
export const DIVE = 17;
export const SINK = 1.5;
/** How quickly each of those takes over, in units/s². */
export const FLAP_GAS = 42;
export const DIVE_GAS = 60;
export const GLIDE_GAS = 16;
/** You skim this far above the sand, the water, or whatever else you're over. */
export const SKIM = 0.9;
/** How sharply a dive levels out as it nears the ground, per second. */
export const LEVEL_OUT = 6;
/** How fast you're eased over or under something in the way. */
export const EASE_OVER = 16;
/** The highest you can go. */
export const CEILING = 24;
/** The wind turns you back this far before the edge of the beach, up to this fast (radians a second). */
export const EDGE_WIND = 11;
export const EDGE_TURN = 5;

// --- Carrying: how much the heaviest thing there could be (a weight of 1) changes ---
export const HEAVY_SLOW = 0.4;
export const HEAVY_CLIMB = 0.45;
export const HEAVY_TURN = 0.3;
export const HEAVY_SINK = 1.2;
/** The highest you can go comes down this much. */
export const HEAVY_CEILING = 14;
/** The wobble: how far it swings your heading, in radians a second, and how quickly it sways. */
export const WOBBLE = 0.75;
export const WOBBLE_RATE = 5.2;

// --- Stealing ---
/** How near a snack your beak has to get, sideways and up or down. */
export const GRAB_REACH = 2;
export const GRAB_HIGH = 1.7;
/** Nobody can catch a dropped snack for this long, and whoever dropped it for this long. */
export const LOOSE_WAIT = 0.35;
export const DROPPER_WAIT = 1.2;
/** A dropped snack lies there this long. */
export const LOOSE_SECONDS = 15;
export const GRAVITY = 20;

// --- New snacks ---
/** How many there are about: this many, and this many more for each player, up to the most. */
export const SNACKS_BASE = 9;
export const SNACKS_EACH = 2;
export const SNACKS_MOST = 23;
/** While there are fewer, a new one comes this often. */
export const SNACK_EVERY = 1.1;
/** There are always this many worth 4 or 5, and one more for every this many players. */
export const BIG_BASE = 2;
export const BIG_PER = 3;
/** Not this close to a gull, and not from anyone who was robbed this recently. */
export const SNACK_CLEAR = 9;
export const CROSS_SECONDS = 6;
/** The beach gets busier each round. On the busiest there are this many more snacks about. */
export const BUSY_SNACKS = 4;

// --- Bumping ---
/** You have to be coming down at least this fast, and be this much above them. */
export const BUMP_FALL = 5;
export const BUMP_REACH = 2.2;
export const BUMP_LOW = 0.2;
export const BUMP_HIGH = 2.8;
export const TUMBLE_SECONDS = 1;
/** After tumbling nobody can bump you again for this long. */
export const SAFE_SECONDS = 2;
export const TUMBLE_SPEED = 6;
/** Whoever did it bounces up this fast. */
export const BUMP_BOUNCE = 7;
/** Gulls who only brush against each other are kept this far apart. */
export const GULL_WIDE = 1.9;

// --- Nests ---
/** How near your nest you have to get, sideways and up or down. */
export const NEST_REACH = 3.4;
export const NEST_TALL = 3.4;

// --- Hits, whoever they're from ---
/** Soda spins you round while you tumble, this fast (radians a second), so you come out of it facing the wrong way. */
export const SPIN_RATE = Math.PI * 3;
/** Ice cream makes you this much slower, and climb this much slower, and it lasts this long after you're out of it. */
export const STICKY_SLOW = 0.42;
export const STICKY_SECONDS = 2;
/** Soaked by the water gun, you can't flap for this long. */
export const SOAK_SECONDS = 2;

// --- Snack bombs (how each one falls is in bombs.ts) ---
/** Points for each person and umbrella you hit. */
export const SPLAT_POINTS = 1;
/** An ice cream leaves a sticky patch this wide, for this long. It gets gulls up to this far above it. */
export const PATCH_REACH = 2.6;
export const PATCH_HIGH = 2;
export const PATCH_SECONDS = 7;

// --- Robbing nests ---
/** You land by yourself when you're this near someone else's nest with nothing in your beak, sideways and up or down. */
export const LAND_REACH = 2.4;
export const LAND_HIGH = 2.1;
/** Sitting there this long gets you their best snack. */
export const ROB_SECONDS = 1.5;
/** After that, or being knocked off, you can't rob the same nest for this long. After flapping off, only this long. */
export const ROB_AGAIN = 10;
export const ROB_LEFT = 1.5;

// --- The kid with the water gun ---
/** How near a gull has to be, along the ground, and how low. */
export const KID_REACH = 20;
export const KID_HIGH = 15;
/** The glint: how long the kid aims before squirting, and how long before it the aim stops following you. */
export const AIM_SECONDS = 1.3;
export const AIM_LOCK = 0.25;
/** Between squirts: this long, and up to this much more. */
export const KID_REST = 3.5;
export const KID_REST_MORE = 3;
export const WATER_SPEED = 34;
export const WATER_SECONDS = 0.75;
export const WATER_REACH = 1.5;

// --- The dog ---
/** It runs after gulls lower than this and this near, and leaps from this near. */
export const DOG_SEES = 13;
export const DOG_NEAR = 4.6;
export const DOG_HIGH = 3.4;
export const DOG_TROT = 3.5;
export const DOG_RUN = 9;
/** It crouches, leaps this far at most and this high, and then has a rest. */
export const DOG_CROUCH = 0.3;
export const DOG_LEAP = 0.65;
export const DOG_LEAP_SPEED = 14;
export const DOG_LEAP_HIGH = 2.6;
export const DOG_REST = 3;
export const DOG_BITE = 1.5;

// --- Granny ---
/** She lifts her umbrella when a gull's this near and this low, and swings it this much later at everyone this near. */
export const GRANNY_SEES = 6;
export const GRANNY_REACH = 5;
export const GRANNY_HIGH = 4.6;
export const GRANNY_LIFT = 0.35;
export const GRANNY_REST = 1.2;
/** She's awake this long, and up to this much more, and then dozes this long, and up to this much more. */
export const GRANNY_AWAKE = 10;
export const GRANNY_AWAKE_MORE = 6;
export const GRANNY_DOZE = 5;
export const GRANNY_DOZE_MORE = 2.5;

// --- Kites ---
/** Flying this near a string tangles you up for this long: no control, and hardly moving. You keep your snack. */
export const TANGLE_REACH = 1;
export const TANGLE_SECONDS = 1;
export const TANGLE_SPEED = 2;

// --- The big wave (how it moves is in wave.ts) ---
/** How likely there is to be one in a round. There's never more than one. */
export const WAVE_CHANCE = 0.7;
/** The horn goes this far into the round, and up to this much later, so it's all over before the double points. */
export const WAVE_FROM = 20;
export const WAVE_MORE = 35;

// --- Test options, only on beta ---
/** With the wave set to come soon, the horn goes this far into every round. */
export const WAVE_SOON = 5;
/** With the troubles set to always, everyone who fights back waits this much of their usual time. */
export const ALWAYS_REST = 0.2;
export const SHORT_ROUND_SECONDS = 30;
