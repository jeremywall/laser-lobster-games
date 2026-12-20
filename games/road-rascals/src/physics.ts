import { HALF_WIDTH, locate, center, WALL_AT } from './track.ts';
import type { Spot } from './track.ts';

/**
 * How karts move. The browser runs the same code for your own kart, so it answers the
 * controls straight away instead of waiting for the server.
 */

export const TOP_SPEED = 34;
export const BOOST_SPEED = 50;
/** On the grass, you can only go this fast. */
export const GRASS_SPEED = 17;
export const REVERSE_SPEED = 9;
export const KART_RADIUS = 1.5;
/** How bouncy a bump is: 0 is a dead stop together, 1 is a perfect rebound. */
export const BUMP_BOUNCE = 0.6;
/** Touching karts always part at least this fast (units/s), so nobody stays stuck together. */
export const BUMP_MIN = 4;
/** A bump knock (sideways or backwards slide) fades at this rate per second. */
export const KNOCK_FADE = 4;
/** The most knock a bump can give, in units/s. */
export const KNOCK_MAX = 22;
/** A bump at least this hard (closing speed, units/s) makes a sound and a jolt. */
export const BUMP_FELT = 4;

export interface Body {
  x: number;
  z: number;
  yaw: number;
  /** Forward speed. */
  speed: number;
  /** A slide from being bumped, in units/s, that fades away. It isn't steered. */
  kx?: number;
  kz?: number;
}

export interface Effects {
  /** Seconds of boost left. */
  boost: number;
  /** Seconds of spinning out left: no steering, no gas. */
  slip: number;
  /** Fraction of top speed this driver can reach. Bots are a little slower than the best humans. */
  skill?: number;
}

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export const onGrass = (spot: Spot) => Math.abs(spot.side) > HALF_WIDTH;

/**
 * `gas` is -1 (brake, then reverse) to 1, and `steer` is -1 (left) to 1 (right).
 * `near` is roughly where on the track the kart already is. Returns where it ended up.
 */
export function stepKart(b: Body, gas: number, steer: number, fx: Effects, dt: number, near?: number): Spot {
  const skill = fx.skill ?? 1;
  const slipping = fx.slip > 0;
  const before = locate(b.x, b.z, near);
  const top = (onGrass(before) ? GRASS_SPEED : TOP_SPEED) * skill;
  const limit = fx.boost > 0 ? Math.max(BOOST_SPEED * skill, top) : top;

  if (slipping) {
    b.speed *= Math.exp(-2.2 * dt);
  } else if (fx.boost > 0) {
    b.speed += 60 * dt;
  } else if (gas > 0) {
    b.speed += 20 * gas * dt;
  } else if (gas < 0) {
    b.speed += (b.speed > 0 ? 45 : 14) * gas * dt;
  } else {
    b.speed *= Math.exp(-0.7 * dt);
  }
  // Too fast for where you are (back on the grass, or boost over) means a quick slow-down.
  if (b.speed > limit) b.speed = Math.max(limit, b.speed - 40 * dt);
  b.speed = clamp(b.speed, -REVERSE_SPEED, Math.max(limit, 0));

  if (slipping) {
    b.yaw += 9 * dt;
  } else {
    const grip = clamp(b.speed / 7, -1, 1);
    b.yaw -= steer * grip * (2.3 - (Math.abs(b.speed) / BOOST_SPEED) * 0.9) * dt;
  }
  b.x += Math.sin(b.yaw) * b.speed * dt;
  b.z += Math.cos(b.yaw) * b.speed * dt;
  if (b.kx || b.kz) {
    const fade = Math.exp(-KNOCK_FADE * dt);
    b.x += b.kx! * dt;
    b.z += b.kz! * dt;
    b.kx! *= fade;
    b.kz! *= fade;
    if (Math.hypot(b.kx!, b.kz!) < 0.05) b.kx = b.kz = 0;
  }

  const spot = locate(b.x, b.z, before.s);
  if (Math.abs(spot.side) > WALL_AT) {
    // Into the wall: put the kart back against it. Scraping along only slows you a little.
    const c = center(spot.s);
    const out = Math.sign(spot.side);
    const push = Math.abs(spot.side) - WALL_AT;
    b.x -= c.rx * out * push;
    b.z -= c.rz * out * push;
    const headOn = Math.abs(Math.sin(b.yaw) * c.rx * out + Math.cos(b.yaw) * c.rz * out);
    b.speed *= Math.exp(-dt * (headOn > 0.5 ? 18 : 2));
    // A knock into the wall stops there.
    const into = (b.kx ?? 0) * c.rx * out + (b.kz ?? 0) * c.rz * out;
    if (into > 0) {
      b.kx = (b.kx ?? 0) - c.rx * out * into;
      b.kz = (b.kz ?? 0) - c.rz * out * into;
    }
    return { ...spot, side: out * WALL_AT };
  }
  return spot;
}

