import { COURSES } from './courses.ts';
import { fromSlab, inPond } from './history.ts';
import type { Ground } from './history.ts';
import { CELL, CUT_HALF, HALF_WIDTH, MOWER_RADIUS } from './tuning.ts';

/**
 * The lawn: a grid of squares over the whole map, big enough for any of the tracks. The server decides who cut each square first,
 * and sends browsers only the new ones, in order.
 */

let x0 = Infinity;
let x1 = -Infinity;
let z0 = Infinity;
let z1 = -Infinity;
for (const { track } of COURSES) {
  for (let i = 0; i < track.points; i++) {
    const c = track.center(i * track.step);
    x0 = Math.min(x0, c.x);
    x1 = Math.max(x1, c.x);
    z0 = Math.min(z0, c.z);
    z1 = Math.max(z1, c.z);
  }
}
/** The corner of the grid, and how many squares across and down it is. */
export const GRID_X = Math.floor(x0 - HALF_WIDTH - CELL * 2);
export const GRID_Z = Math.floor(z0 - HALF_WIDTH - CELL * 2);
export const COLS = Math.ceil((x1 + HALF_WIDTH + CELL * 2 - GRID_X) / CELL);
export const ROWS = Math.ceil((z1 + HALF_WIDTH + CELL * 2 - GRID_Z) / CELL);
export const CELLS = COLS * ROWS;

export const cellX = (cell: number) => GRID_X + ((cell % COLS) + 0.5) * CELL;
export const cellZ = (cell: number) => GRID_Z + (Math.floor(cell / COLS) + 0.5) * CELL;
export function cellAt(x: number, z: number): number {
  const col = Math.floor((x - GRID_X) / CELL);
  const row = Math.floor((z - GRID_Z) / CELL);
  return col < 0 || row < 0 || col >= COLS || row >= ROWS ? -1 : row * COLS + col;
}

/** Every square whose middle is within `reach` of the line from a to b. */
export function* cellsNear(ax: number, az: number, bx: number, bz: number, reach: number): Generator<number> {
  const dx = bx - ax;
  const dz = bz - az;
  const square = dx * dx + dz * dz;
  const left = Math.max(0, Math.floor((Math.min(ax, bx) - reach - GRID_X) / CELL));
  const right = Math.min(COLS - 1, Math.floor((Math.max(ax, bx) + reach - GRID_X) / CELL));
  const top = Math.max(0, Math.floor((Math.min(az, bz) - reach - GRID_Z) / CELL));
  const bottom = Math.min(ROWS - 1, Math.floor((Math.max(az, bz) + reach - GRID_Z) / CELL));
  for (let row = top; row <= bottom; row++) {
    for (let col = left; col <= right; col++) {
      const x = GRID_X + (col + 0.5) * CELL;
      const z = GRID_Z + (row + 0.5) * CELL;
      const t = square === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / square));
      if (Math.hypot(x - ax - dx * t, z - az - dz * t) <= reach) yield row * COLS + col;
    }
  }
}

/** For each track, every square of the loop (1) and of the shortcut (2), before there's anything on them. */
const plain = COURSES.map(({ track }) => {
  const mask = new Uint8Array(CELLS);
  for (let i = 0; i < track.points; i++) {
    const s = i * track.step;
    const c = track.center(s);
    for (const cell of cellsNear(c.x, c.z, c.x, c.z, HALF_WIDTH + track.step)) {
      if (mask[cell]) continue;
      if (Math.abs(track.locate(cellX(cell), cellZ(cell), s).side) <= HALF_WIDTH) mask[cell] = 1;
    }
  }
  for (let d = 0; d < track.cutLength; d += track.step) {
    const p = track.cutPoint(d);
    for (const cell of cellsNear(p.x, p.z, p.x, p.z, CUT_HALF + track.step)) {
      if (!mask[cell] && track.inCut(cellX(cell), cellZ(cell))) mask[cell] = 2;
    }
  }
  return mask;
});

const masks = new Map<string, Uint8Array>();

/** Which squares are grass that can be cut, 1 or 0: not the pond, the walls, the boost strips or a blocked shortcut. */
export function lawnMask(ground: Ground): Uint8Array {
  let mask = masks.get(ground.key);
  if (mask) return mask;
  mask = new Uint8Array(CELLS);
  for (let cell = 0; cell < CELLS; cell++) {
    const kind = plain[ground.course.number]![cell]!;
    if (kind === 0 || (kind === 2 && !ground.open)) continue;
    const x = cellX(cell);
    const z = cellZ(cell);
    if (inPond(ground.course, x, z, -0.5)) continue;
    if (ground.walls.some((w) => fromSlab(w, x, z) < MOWER_RADIUS * 0.4)) continue;
    if (ground.strips.some((w) => fromSlab(w, x, z) === 0)) continue;
    mask[cell] = 1;
  }
  masks.set(ground.key, mask);
  return mask;
}

/** One age's lawn, and who cut what. Players are numbered from 0. */
export class Lawn {
  /** 0 for grass, or 1 more than the number of the player who cut it. */
  readonly cutBy = new Uint8Array(CELLS);
  /** Every square cut so far, in order. */
  readonly log: number[] = [];
  private mask: Uint8Array;

  constructor(ground: Ground) {
    this.mask = lawnMask(ground);
  }

  /** Cuts the grass along a line. Returns how many squares nobody had cut before. */
  mow(player: number, ax: number, az: number, bx: number, bz: number, reach: number): number {
    let fresh = 0;
    for (const cell of cellsNear(ax, az, bx, bz, reach)) {
      if (!this.mask[cell] || this.cutBy[cell]) continue;
      this.cutBy[cell] = player + 1;
      this.log.push(cell);
      fresh++;
    }
    return fresh;
  }

  /** The squares cut since the log was `from` long, packed small: see `packCuts`. */
  since(from: number): Cuts {
    return packCuts(this.log.slice(from), (cell) => this.cutBy[cell]! - 1);
  }
}

/** [player's number, squares], with each square as three characters. */
export type Cuts = [number, string][];

const DIGITS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
const VALUE = new Map([...DIGITS].map((d, i) => [d, i]));

export function packCuts(cells: readonly number[], owner: (cell: number) => number): Cuts {
  const packs = new Map<number, string[]>();
  for (const cell of cells) {
    const by = owner(cell);
    let pack = packs.get(by);
    if (!pack) packs.set(by, pack = []);
    pack.push(DIGITS[cell >> 12]! + DIGITS[(cell >> 6) & 63]! + DIGITS[cell & 63]!);
  }
  return [...packs].map(([by, pack]) => [by, pack.join('')]);
}

export function unpackCuts(cuts: Cuts, each: (player: number, cell: number) => void): number {
  let count = 0;
  for (const [player, pack] of cuts) {
    for (let i = 0; i + 2 < pack.length; i += 3) {
      each(player, (VALUE.get(pack[i]!)! << 12) | (VALUE.get(pack[i + 1]!)! << 6) | VALUE.get(pack[i + 2]!)!);
      count++;
    }
  }
  return count;
}
