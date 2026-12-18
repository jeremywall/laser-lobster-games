/**
 * Ghosts: players who are knocked out come back as a see-through cartoon ghost in their own
 * colour, and float about until the game ends. They can't be hurt, never count as standing, and
 * can't pick anything up. Every GHOST_COOLDOWN they get one trick: drop a small gift of health,
 * or throw a pie that splats cream across someone's screen for a moment.
 *
 * The server and your own browser both move ghosts with `floatGhost`, so yours answers the
 * controls straight away.
 */
import { groundAt, HALF, SHORE } from './arena.ts';
import type { Arena } from './arena.ts';
import { WALK_SPEED } from './physics.ts';

// Change these to tune ghosts. Times are in seconds, distances in units.
/** How long after the puff of smoke you come back as a ghost. Until then you watch, as before. */
export const GHOST_DELAY = 1.5;
/** How fast a ghost floats across the ground: a little quicker than walking. */
export const GHOST_SPEED = WALK_SPEED * 1.2;
/** How fast it floats up or down. */
export const GHOST_RISE = 10;
/** The lowest and highest it floats, over the ground. It starts at the lowest. */
export const GHOST_LOW = 2;
export const GHOST_HIGH = 40;
/** How far past the shore a ghost can float out over the Island's sea. */
export const GHOST_SEA = 20;
/** One trick, a gift or a pie, this often. */
export const GHOST_COOLDOWN = 20;
/** How much health a ghost's gift gives (a normal health pack gives 40). */
export const GIFT_HEAL = 20;
/** A pie flies this fast, for this long, in a straight line, and hits anyone within PIE_RADIUS of it. */
export const PIE_SPEED = 14;
export const PIE_LASTS = 3;
export const PIE_RADIUS = 0.35;
/** How long the cream covers your screen. */
export const PIE_SPLAT = 1;
/** Nobody can be pied again for this long after a pie hits them. */
export const PIE_AGAIN = 8;
/** How high a ghost's eyes are over where it floats. */
export const GHOST_EYE = 1.2;

export type Trick = 'gift' | 'pie';
export const TRICKS: Trick[] = ['gift', 'pie'];

export interface Floating {
  x: number;
  y: number;
  z: number;
}

/**
 * Floats a ghost for `dt` seconds. `move` is [x, z] across the ground, never longer than 1, and
 * `rise` is -1 (down) to 1 (up). It goes straight through walls and buildings, keeps between
 * GHOST_LOW and GHOST_HIGH over the ground, and stays over the map.
 */
export function floatGhost(arena: Arena, g: Floating, move: readonly [number, number], rise: number, dt: number): void {
  const over = g.y - groundAt(arena, g.x, g.z);
  let x = g.x + move[0] * GHOST_SPEED * dt;
  let z = g.z + move[1] * GHOST_SPEED * dt;
  if (arena.round) {
    const far = Math.hypot(x, z);
    const edge = SHORE + GHOST_SEA;
    if (far > edge) {
      x *= edge / far;
      z *= edge / far;
    }
  } else {
    x = Math.max(-HALF, Math.min(HALF, x));
    z = Math.max(-HALF, Math.min(HALF, z));
  }
  const high = Math.max(GHOST_LOW, Math.min(GHOST_HIGH, over + Math.max(-1, Math.min(1, rise)) * GHOST_RISE * dt));
  g.x = x;
  g.z = z;
  g.y = groundAt(arena, x, z) + high;
}

/** Where a ghost first floats: where they went out, at least GHOST_LOW over the ground. */
export function ghostStart(arena: Arena, at: Floating): Floating {
  const over = at.y - groundAt(arena, at.x, at.z);
  const high = Math.max(GHOST_LOW, Math.min(GHOST_HIGH, over));
  return { x: at.x, y: groundAt(arena, at.x, at.z) + high, z: at.z };
}

/** How far through its cooldown a ghost's trick is, 0 (just used) to 1 (ready), from the seconds left. */
export function trickCharge(left: number): number {
  return Math.max(0, Math.min(1, 1 - left / GHOST_COOLDOWN));
}
