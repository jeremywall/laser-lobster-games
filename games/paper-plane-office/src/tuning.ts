/** Every number worth tuning, in one place. Distances are in units (a paper plane is about 2 long, a desk 5 high), times in seconds. */

// --- The game ---
export const TICK_MS = 50;
/** Picking a fold, before each race. */
export const PICK_SECONDS = 12;
/** 3, 2, 1 on the mail cart, and then everyone's thrown. */
export const READY_SECONDS = 3;
/** Once the first plane's out of the window, everyone else has this long. */
export const LAST_SECONDS = 20;
/** A race nobody can finish ends by itself after this long. */
export const RACE_MOST = 180;
/** The scores, between races and at the end. */
export const BREAK_SECONDS = 9;
export const OVER_SECONDS = 15;
/** Points by place. */
export const POINTS = [10, 7, 5, 4, 3, 2, 1, 1];

// --- The throw ---
export const THROW_SPEED = 19;
export const THROW_PITCH = 0.16;
/** Point the nose down within this long before the throw, and still be holding it, for this much more speed. */
export const BOOST_WINDOW = 1;
export const BOOST_SPEED = 9;
/** Nose-down does nothing for this long after the throw, so holding it for the boost doesn't fly you into the floor. */
export const FLUNG_SECONDS = 0.8;

// --- Flying (each fold changes these; see folds.ts) ---
/** How hard falling speeds you up and climbing slows you down, in units/s². */
export const GRAVITY = 15;
/** How steeply you can point, in radians. */
export const NOSE_UP = 0.85;
export const NOSE_DOWN = 1.05;
/** How fast the nose moves, in radians a second. */
export const NOSE_RATE = 2.1;
/** Letting go, the nose drifts back to a gentle glide this quickly (a share a second), and with the easy setting. */
export const SETTLE = 0.55;
export const SETTLE_EASY = 3;
/** Slower than this and you stall: the nose drops by itself this far, this fast, until you're going STALL_OUT. */
export const STALL = 6.5;
export const STALL_OUT = 9.5;
export const STALL_NOSE = 0.62;
export const STALL_RATE = 2.4;
/** The speed each fold's sinking and turning is given for. Slower sinks more. */
export const CRUISE = 13;
/** Air bunches up under a plane near the floor: this low, it starts to bring a diving nose up, by up to this many radians a second. */
export const CUSHION = 6;
export const CUSHION_RATE = 3;
/** Turning hard costs this much speed, in units/s². */
export const TURN_COST = 1;
export const FASTEST = 36;

// --- The easy setting ---
/** It turns you toward good air when you aren’t steering, by up to this many radians a second. */
export const EASY_PULL = 0.36;
/** Below this it brings the nose up by itself, if there's the speed for it. */
export const EASY_LOW = 5;
/** It won't let you climb once you're slower than this. */
export const EASY_SLOW = 10;
/** And you can't point more than this far up or down with it on. */
export const EASY_NOSE = 0.5;

// --- Moving air ---
/** How quickly you're carried along by the air you're in, and let go of again, per second. */
export const AIR_GRIP = 5;
/** Air blowing the way you're facing also speeds you up, by this share of how fast it is, each second. */
export const AIR_GAS = 0.85;

// --- Bumping ---
/** Half as wide as a plane, for getting past things. */
export const BODY = 0.55;
/** A flat-out bump into a wall takes this share of your speed. */
export const BUMP_COST = 0.45;
/** Never slower than this after one, so you always get going again. */
export const BUMP_LEAST = 7.5;
/** How long it's all a bit of a wobble. */
export const BUMP_TURN = 0.35;
/** Planes who brush against each other are kept this far apart. */
export const PLANE_WIDE = 1.5;

// --- The Crumpled Ball ---
export const BALL_GRAVITY = 13;
/** Through the air it slows to this, and along the floor it rolls at this. */
export const BALL_DRIFT = 13;
export const BALL_ROLL = 15.5;
/** How much of a bounce comes back, usually, holding nose-up and holding nose-down. */
export const BOUNCE = 0.55;
export const BOUNCE_UP = 0.8;
export const BOUNCE_DOWN = 0.15;
/** Off walls. */
export const BOUNCE_SIDE = 0.8;

