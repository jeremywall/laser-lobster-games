import { CAR_HEIGHT, CAR_RADIUS, STEP_UP } from './tuning.ts';

/**
 * Sunset Grid: where the ground, ramps, decks and pillars are. Plain numbers, shared by the
 * server, the browser's own-car driving, and the drawing.
 *
 * The middle is a hump with a tunnel through it (along x). A raised loop road runs round it, with
 * two ramps up from the inside (out of the tunnel's ends) and two from the outside (along z).
 * Four loose ramps and eight pillars stand on the flat, and the floor curves up into a wall.
 */

/** The floor is flat out to here, then curves up. */
export const FLAT_RADIUS = 66;
export const WALL_RADIUS = 92;
/** How high the floor is at the wall. */
export const BOWL_HEIGHT = 11;
/** How far the wall stands above that. It stops cars at any height, so nobody leaves. */
export const WALL_HEIGHT = 5;

/** A tilted or flat rectangle you can drive on. `l` runs along (ux, uz) from -hl (height y0) to hl (y1). */
export interface Slab {
  x: number;
  z: number;
  ux: number;
  uz: number;
  hl: number;
  hw: number;
  y0: number;
  y1: number;
  /** How thick it is, or Infinity if it's solid down to the floor. */
  thick: number;
  kind: 'ramp' | 'roof';
}

export const LOOP = { inner: 34.5, outer: 45.5, y: 6, thick: 0.8 } as const;
export const TUNNEL = { length: 20, width: 10, y: 6, thick: 0.8, run: 15 } as const;

const ramp = (x: number, z: number, ux: number, uz: number, length: number, width: number, height: number): Slab => ({
  x, z, ux, uz, hl: length / 2, hw: width / 2, y0: 0, y1: height, thick: Infinity, kind: 'ramp',
});

const D = Math.SQRT1_2;
/** Where the loose ramps stand from the middle, and the way each points (round the arena). */
const KICKER = { at: 56, length: 11, width: 9, height: 3.4 };

export const SLABS: readonly Slab[] = [
  // The hump: a ramp up each side, and the tunnel's roof between them.
  ramp(0, TUNNEL.width / 2 + TUNNEL.run / 2, 0, -1, TUNNEL.run, TUNNEL.length, TUNNEL.y),
  ramp(0, -TUNNEL.width / 2 - TUNNEL.run / 2, 0, 1, TUNNEL.run, TUNNEL.length, TUNNEL.y),
  { x: 0, z: 0, ux: 1, uz: 0, hl: TUNNEL.length / 2, hw: TUNNEL.width / 2, y0: TUNNEL.y, y1: TUNNEL.y, thick: TUNNEL.thick, kind: 'roof' },
  // Up to the loop road from inside, straight out of the tunnel.
  ramp(25.5, 0, 1, 0, 19, 9, LOOP.y),
  ramp(-25.5, 0, -1, 0, 19, 9, LOOP.y),
  // And from outside.
  ramp(0, 55.5, 0, -1, 21, 9, LOOP.y),
  ramp(0, -55.5, 0, 1, 21, 9, LOOP.y),
  // Loose ramps, all pointing the same way round.
  ...[[D, D], [-D, D], [-D, -D], [D, -D]].map(([x, z]) =>
    ramp(x! * KICKER.at, z! * KICKER.at, -z!, x!, KICKER.length, KICKER.width, KICKER.height)),
];

export interface Pillar { x: number; z: number; r: number; top: number }

const LEGS = 8;
export const PILLARS: readonly Pillar[] = [
  // Cover on the floor.
  ...[[19, 20], [-19, 20], [-19, -20], [19, -20], [57, 16], [-57, 16], [-57, -16], [57, -16]].map(([x, z]) => ({ x: x!, z: z!, r: 1.8, top: 9 })),
  // The loop road's legs, between the ramps.
  ...Array.from({ length: LEGS }, (_, i) => {
    const a = ((i + 0.5) / LEGS) * Math.PI * 2;
    return { x: Math.cos(a) * 40, z: Math.sin(a) * 40, r: 1, top: LOOP.y - LOOP.thick };
  }),
];

