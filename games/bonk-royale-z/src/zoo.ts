import { floorAt, groundAt, isFree, isInside, pushOut, slopeBelow } from './arena.ts';
import type { Arena } from './arena.ts';
import { NOWHERE } from './lean.ts';
import { findWay, GRAVITY, isGrounded, JUMP, RADIUS, WALK_SPEED } from './physics.ts';
import type { Body } from './physics.ts';
import { TICK_MS } from './shared.ts';

/**
 * The Suburbs' and the City's surprise: in some games a few animals escape from the zoo and run
 * through the yards and streets for a minute. An ostrich zig-zags about fast, a kangaroo bounds
 * along and over fences, and a gorilla lumbers slowly. They don't attack, and nothing can hurt
 * them: they just bump into anyone in their way, and shooting one makes it run off another way.
 * The server decides all of it; `Match` runs them, stops shots on them and does the bumping.
 */

// Change these to tune the zoo animals. Times are in seconds.
/** How often a Suburbs or City game has them. Other maps never do. */
export const ZOO_CHANCE = 1 / 4;
/** The maps they can turn up on. */
export const ZOO_MAPS: readonly string[] = ['suburbs', 'city'];
/** They break out at a random moment in this stretch of the fight: never in the first 30 s. */
export const ZOO_WINDOW: [number, number] = [30, 200];
/** How long they're on the loose before the zookeepers round them up. */
export const ZOO_LASTS = 60;
/** They burst in at a spot at least this far from everyone, if the safe zone has room. */
export const ZOO_AWAY = 30;
/** How long they stand where they burst in (the ostrich flaps, the gorilla beats its chest) before they run. */
export const ZOO_BURST = 1.2;
/** Each picks a new way to go every so often, somewhere in this range. */
export const ZOO_TURN_EVERY: [number, number] = [3, 6];
/** They head back toward the middle of the next circle if they get this far outside the safe circle. */
export const ZOO_ZONE_SLACK = 4;
/** Shot, one runs off away from the shooter this much faster, for this long. */
export const ZOO_SPOOK_PACE = 1.5;
export const ZOO_SPOOK_FOR = 2;
/** After bumping someone, it can't bump the same person again for this long. */
export const ZOO_BUMP_AGAIN = 1.2;
/** A bump never knocks anyone out: it leaves them at least this much health. */
export const ZOO_LEAVES = 1;

/** The animals, in the order they come. Their index is their id. */
export const ZOO_KINDS = ['ostrich', 'kangaroo', 'gorilla'] as const;
export type ZooKind = (typeof ZOO_KINDS)[number];

export interface AnimalSpec {
  /** From its feet to the top of its head, and how wide it is, for bumping and for shots. */
  height: number;
  radius: number;
  /** As a share of a person's walking speed (people walk at 9 a second). */
  speed: number;
  /** A bump does this much, shield and armor first, and never knocks anyone out. */
  damage: number;
  /** How fast a bump knocks you back across the ground (it fades like the sasquatch's), and how high. */
  shove: number;
  shoveUp: number;
}

export const ANIMALS: Record<ZooKind, AnimalSpec> = {
  // Fast, so you can't outrun it, but it zig-zags and only gives you a nudge.
  ostrich: { height: 2.4, radius: 0.6, speed: 1.6, damage: 4, shove: 10, shoveUp: 3 },
  // Bounds along at about walking pace, hopping over fences, and kicks you away.
  kangaroo: { height: 2, radius: 0.6, speed: 1.05, damage: 6, shove: 13, shoveUp: 4 },
  // Slow but strong: it tosses you up and away.
  gorilla: { height: 2.3, radius: 0.95, speed: 0.6, damage: 10, shove: 16, shoveUp: 10 },
};

/** The ostrich swerves this far either side of the way it's going... */
export const OSTRICH_ZIG = 0.6;
/** ...switching sides this often. */
export const OSTRICH_ZIG_EVERY = 0.45;
/** The kangaroo hops this fast every time it lands: about 2 high, clearing fences (1.25) and cars. */
export const KANGAROO_HOP = 10;

