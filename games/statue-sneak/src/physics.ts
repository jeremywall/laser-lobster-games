import { angleTo, pushOut } from './hall.ts';

/**
 * How people move. The browser runs the same code for your own player, so it answers the
 * controls straight away instead of waiting for the server. There's no jumping and no sliding:
 * let go and you stop dead, so freezing is easy.
 */

export const WALK_SPEED = 6;
/** Carrying the treasure slows a statue to this share of walking speed. */
export const CARRY_SLOW = 0.75;

export interface Body {
  x: number;
  z: number;
  yaw: number;
}

/**
 * `dx` and `dz` say which way to go, and are never longer than 1 together. Statues turn to
 * face where they walk; the guard faces where the flashlight points instead (`turn` false).
 */
export function stepWalk(b: Body, dx: number, dz: number, dt: number, speed: number, turn = true): void {
  if (turn && (dx || dz)) b.yaw += angleTo(b.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-14 * dt));
  b.x += dx * speed * dt;
  b.z += dz * speed * dt;
  pushOut(b);
}

export const speedOf = (carrying: boolean) => WALK_SPEED * (carrying ? CARRY_SLOW : 1);
