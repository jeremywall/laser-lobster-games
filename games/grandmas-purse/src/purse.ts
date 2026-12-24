/**
 * The inside of the purse. x goes across it, z toward the front (and the camera), and y up. The floor
 * dips in the middle and slopes up at the left, right and back. The front has no slope, so it can be cut
 * away. The server and the browser share this, so everyone stands on what they see.
 */

export interface Spot { x: number; z: number }

/** From the middle to the sides, and to the front and back. */
export const HALF_X = 7;
export const HALF_Z = 4;
/** How round the corners are. The back ones match the slope's width, so it curves smoothly round them. */
export const BACK_CORNER = 2.6;
export const FRONT_CORNER = 0.9;
const SLOPE_WIDE = BACK_CORNER;
/** How high the slope gets at the edge, and how much the middle dips. */
const SLOPE_HIGH = 1.1;
const DIP = 0.4;

export interface Pocket { x0: number; x1: number; z0: number; z1: number; top: number }
/** Sewn onto the lining, with flat tops. You can hop onto them, or climb round from the slope. */
export const POCKETS: readonly Pocket[] = [
  { x0: -4.9, x1: -1.7, z0: -HALF_Z, z1: -2.25, top: 1.2 },
  { x0: 5, x1: HALF_X, z0: -0.9, z1: 2, top: 1.15 },
];

/** Where people start: spread out, all the same distance from the middle or so. */
export const STARTS: readonly Spot[] = [
  { x: -4.6, z: 1.6 }, { x: 3.9, z: 1.7 }, { x: -1.5, z: -1.4 }, { x: 1.5, z: 2.2 },
  { x: 4.3, z: -1.7 }, { x: -1.5, z: 2.2 }, { x: 1.5, z: -1.4 }, { x: -4.6, z: -0.9 },
];

/** The parts of the purse the hand reaches into. Two are on top of the pockets. */
export const HAND_SPOTS: readonly Spot[] = [
  { x: -5.2, z: 0 }, { x: -3.3, z: 2.3 }, { x: -3.3, z: -2.8 }, { x: -0.9, z: 0.3 }, { x: 0.6, z: -2.5 },
  { x: 1.6, z: 2.3 }, { x: 3.3, z: -0.2 }, { x: 4.6, z: -2.5 }, { x: 5.8, z: 0.6 },
];

/** The lining's height, without the pockets. */
export function liningAt(x: number, z: number): number {
  const dx = Math.max(0, Math.abs(x) - (HALF_X - SLOPE_WIDE));
  const dz = Math.max(0, -z - (HALF_Z - SLOPE_WIDE));
  const up = Math.hypot(dx, dz) / SLOPE_WIDE;
  return SLOPE_HIGH * up * up + (DIP / 2) * ((x / HALF_X) ** 2 + (z / HALF_Z) ** 2);
}

/** How high the ground is. */
export function groundAt(x: number, z: number): number {
  let y = liningAt(x, z);
  for (const p of POCKETS) if (x >= p.x0 && x <= p.x1 && z >= p.z0 && z <= p.z1) y = Math.max(y, p.top);
  return y;
}

/** Which way is uphill, and how steep. */
export function slopeAt(x: number, z: number): [number, number] {
  const d = 0.02;
  const [x0, x1, z0, z1] = [groundAt(x - d, z), groundAt(x + d, z), groundAt(x, z - d), groundAt(x, z + d)];
  const [sx, sz] = [(x1 - x0) / (2 * d), (z1 - z0) / (2 * d)];
  // A pocket's edge is a ledge, not a slope.
  return Math.hypot(sx, sz) > 2 ? [0, 0] : [sx, sz];
}

/**
 * How far something this wide is outside the purse, and which way is back in: null while it's inside.
 */
export function outside(x: number, z: number, radius: number): { nx: number; nz: number; far: number } | null {
  const corner = Math.max(0, (z < 0 ? BACK_CORNER : FRONT_CORNER) - radius);
  const [insideX, insideZ] = [HALF_X - radius - corner, HALF_Z - radius - corner];
  const dx = Math.abs(x) - insideX;
  const dz = Math.abs(z) - insideZ;
  const [sx, sz] = [Math.sign(x), Math.sign(z)];
  if (dx > 0 && dz > 0) {
    const far = Math.hypot(dx, dz);
    return far > corner ? { nx: (-sx * dx) / far, nz: (-sz * dz) / far, far: far - corner } : null;
  }
  if (dx > corner) return { nx: -sx, nz: 0, far: dx - corner };
  if (dz > corner) return { nx: 0, nz: -sz, far: dz - corner };
  return null;
}

export const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));

/** The shortest turn from one angle to another, from -π to π. */
export const angleTo = (from: number, to: number) => {
  const turn = (to - from) % (Math.PI * 2);
  return turn > Math.PI ? turn - Math.PI * 2 : turn < -Math.PI ? turn + Math.PI * 2 : turn;
};
