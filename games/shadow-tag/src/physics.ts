import { angleTo, pushOut } from './park.ts';
import { WALK_SPEED } from './tuning.ts';

/**
 * How people move. The browser runs the same code for your own player, so it answers the controls
 * straight away instead of waiting for the server. There's no sliding: let go and you stop dead.
 */
export interface Body {
  x: number;
  z: number;
  yaw: number;
}

/** `dx` and `dz` say which way to go, and are never longer than 1 together. People turn to face where they walk. */
export function stepWalk(b: Body, dx: number, dz: number, dt: number): void {
  if (dx || dz) b.yaw += angleTo(b.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-14 * dt));
  b.x += dx * WALK_SPEED * dt;
  b.z += dz * WALK_SPEED * dt;
  pushOut(b);
}
