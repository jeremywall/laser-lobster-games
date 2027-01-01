import { floorAt, isFree, isInside, restAt, steepAt } from './arena.ts';
import type { Arena } from './arena.ts';
import type { Rest } from './lean.ts';

/**
 * The Forest's magic mushroom ring: in some Forest games a fairy ring of giant glowing mushrooms
 * pops up in a clearing partway through the fight, stays for about 90 s, then shrinks back into
 * the ground. "Magic" as in fairy tales: the big ones are bouncy, and the little ones make you
 * tiny or giant for a while.
 *
 * - Big mushrooms (bounce caps): walk or fall onto one and it springs you up, softer than a
 *   bounce pad but high enough to clear the trees, then your parachute opens as after a pad.
 * - Small mushrooms: walk over one to eat it. It makes you tiny or giant for SIZE_LASTS seconds,
 *   then grows back after SMALL_REGROW while the ring lasts.
 *
 * The server decides all of it. Your own browser bounces you off the caps straight away, the same
 * way as the server (see stepFlight in physics.ts), and walks you at your size's speed.
 */

// Change these to tune the mushrooms. Times are in seconds.
/** How often a Forest game has them. Other maps never do. */
export const MUSHROOM_CHANCE = 1 / 3;
/** They sprout at a random moment in this stretch of the fight: never in the first 30 s. */
export const MUSHROOM_WINDOW: [number, number] = [30, 200];
/** How long they take to pop up. Caps bounce and small ones can be eaten once they're fully up. */
export const MUSHROOM_SPROUT = 1;
/** From sprouting until they start shrinking back into the ground. */
export const MUSHROOM_LASTS = 90;
/** How long they take to shrink away. */
export const MUSHROOM_SHRINK = 2;
/** How far the ring's mushrooms stand from its middle. */
export const RING_RADIUS = 9;
/** How many big and small mushrooms, taking turns round the ring. */
export const CAP_COUNT = 6;
export const SMALL_COUNT = 6;
/** The ring goes somewhere in the safe zone, at least this far from everyone if there's room. */
export const RING_AWAY = 25;

/** A cap bounces anyone whose middle comes within this of its stem, from the ground up to its top. */
export const CAP_RADIUS = 1.8;
/** How high a cap's top is. A bounce starts from there. */
export const CAP_TOP = 1.4;
/**
 * How fast a cap throws you up: you top out CAP_LAUNCH² / (2 × GRAVITY) above the cap, about 14,
 * over the treetops. A bounce pad throws you about twice as high.
 */
export const CAP_LAUNCH = 26;

/** How wide a big mushroom's cap is drawn, and a small one's, from the middle out. A stem is about a third of that. */
export const CAP_WIDE = [CAP_RADIUS + 0.2, 0.38] as const;
export const STEM_WIDE = [CAP_WIDE[0] * 0.32, CAP_WIDE[1] * 0.35] as const;
/** How a mushroom stands here. They lean with the slope they're on. */
export const shroomAt = (a: Pick<Arena, 'hills'>, { x, z }: { x: number; z: number }, kind: ShroomKind = 0): Rest => restAt(a, x, z, STEM_WIDE[kind] * 2, STEM_WIDE[kind] * 2, { round: true });
/**
 * How high the top of a big mushroom's cap is at (x, z), or null if that's further from its middle than a bounce reaches, and
 * `wide` more. So it bounces you where it's drawn, leaning or not.
 */
export function capTopAt(a: Pick<Arena, 'hills'>, c: { x: number; z: number }, x: number, z: number, wide = 0): number | null {
  const [dx, dz] = [x - c.x, z - c.z];
  if (Math.hypot(dx, dz) > CAP_RADIUS + wide + CAP_TOP) return null;
  const { y, up } = shroomAt(a, c);
  // From the middle of its top, across its slant.
  const [mx, mz] = [dx - up[0] * CAP_TOP, dz - up[2] * CAP_TOP];
  const rise = -(mx * up[0] + mz * up[2]) / up[1];
  return Math.hypot(mx, mz, rise) < CAP_RADIUS + wide ? y + up[1] * CAP_TOP + rise : null;
}
/** Whether something with its foot at `y` is at a cap whose top is this high there: up on it, or walking into it. */
export const isAtCap = (top: number | null, y: number): top is number => top !== null && y <= top + 0.05 && y >= top - CAP_TOP - 0.5;

/** How close you must get to eat a small mushroom. */
export const EAT_REACH = 1.6;
/** An eaten small mushroom grows back this long after, while the ring lasts. */
export const SMALL_REGROW = 20;

/** How long being tiny or giant lasts. Eating another starts it over, with a new roll. */
export const SIZE_LASTS = 15;
/** 0 normal size, 1 tiny, 2 giant. */
export type Size = 0 | 1 | 2;
export const TINY: Size = 1;
export const GIANT: Size = 2;
/** How big you are, as a share of normal. Your hit box (height and width) and eyes go with it. */
export const SIZE_SCALE: Record<Size, number> = { 0: 1, 1: 0.5, 2: 2 };
/** How fast you walk, sprint and slide, as a share of normal: tiny is nippy, giant takes bigger steps. */
export const SIZE_SPEED: Record<Size, number> = { 0: 1, 1: 1.15, 2: 1.1 };
/** How much your shots do, as a share of normal: tiny shots are weaker. */
export const SIZE_DEALS: Record<Size, number> = { 0: 1, 1: 0.6, 2: 1 };
/** How much hurts you, as a share of normal: giants are tough. The zone still hurts everyone the same. */
export const SIZE_TAKES: Record<Size, number> = { 0: 1, 1: 1, 2: 0.5 };

