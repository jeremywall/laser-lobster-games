import { solidAt, groundAt } from './arena.ts';
import { clamp } from './physics.ts';
import type { Body } from './physics.ts';
import { CAR_RADIUS } from './tuning.ts';

/**
 * What pads give you. To add a weapon: put its id in WeaponId and its numbers in WEAPONS, and say
 * what using it does in `fire` in match.ts. Pads, holding, ammo, the button and the screen
 * already work from this list. Its shape goes in PICKUPS in models.ts.
 */
export type WeaponId = 'laser';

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
};
export const WEAPON_IDS = Object.keys(WEAPONS) as WeaponId[];

export const LASER = {
  damage: 7,
  /** Added to the car's own speed, so you never catch up with your own shots. */
  speed: 105,
  /** Seconds a shot lasts. */
  life: 0.8,
  /** How close a shot has to pass to a car's middle. */
  reach: CAR_RADIUS + 0.5,
  /** And how far above or below. */
  tall: 2.2,
  /** It leaves from this far ahead of the car's middle, and this high. */
  nose: 2.4,
  up: 0.9,
} as const;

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

/** A laser shot straight ahead. On the ground it follows the slope the car's on. */
export function newBolt(id: number, by: string, b: Body): Bolt {
  const fx = Math.sin(b.yaw);
  const fz = Math.cos(b.yaw);
  const g = groundAt(b.x, b.z, b.y);
  const slope = b.air > 0.15 ? 0 : g.gx * fx + g.gz * fz;
  const speed = LASER.speed + clamp(b.vx * fx + b.vz * fz, 0, 50);
  const flat = speed / Math.hypot(1, slope);
  return {
    id, by, x: b.x + fx * LASER.nose, y: b.y + LASER.up + slope * LASER.nose, z: b.z + fz * LASER.nose,
    vx: fx * flat, vy: slope * flat, vz: fz * flat, life: LASER.life,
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
    // It skims up gentle slopes, such as the bowl and the ramps, and stops at anything steeper.
    const g = groundAt(b.x, b.z, b.y);
    if (b.y < g.y + 0.5) {
      b.y = g.y + 0.5;
      b.vy = Math.max(b.vy, 0);
    }
    if (solidAt(b.x, b.y, b.z)) return false;
  }
  return true;
}

/** Whether a shot that just moved from (x0, y0, z0) passed through a car. */
export function boltHits(b: Bolt, x0: number, y0: number, z0: number, car: { x: number; y: number; z: number }): boolean {
  const dx = b.x - x0;
  const dz = b.z - z0;
  const t = clamp(((car.x - x0) * dx + (car.z - z0) * dz) / Math.max(1e-6, dx * dx + dz * dz), 0, 1);
  const y = y0 + (b.y - y0) * t;
  return Math.hypot(car.x - x0 - dx * t, car.z - z0 - dz * t) < LASER.reach && Math.abs(car.y + 0.8 - y) < LASER.tall;
}
