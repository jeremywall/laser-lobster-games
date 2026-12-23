import { canSee, floorAt, isInside, nearestFree } from './arena.ts';
import type { Arena } from './arena.ts';
import type { Caught, Falling } from './bubble.ts';
import { findWay, isGrounded, JUMP, stepWalk } from './physics.ts';
import type { Body } from './physics.ts';
import { TICK_MS } from './shared.ts';
import type { PickupKind } from './shared.ts';

/**
 * The surprise alien invasion: now and then one, two or three flying saucers turn up, each
 * beams down a few little green aliens with laser guns, and later flies off again. The aliens chase and
 * shoot everyone. The server decides all of it; `Match` runs it and does the damage.
 */

// Change these to tune the invasion. Times are in seconds into the fight.
/** How often a game has an invasion. */
export const UFO_CHANCE = 1 / 3;
/** When it does, how likely each number of UFOs is. They all arrive together. */
export const UFO_COUNTS: [number, number][] = [[1, 0.5], [2, 0.35], [3, 0.15]];
/** The most UFOs an invasion can have. */
export const MOST_UFOS = UFO_COUNTS.length;
/** UFOs hover at least this far from each other, if the safe zone has room. */
export const UFO_APART = 40;
/** They turn up at a random moment in this stretch: never in the first 30 s, nor once the zone is small. */
export const UFO_WINDOW: [number, number] = [30, 180];
/** How high it hovers: over the tallest buildings. */
export const UFO_HEIGHT = 45;
/** How long it takes to fly in, and to fly away. */
export const UFO_ARRIVE = 5;
export const UFO_LEAVE = 5;
/** Each leaves this long after it starts beaming aliens down, if its aliens aren't all gone first. */
export const UFO_STAYS = 60;
/** It hovers somewhere within this share of the way out from the middle of the safe zone. */
const UFO_SPOT = 0.6;
/** Seconds between each alien it beams down. */
export const BEAM_EVERY = 0.6;
/** How fast aliens float down the beam, and back up it. */
const BEAM_SPEED = 14;

export const ALIEN_HP = 60;
/** Aliens are shorter than people, from their feet to the top of their big heads. */
export const ALIEN_HEIGHT = 1.5;
/** Where their laser guns are, above their feet. */
export const ALIEN_GUN = 0.7;
/** As a share of a person's walking speed, so you can always outrun them. */
export const ALIEN_SPEED = 0.65;
/** They stop chasing once they're this close, and circle instead. */
const ALIEN_KEEP = 9;
/** They shoot at people this close that they can see. */
export const ALIEN_SIGHT = 50;
/** Seconds of seeing someone before the first shot, then between shots. */
const ALIEN_REACTION: [number, number] = [0.8, 1.4];
const ALIEN_EVERY: [number, number] = [1.0, 1.6];
/** How far off their aim is, in radians. */
const ALIEN_WOBBLE = 0.05;
/** How much they aim ahead of someone running, from 0 (not at all) to 1 (exactly where they'll be if they keep going). */
const ALIEN_LEAD = 0.6;

export const LASER_DAMAGE = 10;
/** Slow enough to see coming and step out of the way. */
export const LASER_SPEED = 26;
/** How long a bolt flies before it fizzles out. */
export const LASER_LASTS = 2.2;

/** What a knocked-out alien leaves behind, and how likely each is. Weapons are picked at random. */
const ALIEN_DROPS: [PickupKind | 'weapon', number][] = [['health', 0.3], ['shield', 0.3], ['armor', 0.2], ['weapon', 0.2]];
const DROP_WEAPONS: PickupKind[] = ['shotgun', 'sniper', 'rpg', 'bubble'];

const DT = TICK_MS / 1000;

/** 0 flying in, 1 beaming aliens down, 2 hovering, 3 beaming the rest up, 4 flying away. */
export type UfoStage = 0 | 1 | 2 | 3 | 4;

