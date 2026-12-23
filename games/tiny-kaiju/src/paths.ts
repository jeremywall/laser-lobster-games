import type { Building, Spot } from './town.ts';
import { groundAt, HALF_X, HALF_Z } from './town.ts';

/** How bots find their way round the buildings: a grid of spots to stand on, and the shortest way over it. */

const STEP = 0.5;
/** Bots keep this far from the edge of the table. */
const MARGIN = 0.4;
const COLS = Math.floor(((HALF_X - MARGIN) * 2) / STEP) + 1;
const ROWS = Math.floor(((HALF_Z - MARGIN) * 2) / STEP) + 1;
const [X0, Z0] = [-((COLS - 1) * STEP) / 2, -((ROWS - 1) * STEP) / 2];

const spotOf = (i: number): Spot => ({ x: X0 + (i % COLS) * STEP, z: Z0 + Math.floor(i / COLS) * STEP });

const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/** Where's clear. Worked out once each time the town changes shape, and shared by all the bots. */
export class Ground {
  private readonly clear = new Uint8Array(COLS * ROWS);
  private readonly town: readonly Building[];
  private standing = -1;

  constructor(town: readonly Building[]) {
    this.town = town;
  }

  /** For the same town as this one was made for. */
  isFor(town: readonly Building[]): boolean {
    return this.town === town;
  }

  private update(): void {
    const standing = this.town.filter((b) => b.floors.length > 0).length;
    if (standing === this.standing) return;
    this.standing = standing;
    for (let i = 0; i < this.clear.length; i++) {
      const { x, z } = spotOf(i);
      this.clear[i] = groundAt(this.town, x, z) > 0 ? 0 : 1;
    }
  }

  private nearest(at: Spot): number {
    const [column, row] = [Math.round((at.x - X0) / STEP), Math.round((at.z - Z0) / STEP)];
    let [best, bestFar] = [-1, Infinity];
    for (let r = Math.max(0, row - 3); r <= Math.min(ROWS - 1, row + 3); r++) {
      for (let c = Math.max(0, column - 3); c <= Math.min(COLS - 1, column + 3); c++) {
        const i = r * COLS + c;
        const far = Math.hypot(X0 + c * STEP - at.x, Z0 + r * STEP - at.z);
        if (this.clear[i] && far < bestFar) [best, bestFar] = [i, far];
      }
    }
    return best;
  }

  /** How far it is to everywhere, from here. */
  from(at: Spot): Way {
    this.update();
    const far = new Float32Array(COLS * ROWS).fill(Infinity);
    const back = new Int32Array(COLS * ROWS).fill(-1);
    const start = this.nearest(at);
    if (start >= 0) {
      far[start] = 0;
      const queue = [start];
      for (let n = 0; n < queue.length; n++) {
        const i = queue[n]!;
        const [c, r] = [i % COLS, Math.floor(i / COLS)];
        for (const [dc, dr] of AROUND) {
          const [nc, nr] = [c + dc, r + dr];
          if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
          const next = nr * COLS + nc;
          // No cutting corners.
          if (!this.clear[next] || (dc !== 0 && dr !== 0 && (!this.clear[r * COLS + nc] || !this.clear[nr * COLS + c]))) continue;
          const total = far[i]! + (dc !== 0 && dr !== 0 ? Math.SQRT2 : 1) * STEP;
          if (total >= far[next]! - 1e-4) continue;
          far[next] = total;
          back[next] = i;
          queue.push(next);
        }
      }
    }
    return new Way(at, far, back, (a, b) => this.isClear(a, b));
  }

  /** Whether you can walk straight from one to the other. */
  private isClear(a: Spot, b: Spot): boolean {
    const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.2);
    for (let i = 1; i <= steps; i++) if (groundAt(this.town, a.x + ((b.x - a.x) * i) / steps, a.z + ((b.z - a.z) * i) / steps) > 0) return false;
    return true;
  }
}

export class Way {
  private readonly start: Spot;
  private readonly far: Float32Array;
  private readonly back: Int32Array;
  private readonly isClear: (a: Spot, b: Spot) => boolean;

  constructor(start: Spot, far: Float32Array, back: Int32Array, isClear: (a: Spot, b: Spot) => boolean) {
    this.start = start;
    this.far = far;
    this.back = back;
    this.isClear = isClear;
  }

  /** The closest clear spot to walk to that's within `reach` of a box (or of a point, with no size). Null if there's no way there. */
  to(goal: Spot & { w?: number; d?: number }, reach: number): { at: Spot; far: number; i: number } | null {
    const [w, d] = [(goal.w ?? 0) / 2, (goal.d ?? 0) / 2];
    let best = null as { at: Spot; far: number; i: number } | null;
    const [c0, c1] = [Math.ceil((goal.x - w - reach - X0) / STEP), Math.floor((goal.x + w + reach - X0) / STEP)];
    const [r0, r1] = [Math.ceil((goal.z - d - reach - Z0) / STEP), Math.floor((goal.z + d + reach - Z0) / STEP)];
    for (let r = Math.max(0, r0); r <= Math.min(ROWS - 1, r1); r++) {
      for (let c = Math.max(0, c0); c <= Math.min(COLS - 1, c1); c++) {
        const i = r * COLS + c;
        const at = spotOf(i);
        const gap = Math.hypot(Math.max(0, Math.abs(at.x - goal.x) - w), Math.max(0, Math.abs(at.z - goal.z) - d));
        if (gap <= reach && this.far[i]! < (best?.far ?? Infinity)) best = { at, far: this.far[i]!, i };
      }
    }
    return best;
  }

  /** Where to head first to get to one of those: the furthest bit of the way that's straight ahead. */
  first(i: number): Spot {
    const way: number[] = [];
    for (let at = i; at >= 0; at = this.back[at]!) way.unshift(at);
    let next = spotOf(way[0] ?? i);
    for (const step of way.slice(1, 9)) {
      const spot = spotOf(step);
      if (!this.isClear(this.start, spot)) break;
      next = spot;
    }
    return next;
  }
}
