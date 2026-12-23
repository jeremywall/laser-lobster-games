import type { Side } from './shared.ts';
import { clamp } from './shared.ts';
import {
  BITE_SPEEDUP, BITES, BUMPS, CAP_LENGTH, CAP_RISE, FIRST_BITE, FIRST_TILT, HALF_HEIGHT, HALF_LENGTH, LAST_TILT, TILT_IN, TILT_OUT,
  TILT_STAY, TURN_AFTER, TURN_SECONDS, WARNING_SECONDS,
} from './tuning.ts';

/**
 * The burrito's shape and when it's bitten, for the server and the browser alike. `x` runs along it
 * from the middle of the whole burrito, and `y` across it, down being more. Tipping the burrito
 * doesn't change any of this: gravity turns instead (physics.ts).
 */

/** How much of the burrito is left, and which ends have been bitten open. */
export interface Tube {
  left: number;
  right: number;
  leftOpen: boolean;
  rightOpen: boolean;
  /** Radians. More than 0 tips the right end down. */
  tilt: number;
}

export const wholeTube = (): Tube => ({ left: -HALF_LENGTH, right: HALF_LENGTH, leftOpen: false, rightOpen: false, tilt: 0 });

const wave = (x: number, shift: number) => BUMPS.reduce((sum, b, i) => sum + b.height * Math.sin((x / b.every) * Math.PI * 2 + shift * (i + 1)), 0);
/** The ends curve in, until they're bitten off. */
function curve(x: number): number {
  const into = Math.max(0, Math.abs(x) - (HALF_LENGTH - CAP_LENGTH)) / CAP_LENGTH;
  return CAP_RISE * Math.min(1.2, into) ** 2;
}

/** How far down the floor is at `x`, and how far up (so less than 0) the ceiling is. */
export const floorAt = (x: number) => HALF_HEIGHT + wave(x, 0.6) - curve(x);
export const ceilingAt = (x: number) => -HALF_HEIGHT + wave(x, 2.4) + curve(x);
export const slopeOf = (at: (x: number) => number, x: number) => (at(x + 0.05) - at(x - 0.05)) / 0.1;

export interface Bite {
  side: Side;
  /** It takes everything from `from` to `to`. */
  from: number;
  to: number;
  /** Seconds after "go": when its tooth marks show, and when the teeth close. */
  warnAt: number;
  at: number;
  /** How far the burrito tips for it, in radians, toward the mouth. */
  tilt: number;
  last: boolean;
}

export interface Plan {
  /** The end the eater starts on. */
  first: Side;
  bites: Bite[];
  /** When the eater turns the burrito around, and has finished. */
  turnAt: number;
  turnEnds: number;
}

/** All of a round's bites, starting at the `first` end. Everyone sees each one coming, but only once its tooth marks show. */
export function planBites(first: Side): Plan {
  const size = (HALF_LENGTH * 2) / BITES;
  const bites: Bite[] = [];
  let [left, right] = [-HALF_LENGTH, HALF_LENGTH];
  let at = 0;
  let gap = FIRST_BITE;
  let [turnAt, turnEnds] = [0, 0];
  for (let i = 0; i < BITES; i++) {
    if (i === TURN_AFTER) {
      // Once this mouthful's chewed and the burrito's level again.
      turnAt = at + TILT_STAY + TILT_OUT;
      turnEnds = turnAt + TURN_SECONDS;
      at += TURN_SECONDS;
    }
    at += gap;
    gap *= BITE_SPEEDUP;
    const side: Side = i < TURN_AFTER ? first : first === 1 ? -1 : 1;
    const last = i === BITES - 1;
    const bite = side === -1 ? { from: left, to: last ? right : left + size } : { from: last ? left : right - size, to: right };
    if (side === -1) left = bite.to;
    else right = bite.from;
    const degrees = FIRST_TILT + ((LAST_TILT - FIRST_TILT) * i) / (BITES - 1);
    bites.push({ side, ...bite, warnAt: at - WARNING_SECONDS, at, tilt: (side * degrees * Math.PI) / 180, last });
  }
  return { first, bites, turnAt, turnEnds };
}

const smooth = (t: number) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };

/** How far the burrito is tipped, this many seconds after "go". */
export function tiltAt(plan: Plan, time: number): number {
  let tilt = 0;
  for (const b of plan.bites) {
    const back = b.at + TILT_STAY;
    if (time <= b.warnAt || time >= back + TILT_OUT) continue;
    tilt += b.tilt * (time < back ? smooth((time - b.warnAt) / TILT_IN) : 1 - smooth((time - back) / TILT_OUT));
  }
  return tilt;
}

/** The end of the burrito on this side. */
export const endOf = (tube: Pick<Tube, 'left' | 'right'>, side: Side) => (side === -1 ? tube.left : tube.right);
export const isOpen = (tube: Tube, side: Side) => (side === -1 ? tube.leftOpen : tube.rightOpen);
