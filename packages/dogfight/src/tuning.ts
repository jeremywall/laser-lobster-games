/** Every number the two games share. Distances are in units (a plane is about 5 across), times in seconds, and angles in radians. */

// The round
export const READY_SECONDS = 4;
export const PLAY_SECONDS = 4 * 60;
export const DONE_SECONDS = 8;
/** How often the server moves everyone. */
export const TICK_MS = 50;
/** Planes are moved in steps no longer than this, on the server and in the browser. */
export const STEP_S = 1 / 60;

// Flying
export const SPEED = { cruise: 42, boost: 72, brake: 27, least: 16 } as const;
/** How quickly it reaches those, per second. */
export const PICKUP = { boost: 3, other: 1.8 } as const;
/** How fast it turns, flat out. Braking turns tighter and boosting wider. */
export const TURN = { rate: 1.3, brake: 1.5, boost: 0.75, ease: 7 } as const;
/** The steepest climb or dive, and how fast the nose gets there and back to level. */
export const CLIMB = { most: 1.05, rate: 2, level: 1.3 } as const;
/** How far it leans in a full turn, and how fast. */
export const BANK = { most: 1.1, ease: 6 } as const;

// Boost
export const BOOST_MAX = 100;
/** It lasts this long when it's full, takes this long to fill, and needs this much of it to start. */
export const BOOST = { lasts: 3.5, fills: 9, needed: 20 } as const;

// Tricks
/** `wait` is how long after one before the next. `side` is how far a roll moves you across. */
export const ROLL = { lasts: 0.7, side: 13, wait: 0.5 } as const;
export const LOOP = { lasts: 1.7, speed: 46, steer: 0.35, wait: 0.8, even: 0.4 } as const;

// Guns
/** `speed` is the same whatever the plane's doing. They fly straight, for `range` units. */
export const SHOT = { speed: 220, range: 200, damage: 8, each: 1 / 8 } as const;
/** How close to a plane's middle a shot has to come, in both games, however the plane is drawn. */
export const HIT_SIZE = 3;
/** How far in front of a plane's middle its shots start. */
export const MUZZLE = 3;
/**
 * Each shot adds `shot`. It cools by `cools` a second once you haven't shot for `wait`. At 100 it's too
 * hot to shoot until it's back down to `again`.
 */
export const HEAT = { most: 100, shot: 3.6, wait: 0.3, cools: 25, again: 30 } as const;
/** How far a shot bends toward where it'll meet somebody, at most, in radians, if that makes it hit. */
export const AIM_HELP = { touch: 0.08, other: 0.05 } as const;
/** The mark shows where to aim at the plane nearest to straight ahead, within this angle. */
export const MARK_ANGLE = 0.6;

// Missiles
/** How many a plane carries, and the seconds to get one back, one at a time. */
export const MISSILES = { most: 2, back: 12 } as const;
/**
 * Keep somebody within `angle` of straight ahead, `range` and sight for `takes` seconds to lock on. It
 * lasts `keeps` seconds without them. Somebody else has to be this much nearer the middle to take it over: `sticks`.
 */
export const LOCK = { angle: 0.35, range: 170, takes: 1, keeps: 0.4, sticks: 0.5 } as const;
/**
 * It leaves `faster` than its plane, or at `slowest`, and picks up to `speed`. `turn` is how fast it turns, always less
 * than a plane, and `lead` how far ahead of somebody it aims. It hits within `size` of a plane's middle, once it's flown for `arms`, so there's always time to see it. It loses anybody more than `sees` to
 * the side, and pops `after` that, or when it's flown for `lasts`. `solid` is how close it gets to the ground.
 */
export const MISSILE = { speed: 95, slowest: 55, faster: 10, pickup: 2.5, turn: 0.95, lead: 0.5, size: 4, arms: 0.35, damage: 50, sees: 1.2, lasts: 5, after: 0.8, solid: 0.5 } as const;
/**
 * Shaking missiles off. Starting a roll does it to any that would get to you within `roll` seconds. So does a
 * hard turn begun within `turn` seconds of it and kept up for `turning`. Hard is turning at `hard` or more: steering all the way, and
 * not boosting. Going round and round already doesn't count.
 */
export const SHAKE = { roll: 0.75, turn: 2, hard: 1.15, turning: 0.6 } as const;

// Online fairness
/**
 * Hits are judged by where the shooter saw everyone, up to this many milliseconds ago. A shot is taken
 * as the browser says, unless it starts or points further from the server's plane than these.
 */
export const TRUST = { back: 600, far: 15, turned: 0.8 } as const;
/** How many shots can come at once after a hiccup in the connection, and how many too many for the heat are let through. */
export const SPARE = { shots: 6, heat: 6 } as const;

// Health
export const HEALTH = 100;
/** It comes back this much a second, once nobody's hit you for `after`. */
export const HEAL = { after: 6, rate: 6 } as const;
/** Running into something faster than `free` takes this much for each unit a second over it, up to `most`, and never your last 1. */
export const BUMP = { free: 15, each: 0.3, most: 10 } as const;
/** Whoever hurt a plane last gets the takedown, if it was within this long. */
export const CREDIT_SECONDS = 8;

// Being out
export const OUT_SECONDS = 3;
/** Nothing hurts you for this long after coming back, or until you shoot. */
export const SAFE_SECONDS = 2;
/** What's left of a plane floats down this fast, slowing to `along`, and stops this far above the ground. */
export const DRIFT = { fall: 5, along: 3, slows: 2, above: 4 } as const;
/** Planes come back at one of `spots` places round the starting ring: the closest that's at least `clear` from everyone. */
export const BACK = { spots: 16, clear: 220 } as const;

// The ground, obstacles, and the edges of the world
/** How close to things a plane's middle can get. */
export const PLANE_SIZE = 1.9;
/** `turn` is how fast it turns along what it hit, `loss` the speed it loses, and `off` how much it heads away. */
export const SKIM = { turn: 6, loss: 2.2, off: 0.25, again: 0.4 } as const;
/** How wide the strip is where you're turned back. */
export const EDGE = { band: 120, turn: 1.5 } as const;
/** How far under the ceiling you start leveling out. Loops can go a little over it, up to `over`. */
export const CEILING = { band: 45, dip: 0.15, over: 40 } as const;
