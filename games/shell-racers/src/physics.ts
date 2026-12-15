import { HALF_WIDTH, locate, centre, WALL_AT } from './track.ts';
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

export interface Body {
  x: number;
  z: number;
  yaw: number;
  /** Forward speed. */
  speed: number;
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

  const spot = locate(b.x, b.z, before.s);
  if (Math.abs(spot.side) > WALL_AT) {
    // Into the wall: put the kart back against it. Scraping along only slows you a little.
    const c = centre(spot.s);
    const out = Math.sign(spot.side);
    const push = Math.abs(spot.side) - WALL_AT;
    b.x -= c.rx * out * push;
    b.z -= c.rz * out * push;
    const headOn = Math.abs(Math.sin(b.yaw) * c.rx * out + Math.cos(b.yaw) * c.rz * out);
    b.speed *= Math.exp(-dt * (headOn > 0.5 ? 18 : 2));
    return { ...spot, side: out * WALL_AT };
  }
  return spot;
}
