import { clearLane } from './history.ts';
import type { Ground, History } from './history.ts';
import { angleTo, clamp } from './physics.ts';
import type { Body, Drive } from './physics.ts';

/**
 * A simple driver that follows the track and goes round whatever's in the way. Mowers that have
 * finished use it to roll on out of everyone's way, and the tests use it to drive whole races.
 */
export function steerTo(b: Body, x: number, z: number): number {
  // Steering right makes yaw smaller.
  return clamp(-angleTo(b.yaw, Math.atan2(x - b.x, z - b.z)) * 2.4, -1, 1);
}

export interface Plan {
  /** Take the shortcut if it's open. */
  cut?: boolean;
  /** Which spots to mow on the way, by number. The rest are left alone. */
  mow?: ReadonlySet<number>;
}

const AHEAD = 20;

export function autoDrive(b: Body, s: number, ground: Ground, history: History, { cut = false, mow = new Set() }: Plan = {}): Drive {
  const { course } = ground;
  const { spots, track } = course;
  const inside = track.locateCut(b.x, b.z);
  // From a little before the shortcut leaves the track, until it's back.
  if (cut && ground.open && track.gap(s, track.cut.s0) < 34 && track.gap(s, track.cut.s1) > 4) {
    const near = track.gap(s, track.cut.s0) > 0 && inside.d < 4 ? 4 : inside.d;
    const d = near + 14;
    const sapling = spots[course.sapling]!;
    const mowing = mow.has(course.sapling);
    const keep = ground.age === sapling.age && !history[course.sapling] && !mowing;
    const past = d - (track.cut.from + sapling.s);
    const side = Math.abs(past) > 16 ? 0 : mowing ? sapling.side : keep ? -Math.sign(sapling.side) * 3 : 0;
    const goal = track.cutPoint(d, side);
    return { steer: steerTo(b, goal.x, goal.z), gas: b.speed > 24 ? 0 : 1, drift: false };
  }
  let lane = clearLane(ground, s);
  let nearest = Infinity;
  spots.forEach((spot, i) => {
    if (spot.kind === 'sapling' || spot.age !== ground.age || history[i]) return;
    const away = track.gap(s, spot.s);
    if (away < -4 || away > 45 || away > nearest) return;
    nearest = away;
    if (mow.has(i)) lane = spot.side - Math.sign(spot.side) * 2;
    else lane = -Math.sign(spot.side) * (spot.kind === 'hedge' ? 8 : 5);
  });
  const goal = track.pointAt(s + AHEAD, lane);
  return { steer: steerTo(b, goal.x, goal.z), gas: 1, drift: false };
}