export interface Ufo {
  id: number;
  x: number;
  y: number;
  z: number;
  stage: UfoStage;
  /** Where it hovers. */
  spot: { x: number; z: number };
  /** Where it came from, and where it goes. */
  away: { x: number; z: number };
  /** When the current stage started. */
  since: number;
  /** Aliens still to beam down. */
  toBeam: number;
  nextBeam: number;
  /** When it gives up and leaves. */
  leaveAt: number;
}

export interface Alien extends Body {
  id: number;
  /** The UFO that brought it, and that it goes back up to. */
  ufo: number;
  hp: number;
  yaw: number;
  /** 0 floating down the beam, 1 on the ground, 2 floating back up. */
  mode: 0 | 1 | 2;
  target: string | null;
  seenSince: number;
  reaction: number;
  nextShot: number;
  nextThought: number;
  heading: number | null;
  circle: number;
  /** Where they were on recent ticks, newest last, for checking shots back in time. */
  past: [number, number, number][];
  /** In a bubble, falling out of one, and until when no other can catch it (see bubble.ts). */
  caught: Caught | null;
  falling: Falling | null;
  bubbleSafe: number;
  burstAt: number;
}

export interface Laser { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; until: number }

/** Someone the aliens can chase and shoot. */
interface Prey {
  id: string; x: number; y: number; z: number; alive: boolean; gliding: boolean;
  /** Where they were on recent ticks, newest last. */
  past?: [number, number, number][];
}

/** How many aliens one UFO on its own brings, by how many people are still in. */
export const alienCount = (alive: number) => 4 + (alive >= 3 ? 1 : 0) + (alive >= 6 ? 1 : 0);
/** Each UFO after the first adds this share of one UFO's aliens, so several don't flood a small game. */
const EXTRA_UFO_ALIENS = 0.6;
/** The most aliens across every UFO. */
export const ALIEN_CAP = 12;

/**
 * How many aliens each UFO beams down, by how many people are still in. One UFO brings 4–6;
 * several share a bigger crowd, each bringing fewer, and never more than ALIEN_CAP in all.
 */
export function alienGroups(alive: number, ufos: number): number[] {
  const total = Math.min(ALIEN_CAP, Math.round(alienCount(alive) * (1 + EXTRA_UFO_ALIENS * (ufos - 1))));
  return Array.from({ length: ufos }, (_, i) => Math.floor(total / ufos) + (i < total % ufos ? 1 : 0));
}

/** Picks a moment for the invasion, or Infinity if this game has none. */
export function ufoMoment(random: () => number): number {
  if (random() >= UFO_CHANCE) return Infinity;
  return UFO_WINDOW[0] + random() * (UFO_WINDOW[1] - UFO_WINDOW[0]);
}

/** Picks how many UFOs an invasion has. */
export function ufoCount(random: () => number): number {
  let roll = random();
  for (const [count, chance] of UFO_COUNTS) {
    roll -= chance;
    if (roll < 0) return count;
  }
  return 1;
}

/**
 * A UFO on its way to a random open spot inside the next safe circle, as far as it can from
 * the spots other UFOs have `taken`. It brings `aliens` aliens.
 */
export function arrive(
  arena: Arena, zone: { nx: number; nz: number; nr: number; x: number; z: number; r: number }, now: number,
  random: () => number, { id = 0, aliens = 0, taken = [] }: { id?: number; aliens?: number; taken?: { x: number; z: number }[] } = {},
): Ufo {
  const reach = Math.min(zone.nr, zone.r) * UFO_SPOT;
  const apart = (x: number, z: number) => Math.min(Infinity, ...taken.map((o) => Math.hypot(o.x - x, o.z - z)));
  let spot = { x: zone.nx, z: zone.nz };
  let best = -1;
  for (let tries = 0; tries < 30; tries++) {
    const a = random() * Math.PI * 2;
    const out = Math.sqrt(random()) * reach;
    const x = zone.nx + Math.sin(a) * out;
    const z = zone.nz + Math.cos(a) * out;
    if (!isInside(arena, x, z, 30)) continue;
    // The first open spot far enough from the others, or failing that the furthest one found.
    const far = apart(x, z);
    if (far > best) {
      spot = { x, z };
      best = far;
    }
    if (far >= UFO_APART) break;
  }
  spot = nearestFree(arena, spot.x, spot.z, 3);
  const from = random() * Math.PI * 2;
  const away = { x: spot.x + Math.sin(from) * 260, z: spot.z + Math.cos(from) * 260 };
  return {
    id, x: away.x, y: UFO_HEIGHT * 2, z: away.z, stage: 0, spot, away, since: now, toBeam: aliens, nextBeam: 0, leaveAt: Infinity,
  };
}

