/**
 * What a game tells the engine about its world. The server and the browser both read it, so it's
 * plain numbers with no drawing. What a game draws is in look.ts.
 */
export interface World {
  /** How far from the middle the edge is. Planes start turning back `EDGE.band` before it. */
  radius: number;
  /** How high a plane can climb. It starts leveling out `CEILING.band` below it. */
  ceiling: number;
  /**
   * How high the ground (or the water) is here. Keep hills gentler than about 58 degrees, so planes
   * skim over them instead of into them.
   */
  groundAt(x: number, z: number): number;
  /** Everything to fly round that isn't ground. */
  obstacles: readonly Obstacle[];
  /** How far from the middle, and how high, planes start. They're spread round in a ring, facing the middle. */
  start: { out: number; high: number };
}

/** A solid thing with round ends: everything within `r` of the line from `a` to `b`. With both the same it's a ball. */
export interface Obstacle {
  a: readonly [x: number, y: number, z: number];
  b: readonly [x: number, y: number, z: number];
  r: number;
}

export type Spot = readonly [x: number, y: number, z: number];

export interface Touch {
  /** How far in it is. */
  deep: number;
  /** The way out. */
  nx: number;
  ny: number;
  nz: number;
}

/** How deep a ball of size `r` is in an obstacle, or null if it's clear. */
export function touching(o: Obstacle, x: number, y: number, z: number, r: number): Touch | null {
  const [ax, ay, az] = o.a;
  const reach = o.r + r;
  // Quickly rule out the ones far off.
  if (x < Math.min(ax, o.b[0]) - reach || x > Math.max(ax, o.b[0]) + reach || z < Math.min(az, o.b[2]) - reach || z > Math.max(az, o.b[2]) + reach) return null;
  const [ux, uy, uz] = [o.b[0] - ax, o.b[1] - ay, o.b[2] - az];
  const long = ux * ux + uy * uy + uz * uz;
  const t = long === 0 ? 0 : Math.min(1, Math.max(0, ((x - ax) * ux + (y - ay) * uy + (z - az) * uz) / long));
  const [dx, dy, dz] = [x - ax - ux * t, y - ay - uy * t, z - az - uz * t];
  const far = Math.hypot(dx, dy, dz);
  if (far >= reach) return null;
  // Right on the line there's no way out to pick, so go up.
  if (far < 1e-6) return { deep: reach, nx: 0, ny: 1, nz: 0 };
  return { deep: reach - far, nx: dx / far, ny: dy / far, nz: dz / far };
}

/** The same for the ground. */
export function onGround(world: World, x: number, y: number, z: number, r: number): Touch | null {
  const under = world.groundAt(x, z) + r - y;
  if (under <= 0) return null;
  const gx = (world.groundAt(x + 0.5, z) - world.groundAt(x - 0.5, z));
  const gz = (world.groundAt(x, z + 0.5) - world.groundAt(x, z - 0.5));
  const size = Math.hypot(gx, 1, gz);
  return { deep: under / size, nx: -gx / size, ny: 1 / size, nz: -gz / size };
}
