import { inside, ROOMS } from './office.ts';
import { solidsNear } from './physics.ts';

/** Where the camera can be: in the building, and not inside a filing cabinet. */
export function clearAt(x: number, y: number, z: number, room = 0.5): boolean {
  if (!ROOMS.some((r) => inside(r, x, y, z, room))) return false;
  return !solidsNear(x, z).some((s) => inside(s, x, y, z, -room));
}

/** How much of the way from one place to another is clear, 0 to 1. */
export function clearShare(from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }): number {
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!clearAt(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, from.z + (to.z - from.z) * t)) return (i - 1) / steps;
  }
  return 1;
}