const ease = (t: number) => t * t * (3 - 2 * t);

/** Moves a UFO along, given the aliens it brought. Returns false once it's gone. */
export function moveUfo(ufo: Ufo, aliens: Alien[], now: number): boolean {
  const t = now - ufo.since;
  if (ufo.stage === 0) {
    const k = ease(Math.min(1, t / UFO_ARRIVE));
    ufo.x = ufo.away.x + (ufo.spot.x - ufo.away.x) * k;
    ufo.z = ufo.away.z + (ufo.spot.z - ufo.away.z) * k;
    ufo.y = UFO_HEIGHT * (2 - k);
    if (t >= UFO_ARRIVE) Object.assign(ufo, { stage: 1, since: now, nextBeam: now, leaveAt: now + UFO_STAYS });
  } else if (ufo.stage === 1) {
    if (ufo.toBeam === 0) Object.assign(ufo, { stage: 2, since: now });
  } else if (ufo.stage === 2) {
    if (aliens.length === 0 || now >= ufo.leaveAt) {
      Object.assign(ufo, { stage: 3, since: now });
      for (const a of aliens) a.mode = 2;
    }
  } else if (ufo.stage === 3) {
    if (aliens.length === 0) Object.assign(ufo, { stage: 4, since: now });
  } else {
    const k = Math.min(1, t / UFO_LEAVE);
    const k2 = k * k;
    ufo.x = ufo.spot.x + (ufo.away.x - ufo.spot.x) * k2;
    ufo.z = ufo.spot.z + (ufo.away.z - ufo.spot.z) * k2;
    ufo.y = UFO_HEIGHT * (1 + 1.5 * k);
    if (t >= UFO_LEAVE) return false;
  }
  return true;
}

/** A new alien at the top of the beam. */
export function beamDown(ufo: Ufo, id: number, random: () => number): Alien {
  const a = random() * Math.PI * 2;
  const out = 1 + random() * 3;
  return {
    id, ufo: ufo.id, x: ufo.spot.x + Math.sin(a) * out, y: ufo.y - 3, z: ufo.spot.z + Math.cos(a) * out, vy: 0,
    hp: ALIEN_HP, yaw: a, mode: 0, target: null, seenSince: 0, reaction: 1, nextShot: 0, nextThought: 0,
    heading: null, circle: random() < 0.5 ? -1 : 1, past: [],
    caught: null, falling: null, bubbleSafe: 0, burstAt: -Infinity,
  };
}

/** What a knocked-out alien leaves behind. */
export function alienDrop(random: () => number): PickupKind {
  let roll = random();
  for (const [kind, chance] of ALIEN_DROPS) {
    roll -= chance;
    if (roll < 0) return kind === 'weapon' ? DROP_WEAPONS[Math.floor(random() * DROP_WEAPONS.length)]! : kind;
  }
  return 'health';
}

const between = (random: () => number, [min, max]: [number, number]) => min + random() * (max - min);

/**
 * One tick of an alien: floating down or up the beam, or chasing the nearest person and
 * shooting at them. Returns a laser bolt's direction if it fires one this tick.
 */
