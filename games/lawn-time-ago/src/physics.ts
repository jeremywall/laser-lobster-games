import { fromSlab, inPond, onSlab } from './history.ts';
import type { Ground } from './history.ts';
import {
  BAG_SLOW, BIG_BOOST, BOOST_GAS, BOOST_SPEED, BRAKE, BUMP_BOUNCE, BUMP_MIN, BUMP_SHOVE, COAST, CUT_HALF, DRIFT_BEND, DRIFT_BIG, DRIFT_KEEP,
  DRIFT_SMALL, DRIFT_SPEED, DRIFT_STEER, DRIFT_TOP, DRIFT_TURN, EDGE, GAS, HALF_WIDTH, KNOCK_FADE, KNOCK_MAX, MOWER_RADIUS, OVER_SPEED,
  PIVOT_SPEED, REVERSE_GAS, REVERSE_SPEED, ROCKET_SPEED, SLIDE_DRAG, SLIDE_STEER, SLOW_TOP, SMALL_BOOST, SPIN_DRAG, SPIN_SPEED, STRIP_BOOST, TOP_SPEED, TURN, TURN_FADE,
} from './tuning.ts';

/**
 * How mowers move. The browser runs the same code for your own mower, so it answers the
 * controls straight away instead of waiting for the server.
 */

export interface Body {
  x: number;
  z: number;
  yaw: number;
  /** Forward speed. */
  speed: number;
  /** A slide from being bumped, in units/s, that fades away. It isn't steered. */
  kx: number;
  kz: number;
  /** Which way it's sliding round a corner: -1 left, 1 right, 0 not drifting. */
  drift: number;
  /** How much boost the slide has earned, in seconds of hard sliding. */
  charge: number;
  /** Seconds of boost left. */
  boost: number;
  /** Seconds of that boost left as a rocket mower, which is faster. */
  rocket: number;
  /** Seconds left of floating over the pond and anything lying on the track. */
  hover: number;
  /** Seconds left of being held up by whatever hit it, and how: one of HURTS. */
  hurt: number;
  how: number;
  /** How full its bag of clippings is, 0 to 1. A full one is a bit slower. */
  bag: number;
}

/** The ways of being held up: spinning round, slowed right down, or sliding with hardly any steering. */
export const HURTS = { spin: 1, slow: 2, slide: 3 } as const;

export interface Drive {
  /** -1 (left) to 1 (right). */
  steer: number;
  /** -1 (brake, then reverse) to 1. */
  gas: number;
  drift: boolean;
}

export const newBody = (at: { x: number; z: number; yaw: number }, speed = 0): Body => ({
  x: at.x, z: at.z, yaw: at.yaw, speed, kx: 0, kz: 0, drift: 0, charge: 0, boost: 0, rocket: 0, hover: 0, hurt: 0, how: 0, bag: 0,
});

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** How good a boost this much charge is worth: 0 none, 1 small, 2 big. */
export const chargeLevel = (charge: number): 0 | 1 | 2 => (charge >= DRIFT_BIG ? 2 : charge >= DRIFT_SMALL ? 1 : 0);

function endDrift(b: Body, earned: boolean): void {
  const level = earned ? chargeLevel(b.charge) : 0;
  if (level > 0) b.boost = Math.max(b.boost, level === 2 ? BIG_BOOST : SMALL_BOOST);
  b.drift = 0;
  b.charge = 0;
}

/**
 * Moves a mower by `dt` seconds. `near` is roughly how far round the track it already is.
 * Returns how far round it is now.
 */
