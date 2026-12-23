import { AIR, isOn, progressAt, routeAt } from './office.ts';
import type { Air } from './office.ts';

/** The moving air: which way it's blowing anywhere, and where the nearest good bit is. */

export interface Wind { x: number; y: number; z: number }

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
/** 1 in the middle, and gently down to 0 at the edge. */
const soft = (share: number) => {
  const t = clamp((1 - share) / 0.45, 0, 1);
  return t * t * (3 - 2 * t);
};

/** How strongly one of them blows here, 0 to 1. */
export function strength(a: Air, x: number, y: number, z: number): number {
  const [dx, dy, dz] = [x - a.x, y - a.y, z - a.z];
  if (a.kind === 'vent' || a.kind === 'hot' || a.kind === 'shredder') {
    if (dy < -1 || dy > a.reach || Math.abs(dx) > a.radius || Math.abs(dz) > a.radius) return 0;
    // It gives out toward the top, so nobody's pinned to the ceiling.
    return soft(Math.hypot(dx, dz) / a.radius) * clamp(((a.reach - dy) / a.reach) * 3.2, 0, 1);
  }
  const [sin, cos] = [Math.sin(a.yaw), Math.cos(a.yaw)];
  const along = dx * sin + dz * cos;
  if (along < 0 || along > a.reach) return 0;
  const across = dx * cos - dz * sin;
  // A duct's air fills it, and just spills out of the end.
  if (a.kind === 'duct') return Math.max(Math.abs(across), Math.abs(dy)) > a.radius ? 0 : clamp((a.reach - along) / 6, 0, 1) * clamp((along + 1) / 5, 0, 1);
  return soft(Math.hypot(across, dy) / (a.radius + along * 0.05)) * (1 - 0.6 * (along / a.reach)) * clamp((a.reach - along) / 6, 0, 1);
}

/** `flips` is which switches have been flown through, a bit each. */
export function windAt(x: number, y: number, z: number, into: Wind = { x: 0, y: 0, z: 0 }, flips = 0): Wind {
  into.x = into.y = into.z = 0;
  for (const a of AIR) {
    if (Math.abs(x - a.x) > a.reach + a.radius || Math.abs(z - a.z) > a.reach + a.radius || !isOn(a, flips)) continue;
    const blow = strength(a, x, y, z) * a.speed;
    if (blow === 0) continue;
    if (a.kind === 'vent' || a.kind === 'hot') into.y += blow;
    else if (a.kind === 'shredder') into.y -= blow;
    else {
      into.x += Math.sin(a.yaw) * blow;
      into.z += Math.cos(a.yaw) * blow;
    }
  }
  return into;
}

/** Whether it's over something hot enough to dry you: a copier, the toaster or the microwave. */
export const isHot = (x: number, y: number, z: number) => AIR.some((a) => a.kind === 'hot' && strength(a, x, y, z) > 0.05);

/** Air worth going to, with how far along the way through it is. */
export const GOOD_AIR = AIR.filter((a) => a.kind === 'vent' || a.kind === 'hot').map((a) => ({ x: a.x, z: a.z, along: progressAt(a.x, 10, a.z), off: 0 }));
for (const a of GOOD_AIR) {
  const on = routeAt(a.along);
  a.off = Math.hypot(a.x - on.x, a.z - on.z);
}

/** Where to head for from here to stay on the way through, by way of the next rising air if there's some handy. */
export function aimFrom(x: number, y: number, z: number): { x: number; z: number } {
  const along = progressAt(x, y, z);
  const here = routeAt(along);
  const off = Math.hypot(here.x - x, here.z - z);
  // Off in a cubicle: straight back out first. Its open side faces the way through.
  const on = routeAt(along + clamp(26 - off * 0.9, 3, 26));
  if (off > 16) return on;
  let best = on;
  let least = 48;
  // Bits off to one side are for the ducts, which are for people to find.
  for (const a of GOOD_AIR) {
    const far = a.along - along;
    if (far > 5 && far < least && a.off < 10) [best, least] = [{ ...on, x: a.x, z: a.z }, far];
  }
  return best;
}
