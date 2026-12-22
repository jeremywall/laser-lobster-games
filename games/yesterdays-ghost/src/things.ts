import type { Block, Mansion, Openings, RoomId, Spot } from './house.ts';
import { TICK_MS } from './shared.ts';
import type { HouseView } from './shared.ts';
import {
  CHANDELIER_SECONDS, CHANDELIER_WARNS, LIGHTS_SECONDS, PASSAGE_SECONDS, PLATE_REACH, TRAP_CREAKS, TRAP_SECONDS, USE_REACH,
} from './tuning.ts';

/**
 * What people and ghosts can set off in a mansion, and what it's doing at any moment. Where everything is in each
 * mansion is in mansions.ts.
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
  /** A bookcase that swings open: number `passage` in the mansion's `bookcases`. */
  | { kind: 'passage'; passage: number }
  /** A switch that puts one room's lights out. */
  | { kind: 'lights'; room: RoomId }
);
export type ThingKind = Thing['kind'];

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

/** A mansion with nothing going off. */
export const quiet = ({ plates, things }: Mansion): HouseView => ({ vault: false, plates: plates.map(() => false), things: things.map(() => IDLE) });

/** Which passages are open, going by what every thing is doing. */
export const openingsOf = ({ bookcases, things }: Mansion, house: HouseView): Openings => ({
  vault: house.vault,
  passages: bookcases.map((_, i) => things.some((t, n) => t.kind === 'passage' && t.passage === i && isGoing(house.things[n]))),
});

/** Whether someone here could use a thing. Never through a wall. */
export const canReach = (mansion: Mansion, at: Spot, thing: Thing, reach = USE_REACH) =>
  Math.hypot(at.x - thing.x, at.z - thing.z) <= reach && thing.rooms.includes(mansion.roomAt(at));

/** The nearest thing someone here could use, by number, or null. */
export function thingNear(mansion: Mansion, at: Spot): number | null {
  let best: number | null = null;
  let nearest = Infinity;
  mansion.things.forEach((thing, i) => {
    const far = Math.hypot(at.x - thing.x, at.z - thing.z);
    if (far >= nearest || !canReach(mansion, at, thing)) return;
    [best, nearest] = [i, far];
  });
  return best;
}

/** Whether a spot is somewhere treasure mustn't start: over a trapdoor, or on a plate or the way out of a trapdoor. */
export const isTaken = ({ plates, things }: Mansion, at: Spot) =>
  plates.some((p) => Math.hypot(at.x - p.x, at.z - p.z) < 1)
  || things.some((t) => t.kind === 'trapdoor'
    && (Math.hypot(at.x - t.out.x, at.z - t.out.z) < 1 || (at.x > t.hole.x0 - 0.3 && at.x < t.hole.x1 + 0.3 && at.z > t.hole.z0 - 0.3 && at.z < t.hole.z1 + 0.3)));

/** Where the crowns in the vault start: in a row, or two rows if there are more than three. */
export function crownSpots({ vaultTurned }: Mansion, count: number): Spot[] {
  const rows = count > 3 ? 2 : 1;
  const across = Math.ceil(count / rows);
  return Array.from({ length: count }, (_, i) => {
    const row = Math.floor(i / across);
    const here = row === rows - 1 ? count - across * row : across;
    const [x, z] = [((i % across) - (here - 1) / 2) * 0.75, rows > 1 ? (row - 0.5) * 0.7 : 0];
    return vaultTurned ? { x: z, z: x } : { x, z };
  });
}
