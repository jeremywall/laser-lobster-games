import { bowlAt, bowlSlope, ceilingAt, FLAT_RADIUS, groundAt, RIM_HEIGHT, RIM_RADIUS, wallsAt } from './arena.ts';
import {
  AIR_TURN, BOUNCE, BRAKE, CAR_HEIGHT, CAR_RADIUS, CLIMB_FADE, DRIFT_GRIP, DRIFT_SLIDE, DRIFT_TURN, GAS, GRAVITY, GRIP, LAUNCH, PART_SPEED, PULL,
  REVERSE_GAS, REVERSE_SPEED, RIM_BRAKE, RIM_IN, RIM_OVER, RIM_TURN, ROOF_HOP, ROOF_SECONDS, SLIP_GAS, SLIP_GRIP, SLIP_RATE, SLIP_SWAY, SLOPE_KEEP,
  SLOPE_PULL, SLOW_CLIMB, SWING,
  TOP_SPEED, TURBO_AIR_FILL, TURBO_DRIFT_FILL, TURBO_FILL, TURBO_GAS, TURBO_MAX, TURBO_NEEDED, TURBO_SPEED, TURBO_USE, TURN_FAST, TURN_SLOW,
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
  /** Which way the nose points, as if the floor under it were laid out flat: on the side of the bowl, straight out is straight up. */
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
  /** Seconds left of sliding about on hairspray. */
  slip: number;
  /** The speed a magnet is dragging it at, laid out flat like its yaw. 0 and 0 when none is. */
  pullX: number;
  pullZ: number;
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


/**
 * How a car is tipped by the side of the bowl. Out is (rx, rz), a unit vector from the middle.
 * `sin` and `cos` are of how steep it is: 0 and 1 on the flat, and nearly 1 and 0 at the rim.
 */
export interface Tip { rx: number; rz: number; sin: number; cos: number }
const LEVEL: Tip = { rx: 1, rz: 0, sin: 0, cos: 1 };

/** How the bowl tips something at this spot. In the air, cars stay level until the steep part, and over the rim they stay as it left them. */
export function tipAt(x: number, z: number, flying: boolean): Tip {
  const r = Math.hypot(x, z);
  if (r <= FLAT_RADIUS) return LEVEL;
  const slope = bowlSlope(r);
  let steep = Math.atan(slope);
  if (flying) {
    const t = clamp((slope - 0.6) / 0.8, 0, 1);
    steep *= t * t * (3 - 2 * t);
  }
  return { rx: x / r, rz: z / r, sin: Math.sin(steep), cos: Math.cos(steep) };
}
export const tipOf = (b: Body): Tip => tipAt(b.x, b.z, b.air > 0);

/** Something flat, such as the way a nose points, tipped up the side of the bowl. */
export function tipUp(t: Tip, fx: number, fz: number): [x: number, y: number, z: number] {
  const out = fx * t.rx + fz * t.rz;
  return [fx + t.rx * out * (t.cos - 1), out * t.sin, fz + t.rz * out * (t.cos - 1)];
}
/** And back: a speed along the slope, laid out flat. Speed away from the slope is left out. */
export function layFlat(t: Tip, x: number, y: number, z: number): [x: number, z: number] {
  const out = x * t.rx + z * t.rz;
  const along = out * t.cos + y * t.sin;
  return [x + t.rx * (along - out), z + t.rz * (along - out)];
}
/** A car's speed laid out flat, to go with its yaw. */
export const flatSpeed = (b: Body) => layFlat(tipOf(b), b.vx, b.vy, b.vz);

/** How fast it's going along its nose. */
export function speedOf(b: Body): number {
  const [vx, vz] = flatSpeed(b);
  return vx * Math.sin(b.yaw) + vz * Math.cos(b.yaw);
}

export function newBody(x: number, z: number, yaw: number, turbo: number): Body {
  return {
    x, y: groundAt(x, z, 50).y, z, vx: 0, vy: 0, vz: 0, yaw, roll: 0, spin: 0, roof: 0, air: 0, turbo, boosting: false, drifting: false,
    slip: 0, pullX: 0, pullZ: 0,
  };
}

/** Moves a car on by `dt` seconds (at most STEP_S). */
export function stepCar(b: Body, drive: Drive, dt: number): void {
  const grounded = b.air === 0;
  const helpless = b.roof > 0;
  const r = Math.hypot(b.x, b.z);
  /** Driving on the side of the bowl. Speeds are laid out flat for that, so driving works as it does anywhere else. */
  const climbing = grounded && r > FLAT_RADIUS;
  const tip = tipOf(b);
  /** Flying at or over the top of the bowl, where the car turns itself to come down nose first. */
  const over = !grounded && tip.sin > 0.5;
  const steer = helpless ? 0 : drive.steer;
  const slipping = b.slip > 0;
  const gas = (helpless ? 0 : drive.gas) * (slipping ? SLIP_GAS : 1);
  const pulled = b.pullX !== 0 || b.pullZ !== 0;

  // --- Turbo ---
  b.boosting = drive.turbo && !helpless && !slipping && !over && b.turbo > (b.boosting ? 0 : TURBO_NEEDED);
  if (b.boosting) b.turbo = Math.max(0, b.turbo - TURBO_USE * dt);
  else b.turbo = Math.min(TURBO_MAX, b.turbo + (!grounded ? TURBO_AIR_FILL : b.drifting ? TURBO_DRIFT_FILL : TURBO_FILL) * dt);

  // --- Engine and steering ---
  if (climbing) [b.vx, b.vz] = layFlat(tip, b.vx, b.vy, b.vz);
  const push = climbing ? Math.max(0, 1 - (CLIMB_FADE * tip.sin) / tip.cos) * dt : dt;
  let fx = Math.sin(b.yaw);
  let fz = Math.cos(b.yaw);
  let ahead = b.vx * fx + b.vz * fz;
  let side = b.vz * fx - b.vx * fz;
  const top = b.boosting ? TURBO_SPEED : TOP_SPEED;
  if (grounded && !helpless) {
    if (ahead > top) ahead = toward(ahead, top, 30 * dt);
    else if (b.boosting) ahead = Math.min(top, ahead + TURBO_GAS * push);
    else if (gas > 0) ahead = Math.min(top, ahead + (ahead < 0 ? BRAKE : GAS) * gas * push);
    else if (gas < 0) ahead = ahead > 0 ? Math.max(0, ahead + BRAKE * gas * dt) : toward(ahead, -REVERSE_SPEED, -REVERSE_GAS * gas * push);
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

  if (over) {
    if (b.spin === 0) turnDown(b, tip, steer, dt);
    b.drifting = false;
  } else if (!grounded) {
    b.yaw = wrapAngle(b.yaw - steer * AIR_TURN * dt);
    b.drifting = false;
  } else if (!helpless) {
    let bite = clamp(ahead / 8, -1, 1);
    // With the gas down it always turns a little, so you can steer off a wall you're nosed into.
    if (gas > 0 && bite >= 0) bite = Math.max(bite, 0.4);
    const pace = Math.min(1, Math.abs(ahead) / TURBO_SPEED);
    b.yaw = wrapAngle(b.yaw - steer * bite * (TURN_SLOW + (TURN_FAST - TURN_SLOW) * pace) * (drive.drift ? DRIFT_TURN : 1) * dt);
    // On hairspray the tail swings from side to side while the car carries on the way it was going.
    if (slipping) b.yaw = wrapAngle(b.yaw + Math.sin(b.slip * SLIP_RATE) * SLIP_SWAY * dt);
    fx = Math.sin(b.yaw);
    fz = Math.cos(b.yaw);
    ahead = b.vx * fx + b.vz * fz;
    side = b.vz * fx - b.vx * fz;
    const before = Math.hypot(ahead, side);
    side *= Math.exp(-(slipping || pulled ? SLIP_GRIP : drive.drift ? DRIFT_GRIP : GRIP) * dt);
    // The tires turn most of the slide into going forward, so corners don't cost much speed.
    const kept = Math.sqrt(Math.max(0, before * before - side * side));
    ahead += (Math.sign(ahead) * kept - ahead) * 0.75;
    b.vx = fx * ahead - fz * side;
    b.vz = fz * ahead + fx * side;
    b.drifting = drive.drift && Math.abs(side) > DRIFT_SLIDE;
  }

  b.slip = Math.max(0, b.slip - dt);
  if (pulled) {
    const [dx, dz] = [b.pullX - b.vx, b.pullZ - b.vz];
    const part = Math.min(1, (PULL * dt) / Math.max(0.01, Math.hypot(dx, dz)));
    b.vx += dx * part;
    b.vz += dz * part;
  }

  // --- Moving, and the walls ---
  if (climbing) {
    climb(b, tip, r, steer, helpless, dt);
    settle(b, dt);
    return;
  }
  if (!grounded) easeIn(b, r, dt);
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
  const rise = g.gx * b.vx + g.gz * b.vz;
  const stays = grounded && b.vy - rise < LAUNCH && g.y > b.y - 0.5;
  b.vy -= GRAVITY * dt;
  const ny = b.y + b.vy * dt;
  const roof = ceilingAt(b.x, b.z, b.y) - CAR_HEIGHT;
  if (stays || ny <= g.y) {
    b.air = 0;
    b.y = g.y;
    if (grounded) b.vy = rise;
    else land(b, rise);
  } else {
    b.y = ny > roof ? Math.max(g.y, roof) : ny;
    if (ny > roof) b.vy = Math.min(0, b.vy);
    b.air += dt;
  }
  settle(b, dt);
}

/** Drives along the side of the bowl, and off the top of it. Speeds come in laid out flat. */
function climb(b: Body, tip: Tip, r: number, steer: number, helpless: boolean, dt: number): void {
  const { rx, rz, sin, cos } = tip;
  b.vx -= rx * GRAVITY * sin * dt;
  b.vz -= rz * GRAVITY * sin * dt;
  let out = b.vx * rx + b.vz * rz;
  const round = b.vz * rx - b.vx * rz;
  // Too slow for the steep part: the nose swings round, and it rolls back down.
  const slow = clamp((sin / cos - 0.45) / 0.4, 0, 1) * clamp(1.5 - Math.hypot(out, round) / (SLOW_CLIMB / 1.5), 0, 1);
  if (slow > 0 && !helpless) {
    const off = sideways(angleTo(b.yaw, Math.atan2(-rx, -rz)), round, steer);
    b.yaw = wrapAngle(b.yaw + clamp(off * 2, -1, 1) * SWING * slow * dt);
  }

  // Up the slope and round it. Going round turns the car with the bowl, more where it's steeper.
  const far = Math.min(RIM_RADIUS, r + out * cos * dt);
  const a = Math.atan2(b.z, b.x) + (round * dt) / r;
  const turn = ((round * dt) / r) * (1 - cos);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  [b.vx, b.vz] = [b.vx * c - b.vz * s, b.vx * s + b.vz * c];
  b.yaw = wrapAngle(b.yaw - turn);
  b.x = Math.cos(a) * far;
  b.z = Math.sin(a) * far;
  b.y = bowlAt(far);
  const there = tipAt(b.x, b.z, false);
  out = b.vx * there.rx + b.vz * there.rz;
  [b.vx, b.vy, b.vz] = tipUp(there, b.vx, b.vz);
  // Off the top, the way the slope points.
  if (far >= RIM_RADIUS - 0.1 && out > 0) b.air = dt;
}

/** The way to turn by `off`: the short way, or if that's nearly half a turn, the way it's going round or being steered. */
function sideways(off: number, round: number, steer: number): number {
  if (Math.abs(off) < 2.6 || Math.abs(round) > 3) return off;
  const way = Math.abs(steer) > 0.2 ? -Math.sign(steer) : 1;
  return Math.sign(off) === way ? off : off + way * Math.PI * 2;
}

/** In the air over the slope, turns the car so its nose points the way it'll be going when it lands. */
function turnDown(b: Body, tip: Tip, steer: number, dt: number): void {
  const high = Math.max(0, b.y - bowlAt(Math.hypot(b.x, b.z)));
  const down = -Math.sqrt(b.vy * b.vy + 2 * GRAVITY * high);
  const left = (b.vy - down) / GRAVITY;
  const round = b.vz * tip.rx - b.vx * tip.rz;
  const out = down * tip.sin;
  const off = sideways(angleTo(b.yaw, Math.atan2(tip.rx * out - tip.rz * round, tip.rz * out + tip.rx * round)), round, steer);
  // Smoothly, and done a little before it lands.
  b.yaw = wrapAngle(b.yaw + clamp((off / Math.max(0.05, left * 0.65)) * dt, -RIM_TURN * dt, RIM_TURN * dt));
}

/**
 * Nobody leaves over the rim. A car flying at it loses its outward speed smoothly as it gets there,
 * and keeps its speed up and round. Then it drifts back in, to come down just inside.
 */
function easeIn(b: Body, r: number, dt: number): void {
  if (r < FLAT_RADIUS) return;
  const rx = b.x / r;
  const rz = b.z / r;
  const out = b.vx * rx + b.vz * rz;
  const home = RIM_RADIUS - RIM_IN;
  // Going up it can float a little past the rim. Coming down it has to be back inside by then.
  const most = Math.sqrt(2 * RIM_BRAKE * Math.max(0, (b.vy > 0 ? RIM_RADIUS + RIM_OVER : home) - r));
  let want = Math.min(out, most);
  if (r > home) want = toward(want, Math.max(-2, (home - r) * 3), RIM_BRAKE * dt);
  want = Math.max(want, out - RIM_BRAKE * 4 * dt);
  // However hard it was thrown.
  want = Math.min(want, (RIM_RADIUS + RIM_OVER - r) / dt - 0.1);
  b.vx += rx * (want - out);
  b.vz += rz * (want - out);
  if (r > home && b.vy < 0 && b.y < RIM_HEIGHT + 1) {
    b.x = rx * home;
    b.z = rz * home;
  }
}

/** Gets the car the right way up, or rolls it on. */
function settle(b: Body, dt: number): void {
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

/** `rise` is how fast the ground goes up under it. */
function land(b: Body, rise: number): void {
  b.spin = 0;
  const tip = tipOf(b);
  if (tip.sin === 0) b.vy = rise;
  else {
    // The slope turns a fall into speed along it, up or down, whichever way it was mostly going.
    const { rx, rz, sin, cos } = tip;
    const out = b.vx * rx + b.vz * rz;
    const along = out * cos + b.vy * sin;
    const least = SLOPE_KEEP * sin * Math.hypot(out, b.vy);
    const keeps = along > 0 ? Math.max(along, least, 0.92 * out) : Math.min(along, -least);
    [b.vx, b.vy, b.vz] = tipUp(tip, b.vx + rx * (keeps - out), b.vz + rz * (keeps - out));
  }
  if (Math.cos(b.roll) < 0.25) b.roof = ROOF_SECONDS;
}

export interface Crash {
  /** From the first car to the second, laid out flat like a yaw. */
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
 * others are drawn. On the side of the bowl and over the rim, that all happens along the slope.
 */
export function collide(a: Body, b: Body, solid = false): Crash | null {
  let dx = b.x - a.x;
  let dz = b.z - a.z;
  const reach = CAR_RADIUS * 2;
  if (Math.abs(dx) >= reach || Math.abs(dz) >= reach) return null;
  const dy = b.y - a.y;
  const t = tipAt(a.x + dx / 2, a.z + dz / 2, a.air > 0 && b.air > 0);
  // How far apart they are away from the slope, then along it.
  if (Math.abs(dy * t.cos - (dx * t.rx + dz * t.rz) * t.sin) > CAR_HEIGHT) return null;
  [dx, dz] = layFlat(t, dx, dy, dz);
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
  const [px, py, pz] = tipUp(t, nx, nz);
  /** Moves a car along the line between them, and gives it a kick. */
  const shove = (c: Body, by: number, kick: number) => {
    c.x += px * by;
    c.z += pz * by;
    c.vx += px * kick;
    c.vz += pz * kick;
    if (t.sin === 0) return;
    c.y += py * by;
    c.vy += py * kick;
    const r = Math.hypot(c.x, c.z);
    const most = RIM_RADIUS + (c.air > 0 ? RIM_OVER : 0);
    if (r > most) {
      c.x *= most / r;
      c.z *= most / r;
    }
    if (c.air === 0) c.y = groundAt(c.x, c.z, c.y).y;
  };
  const mine = a.vx * px + a.vy * py + a.vz * pz;
  const theirs = -(b.vx * px + b.vy * py + b.vz * pz);
  const closing = Math.max(0, mine + theirs);
  const at = Math.max(0, mine);
  const back = Math.max(0, theirs);
  const share = at + back > 0 ? at / (at + back) : 0.5;
  const kick = Math.max((1 + BOUNCE) * closing, PART_SPEED);
  // Half each when both drive in; the one doing all the driving takes only 40% of the kick.
  const forA = 0.5 - 0.1 * (share * 2 - 1);
  shove(a, -overlap * (solid ? 1 : 0.5), -kick * forA);
  if (!solid) shove(b, overlap * 0.5, kick * (1 - forA));
  return { nx, nz, closing, share };
}

/** Throws a car along the ground (x and z laid out flat like a yaw, 1 long) at this much more speed, and `pop` up off it. */
export function throwCar(b: Body, x: number, z: number, speed: number, pop: number): void {
  const t = tipOf(b);
  const [px, py, pz] = tipUp(t, x, z);
  b.vx += px * speed - t.rx * t.sin * pop;
  b.vz += pz * speed - t.rz * t.sin * pop;
  b.vy = Math.max(b.vy, 0) + py * speed + pop * t.cos;
  b.y += 0.01;
  b.air = Math.max(b.air, 0.001);
}

/** Throws a car into a tumble, off the ground or the slope it's on. `way` is 1 or -1. */
export function tumble(b: Body, hit: number, way: number): void {
  const pop = 5 + hit * 0.07;
  const t = tipOf(b);
  b.vx -= t.rx * t.sin * pop;
  b.vz -= t.rz * t.sin * pop;
  b.vy = Math.max(b.vy, Math.min(14, Math.max(b.vy, 0) + pop * t.cos));
  b.y += 0.01;
  b.air = Math.max(b.air, 0.001);
  b.spin = way * (4 + hit * 0.06);
  b.roof = 0;
}
