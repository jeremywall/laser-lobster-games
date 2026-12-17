import { pushOut, SHORE } from './arena.ts';
import type { Arena } from './arena.ts';
import { RADIUS } from './physics.ts';

/**
 * The Island's surprise wave: in some Island games a siren sounds and a big wave appears on the
 * horizon on one side. It rolls in and sweeps right across the island to the far beach, washing
 * anyone it catches along with it and dumping them in a tumbling heap where it stops. It does no
 * damage. Anyone standing high enough (up a hill, on a big rock, a hut roof or the lighthouse)
 * stays dry. Then the water drains away. The server decides all of it; `Match` runs it.
 *
 * The wave's front is a straight line across the island. `along` measures how far something is
 * towards the side the wave comes from, so the front starts far out at sea and its `along` falls
 * as it rolls inland.
 */

// Change these to tune the tsunami. Times are in seconds, distances in units from the middle.
/** How often an Island game has a tsunami. Other maps never do. */
export const TSUNAMI_CHANCE = 1 / 3;
/** It starts at a random moment in this stretch of the fight, while the beach is still worth being on. */
export const TSUNAMI_WINDOW: [number, number] = [30, 150];
/** It appears this far out on the horizon (the shore is at 200)... */
export const TSUNAMI_FAR = 340;
/** ...and takes this long to reach the shore: the warning. */
export const TSUNAMI_WARNING = 10;
/** It sweeps right across the island and stops on the far beach, this far in from the far shore (the sand is 38 deep). */
export const TSUNAMI_STOP = 20;
/** It crosses the land as fast as it hit the shore, then slows to a stop over its last this far. */
export const TSUNAMI_SLOW = 40;
/** Anyone whose feet are this high or higher stays dry. A person is 1.8 tall. */
export const TSUNAMI_DEPTH = 2;
/** How long the water takes to drain away once the wave has stopped. */
export const TSUNAMI_DRAIN = 4;
/** Being carried, you ride just ahead of the front by this much. */
export const TSUNAMI_RIDE = 0.8;
/** Snagged on something (a hut, a tree) and left this far behind the front, the wave lets you go. */
export const TSUNAMI_LOSE = 3;
/** Dumped at the end: thrown up this fast, and you can't move for this long while you tumble. */
export const TSUNAMI_POP = 5;
export const TSUNAMI_TUMBLE = 1.2;

/** How fast it comes in over the sea: from the horizon to the shore in TSUNAMI_WARNING. */
export const TSUNAMI_SPEED = (TSUNAMI_FAR - SHORE) / TSUNAMI_WARNING;
/** Where the front stops, as an `along`: on the far beach, across the island from where it came in. */
export const TSUNAMI_END = -(SHORE - TSUNAMI_STOP);
/** How far it rolls over the land, from the shore to where it stops. */
export const TSUNAMI_REACH = SHORE - TSUNAMI_END;
/** How long it rolls over the land at TSUNAMI_SPEED before it starts slowing down. */
export const TSUNAMI_STEADY = (TSUNAMI_REACH - TSUNAMI_SLOW) / TSUNAMI_SPEED;
/** How long it rolls over the land in all: steadily, then slowing to a stop over TSUNAMI_SLOW. */
export const TSUNAMI_LAND = TSUNAMI_STEADY + (2 * TSUNAMI_SLOW) / TSUNAMI_SPEED;
/** From the siren until the water has drained away. */
export const TSUNAMI_LASTS = TSUNAMI_WARNING + TSUNAMI_LAND + TSUNAMI_DRAIN;

/** 0 coming in over the sea, 1 rolling over the land, 2 draining away, 3 over. */
export type TsunamiStage = 0 | 1 | 2 | 3;

export interface Tsunami {
  /** Which side it comes from: the way from the middle towards it, as a yaw. */
  side: number;
  /** When the siren sounded, in seconds into the fight. */
  since: number;
}

/** Picks a moment for the tsunami, or Infinity if this game has none. Only the Island ever has one. */
export function tsunamiMoment(kind: string, random: () => number): number {
  if (kind !== 'island' || random() >= TSUNAMI_CHANCE) return Infinity;
  return TSUNAMI_WINDOW[0] + random() * (TSUNAMI_WINDOW[1] - TSUNAMI_WINDOW[0]);
}

/** How far something is towards the side the wave comes from. */
export function along(side: number, x: number, z: number): number {
  return x * Math.sin(side) + z * Math.cos(side);
}

/** Where it is this long after the siren. */
export function tsunamiStage(since: number): TsunamiStage {
  if (since < TSUNAMI_WARNING) return 0;
  if (since < TSUNAMI_WARNING + TSUNAMI_LAND) return 1;
  if (since < TSUNAMI_LASTS) return 2;
  return 3;
}

/**
 * Where the front is this long after the siren, as an `along`. It comes in steadily over the sea
 * and on across the land at the same speed, then slows to a stop at TSUNAMI_END on the far beach,
 * and stays there while the water drains.
 */
export function frontAt(since: number): number {
  if (since <= 0) return TSUNAMI_FAR;
  if (since < TSUNAMI_WARNING + TSUNAMI_STEADY) return TSUNAMI_FAR - TSUNAMI_SPEED * since;
  const t = Math.min(1, (since - TSUNAMI_WARNING - TSUNAMI_STEADY) / (TSUNAMI_LAND - TSUNAMI_STEADY));
  return TSUNAMI_END + TSUNAMI_SLOW * (1 - t) * (1 - t);
}

/**
 * Whether the wave, with its front here, catches something standing here: low down, right at the
 * front. The water left behind the front is only shallow, so stepping into it later is safe.
 */
export function isCaught(side: number, front: number, b: { x: number; y: number; z: number }): boolean {
  const at = along(side, b.x, b.z);
  return b.y < TSUNAMI_DEPTH && at >= front - TSUNAMI_RIDE && at <= front + TSUNAMI_LOSE;
}

/**
 * Washes something along with the front: anything behind where it rides is pushed up to there,
 * a little at a time so it can't slip through a wall, and out of walls and trees as it goes.
 * Returns false, without moving it, once it's snagged so far behind that the wave lets go.
 */
export function carry(arena: Arena, b: { x: number; y: number; z: number }, side: number, front: number, radius = RADIUS): boolean {
  const ride = front - TSUNAMI_RIDE;
  const behind = along(side, b.x, b.z) - ride;
  if (behind > TSUNAMI_LOSE) return false;
  if (behind <= 0) return true;
  const steps = Math.ceil(behind / CARRY_STEP);
  for (let i = 0; i < steps; i++) {
    b.x -= (Math.sin(side) * behind) / steps;
    b.z -= (Math.cos(side) * behind) / steps;
    pushOut(arena, b, radius);
  }
  return true;
}

/** The most `carry` moves something before pushing it out of walls again. */
const CARRY_STEP = 0.4;

/** Picks the side it comes from: anywhere round the island. */
export function tsunamiSide(random: () => number): number {
  return random() * Math.PI * 2 - Math.PI;
}
