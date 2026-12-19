/**
 * Whether a shot goes in. The server rolls it once, when the shot is let go, from how close to the
 * meter's peak it was let go, how far out it was, how close a defender's claws were, and being on
 * fire. Everything here works on plain numbers, so the tests can check the odds.
 */
import { ARC, DUNK_METER_SPAN, DUNK_PERFECT_WINDOW, METER_PEAK, METER_SPAN, PERFECT_WINDOW } from './shared.ts';

/** Inside this, a shot is a layup: the easiest kind short of a dunk. */
export const LAYUP_RANGE = 2.4;
/** The odds before timing, by kind of shot. */
export const DUNK_ODDS = 0.92;
export const LAYUP_ODDS = 0.78;
/** A mid-range shot at the layup range, dropping by MID_DROP each unit out to the arc. */
export const MID_ODDS = 0.62;
export const MID_DROP = 0.035;
/** A three at the arc, dropping by DEEP_DROP each unit further out. */
export const THREE_ODDS = 0.46;
export const DEEP_DROP = 0.06;
/** A perfect release adds this, and the worst timing keeps only TIMING_FLOOR of the odds. */
export const PERFECT_BONUS = 0.3;
export const TIMING_FLOOR = 0.15;
/** A defender this close takes off up to CONTEST_MOST of the odds, the closer the more. */
export const CONTEST_RANGE = 2.2;
export const CONTEST_MOST = 0.5;
/** Being on fire takes away this share of the chance of missing. */
export const FIRE_HELP = 0.55;
export const LEAST_ODDS = 0.02;
export const MOST_ODDS = 0.97;

export interface ShotInput {
  /** Seconds shoot was held. */
  hold: number;
  /** From the hoop, on the floor. */
  distance: number;
  /** The nearest defender, from the shooter. */
  defender: number;
  dunk: boolean;
  onFire: boolean;
}

/** How well the meter was timed, 0 (way off) to 1 (right on the peak), and whether that's perfect. */
export function timing(hold: number, dunk: boolean): { quality: number; perfect: boolean } {
  const off = Math.abs(hold - METER_PEAK);
  const span = dunk ? DUNK_METER_SPAN : METER_SPAN;
  return { quality: Math.max(0, 1 - off / span), perfect: off <= (dunk ? DUNK_PERFECT_WINDOW : PERFECT_WINDOW) };
}

/** The odds of a shot before the timing, defence and fire. */
export function baseOdds(distance: number, dunk: boolean): number {
  if (dunk) return DUNK_ODDS;
  if (distance <= LAYUP_RANGE) return LAYUP_ODDS;
  if (distance <= ARC) return MID_ODDS - (distance - LAYUP_RANGE) * MID_DROP;
  return Math.max(0.05, THREE_ODDS - (distance - ARC) * DEEP_DROP);
}

/** The chance this shot goes in, 0 to 1. */
export function makeChance(shot: ShotInput): number {
  const { quality, perfect } = timing(shot.hold, shot.dunk);
  let odds = baseOdds(shot.distance, shot.dunk);
  odds = perfect ? odds + PERFECT_BONUS : odds * (TIMING_FLOOR + (1 - TIMING_FLOOR) * quality);
  if (shot.defender < CONTEST_RANGE) odds *= 1 - CONTEST_MOST * (1 - shot.defender / CONTEST_RANGE);
  if (shot.onFire) odds += (1 - odds) * FIRE_HELP;
  return Math.max(LEAST_ODDS, Math.min(MOST_ODDS, odds));
}
