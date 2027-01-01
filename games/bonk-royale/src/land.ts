import { groundAt, HALF } from './arena.ts';
import type { Arena } from './arena.ts';

/**
 * The ground of the City and the Suburbs as it's drawn: one sheet laid over the gentle rises (see
 * RISES in arena.ts), cut into squares along the edges of every road, sidewalk and lawn. Each square
 * is drawn once, as whatever is on top there. So there's nothing lying a hair above something else
 * to flicker or poke through, near or far, on any graphics card.
 *
 * world.ts draws it. It's on its own here so tests can check it without drawing anything.
 */

/** The squares are at most this big each way, so the sheet is never more than a centimeter or two off the ground people walk on. */
const SQUARE = 4;
/** The dashes down the middle of the roads lie this far above the sheet. */
export const PAINT_ABOVE = 0.03;
/** Dashes this long, one every so far, this far to each side of the middle. */
const DASH = 3;
const DASH_EVERY = 6;
const DASH_WIDE = 0.12;

export interface Land {
  /** The lines the sheet is cut along, in order, from edge to edge. */
  xs: number[];
  zs: number[];
  /** What's on top of each square: an index into the arena's strips, or -1 for the bare ground. By `i * (zs.length - 1) + k`. */
  on: Int16Array;
  /** How high the sheet is at each corner, by `i * zs.length + k`. */
  ys: Float64Array;
}

/** Which marking lies on which, lowest first. */
const ORDER = ['sand', 'path', 'lawn', 'road', 'sidewalk'] as const;

/** Every line in the list, with more between them wherever they're further apart than SQUARE. */
function cuts(lines: number[]): number[] {
  const sorted = [-HALF, HALF, ...lines.filter((n) => Math.abs(n) < HALF)].sort((a, b) => a - b).filter((n, i, all) => i === 0 || n - all[i - 1]! > 1e-6);
  return sorted.flatMap((from, i) => {
    const to = sorted[i + 1];
    if (to === undefined) return [from];
    const parts = Math.ceil((to - from) / SQUARE - 1e-9);
    return Array.from({ length: parts }, (_, n) => from + ((to - from) * n) / parts);
  });
}

const alongX = (s: { x0: number; x1: number; z0: number; z1: number }) => s.x1 - s.x0 > s.z1 - s.z0;

export function layLand(a: Arena): Land {
  // The middle of each road is a cut too, so the dashes lie along one.
  const roads = a.strips.filter((s) => s.look === 'road');
  const xs = cuts([...a.strips.flatMap((s) => [s.x0, s.x1]), ...roads.filter((s) => !alongX(s)).map((s) => (s.x0 + s.x1) / 2)]);
  const zs = cuts([...a.strips.flatMap((s) => [s.z0, s.z1]), ...roads.filter(alongX).map((s) => (s.z0 + s.z1) / 2)]);
  const ys = new Float64Array(xs.length * zs.length);
  xs.forEach((x, i) => zs.forEach((z, k) => {
    ys[i * zs.length + k] = groundAt(a, x, z);
  }));
  const on = new Int16Array((xs.length - 1) * (zs.length - 1)).fill(-1);
  for (let i = 0; i < xs.length - 1; i++) {
    for (let k = 0; k < zs.length - 1; k++) {
      const [x, z] = [(xs[i]! + xs[i + 1]!) / 2, (zs[k]! + zs[k + 1]!) / 2];
      let best = -1;
      a.strips.forEach((s, n) => {
        if (x < s.x0 || x > s.x1 || z < s.z0 || z > s.z1) return;
        if (best < 0 || ORDER.indexOf(s.look) > ORDER.indexOf(a.strips[best]!.look)) best = n;
      });
      on[i * (zs.length - 1) + k] = best;
    }
  }
  return { xs, zs, on, ys };
}

/** Which gap between the cuts a number is in. */
function gapAt(lines: number[], n: number): number {
  let [lo, hi] = [0, lines.length - 2];
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (lines[mid]! <= n) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** How high the sheet is at (x, z), as it's drawn: each square is two flat triangles, split from its (x1, z0) corner to its (x0, z1) corner. */
export function sheetAt(land: Land, x: number, z: number): number {
  const { xs, zs, ys } = land;
  const [i, k] = [gapAt(xs, x), gapAt(zs, z)];
  const u = (x - xs[i]!) / (xs[i + 1]! - xs[i]!);
  const v = (z - zs[k]!) / (zs[k + 1]! - zs[k]!);
  const at = (di: number, dk: number) => ys[(i + di) * zs.length + k + dk]!;
  return u + v <= 1
    ? at(0, 0) + u * (at(1, 0) - at(0, 0)) + v * (at(0, 1) - at(0, 0))
    : at(1, 1) + (1 - u) * (at(0, 1) - at(1, 1)) + (1 - v) * (at(1, 0) - at(1, 1));
}

/** The dashes down the middle of the roads, as four-cornered pieces lying just over the sheet, each bent where the sheet is. Corners go round counterclockwise from above. */
export function layDashes(a: Arena, land: Land): [number, number, number][][] {
  const pieces: [number, number, number][][] = [];
  for (const s of a.strips) {
    if (s.look !== 'road') continue;
    const long = alongX(s);
    const mid = long ? (s.z0 + s.z1) / 2 : (s.x0 + s.x1) / 2;
    const lines = long ? land.xs : land.zs;
    const corner = (along: number, across: number): [number, number, number] => {
      const [x, z] = long ? [along, across] : [across, along];
      return [x, sheetAt(land, x, z) + PAINT_ABOVE, z];
    };
    for (let from = -HALF; from < HALF; from += DASH_EVERY) {
      const ends = [from, ...lines.filter((n) => n > from + 1e-6 && n < from + DASH - 1e-6), from + DASH];
      for (let n = 0; n < ends.length - 1; n++) {
        const [p, q] = [ends[n]!, ends[n + 1]!];
        // Either side of the middle on its own, as the sheet bends along it.
        for (const [near, far] of [[mid - DASH_WIDE, mid], [mid, mid + DASH_WIDE]] as const) {
          pieces.push(long ? [corner(p, far), corner(q, far), corner(q, near), corner(p, near)]
            : [corner(near, q), corner(far, q), corner(far, p), corner(near, p)]);
        }
      }
    }
  }
  return pieces;
}
