import { ceilingAt, endOf, floorAt, isOpen, slopeOf } from './burrito.ts';
import type { Tube } from './burrito.ts';
import {
  AIR_DRAG, AIR_GRIP, BOUNCE, COYOTE_SECONDS, FALL_OUT, FILLING_GRIP, GRAVITY, MAX_FALL, SLIDE_GRIP, WALK_GRIP, WALK_SPEED,
} from './tuning.ts';

/**
 * The simple physics: everything's a ball in a bumpy tube. The burrito stays level here, and
 * gravity turns instead, so tipping it makes everything slide along. The browser uses `step` too, to
 * move you before the server answers.
 */

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  /** How easy it is to move: 1 is a player, more is lighter, and 0 can't be moved at all. */
  give: number;
  /** Seconds since it last stood on something. */
  air: number;
}

export const onGround = (b: Pick<Ball, 'air'>) => b.air < COYOTE_SECONDS;

/** Moves one ball. `push` is -1 to 1 for a player walking left or right, and null for filling. */
export function step(b: Ball, push: number | null, tube: Tube, dt: number): void {
  const grip = push === null ? (onGround(b) ? FILLING_GRIP : AIR_DRAG)
    : onGround(b) ? (push ? WALK_GRIP : SLIDE_GRIP)
      : push ? AIR_GRIP : AIR_DRAG;
  // Worked out this way, it comes to the same however long the step is.
  const goal = (push ?? 0) * WALK_SPEED + (GRAVITY * Math.sin(tube.tilt)) / grip;
  b.vx = goal + (b.vx - goal) * Math.exp(-grip * dt);
  b.vy = Math.min(MAX_FALL, b.vy + GRAVITY * Math.cos(tube.tilt) * dt);
  b.x += b.vx * dt;
  b.y += b.vy * dt;
  b.air += dt;
  keepIn(b, tube);
}

/** Past an open end, with nothing underneath. */
export function isOut(b: Pick<Ball, 'x'>, tube: Tube): boolean {
  return (tube.leftOpen && b.x < tube.left - FALL_OUT) || (tube.rightOpen && b.x > tube.right + FALL_OUT);
}

/** Holds a ball inside the lining and any end that's still closed. */
export function keepIn(b: Ball, tube: Tube): void {
  if (isOut(b, tube)) return;
  for (const side of [-1, 1] as const) {
    if (isOpen(tube, side)) continue;
    const past = side * (b.x - (endOf(tube, side) - side * b.size));
    if (past <= 0) continue;
    b.x -= side * past;
    if (b.vx * side > 0) b.vx = 0;
  }
  // The floor's surface faces up, and the ceiling's faces down.
  for (const up of [-1, 1] as const) {
    const at = up === -1 ? floorAt : ceilingAt;
    const slope = slopeOf(at, b.x);
    const flat = 1 / Math.hypot(1, slope);
    const inside = b.size - up * (b.y - at(b.x)) * flat;
    if (inside <= 0) continue;
    const [nx, ny] = [-up * slope * flat, up * flat];
    b.x += nx * inside;
    b.y += ny * inside;
    const into = b.vx * nx + b.vy * ny;
    if (into < 0) {
      b.vx -= into * nx;
      b.vy -= into * ny;
    }
    if (up === -1) b.air = 0;
  }
}

/** Pushes two balls apart if they overlap, and bounces them off each other. */
export function bump(a: Ball, b: Ball): void {
  const give = a.give + b.give;
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const apart = Math.hypot(dx, dy);
  const over = a.size + b.size - apart;
  if (give === 0 || over <= 0) return;
  // Exactly on top of each other: any way out will do.
  const [nx, ny] = apart > 1e-6 ? [dx / apart, dy / apart] : [1, 0];
  a.x -= (nx * over * a.give) / give;
  a.y -= (ny * over * a.give) / give;
  b.x += (nx * over * b.give) / give;
  b.y += (ny * over * b.give) / give;
  if (ny > 0.5) a.air = 0;
  if (ny < -0.5) b.air = 0;
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing <= 0) return;
  // Standing on someone isn't a bounce, or everyone on a head would jitter.
  const hit = (closing * (Math.abs(ny) > 0.5 ? 1 : 1 + BOUNCE)) / give;
  a.vx -= nx * hit * a.give;
  a.vy -= ny * hit * a.give;
  b.vx += nx * hit * b.give;
  b.vy += ny * hit * b.give;
}

/** An arm between two players: they can't get further apart than `length`. */
export function tether(a: Ball, b: Ball, length: number): void {
  const give = a.give + b.give;
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const apart = Math.hypot(dx, dy);
  const over = apart - length;
  if (give === 0 || over <= 0) return;
  const [nx, ny] = [dx / apart, dy / apart];
  a.x += (nx * over * a.give) / give;
  a.y += (ny * over * a.give) / give;
  b.x -= (nx * over * b.give) / give;
  b.y -= (ny * over * b.give) / give;
  const parting = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (parting <= 0) return;
  a.vx += (nx * parting * a.give) / give;
  a.vy += (ny * parting * a.give) / give;
  b.vx -= (nx * parting * b.give) / give;
  b.vy -= (ny * parting * b.give) / give;
}
