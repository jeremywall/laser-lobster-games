/**
 * The museum hall: where everything stands, and the flashlight's beam. The server and the
 * browser both use it, so they agree on what's lit and what's hidden.
 *
 * Seen from above, x runs across and z runs up and down. The treasure's stand is at the middle.
 */

/** The hall's inside walls are at x = ±HALL_X and z = ±HALL_Z. */
export const HALL_X = 26;
export const HALL_Z = 24;
export const WALL_HEIGHT = 7;
export const RADIUS = 0.6;

/** How far the flashlight reaches, and half the beam's width, in radians. */
export const BEAM_RANGE = 18;
export const BEAM_ANGLE = 0.42;
/** A statue counts as lit if any of it is in the beam, not just its middle. */
const BODY = 0.45;

export type Kind = 'stand' | 'pillar' | 'case';

export interface Solid {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  h: number;
  kind: Kind;
}

const box = (x: number, z: number, w: number, d: number, h: number, kind: Kind): Solid => ({
  x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2, h, kind,
});

export const STAND = 0.8;
export const STAND_HEIGHT = 1.1;

export const solids: Solid[] = [
  box(0, 0, STAND * 2, STAND * 2, STAND_HEIGHT, 'stand'),
  // Pillars in a ring, between the middle and the pedestals.
  ...[[-10, -10], [10, -10], [-10, 10], [10, 10], [0, -15.5], [0, 15.5], [-16, 0], [16, 0]].map(
    ([x, z]) => box(x!, z!, 1.8, 1.8, 7, 'pillar'),
  ),
  // Display cases: four small ones near the treasure, and long ones by the corners.
  ...[[-5.5, -5.5], [5.5, -5.5], [-5.5, 5.5], [5.5, 5.5]].map(([x, z]) => box(x!, z!, 2, 2, 2.4, 'case')),
  ...[[-21, -19], [21, -19], [-21, 19], [21, 19]].map(([x, z]) => box(x!, z!, 4.4, 1.8, 2.4, 'case')),
];

/** Where statues stand at the start of a round, one per player, evenly round the middle. Each faces the treasure. */
export const pedestals: { x: number; z: number; yaw: number }[] = [0, 4, 2, 6, 1, 5, 3, 7].map((k) => {
  const angle = Math.PI / 8 + (k * Math.PI) / 4;
  const x = Math.sin(angle) * 19;
  const z = Math.cos(angle) * 19;
  return { x, z, yaw: Math.atan2(-x, -z) };
});
export const PEDESTAL_SIZE = 1.2;

/** The guard starts just south of the treasure, facing north. */
export const guardStart = { x: 0, z: -2.6, yaw: 0 };

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Moves someone out of anything solid and back inside the walls. */
export function pushOut(b: { x: number; z: number }, radius = RADIUS): void {
  for (const s of solids) {
    const nearX = clamp(b.x, s.x0, s.x1);
    const nearZ = clamp(b.z, s.z0, s.z1);
    const dx = b.x - nearX;
    const dz = b.z - nearZ;
    const distance = Math.hypot(dx, dz);
    if (distance >= radius) continue;
    if (distance > 0) {
      b.x = nearX + (dx / distance) * radius;
      b.z = nearZ + (dz / distance) * radius;
      continue;
    }
    // Right inside: leave by the closest side.
    const exits: [number, number, number][] = [
      [b.x - s.x0, -1, 0], [s.x1 - b.x, 1, 0], [b.z - s.z0, 0, -1], [s.z1 - b.z, 0, 1],
    ];
    const [depth, nx, nz] = exits.reduce((a, c) => (c[0] < a[0] ? c : a));
    b.x += nx * (depth + radius);
    b.z += nz * (depth + radius);
  }
  b.x = clamp(b.x, -HALL_X + radius, HALL_X - radius);
  b.z = clamp(b.z, -HALL_Z + radius, HALL_Z - radius);
}

/** Whether the straight line between two spots passes through something that blocks light (not the low stand). */
export function blocked(ax: number, az: number, bx: number, bz: number): boolean {
  return solids.some((s) => s.kind !== 'stand' && crosses(ax, az, bx, bz, s));
}

/** Whether a line crosses a box, by clipping it to the box one axis at a time. */
function crosses(ax: number, az: number, bx: number, bz: number, s: Solid): boolean {
  let t0 = 0;
  let t1 = 1;
  for (const [from, change, low, high] of [[ax, bx - ax, s.x0, s.x1], [az, bz - az, s.z0, s.z1]] as const) {
    if (Math.abs(change) < 1e-9) {
      if (from <= low || from >= high) return false;
      continue;
    }
    let a = (low - from) / change;
    let b = (high - from) / change;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 >= t1) return false;
  }
  return true;
}

/**
 * Whether a spot is lit by a flashlight at (x, z) pointing along `aim`: near enough, inside the
 * cone (or partly inside it), and with nothing solid in between.
 */
export function inBeam(light: { x: number; z: number; aim: number }, x: number, z: number): boolean {
  const dx = x - light.x;
  const dz = z - light.z;
  const far = Math.hypot(dx, dz);
  if (far > BEAM_RANGE + BODY) return false;
  if (far < BODY) return true;
  const off = Math.abs(angleTo(light.aim, Math.atan2(dx, dz)));
  if (off > BEAM_ANGLE + Math.asin(Math.min(1, BODY / far))) return false;
  return !blocked(light.x, light.z, x, z);
}

/** How far a camera can go from (x, z) toward (tx, tz) before it hits a wall or pillar, from 0 to 1. */
export function clearRun(x: number, z: number, tx: number, tz: number, y: number, room = 0.3): number {
  const steps = 24;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const px = x + (tx - x) * t;
    const pz = z + (tz - z) * t;
    const outside = Math.abs(px) > HALL_X - room || Math.abs(pz) > HALL_Z - room;
    const inside = solids.some((s) => y < s.h + room && px > s.x0 - room && px < s.x1 + room && pz > s.z0 - room && pz < s.z1 + room);
    if (outside || inside) return (i - 1) / steps;
  }
  return 1;
}
