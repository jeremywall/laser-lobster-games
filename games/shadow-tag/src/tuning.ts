/** Every number worth tuning, in one place. Times are in seconds and distances in meters. */

// --- Rounds ---

export const ROUNDS = 3;
/** How long a round lasts: one whole day, sunrise to sunset. */
export const ROUND_SECONDS = 90;
/** Everyone stands still while the round is announced. */
export const READY_SECONDS = 4;
/** Longer before the first round, so there's time to read how to play. */
export const FIRST_READY_SECONDS = 8;
/** The scores between rounds. */
export const SCORES_SECONDS = 6;
/** The winner, at the end. */
export const OVER_SECONDS = 9;

// --- Moving ---

export const WALK_SPEED = 5;
/** How wide a player is, from the middle to the edge. */
export const PLAYER_RADIUS = 0.5;
export const PLAYER_HEIGHT = 1.9;
/** Keep still if a player's browser goes quiet. */
export const INPUT_LASTS = 1.5;

// --- Stomping ---

/** A stomp is a hop straight up that comes down this long after the press. You can't walk during it. */
export const HOP_SECONDS = 0.25;
/** From the start of one stomp until you can start the next. */
export const STOMP_WAIT = 1;
/** A press this much too early still counts, as soon as it can. */
export const EARLY_PRESS = 0.15;
/**
 * A stomp counts on any shadow that comes this close to the middle of where you land. With SHADOW_RADIUS
 * it adds up to more than two PLAYER_RADIUS, so right up against someone you're always on their shadow,
 * even if the rest of it falls outside the edge. That's also the only way two people can stomp each
 * other, since all shadows point the same way.
 */
export const FOOT_REACH = 0.5;
/** Being stomped: you can't move or stomp for this long... */
export const STUMBLE_SECONDS = 0.5;
/** ...and then can't be stomped for this long. */
export const SAFE_SECONDS = 2;
/** Stomps are judged by where the stomper's screen showed everyone, up to this long ago. */
export const MAX_REWIND = 0.3;

// --- The sun ---

/** How far a shadow reaches for each meter of height: at noon, and at sunrise and sunset. */
export const SHORTEST = 0.75;
export const LONGEST = 2.5;
/** Half the width of a player's shadow. */
export const SHADOW_RADIUS = 0.6;
/** The "Time of day" test option: how far through the day the sun is stuck (0 sunrise, 0.5 noon, 1 sunset). */
export const STUCK = { morning: 0.15, noon: 0.5, sunset: 1 } as const;

// --- Shade ---

/** How long shade hides your shadow for. */
export const SHADE_SECONDS = 3;
/** Once it's used up, this long in the sun brings it all back. */
export const SUN_SECONDS = 3;
/** The warning sounds with this much shade time left. */
export const SHADE_WARNING = 1;

// --- Clouds ---

/**
 * While a cloud covers the sun nobody has a shadow, and nobody's shade time goes down or comes back. One covers
 * it in each of these stretches of a round (seconds from its start), at a random moment. The end of
 * the day always stays clear.
 */
export const CLOUD_TIMES = [[18, 30], [50, 64]] as const;
/** Everyone is warned this long before it covers the sun... */
export const CLOUD_WARNING = 3;
/** ...which lasts this long. */
export const CLOUD_LASTS = 4;

// --- Power-ups ---

/** How long each power-up lasts once taken. */
export const POWER_SECONDS = { umbrella: 6, stretch: 6, shoes: 6 } as const;
/** When the first one appears in a round. */
export const FIRST_POWER = 6;
/**
 * After one is taken, the next appears somewhere else this long after: a random time between these. It's
 * never sooner than the last one wears off, so only one power-up is ever at work.
 */
export const POWER_GAP = [8, 12] as const;
/** Power-ups never appear closer than this to anyone, if there's a spot that isn't. */
export const POWER_CLEAR = 4;
/** You take one by getting this close to its middle. */
export const POWER_REACH = 0.9;
/** Speedy shoes: how many times faster you run. */
export const SHOES_SPEED = 1.45;
/** Stretch: how many times longer and wider everyone else's shadow gets, and how long it takes to grow or shrink back. */
export const STRETCH_LONG = 1.6;
export const STRETCH_WIDE = 1.3;
export const STRETCH_GROW = 0.4;
