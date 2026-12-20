/**
 * How players run and dodge. The server runs it for everyone, and your browser runs the same code
 * for the player you steer, so it moves the moment you press. Plain numbers, so the tests can run it.
 */
import { angleTo, approach, BODY_RADIUS, HALF_WIDTH, sideOf } from './shared.ts';
import type { Team } from './shared.ts';

/** Top speed, in units a second. */
export const RUN_SPEED = 5.6;
/** Winding up a fastball, ducking, and just after a throw, players are slower. */
export const CHARGE_SLOW = 0.45;
export const DUCK_SLOW = 0.4;
export const THROW_SLOW = 0.6;
/** How quickly speed changes, units/s². High, so it feels snappy. */
export const ACCEL = 32;
/** How fast players turn, radians a second. */
export const TURN_RATE = 14;
/** A dodge: a dive sideways this fast, for this long, then this long before the next. */
export const DODGE_SPEED = 8.5;
export const DODGE_SECONDS = 0.4;
export const DODGE_COOLDOWN = 1.1;

export interface Mover {
  team: Team;
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
}

/** A player's top speed for what they're doing. */
export function speedFor(act: string, ducking: boolean): number {
  if (ducking) return RUN_SPEED * DUCK_SLOW;
  if (act === 'charge') return RUN_SPEED * CHARGE_SLOW;
  if (act === 'throw' || act === 'caught' || act === 'fumble') return RUN_SPEED * THROW_SLOW;
  return RUN_SPEED;
}

/**
 * Keeps a player inside the gym: off the side walls and the back wall (or the closing walls in
 * sudden death, `backLimit` from the center line). Nothing stops them at the center line (that's
 * their own lookout), except during the opening rush, when `wall` (> 0) keeps them that far from it.
 */
export function keepIn(m: Mover, backLimit: number, wall = 0): void {
  const side = HALF_WIDTH - BODY_RADIUS;
  if (Math.abs(m.x) > side) {
    m.x = Math.sign(m.x) * side;
    m.vx = 0;
  }
  const back = backLimit - BODY_RADIUS;
  const s = sideOf(m.team);
  if (m.z * s > back) {
    m.z = s * back;
    m.vz = 0;
  }
  if (wall > 0 && m.z * s < wall) {
    m.z = s * wall;
    if (m.vz * s < 0) m.vz = 0;
  }
}

/**
 * Moves a player one step toward the way `move` points (in court units, each -1 to 1), at up to
 * `speed` units a second. A dodge (`dodge` > 0, seconds left, along x by `dir`) takes over. During
 * the opening rush, `wall` stops them that far short of the center line (see keepIn).
 */
export function stepMove(
  m: Mover, move: readonly [number, number], speed: number, dt: number, backLimit: number,
  dodge: { left: number; dir: number } | null = null, wall = 0,
): void {
  if (dodge && dodge.left > 0) {
    m.vx = dodge.dir * DODGE_SPEED;
    m.vz = approach(m.vz, 0, ACCEL * dt);
  } else {
    let [mx, mz] = move;
    const size = Math.hypot(mx, mz);
    if (size > 1) {
      mx /= size;
      mz /= size;
    }
    const step = ACCEL * dt;
    m.vx = approach(m.vx, mx * speed, step);
    m.vz = approach(m.vz, mz * speed, step);
  }
  m.x += m.vx * dt;
  m.z += m.vz * dt;
  keepIn(m, backLimit, wall);
}

/** Turns to face `yaw`, at the turn rate. */
export function turnToward(m: { yaw: number }, yaw: number, dt: number): void {
  const d = angleTo(m.yaw, yaw);
  m.yaw += Math.sign(d) * Math.min(Math.abs(d), TURN_RATE * dt);
}

/** Straight across the center line, at the other team. */
export const forwardYaw = (team: Team) => (team === 0 ? 0 : Math.PI);
