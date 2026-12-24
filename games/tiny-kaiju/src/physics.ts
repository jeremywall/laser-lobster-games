import type { Going } from './shared.ts';
import type { Building } from './town.ts';
import { groundAt } from './town.ts';
import { AIR_GRIP, DOWN_STOP, GRAVITY, GRIP, HOP_SPEED, ROLL_SPEED, ROLL_TURN, SLIP_STOP, STEP_UP, STOP, WALK_SPEED } from './tuning.ts';

/**
 * How monsters move. The browser runs the same code for your own, so it answers the controls straight away
 * instead of waiting for the server.
 */
export interface Body {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
}

export const BODY_KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw'] as const;

export const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export const onGround = (b: Body, town: readonly Building[]) => b.vy <= 0 && b.y <= groundAt(town, b.x, b.z) + 0.02;

export function hop(b: Body): void {
  b.vy = HOP_SPEED;
}

/**
 * `dx` and `dz` say which way to go, and are never longer than 1 together. `going` is how (see shared.ts): someone who's
 * down skids along instead, and a ball always rolls the way it faces, so pushing only steers it. Returns how fast they
 * walked or fell into the side of something: 0 if they didn't.
 */
export function step(b: Body, dx: number, dz: number, dt: number, going: Going, town: readonly Building[]): number {
  const grounded = onGround(b, town);
  const down = going === 'down';
  if (down || going === 'still') dx = dz = 0;
  let pushing = dx !== 0 || dz !== 0;
  if (going === 'roll') {
    const most = ROLL_TURN * dt;
    if (pushing) b.yaw += clamp(angleTo(b.yaw, Math.atan2(dx, dz)), -most, most);
    [dx, dz] = [(Math.sin(b.yaw) * ROLL_SPEED) / WALK_SPEED, (Math.cos(b.yaw) * ROLL_SPEED) / WALK_SPEED];
    pushing = true;
  } else if (pushing) {
    b.yaw += angleTo(b.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-16 * dt));
  }
  const rate = (down ? DOWN_STOP : going === 'slip' ? SLIP_STOP : pushing ? GRIP : STOP) * (grounded || down ? 1 : AIR_GRIP);
  const turn = 1 - Math.exp(-rate * dt);
  b.vx += (dx * WALK_SPEED - b.vx) * turn;
  b.vz += (dz * WALK_SPEED - b.vz) * turn;

  const [wentX, wentZ] = nudge(b, b.vx * dt, b.vz * dt, town);
  let bump = 0;
  if (!wentX) {
    bump = Math.abs(b.vx);
    b.vx = 0;
  }
  if (!wentZ) {
    bump = Math.max(bump, Math.abs(b.vz));
    b.vz = 0;
  }

  const ground = groundAt(town, b.x, b.z);
  if (grounded && Math.abs(b.y - ground) < STEP_UP) {
    b.y = ground;
    b.vy = 0;
    return bump;
  }
  b.vy -= GRAVITY * dt;
  b.y += b.vy * dt;
  if (b.y <= ground) {
    b.y = ground;
    if (b.vy < 0) b.vy = 0;
  }
  return bump;
}

/** Moves a monster one way at a time, so it slides along a wall. Says whether it could go each way. */
export function nudge(b: Body, dx: number, dz: number, town: readonly Building[]): [boolean, boolean] {
  const canX = groundAt(town, b.x + dx, b.z) - b.y <= STEP_UP;
  if (canX) b.x += dx;
  const canZ = groundAt(town, b.x, b.z + dz) - b.y <= STEP_UP;
  if (canZ) b.z += dz;
  return [canX, canZ];
}
