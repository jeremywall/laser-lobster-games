import { angleTo } from './house.ts';
import type { Mansion, Openings } from './house.ts';
import { CARRY_SLOWS, WALK_SPEED } from './tuning.ts';

/**
 * How people move. The browser runs the same code for your own player, so it answers the controls
 * straight away instead of waiting for the server. There's no sliding: let go and you stop dead.
 */
export interface Body {
  x: number;
  z: number;
  yaw: number;
}

/** How fast someone walks while carrying this many pieces. */
export const speedWith = (pieces: number) => WALK_SPEED * (1 - CARRY_SLOWS * pieces);

/** `dx` and `dz` say which way to go, and are never longer than 1 together. People turn to face where they go. */
export function step(mansion: Mansion, b: Body, dx: number, dz: number, dt: number, speed: number, openings: Openings): void {
  if (dx || dz) b.yaw += angleTo(b.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-14 * dt));
  mansion.slide(b, dx * speed * dt, dz * speed * dt, openings);
}

/** How close two things get to each other during a tick, when both go in straight lines. */
export function closest(a0: { x: number; z: number }, a1: { x: number; z: number }, b0: { x: number; z: number }, b1: { x: number; z: number }): number {
  const x = b0.x - a0.x;
  const z = b0.z - a0.z;
  const dx = b1.x - a1.x - x;
  const dz = b1.z - a1.z - z;
  const long = dx * dx + dz * dz;
  const t = long > 0 ? Math.min(1, Math.max(0, -(x * dx + z * dz) / long)) : 0;
  return Math.hypot(x + dx * t, z + dz * t);
}
