import { COURSES } from './courses.ts';
import type { Course } from './courses.ts';
import { fromSlab, inPond } from './history.ts';
import type { Ground } from './history.ts';
import { CELL, CUT_HALF, HALF_WIDTH, MOWER_RADIUS, PART_SQUARES } from './tuning.ts';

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
export function cellsNear(ax: number, az: number, bx: number, bz: number, reach: number): number[] {
  const cells: number[] = [];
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
      if ((x - ax - dx * t) ** 2 + (z - az - dz * t) ** 2 <= reach * reach) cells.push(row * COLS + col);
    }
  }
  return cells;
}

interface Plain { loop: number[]; cut: number[] }
const plains = new Map<Course, Plain>();

/** Every square of a track's loop and of its shortcut, before there's anything on them. Worked out the first time it's raced on. */
function plainLawn(course: Course): Plain {
  let plain = plains.get(course);
  if (plain) return plain;
  const { track } = course;
  const seen = new Uint8Array(CELLS);
  plain = { loop: [], cut: [] };
  for (let i = 0; i < track.points; i++) {
    const s = i * track.step;
    const c = track.center(s);
    for (const cell of cellsNear(c.x, c.z, c.x, c.z, HALF_WIDTH + track.step)) {
      if (seen[cell] || Math.abs(track.locate(cellX(cell), cellZ(cell), s).side) > HALF_WIDTH) continue;
      seen[cell] = 1;
      plain.loop.push(cell);
    }
  }
  for (let d = 0; d < track.cutLength; d += track.step) {
    const p = track.cutPoint(d);
    for (const cell of cellsNear(p.x, p.z, p.x, p.z, CUT_HALF + track.step)) {
      if (seen[cell] || !track.inCut(cellX(cell), cellZ(cell))) continue;
      seen[cell] = 1;
      plain.cut.push(cell);
    }
  }
  plains.set(course, plain);
  return plain;
}

const masks = new Map<string, Uint8Array>();

/** Which squares are grass that can be cut, 1 or 0: not the ponds, the walls, the boost strips or a blocked shortcut. */
export function lawnMask(ground: Ground): Uint8Array {
  let mask = masks.get(ground.key);
  if (mask) return mask;
  mask = new Uint8Array(CELLS);
  const { loop, cut } = plainLawn(ground.course);
  for (const cell of loop) mask[cell] = 1;
  if (ground.open) for (const cell of cut) mask[cell] = 1;
  // Then take out what isn't, looking only at the squares round each thing.
  const clear = (x: number, z: number, reach: number, there: (x: number, z: number) => boolean) => {
    for (const cell of cellsNear(x, z, x, z, reach)) if (mask![cell] && there(cellX(cell), cellZ(cell))) mask![cell] = 0;
  };
  for (const pond of ground.course.ponds) clear(pond.x, pond.z, pond.r + 1, (x, z) => inPond(ground.course, x, z, -0.5));
  for (const w of ground.walls) clear(w.x, w.z, Math.hypot(w.long, w.wide) + MOWER_RADIUS, (x, z) => fromSlab(w, x, z) < MOWER_RADIUS * 0.4);
  for (const w of ground.strips) clear(w.x, w.z, Math.hypot(w.long, w.wide), (x, z) => fromSlab(w, x, z) === 0);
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

  /**
   * The squares cut since the log was `from` long, packed small (see `packCuts`), and how long the
   * log was after the last of them. There are never more than PART_SQUARES, so someone who needs
   * the whole lawn gets it over a few states.
   */
  since(from: number): { rev: number; cuts: Cuts } {
    const part = this.log.slice(from, from + PART_SQUARES);
    return { rev: from + part.length, cuts: packCuts(part, (cell) => this.cutBy[cell]! - 1) };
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
