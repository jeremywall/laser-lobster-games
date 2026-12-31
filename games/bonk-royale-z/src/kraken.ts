import { groundAt, isInside, nearestFree, SHORE } from './arena.ts';
import type { Arena } from './arena.ts';

/**
 * The Island's surprise sea monster: in some Island games a kraken wakes under the island, and
 * its giant cartoon tentacles burst out of the water just off the beach at a few spots round the
 * island. Each one sways, rears up, and slams down onto the sand, hurting and knocking back
 * anyone it lands on. A shadow on the sand shows where each slam will land, so it can be dodged.
 * Shooting a tentacle enough makes it pull back under the water for a while. It reaches almost to
 * the middle of the island, and after a minute it goes back to sleep. The server decides all of it; `Match` runs
 * it, stops shots on the tentacles and does the hurting.
 */

// Change these to tune the kraken. Times are in seconds, distances in units from the middle.
/** How often an Island game has a kraken. Other maps never do. */
export const KRAKEN_CHANCE = 1 / 3;
/** It wakes at a random moment in this stretch of the fight, while the beach is still in the zone. */
export const KRAKEN_WINDOW: [number, number] = [30, 120];
/** How long it stays awake. Then every tentacle sinks and it's over. */
export const KRAKEN_LASTS = 60;
/** How many tentacles, spread round the island. */
export const KRAKEN_ARMS = 4;
/** How far each one comes up from the middle: just off the shore (the shore is at 200). */
export const KRAKEN_OUT = SHORE + 3;
/** Tentacles come up one after another, this far apart, when it wakes. */
export const KRAKEN_STAGGER = 0.7;
/** How long a tentacle takes to burst up out of the water, and to sink back under. */
export const KRAKEN_RISE = 1.2;
export const KRAKEN_SINK = 1;
/** Seconds it sways about between slams, picked at random in this range each time. */
export const KRAKEN_EVERY: [number, number] = [1.5, 3.5];
/** It rears up this long before it slams, with its shadow on the sand: the warning. */
export const KRAKEN_WARN = 1.4;
/** And lies on the sand this long after a slam, before lifting back up. */
export const KRAKEN_DOWN = 1.2;
/** How far from where it comes up a slam can land: right across the island, to almost the middle (it comes up 203 out). */
export const KRAKEN_REACH = 180;
/** A slam hurts anyone within this far of where it lands... */
export const KRAKEN_SLAM_RADIUS = 3;
/** ...whose feet are lower than this (a person is 1.8 tall, so big rocks are safe)... */
export const KRAKEN_SLAM_HIGH = 2.5;
/** ...this much... */
export const KRAKEN_DAMAGE = 30;
/** ...and knocks them back, away from it, this fast across the ground and this fast up. */
export const KRAKEN_SHOVE = 16;
export const KRAKEN_SHOVE_UP = 6;
/** How far off its aim at someone can be. */
export const KRAKEN_MISS = 1;
/** How much shooting makes a tentacle pull back under. An SMG takes about 2 s. */
export const KRAKEN_HP = 150;
/** Shot back under, it stays down this long before it comes up again. */
export const KRAKEN_HIDE = 12;
/** How tall a tentacle is to shots, from just under the water, and how wide. */
export const KRAKEN_HEIGHT = 40;
export const KRAKEN_RADIUS = 3;
/** Lying on the sand after a slam, its tip is this tall to shots. */
export const KRAKEN_TIP_HEIGHT = 1.6;
/** The bottom of a tentacle, under the water. */
export const KRAKEN_BOTTOM = -1;

/** 0 under the water, 1 rising, 2 swaying, 3 rearing up to slam, 4 lying on the sand after a slam, 5 sinking. */
export type TentacleMode = 0 | 1 | 2 | 3 | 4 | 5;

export interface Tentacle {
  id: number;
  /** Where it comes up out of the water. y is the water's surface, for aiming at it. */
  x: number;
  y: number;
  z: number;
  mode: TentacleMode;
  /** When this mode began, and when it ends (for under the water and swaying). */
  since: number;
  until: number;
  hp: number;
  /** Where its next slam lands, or last one landed. */
  tx: number;
  tz: number;
  /** How high the ground is there. */
  ty: number;
}

