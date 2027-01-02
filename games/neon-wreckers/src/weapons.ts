import { FLAT_RADIUS, groundAt, solidAt } from './arena.ts';
import { angleTo, clamp, layFlat, speedOf, tipAt, tipOf, tipUp } from './physics.ts';
import type { Body } from './physics.ts';
import { CAR_RADIUS } from './tuning.ts';

/**
 * What pads give you to hold. To add a weapon: put its id in WeaponId and its numbers in WEAPONS,
 * and say what using it does in `fire` in match.ts. Pads, holding, ammo, the button and the screen
 * already work from this list. Its shape goes in PICKUPS in models.ts, and when bots use it goes
 * in `wantsToFire` in bot.ts.
 */
export type WeaponId = 'laser' | 'missile' | 'mine' | 'blast' | 'slick' | 'magnet';

export interface Weapon {
  name: string;
  icon: string;
  /** How many times you can use it before it's gone. */
  uses: number;
  /** Seconds between uses while the button is held. */
  every: number;
}

export const WEAPONS: Record<WeaponId, Weapon> = {
  laser: { name: 'Laser blaster', icon: '🔫', uses: 14, every: 0.16 },
  missile: { name: 'Mixtape missiles', icon: '📼', uses: 3, every: 0.6 },
  mine: { name: 'Disco mine', icon: '💣', uses: 2, every: 0.8 },
  blast: { name: 'Boombox blast', icon: '📻', uses: 2, every: 1.2 },
  slick: { name: 'Hairspray slick', icon: '🧴', uses: 3, every: 0.7 },
  magnet: { name: 'Giant magnet', icon: '🧲', uses: 1, every: 2.2 },
};
export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];

/** Things on pads that work as soon as you drive over them, even with a weapon in hand. */
export type BoostId = 'repair' | 'turbo';
/** Everything a pad can have on it. */
export type PadItem = WeaponId | BoostId;
/** Each is as likely as the others, but there are never more than `most` of a boost on the pads at once. */
export const BOOSTS: Record<BoostId, { name: string; icon: string; most: number }> = {
  repair: { name: 'Repair kit', icon: '🔧', most: 6 },
  turbo: { name: 'Turbo refill', icon: '⚡', most: 5 },
};
export const PAD_ITEMS: readonly PadItem[] = [...WEAPON_IDS, ...(Object.keys(BOOSTS) as BoostId[])];
export const isWeapon = (item: PadItem): item is WeaponId => item in WEAPONS;
/** What a repair kit gives back. */
export const REPAIR = 50;
/** A turbo refill fills the meter. It's left for somebody else if yours is at least this full. */
export const TURBO_ENOUGH = 90;

export const LASER = {
  damage: 7,
  /** Added to the car's own speed, so you never catch up with your own shots. */
  speed: 105,
  /** Seconds a shot lasts. */
  life: 1.1,
  /** How close a shot has to pass to a car's middle. */
  reach: CAR_RADIUS + 0.5,
  /** And how far above or below. */
  tall: 2.2,
  /** It leaves from this far ahead of the car's middle, and this high. */
  nose: 2.4,
  up: 0.9,
} as const;

export const MISSILE = {
  damage: 24,
  /** Its speed, plus this share of the car's. */
  speed: 46,
  share: 0.8,
  life: 2.6,
  /** How fast it can turn, in radians a second. */
  turn: 1.5,
  /** It goes for the car nearest to straight ahead within this far and this many radians. */
  range: 110,
  cone: 0.6,
  /** It gives up on a car that's this far round to the side. */
  lost: 1.7,
  reach: CAR_RADIUS + 0.8,
  kick: 9,
} as const;

export const MINE = {
  /** At the middle of the blast, and at its edge. */
  damage: 48,
  edge: 18,
  radius: 8,
  /** How close a car has to come to set it off. */
  trigger: 2.9,
  /** Seconds before it can go off, which is long enough to drive away from it. */
  arm: 0.8,
  life: 30,
  /** The most one player can have down. The oldest goes. */
  most: 3,
  push: 15,
  pop: 9,
} as const;

