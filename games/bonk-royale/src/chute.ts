/** The parachute's shape, shared by the drawing code of both Bonk Royale games so their cords match. */

export const CANOPY_RADIUS = 2.2;
/** How far round the sphere the canopy goes (from the top), in radians. */
export const CANOPY_REACH = Math.PI / 2.4;
export const CANOPY_SQUASH = 0.55;
export const CANOPY_HEIGHT = 4.4;
/** Where the cords meet the player: shoulder height, and a little out from the middle. */
export const HARNESS_HEIGHT = 1.4;
export const HARNESS_OUT = 0.3;
export const CORDS = 4;

export type Point = { x: number; y: number; z: number };
export type Cord = {
  /** The middle of the cord. */
  mid: Point;
  length: number;
  /** The turn from a cylinder standing along y, as a quaternion. */
  turn: { x: number; y: number; z: number; w: number };
};

/** A point on the canopy's rim, `a` radians round it. */
export function rimPoint(a: number): Point {
  const out = CANOPY_RADIUS * Math.sin(CANOPY_REACH);
  return {
    x: Math.cos(a) * out,
    y: CANOPY_HEIGHT + CANOPY_RADIUS * Math.cos(CANOPY_REACH) * CANOPY_SQUASH,
    z: Math.sin(a) * out,
  };
}

/** A point on the player's harness, `a` radians round them. */
export function harnessPoint(a: number): Point {
  return { x: Math.cos(a) * HARNESS_OUT, y: HARNESS_HEIGHT, z: Math.sin(a) * HARNESS_OUT };
}

/** Where to put a thin cylinder (standing along y) so it runs from one point to another. */
export function cordBetween(from: Point, to: Point): Cord {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const length = Math.hypot(dx, dy, dz);
  const ux = dx / length;
  const uy = dy / length;
  const uz = dz / length;
  // The turn from (0, 1, 0) to the cord's direction. The cords never point straight down.
  const w = 1 + uy;
  const n = Math.hypot(uz, ux, w);
  return {
    mid: { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, z: (from.z + to.z) / 2 },
    length,
    turn: { x: uz / n, y: 0, z: -ux / n, w: w / n },
  };
}

/** The parachute's cords, each from the canopy's rim to the player's harness. */
export function chuteCords(): Cord[] {
  const cords: Cord[] = [];
  for (let i = 0; i < CORDS; i++) {
    const a = Math.PI / 4 + (i * Math.PI * 2) / CORDS;
    cords.push(cordBetween(harnessPoint(a), rimPoint(a)));
  }
  return cords;
}