const DT = TICK_MS / 1000;

/** 0 bursting in, 1 running about, 2 spooked (shot), running off fast. */
export type AnimalMode = 0 | 1 | 2;

export interface Animal extends Body {
  /** Index into ZOO_KINDS. */
  id: number;
  kind: ZooKind;
  yaw: number;
  mode: AnimalMode;
  /** The way it means to go, when it next picks another, and when a spook wears off. */
  heading: number;
  nextTurn: number;
  spookedUntil: number;
  /** Who it bumped, and when they can be bumped again. */
  bumped: Map<string, number>;
  /** Where it was on recent ticks, newest last, for checking shots back in time. */
  past: [number, number, number][];
}

/** Someone it can bump into. */
interface Prey { id: string; x: number; y: number; z: number; alive: boolean; gliding: boolean }

interface Circle { x: number; z: number; r: number; nx: number; nz: number; nr: number }

/** Picks a moment for the breakout, or Infinity if this game has none. Only the Suburbs and the City ever have one. */
export function zooMoment(kind: string, random: () => number): number {
  if (!ZOO_MAPS.includes(kind) || random() >= ZOO_CHANCE) return Infinity;
  return ZOO_WINDOW[0] + random() * (ZOO_WINDOW[1] - ZOO_WINDOW[0]);
}

/** The animals, bursting in together at an open spot inside the zone, as far from everyone as it can find. */
export function breakOut(arena: Arena, zone: Circle, prey: Prey[], now: number, random: () => number): Animal[] {
  const people = prey.filter((p) => p.alive);
  const apart = (x: number, z: number) => Math.min(Infinity, ...people.map((p) => Math.hypot(p.x - x, p.z - z)));
  const reach = Math.max(10, Math.min(zone.r, zone.nr + 20) * 0.85);
  let spot = { x: zone.nx, z: zone.nz };
  let best = -1;
  for (let tries = 0; tries < 40; tries++) {
    const a = random() * Math.PI * 2;
    const out = Math.sqrt(random()) * reach;
    const x = zone.nx + Math.sin(a) * out;
    const z = zone.nz + Math.cos(a) * out;
    if (!isInside(arena, x, z, 4) || !isFree(arena, x, z, 2.5)) continue;
    const far = apart(x, z);
    if (far > best) {
      spot = { x, z };
      best = far;
    }
    if (far >= ZOO_AWAY && tries >= 10) break;
  }
  // They fan out from the spot, each its own way.
  const turn = random() * Math.PI * 2;
  return ZOO_KINDS.map((kind, id) => {
    const heading = turn + (id * Math.PI * 2) / ZOO_KINDS.length;
    const x = spot.x + Math.sin(heading) * 1.5;
    const z = spot.z + Math.cos(heading) * 1.5;
    const animal: Animal = {
      id, kind, x, y: groundAt(arena, x, z), z, vy: 0, yaw: heading, mode: 0, heading, nextTurn: now + ZOO_BURST + 2,
      spookedUntil: 0, bumped: new Map(), past: [],
    };
    pushOut(arena, animal, ANIMALS[kind].radius);
    return animal;
  });
}

/**
 * One tick of an animal: standing where it burst in, or running about its own way. Returns who
 * it bumps into this tick: `Match` knocks them back.
 */
