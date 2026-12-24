import { PLAYER_RADIUS } from './tuning.ts';

/**
 * The places: what stands where in each, and keeping people out of it. The server and the browser share it.
 * x goes right on screen (east), z comes toward the camera, and the middle is 0, 0. They're all the same size.
 */

export const EDGE_X = 13;
export const EDGE_Z = 9.5;

export interface Spot { x: number; z: number }

/**
 * A round trunk under something round: a ball of leaves, or a parasol's top. The top's middle is somewhere
 * between `low` and `high`.
 */
export interface Tree extends Spot { kind: 'tree' | 'palm' | 'parasol'; trunk: number; leaves: number; low: number; high: number }
/**
 * A building or a wall. With a `ridge`, its roof slopes up to that height along the middle (left to right),
 * and with a `peak`, to a point over the middle.
 */
export interface Block { x0: number; x1: number; z0: number; z1: number; height: number; ridge?: number; peak?: number }

export type PlaceId = 'park' | 'beach' | 'town';

export interface Place {
  id: PlaceId;
  /** As it's announced. */
  name: string;
  trees: Tree[];
  blocks: Block[];
  /** Where people start, all in the sun and clear of everything. Seats move round one each round. */
  starts: Spot[];
  /** Where power-ups can appear, all in the open and clear of the starting spots. */
  powerSpots: Spot[];
}

const spots = (...list: [number, number][]): Spot[] => list.map(([x, z]) => ({ x, z }));
const tree = (x: number, z: number): Tree => ({ kind: 'tree', x, z, trunk: 0.4, leaves: 1.5, low: 2, high: 2.7 });
const palm = (x: number, z: number): Tree => ({ kind: 'palm', x, z, trunk: 0.25, leaves: 1.5, low: 3.2, high: 3.2 });
const parasol = (x: number, z: number): Tree => ({ kind: 'parasol', x, z, trunk: 0.12, leaves: 1.6, low: 2.4, high: 2.4 });

/** The playhouse backs onto the edge of the park, so nobody can hide behind it. */
export const playhouse: Block = { x0: -8.2, x1: -4, z0: -EDGE_Z, z1: -6.2, height: 2, ridge: 3 };
export const wall: Block = { x0: 2.7, x1: 3.4, z0: 0.6, z1: 6, height: 1.9 };

/** The lifeguards' hut backs onto the left edge. */
export const hut: Block = { x0: -EDGE_X, x1: -10, z0: -4.6, z1: -1.4, height: 2.1, ridge: 3 };
export const sandcastle: Block = { x0: 2.2, x1: 4.4, z0: 4.2, z1: 6, height: 1.4 };

/** The clock tower's shade sweeps right round the square, like a sundial's. */
export const clockTower: Block = { x0: -1, x1: 1, z0: -2.2, z1: -0.2, height: 3.6, peak: 5 };
export const bakery: Block = { x0: 5, x1: 9.2, z0: -EDGE_Z, z1: -6.3, height: 2.1, ridge: 3 };
/** Two market stalls. */
export const stalls: Block[] = [
  { x0: -9.2, x1: -6.4, z0: 2.6, z1: 3.9, height: 1.9 },
  { x0: 5.8, x1: 7.1, z0: 2.4, z1: 4.8, height: 1.9 },
];

export const places: Record<PlaceId, Place> = {
  park: {
    id: 'park',
    name: 'The park',
    trees: [tree(7.6, -5.2), tree(-9, 4.6), tree(0.2, -4.4), tree(9.6, 5.2)],
    blocks: [playhouse, wall],
    starts: spots([-11, 0], [11, 0], [-5, 7], [6.5, 7.5], [3.6, -7.5], [-5, -2], [7, -2], [-1, 2.5]),
    powerSpots: spots(
      [-11, -5.5], [-2, -7.8], [11, -8], [4, -2.6], [-7.5, 1], [-1.5, 7.8], [11.5, 8.3], [-11.2, 8], [6.8, 2.4],
    ),
  },
  beach: {
    id: 'beach',
    name: 'The beach',
    trees: [parasol(-5.6, -5.4), parasol(-6, 4.4), parasol(1.2, -0.8), parasol(8.6, -3.8), parasol(8.8, 5), palm(3.2, -7)],
    blocks: [hut, sandcastle],
    starts: spots([-11.5, 1.2], [11.4, 0.6], [-1.2, 7.2], [7, 7.8], [0, -7.6], [-4.4, 0.6], [5.2, 1.4], [-8, 7.8]),
    powerSpots: spots(
      [-10.6, -7.6], [-2.2, -4.6], [11.6, -7.8], [5.2, -4.2], [-8, 1], [2.4, 8.3], [11.6, 8], [-11.6, 5.2], [-1.4, 1.8],
    ),
  },
  town: {
    id: 'town',
    name: 'The town square',
    trees: [tree(-7.4, -5), tree(10.4, -2.6), tree(0.6, 6.4)],
    blocks: [clockTower, bakery, ...stalls],
    starts: spots([-11.4, 0], [11.4, 1.4], [-3.6, 7.6], [9.8, 7.6], [-3, -7.4], [-4.4, -1.2], [6, -3.8], [2.6, 3.2]),
    powerSpots: spots(
      [-11, -7.8], [1.6, -7.2], [11.6, -7.6], [3.4, -4], [-7.4, 0.4], [4.4, 7.8], [-11.2, 7], [-3, 3.4], [8.4, 0.6],
    ),
  },
};
export const PLACE_IDS = Object.keys(places) as PlaceId[];

export const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** Moves someone out of anything solid, and back inside the edges. */
export function pushOut(p: Spot, { trees, blocks }: Place): void {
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
      // Right inside: out by the nearest side that's in bounds.
      const ways: [number, number, number][] = [
        [p.x - b.x0, b.x0 - PLAYER_RADIUS, p.z], [b.x1 - p.x, b.x1 + PLAYER_RADIUS, p.z],
        [p.z - b.z0, p.x, b.z0 - PLAYER_RADIUS], [b.z1 - p.z, p.x, b.z1 + PLAYER_RADIUS],
      ];
      const [, outX, outZ] = ways.filter(([, wx, wz]) => Math.abs(wx) < EDGE_X && Math.abs(wz) < EDGE_Z)
        .reduce((best, way) => (way[0] < best[0] ? way : best));
      p.x = outX;
      p.z = outZ;
    }
    p.x = clamp(p.x, -EDGE_X + PLAYER_RADIUS, EDGE_X - PLAYER_RADIUS);
    p.z = clamp(p.z, -EDGE_Z + PLAYER_RADIUS, EDGE_Z - PLAYER_RADIUS);
  }
}

function awayFrom(p: Spot, x: number, z: number, gap: number): void {
  const far = Math.hypot(p.x - x, p.z - z);
  if (far >= gap) return;
  const [nx, nz] = far > 1e-6 ? [(p.x - x) / far, (p.z - z) / far] : [0, 1];
  p.x = x + nx * gap;
  p.z = z + nz * gap;
}
