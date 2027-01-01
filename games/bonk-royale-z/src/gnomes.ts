import { floorAt, pushOut } from './arena.ts';
import type { Arena } from './arena.ts';
import { findWay, GRAVITY, isGrounded, JUMP, WALK_SPEED } from './physics.ts';
import type { Body } from './physics.ts';
import { TICK_MS } from './shared.ts';
import type { PickupKind } from './shared.ts';
import { isGnomeGone } from './smash.ts';

/**
 * The Suburbs' surprise: in some Suburbs games the garden gnomes on the lawns come alive partway
 * through the fight. A handful hop off their spots and waddle after the nearest people, slower
 * than walking. One that reaches you pops in a burst of confetti with a squeaky boop, for a little
 * damage and a small knock back. They can be shot, and pop in confetti too, sometimes leaving a
 * small pickup. After a while the rest give up and freeze back into lawn ornaments where they
 * stand. The server decides all of it; `Match` runs it, stops shots on them and does the damage.
 */

// Change these to tune the gnomes. Times are in seconds.
/** How often a Suburbs game has an uprising. Other maps never do. */
export const GNOME_CHANCE = 1 / 3;
/** It starts at a random moment in this stretch of the fight: never in the first 30 s. */
export const GNOME_WINDOW: [number, number] = [30, 200];
/** How many come alive: somewhere in this range, if the lawns have that many. */
export const GNOME_COUNT: [number, number] = [6, 10];
/** They wake on lawns at least this far from everyone, so nobody is popped the moment it starts. */
export const GNOME_AWAY = 12;
/** How long they take to hop off their spots before they start waddling. */
export const GNOME_WAKE = 1.2;
/** How high they hop off their spots, as an upward speed. */
export const GNOME_HOP = 5;
/** As a share of a person's walking speed: slow, so you can always walk away. */
export const GNOME_SPEED = 0.5;
/** They only chase people within this distance. Anyone further off, they stand and wait. */
export const GNOME_SIGHT = 80;
/** From its feet to the tip of its hat, and how wide it is for bumping into things. */
export const GNOME_HEIGHT = 0.95;
export const GNOME_RADIUS = 0.35;
/** How wide it is to a shot: a little generous, because they're small. */
export const GNOME_HIT_RADIUS = 0.55;
/** How much shooting pops one. An SMG takes 2 hits; a shotgun blast or a sniper, one. */
export const GNOME_HP = 15;
/** It pops on anyone whose middle is this close to its middle. */
export const GNOME_REACH = 1.2;
/** Popping on someone does this much. Shield and armor take it as usual. */
export const GNOME_DAMAGE = 15;
/** How fast its pop knocks you back, and how high. It dies away like the sasquatch's. */
export const GNOME_SHOVE = 8;
export const GNOME_SHOVE_UP = 3;
/** The rest give up and freeze back into lawn ornaments this long after they wake. */
export const GNOME_LASTS = 45;
/** How often a shot gnome leaves a pickup, and how likely each kind is. */
export const GNOME_DROP_CHANCE = 0.4;
export const GNOME_DROP_KINDS: [PickupKind, number][] = [['health', 3], ['shield', 3], ['armor', 2]];

const DT = TICK_MS / 1000;

/** 0 hopping off its spot, 1 waddling after someone, 2 frozen back into an ornament. */
export type GnomeMode = 0 | 1 | 2;

export interface Gnome extends Body {
  /** Which of the map's gnome spots it came from. */
  id: number;
  yaw: number;
  mode: GnomeMode;
  hp: number;
  since: number;
  /** Which way it's waddling, and when it next looks for someone. */
  heading: number | null;
  nextThought: number;
  /** Where it was on recent ticks, newest last, for checking shots back in time. */
  past: [number, number, number][];
}

/** Someone it can chase. */
interface Prey { id: string; x: number; y: number; z: number; alive: boolean; gliding: boolean }

interface Circle { x: number; z: number; r: number }

/** Picks a moment for the uprising, or Infinity if this game has none. Only the Suburbs ever has one. */
export function gnomeMoment(kind: string, random: () => number): number {
  if (kind !== 'suburbs' || random() >= GNOME_CHANCE) return Infinity;
  return GNOME_WINDOW[0] + random() * (GNOME_WINDOW[1] - GNOME_WINDOW[0]);
}

/**
 * The gnomes that come alive: taking turns, each person still in gets the nearest lawn gnome to
 * them that's inside the safe zone and not too close to anyone. If that doesn't make enough,
 * the rest come from anywhere in the zone, nearest the middle first.
 */
