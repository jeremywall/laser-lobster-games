/**
 * How lobsters run. The server runs it for everyone, and your browser runs the same code for the
 * lobster you steer, so it moves the moment you press. Plain numbers, so the tests can run it.
 */
import { angleTo, approach, HALF_LENGTH, HALF_WIDTH } from './shared.ts';

/** Top speeds, in units a second. */
export const RUN_SPEED = 5.4;
/** Holding the ball is a little slower than running without it. */
export const BALL_SPEED = 4.9;
/** Sprint, while the bar lasts. */
export const SPRINT_BOOST = 1.45;
/** How quickly speed changes, units/s². High, so it feels snappy. */
export const ACCEL = 28;
/** A full sprint bar lasts 1/SPRINT_DRAIN seconds, and refills at SPRINT_FILL a second after SPRINT_REST. */
export const SPRINT_DRAIN = 0.6;
export const SPRINT_FILL = 0.28;
export const SPRINT_REST = 0.5;
/** How fast lobsters turn to face where they run, radians a second. */
export const TURN_RATE = 14;
/** How far past the lines a lobster may stand. The half-court line is a soft edge. */
export const SIDE_LIMIT = HALF_WIDTH - 0.25;
export const BACK_LIMIT = HALF_LENGTH + 0.8;

export interface Mover {
  x: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  /** Sprint left, 0 to 1. */
  sprint: number;
  /** Seconds until the sprint bar starts filling again. */
  sprintRest: number;
}

/**
 * Moves a lobster one step toward the way `move` points (in court units, each -1 to 1), at up to
 * `speed` units a second (see `speedFor`), faster while sprinting.
 */
export function stepMove(m: Mover, move: readonly [number, number], sprintHeld: boolean, speed: number, dt: number): void {
  let [mx, mz] = move;
  const size = Math.hypot(mx, mz);
  if (size > 1) {
    mx /= size;
    mz /= size;
  }
  const sprinting = sprintHeld && size > 0.2 && m.sprint > 0 && speed > 0;
  if (sprinting) {
    m.sprint = Math.max(0, m.sprint - SPRINT_DRAIN * dt);
    m.sprintRest = SPRINT_REST;
  } else if (m.sprintRest > 0) {
    m.sprintRest = Math.max(0, m.sprintRest - dt);
  } else {
    m.sprint = Math.min(1, m.sprint + SPRINT_FILL * dt);
  }
  const top = speed * (sprinting ? SPRINT_BOOST : 1);
  const step = ACCEL * dt;
  m.vx = approach(m.vx, mx * top, step);
  m.vz = approach(m.vz, mz * top, step);
  m.x += m.vx * dt;
  m.z += m.vz * dt;
  if (Math.abs(m.x) > SIDE_LIMIT) {
    m.x = Math.sign(m.x) * SIDE_LIMIT;
    m.vx = 0;
  }
  if (m.z < 0.25 || m.z > BACK_LIMIT) {
    m.z = Math.max(0.25, Math.min(BACK_LIMIT, m.z));
    m.vz = 0;
  }
  if (Math.hypot(m.vx, m.vz) > 0.6) turnToward(m, Math.atan2(m.vx, m.vz), dt);
}

/** Spinning past a defender is quicker; winding up a shot is nearly standing still. */
export const SPIN_BOOST = 1.35;
export const WINDUP_SLOW = 0.25;

/** A lobster's top speed for what it's doing. */
export function speedFor(holding: boolean, act: string): number {
  const base = holding ? BALL_SPEED : RUN_SPEED;
  if (act === 'windup') return base * WINDUP_SLOW;
  if (act === 'spin') return base * SPIN_BOOST;
  if (act === 'shoot' || act === 'pass') return base * 0.5;
  return base;
}

/** Turns to face `yaw`, at the turn rate. */
export function turnToward(m: { yaw: number }, yaw: number, dt: number): void {
  const d = angleTo(m.yaw, yaw);
  m.yaw += Math.sign(d) * Math.min(Math.abs(d), TURN_RATE * dt);
}
