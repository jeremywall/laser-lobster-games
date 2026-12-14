/**
 * The map. The server and every browser build exactly the same city from the
 * same seed, so it never has to be sent over the network.
 *
 * x and z run along the ground and y is up. One unit is about a metre. A yaw of
 * 0 faces +z, and forward is (sin yaw, cos yaw).
 */

export const ROAD = 14;
export const LINES = 6;
const PITCH = 50;
const HALF = ((LINES - 1) * PITCH) / 2;
/** Nobody can go further from the middle than this. */
export const LIMIT = HALF + ROAD / 2 + 4;
export const BLOCKS = LINES - 1;
export const BLOCK = PITCH - ROAD;
const SIDEWALK = 3;

/** The middle of road number `i`, along either direction. */
export const line = (i: number) => i * PITCH - HALF;

export interface Solid { x0: number; x1: number; z0: number; z1: number; h: number; look: number }
export interface Tree { x: number; z: number; size: number }
export interface Spot { x: number; z: number; yaw: number }

interface Block { park: boolean; solids: Solid[]; trees: Tree[] }

function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const random = seeded(2016);
const between = (min: number, max: number) => min + random() * (max - min);

const MIDDLE = (BLOCKS - 1) / 2;
const PARKS = new Set(['2,2', '0,3', '4,1']);

function makeBlock(i: number, j: number): Block {
  const x = (line(i) + line(i + 1)) / 2;
  const z = (line(j) + line(j + 1)) / 2;
  const block: Block = { park: PARKS.has(`${i},${j}`), solids: [], trees: [] };
  const build = (dx: number, dz: number, width: number, depth: number, h: number) => {
    block.solids.push({
      x0: x + dx - width / 2, x1: x + dx + width / 2,
      z0: z + dz - depth / 2, z1: z + dz + depth / 2,
      h, look: Math.floor(random() * 1000),
    });
  };

  if (block.park) {
    if (i === MIDDLE && j === MIDDLE) build(0, 0, 5, 5, 1.2); // The fountain.
    for (let n = 0; n < 10; n++) {
      const angle = (n / 10) * Math.PI * 2 + 0.3;
      const far = between(12.5, 14.5);
      block.trees.push({ x: x + Math.cos(angle) * far, z: z + Math.sin(angle) * far, size: between(0.85, 1.3) });
    }
    return block;
  }

  // Taller toward the middle of town.
  const tall = 1.5 - Math.hypot(i - MIDDLE, j - MIDDLE) * 0.3;
  const style = Math.floor(random() * 4);
  if (style === 0) {
    for (const dx of [-8.5, 8.5]) for (const dz of [-8.5, 8.5]) build(dx, dz, 12, 12, between(8, 22) * tall);
  } else if (style === 1) {
    build(0, 0, 24, 24, between(14, 26) * tall);
  } else if (style === 2) {
    build(-9, 0, 11, 28, between(6, 16) * tall);
    build(9, 0, 11, 28, between(6, 16) * tall);
  } else {
    build(-8, -8, 13, 13, between(10, 26) * tall);
    build(9, -8, 11, 13, between(4, 7));
    build(0, 9, 28, 10, between(4, 9));
  }
  return block;
}

const blocks: Block[][] = Array.from({ length: BLOCKS }, (_, i) =>
  Array.from({ length: BLOCKS }, (_, j) => makeBlock(i, j)));

export const solids: Solid[] = blocks.flat().flatMap((b) => b.solids);
export const trees: Tree[] = blocks.flat().flatMap((b) => b.trees);
export const isPark = (i: number, j: number) => blocks[i]![j]!.park;

const EMPTY: Block = { park: false, solids: [], trees: [] };
/** The one block near a point. Blocks are far enough apart that others never matter. */
export function blockAt(x: number, z: number): Block {
  return blocks[Math.floor((x + HALF) / PITCH)]?.[Math.floor((z + HALF) / PITCH)] ?? EMPTY;
}

/** True if a building stands between two points at this height. */
export function isBlocked(x0: number, z0: number, x1: number, z1: number, y = 1, margin = 0): boolean {
  return hitDistance(x0, z0, x1, z1, y, margin) < 1;
}

/** How far along a line (0 to 1) it first touches a building. 1 means it never does. */
export function hitDistance(x0: number, z0: number, x1: number, z1: number, y: number, margin: number): number {
  let first = 1;
  for (const s of solids) {
    if (y >= s.h) continue;
    let from = 0;
    let to = 1;
    for (const [start, end, min, max] of [
      [x0, x1, s.x0 - margin, s.x1 + margin],
      [z0, z1, s.z0 - margin, s.z1 + margin],
    ] as const) {
      const step = end - start;
      if (Math.abs(step) < 1e-9) {
        if (start < min || start > max) to = -1;
        continue;
      }
      const a = (min - start) / step;
      const b = (max - start) / step;
      from = Math.max(from, Math.min(a, b));
      to = Math.min(to, Math.max(a, b));
    }
    if (from <= to) first = Math.min(first, from);
  }
  return first;
}

// --- Where things start ---

/** A ring around the fountain, facing out. */
export function spawnSpot(index: number, count: number): Spot {
  const angle = (index / count) * Math.PI * 2;
  return { x: Math.sin(angle) * 7, z: Math.cos(angle) * 7, yaw: angle };
}

/** A spot on the sidewalk around a block. `along` runs from -1 to 1. */
function sidewalk(i: number, j: number, side: number, along: number): Spot {
  const x = (line(i) + line(i + 1)) / 2;
  const z = (line(j) + line(j + 1)) / 2;
  const out = BLOCK / 2 - SIDEWALK / 2;
  const slide = along * (BLOCK / 2 - SIDEWALK);
  const yaw = (side * Math.PI) / 2;
  return {
    x: x + Math.sin(yaw) * out + Math.cos(yaw) * slide,
    z: z + Math.cos(yaw) * out - Math.sin(yaw) * slide,
    yaw: yaw + Math.PI / 2,
  };
}

/** Where motorcycles are parked: eight by the middle park, then one every few blocks. */
export const bikeSpots: Spot[] = [
  ...[0, 1, 2, 3].flatMap((side) => [-0.35, 0.35].map((along) => sidewalk(MIDDLE, MIDDLE, side, along))),
  sidewalk(0, 0, 1, 0), sidewalk(4, 0, 0, 0), sidewalk(0, 4, 2, 0),
  sidewalk(4, 4, 3, 0), sidewalk(1, 3, 0, 0), sidewalk(3, 1, 2, 0),
];

/** One coin on the sidewalk of every block, and more out in the road, where it's risky. */
export const coinSpots: { x: number; z: number }[] = [];
for (let i = 0; i < BLOCKS; i++) {
  for (let j = 0; j < BLOCKS; j++) {
    const { x, z } = sidewalk(i, j, Math.floor(random() * 4), between(-0.9, 0.9));
    coinSpots.push({ x, z });
    const middle = (line(i) + line(i + 1)) / 2 + between(-12, 12);
    if ((i + j) % 2 === 0) coinSpots.push({ x: middle, z: line(j + (j < MIDDLE ? 0 : 1)) });
    else coinSpots.push({ x: line(j + (j < MIDDLE ? 0 : 1)), z: middle });
  }
}
