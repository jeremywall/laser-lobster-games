import { isFree, nearestFree } from './arena.ts';
import type { Arena, Box } from './arena.ts';
import type { PickupKind } from './shared.ts';

/**
 * The City's surprise visitor: in some City games a pigeon the size of a building swoops in and
 * lands on the edge of a rooftop, cooing. Every so often it flaps, and the gust blows anyone
 * nearby sideways (a push, never damage). Shoot it enough and it panics and flies off, dropping
 * a pile of loot on the street below where it sat. Otherwise it leaves by itself after a minute.
 * The server decides all of it; `Match` runs it, stops shots on it and does the pushing.
 */

// Change these to tune the pigeon. Times are in seconds.
/** How often a City game has one. Other maps never do. */
export const PIGEON_CHANCE = 1 / 3;
/** It turns up at a random moment in this stretch of the fight: never in the first 30 s. */
export const PIGEON_WINDOW: [number, number] = [30, 200];
/** How long it takes to swoop in and land, and to fly off again. */
export const PIGEON_ARRIVE = 4;
export const PIGEON_LEAVE = 4;
/** How far away (and how high above its roof) it swoops in from, and flies off to. */
export const PIGEON_FLY_FROM = 120;
export const PIGEON_FLY_UP = 50;
/** If nobody scares it off, it leaves by itself this long after landing. */
export const PIGEON_STAYS = 60;
/** It only lands on buildings between these heights, from the foot of their walls. */
export const PIGEON_ROOFS: [number, number] = [6, 32];
/** It picks a roof within this distance of someone still in, if there is one in the safe zone. */
export const PIGEON_NEAR = 70;
/** From its feet to the top of its head, and how wide it is to shots. A building is 6 to 37 tall. */
export const PIGEON_HEIGHT = 9;
export const PIGEON_RADIUS = 3.2;
/** How much shooting scares it off. An SMG takes about 5 s alone; a few friends, much less. */
export const PIGEON_HP = 400;
/** Seconds between flaps, picked at random in this range each time. */
export const PIGEON_FLAP_EVERY: [number, number] = [4, 7];
/** It lifts its wings this long before the gust, so you can see it coming... */
export const PIGEON_FLAP_WARN = 0.6;
/** ...and the whole flap takes this long. */
export const PIGEON_FLAP_LASTS = 1.4;
/** The gust reaches this far from its middle, counting height too. */
export const PIGEON_GUST_REACH = 32;
/**
 * How fast the gust pushes you when you're right next to it, fading to nothing at
 * PIGEON_GUST_REACH. It dies away like the sasquatch's knock back: up close you slide about
 * PIGEON_GUST / SQUATCH_SHOVE_FADE (12) units, and from the street below its roof several.
 */
export const PIGEON_GUST = 60;
/** How many pickups it drops when it panics, and how likely each kind is. */
export const PIGEON_LOOT = 6;
export const PIGEON_LOOT_KINDS: [PickupKind, number][] = [
  ['health', 3], ['shield', 3], ['armor', 2], ['shotgun', 1], ['sniper', 1], ['rpg', 1], ['bubble', 0.7],
];
/** How far out from the wall the loot lands. */
const LOOT_OUT = 3;

/** 0 swooping in, 1 perched and cooing, 2 flapping, 3 panicking and flying off, 4 leaving by itself. */
export type PigeonStage = 0 | 1 | 2 | 3 | 4;

interface Point { x: number; y: number; z: number }

export interface Pigeon extends Point {
  /** Which way it faces: out over the street. */
  yaw: number;
  stage: PigeonStage;
  hp: number;
  /** Where it sits: on the roof, just in from the edge. */
  perch: Point;
  /** Where it swoops in from, or where it's flying off to. */
  far: Point;
  /** Where the loot lands: on the ground below the edge it sits on. */
  loot: { x: number; z: number };
  /** When the stage began, when it landed, and when it next flaps. */
  since: number;
  landedAt: number;
  nextFlap: number;
  /** Whether this flap's gust has gone out yet. */
  gusted: boolean;
  /** Where it was on recent ticks, newest last, for checking shots back in time. */
  past: [number, number, number][];
}

interface Circle { nx: number; nz: number; nr: number }

/** Picks a moment for the pigeon, or Infinity if this game has none. Only the City ever has one. */
export function pigeonMoment(kind: string, random: () => number): number {
  if (kind !== 'city' || random() >= PIGEON_CHANCE) return Infinity;
  return PIGEON_WINDOW[0] + random() * (PIGEON_WINDOW[1] - PIGEON_WINDOW[0]);
}

/** Whether the pigeon is somewhere shots can hit it: anywhere but flying off. */
export const isHittable = (p: Pigeon) => p.stage <= 2;

/**
 * Where it lands: a building inside the next safe circle, near someone if it can, on the edge
 * that faces the middle of the circle and has open ground below it. Null if the map has no
 * buildings tall enough.
 */