export function moveAnimal<P extends Prey>(
  arena: Arena, a: Animal, prey: P[], zone: Circle, now: number, since: number, random: () => number,
): P[] {
  const spec = ANIMALS[a.kind];
  if (a.mode === 0) {
    step(arena, a, 0, 0, spec.radius);
    if (now - since < ZOO_BURST) return [];
    a.mode = 1;
  }
  if (a.mode === 2 && now >= a.spookedUntil) a.mode = 1;

  // Too far outside the safe circle: back toward the middle of the next one.
  const out = Math.hypot(a.x - zone.x, a.z - zone.z) - zone.r;
  if (a.mode === 1 && out > ZOO_ZONE_SLACK) {
    a.heading = Math.atan2(zone.nx - a.x, zone.nz - a.z);
    a.nextTurn = now + 1;
  } else if (a.mode === 1 && now >= a.nextTurn) {
    // A new way to go, mostly onward, now and then right round.
    a.heading += (random() - 0.5) * Math.PI * 1.6;
    a.nextTurn = now + ZOO_TURN_EVERY[0] + random() * (ZOO_TURN_EVERY[1] - ZOO_TURN_EVERY[0]);
  }

  let want = a.heading;
  // The ostrich swerves from side to side as it runs.
  if (a.kind === 'ostrich') want += (Math.floor(now / OSTRICH_ZIG_EVERY) % 2 === 0 ? 1 : -1) * OSTRICH_ZIG;
  let way = want;
  let hop = false;
  if (a.kind === 'kangaroo') {
    // It bounds straight over anything low, and only goes round houses, walls and the like.
    const [ax, az] = [a.x + Math.sin(want) * 1.6, a.z + Math.cos(want) * 1.6];
    if (floorAt(arena, ax, az, 99) - a.y > KANGAROO_HOP ** 2 / (2 * GRAVITY) - 0.2) way = findWay(arena, a, want).heading;
  } else {
    const found = findWay(arena, a, want);
    way = found.heading;
    hop = found.hop;
  }
  // Steered round something, it keeps going that way, so it doesn't keep walking back into it.
  if (Math.abs(way - want) > 0.9) a.heading += way - want;
  const pace = spec.speed * (a.mode === 2 ? ZOO_SPOOK_PACE : 1);
  const grounded = isGrounded(arena, a);
  if (a.kind === 'kangaroo' && grounded) a.vy = KANGAROO_HOP;
  else if (hop && grounded) a.vy = JUMP;
  a.yaw = way;
  step(arena, a, Math.sin(way) * pace, Math.cos(way) * pace, spec.radius);

  // Anyone it runs into, who it hasn't just bumped.
  const bumped: P[] = [];
  for (const p of prey) {
    if (!p.alive || p.gliding || (a.bumped.get(p.id) ?? 0) > now) continue;
    if (Math.hypot(p.x - a.x, p.z - a.z) >= spec.radius + RADIUS + 0.15) continue;
    if (p.y >= a.y + spec.height || p.y + 1.8 <= a.y) continue;
    a.bumped.set(p.id, now + ZOO_BUMP_AGAIN);
    bumped.push(p);
  }
  return bumped;
}

/** Shot: it runs off, away from whoever shot it, a little to one side, for a couple of seconds. */
export function spook(a: Animal, from: { x: number; z: number }, now: number, random: () => number): void {
  if (a.mode === 0) return;
  const away = Math.hypot(a.x - from.x, a.z - from.z) > 0.1 ? Math.atan2(a.x - from.x, a.z - from.z) : a.heading + Math.PI;
  a.heading = away + (random() - 0.5) * 1.2;
  a.mode = 2;
  a.spookedUntil = now + ZOO_SPOOK_FOR;
  a.nextTurn = a.spookedUntil + 1;
}

/** Runs like a person, at its own size. */
function step(arena: Arena, a: Animal, dx: number, dz: number, radius: number): void {
  const standing = a.vy <= 0 && isGrounded(arena, a);
  a.x += dx * WALK_SPEED * DT;
  a.z += dz * WALK_SPEED * DT;
  pushOut(arena, a, radius);
  // Downhill, it follows the slope.
  const down = standing ? slopeBelow(arena, a.x, a.z, a.y) : NOWHERE;
  if (down > NOWHERE) a.y = down;
  const floor = floorAt(arena, a.x, a.z, a.y);
  a.vy -= GRAVITY * DT;
  a.y += a.vy * DT;
  if (a.y <= floor) {
    a.y = floor;
    a.vy = 0;
  }
}