export function wakeGnomes(arena: Arena, zone: Circle, prey: Prey[], now: number, random: () => number): Gnome[] {
  const want = GNOME_COUNT[0] + Math.floor(random() * (GNOME_COUNT[1] - GNOME_COUNT[0] + 1));
  const people = prey.filter((p) => p.alive);
  const inZone = arena.gnomes.map((g, i) => ({ ...g, i })).filter((g) => Math.hypot(g.x - zone.x, g.z - zone.z) <= zone.r && !isGnomeGone(arena, g.i));
  const apart = (g: { x: number; z: number }) => people.every((p) => Math.hypot(p.x - g.x, p.z - g.z) >= GNOME_AWAY);
  const free = inZone.filter(apart);
  const picked: typeof inZone = [];
  const take = (g: (typeof inZone)[number]) => {
    picked.push(g);
    free.splice(free.indexOf(g), 1);
  };
  for (let round = 0; picked.length < want && free.length > 0 && people.length > 0 && round < want; round++) {
    for (const p of people) {
      if (picked.length >= want || free.length === 0) break;
      const near = (g: { x: number; z: number }) => Math.hypot(g.x - p.x, g.z - p.z);
      take(free.reduce((best, g) => (near(g) < near(best) ? g : best)));
    }
  }
  const rest = inZone.filter((g) => !picked.includes(g) && apart(g))
    .sort((a, b) => Math.hypot(a.x - zone.x, a.z - zone.z) - Math.hypot(b.x - zone.x, b.z - zone.z));
  for (const g of rest) {
    if (picked.length >= want) break;
    picked.push(g);
  }
  return picked.map((g) => ({
    id: g.i, x: g.x, y: floorAt(arena, g.x, g.z, 0), z: g.z, vy: GNOME_HOP, yaw: g.yaw, mode: 0, hp: GNOME_HP, since: now,
    heading: null, nextThought: now + GNOME_WAKE, past: [],
  }));
}

/**
 * One tick of a gnome: hopping off its spot, or waddling after the nearest person who has
 * landed. Returns who it reaches this tick, if anyone: then it pops, and `Match` removes it.
 */
export function moveGnome<P extends Prey>(arena: Arena, g: Gnome, prey: P[], now: number): P | null {
  if (g.mode === 2) return null;
  if (g.mode === 0) {
    step(arena, g, 0, 0);
    if (now - g.since < GNOME_WAKE) return null;
    g.mode = 1;
  }
  if (now >= g.nextThought) {
    g.nextThought = now + 0.3;
    let best: P | null = null;
    let bestFar = GNOME_SIGHT;
    for (const p of prey) {
      if (!p.alive || p.gliding) continue;
      const far = Math.hypot(p.x - g.x, p.z - g.z);
      if (far < bestFar) {
        best = p;
        bestFar = far;
      }
    }
    g.heading = best && bestFar > 0.3 ? Math.atan2(best.x - g.x, best.z - g.z) : null;
  }
  let dx = 0;
  let dz = 0;
  if (g.heading !== null) {
    const way = findWay(arena, g, g.heading);
    dx = Math.sin(way.heading) * GNOME_SPEED;
    dz = Math.cos(way.heading) * GNOME_SPEED;
    if (way.hop && isGrounded(arena, g)) g.vy = JUMP;
    g.yaw = way.heading;
  }
  step(arena, g, dx, dz);
  return prey.find((p) => p.alive && !p.gliding && Math.hypot(p.x - g.x, p.z - g.z) < GNOME_REACH
    && p.y < g.y + GNOME_HEIGHT && p.y + 1.8 > g.y) ?? null;
}

/** Keeps the gnomes from piling up in one spot as they crowd round someone. */
export function spreadOut(gnomes: Gnome[]): void {
  const gap = GNOME_RADIUS * 2;
  for (let i = 0; i < gnomes.length; i++) {
    for (let j = i + 1; j < gnomes.length; j++) {
      const a = gnomes[i]!;
      const b = gnomes[j]!;
      if (a.mode === 2 || b.mode === 2) continue;
      const far = Math.hypot(b.x - a.x, b.z - a.z);
      if (far >= gap) continue;
      const [ux, uz] = far > 1e-3 ? [(b.x - a.x) / far, (b.z - a.z) / far] : [1, 0];
      const push = (gap - far) / 2;
      a.x -= ux * push;
      a.z -= uz * push;
      b.x += ux * push;
      b.z += uz * push;
    }
  }
}

/** Gives up: frozen where it stands, as a lawn ornament again. */
export function freeze(g: Gnome): void {
  g.mode = 2;
  g.heading = null;
}

/** What a shot gnome leaves behind, if anything. */
export function gnomeDrop(random: () => number): PickupKind | null {
  if (random() >= GNOME_DROP_CHANCE) return null;
  const total = GNOME_DROP_KINDS.reduce((sum, [, w]) => sum + w, 0);
  let roll = random() * total;
  return GNOME_DROP_KINDS.find(([, w]) => (roll -= w) < 0)?.[0] ?? 'health';
}

/** Waddles like a person, but smaller. */
function step(arena: Arena, g: Gnome, dx: number, dz: number): void {
  g.x += dx * WALK_SPEED * DT;
  g.z += dz * WALK_SPEED * DT;
  pushOut(arena, g, GNOME_RADIUS);
  const floor = floorAt(arena, g.x, g.z, g.y);
  g.vy -= GRAVITY * DT;
  g.y += g.vy * DT;
  if (g.y <= floor) {
    g.y = floor;
    g.vy = 0;
  }
}