export function perchFor(
  arena: Arena, zone: Circle, people: { x: number; z: number }[], random: () => number,
): { perch: Point; yaw: number; loot: { x: number; z: number } } | null {
  const tall = (b: Box) => b.h - (b.y ?? 0);
  const roofs = arena.boxes.filter((b) => b.look === 'building' && tall(b) >= PIGEON_ROOFS[0] && tall(b) <= PIGEON_ROOFS[1]);
  if (roofs.length === 0) return null;
  const mid = (b: Box) => ({ x: (b.x0 + b.x1) / 2, z: (b.z0 + b.z1) / 2 });
  const fromZone = (b: Box) => Math.hypot(mid(b).x - zone.nx, mid(b).z - zone.nz);
  let inside = roofs.filter((b) => fromZone(b) <= Math.max(20, zone.nr * 0.85));
  // A tiny circle may have no building in it: the nearest one will do.
  if (inside.length === 0) inside = [roofs.reduce((a, b) => (fromZone(b) < fromZone(a) ? b : a))];
  const near = inside.filter((b) => people.some((p) => Math.hypot(p.x - mid(b).x, p.z - mid(b).z) < PIGEON_NEAR));
  const pool = near.length > 0 ? near : inside;
  const b = pool[Math.floor(random() * pool.length)]!;
  const { x: cx, z: cz } = mid(b);

  // The four edges, each with its middle and the way out from it.
  const edges = [
    { x: b.x1, z: cz, ox: 1, oz: 0 }, { x: b.x0, z: cz, ox: -1, oz: 0 },
    { x: cx, z: b.z1, ox: 0, oz: 1 }, { x: cx, z: b.z0, ox: 0, oz: -1 },
  ];
  const [tx, tz] = [zone.nx - cx, zone.nz - cz];
  const toward = Math.hypot(tx, tz) > 1 ? [tx, tz] : [Math.sin(random() * 7), Math.cos(random() * 7)];
  const open = edges.filter((e) => isFree(arena, e.x + e.ox * (LOOT_OUT + 1), e.z + e.oz * (LOOT_OUT + 1), 2));
  const best = (open.length > 0 ? open : edges)
    .map((e) => ({ e, score: e.ox * toward[0]! + e.oz * toward[1]! }))
    .sort((a, c) => c.score - a.score)[0]!.e;
  const perch = { x: best.x - best.ox * 1.2, y: b.h, z: best.z - best.oz * 1.2 };
  const loot = nearestFree(arena, best.x + best.ox * LOOT_OUT, best.z + best.oz * LOOT_OUT, 0.8);
  return { perch, yaw: Math.atan2(best.ox, best.oz), loot };
}

/** The pigeon, starting to swoop in from high up behind its roof. Null if there's nowhere to land. */
export function arrive(arena: Arena, zone: Circle, people: { x: number; z: number }[], now: number, random: () => number): Pigeon | null {
  const spot = perchFor(arena, zone, people, random);
  if (!spot) return null;
  const { perch, yaw, loot } = spot;
  const far = {
    x: perch.x - Math.sin(yaw) * PIGEON_FLY_FROM, y: perch.y + PIGEON_FLY_UP, z: perch.z - Math.cos(yaw) * PIGEON_FLY_FROM,
  };
  return {
    ...far, yaw, stage: 0, hp: PIGEON_HP, perch, far, loot, since: now, landedAt: Infinity, nextFlap: Infinity, gusted: false, past: [],
  };
}

const between = (random: () => number, [min, max]: [number, number]) => min + random() * (max - min);
const mix = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });

/**
 * One tick of the pigeon. Returns 'gust' on the tick its flap blows, 'gone' once it has flown
 * out of sight, and null otherwise.
 */
export function movePigeon(p: Pigeon, now: number, random: () => number): 'gust' | 'gone' | null {
  const t = (now - p.since) / (p.stage === 0 ? PIGEON_ARRIVE : PIGEON_LEAVE);
  if (p.stage === 0) {
    // Gliding down, slowing as it lands.
    Object.assign(p, mix(p.far, p.perch, 1 - (1 - Math.min(1, t)) ** 2));
    if (t >= 1) {
      Object.assign(p, { x: p.perch.x, y: p.perch.y, z: p.perch.z, stage: 1, since: now, landedAt: now });
      p.nextFlap = now + between(random, PIGEON_FLAP_EVERY);
    }
    return null;
  }
  if (p.stage >= 3) {
    // Speeding up as it goes.
    Object.assign(p, mix(p.perch, p.far, Math.min(1, t) ** 2));
    return t >= 1 ? 'gone' : null;
  }
  if (now - p.landedAt >= PIGEON_STAYS) {
    leave(p, now, 4);
    return null;
  }
  if (p.stage === 1 && now >= p.nextFlap) Object.assign(p, { stage: 2, since: now, gusted: false });
  if (p.stage !== 2) return null;
  if (now - p.since >= PIGEON_FLAP_LASTS) {
    Object.assign(p, { stage: 1, since: now, nextFlap: now + between(random, PIGEON_FLAP_EVERY) });
    return null;
  }
  if (!p.gusted && now - p.since >= PIGEON_FLAP_WARN) {
    p.gusted = true;
    return 'gust';
  }
  return null;
}

/** Off it goes, forward over the street and up: 3 if it panicked, 4 if it just got bored. */
export function leave(p: Pigeon, now: number, stage: 3 | 4): void {
  const from = { x: p.x, y: p.y, z: p.z };
  const far = {
    x: from.x + Math.sin(p.yaw) * PIGEON_FLY_FROM, y: from.y + PIGEON_FLY_UP + 10, z: from.z + Math.cos(p.yaw) * PIGEON_FLY_FROM,
  };
  Object.assign(p, { stage, since: now, perch: from, far });
}

/** How fast its gust pushes someone this far from its middle: strongest up close, nothing past PIGEON_GUST_REACH. */
export function gustAt(distance: number): number {
  if (distance >= PIGEON_GUST_REACH) return 0;
  return PIGEON_GUST * (1 - Math.max(0, distance) / PIGEON_GUST_REACH);
}

/** The pile it drops when it panics: PIGEON_LOOT random pickups. */
export function pigeonLoot(random: () => number): PickupKind[] {
  const total = PIGEON_LOOT_KINDS.reduce((sum, [, w]) => sum + w, 0);
  return Array.from({ length: PIGEON_LOOT }, () => {
    let roll = random() * total;
    return PIGEON_LOOT_KINDS.find(([, w]) => (roll -= w) < 0)?.[0] ?? 'health';
  });
}