export interface Kraken {
  /** When it woke, in seconds into the fight. */
  since: number;
  tentacles: Tentacle[];
  /** Whether it's gone back to sleep: every tentacle is sinking, never to come back up. */
  sleeping: boolean;
}

/** Part of a tentacle that stops shots: a standing cylinder from (x, y, z) up `height`. */
export interface Part { x: number; y: number; z: number; height: number }

interface Person { x: number; y: number; z: number; alive: boolean; gliding?: boolean }

const between = (random: () => number, [min, max]: [number, number]) => min + random() * (max - min);

/** Picks a moment for the kraken, or Infinity if this game has none. Only the Island ever has one. */
export function krakenMoment(kind: string, random: () => number): number {
  if (kind !== 'island' || random() >= KRAKEN_CHANCE) return Infinity;
  return KRAKEN_WINDOW[0] + random() * (KRAKEN_WINDOW[1] - KRAKEN_WINDOW[0]);
}

/**
 * The kraken waking: KRAKEN_ARMS tentacles spread round the island, a little unevenly, all
 * still under the water, coming up one after another. `ids` gives each its id.
 */
export function wake(now: number, playTime: number, random: () => number, ids: () => number): Kraken {
  const turn = random() * Math.PI * 2;
  const tentacles = Array.from({ length: KRAKEN_ARMS }, (_, i): Tentacle => {
    const angle = turn + ((i + (random() - 0.5) * 0.5) / KRAKEN_ARMS) * Math.PI * 2;
    return {
      id: ids(), x: Math.sin(angle) * KRAKEN_OUT, y: 0, z: Math.cos(angle) * KRAKEN_OUT,
      mode: 0, since: now, until: now + i * KRAKEN_STAGGER, hp: KRAKEN_HP, tx: 0, tz: 0, ty: 0,
    };
  });
  return { since: playTime, tentacles, sleeping: false };
}

/** Whether shots can hit it: whenever it's up out of the water. */
export const isUp = (t: Pick<Tentacle, 'mode'>) => t.mode >= 1 && t.mode <= 4;

/**
 * The bits of it that stop shots: the part standing out of the water, and, while it lies on the
 * sand after a slam, its tip there too.
 */
export function partsOf(t: Pick<Tentacle, 'x' | 'z' | 'mode' | 'tx' | 'tz' | 'ty'>): Part[] {
  if (!isUp(t)) return [];
  if (t.mode === 4) {
    return [
      { x: t.x, y: KRAKEN_BOTTOM, z: t.z, height: KRAKEN_HEIGHT * 0.5 },
      { x: t.tx, y: t.ty, z: t.tz, height: KRAKEN_TIP_HEIGHT },
    ];
  }
  return [{ x: t.x, y: KRAKEN_BOTTOM, z: t.z, height: KRAKEN_HEIGHT }];
}

/**
 * How a tentacle lies after a slam: it bends from where it comes up, through a point high over the
 * island, down to its tip. It comes down steeper than any hill, so it arches over them rather than
 * going through. Only for show, but it's here so the tests can check that.
 */
export function slamArc(t: Pick<Tentacle, 'x' | 'z' | 'tx' | 'tz' | 'ty'>): { mid: [number, number, number]; tip: [number, number, number] } {
  const far = Math.hypot(t.tx - t.x, t.tz - t.z);
  return {
    mid: [t.x + (t.tx - t.x) * 0.4, KRAKEN_HEIGHT * 0.5 + far * 0.5, t.z + (t.tz - t.z) * 0.4],
    tip: [t.tx, t.ty + 0.45, t.tz],
  };
}

/**
 * Where its next slam lands: on someone low down within reach, if anyone is, give or take a
 * little. Otherwise a random spot within reach, toward the middle of the island and never up a hill.
 */
