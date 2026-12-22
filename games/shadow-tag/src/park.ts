import { PLAYER_RADIUS } from './tuning.ts';

/**
 * The park: what stands where, and keeping people out of it. The server and the browser share it.
 * x goes right on screen (east), z comes toward the camera, and the middle is 0, 0.
 */

export const PARK_X = 13;
export const PARK_Z = 9.5;

export interface Spot { x: number; z: number }

/** A round trunk under a ball of leaves. The leaves' middle is somewhere between `low` and `high`. */
export interface Tree extends Spot { trunk: number; leaves: number; low: number; high: number }
/** A building or a wall. With a `ridge`, its roof slopes up to that height along the middle (left to right). */
export interface Block { x0: number; x1: number; z0: number; z1: number; height: number; ridge?: number }

const tree = (x: number, z: number): Tree => ({ x, z, trunk: 0.4, leaves: 1.5, low: 2, high: 2.7 });

export const trees: Tree[] = [tree(7.6, -5.2), tree(-9, 4.6), tree(0.2, -4.4), tree(9.6, 5.2)];
/** The playhouse backs onto the edge of the park, so nobody can hide behind it. */
export const playhouse: Block = { x0: -8.2, x1: -4, z0: -PARK_Z, z1: -6.2, height: 2, ridge: 3 };
export const wall: Block = { x0: 2.7, x1: 3.4, z0: 0.6, z1: 6, height: 1.9 };
export const blocks: Block[] = [playhouse, wall];

/** Where people start, all clear of everything. Seats move round one each round. */
export const starts: Spot[] = [
  { x: -11, z: 0 }, { x: 11, z: 0 }, { x: -5, z: 7 }, { x: 6.5, z: 7.5 },
  { x: 3.6, z: -7.5 }, { x: -5, z: -2 }, { x: 7, z: -2 }, { x: -1, z: 2.5 },
];

/** Where power-ups can appear, all in the open and clear of the starting spots. */
export const powerSpots: Spot[] = [
  { x: -11, z: -5.5 }, { x: -2, z: -7.8 }, { x: 11, z: -8 }, { x: 4, z: -2.6 },
  { x: -7.5, z: 1 }, { x: -1.5, z: 7.8 }, { x: 11.5, z: 8.3 }, { x: -11.2, z: 8 }, { x: 6.8, z: 2.4 },
];

export const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Moves someone out of anything solid, and back inside the park. */
export function pushOut(p: Spot): void {
  // Twice, in case leaving one thing meant bumping into another.
  for (let i = 0; i < 2; i++) {
    for (const t of trees) awayFrom(p, t.x, t.z, t.trunk + PLAYER_RADIUS);
    for (const b of blocks) {
      const x = clamp(p.x, b.x0, b.x1);
      const z = clamp(p.z, b.z0, b.z1);
      if (x !== p.x || z !== p.z) {
        awayFrom(p, x, z, PLAYER_RADIUS);
        continue;
      }
      // Right inside: out by the nearest side that's in the park.
      const ways: [number, number, number][] = [
        [p.x - b.x0, b.x0 - PLAYER_RADIUS, p.z], [b.x1 - p.x, b.x1 + PLAYER_RADIUS, p.z],
        [p.z - b.z0, p.x, b.z0 - PLAYER_RADIUS], [b.z1 - p.z, p.x, b.z1 + PLAYER_RADIUS],
      ];
      const [, outX, outZ] = ways.filter(([, wx, wz]) => Math.abs(wx) < PARK_X && Math.abs(wz) < PARK_Z)
        .reduce((best, way) => (way[0] < best[0] ? way : best));
      p.x = outX;
      p.z = outZ;
    }
    p.x = clamp(p.x, -PARK_X + PLAYER_RADIUS, PARK_X - PLAYER_RADIUS);
    p.z = clamp(p.z, -PARK_Z + PLAYER_RADIUS, PARK_Z - PLAYER_RADIUS);
  }
}

function awayFrom(p: Spot, x: number, z: number, gap: number): void {
  const far = Math.hypot(p.x - x, p.z - z);
  if (far >= gap) return;
  const [nx, nz] = far > 1e-6 ? [(p.x - x) / far, (p.z - z) / far] : [0, 1];
  p.x = x + nx * gap;
  p.z = z + nz * gap;
}