export function stepMower(b: Body, drive: Drive, ground: Ground, dt: number, near: number): number {
  const hurt = b.hurt > 0 ? b.how : 0;
  const loose = hurt === HURTS.spin || hurt === HURTS.slide;
  const steer = loose ? drive.steer * SLIDE_STEER : drive.steer;
  const gas = loose ? 0 : drive.gas;
  b.hurt = Math.max(0, b.hurt - dt);

  if (hurt) endDrift(b, false);
  else if (b.drift !== 0) {
    if (!drive.drift) endDrift(b, true);
    else if (gas < 0 || b.speed < DRIFT_KEEP) endDrift(b, false);
  } else if (drive.drift && gas >= 0 && b.speed >= DRIFT_SPEED && Math.abs(steer) >= DRIFT_STEER) {
    b.drift = Math.sign(steer);
    b.charge = 0;
  }

  const boosting = b.boost > 0 && !hurt;
  if (boosting) b.speed += BOOST_GAS * dt;
  else if (gas > 0) b.speed += GAS * gas * dt;
  else if (gas < 0) b.speed += (b.speed > 0 ? BRAKE : REVERSE_GAS) * gas * dt;
  else b.speed *= Math.exp(-COAST * dt);
  if (loose && b.speed > SPIN_SPEED) b.speed = Math.max(SPIN_SPEED, b.speed * Math.exp(-(hurt === HURTS.spin ? SPIN_DRAG : SLIDE_DRAG) * dt));
  const limit = boosting ? (b.rocket > 0 ? ROCKET_SPEED : BOOST_SPEED) : (hurt === HURTS.slow ? SLOW_TOP : b.drift !== 0 ? DRIFT_TOP : TOP_SPEED) * (1 - BAG_SLOW * b.bag);
  // Too fast, such as when a boost runs out, means easing back down to the limit.
  if (b.speed > limit) b.speed = Math.max(limit, b.speed - (OVER_SPEED + (boosting ? BOOST_GAS : GAS)) * dt);
  b.speed = Math.max(-REVERSE_SPEED, b.speed);
  b.boost = Math.max(0, b.boost - dt);
  b.rocket = Math.max(0, b.rocket - dt);

  // Steering right makes yaw smaller.
  if (b.drift !== 0) {
    const turn = DRIFT_TURN + steer * b.drift * DRIFT_BEND;
    b.yaw -= b.drift * turn * dt;
    b.charge += clamp(turn / DRIFT_TURN, 0.3, 1.2) * dt;
  } else {
    const pace = gas > 0 ? Math.max(b.speed, PIVOT_SPEED) : b.speed;
    b.yaw -= steer * clamp(pace / 7, -1, 1) * (TURN - TURN_FADE * Math.min(1, Math.abs(b.speed) / TOP_SPEED)) * dt;
  }
  b.x += (Math.sin(b.yaw) * b.speed + b.kx) * dt;
  b.z += (Math.cos(b.yaw) * b.speed + b.kz) * dt;
  const fade = Math.exp(-KNOCK_FADE * dt);
  b.kx *= fade;
  b.kz *= fade;
  if (Math.hypot(b.kx, b.kz) < 0.05) b.kx = b.kz = 0;

  const wet = inPond(ground.course, b.x, b.z);
  if (wet && b.hover <= 0) b.speed *= Math.exp(-9 * dt);
  // It never runs out over the water.
  if (b.hover > 0) b.hover = Math.max(wet ? 0.05 : 0, b.hover - dt);
  if (!hurt) for (const strip of ground.strips) if (fromSlab(strip, b.x, b.z) === 0) b.boost = Math.max(b.boost, STRIP_BOOST);
  for (const wall of ground.walls) hitWall(b, wall, ground.course.spots[wall.spot]!.side, dt);
  return stayOn(b, ground, near, dt);
}

/** Keeps a mower on the track, or in the shortcut when it's open. Returns how far round it is. */
export function stayOn(b: Body, ground: Ground, near: number, dt: number): number {
  const { track } = ground.course;
  const at = track.locate(b.x, b.z, near);
  const over = Math.abs(at.side) - (HALF_WIDTH - EDGE);
  if (over <= 0) return at.s;
  if (ground.open) {
    const cut = track.locateCut(b.x, b.z);
    const s = Math.abs(at.side) <= HALF_WIDTH ? at.s : track.cutProgress(cut.d);
    const cutOver = Math.abs(cut.side) - (CUT_HALF - EDGE);
    if (cutOver <= 0) return s;
    if (cutOver < over) {
      const c = track.cutPoint(cut.d);
      push(b, -Math.cos(c.yaw) * Math.sign(cut.side), Math.sin(c.yaw) * Math.sign(cut.side), cutOver, Math.sin(c.yaw), Math.cos(c.yaw), dt);
      return s;
    }
  }
  const c = track.center(at.s);
  const out = Math.sign(at.side);
  push(b, c.rx * out, c.rz * out, over, Math.sin(c.yaw), Math.cos(c.yaw), dt);
  return at.s;
}

/** A grown hedge across part of the track, on the right if `side` is over 0. */
function hitWall(b: Body, wall: Ground['walls'][number], side: number, dt: number): void {
  const { along, across } = onSlab(wall, b.x, b.z);
  const fx = Math.sin(wall.yaw);
  const fz = Math.cos(wall.yaw);
  // From the nearest bit of the wall to the mower, in the wall's own directions.
  const da = along - clamp(along, -wall.long, wall.long);
  const dc = across - clamp(across, -wall.wide, wall.wide);
  const d = Math.hypot(da, dc);
  if (d >= MOWER_RADIUS) return;
  // Right inside it (put there by a bump): out the nearer face.
  const na = d > 0 ? da / d : Math.sign(along) || -1;
  const nc = d > 0 ? dc / d : 0;
  const over = d > 0 ? MOWER_RADIUS - d : wall.long - Math.abs(along) + MOWER_RADIUS;
  // Slide toward the end that isn't at the edge of the track.
  const open = -Math.sign(side);
  push(b, -(na * fx - nc * fz), -(na * fz + nc * fx), over, -fz * open, fx * open, dt);
}