/**
 * Two karts touching bounce apart like bumper cars. Both are circles of KART_RADIUS with the
 * same weight. They're moved apart so they only just touch, then each gets an equal and
 * opposite kick along the line between them, harder the faster they closed. The part of the
 * kick along a kart's nose changes its speed (rear-ending someone pushes them on and slows
 * you); the rest is a sideways knock that fades.
 *
 * With `solid`, only `a` moves: the browser uses it to bump your own kart off where the others
 * are drawn. Returns the closing speed, or -1 if they weren't touching.
 */
export function collide(a: Body, b: Body, solid = false): number {
  const reach = KART_RADIUS * 2;
  let dx = b.x - a.x;
  let dz = b.z - a.z;
  let d = Math.hypot(dx, dz);
  if (d >= reach) return -1;
  if (d < 0.01) {
    // Right on top of each other: part sideways from a's point of view.
    dx = Math.cos(a.yaw);
    dz = -Math.sin(a.yaw);
    d = 1;
  }
  const nx = dx / d;
  const nz = dz / d;
  const overlap = reach - Math.min(d, reach);
  const aShare = solid ? 1 : 0.5;
  a.x -= nx * overlap * aShare;
  a.z -= nz * overlap * aShare;
  if (!solid) {
    b.x += nx * overlap * 0.5;
    b.z += nz * overlap * 0.5;
  }
  const along = (k: Body) => (Math.sin(k.yaw) * k.speed + (k.kx ?? 0)) * nx + (Math.cos(k.yaw) * k.speed + (k.kz ?? 0)) * nz;
  const closing = along(a) - along(b);
  // Equal weights: each takes half of the bounce. A gentle touch still parts them at BUMP_MIN.
  const kick = Math.max(((1 + BUMP_BOUNCE) / 2) * Math.max(0, closing), BUMP_MIN / 2);
  push(a, -nx * kick, -nz * kick);
  if (!solid) push(b, nx * kick, nz * kick);
  return Math.max(0, closing);
}

/** Adds a change of velocity to a kart: along its nose to its speed, the rest as a knock. */
function push(k: Body, vx: number, vz: number): void {
  const fx = Math.sin(k.yaw);
  const fz = Math.cos(k.yaw);
  const want = k.speed + vx * fx + vz * fz;
  // Speed can't go past full boost or full reverse; the rest becomes a knock backwards or forwards.
  const speed = clamp(want, -REVERSE_SPEED, BOOST_SPEED);
  const over = want - speed;
  k.speed = speed;
  const side = vx * fz - vz * fx;
  let kx = (k.kx ?? 0) + fz * side + fx * over;
  let kz = (k.kz ?? 0) - fx * side + fz * over;
  const size = Math.hypot(kx, kz);
  if (size > KNOCK_MAX) {
    kx *= KNOCK_MAX / size;
    kz *= KNOCK_MAX / size;
  }
  k.kx = kx;
  k.kz = kz;
}
