import { groundAt, isInside, pushOut } from './arena.ts';
import type { Arena } from './arena.ts';
import { angleTo, clamp } from './physics.ts';
import { forwardOf, VEHICLES } from './vehicles.ts';
import type { Drive, VehicleKind } from './vehicles.ts';

/**
 * How a bot drives a vehicle (see vehicles.ts): which way to turn the wheel to get somewhere
 * without hitting anything, and noticing when it's getting nowhere. Whether to drive at all, and
 * where to, is up to bot.ts.
 */

type Point = { x: number; z: number };

// Change these to tune how bots drive. Distances are in units, times in seconds.
/** It looks this far ahead for things in the way, in steps this long, and keeps this much room each side. */
const LOOK = 15;
const LOOK_STEP = 1.25;
const ROOM = 0.35;
/** The ways it tries, in radians either side of straight there, in the order it likes them. */
const WAYS = [0, 0.3, -0.3, 0.6, -0.6, 1, -1, 1.5, -1.5, 2.1, -2.1, Math.PI];
/** It looks this often whether it's got at least this far, and if it hasn't, it backs up for this long. The second time running, it gives up. */
const CHECK_EVERY = 1.6;
const CHECK_FAR = 2.2;
const BACK_UP = 1;
/** Facing further off than this from the way it wants to go, with something this close in front, it backs up straight away. */
const FACING_OFF = 0.9;
const NOSE_ROOM = 2.5;

/** How far it could go this way before it met something, up to LOOK. */
export function roomAhead(a: Arena, d: Pick<Drive, 'x' | 'y' | 'z'>, kind: VehicleKind, heading: number, taken: (x: number, z: number) => boolean = () => false): number {
  const [sin, cos] = [Math.sin(heading), Math.cos(heading)];
  const wide = VEHICLES[kind].radius + ROOM;
  for (let s = LOOK_STEP; s <= LOOK; s += LOOK_STEP) {
    const [x, z] = [d.x + sin * s, d.z + cos * s];
    if (!isInside(a, x, z, 3) || taken(x, z) || pushOut(a, { x, y: Math.max(d.y, groundAt(a, x, z)), z }, wide)) return s - LOOK_STEP;
  }
  return LOOK;
}

export class Chauffeur {
  /** It keeps getting nowhere, so it's time to get out and walk. */
  stuck = false;
  private strikes = 0;
  private checkAt = 0;
  private spot: Point | null = null;
  private backUntil = -Infinity;

  /** Where to turn the wheel and what to do with the gas, as [right, gas], to get to `goal`. */
  drive(a: Arena, d: Drive, kind: VehicleKind, goal: Point, now: number, taken?: (x: number, z: number) => boolean): [number, number] {
    if (!this.spot || now >= this.checkAt) {
      if (this.spot) this.strikes = Math.hypot(d.x - this.spot.x, d.z - this.spot.z) < CHECK_FAR ? this.strikes + 1 : 0;
      this.spot = { x: d.x, z: d.z };
      this.checkAt = now + CHECK_EVERY;
      if (this.strikes >= 2) this.stuck = true;
      else if (this.strikes === 1) this.backUntil = now + BACK_UP;
    }
    const straight = Math.atan2(goal.x - d.x, goal.z - d.z);
    const reach = Math.hypot(goal.x - d.x, goal.z - d.z);
    let heading = straight;
    let best = -Infinity;
    for (const turn of WAYS) {
      const room = roomAhead(a, d, kind, straight + turn, taken);
      const score = Math.min(room, reach) - Math.abs(turn) * 2.2;
      if (score > best) [heading, best] = [straight + turn, score];
      if (room >= Math.min(LOOK, reach)) break;
    }
    const off = angleTo(d.yaw, heading);
    const nose = roomAhead(a, d, kind, d.yaw, taken);
    const speed = forwardOf(d);
    if (Math.abs(off) > FACING_OFF && nose < NOSE_ROOM && now >= this.backUntil && speed < 2) this.backUntil = now + BACK_UP * 0.7;
    // Backing up, the wheel turns it the other way.
    if (now < this.backUntil) return [clamp(off * 2, -1, 1) || 1, -1];
    const steer = clamp(-off * 2.4, -1, 1);
    // Slower for a sharp turn, and on the brakes for something close in front.
    if (nose < speed * 0.55 && speed > 6) return [steer, -1];
    return [steer, Math.abs(off) > 1.2 ? 0.4 : Math.abs(off) > 0.5 ? 0.65 : 1];
  }
}