/**
 * Up against something solid. (nx, nz) points into it, `over` is how far in you are, and (tx, tz)
 * is the way along it that gets you somewhere. Scraping along costs a little speed and driving
 * straight at it a lot. Either way it turns you along it, so nobody stays stuck nose first.
 */
function push(b: Body, nx: number, nz: number, over: number, tx: number, tz: number, dt: number): void {
  b.x -= nx * over;
  b.z -= nz * over;
  const way = b.speed < 0 ? -1 : 1;
  const into = (Math.sin(b.yaw) * nx + Math.cos(b.yaw) * nz) * way;
  if (into > 0) {
    b.speed *= Math.exp(-dt * (into > 0.5 ? 14 : 2.5));
    if (b.speed > 0) {
      const ahead = Math.sin(b.yaw) * tx + Math.cos(b.yaw) * tz;
      // Along it the way you're already going, unless you're facing right at it.
      const sign = ahead > -0.35 ? 1 : -1;
      const turn = angleTo(b.yaw, Math.atan2(tx * sign, tz * sign));
      b.yaw += clamp(turn, -1.8 * dt, 1.8 * dt);
    }
    if (into > 0.6) endDrift(b, false);
  }
  const slide = b.kx * nx + b.kz * nz;
  if (slide > 0) {
    b.kx -= nx * slide;
    b.kz -= nz * slide;
  }
}

/**
 * Two mowers touching bounce apart like bumper cars. Both are circles of MOWER_RADIUS with the
 * same weight. They're moved apart so they only just touch, then each gets an equal and
 * opposite kick along the line between them, harder the faster they closed. The part of the
 * kick along a mower's nose changes its speed; the rest is a sideways knock that fades, and
 * it's a bit bigger than life so a good shove can put someone in the pond.
 *
 * With `solid`, only `a` moves: the browser uses it to bump your own mower off where the others
 * are drawn. Returns the closing speed, or -1 if they weren't touching.
 */
export function collide(a: Body, b: Body, solid = false): number {
  const reach = MOWER_RADIUS * 2;
  let dx = b.x - a.x;
  let dz = b.z - a.z;
  let d = Math.hypot(dx, dz);
  if (d >= reach) return -1;
  const overlap = reach - d;
  if (d < 0.01) {
    // Right on top of each other: part sideways from a's point of view.
    dx = Math.cos(a.yaw);
    dz = -Math.sin(a.yaw);
    d = 1;
  }
  const nx = dx / d;
  const nz = dz / d;
  const share = solid ? 1 : 0.5;
  a.x -= nx * overlap * share;
  a.z -= nz * overlap * share;
  if (!solid) {
    b.x += nx * overlap * share;
    b.z += nz * overlap * share;
  }
  const along = (k: Body) => (Math.sin(k.yaw) * k.speed + k.kx) * nx + (Math.cos(k.yaw) * k.speed + k.kz) * nz;
  const closing = along(a) - along(b);
  const kick = Math.max(((1 + BUMP_BOUNCE) / 2) * Math.max(0, closing), BUMP_MIN / 2);
  knock(a, -nx * kick, -nz * kick);
  if (!solid) knock(b, nx * kick, nz * kick);
  return Math.max(0, closing);
}

/** Adds a change of velocity to a mower: along its nose to its speed, the rest as a knock. */
export function knock(k: Body, vx: number, vz: number): void {
  const fx = Math.sin(k.yaw);
  const fz = Math.cos(k.yaw);
  const want = k.speed + vx * fx + vz * fz;
  // Nobody's pushed faster than a boost, and a rocket mower keeps what it had.
  const speed = clamp(want, -REVERSE_SPEED, Math.max(BOOST_SPEED, k.speed));
  const over = want - speed;
  k.speed = speed;
  const side = (vx * fz - vz * fx) * BUMP_SHOVE;
  k.kx += fz * side + fx * over;
  k.kz += -fx * side + fz * over;
  const size = Math.hypot(k.kx, k.kz);
  if (size > KNOCK_MAX) {
    k.kx *= KNOCK_MAX / size;
    k.kz *= KNOCK_MAX / size;
  }
}
