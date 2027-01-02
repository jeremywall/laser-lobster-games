/** Every number the two games share. Distances are in units (a plane is about 5 across), times in seconds, and angles in radians. */

// The round
export const READY_SECONDS = 4;
export const PLAY_SECONDS = 4 * 60;
export const DONE_SECONDS = 6;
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

// The ground, obstacles, and the edges of the world
/** How close to things a plane's middle can get. */
export const PLANE_SIZE = 1.9;
/** `turn` is how fast it turns along what it hit, `loss` the speed it loses, and `off` how much it heads away. */
export const SKIM = { turn: 6, loss: 2.2, off: 0.25, again: 0.4 } as const;
/** How wide the strip is where you're turned back. */
export const EDGE = { band: 120, turn: 1.5 } as const;
/** How far under the ceiling you start leveling out. Loops can go a little over it, up to `over`. */
export const CEILING = { band: 45, dip: 0.15, over: 40 } as const;
