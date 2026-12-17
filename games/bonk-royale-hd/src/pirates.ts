import { groundAt, INLAND, isInside, nearestFree, SHORE } from './arena.ts';
import type { Arena } from './arena.ts';
import { MAX_ARMOR, WEAPONS } from './shared.ts';
import type { WeaponId } from './shared.ts';

/**
 * The Island's surprise visitor: in some Island games a pirate ship sails in and circles the
 * island out at sea for a minute. Its cannons fire broadsides of cannonballs all over the island,
 * at people wherever they are and at random spots, each one landing where a marker shows, and it leaves a treasure chest on the beach with a good weapon and
 * armor in it. Then it sails away. The server decides all of it; `Match` runs it, lands the
 * cannonballs and hands out the treasure.
 */

// Change these to tune the pirates. Times are in seconds, distances in units from the middle.
/** How often an Island game has a pirate ship. Other maps never do. */
export const PIRATE_CHANCE = 1 / 3;
/** It turns up at a random moment in this stretch of the fight, while the beach is still in the zone. */
export const PIRATE_WINDOW: [number, number] = [30, 120];
/** How far out it circles (the shore is at 200), and where it sails in from and back out to. */
export const SHIP_ORBIT = 235;
export const SHIP_FAR = 340;
/** How long it takes to sail in to its circle, and back out. */
export const SHIP_ARRIVE = 8;
export const SHIP_LEAVE = 8;
/** How long it circles, firing, before it sails away. */
export const SHIP_STAYS = 60;
/** How fast it goes round, in radians a second: about 12 units a second, half way round in a minute. */
export const SHIP_TURN = 0.05;
/** Seconds between broadsides, picked at random in this range each time. */
export const CANNON_EVERY: [number, number] = [1.5, 2.5];
/** How many cannonballs each broadside fires, picked at random in this range (inclusive). */
export const CANNON_VOLLEY: [number, number] = [3, 5];
/** The share of cannonballs aimed at someone, anywhere on the island. The rest land at random spots on it. */
export const CANNON_AIMED = 0.6;
/** How far off an aimed cannonball can land from where its target was standing. */
export const CANNON_MISS = 4;
/**
 * How long a cannonball flies, and how high it arcs above a straight line: `CANNON_ARC`, plus
 * `CANNON_LOFT` for every unit it travels, so the long shots across the island go high. Its marker
 * shows all that time.
 */
export const CANNON_FLIGHT = 2.6;
export const CANNON_ARC = 22;
export const CANNON_LOFT = 0.2;
/** Its splash-explosion: how far it reaches, and the most it does (right in the middle; 40% at the edge). */
export const CANNON_BLAST = 5;
export const CANNON_DAMAGE = 40;
/** The first cannonball of every broadside goes at someone this close to the treasure chest, if anyone is: grabbing it is risky. */
export const CHEST_GUARD = 20;
/** The chest lands this far from the middle: on the sand, which runs from 162 to the shore at 200. */
export const CHEST_RING = INLAND + 10;
/** The chest holds one of these (one you don't have yet, if it can), and armor up to this much. */
export const CHEST_WEAPONS: WeaponId[] = ['sniper', 'rpg', 'flame'];
export const CHEST_ARMOR = MAX_ARMOR;

/** 0 sailing in, 1 circling and firing, 2 sailing away. */
export type ShipStage = 0 | 1 | 2;

export interface Ship {
  x: number;
  z: number;
  /** Which way its bow points. */
  yaw: number;
  stage: ShipStage;
  /** How far round the island it is, in radians, and how far out. */
  angle: number;
  out: number;
  since: number;
  nextShot: number;
}

export interface Cannonball {
  id: number;
  x: number;
  y: number;
  z: number;
  from: { x: number; y: number; z: number };
  /** Where it will land. Its marker is here the whole time. */
  to: { x: number; y: number; z: number };
  firedAt: number;
}

export interface Chest { x: number; z: number }

interface Circle { nx: number; nz: number }
interface Person { x: number; y: number; z: number; alive: boolean }

/** Picks a moment for the pirates, or Infinity if this game has none. Only the Island ever has them. */
export function pirateMoment(kind: string, random: () => number): number {
  if (kind !== 'island' || random() >= PIRATE_CHANCE) return Infinity;
  return PIRATE_WINDOW[0] + random() * (PIRATE_WINDOW[1] - PIRATE_WINDOW[0]);
}

const between = (random: () => number, [min, max]: [number, number]) => min + random() * (max - min);
const ease = (t: number) => t * t * (3 - 2 * t);

/** Where the ship is at this angle and distance out. */
function place(ship: Ship): void {
  ship.x = Math.sin(ship.angle) * ship.out;
  ship.z = Math.cos(ship.angle) * ship.out;
}

/** The ship, far out to sea, starting to sail in. It reaches its circle just off the beach where `chest` is. */
export function sailIn(chest: Chest, now: number): Ship {
  // It sails round as it comes in, so it starts a little way behind.
  const angle = Math.atan2(chest.x, chest.z) - SHIP_TURN * SHIP_ARRIVE;
  const ship: Ship = { x: 0, z: 0, yaw: 0, stage: 0, angle, out: SHIP_FAR, since: now, nextShot: Infinity };
  place(ship);
  ship.yaw = Math.atan2(-ship.x, -ship.z);
  return ship;
}

