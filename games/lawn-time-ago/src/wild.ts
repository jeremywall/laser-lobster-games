import { SPOTS } from './history.ts';
import type { Ground } from './history.ts';
import { pointAt } from './track.ts';
import { HALF_WIDTH, MOWER_RADIUS, VINE_REACH, VINE_STRETCH, VINE_SWING, VINE_THICK, WANDER_SECONDS, WANDER_SWING } from './tuning.ts';

/**
 * What moves on the track by itself: whatever came out of the dinosaur nest, and the mystery
 * weed's vines. Where they are depends only on the time since the age began, so browsers work it
 * out for themselves and nothing has to be sent.
 */

export const NEST = SPOTS.findIndex((p) => p.kind === 'nest');
export const WEED = SPOTS.findIndex((p) => p.kind === 'weed');

export interface Animal {
  /** Which way they're all going: 1 is right, -1 left, and in between while they turn round. */
  facing: number;
  /** How far along the track from the nest it is, how far to the right of the middle, and how big around. */
  along: number;
  side: number;
  r: number;
}

/** Each one's place among them: how far along the track, how far across, and how big around. */
const PARTY: readonly (readonly [along: number, across: number, r: number])[][] = [
  // A herd of three.
  [[0, 0, 1.7], [3, -3.6, 1.4], [-2.4, 3.4, 1.4]],
  // A dragon, from nose to tail.
  [[0, 3.6, 1.2], [0, 1, 1.8], [0, -1.8, 1.6], [0, -4.2, 0.9]],
  // A coop on wheels, and its chickens.
  [[0, 0, 1.9], [2.6, 2.6, 0.8], [-2.4, 3.2, 0.8], [2.2, -3, 0.8], [-2.6, -2.6, 0.8]],
];
/** Which of those it is, one to four ages after the nest. */
export const partyFor = (nest: number) => Math.min(nest, PARTY.length) - 1;

/** Where the wanderers are, `clock` seconds into the age. */
export function animals(ground: Ground, clock: number): Animal[] {
  if (ground.nest === 0) return [];
  const turn = (clock / WANDER_SECONDS) * Math.PI * 2;
  const middle = Math.sin(turn) * WANDER_SWING;
  // They take over a second to turn round, so nothing ever jumps across the track.
  const facing = Math.max(-1, Math.min(1, Math.cos(turn) * 4));
  return PARTY[partyFor(ground.nest)]!.map(([along, across, r]) => ({ facing, along, side: middle + across * facing, r }));
}

/** How far to the right of the middle the wanderers stretch, from the leftmost to the rightmost. */
export function animalSpan(ground: Ground, clock: number): [number, number] | null {
  const all = animals(ground, clock);
  if (all.length === 0) return null;
  return [Math.min(...all.map((a) => a.side - a.r)), Math.max(...all.map((a) => a.side + a.r))];
}

export interface Vine {
  /** Where it comes out of the ground at the edge, as places along and across the track. */
  s: number;
  side: number;
  /** Which way it points, from straight across the track, and how long it is. */
  swing: number;
  long: number;
  /** Where its two ends are on the map. */
  from: { x: number; z: number };
  to: { x: number; z: number };
}

/** How far along the track each vine is from the weed. */
const VINES = [-7, 0, 7];

/** The vines, once the weed's in charge: three, across a bit under half of the track. */
export function vines(ground: Ground, clock: number): Vine[] {
  if (ground.weed < 4) return [];
  const spot = SPOTS[WEED]!;
  const edge = Math.sign(spot.side) * HALF_WIDTH;
  return VINES.map((along, i) => {
    const swing = Math.sin(clock * 0.9 + i * 1.9) * VINE_SWING;
    const long = VINE_REACH + Math.sin(clock * 0.6 + i * 2.6) * VINE_STRETCH;
    const s = spot.s + along;
    const from = pointAt(s, edge);
    const tip = pointAt(s, edge - Math.sign(edge) * Math.cos(swing) * long);
    const ahead = Math.sin(swing) * long;
    return { s, side: edge, swing, long, from, to: { x: tip.x + Math.sin(tip.yaw) * ahead, z: tip.z + Math.cos(tip.yaw) * ahead } };
  });
}

/** Which of them a mower is touching, if any. */
export function touching(ground: Ground, clock: number, x: number, z: number): 'animal' | 'vine' | null {
  if (ground.nest > 0) {
    const spot = SPOTS[NEST]!;
    const here = pointAt(spot.s, 0);
    // Miles away most of the time.
    if (Math.hypot(x - here.x, z - here.z) < HALF_WIDTH * 2) {
      for (const a of animals(ground, clock)) {
        const at = pointAt(spot.s + a.along, a.side);
        if (Math.hypot(x - at.x, z - at.z) < a.r + MOWER_RADIUS * 0.8) return 'animal';
      }
    }
  }
  for (const v of vines(ground, clock)) {
    const [dx, dz] = [v.to.x - v.from.x, v.to.z - v.from.z];
    const t = Math.max(0, Math.min(1, ((x - v.from.x) * dx + (z - v.from.z) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(x - v.from.x - dx * t, z - v.from.z - dz * t) < VINE_THICK) return 'vine';
  }
  return null;
}
