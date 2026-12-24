import { clamp, distance, EDGE_X, EDGE_Z, pushOut } from './room.ts';
import type { Box, Room, Spot } from './room.ts';

/** Finding the way round the furniture, for the bots and the gorilla. Copied from Shadow Tag's bots, for any size of walker. */

/** How far round a corner to walk, beyond the walker's own radius. */
const CORNER = 0.12;
/** A walker sliding along a side isn't "in the way", so what blocks them is this much slimmer. */
const SLIM = 0.05;

/** The next spot to walk to on the way there: the spot itself, or the best corner of whatever's in the way. */
export function wayRound(from: Spot, goal: Spot, room: Room, radius: number): Spot {
  const to = { ...goal };
  pushOut(to, room, radius);
  squareOff(to, room, radius);
  const gap = radius - SLIM;
  // With two in the way, the nearest first.
  const inTheWay = room.solids.filter((b) => crosses(from, to, b, gap));
  if (inTheWay.length === 0) return to;
  const block = inTheWay.reduce((best, b) => (entry(from, to, b, gap) < entry(from, to, best, gap) ? b : best));
  const out = radius + CORNER;
  /** A corner a hair too near the wall is fine from right against it. */
  const inside = (n: number, edge: number) => (Math.abs(n) <= edge + CORNER ? clamp(n, -edge, edge) : NaN);
  const corners = [block.x0 - out, block.x1 + out]
    .flatMap((x) => [block.z0 - out, block.z1 + out].map((z) => ({ x: inside(x, EDGE_X - radius), z: inside(z, EDGE_Z - radius) })))
    .filter((c) => !Number.isNaN(c.x + c.z));
  /** How far it is from a corner, going past one more if need be. */
  const onward = (c: Spot) => (crosses(c, to, block, gap)
    ? Math.min(...corners.filter((d) => d !== c && !crosses(c, d, block, gap)).map((d) => distance(c, d) + distance(d, to)))
    : distance(c, to));
  // Not the one they've just got to, or they'd stay there.
  const ways = corners.filter((c) => distance(from, c) > 0.05 && !crosses(from, c, block, gap)).map((c) => ({ c, long: distance(from, c) + onward(c) }));
  return ways.sort((a, b) => a.long - b.long)[0]?.c ?? to;
}

/** Being pushed out leaves a goal just off a corner in the corner of the square the sums below use. This moves it to a side. */
function squareOff(to: Spot, { solids }: Room, radius: number): void {
  for (const b of solids) {
    const [left, right, back, front] = [to.x - b.x0 + radius, b.x1 + radius - to.x, to.z - b.z0 + radius, b.z1 + radius - to.z];
    if (Math.min(left, right, back, front) <= 0) continue;
    const ways: Spot[] = [{ x: to.x - left, z: to.z }, { x: to.x + right, z: to.z }, { x: to.x, z: to.z - back }, { x: to.x, z: to.z + front }];
    const inRoom = ways.filter((w) => Math.abs(w.x) <= EDGE_X - radius && Math.abs(w.z) <= EDGE_Z - radius);
    if (inRoom.length > 0) Object.assign(to, inRoom.reduce((best, w) => (distance(w, to) < distance(best, to) ? w : best)));
  }
}

const crosses = (a: Spot, b: Spot, block: Box, gap: number) => entry(a, b, block, gap) < Infinity;

/** How far along the line between two spots, from 0 to 1, it first gets this close to a block. Infinity if it never does. */
function entry(a: Spot, b: Spot, block: Box, gap: number): number {
  let start = 0;
  let end = 1;
  for (const [from, to, low, high] of [
    [a.x, b.x, block.x0 - gap, block.x1 + gap], [a.z, b.z, block.z0 - gap, block.z1 + gap],
  ] as const) {
    if (Math.abs(to - from) < 1e-9) {
      if (from <= low || from >= high) return Infinity;
      continue;
    }
    const [t0, t1] = [(low - from) / (to - from), (high - from) / (to - from)];
    start = Math.max(start, Math.min(t0, t1));
    end = Math.min(end, Math.max(t0, t1));
  }
  return start < end ? start : Infinity;
}
