/** Boxes and spots, and putting an area down somewhere in the building: turned a quarter turn at a time, and sometimes the other way round. */

export interface Box { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }
export const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Box => ({ x0, x1, y0, y1, z0, z1 });
export interface Spot { x: number; z: number }
export const at = (x: number, z: number): Spot => ({ x, z });

export const inside = (b: Box, x: number, y: number, z: number, room = 0) =>
  x > b.x0 + room && x < b.x1 - room && y > b.y0 + room && y < b.y1 - room && z > b.z0 + room && z < b.z1 - room;

/** Whether two boxes share any floor, with this much room between them. */
export const overlap = (a: Box, b: Box, room = 0) => a.x0 < b.x1 + room && a.x1 > b.x0 - room && a.z0 < b.z1 + room && a.z1 > b.z0 - room;

/** Somewhere to stand, and which way to face: 0 is +z, 1 is +x, 2 is -z and 3 is -x. */
export interface Frame extends Spot { turn: number }
export const QUARTER = Math.PI / 2;
/** Exact, so walls stay perfectly straight however they're turned. */
export const wayOf = (turn: number): Spot => [at(0, 1), at(1, 0), at(0, -1), at(-1, 0)][((turn % 4) + 4) % 4]!;
export const ahead = (f: Frame, far: number, across = 0): Frame => {
  const [on, side] = [wayOf(f.turn), wayOf(f.turn + 1)];
  return { x: f.x + on.x * far + side.x * across, z: f.z + on.z * far + side.z * across, turn: f.turn };
};
/** How far ahead of a frame somewhere is, and how far to its side. */
export const seenFrom = (f: Frame, p: Spot) => {
  const [on, side, dx, dz] = [wayOf(f.turn), wayOf(f.turn + 1), p.x - f.x, p.z - f.z];
  return { far: dx * on.x + dz * on.z, across: dx * side.x + dz * side.z };
};

/** Takes places in an area's own plan to where they are in the building. */
export class Place {
  readonly from: Frame;
  readonly to: Frame;
  /** Whether it's been swapped left to right. */
  readonly flip: boolean;
  constructor(from: Frame, to: Frame, flip = false) {
    this.from = from;
    this.to = to;
    this.flip = flip;
  }
  spot(p: Spot): Spot {
    const { far, across } = seenFrom(this.from, p);
    const { x, z } = ahead(this.to, far, this.flip ? -across : across);
    return { x, z };
  }
  /** For a direction rather than a place. */
  yaw(yaw: number): number {
    const by = yaw - this.from.turn * QUARTER;
    return this.to.turn * QUARTER + (this.flip ? -by : by);
  }
  way(x: number, z: number): Spot {
    const [a, b] = [this.spot(at(x, z)), this.spot(at(0, 0))];
    return at(a.x - b.x, a.z - b.z);
  }
  box<T extends Box>(b: T): T {
    const [p, q] = [this.spot(at(b.x0, b.z0)), this.spot(at(b.x1, b.z1))];
    return { ...b, x0: Math.min(p.x, q.x), x1: Math.max(p.x, q.x), z0: Math.min(p.z, q.z), z1: Math.max(p.z, q.z) };
  }
  frame(f: Frame): Frame {
    const turns = f.turn - this.from.turn;
    return { ...this.spot(f), turn: (((this.to.turn + (this.flip ? -turns : turns)) % 4) + 4) % 4 };
  }
}
export const HERE = new Place({ x: 0, z: 0, turn: 0 }, { x: 0, z: 0, turn: 0 });
