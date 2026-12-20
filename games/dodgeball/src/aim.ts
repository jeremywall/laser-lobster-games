/**
 * Where a throw goes. The server decides, and your browser works out the same thing the moment
 * you let go, so your ball leaves your hand at once (see own.ts).
 *
 * - **Soft lock:** aiming within AIM_LOCK of an opponent throws at them, a little ahead of where
 *   they're running. Aiming elsewhere throws that way.
 * - **Auto-aim** (touch, or a controller with the right stick at rest): the nearest opponent in
 *   front of you, within AUTO_CONE either side of straight across.
 */
import { BALL_RADIUS, GRAVITY } from './ball.ts';
import { forwardYaw } from './physics.ts';
import { angleTo, heightOf, SHOULDER } from './shared.ts';
import type { Act, Team, Vec3 } from './shared.ts';

/** Aiming this close to an opponent (radians either side) locks onto them. */
export const AIM_LOCK = 0.32;
/** Auto-aim picks from opponents this far either side of straight across. */
export const AUTO_CONE = 1.2;
/** A quick throw's speed along the floor, and a full fastball's, in units a second. */
export const QUICK_SPEED = 13;
export const FAST_SPEED = 23;
/** Holding throw this long charges a full fastball. */
export const CHARGE_SECONDS = 0.6;
/** Let go sooner than this and it's a quick throw. */
export const QUICK_HOLD = 0.12;
/** A throw leads a running target by this share of how far they'd go before it gets there. */
export const LEAD = 0.6;
/** With nothing locked on, a throw aims at a point this far away, this high. */
export const FREE_RANGE = 9;
export const FREE_HEIGHT = 1.0;
/** Where the ball leaves the hand: this far in front, this high. */
export const HAND_AHEAD = 0.45;
export const HAND_HEIGHT = 1.55;

export interface Aimer {
  id: string;
  team: Team;
  x: number;
  z: number;
  yaw: number;
}

export interface Target {
  id: string;
  team: Team;
  x: number;
  z: number;
  vx: number;
  vz: number;
  act: Act;
  ducking: boolean;
  out: boolean;
}

/** How charged a throw is, 0 (quick) to 1 (a fastball), from how long throw was held. */
export function chargeOf(hold: number): number {
  if (!(hold >= QUICK_HOLD)) return 0;
  return Math.min(1, hold / CHARGE_SECONDS);
}

export const speedOf = (charge: number) => QUICK_SPEED + (FAST_SPEED - QUICK_SPEED) * charge;

/** The opponent a throw would lock onto, or undefined. `aim` null is auto-aim. */
export function pickTarget<T extends Target>(me: Aimer, aim: number | null, players: readonly T[]): T | undefined {
  let best: T | undefined;
  let bestScore = Infinity;
  const ahead = forwardYaw(me.team);
  for (const p of players) {
    if (p.team === me.team || p.out) continue;
    const yaw = Math.atan2(p.x - me.x, p.z - me.z);
    const d = Math.hypot(p.x - me.x, p.z - me.z);
    let score: number;
    if (aim === null) {
      if (Math.abs(angleTo(ahead, yaw)) > AUTO_CONE) continue;
      score = d;
    } else {
      const off = Math.abs(angleTo(aim, yaw));
      if (off > AIM_LOCK) continue;
      score = off + d * 0.01;
    }
    if (score < bestScore) {
      bestScore = score;
      best = p;
    }
  }
  return best;
}

/** Where the ball leaves a thrower's hand, facing `yaw`. */
export function handOf(x: number, z: number, yaw: number): Vec3 {
  return [x + Math.sin(yaw) * HAND_AHEAD, HAND_HEIGHT, z + Math.cos(yaw) * HAND_AHEAD];
}

/** The velocity that takes a ball from `from` to `to` at `speed` along the floor. */
export function velocityTo(from: Vec3, to: Vec3, speed: number): Vec3 {
  const dx = to[0] - from[0];
  const dz = to[2] - from[2];
  const d = Math.max(0.5, Math.hypot(dx, dz));
  const t = d / speed;
  const vy = (to[1] - from[1]) / t + (GRAVITY * t) / 2;
  return [(dx / d) * speed, vy, (dz / d) * speed];
}

/**
 * A whole throw: which way the thrower turns, the target if any, where it leaves the hand, and
 * its velocity. `error` (radians) turns it a little off line, for bots.
 */
export function aimThrow<T extends Target>(
  me: Aimer, aim: number | null, charge: number, players: readonly T[], error = 0,
): { yaw: number; target: T | undefined; from: Vec3; v: Vec3 } {
  const speed = speedOf(charge);
  const target = pickTarget(me, aim, players);
  let point: Vec3;
  if (target) {
    // At their chest, a little ahead of where they're going.
    const chest = heightOf(target) * SHOULDER * 0.78;
    const d = Math.hypot(target.x - me.x, target.z - me.z);
    const lead = (d / speed) * LEAD;
    point = [target.x + target.vx * lead, Math.max(BALL_RADIUS + 0.2, chest), target.z + target.vz * lead];
  } else {
    const yaw = aim ?? forwardYaw(me.team);
    point = [me.x + Math.sin(yaw) * FREE_RANGE, FREE_HEIGHT, me.z + Math.cos(yaw) * FREE_RANGE];
  }
  let yaw = Math.atan2(point[0] - me.x, point[2] - me.z) + error;
  if (error) {
    const d = Math.hypot(point[0] - me.x, point[2] - me.z);
    point = [me.x + Math.sin(yaw) * d, point[1], me.z + Math.cos(yaw) * d];
  }
  yaw = Math.atan2(point[0] - me.x, point[2] - me.z);
  const from = handOf(me.x, me.z, yaw);
  return { yaw, target, from, v: velocityTo(from, point, speed) };
}
