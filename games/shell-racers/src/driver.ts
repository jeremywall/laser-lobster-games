import { angleTo, clamp } from './physics.ts';
import type { Body } from './physics.ts';
import { LENGTH, pointAt } from './track.ts';
import type { Spot } from './track.ts';

/** Works out how to steer to follow the track. Bots use it, and so do karts that have finished. */
export function steerAlong(b: Body, spot: Spot, lane: number, ahead = 22): number {
  const goal = pointAt((spot.s + ahead) % LENGTH, lane);
  const want = Math.atan2(goal.x - b.x, goal.z - b.z);
  // Steering right makes yaw smaller.
  return clamp(-angleTo(b.yaw, want) * 2.2, -1, 1);
}

/** How much gas to give: less when the road ahead bends sharply. */
export function gasFor(spot: Spot, speed: number): number {
  const now = pointAt(spot.s, 0).yaw;
  const later = pointAt((spot.s + 40) % LENGTH, 0).yaw;
  const bend = Math.abs(angleTo(now, later));
  return bend > 0.55 && speed > 26 ? 0 : 1;
}