/** Where weapon pads are: in the tunnel, up on the loop road, past its ends, by the hump, and up the bowl. */
export const PADS: readonly { x: number; z: number; y: number }[] = [
  { x: 0, z: 0, y: 0 },
  { x: 40 * D, z: 40 * D, y: LOOP.y },
  { x: -40 * D, z: -40 * D, y: LOOP.y },
  { x: 54, z: 0, y: 0 },
  { x: -54, z: 0, y: 0 },
  { x: 0, z: 27, y: 0 },
  { x: 0, z: -27, y: 0 },
  { x: -73 * D, z: 73 * D, y: bowlAt(73) },
  { x: 73 * D, z: -73 * D, y: bowlAt(73) },
];

/** Where cars start and come back, facing the middle. Each is 23 to 27 units from its nearest pad, so it's fair. */
export const SPAWNS: readonly { x: number; z: number; yaw: number }[] = [28, 62, 118, 152, 208, 242, 298, 332].map((deg) => {
  const a = (deg / 180) * Math.PI;
  const x = Math.cos(a) * 62;
  const z = Math.sin(a) * 62;
  return { x, z, yaw: Math.atan2(-x, -z) };
});

/** The floor's height this far from the middle. */
export function bowlAt(r: number): number {
  const t = Math.max(0, Math.min(1, (r - FLAT_RADIUS) / (WALL_RADIUS - FLAT_RADIUS)));
  return BOWL_HEIGHT * t * t;
}

export interface Ground {
  y: number;
  /** How steeply it climbs along x and along z. */
  gx: number;
  gz: number;
}

/** What a car at this height stands on or would land on: the highest surface no more than a step above it. */
export function groundAt(x: number, z: number, y: number): Ground {
  const r = Math.hypot(x, z);
  const out: Ground = { y: bowlAt(r), gx: 0, gz: 0 };
  if (r > FLAT_RADIUS && r < WALL_RADIUS) {
    const slope = (2 * BOWL_HEIGHT * (r - FLAT_RADIUS)) / (WALL_RADIUS - FLAT_RADIUS) ** 2;
    out.gx = (x / r) * slope;
    out.gz = (z / r) * slope;
  }
  if (r >= LOOP.inner && r <= LOOP.outer && LOOP.y <= y + STEP_UP) {
    out.y = LOOP.y;
    out.gx = out.gz = 0;
  }
  for (const s of SLABS) {
    const dx = x - s.x;
    const dz = z - s.z;
    const l = dx * s.ux + dz * s.uz;
    const w = dz * s.ux - dx * s.uz;
    if (Math.abs(l) > s.hl || Math.abs(w) > s.hw) continue;
    const slope = (s.y1 - s.y0) / (2 * s.hl);
    const top = s.y0 + slope * (l + s.hl);
    if (top < out.y || top > y + STEP_UP) continue;
    out.y = top;
    out.gx = s.ux * slope;
    out.gz = s.uz * slope;
  }
  return out;
}

/** The lowest underside above this height, such as the tunnel's roof, or Infinity under open sky. */
export function ceilingAt(x: number, z: number, y: number): number {
  const r = Math.hypot(x, z);
  let low = Infinity;
  if (r >= LOOP.inner && r <= LOOP.outer && LOOP.y > y + STEP_UP) low = LOOP.y - LOOP.thick;
  for (const s of SLABS) {
    if (s.thick === Infinity) continue;
    const dx = x - s.x;
    const dz = z - s.z;
    if (Math.abs(dx * s.ux + dz * s.uz) > s.hl || Math.abs(dz * s.ux - dx * s.uz) > s.hw) continue;
    if (s.y0 > y + STEP_UP) low = Math.min(low, s.y0 - s.thick);
  }
  return low;
}