/**
 * One tick of the ship: round it goes, spiralling in or out at the start and end. Returns 'fire'
 * when a cannon is due, 'anchored' on the tick it reaches its circle (when the chest goes ashore),
 * 'gone' once it's sailed off, and null otherwise.
 */
export function moveShip(ship: Ship, now: number, dt: number, random: () => number): 'fire' | 'anchored' | 'gone' | null {
  const [x0, z0] = [ship.x, ship.z];
  ship.angle += SHIP_TURN * dt;
  let what: 'fire' | 'anchored' | 'gone' | null = null;
  if (ship.stage === 0) {
    const t = Math.min(1, (now - ship.since) / SHIP_ARRIVE);
    ship.out = SHIP_FAR + (SHIP_ORBIT - SHIP_FAR) * ease(t);
    if (t >= 1) {
      Object.assign(ship, { stage: 1, since: now, nextShot: now + 1 });
      what = 'anchored';
    }
  } else if (ship.stage === 1) {
    if (now - ship.since >= SHIP_STAYS) {
      Object.assign(ship, { stage: 2, since: now });
    } else if (now >= ship.nextShot) {
      ship.nextShot = now + between(random, CANNON_EVERY);
      what = 'fire';
    }
  } else {
    const t = Math.min(1, (now - ship.since) / SHIP_LEAVE);
    ship.out = SHIP_ORBIT + (SHIP_FAR - SHIP_ORBIT) * ease(t);
    if (t >= 1) return 'gone';
  }
  place(ship);
  if (Math.hypot(ship.x - x0, ship.z - z0) > 1e-6) ship.yaw = Math.atan2(ship.x - x0, ship.z - z0);
  return what;
}

/** How many cannonballs the next broadside fires. */
export function volleySize(random: () => number): number {
  const [min, max] = CANNON_VOLLEY;
  return min + Math.floor(random() * (max - min + 1));
}

/**
 * Where one cannonball of a broadside lands, anywhere on the island. The first of each broadside
 * goes at someone close to the chest, if anyone is. Otherwise most go at someone, wherever they
 * are, and the rest (and all of them, with nobody to aim at) at a random open spot on the island.
 */
export function aimCannon(arena: Arena, people: Person[], chest: Chest | null, first: boolean, random: () => number) {
  const alive = people.filter((p) => p.alive);
  const guarding = chest ? alive.filter((p) => Math.hypot(p.x - chest.x, p.z - chest.z) < CHEST_GUARD) : [];
  const pool = first && guarding.length > 0 ? guarding : random() < CANNON_AIMED ? alive : [];
  const target = pool[Math.floor(random() * pool.length)];
  const miss = random() * CANNON_MISS;
  const turn = random() * Math.PI * 2;
  if (target) {
    let x = target.x + Math.sin(turn) * miss;
    let z = target.z + Math.cos(turn) * miss;
    if (!isInside(arena, x, z)) [x, z] = [target.x, target.z];
    return { x, y: Math.max(target.y, groundAt(arena, x, z)), z };
  }
  // Spread evenly over the island, out to just short of the shore.
  const out = Math.sqrt(random()) * (SHORE - 4);
  const spot = nearestFree(arena, Math.sin(turn) * out, Math.cos(turn) * out, 0.5);
  return { x: spot.x, y: groundAt(arena, spot.x, spot.z), z: spot.z };
}

/** A cannonball leaving the ship's side, for `to`. */
export function fireCannon(id: number, ship: Ship, to: { x: number; y: number; z: number }, now: number): Cannonball {
  const from = { x: ship.x, y: 3, z: ship.z };
  return { id, ...from, from, to, firedAt: now };
}

/** Moves a cannonball along its arc. True on the tick it lands. */
export function moveCannonball(ball: Cannonball, now: number): boolean {
  const t = Math.min(1, (now - ball.firedAt) / CANNON_FLIGHT);
  const { from, to } = ball;
  ball.x = from.x + (to.x - from.x) * t;
  ball.z = from.z + (to.z - from.z) * t;
  const arc = CANNON_ARC + CANNON_LOFT * Math.hypot(to.x - from.x, to.z - from.z);
  ball.y = from.y + (to.y - from.y) * t + 4 * arc * t * (1 - t);
  return t >= 1;
}

/** How much a cannonball's blast does to someone this far from where it landed. */
export function cannonDamage(distance: number): number {
  if (distance > CANNON_BLAST) return 0;
  return CANNON_DAMAGE * (1 - 0.6 * (Math.max(0, distance) / CANNON_BLAST));
}

/**
 * Where the chest lands: on the sand, on the side of the island nearest where the zone is
 * heading, so it's still worth the trip. If the zone is heading for the very middle, anywhere.
 */
export function chestSpot(arena: Arena, zone: Circle, random: () => number): Chest {
  const angle = Math.hypot(zone.nx, zone.nz) > 1 ? Math.atan2(zone.nx, zone.nz) : random() * Math.PI * 2;
  return nearestFree(arena, Math.sin(angle) * CHEST_RING, Math.cos(angle) * CHEST_RING, 1.2);
}

/** Which weapon the chest gives someone who owns these: one they haven't got, if there is one. */
export function chestWeapon(owned: number, random: () => number): number {
  const all = CHEST_WEAPONS.map((w) => WEAPONS.indexOf(w));
  const missing = all.filter((i) => (owned & (1 << i)) === 0);
  const pool = missing.length > 0 ? missing : all;
  return pool[Math.floor(random() * pool.length)]!;
}
