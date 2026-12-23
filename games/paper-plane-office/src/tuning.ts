/** Every number worth tuning, in one place. Distances are in units (a paper plane is about 1.6 long, a desk 5 high), times in seconds. */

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

// --- Crashing ---
/** Lower than this and you're on the floor. */
export const FLOOR = 0.45;
/** How long until the printer has you out again, and how fast it throws you. */
export const PRINT_SECONDS = 3;
export const PRINT_SPEED = 16;
