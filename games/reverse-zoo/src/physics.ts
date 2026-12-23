import { angleTo, pushOut } from './room.ts';
import type { Room } from './room.ts';
import type { Pose } from './signs.ts';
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

/** Whether a pose ends when you walk. Jumping lasts as long as you hold it instead. */
export const endsByWalking = (pose: Pose | null) => pose !== null && pose !== 'jump';

/**
 * `dx` and `dz` say which way to go, and are never longer than 1 together. People turn to face where they walk,
 * and someone posing turns to face the crowd. `pace` is a share of full speed, for carrying the keys.
 */
export function stepWalk(b: Body, dx: number, dz: number, dt: number, pose: Pose | null, room: Room, pace = 1): void {
  const wanted = dx || dz ? Math.atan2(dx, dz) : pose ? 0 : null;
  if (wanted !== null) b.yaw += angleTo(b.yaw, wanted) * (1 - Math.exp(-14 * dt));
  b.x += dx * WALK_SPEED * pace * dt;
  b.z += dz * WALK_SPEED * pace * dt;
  pushOut(b, room);
}
