/**
 * Sprinting: short bursts of running, limited by a sprint bar that drains while you sprint and
 * refills while you don't.
 *
 * The server decides it, like all movement, and your own browser runs the same `stepSprint` so
 * your sprint starts and stops straight away (see self.ts). Each player only says whether they
 * want to sprint (holding Shift, a controller's L3 toggle, or a touch thumb out at the edge of its
 * circle); this works out whether they are.
 */
import { WALK_SPEED } from './physics.ts';

// Change these to tune sprinting. Times are in seconds, speeds in units a second.
/** How fast you sprint: about 1.5 times walking. Keep GHOST_SPEED (ghost.ts) just above it. */
export const SPRINT_SPEED = 13.5;
/** A full bar lasts this long of sprinting. It drains only while you're actually sprinting. */
export const SPRINT_LASTS = 4;
/** After you stop sprinting, the bar waits this long before it starts to refill... */
export const SPRINT_REST = 0.75;
/** ...and then goes from empty to full in this long. */
export const SPRINT_REFILL = 6;
/**
 * Sprint only speeds up moving forwards: within this of where you face (the cosine of about 55°),
 * so forwards-diagonally counts and sideways or backwards doesn't.
 */
export const SPRINT_FORWARD = 0.57;
/** The stick must be pushed at least this far for it to count as moving. */
export const SPRINT_MOVING = 0.3;
/** Sprinting multiplies your walking by this. */
export const SPRINT_PACE = SPRINT_SPEED / WALK_SPEED;

export interface Sprint {
  /** How full the bar is, 0 to 1. */
  bar: number;
  /** Sprinting on the last step. */
  on: boolean;
  /** The bar ran out while they wanted to sprint: no sprinting until they let go and press again. */
  spent: boolean;
  /** Seconds until the bar starts refilling. */
  rest: number;
}

export const newSprint = (): Sprint => ({ bar: 1, on: false, spent: false, rest: 0 });

/**
 * Whether a move is a sprint's sort of move: pushed far enough, and forwards or
 * forwards-diagonally from `yaw`. `move` is [x, z] across the ground.
 */
export function isForward(move: readonly [number, number], yaw: number): boolean {
  const length = Math.hypot(move[0], move[1]);
  if (length < SPRINT_MOVING) return false;
  return (move[0] * Math.sin(yaw) + move[1] * Math.cos(yaw)) / length >= SPRINT_FORWARD;
}

/**
 * Steps the sprint by `dt` seconds and says whether they're sprinting during it. `want` is
 * whether they're asking to sprint. `blocked` is anything that stops a sprint or keeps one from
 * starting: aiming, firing, floating down, dancing, being washed along. A partly full bar gives a
 * shorter sprint; when it runs out they walk until they let go of sprint and press it again.
 * `free` is a ghost gift's sugar rush (see ghost.ts): sprinting doesn't drain the bar meanwhile.
 */
export function stepSprint(
  s: Sprint, want: boolean, blocked: boolean, move: readonly [number, number], yaw: number, dt: number, free = false,
): boolean {
  if (!want) s.spent = false;
  const sprinting = want && !s.spent && !blocked && s.bar > 0 && isForward(move, yaw);
  if (sprinting) {
    if (!free) s.bar = Math.max(0, s.bar - dt / SPRINT_LASTS);
    if (s.bar === 0) s.spent = true;
    s.rest = SPRINT_REST;
  } else if (s.rest > 0) {
    s.rest = Math.max(0, s.rest - dt);
  } else {
    s.bar = Math.min(1, s.bar + dt / SPRINT_REFILL);
  }
  s.on = sprinting;
  return sprinting;
}
