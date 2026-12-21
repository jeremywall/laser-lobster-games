import { crosses, HALL_X, HALL_Z, RADIUS, solids } from './hall.ts';
import type { Solid } from './hall.ts';

/**
 * Finding a way round the museum, for bots. The shortest way round boxes always turns at their
 * corners, so the spots to walk by are just outside every corner, and the shortest walks between
 * all of them are worked out once, when the server starts.
 */

export interface Point { x: number; z: number }
const far = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

/** How far outside a corner to turn: a body's width and a little room. */
const CLEAR = RADIUS + 0.15;

/** Half of how wide a walk is. A hair less than a body, so someone leaning on a wall isn't stuck there. */
const WIDTH = RADIUS - 0.05;

const inside = (p: Point, s: Solid, room: number) => p.x > s.x0 - room && p.x < s.x1 + room && p.z > s.z0 - room && p.z < s.z1 + room;

/** Whether a walk from a to b would bump into anything, with room for a body either side. */
export function walkBlocked(a: Point, b: Point): boolean {
  const length = far(a, b) || 1;
  const sx = (-(b.z - a.z) / length) * WIDTH;
  const sz = ((b.x - a.x) / length) * WIDTH;
  return solids.some((s) => {
    // The treasure on its stand, and people stood right up against something, can still be walked to.
    if (inside(b, s, 0)) return false;
    return crosses(a.x, a.z, b.x, b.z, s)
      || crosses(a.x + sx, a.z + sz, b.x + sx, b.z + sz, s)
      || crosses(a.x - sx, a.z - sz, b.x - sx, b.z - sz, s);
  });
}

const corners: Point[] = solids
  .flatMap((s) => [
    { x: s.x0 - CLEAR, z: s.z0 - CLEAR }, { x: s.x1 + CLEAR, z: s.z0 - CLEAR },
    { x: s.x0 - CLEAR, z: s.z1 + CLEAR }, { x: s.x1 + CLEAR, z: s.z1 + CLEAR },
  ])
  .filter((p) => Math.abs(p.x) <= HALL_X - RADIUS && Math.abs(p.z) <= HALL_Z - RADIUS && !solids.some((s) => inside(p, s, RADIUS)));

/** `steps[i][j]` is how far it is from corner i to corner j, and never further than any way round. */
const steps: number[][] = corners.map((a) => corners.map((b) => (a === b ? 0 : walkBlocked(a, b) ? Infinity : far(a, b))));
for (let k = 0; k < corners.length; k++) {
  for (let i = 0; i < corners.length; i++) {
    const toK = steps[i]![k]!;
    if (toK === Infinity) continue;
    for (let j = 0; j < corners.length; j++) {
      const length = toK + steps[k]![j]!;
      if (length < steps[i]![j]!) steps[i]![j] = length;
    }
  }
}

/** The shortest walk from a to b: how long it is, and the first spot to head for (b itself if nothing is in the way). */
export function walkTo(a: Point, b: Point): { length: number; next: Point } {
  if (!walkBlocked(a, b)) return { length: far(a, b), next: b };
  const ends = corners.flatMap((c, j) => (walkBlocked(c, b) ? [] : [[j, far(c, b)] as const]));
  let length = Infinity;
  let next = b;
  corners.forEach((c, i) => {
    const first = far(a, c);
    // Already there: the next corner along is the one to head for.
    if (first < 0.3 || first >= length) return;
    let rest = Infinity;
    for (const [j, last] of ends) rest = Math.min(rest, steps[i]![j]! + last);
    if (first + rest < length && !walkBlocked(a, c)) [length, next] = [first + rest, c];
  });
  return { length, next };
}

export const walkDistance = (a: Point, b: Point) => walkTo(a, b).length;
