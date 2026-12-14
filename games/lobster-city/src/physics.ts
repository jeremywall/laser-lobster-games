import { blockAt, LIMIT } from './city.ts';

/**
 * How things move. The browser runs the same code for your own lobster, so
 * it answers the controls straight away instead of waiting for the server.
 */

export const WALK_SPEED = 8.5;
export const BIKE_SPEED = 25;
export const GRAVITY = 24;
export const JUMP = 9.5;
export const WALKER_RADIUS = 0.7;
export const BIKE_RADIUS = 1;

export interface Body {
  x: number;
  y: number;
  z: number;
  /** Upward speed. */
  vy: number;
  yaw: number;
  /** Forward speed, for motorcycles. */
  speed: number;
}

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** The height of the floor: a roof if you're above one, otherwise the street. */
export function floorAt(x: number, z: number, y: number): number {
  for (const s of blockAt(x, z).solids) {
    if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && y >= s.h - 0.3) return s.h;
  }
  return 0;
}

/** Moves something out of walls and trees. Returns the direction it got pushed, if any. */
export function pushOut(b: { x: number; y: number; z: number }, radius: number): [number, number] | null {
  let push: [number, number] | null = null;
  const { solids, trees } = blockAt(b.x, b.z);
  for (const s of solids) {
    if (b.y >= s.h - 0.3) continue;
    const nearX = clamp(b.x, s.x0, s.x1);
    const nearZ = clamp(b.z, s.z0, s.z1);
    const dx = b.x - nearX;
    const dz = b.z - nearZ;
    const distance = Math.hypot(dx, dz);
    if (distance >= radius) continue;
    if (distance > 0) {
      push = [dx / distance, dz / distance];
      b.x = nearX + push[0] * radius;
      b.z = nearZ + push[1] * radius;
      continue;
    }
    // Right inside: leave by the closest wall.
    const exits: [number, number, number][] = [
      [b.x - s.x0, -1, 0], [s.x1 - b.x, 1, 0], [b.z - s.z0, 0, -1], [s.z1 - b.z, 0, 1],
    ];
    const [depth, nx, nz] = exits.reduce((a, c) => (c[0] < a[0] ? c : a));
    push = [nx, nz];
    b.x += nx * (depth + radius);
    b.z += nz * (depth + radius);
  }
  for (const t of trees) {
    const dx = b.x - t.x;
    const dz = b.z - t.z;
    const distance = Math.hypot(dx, dz);
    const reach = radius + 0.4 * t.size;
    if (b.y > 4 || distance >= reach || distance === 0) continue;
    push = [dx / distance, dz / distance];
    b.x = t.x + push[0] * reach;
    b.z = t.z + push[1] * reach;
  }
  const x = clamp(b.x, -LIMIT, LIMIT);
  const z = clamp(b.z, -LIMIT, LIMIT);
  if (x !== b.x || z !== b.z) {
    push = [Math.sign(x - b.x), Math.sign(z - b.z)];
    b.x = x;
    b.z = z;
  }
  return push;
}

export const isGrounded = (b: Body) => b.vy <= 0 && b.y - floorAt(b.x, b.z, b.y) < 0.05;

function fall(b: Body, dt: number): boolean {
  const floor = floorAt(b.x, b.z, b.y);
  b.vy -= GRAVITY * dt;
  b.y += b.vy * dt;
  if (b.y > floor) return false;
  b.y = floor;
  b.vy = 0;
  return true;
}

/** `dx` and `dz` say which way to walk, and are never longer than 1 together. */
export function stepWalk(b: Body, dx: number, dz: number, dt: number): void {
  if (dx || dz) b.yaw += angleTo(b.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-14 * dt));
  b.x += dx * WALK_SPEED * dt;
  b.z += dz * WALK_SPEED * dt;
  pushOut(b, WALKER_RADIUS);
  fall(b, dt);
}

/** `gas` is -1 (brake, then reverse) to 1, and `steer` is -1 (left) to 1 (right). */
export function stepRide(b: Body, gas: number, steer: number, dt: number): void {
  if (gas > 0) b.speed += 17 * gas * dt;
  else if (gas < 0) b.speed += (b.speed > 0 ? 34 : 12) * gas * dt;
  else b.speed *= Math.exp(-0.9 * dt);
  b.speed = clamp(b.speed, -7, BIKE_SPEED);
  const grip = clamp(b.speed / 6, -1, 1);
  b.yaw -= steer * grip * (2.5 - (Math.abs(b.speed) / BIKE_SPEED) * 1.1) * dt;
  b.x += Math.sin(b.yaw) * b.speed * dt;
  b.z += Math.cos(b.yaw) * b.speed * dt;
  const push = pushOut(b, BIKE_RADIUS);
  if (push) {
    const headOn = Math.abs(push[0] * Math.sin(b.yaw) + push[1] * Math.cos(b.yaw));
    // Scraping along a wall only slows you a little.
    b.speed *= Math.exp(-dt * (headOn > 0.6 ? 25 : 2));
  }
  fall(b, dt);
}

/** Tumbling through the air. Returns true on landing. */
export function stepFly(b: Body & { vx: number; vz: number }, dt: number): boolean {
  for (const [axis, speed] of [['x', 'vx'], ['z', 'vz']] as const) {
    const before = b[axis];
    b[axis] += b[speed] * dt;
    const inWall = blockAt(b.x, b.z).solids.some(
      (s) => b.y < s.h - 0.3 && b.x > s.x0 && b.x < s.x1 && b.z > s.z0 && b.z < s.z1,
    );
    if (inWall || Math.abs(b[axis]) > LIMIT) {
      b[axis] = before;
      b[speed] *= -0.45;
    }
  }
  const landed = fall(b, dt);
  if (landed) pushOut(b, WALKER_RADIUS);
  return landed;
}
