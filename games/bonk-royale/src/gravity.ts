/**
 * The low-gravity surprise: in some games, on any map, gravity drops for about 30 s. Everyone
 * jumps about 3× higher and falls slowly, bounce pads throw you much higher, rockets fly further
 * and drops float down. The server decides when; each state tells browsers the stretch ahead of
 * time, so your own browser's prediction changes gravity at the same moment as the server.
 */

// Change these to tune it. Times are in seconds.
/** How often a game has low gravity. Any map can. */
export const LOW_GRAVITY_CHANCE = 1 / 3;
/** It starts at a random moment in this stretch of the fight. */
export const LOW_GRAVITY_WINDOW: [number, number] = [30, 200];
/** How long it lasts, from the start of the change to the start of the change back. */
export const LOW_GRAVITY_LASTS = 30;
/** Gravity at its lowest, as a share of normal. A jump goes 1 / this as high. */
export const LOW_GRAVITY = 1 / 3;
/** How long gravity takes to change, at each end, so nobody lurches. */
export const LOW_GRAVITY_EASE = 1;
/** States carry the stretch this long before it starts, so browsers know in time. */
export const LOW_GRAVITY_NOTICE = 1;
/** Rockets fired in low gravity fly this much further before they blow up by themselves. */
export const LOW_ROCKET_REACH = 1.5;

/** Seconds into the fight that low gravity starts, or Infinity in games without it. */
export function gravityMoment(random: () => number): number {
  // Always two rolls, so the rolls after it don't depend on whether it came.
  const comes = random() < LOW_GRAVITY_CHANCE;
  const at = LOW_GRAVITY_WINDOW[0] + random() * (LOW_GRAVITY_WINDOW[1] - LOW_GRAVITY_WINDOW[0]);
  return comes ? at : Infinity;
}

/**
 * Gravity as a share of normal, `since` seconds after low gravity started: 1 before and after,
 * LOW_GRAVITY in the middle, easing over LOW_GRAVITY_EASE at each end. The server and your own
 * browser both use this, so they agree.
 */
export function gravityAt(since: number): number {
  if (!(since > 0) || since >= LOW_GRAVITY_LASTS + LOW_GRAVITY_EASE) return 1;
  const share = Math.min(1, since / LOW_GRAVITY_EASE, (LOW_GRAVITY_LASTS + LOW_GRAVITY_EASE - since) / LOW_GRAVITY_EASE);
  return share >= 1 ? LOW_GRAVITY : 1 - (1 - LOW_GRAVITY) * share;
}

/** Whether it counts as low gravity yet (or still): past half way into the change. */
export const isLow = (gravity: number) => gravity < (1 + LOW_GRAVITY) / 2;