// --- Crumpling and coffee ---
/** How crumpled you can get. */
export const CRUMPLES = 3;
/** A bump this square on (0 to 1), and this fast into the wall, crumples you, and then not again for a moment. */
export const HARD_BUMP = 0.5;
export const HARD_SPEED = 8;
export const CRUMPLE_REST = 1;
/** Each crumple adds this share to a plane's drag, and this much to how fast it sinks. */
export const CRUMPLE_DRAG = 0.08;
export const CRUMPLE_SINK = 0.15;
/** Coffee does this for this long, and lets rising air do this share of what it did. */
export const SOGGY_SECONDS = 5;
export const SOGGY_DRAG = 0.12;
export const SOGGY_SINK = 0.4;
export const SOGGY_LIFT = 0.95;
/** The ball loses this share of its speed for each crumple. Soggy, it's this many times heavier and slower. */
export const BALL_CRUMPLE = 0.05;
export const BALL_SOGGY = 1.18;
/** How near you have to get to a drip or a mug, from the middle. */
export const DRIP_NEAR = 2;
export const CUP_NEAR = 2.1;
/** And to a tape dispenser, below this high. */
export const TAPE_NEAR = 6.5;
export const TAPE_HIGH = 17;

// --- Switches ---
export const SWITCH_SECONDS = 6;
export const SWITCH_NEAR = 2.8;

// --- Supplies ---
/** How near a drawer, and how high above the floor it still counts. You can look in the same one again after this long. */
export const DRAWER_NEAR = 3;
export const DRAWER_HIGH = 16;
export const DRAWER_REST = 8;
/** The chance of finding something, in first place and in last. */
export const FIND_FIRST = 0.4;
export const FIND_LAST = 1;
/** How fast a thrown thing goes, how far away somebody can be, and how long before it gives up. */
export const SHOT_SPEED = 46;
export const SHOT_FAR = 130;
export const SHOT_SECONDS = 4;
export const SHOT_NEAR = 2;
/** Nobody can be hit again until this long after a hit. */
export const SAFE_SECONDS = 3;
export const STICKY_SECONDS = 2;
/** The rubber band turns you this far, in radians, and shoves you sideways this fast. */
export const PING_TURN = 0.5;
export const PING_SHOVE = 26;
/** The paper clip pulls the nose down this fast, in radians a second, for this long. It makes the ball this many times heavier. */
export const CLIP_SECONDS = 3;
export const HEAVY_RATE = 0.8;
export const BALL_HEAVY = 1.5;

// --- The copy room's flying sheets ---
/** Each copier throws one this often. */
export const SHEET_EVERY = 2.7;
export const SHEET_NEAR = 2;
/** One that hits you shoves you this fast, and leaves you this share of your speed. It can't happen again for a moment. */
export const SHEET_SHOVE = 13;
export const SHEET_KEEP = 0.82;
export const SHEET_REST = 1;

// --- Crashing ---
/** Lower than this and you're on the floor. */
export const FLOOR = 0.45;
/** How long until the printer has you out again, and how fast it throws you. */
export const PRINT_SECONDS = 3;
export const PRINT_SPEED = 16;

// --- The boss's clock ---
/** The putter hangs this long from this high, swings this far each way (in radians), and back again in this long. */
export const PUTTER_LONG = 20;
export const PUTTER_HIGH = 23;
export const PUTTER_SWING = 1.05;
export const PUTTER_SECONDS = 3.8;
/** How near you have to get to its head, and to its shaft. */
export const PUTTER_NEAR = 3;
export const PUTTER_SHAFT = 1.3;
/** It knocks you along this fast and leaves you this share of your speed, and then can't again for a moment. */
export const PUTTER_KNOCK = 24;
export const PUTTER_KEEP = 0.85;
export const PUTTER_REST = 1.5;

/** Closer to the water than this over the fish tank, and you're soaked. */
export const TANK_NEAR = 2;

// --- Surprises ---
/** The chance of a second one in a race. */
export const SECOND_SURPRISE = 0.5;
/** It starts once the first plane's this close to the area, so everyone meets it. */
export const SURPRISE_EARLY = 40;
/** How long the warning is, and how long each goes on after it. */
export const SURPRISE_WARNS = 3.5;
export const CAT_SECONDS = 22;
export const VACUUM_SECONDS = 22;
export const SPRINKLER_SECONDS = 12;
export const CLEANER_SECONDS = 20;
/** The cat has a go this often, with its paw up for this long first. It gets the nearest plane this close, and not much higher or lower. */
export const CAT_EVERY = 1.7;
export const CAT_WINDS_UP = 0.6;
export const CAT_NEAR = 9.5;
export const CAT_TALL = 9;
/** A bat shoves you away this fast and leaves you this share of your speed. */
export const CAT_SHOVE = 24;
export const CAT_KEEP = 0.8;
/** The vacuum pulls this hard from this far away, up to this high, and has you if you get this close. */
export const VACUUM_PULL = 9;
export const VACUUM_WIDE = 11;
export const VACUUM_HIGH = 9;
export const VACUUM_NEAR = 2.4;
/** How fast it drives. */
export const VACUUM_SPEED = 7;
/** The leaf blower: how hard and how far it blows, and how far it's waved from side to side (in radians), how often. */
export const BLOWER_SPEED = 19;
export const BLOWER_REACH = 46;
export const BLOWER_WAVE = 0.7;
export const BLOWER_SECONDS = 5;
