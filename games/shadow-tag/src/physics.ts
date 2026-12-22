import { angleTo, pushOut } from './places.ts';
import type { Place } from './places.ts';
import type { PowerKind } from './shared.ts';
import { SHOES_SPEED, WALK_SPEED } from './tuning.ts';

/**
 * How people move. The browser runs the same code for your own player, so it answers the controls
 * straight away instead of waiting for the server. There's no sliding: let go and you stop dead.
 */
export interface Body {
  x: number;
  z: number;
  yaw: number;
}

/** How fast someone runs, with the power-up they're using. */
export const speedWith = (power: PowerKind | undefined) => WALK_SPEED * (power === 'shoes' ? SHOES_SPEED : 1);

/** `dx` and `dz` say which way to go, and are never longer than 1 together. People turn to face where they walk. */
export function stepWalk(b: Body, dx: number, dz: number, dt: number, speed: number, place: Place): void {
  if (dx || dz) b.yaw += angleTo(b.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-14 * dt));
  b.x += dx * speed * dt;
  b.z += dz * speed * dt;
  pushOut(b, place);
}
