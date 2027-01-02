import { ceilingAt, groundAt, wallsAt } from './arena.ts';
import {
  AIR_TURN, BOUNCE, BRAKE, CAR_HEIGHT, CAR_RADIUS, DRIFT_GRIP, DRIFT_SLIDE, DRIFT_TURN, GAS, GRAVITY, GRIP, LAUNCH, PART_SPEED,
  REVERSE_GAS, REVERSE_SPEED, ROOF_HOP, ROOF_SECONDS, SLOPE_PULL, TOP_SPEED, TURBO_AIR_FILL, TURBO_DRIFT_FILL,
  TURBO_FILL, TURBO_GAS, TURBO_MAX, TURBO_NEEDED, TURBO_SPEED, TURBO_USE, TURN_FAST, TURN_SLOW,
} from './tuning.ts';

/**
 * How cars move. The browser runs the same code for your own car, so it answers the controls
 * straight away instead of waiting for the server.
 */

export interface Body {
  x: number;
  /** The height of the wheels. */
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yaw: number;
  /** How far it's rolled over sideways, -π to π. 0 is the right way up. */
  roll: number;
  /** Tumbling, in radians a second. */
  spin: number;
  /** Seconds left lying on its roof. */
  roof: number;
  /** Seconds since it left the ground; 0 on the ground. */
  air: number;
  /** The turbo meter, 0 to TURBO_MAX. */
  turbo: number;
  boosting: boolean;
  drifting: boolean;
}

export interface Drive {
  /** -1 (left) to 1 (right). */
  steer: number;
  /** -1 (brake, then reverse) to 1. */
  gas: number;
  turbo: boolean;
  drift: boolean;
}

export const IDLE: Drive = { steer: 0, gas: 0, turbo: false, drift: false };

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
/** An angle as the same one between -π and π. */
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => wrapAngle(to - from);
const toward = (now: number, want: number, by: number) => (now < want ? Math.min(want, now + by) : Math.max(want, now - by));

/** How fast it's going along its nose. */
export const speedOf = (b: Body) => b.vx * Math.sin(b.yaw) + b.vz * Math.cos(b.yaw);

export function newBody(x: number, z: number, yaw: number, turbo: number): Body {
  return {
    x, y: groundAt(x, z, 50).y, z, vx: 0, vy: 0, vz: 0, yaw, roll: 0, spin: 0, roof: 0, air: 0, turbo, boosting: false, drifting: false,
  };
}

/** Moves a car on by `dt` seconds (at most STEP_S). */
export function stepCar(b: Body, drive: Drive, dt: number): void {
  const grounded = b.air === 0;
  const helpless = b.roof > 0;
  const steer = helpless ? 0 : drive.steer;
  const gas = helpless ? 0 : drive.gas;

  // --- Turbo ---
  b.boosting = drive.turbo && !helpless && b.turbo > (b.boosting ? 0 : TURBO_NEEDED);
  if (b.boosting) b.turbo = Math.max(0, b.turbo - TURBO_USE * dt);
  else b.turbo = Math.min(TURBO_MAX, b.turbo + (!grounded ? TURBO_AIR_FILL : b.drifting ? TURBO_DRIFT_FILL : TURBO_FILL) * dt);

  // --- Engine and steering ---
  let fx = Math.sin(b.yaw);
  let fz = Math.cos(b.yaw);
  let ahead = b.vx * fx + b.vz * fz;
  let side = b.vz * fx - b.vx * fz;
  const top = b.boosting ? TURBO_SPEED : TOP_SPEED;
  if (grounded && !helpless) {
    if (ahead > top) ahead = toward(ahead, top, 30 * dt);
    else if (b.boosting) ahead = Math.min(top, ahead + TURBO_GAS * dt);
    else if (gas > 0) ahead = Math.min(top, ahead + (ahead < 0 ? BRAKE : GAS) * gas * dt);
    else if (gas < 0) ahead = ahead > 0 ? Math.max(0, ahead + BRAKE * gas * dt) : toward(ahead, -REVERSE_SPEED, -REVERSE_GAS * gas * dt);
    else ahead *= Math.exp(-0.7 * dt);
  } else if (!grounded && b.boosting && ahead < top) {
    ahead = Math.min(top, ahead + 16 * dt);
  } else if (grounded) {
    // Sliding on its roof.
    ahead *= Math.exp(-1.6 * dt);
    side *= Math.exp(-1.6 * dt);
  }
  b.vx = fx * ahead - fz * side;
  b.vz = fz * ahead + fx * side;

  if (!grounded) {
    b.yaw = wrapAngle(b.yaw - steer * AIR_TURN * dt);
    b.drifting = false;
  } else if (!helpless) {
    let bite = clamp(ahead / 8, -1, 1);
    // With the gas down it always turns a little, so you can steer off a wall you're nosed into.
    if (gas > 0 && bite >= 0) bite = Math.max(bite, 0.4);
    const pace = Math.min(1, Math.abs(ahead) / TURBO_SPEED);
    b.yaw = wrapAngle(b.yaw - steer * bite * (TURN_SLOW + (TURN_FAST - TURN_SLOW) * pace) * (drive.drift ? DRIFT_TURN : 1) * dt);
    fx = Math.sin(b.yaw);
    fz = Math.cos(b.yaw);
    ahead = b.vx * fx + b.vz * fz;
    side = b.vz * fx - b.vx * fz;
    const before = Math.hypot(ahead, side);
    side *= Math.exp(-(drive.drift ? DRIFT_GRIP : GRIP) * dt);
    // The tires turn most of the slide into going forward, so corners don't cost much speed.
    const kept = Math.sqrt(Math.max(0, before * before - side * side));
    ahead += (Math.sign(ahead) * kept - ahead) * 0.75;
    b.vx = fx * ahead - fz * side;
    b.vz = fz * ahead + fx * side;
    b.drifting = drive.drift && Math.abs(side) > DRIFT_SLIDE;
  }

  // --- Moving, and the walls ---
  const under = groundAt(b.x, b.z, b.y);
  if (grounded) {
    b.vx -= under.gx * GRAVITY * SLOPE_PULL * dt;
    b.vz -= under.gz * GRAVITY * SLOPE_PULL * dt;
  }
  b.x += b.vx * dt;
  b.z += b.vz * dt;
  wallsAt(b.x, b.z, b.y, ({ nx, nz, by }) => {
    b.x += nx * by;
    b.z += nz * by;
    const into = -(b.vx * nx + b.vz * nz);
    if (into <= 0) return;
    b.vx += nx * into * 1.25;
    b.vz += nz * into * 1.25;
    // Hitting the wall at the top of the bowl doesn't fling you into the sky.
    if (grounded) b.vy = Math.min(b.vy, 4);
    // Driving at a wall turns the nose along it, so you slide off instead of getting stuck.
    if (gas > 0 && grounded) {
      const nose = Math.sin(b.yaw) * nz - Math.cos(b.yaw) * nx;
      const facing = -(Math.sin(b.yaw) * nx + Math.cos(b.yaw) * nz);
      if (facing > 0.1) b.yaw = wrapAngle(b.yaw + (Math.abs(nose) > 0.02 ? -Math.sign(nose) : 1) * 5 * dt);
    }
  });

  // --- Up and down ---
  const g = groundAt(b.x, b.z, b.y);
  /** How fast the ground rises under us as we move along it. */
  const climb = g.gx * b.vx + g.gz * b.vz;
  const stays = grounded && b.vy - climb < LAUNCH && g.y > b.y - 0.5;
  b.vy -= GRAVITY * dt;
  const ny = b.y + b.vy * dt;
  const roof = ceilingAt(b.x, b.z, b.y) - CAR_HEIGHT;
  if (stays || ny <= g.y) {
    if (!grounded) land(b);
    b.y = g.y;
    b.vy = climb;
    b.air = 0;
  } else {
    b.y = ny > roof ? Math.max(g.y, roof) : ny;
    if (ny > roof) b.vy = Math.min(0, b.vy);
    b.air += dt;
  }

  // --- The right way up ---
  if (b.air > 0) {
    // A tumble carries on in the air; otherwise the car levels itself, so it lands well.
    if (b.spin !== 0) b.roll = wrapAngle(b.roll + b.spin * dt);
    else b.roll *= Math.exp(-7 * dt);
  } else if (b.roof > 0) {
    b.roll = toward(b.roll, b.roll < 0 ? -Math.PI : Math.PI, 8 * dt);
    b.roof -= dt;
    if (b.roof <= 0) {
      // Flips itself back with a hop.
      b.roof = 0;
      b.vy = ROOF_HOP;
      b.y += 0.01;
      b.air = dt;
    }
  } else {
    b.roll *= Math.exp(-10 * dt);
  }
}

