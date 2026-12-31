/** The numbers to tune, in one place. Times are in milliseconds. */

export const ROUNDS = 5;

/** The theme, the clue and who dresses what, before anyone can pick. The first round has longer. */
export const THEME_MS = 4500;
export const FIRST_THEME_MS = 7500;

/** Time to dress: this, and more for each part a player has beyond their first. */
export const DRESS_MS = 20_000;
export const DRESS_EXTRA_MS = 5000;
/** A pick that arrives this much after a player's time is up still counts: the internet is slow. */
export const DRESS_GRACE_MS = 400;

/** The finished cat walks out. */
export const WALK_MS = 6000;
/** The secret outfit walks out and the parts are counted up, then time to look at it. */
export const REVEAL_MS = 14_000;
/** The totals and the titles, before going back to the lobby. */
export const OVER_MS = 18_000;

/** 6 choices for each part: 3 that fit the theme and 3 that don't. */
export const FIT_CHOICES = 3;
export const WRONG_CHOICES = 3;

/** Style Contest: time to dress your whole cat. */
export const CONTEST_DRESS_MS = 60_000;
/** Style Contest: each cat's turn on the runway. */
export const CAT_WALK_MS = 5500;
/** Style Contest: time to vote, and how long is left once everyone has, in case of a slip. */
export const VOTE_MS = 20_000;
export const VOTES_IN_MS = 1500;
/** Style Contest: whose cat was whose, and how many votes each got. */
export const RESULTS_MS = 10_000;

/** Points for each part. */
export const EXACT_POINTS = 3;
export const FIT_POINTS = 1;

/** How often the secret outfit's shoes are odd on purpose. */
export const ODD_SHOES = 0.25;

/** "Sparkly today" and "lots of pink" mean at least this many of the eight parts. */
export const LOTS = 4;

/** The share of all the points there are that earns 2, 3, 4 and 5 stars. Any less is 1. */
export const STAR_SHARES = [0.35, 0.48, 0.6, 0.72] as const;
/** How many stars earn everyone still here a win. */
export const WIN_STARS = 3;

/** Beats a minute, for the music while dressing and on the runway. The cat struts in time with the second. */
export const DRESS_BPM = 104;
export const STRUT_BPM = 126;

/** The least time between camera flashes, so there are never more than 3 in a second. */
export const FLASH_GAP_MS = 350;
