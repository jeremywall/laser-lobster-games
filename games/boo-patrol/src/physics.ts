import { angleTo, RADIUS } from './hotel.ts';
import type { Floor, Prop } from './hotel.ts';
import { BEAMING_SLOW, CARRY_SLOW, FASTER_SHOES, WALK_SPEED } from './tuning.ts';
import type { Level } from './upgrades.ts';

/**
 * How people move. The browser runs the same code for your own player, so it answers the
 * controls straight away instead of waiting for the server.
 */

export interface Body {
  x: number;
  z: number;
  yaw: number;
}

/** Where someone's walking: the floor, and the lamps, chairs and plants standing about on it. */
export interface Ground { floor: Floor; props: readonly Prop[] }

/**
 * `dx` and `dz` say which way to go, and are never longer than 1 together. You turn to face where
 * you walk, or where you point (`aim`) while your beam is on.
 */
export function stepWalk({ floor, props }: Ground, b: Body, dx: number, dz: number, dt: number, speed: number, aim: number | null): void {
  const face = aim ?? (dx || dz ? Math.atan2(dx, dz) : null);
  if (face !== null) b.yaw += angleTo(b.yaw, face) * (1 - Math.exp(-14 * dt));
  b.x += dx * speed * dt;
  b.z += dz * speed * dt;
  floor.pushOut(b, RADIUS, props);
}

export const speedOf = (carrying: boolean, beaming: boolean, shoes: Level) =>
  WALK_SPEED * FASTER_SHOES[shoes] * (carrying ? CARRY_SLOW : beaming ? BEAMING_SLOW : 1);
