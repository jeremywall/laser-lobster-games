import type { ItemKind } from './items.ts';
import { angleTo, groundAt, outside, slopeAt } from './purse.ts';
import { AIR_GRIP, BOUNCE, FLOAT_FALL, GRAVITY, ITEM_RADIUS, ITEM_STATS, SLIDE, STEP_UP } from './tuning.ts';

/**
 * How items move. The browser runs the same code for your own player, so it answers the controls
 * straight away instead of waiting for the server.
 */
export interface Body {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  /** How far it has rolled, slid or toppled along the ground, which is what turns it. */
  gone: number;
}

export const BODY_KEYS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'yaw', 'gone'] as const;

/** One lurch for each half turn of a toppling item, in meters. */
export const LURCH_LENGTH = 1.5;

/** Anything that changes how an item moves right now: being shoved, a trick, or what it's standing in. See tricks.ts. */
export interface Going {
  /** Times its usual top speed. */
  speed: number;
  /** Times its usual grip and stop. */
  grip: number;
  /** While it can't steer, how quickly it skids to a stop. Null when it can. */
  skid: number | null;
  /** Falls slowly, and steers as well in the air as on the ground. */
  floats: boolean;
  /** Keeps going the way it faces when it isn't steered. */
  goes: boolean;
  /** Something driving it along, in meters a second, on top of where it's trying to go. */
  driven: readonly [number, number] | null;
}
export const STEADY: Going = { speed: 1, grip: 1, skid: null, floats: false, goes: false, driven: null };

export const onGround = (b: Body) => b.vy <= 0 && b.y <= groundAt(b.x, b.z) + 0.02;

export function hop(b: Body, kind: ItemKind): void {
  b.vy = ITEM_STATS[kind].hop;
}

/** `dx` and `dz` say which way to go, and are never longer than 1 together. */
export function step(b: Body, dx: number, dz: number, dt: number, kind: ItemKind, how: Going = STEADY): void {
  const { grip, stop, lurch } = ITEM_STATS[kind];
  const speed = ITEM_STATS[kind].speed * how.speed;
  const grounded = onGround(b);
  if (how.skid !== null) dx = dz = 0;
  else if (how.goes && dx === 0 && dz === 0) [dx, dz] = [Math.sin(b.yaw), Math.cos(b.yaw)];
  const pushing = dx !== 0 || dz !== 0;
  if (pushing) b.yaw += angleTo(b.yaw, Math.atan2(dx, dz)) * (1 - Math.exp(-16 * dt));

  // Toppling items lurch each time they fall over, and nearly stop as they stand up again.
  const pace = speed * (grounded && lurch ? 1 - lurch + 2 * lurch * Math.sin((Math.PI * b.gone) / LURCH_LENGTH) ** 2 : 1);
  const rate = (how.skid ?? (pushing || how.driven ? grip : stop) * how.grip) * (grounded || how.floats ? 1 : AIR_GRIP);
  const turn = 1 - Math.exp(-rate * dt);
  const [alongX, alongZ] = how.driven ?? [0, 0];
  b.vx += (dx * pace + alongX - b.vx) * turn;
  b.vz += (dz * pace + alongZ - b.vz) * turn;
  if (grounded) {
    const [sx, sz] = slopeAt(b.x, b.z);
    b.vx -= sx * SLIDE * dt;
    b.vz -= sz * SLIDE * dt;
    b.gone += Math.hypot(b.vx, b.vz) * dt;
  }

  const [wentX, wentZ] = nudge(b, b.vx * dt, b.vz * dt);
  if (!wentX) b.vx = 0;
  if (!wentZ) b.vz = 0;
  keepInside(b);

  const ground = groundAt(b.x, b.z);
  // Walking down a slope sticks to it. Off a ledge, it falls.
  if (grounded && b.y - ground < STEP_UP) {
    b.y = ground;
    b.vy = 0;
    return;
  }
  b.vy -= GRAVITY * dt;
  if (how.floats) b.vy = Math.max(b.vy, -FLOAT_FALL);
  b.y += b.vy * dt;
  if (b.y <= ground) {
    b.y = ground;
    if (b.vy < 0) b.vy = 0;
  }
}

/**
 * Moves an item across the ground, one way at a time, so it slides along a ledge that's too high to walk
 * up. Says whether it could go each way.
 */
export function nudge(b: Body, dx: number, dz: number): [boolean, boolean] {
  const canX = groundAt(b.x + dx, b.z) - b.y <= STEP_UP;
  if (canX) b.x += dx;
  const canZ = groundAt(b.x, b.z + dz) - b.y <= STEP_UP;
  if (canZ) b.z += dz;
  return [canX, canZ];
}

/** The sides are soft: anything that hits them bounces back a little. */
export function keepInside(b: Body): void {
  const out = outside(b.x, b.z, ITEM_RADIUS);
  if (!out) return;
  nudge(b, out.nx * out.far, out.nz * out.far);
  const into = b.vx * out.nx + b.vz * out.nz;
  if (into >= 0) return;
  b.vx -= out.nx * into * (1 + BOUNCE);
  b.vz -= out.nz * into * (1 + BOUNCE);
}
