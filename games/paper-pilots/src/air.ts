import { isOn } from './office.ts';
import type { Air, Office } from './office.ts';

/** The moving air: which way it's blowing anywhere, and where the nearest good bit is. */

export interface Wind { x: number; y: number; z: number }

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
/** 1 in the middle, and gently down to 0 at the edge. */
const soft = (share: number) => {
  const t = clamp((1 - share) / 0.45, 0, 1);
  return t * t * (3 - 2 * t);
};
/** Ducts are this high from the middle. */
const DUCT_HALF = 5;

/** How strongly one of them blows here, 0 to 1. */
export function strength(a: Air, x: number, y: number, z: number): number {
  const [dx, dy, dz] = [x - a.x, y - a.y, z - a.z];
  if (a.kind === 'suck') return y > a.reach ? 0 : soft(Math.hypot(dx, dz) / a.radius) * clamp((a.reach - y) / 2.5, 0, 1);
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
  if (a.kind === 'duct') return Math.abs(across) > a.radius || Math.abs(dy) > DUCT_HALF ? 0 : clamp((a.reach - along) / 6, 0, 1) * clamp((along + 1) / 5, 0, 1);
  return soft(Math.hypot(across, dy) / (a.radius + along * 0.05)) * (1 - 0.6 * (along / a.reach)) * clamp((a.reach - along) / 6, 0, 1);
}

function blowFrom(a: Air, x: number, y: number, z: number, into: Wind): void {
  const blow = strength(a, x, y, z) * a.speed;
  if (blow === 0) return;
  if (a.kind === 'vent' || a.kind === 'hot') into.y += blow;
  else if (a.kind === 'shredder') into.y -= blow;
  else if (a.kind === 'suck') {
    const far = Math.max(1.5, Math.hypot(a.x - x, a.z - z));
    into.x += ((a.x - x) / far) * blow;
    into.z += ((a.z - z) / far) * blow;
    into.y -= blow * 0.35;
  } else {
    into.x += Math.sin(a.yaw) * blow;
    into.z += Math.cos(a.yaw) * blow;
  }
}

/** `flips` is which switches have been flown through, a bit each, and `gusts` is any air a surprise is stirring up (see surprise.ts). */
export function windAt(office: Office, x: number, y: number, z: number, into: Wind = { x: 0, y: 0, z: 0 }, flips = 0, gusts: readonly Air[] = []): Wind {
  into.x = into.y = into.z = 0;
  for (const a of office.airNear(x, z)) if (isOn(a, flips)) blowFrom(a, x, y, z, into);
  for (const a of gusts) blowFrom(a, x, y, z, into);
  return into;
}

/** Whether it's over something hot enough to dry you: a copier, the toaster, the microwave or a grille in the server room. */
export const isHot = (office: Office, x: number, y: number, z: number) => office.airNear(x, z).some((a) => a.kind === 'hot' && strength(a, x, y, z) > 0.05);

/** Where to head for from here to stay on the way through, by way of the next rising air if there's some handy. */
export function aimFrom(office: Office, x: number, y: number, z: number): { x: number; z: number } {
  const along = office.progressAt(x, y, z);
  const here = office.routeAt(along);
  const off = Math.hypot(here.x - x, here.z - z);
  // Off in a cubicle: straight back out first. Its open side faces the way through.
  const on = office.routeAt(along + clamp(26 - off * 0.9, 3, 26));
  if (off > 16) return on;
  let best: { x: number; z: number } = on;
  let least = 48;
  // Bits off to one side are for the ducts, which are for people to find.
  for (const a of office.goodAir) {
    const far = a.along - along;
    if (far > 5 && far < least && a.off < 10) [best, least] = [a, far];
  }
  return best;
}