export function aimSlam(arena: Arena, t: Tentacle, people: Person[], random: () => number): { x: number; z: number } {
  const near = people.filter((p) => p.alive && !p.gliding && p.y < KRAKEN_SLAM_HIGH
    && Math.hypot(p.x - t.x, p.z - t.z) <= KRAKEN_REACH && isInside(arena, p.x, p.z));
  const turn = random() * Math.PI * 2;
  const target = near[Math.floor(random() * near.length)];
  if (target) {
    const miss = random() * KRAKEN_MISS;
    const x = target.x + Math.sin(turn) * miss;
    const z = target.z + Math.cos(turn) * miss;
    return isInside(arena, x, z, 1) ? { x, z } : { x: target.x, z: target.z };
  }
  let [x, z] = [0, 0];
  for (let tries = 0; tries < 12; tries++) {
    const inward = Math.atan2(-t.x, -t.z) + (random() - 0.5) * 1.2;
    const far = KRAKEN_REACH * (0.35 + 0.65 * random());
    x = t.x + Math.sin(inward) * far;
    z = t.z + Math.cos(inward) * far;
    if (groundAt(arena, x, z) < KRAKEN_SLAM_HIGH) break;
  }
  const out = Math.hypot(x, z);
  if (out > SHORE - 2) [x, z] = [(x * (SHORE - 2)) / out, (z * (SHORE - 2)) / out];
  return nearestFree(arena, x, z, 0.5);
}

/**
 * One tick of a tentacle. `sleeping` keeps it under the water once it's down. Returns 'slam' on
 * the tick it lands on the sand (at tx, tz), and null otherwise.
 */
export function moveTentacle(
  arena: Arena, t: Tentacle, people: Person[], now: number, sleeping: boolean, random: () => number,
): 'slam' | null {
  const to = (mode: TentacleMode, until = Infinity) => Object.assign(t, { mode, since: now, until });
  if (sleeping && (t.mode === 1 || t.mode === 2 || t.mode === 3 || t.mode === 4)) {
    to(5);
    return null;
  }
  switch (t.mode) {
    case 0:
      if (!sleeping && now >= t.until) {
        t.hp = KRAKEN_HP;
        to(1);
      }
      return null;
    case 1:
      if (now - t.since >= KRAKEN_RISE) to(2, now + between(random, KRAKEN_EVERY));
      return null;
    case 2:
      if (now >= t.until) {
        const spot = aimSlam(arena, t, people, random);
        [t.tx, t.ty, t.tz] = [spot.x, groundAt(arena, spot.x, spot.z), spot.z];
        to(3);
      }
      return null;
    case 3:
      if (now - t.since < KRAKEN_WARN) return null;
      to(4);
      return 'slam';
    case 4:
      if (now - t.since >= KRAKEN_DOWN) to(2, now + between(random, KRAKEN_EVERY));
      return null;
    case 5:
      if (now - t.since >= KRAKEN_SINK) to(0, sleeping ? Infinity : now + KRAKEN_HIDE);
      return null;
  }
}

/** Shot enough, it pulls back under the water, and comes up again KRAKEN_HIDE after it's under. */
export function retreat(t: Tentacle, now: number): void {
  Object.assign(t, { mode: 5, since: now, until: Infinity, hp: 0 });
}

/** A tentacle as browsers see it (see State.tentacles), for partsOf and slamArc. Browsers look the ground up themselves. */
export function fromView(arena: Pick<Arena, 'hills'>, [id, x, z, mode, , tx, tz]: readonly number[]): Pick<Tentacle, 'id' | 'x' | 'z' | 'mode' | 'tx' | 'tz' | 'ty'> {
  return { id: id!, x: x!, z: z!, mode: mode as TentacleMode, tx: tx!, tz: tz!, ty: groundAt(arena, tx!, tz!) };
}

/** Whether a slam landing here hits someone standing here. */
export function isSlammed(x: number, z: number, p: Person): boolean {
  return p.alive && p.y < KRAKEN_SLAM_HIGH && Math.hypot(p.x - x, p.z - z) <= KRAKEN_SLAM_RADIUS;
}
