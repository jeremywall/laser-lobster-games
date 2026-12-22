import { clamp } from './places.ts';
import type { Block, Place, Spot, Tree } from './places.ts';
import { FOOT_REACH, LONGEST, PLAYER_HEIGHT, SHADOW_RADIUS, SHORTEST, STRETCH_LONG, STRETCH_WIDE } from './tuning.ts';

/**
 * The sun, and the shadows it makes. The server decides stomps with these shapes and the browser
 * draws the very same ones, so what you see is what counts.
 */

export interface Sun {
  /** Which way shadows point across the ground (length 1). */
  dx: number;
  dz: number;
  /** How far a shadow reaches for each meter of height. */
  stretch: number;
}

/**
 * Where the sun is, `day` of the way from sunrise (0) to sunset (1). It rises on the left, so shadows
 * point right, passes over the far side at noon, so they point toward the camera, and sets
 * on the right.
 */
export function sunAt(day: number): Sun {
  const turn = clamp(day, 0, 1) * Math.PI;
  const side = Math.cos(turn);
  return { dx: side, dz: Math.sin(turn), stretch: SHORTEST + (LONGEST - SHORTEST) * side * side };
}

/** A line with round ends, `r` to each side: a player's shadow, or part of a tree's. */
export interface Capsule { x0: number; z0: number; x1: number; z1: number; r: number }
/** A shape with straight sides and no dents, its corners in order. */
export interface Polygon { corners: Spot[] }
export type Shape = Capsule | Polygon;

/**
 * A player's shadow, from their feet to the shadow of the top of their head. `grown` is how far a rival's
 * Stretch has grown it, from 0 to 1.
 */
export function playerShadow(at: Spot, sun: Sun, grown = 0): Capsule {
  const r = SHADOW_RADIUS * (1 + (STRETCH_WIDE - 1) * grown);
  const long = PLAYER_HEIGHT * sun.stretch * (1 + (STRETCH_LONG - 1) * grown) - r;
  return { x0: at.x, z0: at.z, x1: at.x + sun.dx * long, z1: at.z + sun.dz * long, r };
}

/** Everything's shade in a place: the trees' and parasols', then the buildings'. */
export function shadeAt(sun: Sun, { trees, blocks }: Place): Shape[] {
  return [...trees.flatMap((t) => treeShade(t, sun)), ...blocks.map((b) => blockShade(b, sun))];
}

function treeShade(t: Tree, { dx, dz, stretch }: Sun): Capsule[] {
  const reach = (height: number): Spot => ({ x: t.x + dx * stretch * height, z: t.z + dz * stretch * height });
  const low = reach(t.low);
  const high = reach(t.high);
  return [
    { x0: t.x, z0: t.z, x1: low.x, z1: low.z, r: t.trunk },
    { x0: low.x, z0: low.z, x1: high.x, z1: high.z, r: t.leaves },
  ];
}

function blockShade(b: Block, { dx, dz, stretch }: Sun): Polygon {
  const points: Spot[] = [];
  for (const x of [b.x0, b.x1]) {
    for (const z of [b.z0, b.z1]) {
      points.push({ x, z }, { x: x + dx * stretch * b.height, z: z + dz * stretch * b.height });
    }
    if (b.ridge) points.push({ x: x + dx * stretch * b.ridge, z: (b.z0 + b.z1) / 2 + dz * stretch * b.ridge });
  }
  if (b.peak) points.push({ x: (b.x0 + b.x1) / 2 + dx * stretch * b.peak, z: (b.z0 + b.z1) / 2 + dz * stretch * b.peak });
  return { corners: wrapRound(points) };
}

/** The outline round some points, as if a rubber band were let go round them. */
function wrapRound(points: Spot[]): Spot[] {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.z - b.z);
  const half = (list: Spot[]) => {
    const line: Spot[] = [];
    for (const p of list) {
      while (line.length > 1 && cross(line[line.length - 2]!, line[line.length - 1]!, p) <= 1e-9) line.pop();
      line.push(p);
    }
    return line.slice(0, -1);
  };
  return [...half(sorted), ...half(sorted.reverse())];
}
const cross = (a: Spot, b: Spot, c: Spot) => (b.x - a.x) * (c.z - a.z) - (b.z - a.z) * (c.x - a.x);

/** The spot along the middle of a capsule that's nearest to another spot. */
export function nearestOn(c: Capsule, { x, z }: Spot): Spot {
  const dx = c.x1 - c.x0;
  const dz = c.z1 - c.z0;
  const long = dx * dx + dz * dz;
  const t = long > 0 ? clamp(((x - c.x0) * dx + (z - c.z0) * dz) / long, 0, 1) : 0;
  return { x: c.x0 + dx * t, z: c.z0 + dz * t };
}

/** How far a spot is from a capsule's edge. Inside, it's less than 0. */
export function gapTo(c: Capsule, at: Spot): number {
  const near = nearestOn(c, at);
  return Math.hypot(at.x - near.x, at.z - near.z) - c.r;
}

/** Whether a spot is within `extra` of a capsule. */
export const inCapsule = (c: Capsule, x: number, z: number, extra = 0) => gapTo(c, { x, z }) <= extra;

function inShape(shape: Shape, x: number, z: number): boolean {
  if (!('corners' in shape)) return inCapsule(shape, x, z);
  const { corners } = shape;
  return corners.every((a, i) => cross(a, corners[(i + 1) % corners.length]!, { x, z }) >= 0);
}

/** Whether someone standing here is in the shade. It goes by the middle of where they stand. */
export const inShade = (shade: readonly Shape[], at: Spot) => shade.some((s) => inShape(s, at.x, at.z));

/** Whether a stomp landing at `foot` lands on this shadow. */
export const landsOn = (shadow: Capsule, foot: Spot) => inCapsule(shadow, foot.x, foot.z, FOOT_REACH);

/** How many points a rounded end is drawn with. */
const ROUNDNESS = 10;
/** How many points `outline` gives for a capsule. */
export const CAPSULE_POINTS = (ROUNDNESS + 1) * 2;

/** The edge of a shape as points in order, for drawing. `grow` makes a capsule fatter all round. */
export function outline(shape: Shape, grow = 0): Spot[] {
  if ('corners' in shape) return shape.corners;
  const { x0, z0, x1, z1 } = shape;
  const r = shape.r + grow;
  const way = Math.atan2(z1 - z0, x1 - x0);
  const points: Spot[] = [];
  for (const [x, z, from] of [[x1, z1, way - Math.PI / 2], [x0, z0, way + Math.PI / 2]] as const) {
    for (let i = 0; i <= ROUNDNESS; i++) {
      const a = from + (Math.PI * i) / ROUNDNESS;
      points.push({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r });
    }
  }
  return points;
}
