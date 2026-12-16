import { floorAt, pushOut } from './arena.ts';
import type { Arena } from './arena.ts';

/**
 * How people move. The browser runs the same code for your own player, so it
 * answers the controls straight away instead of waiting for the server.
 */

export const WALK_SPEED = 9;
export const GRAVITY = 24;
/** Just high enough to hop onto a crate or a car, or over a fence. */
export const JUMP = 8.8;
export const RADIUS = 0.6;
/** From your feet to the top of your head. */
export const HEIGHT = 1.8;
/** From your feet to your eyes, where shots start. */
export const EYE = 1.55;
/** How fast you float down at the start. */
export const GLIDE_FALL = 7;
/** Where everyone starts the drop from. */
export const DROP_HEIGHT = 34;

export interface Body {
  x: number;
  y: number;
  z: number;
  /** Upward speed. */
  vy: number;
}

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export const isGrounded = (a: Arena, b: Body) => b.vy <= 0 && b.y - floorAt(a, b.x, b.z, b.y) < 0.05;

/**
 * `dx` and `dz` say which way to walk, and are never longer than 1 together.
 * Returns true on the step that lands on something.
 */
export function stepWalk(a: Arena, b: Body, dx: number, dz: number, dt: number, glide: boolean): boolean {
  b.x += dx * WALK_SPEED * dt;
  b.z += dz * WALK_SPEED * dt;
  pushOut(a, b, RADIUS);
  const floor = floorAt(a, b.x, b.z, b.y);
  b.vy -= GRAVITY * dt;
  if (glide) b.vy = Math.max(b.vy, -GLIDE_FALL);
  b.y += b.vy * dt;
  if (b.y > floor) return false;
  const landed = b.vy < 0;
  b.y = floor;
  b.vy = 0;
  return landed;
}
