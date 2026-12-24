import { angleTo, BACK, RADIUS, ROAD, WIDE } from './hotel.ts';
import type { Floor } from './hotel.ts';

/** Finding a way round the hotel on foot, for the bots (and the tests). */

const CELL = 0.5;
const COLS = Math.round((WIDE * 2) / CELL);
const ROWS = Math.round((BACK - ROAD) / CELL);
const spot = (i: number) => ({ x: -WIDE + ((i % COLS) + 0.5) * CELL, z: ROAD + (Math.floor(i / COLS) + 0.5) * CELL });
const cellOf = (x: number, z: number) =>
  Math.min(ROWS - 1, Math.max(0, Math.floor((z - ROAD) / CELL))) * COLS + Math.min(COLS - 1, Math.max(0, Math.floor((x + WIDE) / CELL)));
/**
 * Whether someone can stand in the middle of each cell without being pushed out of something. Every
 * nook counts as taken, so the way round never depends on what's standing where.
 */
const maps = new Map<Floor, boolean[]>();
function openOn(floor: Floor): boolean[] {
  let open = maps.get(floor);
  if (!open) {
    const nooks = floor.nooks.map((_, nook) => ({ nook, kind: 'lamp' as const }));
    open = Array.from({ length: COLS * ROWS }, (_, i) => {
      const at = spot(i);
      const b = { ...at };
      floor.pushOut(b, RADIUS, nooks);
      return Math.hypot(b.x - at.x, b.z - at.z) < 0.05;
    });
    maps.set(floor, open);
  }
  return open;
}

/**
 * Steps from every cell to a spot (or anywhere within `reach` of it on the same side of any wall), or
 * Infinity if it can't be walked to.
 */
export function stepsTo(floor: Floor, x: number, z: number, reach = 0.8): Float64Array {
  const open = openOn(floor);
  const steps = new Float64Array(COLS * ROWS).fill(Infinity);
  const close = open.flatMap((free, i) => (free && Math.hypot(spot(i).x - x, spot(i).z - z) <= reach ? [i] : []));
  const sameSide = close.filter((i) => !floor.wallBetween(spot(i).x, spot(i).z, x, z));
  // A ghost drifting through a wall can be reached from either side.
  let edge = sameSide.length > 0 ? sameSide : close;
  for (const i of edge) steps[i] = 0;
  while (edge.length > 0) {
    const next: number[] = [];
    for (const i of edge) {
      const col = i % COLS;
      for (const j of [col > 0 ? i - 1 : -1, col < COLS - 1 ? i + 1 : -1, i - COLS, i + COLS]) {
        if (j < 0 || j >= open.length || !open[j] || steps[j]! <= steps[i]! + 1) continue;
        steps[j] = steps[i]! + 1;
        next.push(j);
      }
    }
    edge = next;
  }
  return steps;
}
export const walkSteps = (from: { x: number; z: number }, steps: Float64Array) => steps[cellOf(from.x, from.z)]!;

/** Remembers the way to one place at a time, so it's only worked out again when that place moves. */
export class Way {
  private key = '';
  private floor: Floor | null = null;
  private steps: Float64Array = new Float64Array(0);

  /** Which way to walk from here toward somewhere, as an angle. */
  toward(floor: Floor, from: { x: number; z: number; yaw: number }, to: { x: number; z: number }): number {
    if (Math.hypot(to.x - from.x, to.z - from.z) < 2.4 && !floor.wallBetween(from.x, from.z, to.x, to.z)) {
      return Math.atan2(to.x - from.x, to.z - from.z);
    }
    const key = `${Math.round(to.x)},${Math.round(to.z)}`;
    if (this.key !== key || this.floor !== floor) [this.key, this.floor, this.steps] = [key, floor, stepsTo(floor, to.x, to.z, 2)];
    let best = Infinity;
    let way = Math.atan2(to.x - from.x, to.z - from.z);
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      const step = { x: from.x + Math.sin(angle) * 0.8, z: from.z + Math.cos(angle) * 0.8 };
      const left = walkSteps(step, this.steps) + Math.abs(angleTo(from.yaw, angle)) * 0.1;
      if (left < best) [best, way] = [left, angle];
    }
    return way;
  }
}
