import { floorAt, HALF, isInside, nearestFree, pushOut, SHORE, slopeBelow } from './arena.ts';
import type { Arena } from './arena.ts';
import { NOWHERE } from './lean.ts';
import { findWay, GRAVITY, WALK_SPEED } from './physics.ts';
import { TICK_MS } from './shared.ts';

/**
 * Chicken rain, on any map: in some games, partway through the fight, chickens come flapping down
 * out of the sky for a while, all over the safe circle. Once down they strut about clucking, and
 * bumping into one sends it flapping off, which does nothing to you. Some lay an egg after a few
 * seconds, and an egg is a grenade: it wobbles for a moment, then pops in a small blast. After a
 * while the chickens vanish in puffs of feathers. The server decides all of it; `Match` runs it and
 * does the eggs' damage. Chickens can't be shot: shots and rockets go straight through them.
 */

// Change these to tune the chicken rain. Times are in seconds.
/** How often a game has chicken rain. Any map can. */
export const CHICKEN_CHANCE = 1 / 4;
/** It starts at a random moment in this stretch of the fight: never in the first 40 s. */
export const CHICKEN_WINDOW: [number, number] = [40, 220];
/** How long chickens keep coming down. */
export const CHICKEN_RAIN = 20;
/** One more chicken comes down this often while it rains: about 30 in all. */
export const CHICKEN_EVERY = 0.65;
/** The most chickens about at once, to keep it smooth on phones. */
export const CHICKEN_MOST = 32;
/** They all vanish in puffs of feathers this long after the rain starts, a few at a time over CHICKEN_GOING. */
export const CHICKEN_LASTS = 45;
export const CHICKEN_GOING = 3;
/** How high above the ground they appear, and how fast they flap down. */
export const CHICKEN_FROM = 28;
export const CHICKEN_FALL = 6;
/** This share of them come down near someone (within CHICKEN_NEAR), so everyone sees some. The rest land anywhere in the safe circle. */
export const CHICKEN_NEAR_SHARE = 0.6;
export const CHICKEN_NEAR: [number, number] = [5, 30];
/** As a share of a person's walking speed: strutting about, and flapping off when bumped. */
export const CHICKEN_STRUT = 0.3;
export const CHICKEN_FLEE = 1.1;
/** From its feet to the top of its comb, and how wide it is for bumping into things. */
export const CHICKEN_HEIGHT = 0.6;
export const CHICKEN_RADIUS = 0.3;
/** A person whose middle comes this close sends it flapping, for this long, with a little hop. */
export const CHICKEN_BUMP = 1.1;
export const CHICKEN_FLAP = 0.9;
export const CHICKEN_HOP = 4;
/** How often a chicken lays an egg, and how long after landing it does. Each lays one at most. */
export const EGG_CHANCE = 0.35;
export const EGG_AFTER: [number, number] = [3, 8];
/** How long an egg wobbles before it pops. */
export const EGG_FUSE = 2.5;
/** An egg's blast: the most it does, right on top of it, and how far it reaches. Like a weak rocket. */
export const EGG_DAMAGE = 25;
export const EGG_BLAST = 3.5;
/** The most eggs wobbling at once. */
export const EGG_MOST = 8;

const DT = TICK_MS / 1000;

/** 0 flapping down out of the sky, 1 strutting about, 2 flapping off after being bumped. */
export type ChickenMode = 0 | 1 | 2;

export interface Chicken {
  id: number;
  x: number;
  y: number;
  z: number;
  vy: number;
  yaw: number;
  mode: ChickenMode;
  /** Which way it's strutting (null while it stands and pecks), and when it next changes its mind. */
  heading: number | null;
  nextThought: number;
  /** When it stops flapping off. */
  flapUntil: number;
  /** How long after landing it lays its egg: Infinity if it won't. */
  layIn: number;
  /** When it lays its egg: Infinity until it has landed, if it won't, or once it has. */
  layAt: number;
  /** When it vanishes in a puff of feathers. */
  goAt: number;
}

export interface Egg { id: number; x: number; y: number; z: number; popAt: number }

/** Someone who can bump into a chicken, or have a chicken land near them. */
interface Person { x: number; y: number; z: number; alive: boolean; gliding: boolean }

interface Circle { x: number; z: number; r: number }

/** Picks a moment for the chicken rain, or Infinity if this game has none. Any map can have it. */
export function chickenMoment(random: () => number): number {
  if (random() >= CHICKEN_CHANCE) return Infinity;
  return CHICKEN_WINDOW[0] + random() * (CHICKEN_WINDOW[1] - CHICKEN_WINDOW[0]);
}

/** Whether it's still raining chickens this long after it started. */
export const isRaining = (since: number) => since >= 0 && since < CHICKEN_RAIN;

/**
 * A new chicken, appearing up in the sky: near someone who has landed, or anywhere in the safe
 * circle, on open ground on the map. `since` is seconds since the rain started.
 */
