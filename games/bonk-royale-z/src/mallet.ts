import { canSee } from './arena.ts';
import type { Arena } from './arena.ts';
import { angleTo } from './physics.ts';
import { SPECS } from './shared.ts';

/**
 * The giant squeaky mallet: what everyone drops in with, and always keeps. A swing bonks
 * everything in front of you that's close enough and not behind a wall, and sends people flying.
 * Its damage, reach and how often it swings are with the other weapons, in `SPECS` (shared.ts).
 * `Match` runs it on the server; the browser uses `swingAt` and `chopAt` to draw the swing.
 */

// Change these to tune the mallet. Distances are in units and angles in radians.
/** How far to either side of where you aim a swing bonks. */
export const MALLET_WIDE = 0.6;
/** How far above or below where you aim it bonks. Loose, so a gnome at your feet is easy to hit. */
export const MALLET_TALL = 0.8;
/**
 * How hard a hit knocks someone back, away from you, and up. It dies away like every other knock
 * back: about MALLET_SHOVE / SQUATCH_SHOVE_FADE (6) units in all. The landing never hurts.
 */
export const MALLET_SHOVE = 30;
export const MALLET_SHOVE_UP = 7;

type Spot = readonly [number, number, number];

/**
 * Where a swing from `eye` lands on something standing at `at`, or null if it's out of reach, off
 * to the side, or behind a wall. The reach is measured to the nearest bit of it, so big things are
 * easier to hit.
 */
export function malletHit(arena: Arena, eye: Spot, yaw: number, pitch: number, at: Spot, height: number, radius: number): [number, number, number] | null {
  const [dx, dz] = [at[0] - eye[0], at[2] - eye[2]];
  const far = Math.hypot(dx, dz);
  const across = Math.max(0, far - radius);
  const [low, high] = [at[1] - eye[1], at[1] + height - eye[1]];
  const up = low > 0 ? low : high < 0 ? high : 0;
  if (Math.hypot(across, up) > SPECS.mallet.range) return null;
  // Right up against it, any way you face will do.
  if (far > radius) {
    if (Math.abs(angleTo(yaw, Math.atan2(dx, dz))) > MALLET_WIDE + Math.asin(Math.min(1, radius / far))) return null;
    const [from, to] = [Math.atan2(low, across), Math.atan2(high, across)];
    if (pitch < from - MALLET_TALL || pitch > to + MALLET_TALL) return null;
  }
  // Its middle or its top must be in sight, so a low fence doesn't get in the way but a wall does.
  if (![0.5, 0.9].some((share) => canSee(arena, ...eye, at[0], at[1] + height * share, at[2]))) return null;
  const k = far > 1e-6 ? across / far : 0;
  return [eye[0] + dx * k, eye[1] + Math.min(high, Math.max(low, -0.3)), eye[2] + dz * k];
}

// How a swing looks, in seconds since it began. It lands at once, so the wind-up is quick.
const WIND_UP = 0.06;
export const STRIKE = 0.15;
const REST_THERE = 0.27;
export const SWING_LASTS = 0.55;
/** How far back it winds up, as a share of the strike. */
const WIND_BACK = 0.3;

/**
 * How far into its strike the mallet is, `since` seconds after a swing began: 0 held up at rest, a
 * little below 0 winding up, and 1 bonked right down in front.
 */
export function swingAt(since: number): number {
  if (!(since >= 0) || since >= SWING_LASTS) return 0;
  if (since < WIND_UP) return -WIND_BACK * (since / WIND_UP);
  if (since < STRIKE) return -WIND_BACK + (1 + WIND_BACK) * ((since - WIND_UP) / (STRIKE - WIND_UP)) ** 2;
  if (since < REST_THERE) return 1;
  const t = (since - REST_THERE) / (SWING_LASTS - REST_THERE);
  return 1 - t * t * (3 - 2 * t);
}

/** How the mallet is held: tipped forward from upright, and leaning over to your right, in radians. */
export function malletTilt(strike: number): { tip: number; lean: number } {
  return { tip: 0.3 + 1.3 * strike, lean: 0.3 * (1 - Math.max(0, strike)) };
}

/** Where in the recorded chop (`chop` in clips.ts) it's raised right up, and where it lands. */
const CHOP_RAISED = 0.375;
const CHOP_LANDS = 0.75;
/**
 * How far through the recorded chop the body is, `since` seconds after a swing began, and how much of it shows. It goes by the
 * same clock as `swingAt`: raised as the mallet's wound up, folded over just as it lands, and back up straight as it comes up.
 */
export function chopAt(since: number): { at: number; shows: number } {
  if (!(since >= 0) || since >= SWING_LASTS) return { at: 0, shows: 0 };
  if (since < WIND_UP) {
    const t = since / WIND_UP;
    return { at: CHOP_RAISED * t, shows: t * t * (3 - 2 * t) };
  }
  if (since < STRIKE) return { at: CHOP_RAISED + (CHOP_LANDS - CHOP_RAISED) * ((since - WIND_UP) / (STRIKE - WIND_UP)) ** 2, shows: 1 };
  if (since < REST_THERE) return { at: CHOP_LANDS + (1 - CHOP_LANDS) * ((since - STRIKE) / (REST_THERE - STRIKE)), shows: 1 };
  return { at: 1, shows: swingAt(since) };
}
