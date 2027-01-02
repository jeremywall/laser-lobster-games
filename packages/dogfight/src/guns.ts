import { noseOf } from './flight.ts';
import type { Plane } from './flight.ts';
import { HEAT, HIT_SIZE, MARK_ANGLE, MUZZLE, SHOT } from './tuning.ts';
import { touching } from './world.ts';
import type { Spot, World } from './world.ts';

/** Shooting. Plain numbers, for the server, the browser and the tests. */

/** How often it can shoot, and how hot it is. */
export class Gun {
  heat = 0;
  /** Too hot to shoot. */
  hot = false;
  /** Seconds until the next shot can go, and since the last one. */
  private wait = 0;
  private since = Infinity;

  /** Time going by. */
  pass(dt: number): void {
    // What's left over counts toward the next shot, so it's as quick at any frame rate.
    this.wait = Math.max(-dt, this.wait - dt);
    this.since += dt;
    if (this.since > HEAT.wait) this.heat = Math.max(0, this.heat - HEAT.cools * Math.min(dt, this.since - HEAT.wait));
    if (this.heat <= HEAT.again) this.hot = false;
  }

  /** Shoots if it can. */
  fire(): boolean {
    if (this.hot || this.wait > 1e-9) return false;
    this.wait += SHOT.each;
    this.warm();
    return true;
  }

  /** The heat from one shot. */
  warm(): void {
    this.since = 0;
    this.heat = Math.min(HEAT.most + HEAT.shot * 10, this.heat + HEAT.shot);
    if (this.heat >= HEAT.most) this.hot = true;
  }
}

export const along = ([x, y, z]: Spot, [dx, dy, dz]: Spot, far: number): Spot => [x + dx * far, y + dy * far, z + dz * far];
export const gap = (a: Spot, b: Spot): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const spotOf = (p: { x: number; y: number; z: number }): Spot => [p.x, p.y, p.z];
/** The same way, one long, or null if it's nowhere. */
export function unit([x, y, z]: Spot): Spot | null {
  const size = Math.hypot(x, y, z);
  return size > 1e-6 ? [x / size, y / size, z / size] : null;
}
export const angleBetween = (a: Spot, b: Spot): number => Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));

/** Where a plane's shots start. */
export const muzzleOf = (p: Plane): Spot => along(spotOf(p), noseOf(p), MUZZLE);

/** How many seconds a shot flies before it runs out, or into the ground or an obstacle. */
export function shotLasts(world: World, from: Spot, way: Spot): number {
  const step = 2.5;
  for (let far = step; far < SHOT.range; far += step) {
    const [x, y, z] = along(from, way, far);
    if (y < world.groundAt(x, z) || world.obstacles.some((o) => touching(o, x, y, z, 0))) return far / SHOT.speed;
  }
  return SHOT.range / SHOT.speed;
}

/**
 * Whether two things come within `near` of each other while one goes from `a` to `b` and the other
 * from `c` to `d`. However fast they go, they can't jump past each other.
 */
export function meet(a: Spot, b: Spot, c: Spot, d: Spot, near: number): boolean {
  const from: Spot = [a[0] - c[0], a[1] - c[1], a[2] - c[2]];
  const move: Spot = [b[0] - d[0] - from[0], b[1] - d[1] - from[1], b[2] - d[2] - from[2]];
  const long = move[0] ** 2 + move[1] ** 2 + move[2] ** 2;
  const t = long === 0 ? 0 : Math.min(1, Math.max(0, -(from[0] * move[0] + from[1] * move[1] + from[2] * move[2]) / long));
  return Math.hypot(...along(from, move, t)) <= near;
}

/** Where to aim from `from` to hit something at `spot` that keeps going at `speed` along `way`, or null if it's out of reach. */
export function leadSpot(from: Spot, spot: Spot, way: Spot, speed: number): Spot | null {
  const d: Spot = [spot[0] - from[0], spot[1] - from[1], spot[2] - from[2]];
  // How long until a shot and it are in the same place: a * t^2 - 2 * b * t - c = 0. Shots are always quicker than planes.
  const a = SHOT.speed ** 2 - speed ** 2;
  const b = (d[0] * way[0] + d[1] * way[1] + d[2] * way[2]) * speed;
  const c = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
  const t = (b + Math.sqrt(b * b + a * c)) / a;
  return t * SHOT.speed <= SHOT.range ? along(spot, way, speed * t) : null;
}

/** Somebody to shoot at. */
export interface Target extends Plane { id: string }

export interface Aim {
  /** Where a shot now starts, and which way it goes, with the help. */
  from: Spot;
  way: Spot;
  /** Where to aim for whoever's nearest to straight ahead. `on` is when a shot now would hit if they don't turn. */
  mark: { id: string; spot: Spot; on: boolean } | null;
}

/** What a plane would hit. A shot bends by up to `help` toward somebody, but only if that's enough to hit them. */
export function aimFrom(p: Plane, targets: readonly Target[], help: number): Aim {
  const from = muzzleOf(p);
  const nose = noseOf(p);
  let best: { id: string; spot: Spot; to: Spot; angle: number } | null = null;
  for (const t of targets) {
    const spot = leadSpot(from, spotOf(t), noseOf(t), t.speed);
    const to = spot && unit([spot[0] - from[0], spot[1] - from[1], spot[2] - from[2]]);
    if (!to) continue;
    const angle = angleBetween(nose, to);
    if (angle < (best?.angle ?? MARK_ANGLE)) best = { id: t.id, spot, to, angle };
  }
  if (!best) return { from, way: nose, mark: null };
  const { id, spot, to, angle } = best;
  const on = angle <= help + Math.atan2(HIT_SIZE, gap(from, spot));
  const bend = angle > 1e-6 && on ? Math.min(1, help / angle) : 0;
  const way = unit([nose[0] + (to[0] - nose[0]) * bend, nose[1] + (to[1] - nose[1]) * bend, nose[2] + (to[2] - nose[2]) * bend]) ?? nose;
  return { from, way, mark: { id, spot, on } };
}
