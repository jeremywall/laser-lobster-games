/** Every number that changes how the game plays. Units are roughly half a meter; speeds are units a second. */

// --- Time ---
export const TICK_MS = 50;
/** Driving runs in steps this long or shorter, on the server and in the browser. */
export const STEP_S = 1 / 60;
export const READY_SECONDS = 4;
export const PLAY_SECONDS = 240;
/** The winner's name, then the stage with the top three and everyone's titles. */
export const DONE_SECONDS = 13;
/** How long after the end the stage comes up. */
export const STAGE_AFTER = 2;
/** Wrecks count double once this much time or less is left. */
export const DOUBLE_SECONDS = 30;

// --- Driving ---
export const TOP_SPEED = 32;
export const TURBO_SPEED = 46;
export const REVERSE_SPEED = 13;
export const GAS = 26;
export const TURBO_GAS = 60;
export const BRAKE = 55;
export const REVERSE_GAS = 20;
/** Turning, in radians a second, standing still and at turbo speed. */
export const TURN_SLOW = 2.7;
export const TURN_FAST = 1.8;
/** You turn this much quicker while drifting. */
export const DRIFT_TURN = 1.4;
/** How quickly sideways sliding stops, per second. */
export const GRIP = 9;
export const DRIFT_GRIP = 2.2;
/** Turning in the air, in radians a second. It only points the car; it doesn't change where it's flying. */
export const AIR_TURN = 1.3;
export const GRAVITY = 30;
/** How much of gravity pulls a car down a slope. */
export const SLOPE_PULL = 0.5;
/** Cars climb steps lower than this, so a ramp's low end never stops them. */
export const STEP_UP = 1;
/** A car stays on the ground over a crest unless it would leave it upward faster than this. */
export const LAUNCH = 11;

// --- The bowl and its rim ---
/** The engine pushes this much less for each 1 in 1 of slope, so near the top only your speed carries you. */
export const CLIMB_FADE = 1.6;
/** Slower than this on the steep part, a car's nose swings round to point back down, at up to this many radians a second. */
export const SLOW_CLIMB = 15;
export const SWING = 3.5;
/** Flying at the rim, outward speed is lost at up to this much a second, so nobody gets past it and nobody feels a hit. */
export const RIM_BRAKE = 70;
/** The furthest past the rim a car floats, and how far inside it it comes down. */
export const RIM_OVER = 0.9;
export const RIM_IN = 0.5;
/** The most a car turns in the air to come down nose first, in radians a second. */
export const RIM_TURN = 7;
/** Landing on a slope keeps at least this much speed, times how steep it is. */
export const SLOPE_KEEP = 0.7;

// --- Turbo ---
export const TURBO_MAX = 100;
export const TURBO_FROM = 50;
/** Needed to start a turbo; once going, it runs until it's empty. */
export const TURBO_NEEDED = 8;
export const TURBO_USE = 30;
export const TURBO_FILL = 5;
export const TURBO_DRIFT_FILL = 16;
export const TURBO_AIR_FILL = 20;
/** Sliding sideways at least this fast counts as drifting. */
export const DRIFT_SLIDE = 4;

// --- Tumbling ---
/** A crash closing at least this fast flips the car that was hit. */
export const FLIP_HIT = 36;
/** Seconds lying on the roof before the car flips itself back. */
export const ROOF_SECONDS = 0.9;
export const ROOF_HOP = 7;

// --- Hairspray and magnets (the rest of the weapons' numbers are in weapons.ts) ---
/** On hairspray the tires hold this little, and the engine pushes this much less. */
export const SLIP_GRIP = 0.35;
export const SLIP_GAS = 0.35;
/** How far the nose swings, in radians a second, and how quickly it goes from side to side. */
export const SLIP_SWAY = 3.4;
export const SLIP_RATE = 9.5;
/** How quickly a magnet gets a car moving. */
export const PULL = 110;

// --- Cars and ramming ---
export const CAR_RADIUS = 1.7;
export const CAR_HEIGHT = 1.6;
export const HEALTH = 100;
/** Closing slower than this does nothing. */
export const GENTLE = 9;
export const RAM_DAMAGE = 1.2;
/** The most one crash can take. */
export const RAM_MAX = 75;
export const TURBO_RAM = 1.35;
/** The share of the damage a car takes when it did all the driving into the other. */
export const RAMMER_SHARE = 0.15;
/** A car that did at least this much of the closing gets the credit for the other's damage. */
export const CREDIT_SHARE = 0.3;
/** The same two cars can't hurt each other again for this long. */
export const RAM_GAP = 0.4;
export const BOUNCE = 0.45;
/** Cars that touch always part at least this fast, so nobody sticks. */
export const PART_SPEED = 4;

// --- Wrecks ---
export const BACK_SECONDS = 3;
export const SAFE_SECONDS = 2;
export const CREDIT_SECONDS = 8;

// --- Pads ---
export const PAD_REACH = 3.2;
export const PAD_REFILL = 6;