export function moveAlien(
  arena: Arena, alien: Alien, prey: Prey[], ufo: Ufo | null, now: number, random: () => number,
): [number, number, number] | null {
  if (alien.mode === 0) {
    alien.y -= BEAM_SPEED * DT;
    const floor = floorAt(arena, alien.x, alien.z, alien.y);
    if (alien.y <= floor) {
      alien.y = floor;
      alien.mode = 1;
      alien.nextShot = now + between(random, ALIEN_EVERY);
    }
    return null;
  }
  if (alien.mode === 2) {
    alien.y += BEAM_SPEED * DT;
    return null;
  }

  if (now >= alien.nextThought) {
    alien.nextThought = now + 0.25;
    // The nearest person still in, who has landed.
    let best: Prey | null = null;
    for (const p of prey) {
      if (!p.alive || p.gliding) continue;
      if (!best || Math.hypot(p.x - alien.x, p.z - alien.z) < Math.hypot(best.x - alien.x, best.z - alien.z)) best = p;
    }
    if ((best?.id ?? null) !== alien.target) {
      alien.target = best?.id ?? null;
      alien.seenSince = Infinity;
    }
    if (random() < 0.08) alien.circle = -alien.circle;
    const chase = best ?? (ufo ? { x: ufo.spot.x, z: ufo.spot.z } : null);
    if (chase) {
      const toward = Math.atan2(chase.x - alien.x, chase.z - alien.z);
      const distance = Math.hypot(chase.x - alien.x, chase.z - alien.z);
      alien.heading = !best && distance < 6 ? null
        : distance > ALIEN_KEEP ? toward + alien.circle * 0.25
          : toward + alien.circle * (Math.PI / 2 + 0.2);
    } else {
      alien.heading = null;
    }
  }

  let dx = 0;
  let dz = 0;
  if (alien.heading !== null) {
    const way = findWay(arena, alien, alien.heading);
    dx = Math.sin(way.heading) * ALIEN_SPEED;
    dz = Math.cos(way.heading) * ALIEN_SPEED;
    if (way.hop && isGrounded(arena, alien)) alien.vy = JUMP;
    alien.yaw = way.heading;
  }
  stepWalk(arena, alien, dx, dz, DT, false);

  const current = prey.find((p) => p.id === alien.target && p.alive);
  if (!current) return null;
  const gun = alien.y + ALIEN_GUN;
  const distance = Math.hypot(current.x - alien.x, current.z - alien.z);
  const visible = distance < ALIEN_SIGHT && canSee(arena, alien.x, gun, alien.z, current.x, current.y + 1.1, current.z);
  if (!visible) {
    alien.seenSince = Infinity;
    return null;
  }
  if (alien.seenSince === Infinity) {
    alien.seenSince = now;
    alien.reaction = between(random, ALIEN_REACTION);
  }
  // Aim a little ahead of where they're running, so standing still or running straight isn't safe.
  const past = current.past ?? [];
  const back = Math.min(4, past.length - 1);
  const [vx, vz] = back > 0
    ? [(current.x - past[past.length - 1 - back]![0]) / (back * DT), (current.z - past[past.length - 1 - back]![2]) / (back * DT)]
    : [0, 0];
  const flight = (distance / LASER_SPEED) * ALIEN_LEAD;
  const [ax, az] = [current.x + vx * flight - alien.x, current.z + vz * flight - alien.z];
  alien.yaw = Math.atan2(ax, az);
  if (now - alien.seenSince < alien.reaction || now < alien.nextShot) return null;
  alien.nextShot = now + between(random, ALIEN_EVERY);
  const yaw = alien.yaw + (random() - 0.5) * 2 * ALIEN_WOBBLE;
  const pitch = Math.atan2(current.y + 1.1 - gun, Math.hypot(ax, az)) + (random() - 0.5) * 2 * ALIEN_WOBBLE;
  const flat = Math.cos(pitch);
  return [Math.sin(yaw) * flat, Math.sin(pitch), Math.cos(yaw) * flat];
}