/** Which way, and how far, something has to move to be out of a wall. The direction is a unit vector. */
export interface Push { nx: number; nz: number; by: number }

/** Every wall a circle this big touches at this height, one at a time through `out`. */
export function wallsAt(x: number, z: number, y: number, out: (push: Push) => void, radius = CAR_RADIUS, height = CAR_HEIGHT): void {
  const r = Math.hypot(x, z);
  if (r > WALL_RADIUS - radius) out({ nx: -x / r, nz: -z / r, by: r - (WALL_RADIUS - radius) });

  for (const s of SLABS) {
    const dx = x - s.x;
    const dz = z - s.z;
    const l = dx * s.ux + dz * s.uz;
    const w = dz * s.ux - dx * s.uz;
    if (Math.abs(l) > s.hl + radius || Math.abs(w) > s.hw + radius) continue;
    const cl = Math.max(-s.hl, Math.min(s.hl, l));
    const cw = Math.max(-s.hw, Math.min(s.hw, w));
    const top = s.y0 + ((s.y1 - s.y0) * (cl + s.hl)) / (2 * s.hl);
    if (top <= y + STEP_UP || top - s.thick >= y + height) continue;
    let nl = l - cl;
    let nw = w - cw;
    const d = Math.hypot(nl, nw);
    let by = radius - d;
    if (d > 1e-6) {
      if (by <= 0) continue;
      nl /= d;
      nw /= d;
    } else {
      // Inside it. Decks let go (the ground and the ceiling deal with those); solid ramps push you out the nearest side.
      if (s.thick !== Infinity) continue;
      const end = s.hl - l;
      const side = s.hw - Math.abs(w);
      nl = end < side ? 1 : 0;
      nw = end < side ? 0 : Math.sign(w) || 1;
      by = Math.min(end, side) + radius;
    }
    out({ nx: nl * s.ux - nw * s.uz, nz: nl * s.uz + nw * s.ux, by });
  }

  if (LOOP.y > y + STEP_UP && LOOP.y - LOOP.thick < y + height && r > 1e-6) {
    if (r < LOOP.inner && r > LOOP.inner - radius) out({ nx: -x / r, nz: -z / r, by: r - (LOOP.inner - radius) });
    else if (r > LOOP.outer && r < LOOP.outer + radius) out({ nx: x / r, nz: z / r, by: LOOP.outer + radius - r });
  }

  for (const p of PILLARS) {
    if (y >= p.top || y + height <= 0) continue;
    const dx = x - p.x;
    const dz = z - p.z;
    const reach = p.r + radius;
    if (Math.abs(dx) > reach || Math.abs(dz) > reach) continue;
    const d = Math.hypot(dx, dz);
    if (d >= reach) continue;
    if (d < 1e-6) out({ nx: 1, nz: 0, by: reach });
    else out({ nx: dx / d, nz: dz / d, by: reach - d });
  }
}

/** Whether a point is inside the floor, a deck, a ramp, a pillar or the wall: lasers stop here, and the camera stays out. */
export function solidAt(x: number, y: number, z: number): boolean {
  const r = Math.hypot(x, z);
  if (r > WALL_RADIUS || y < bowlAt(r)) return true;
  if (r >= LOOP.inner && r <= LOOP.outer && y < LOOP.y && y > LOOP.y - LOOP.thick) return true;
  for (const s of SLABS) {
    const dx = x - s.x;
    const dz = z - s.z;
    const l = dx * s.ux + dz * s.uz;
    if (Math.abs(l) > s.hl || Math.abs(dz * s.ux - dx * s.uz) > s.hw) continue;
    const top = s.y0 + ((s.y1 - s.y0) * (l + s.hl)) / (2 * s.hl);
    if (y < top && y > top - s.thick) return true;
  }
  return PILLARS.some((p) => y < p.top && Math.hypot(x - p.x, z - p.z) < p.r);
}