function land(b: Body): void {
  b.spin = 0;
  if (Math.cos(b.roll) < 0.25) b.roof = ROOF_SECONDS;
}

export interface Crash {
  /** From the first car to the second. */
  nx: number;
  nz: number;
  /** How fast they closed in, never below 0. */
  closing: number;
  /** How much of that was the first car driving at the second, 0 to 1. */
  share: number;
}

/**
 * Two cars touching bounce apart. They're moved so they only just touch, and get a kick along the
 * line between them: the one that was driven into gets more of it. Returns null if they don't
 * touch. With `solid`, only `a` moves: the browser uses it to bump your own car off where the
 * others are drawn.
 */
export function collide(a: Body, b: Body, solid = false): Crash | null {
  if (Math.abs(a.y - b.y) > CAR_HEIGHT) return null;
  const reach = CAR_RADIUS * 2;
  let dx = b.x - a.x;
  let dz = b.z - a.z;
  let d = Math.hypot(dx, dz);
  if (d >= reach) return null;
  const overlap = reach - d;
  if (d < 0.01) {
    dx = Math.cos(a.yaw);
    dz = -Math.sin(a.yaw);
    d = 1;
  }
  const nx = dx / d;
  const nz = dz / d;
  a.x -= nx * overlap * (solid ? 1 : 0.5);
  a.z -= nz * overlap * (solid ? 1 : 0.5);
  if (!solid) {
    b.x += nx * overlap * 0.5;
    b.z += nz * overlap * 0.5;
  }
  const mine = a.vx * nx + a.vz * nz;
  const theirs = -(b.vx * nx + b.vz * nz);
  const closing = Math.max(0, mine + theirs);
  const at = Math.max(0, mine);
  const back = Math.max(0, theirs);
  const share = at + back > 0 ? at / (at + back) : 0.5;
  const kick = Math.max((1 + BOUNCE) * closing, PART_SPEED);
  // Half each when both drive in; the one doing all the driving takes only 40% of the kick.
  const forA = 0.5 - 0.1 * (share * 2 - 1);
  a.vx -= nx * kick * forA;
  a.vz -= nz * kick * forA;
  if (!solid) {
    b.vx += nx * kick * (1 - forA);
    b.vz += nz * kick * (1 - forA);
  }
  return { nx, nz, closing, share };
}

/** Throws a car into a tumble. `way` is 1 or -1. */
export function tumble(b: Body, hit: number, way: number): void {
  b.vy = Math.min(14, Math.max(b.vy, 0) + 5 + hit * 0.07);
  b.y += 0.01;
  b.air = Math.max(b.air, 0.001);
  b.spin = way * (4 + hit * 0.06);
  b.roof = 0;
}
