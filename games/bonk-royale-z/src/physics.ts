import { floorAt, groundAt, padAt, pushOut, rayHit, roofBelow, slopeBelow } from './arena.ts';
import type { Arena } from './arena.ts';
import { NOWHERE } from './lean.ts';
import { CAP_LAUNCH, capTopAt, isAtCap } from './mushrooms.ts';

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
/** How fast you float down under a parachute: off the giant pigeon (see ride.ts), or after a bounce. */
export const GLIDE_FALL = 7;
/**
 * How fast a bounce pad throws you straight up. You top out LAUNCH² / (2 × GRAVITY) above it,
 * about 27 units.
 */
export const LAUNCH = 36;
/** The parachute opens by itself once you're rising slower than this, just before the top. */
export const CHUTE_OPENS = 3;
/** After you land from a glide, a pad waits this long before it throws you again. */
export const PAD_COOLDOWN = 1;
/**
 * In low gravity a pad throws you at most this many times as high as usual (about 54 up), so
 * you top out high up but still float back down in under 10 s.
 */
export const LOW_PAD_TOP = 2;

/**
 * How fast a pad throws you with gravity at `gravity` times normal. Lower gravity throws you
 * higher, up to LOW_PAD_TOP times as high.
 */
export const launchSpeed = (gravity: number) => LAUNCH * Math.sqrt(Math.min(1, LOW_PAD_TOP * gravity));

export interface Body {
  x: number;
  y: number;
  z: number;
  /** Upward speed. */
  vy: number;
}

/** The furthest anyone moves in one go across the ground; bigger moves in a step are split up. */
export const MOST_STEP = 0.5;
/**
 * How many pieces to split a step's move into (`dx`, `dz` in walking units, as stepWalk takes
 * them), so a fast move (a sprint, a slide, a strong shove) can't carry you through a wall or
 * fence. The server and your own browser split them the same way, so jumps land together.
 */
export const stepsFor = (dx: number, dz: number, dt: number) => Math.max(1, Math.ceil((Math.hypot(dx, dz) * WALK_SPEED * dt) / MOST_STEP - 1e-9));

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** `crowns` is for people, who can stand on tree tops (see floorAt). */
export const isGrounded = (a: Arena, b: Body, crowns = false) => b.vy <= 0 && b.y - floorAt(a, b.x, b.z, b.y, crowns) < 0.05;

/**
 * `dx` and `dz` say which way to walk, and are never longer than 1 together. `gravity` is a
 * share of normal (see gravity.ts). `crowns` lets you land on tree tops, for people only (see
 * floorAt). Returns true on the step that lands on something.
 */
export function stepWalk(a: Arena, b: Body, dx: number, dz: number, dt: number, glide: boolean, gravity = 1, crowns = false): boolean {
  const [ox, oz] = [b.x, b.z];
  b.x += dx * WALK_SPEED * dt;
  b.z += dz * WALK_SPEED * dt;
  const standing = b.vy <= 0 && b.y - floorAt(a, ox, oz, b.y, crowns) < 0.05;
  pushOut(a, b, RADIUS);
  // Walking down a slanted roof or a hill follows it, rather than dropping off every step.
  if (standing && !glide) {
    const down = roofBelow(a, b.x, b.z, b.y);
    const slope = down > NOWHERE ? NOWHERE : slopeBelow(a, b.x, b.z, b.y);
    if (down > NOWHERE) b.y = down;
    else if (slope > NOWHERE) b.y = slope;
  }
  const floor = floorAt(a, b.x, b.z, b.y, crowns);
  b.vy -= GRAVITY * gravity * dt;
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

/** A big bouncy mushroom cap (see mushrooms.ts): its stem's middle, and the ground at its foot. */
export interface Cap { id: number; x: number; y: number; z: number }

/** stepFlight returns CAP_HIT + a cap's id when a mushroom cap threw you, to tell it from a pad. */
export const CAP_HIT = 1000;

/** How fast a mushroom cap throws you, with gravity at `gravity` times normal: higher in low gravity, like a pad. */
export const capSpeed = (gravity: number) => CAP_LAUNCH * Math.sqrt(Math.min(1, LOW_PAD_TOP * gravity));

/**
 * A step of walking, plus the bounce pads and mushroom caps. Landing from a glide packs the
 * parachute away (landing never hurts here; only a fall out of a bubble does, in bubble.ts), the parachute opens near the top of a bounce, and
 * stepping onto a pad while `pads` is on throws you up. Walking into a cap, or falling onto one
 * (even under a parachute), throws you up off its top. `gravity` is a share of normal (see
 * gravity.ts). It's for people, so tree tops are a floor (see floorAt). Returns the pad that
 * threw you this step, CAP_HIT + the cap's id for a cap, or -1.
 */
export function stepFlight(
  a: Arena, b: Body, f: Flight, dx: number, dz: number, dt: number, now: number, pads: boolean, gravity = 1,
  caps: readonly Cap[] = [],
): number {
  if (stepWalk(a, b, dx, dz, dt, f.gliding, gravity, true)) {
    if (f.gliding || f.rising) f.padReady = now + PAD_COOLDOWN;
    f.gliding = f.rising = false;
  }
  if (f.rising && b.vy < CHUTE_OPENS) {
    f.rising = false;
    f.gliding = true;
  }
  if (pads && !f.rising && now >= f.padReady && b.vy <= 0) {
    for (const cap of caps) {
      const top = capTopAt(a, cap, b.x, b.z);
      if (!isAtCap(top, b.y)) continue;
      b.y = top;
      b.vy = capSpeed(gravity);
      f.gliding = false;
      f.rising = true;
      return CAP_HIT + cap.id;
    }
  }
  if (!pads || f.gliding || f.rising || now < f.padReady || !isGrounded(a, b, true)) return -1;
  const pad = padAt(a, b.x, b.z, b.y);
  if (pad < 0) return -1;
  b.vy = launchSpeed(gravity);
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
    // Hills don't count as in the way: walking just goes up them.
    const room = rayHit(a, b.x, b.y + 0.7, b.z, Math.sin(angle), 0, Math.cos(angle), 4, false);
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
    const [ax, az] = [b.x + Math.sin(best) * 1.2, b.z + Math.cos(best) * 1.2];
    const ahead = floorAt(a, ax, az, 99);
    hop = ahead > groundAt(a, ax, az) && ahead - b.y < 1.6;
  }
  return { heading: best, hop };
}
