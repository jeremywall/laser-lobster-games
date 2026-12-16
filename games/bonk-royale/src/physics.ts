import { floorAt, padAt, pushOut, rayHit, roofBelow } from './arena.ts';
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
/**
 * How fast a bounce pad throws you straight up. You top out LAUNCH² / (2 × GRAVITY) above it,
 * about 27 units: a little under the drop.
 */
export const LAUNCH = 36;
/** The parachute opens by itself once you're rising slower than this, just before the top. */
export const CHUTE_OPENS = 3;
/** After you land from a glide, a pad waits this long before it throws you again. */
export const PAD_COOLDOWN = 1;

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
  const [ox, oz] = [b.x, b.z];
  b.x += dx * WALK_SPEED * dt;
  b.z += dz * WALK_SPEED * dt;
  const standing = b.vy <= 0 && b.y - floorAt(a, ox, oz, b.y) < 0.05;
  pushOut(a, b, RADIUS);
  // Walking down a slanted roof follows it, rather than dropping off every step.
  if (standing && !glide) {
    const down = roofBelow(a, b.x, b.z, b.y);
    if (down >= 0) b.y = down;
  }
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

/** Where you are in a bounce, shared by the server and your own browser. */
export interface Flight {
  /** Floating down under a parachute, at the drop or after a bounce. */
  gliding: boolean;
  /** Thrown up by a pad, before the parachute opens. */
  rising: boolean;
  /** No pad throws you before this time, in seconds. */
  padReady: number;
}

/**
 * A step of walking, plus the bounce pads. Landing from a glide packs the parachute away (no
 * fall damage, ever), the parachute opens near the top of a bounce, and stepping onto a pad
 * while `pads` is on throws you up. Returns the pad that threw you this step, or -1.
 */
export function stepFlight(
  a: Arena, b: Body, f: Flight, dx: number, dz: number, dt: number, now: number, pads: boolean,
): number {
  if (stepWalk(a, b, dx, dz, dt, f.gliding)) {
    if (f.gliding || f.rising) f.padReady = now + PAD_COOLDOWN;
    f.gliding = f.rising = false;
  }
  if (f.rising && b.vy < CHUTE_OPENS) {
    f.rising = false;
    f.gliding = true;
  }
  if (!pads || f.gliding || f.rising || now < f.padReady || !isGrounded(a, b)) return -1;
  const pad = padAt(a, b.x, b.z, b.y);
  if (pad < 0) return -1;
  b.vy = LAUNCH;
  f.rising = true;
  return pad;
}

/**
 * Which way to walk to go roughly toward `heading` without bumping into things: straight
 * ahead, then wider and wider turns, until one is clear for a bit. `hop` says there's
 * something low right in front to jump over.
 */
export function findWay(a: Arena, b: Body, heading: number): { heading: number; hop: boolean } {
  let best = heading;
  let bestRoom = -1;
  for (const turn of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4]) {
    const angle = heading + turn;
    const room = rayHit(a, b.x, b.y + 0.7, b.z, Math.sin(angle), 0, Math.cos(angle), 4);
    if (room >= 4) {
      best = angle;
      bestRoom = room;
      break;
    }
    if (room > bestRoom) {
      best = angle;
      bestRoom = room;
    }
  }
  let hop = false;
  if (bestRoom < 1.5 && Math.abs(angleTo(heading, best)) < 0.6) {
    const ahead = floorAt(a, b.x + Math.sin(best) * 1.2, b.z + Math.cos(best) * 1.2, 99);
    hop = ahead > 0 && ahead - b.y < 1.6;
  }
  return { heading: best, hop };
}
