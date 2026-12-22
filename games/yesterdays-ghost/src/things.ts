import { bookcases, HALF_Z, roomAt, WALL_Z } from './house.ts';
import type { Block, Openings, RoomId, Spot } from './house.ts';
import { TICK_MS } from './shared.ts';
import type { HouseView } from './shared.ts';
import {
  CHANDELIER_SECONDS, CHANDELIER_WARNS, LIGHTS_SECONDS, PASSAGE_SECONDS, PLATE_REACH, TRAP_CREAKS, TRAP_SECONDS, USE_REACH,
} from './tuning.ts';

/**
 * Everything in the house that people and ghosts can set off: where it is, and what it's doing at any moment.
 * There are two of each, on opposite sides of the house, so no front door has the best of them.
 */

export const ticksIn = (seconds: number) => Math.round((seconds * 1000) / TICK_MS);

interface Handle extends Spot {
  /** Where you can use it from. */
  rooms: readonly RoomId[];
}
export type Thing = Handle & (
  /** A lever that opens a hole in the floor. Anyone who falls in pops out at `out`. */
  | { kind: 'trapdoor'; hole: Block; out: Spot }
  /** A rope that drops a chandelier, which hangs over `at`. */
  | { kind: 'chandelier'; at: Spot }
  /** A bookcase that swings open: number `passage` in `bookcases` (house.ts). */
  | { kind: 'passage'; passage: number }
  /** A switch that puts one room's lights out. */
  | { kind: 'lights'; room: RoomId }
);
export type ThingKind = Thing['kind'];

const HOLE = 0.75;
/** One thing, and the same again on the opposite side of the house. */
const both = (make: (side: 1 | -1, i: number) => Thing): Thing[] => [make(1, 0), make(-1, 1)];

export const things: readonly Thing[] = [
  // In the hall, either side of the vault. Each sends people to the far side of the house.
  ...both((s) => ({
    kind: 'trapdoor', x: -3.4 * s, z: -2.45 * s, rooms: ['hall'],
    hole: { x0: -2.85 * s - HOLE, x1: -2.85 * s + HOLE, z0: -HOLE, z1: HOLE }, out: { x: 10.8 * s, z: -5.9 * s },
  })),
  ...both((s) => ({
    kind: 'chandelier', x: -5.1 * s, z: 2.45 * s, rooms: [s === 1 ? 'music' : 'bedroom'], at: { x: -5.7 * s, z: 0 },
  })),
  ...both((s, i) => ({
    kind: 'passage', x: -5.7 * s, z: -WALL_Z * s, rooms: s === 1 ? ['library', 'music'] : ['playroom', 'bedroom'], passage: i,
  })),
  ...both((s) => ({
    kind: 'lights', x: 5.6 * s, z: (0.4 - HALF_Z) * s, rooms: [s === 1 ? 'bathroom' : 'greenhouse'], room: s === 1 ? 'bathroom' : 'greenhouse',
  })),
];

/** The two floor plates. The vault is open while there's someone on both, and they're too far apart for one person. */
export const plates: readonly Spot[] = [{ x: 3.1, z: -4 }, { x: -3.1, z: 4 }];
export const isOnPlate = (at: Spot, plate: Spot) => Math.hypot(at.x - plate.x, at.z - plate.z) <= PLATE_REACH;

/** How long each kind goes for, in ticks. */
export const LASTS: Record<ThingKind, number> = {
  trapdoor: ticksIn(TRAP_SECONDS), chandelier: ticksIn(CHANDELIER_SECONDS), passage: ticksIn(PASSAGE_SECONDS), lights: ticksIn(LIGHTS_SECONDS),
};
/** How many ticks after it's set off something happens to the people there. */
export const TRAP_OPENS = ticksIn(TRAP_CREAKS);
export const CHANDELIER_LANDS = ticksIn(CHANDELIER_WARNS);

/** Not going off. Otherwise it's how many ticks ago it was set off. */
export const IDLE = -1;
export const isGoing = (ticks: number | undefined) => ticks !== undefined && ticks !== IDLE;

/** Which passages are open, going by what every thing is doing. */
export const openingsOf = (house: HouseView): Openings => ({
  vault: house.vault,
  passages: bookcases.map((_, i) => things.some((t, n) => t.kind === 'passage' && t.passage === i && isGoing(house.things[n]))),
});

/** Whether someone here could use a thing. Never through a wall. */
export const canReach = (at: Spot, thing: Thing, reach = USE_REACH) =>
  Math.hypot(at.x - thing.x, at.z - thing.z) <= reach && thing.rooms.includes(roomAt(at));

/** The nearest thing someone here could use, by number, or null. */
export function thingNear(at: Spot): number | null {
  let best: number | null = null;
  things.forEach((thing, i) => {
    if (!canReach(at, thing)) return;
    if (best === null || Math.hypot(at.x - thing.x, at.z - thing.z) < Math.hypot(at.x - things[best]!.x, at.z - things[best]!.z)) best = i;
  });
  return best;
}

/** Whether a spot is somewhere treasure mustn't start: over a trapdoor, or on a plate or the way out of a trapdoor. */
export const isTaken = (at: Spot) =>
  plates.some((p) => Math.hypot(at.x - p.x, at.z - p.z) < 1)
  || things.some((t) => t.kind === 'trapdoor'
    && (Math.hypot(at.x - t.out.x, at.z - t.out.z) < 1 || (at.x > t.hole.x0 - 0.3 && at.x < t.hole.x1 + 0.3 && at.z > t.hole.z0 - 0.3 && at.z < t.hole.z1 + 0.3)));

/** Where the crowns in the vault start: in a row, or two rows if there are more than three. */
export function crownSpots(count: number): Spot[] {
  const rows = count > 3 ? 2 : 1;
  const across = Math.ceil(count / rows);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / across);
    const here = row === rows - 1 ? count - across * row : across;
    return { x: ((i % across) - (here - 1) / 2) * 0.75, z: rows > 1 ? (row - 0.5) * 0.7 : 0 };
  });
}