export const BLAST = {
  /** Seconds the boombox shows on your roof before it goes, so everyone near has a moment. */
  windup: 0.4,
  /** The ring grows out to `radius` this fast, and shoves each car it reaches once. */
  speed: 50,
  radius: 20,
  damage: 26,
  push: 34,
  pop: 6,
  /** At the edge of the ring, the damage and the shove are this share of what they are in the middle. */
  edge: 0.5,
} as const;

export const SLICK = {
  damage: 12,
  radius: 4.5,
  /** Seconds before it's slippery, which is long enough to drive off it. */
  arm: 0.6,
  life: 15,
  most: 4,
  /** Seconds you slide for, and then can't slip again for. */
  slip: 1.3,
  rest: 1.5,
} as const;

export const MAGNET = {
  range: 50,
  cone: 0.6,
  /** Seconds it pulls for, unless the cars meet first. */
  seconds: 1.7,
  /** How fast it drags a car, and how quickly it gets there. */
  speed: 20,
  /** It lets go of a car further off than this. */
  snap: 65,
  /** A ram this soon after a pull still counts as the magnet's. */
  after: 0.7,
} as const;

/** Anything dropped on the steep part of the bowl rolls back down to here. */
const DROP_RADIUS = 172;

export interface Bolt {
  id: number;
  by: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Seconds left. */
  life: number;
}

/** A laser shot straight ahead. It follows the slope the car's on, and the way it's tipped over the rim. */
export function newBolt(id: number, by: string, b: Body): Bolt {
  const fx = Math.sin(b.yaw);
  const fz = Math.cos(b.yaw);
  const speed = LASER.speed + clamp(speedOf(b), 0, 50);
  const t = tipOf(b);
  let [dx, dy, dz] = tipUp(t, fx, fz);
  if (t.sin === 0 && b.air <= 0.15) {
    const g = groundAt(b.x, b.z, b.y);
    const slope = g.gx * fx + g.gz * fz;
    const long = Math.hypot(1, slope);
    [dx, dy, dz] = [fx / long, slope / long, fz / long];
  }
  // From the nose, and up off the slope.
  const { nose, up } = LASER;
  return {
    id, by, x: b.x + dx * nose - t.rx * t.sin * up, y: b.y + dy * nose + t.cos * up, z: b.z + dz * nose - t.rz * t.sin * up,
    vx: dx * speed, vy: dy * speed, vz: dz * speed, life: LASER.life,
  };
}

/** Moves a shot on. Returns false once it's hit something solid or run out. */
export function stepBolt(b: Bolt, dt: number): boolean {
  b.life -= dt;
  if (b.life <= 0) return false;
  const pieces = 3;
  for (let i = 0; i < pieces; i++) {
    b.x += (b.vx * dt) / pieces;
    b.y += (b.vy * dt) / pieces;
    b.z += (b.vz * dt) / pieces;
    const g = groundAt(b.x, b.z, b.y);
    if (Math.hypot(b.x, b.z) > FLAT_RADIUS) {
      // It follows the bowl up, and off the top into the sky.
      const t = tipAt(b.x, b.z, false);
      const low = g.y + 0.5 / t.cos;
      if (b.y < low) {
        b.y = low;
        const into = b.vy * t.cos - (b.vx * t.rx + b.vz * t.rz) * t.sin;
        if (into < 0) {
          const speed = Math.hypot(b.vx, b.vy, b.vz);
          b.vx += t.rx * t.sin * into;
          b.vy -= t.cos * into;
          b.vz += t.rz * t.sin * into;
          const keep = speed / Math.max(1, Math.hypot(b.vx, b.vy, b.vz));
          b.vx *= keep;
          b.vy *= keep;
          b.vz *= keep;
        }
      }
    } else if (b.y < g.y + 0.5) {
      // It skims up ramps too, and stops at anything steeper.
      b.y = g.y + 0.5;
      b.vy = Math.max(b.vy, 0);
    }
    if (solidAt(b.x, b.y, b.z)) return false;
  }
  return true;
}

export interface Missile extends Bolt {
  /** Who it's going for, or null if it just flies straight. */
  target: string | null;
}

/** A cassette from the car's nose. It starts out straight ahead and turns toward `target`. */
export function newMissile(id: number, by: string, b: Body, target: string | null): Missile {
  const m = newBolt(id, by, b);
  const slow = (MISSILE.speed + clamp(speedOf(b), 0, 50) * MISSILE.share) / Math.hypot(m.vx, m.vy, m.vz);
  return { ...m, vx: m.vx * slow, vy: m.vy * slow, vz: m.vz * slow, life: MISSILE.life, target };
}