/** 0 a big mushroom (a bounce cap), 1 a small one to eat. */
export type ShroomKind = 0 | 1;

export interface Shroom {
  id: number;
  kind: ShroomKind;
  x: number;
  /** The ground at its foot. */
  y: number;
  z: number;
  /** A small one that's been eaten is back at this many seconds into the fight. 0 while it's there. */
  backAt: number;
}

/** Ground steeper than this (rise over run) isn't a good place for a mushroom. */
const RING_STEEP = 0.4;

interface Circle { x: number; z: number; r: number; nx: number; nz: number; nr: number }

/** Seconds into the fight that the ring sprouts, or Infinity if this game has none. Only the Forest ever has one. */
export function mushroomMoment(kind: string, random: () => number): number {
  if (kind !== 'forest' || random() >= MUSHROOM_CHANCE) return Infinity;
  return MUSHROOM_WINDOW[0] + random() * (MUSHROOM_WINDOW[1] - MUSHROOM_WINDOW[0]);
}

/** Where round the ring each mushroom goes, as [kind, x, z] from its middle, big and small taking turns. */
export function ringSpots(): [ShroomKind, number, number][] {
  const count = CAP_COUNT + SMALL_COUNT;
  const spots: [ShroomKind, number, number][] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const kind: ShroomKind = i % 2 === 0 && i / 2 < CAP_COUNT ? 0 : 1;
    spots.push([kind, Math.sin(a) * RING_RADIUS, Math.cos(a) * RING_RADIUS]);
  }
  return spots;
}

/**
 * The ring of mushrooms: in a clearing in the safe zone, off the steep side of any big hill and
 * away from everyone if there's room.
 * Any spot that lands on a tree trunk or a rock is left out.
 */
export function sproutRing(arena: Arena, zone: Circle, people: readonly { x: number; z: number; alive: boolean }[], random: () => number): Shroom[] {
  const alive = people.filter((p) => p.alive);
  const apart = (x: number, z: number) => Math.min(Infinity, ...alive.map((p) => Math.hypot(p.x - x, p.z - z)));
  const spots = ringSpots();
  const fits = (cx: number, cz: number) => spots.filter(([, dx, dz]) => isInside(arena, cx + dx, cz + dz, 3)
    && isFree(arena, cx + dx, cz + dz, 1.2) && steepAt(arena, cx + dx, cz + dz) < RING_STEEP).length;
  const reach = Math.max(0, Math.min(zone.r, zone.nr + 20) * 0.8 - RING_RADIUS);
  let best = { x: zone.nx, z: zone.nz };
  let bestScore = -Infinity;
  for (let tries = 0; tries < 60; tries++) {
    const a = random() * Math.PI * 2;
    const out = Math.sqrt(random()) * reach;
    const x = zone.nx + Math.sin(a) * out;
    const z = zone.nz + Math.cos(a) * out;
    // Most of all a clearing, then away from people.
    const score = fits(x, z) * 100 + Math.min(RING_AWAY, apart(x, z));
    if (score > bestScore) {
      best = { x, z };
      bestScore = score;
    }
  }
  const shrooms: Shroom[] = [];
  spots.forEach(([kind, dx, dz], id) => {
    const x = best.x + dx;
    const z = best.z + dz;
    if (!isInside(arena, x, z, 3) || !isFree(arena, x, z, 1.2)) return;
    shrooms.push({ id, kind, x, y: floorAt(arena, x, z, 0), z, backAt: 0 });
  });
  return shrooms;
}

/**
 * How far up the mushrooms are, `since` seconds after they sprouted: 0 to 1 over MUSHROOM_SPROUT,
 * 1 until MUSHROOM_LASTS, then back to 0 over MUSHROOM_SHRINK.
 */
export function grownAt(since: number): number {
  if (!(since > 0)) return 0;
  if (since < MUSHROOM_SPROUT) return since / MUSHROOM_SPROUT;
  if (since < MUSHROOM_LASTS) return 1;
  return Math.max(0, 1 - (since - MUSHROOM_LASTS) / MUSHROOM_SHRINK);
}

/** Whether the mushrooms are fully up, `since` seconds after they sprouted: only then do caps bounce and small ones get eaten. */
export const areUp = (since: number) => since >= MUSHROOM_SPROUT && since < MUSHROOM_LASTS;

/** Whether they're all gone, `since` seconds after they sprouted. */
export const areGone = (since: number) => since >= MUSHROOM_LASTS + MUSHROOM_SHRINK;

/** Tiny or giant, half and half. */
export const rollSize = (random: () => number): Size => (random() < 0.5 ? TINY : GIANT);

/** Reads a size from a state, treating anything odd as normal. */
export const sizeOf = (n: number | undefined): Size => (n === 1 || n === 2 ? n : 0);