export function dropChicken(arena: Arena, zone: Circle, people: Person[], id: number, now: number, since: number, random: () => number): Chicken {
  const landed = people.filter((p) => p.alive && !p.gliding);
  const edge = (arena.round ? SHORE : HALF) - 4;
  let x: number;
  let z: number;
  if (landed.length > 0 && random() < CHICKEN_NEAR_SHARE) {
    const p = landed[Math.floor(random() * landed.length)]!;
    const a = random() * Math.PI * 2;
    const far = CHICKEN_NEAR[0] + random() * (CHICKEN_NEAR[1] - CHICKEN_NEAR[0]);
    [x, z] = [p.x + Math.sin(a) * far, p.z + Math.cos(a) * far];
  } else {
    // Evenly over the part of the safe circle that's on the map.
    const r = Math.min(zone.r, edge * Math.SQRT2);
    for (let tries = 0; ; tries++) {
      const a = random() * Math.PI * 2;
      const far = Math.sqrt(random()) * r;
      [x, z] = [zone.x + Math.sin(a) * far, zone.z + Math.cos(a) * far];
      if (isInside(arena, x, z, 4) || tries >= 8) break;
    }
  }
  // Keep it in the safe circle, then find open ground.
  const out = Math.hypot(x - zone.x, z - zone.z);
  const room = Math.max(0, zone.r - 2);
  if (out > room) {
    x = zone.x + ((x - zone.x) / out) * room;
    z = zone.z + ((z - zone.z) / out) * room;
  }
  const spot = nearestFree(arena, x, z, CHICKEN_RADIUS);
  const lays = random() < EGG_CHANCE;
  const layIn = EGG_AFTER[0] + random() * (EGG_AFTER[1] - EGG_AFTER[0]);
  const goIn = CHICKEN_LASTS - since - random() * CHICKEN_GOING;
  return {
    id, x: spot.x, y: CHICKEN_FROM, z: spot.z, vy: -CHICKEN_FALL, yaw: random() * Math.PI * 2, mode: 0,
    heading: null, nextThought: 0, flapUntil: 0, layIn: lays ? layIn : Infinity, layAt: Infinity, goAt: now + goIn,
  };
}

/**
 * One tick of a chicken: flapping down, strutting about, or flapping off from whoever bumped it.
 * Returns 'egg' on the tick it lays its egg where it stands.
 */
export function moveChicken(arena: Arena, c: Chicken, people: Person[], now: number, random: () => number): 'egg' | null {
  if (c.mode === 0) {
    c.y += c.vy * DT;
    const floor = floorAt(arena, c.x, c.z, c.y);
    if (c.y > floor) return null;
    c.y = floor;
    c.vy = 0;
    c.mode = 1;
    c.layAt = now + c.layIn;
    c.nextThought = now;
    return null;
  }
  // Bumped by someone close: it flaps off away from them, with a little hop.
  const bumper = people.find((p) => p.alive && !p.gliding && Math.hypot(p.x - c.x, p.z - c.z) < CHICKEN_BUMP
    && p.y < c.y + CHICKEN_HEIGHT + 0.3 && p.y + 1.8 > c.y);
  if (bumper) {
    if (c.mode !== 2) c.vy = Math.max(c.vy, CHICKEN_HOP);
    scare(c, Math.atan2(c.x - bumper.x, c.z - bumper.z), now, false);
  }
  if (c.mode === 2 && now >= c.flapUntil) {
    c.mode = 1;
    c.nextThought = now;
  }
  if (c.mode === 1 && now >= c.nextThought) {
    // Strut somewhere, or stand and peck for a bit.
    c.heading = random() < 0.3 ? null : findWay(arena, c, random() * Math.PI * 2).heading;
    c.nextThought = now + 1 + random() * 2;
  }
  const speed = c.mode === 2 ? CHICKEN_FLEE : CHICKEN_STRUT;
  const standing = c.vy <= 0 && c.y - floorAt(arena, c.x, c.z, c.y) < 0.05;
  if (c.heading !== null) {
    c.yaw = c.heading;
    c.x += Math.sin(c.heading) * speed * WALK_SPEED * DT;
    c.z += Math.cos(c.heading) * speed * WALK_SPEED * DT;
    // Walked into something: think again next tick.
    if (pushOut(arena, c, CHICKEN_RADIUS) && c.mode === 1) c.nextThought = now;
    // Downhill, it follows the slope.
    const down = standing ? slopeBelow(arena, c.x, c.z, c.y) : NOWHERE;
    if (down > NOWHERE) c.y = down;
  }
  const floor = floorAt(arena, c.x, c.z, c.y);
  c.vy -= GRAVITY * DT;
  c.y += c.vy * DT;
  if (c.y <= floor) {
    c.y = floor;
    c.vy = 0;
  }
  if (c.mode === 1 && now >= c.layAt && c.y - floor < 0.05) {
    c.layAt = Infinity;
    return 'egg';
  }
  return null;
}

/**
 * Sends a chicken flapping off this way, unless it's still coming down. `hop` gives it a hop too,
 * as from a blast.
 */
export function scare(c: Chicken, heading: number, now: number, hop = true): void {
  if (c.mode === 0) return;
  if (hop) c.vy = Math.max(c.vy, CHICKEN_HOP);
  c.mode = 2;
  c.heading = heading;
  c.yaw = heading;
  c.flapUntil = now + CHICKEN_FLAP;
}

/** A new egg, laid where a chicken stands. */
export function layEgg(c: Chicken, id: number, now: number): Egg {
  return { id, x: c.x, y: c.y, z: c.z, popAt: now + EGG_FUSE };
}

/** How much an egg's blast does to someone this far from it: EGG_DAMAGE right on it, down to 40% of that at the edge. */
export function eggDamage(far: number): number {
  if (far > EGG_BLAST) return 0;
  return EGG_DAMAGE * (1 - 0.6 * (far / EGG_BLAST));
}