/** Turns a missile a little toward its car, then moves it on. Returns false once it's hit something solid or run out. */
export function stepMissile(m: Missile, at: { x: number; y: number; z: number } | null, dt: number): boolean {
  if (at) {
    const speed = Math.hypot(m.vx, m.vy, m.vz);
    const [dx, dy, dz] = [at.x - m.x, at.y + 0.8 - m.y, at.z - m.z];
    const d = Math.max(0.01, Math.hypot(dx, dy, dz));
    const off = Math.acos(clamp((m.vx * dx + m.vy * dy + m.vz * dz) / (speed * d), -1, 1));
    if (off > MISSILE.lost) m.target = null;
    else if (off > 1e-4) {
      // Part way along the arc from where it points to where the car is.
      const part = Math.min(1, (MISSILE.turn * dt) / off);
      const [p, q] = [Math.sin((1 - part) * off) / Math.sin(off), (Math.sin(part * off) / Math.sin(off)) * speed];
      m.vx = m.vx * p + (dx / d) * q;
      m.vy = m.vy * p + (dy / d) * q;
      m.vz = m.vz * p + (dz / d) * q;
    }
  }
  return stepBolt(m, dt);
}

/** Something lying on the ground: a mine or a puddle. */
export interface Dropped {
  id: number;
  by: string;
  x: number;
  y: number;
  z: number;
  /** Seconds since it was dropped. */
  age: number;
}

/** Just behind the car, on whatever's under there. */
export function drop(id: number, by: string, b: Body, back: number): Dropped {
  let x = b.x - Math.sin(b.yaw) * back;
  let z = b.z - Math.cos(b.yaw) * back;
  // Not inside a pillar or the side of a ramp.
  if (solidAt(x, b.y + 1.1, z)) [x, z] = [b.x, b.z];
  const r = Math.hypot(x, z);
  if (r > DROP_RADIUS) [x, z] = [(x * DROP_RADIUS) / r, (z * DROP_RADIUS) / r];
  return { id, by, x, y: groundAt(x, z, b.y).y, z, age: 0 };
}

/** How far a car is from something on the ground, or Infinity if it's well above or below it. */
export const gapTo = (d: { x: number; y: number; z: number }, c: { x: number; y: number; z: number }) =>
  (Math.abs(c.y - d.y) > 2 ? Infinity : Math.hypot(c.x - d.x, c.z - d.z));

/** The ways a car can be pointed at by another: missiles and the magnet both pick the one nearest to straight ahead. */
export function carAhead<C extends Body & { id: string; wrecked: number; safe: number }>(b: Body & { id: string }, cars: readonly C[], { range, cone }: { range: number; cone: number }): C | null {
  const t = tipOf(b);
  let best: C | null = null;
  let least = Infinity;
  for (const c of cars) {
    if (c.id === b.id || c.wrecked > 0 || c.safe > 0) continue;
    const [dx, dz] = layFlat(t, c.x - b.x, c.y - b.y, c.z - b.z);
    const d = Math.hypot(dx, dz);
    const off = Math.abs(angleTo(b.yaw, Math.atan2(dx, dz)));
    // Mostly the straightest ahead, and of two much the same, the closer.
    const score = off + (d / range) * 0.35;
    if (d > range || off > cone || score >= least) continue;
    best = c;
    least = score;
  }
  return best;
}

/** Whether a shot that just moved from (x0, y0, z0) passed through a car. */
export function boltHits(b: Bolt, x0: number, y0: number, z0: number, car: { x: number; y: number; z: number }, reach: number = LASER.reach): boolean {
  const dx = b.x - x0;
  const dz = b.z - z0;
  const dy = b.y - y0;
  const t = clamp(((car.x - x0) * dx + (car.y + 0.8 - y0) * dy + (car.z - z0) * dz) / Math.max(1e-6, dx * dx + dy * dy + dz * dz), 0, 1);
  const y = y0 + dy * t;
  return Math.hypot(car.x - x0 - dx * t, car.z - z0 - dz * t) < reach && Math.abs(car.y + 0.8 - y) < LASER.tall;
}
