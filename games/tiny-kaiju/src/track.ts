import { HALF_X, HALF_Z } from './town.ts';
import type { Spot } from './town.ts';
import { TRAIN_GAP } from './tuning.ts';

/** The model train's track: once round the edge of the table, with rounded corners. The browser uses the same code. */

const INSET = 0.68;
/** Tight enough to stay clear of the buildings on the corners. */
const CORNER = 0.8;
export const TRACK_X = HALF_X - INSET;
export const TRACK_Z = HALF_Z - INSET;

export interface OnTrack extends Spot { yaw: number }

const [longX, longZ] = [(TRACK_X - CORNER) * 2, (TRACK_Z - CORNER) * 2];
const BEND = (CORNER * Math.PI) / 2;
export const TRACK_LONG = longX * 2 + longZ * 2 + BEND * 4;

/** The spot this many meters round, from the middle of the back edge and off to the right, and which way the track goes there. */
export function trackAt(far: number): OnTrack {
  let left = (((far + longX / 2) % TRACK_LONG) + TRACK_LONG) % TRACK_LONG;
  // From the start of the back edge: a straight and then a bend, four times.
  let [x, z, yaw] = [-longX / 2, -TRACK_Z, Math.PI / 2];
  for (const long of [longX, longZ, longX, longZ]) {
    const along = Math.min(left, long);
    x += Math.sin(yaw) * along;
    z += Math.cos(yaw) * along;
    if (left <= long) return { x, z, yaw };
    left -= long;
    // Round the bend, always turning in toward the town.
    const turn = Math.min(left, BEND) / CORNER;
    const [cx, cz] = [x - Math.cos(yaw) * CORNER, z + Math.sin(yaw) * CORNER];
    yaw -= turn;
    [x, z] = [cx + Math.cos(yaw) * CORNER, cz - Math.sin(yaw) * CORNER];
    if (left <= BEND) return { x, z, yaw };
    left -= BEND;
  }
  return { x, z, yaw };
}

/** Which way is in toward the town from here. */
export const inward = ({ yaw }: OnTrack): Spot => ({ x: -Math.cos(yaw), z: Math.sin(yaw) });

const STEP = 0.4;
const spots = Array.from({ length: Math.ceil(TRACK_LONG / STEP) }, (_, i) => trackAt(i * STEP));

/** The nearest bit of track: how far round it is, and how far away. */
export function nearestTrack(at: Spot): { far: number; gap: number } {
  let best = { far: 0, gap: Infinity };
  spots.forEach((s, i) => {
    const gap = Math.hypot(s.x - at.x, s.z - at.z);
    if (gap < best.gap) best = { far: i * STEP, gap };
  });
  return best;
}

/** How far the engine still has to go to get to somewhere on the track. */
export const trackAhead = (engine: number, to: number) => (((to - engine) % TRACK_LONG) + TRACK_LONG) % TRACK_LONG;

/** Where part `i` of the train is: 0 is the engine, and the wagons follow. */
export const partAt = (engine: number, i: number) => trackAt(engine - i * TRAIN_GAP);
