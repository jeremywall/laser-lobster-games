import { inside } from './office.ts';
import type { Office } from './office.ts';

/** Where the camera can be: in the building, and not inside a filing cabinet. */
export function clearAt(office: Office, x: number, y: number, z: number, room = 0.5): boolean {
  if (!office.rooms.some((r) => inside(r, x, y, z, room))) return false;
  return !office.solidsNear(x, z).some((s) => inside(s, x, y, z, -room));
}

/** How much of the way from one place to another is clear, 0 to 1. */
export function clearShare(office: Office, from: { x: number; y: number; z: number }, to: { x: number; y: number; z: number }): number {
  const steps = 14;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    if (!clearAt(office, from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, from.z + (to.z - from.z) * t)) return (i - 1) / steps;
  }
  return 1;
}

