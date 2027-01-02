import { BANK, BOOST, BOOST_MAX, CEILING, CLIMB, DRIFT, EDGE, LOOP, PICKUP, PLANE_SIZE, ROLL, SKIM, SPEED, STEP_S, TURN } from './tuning.ts';
import { onGround, touching } from './world.ts';
import type { Touch, World } from './world.ts';

/**
 * How planes fly. The server and the browser both run this, so a plane does the same in both.
 *
 * Facing `yaw` 0 is toward +z, and `yaw` goes up as it turns left. `pitch` is how far its nose is
 * up. Right is -x when facing +z.
 */

export const TRICK = { none: 0, left: 1, right: 2, loop: 3 } as const;
export type Trick = (typeof TRICK)[keyof typeof TRICK];

export interface Plane {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  /** How far it's leaning to the right. */
  bank: number;
  /** How fast it's turning right, eased. */
  turn: number;
  speed: number;
  /** What's left in the boost meter. */
  boost: number;
  boosting: boolean;
  trick: Trick;
  /** Seconds into the trick. */
  age: number;
  /** Seconds until it can do another. */
  rest: number;
  /** Seconds until running into something counts as new. */
  touch: number;
  /** How many times it's run into something, and how fast the last time. */
  bumps: number;
  hit: number;
}

/** What a player's asking for. */
export interface Stick {
  /** -1 (left) to 1 (right). */
  steer: number;
  /** -1 (dive) to 1 (climb). */
  climb: number;
  boost: boolean;
  brake: boolean;
  trick: Trick;
}

export const HANDS_OFF: Readonly<Stick> = { steer: 0, climb: 0, boost: false, brake: false, trick: TRICK.none };

export const newPlane = (x: number, y: number, z: number, yaw: number): Plane => ({
  x, y, z, yaw, pitch: 0, bank: 0, turn: 0, speed: SPEED.cruise, boost: BOOST_MAX, boosting: false, trick: TRICK.none, age: 0, rest: 0, touch: 0, bumps: 0, hit: 0,
});

export const clamp = (n: number, low: number, high: number): number => Math.min(high, Math.max(low, n));
/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** How much of the way to go in this step, so it's the same at any frame rate. */
export const share = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
const toward = (now: number, target: number, most: number): number => now + clamp(target - now, -most, most);

export const isRoll = (trick: Trick): boolean => trick === TRICK.left || trick === TRICK.right;
export const lasts = (trick: Trick): number => (trick === TRICK.loop ? LOOP.lasts : ROLL.lasts);

/** How far round a loop it is. It goes a little quicker over the top. */
export function loopAngle(p: Pick<Plane, 'trick' | 'age'>): number {
  if (p.trick !== TRICK.loop) return 0;
  const round = (p.age / LOOP.lasts) * Math.PI * 2;
  return round - Math.sin(round) * LOOP.even;
}

/** How far round a roll it is, to the right. */
export function rollAngle(p: Pick<Plane, 'trick' | 'age'>): number {
  if (!isRoll(p.trick)) return 0;
  const t = p.age / ROLL.lasts;
  return t * t * (3 - 2 * t) * Math.PI * 2 * (p.trick === TRICK.right ? 1 : -1);
}

/** Which way its nose points, tricks and all. */
export function noseOf(p: Pick<Plane, 'yaw' | 'pitch' | 'trick' | 'age'>): [x: number, y: number, z: number] {
  const up = p.pitch + loopAngle(p);
  return [Math.sin(p.yaw) * Math.cos(up), Math.sin(up), Math.cos(p.yaw) * Math.cos(up)];
}

/** Whether `s` starts a trick now. */
const canTrick = (p: Plane, s: Stick): boolean => s.trick !== TRICK.none && p.trick === TRICK.none && p.rest <= 0;

/** Moves a plane on by `dt`, in small steps so it's the same however long that is. */
export function fly(p: Plane, s: Readonly<Stick>, dt: number, world: World): void {
  for (let left = dt; left > 1e-6; left -= STEP_S) step(p, s, Math.min(left, STEP_S), world);
}

function step(p: Plane, s: Readonly<Stick>, dt: number, world: World): void {
  // --- Tricks ---
  p.rest = Math.max(0, p.rest - dt);
  p.touch = Math.max(0, p.touch - dt);
  if (canTrick(p, s)) {
    p.trick = s.trick;
    p.age = 0;
  } else if (p.trick !== TRICK.none) {
    p.age += dt;
    if (p.age >= lasts(p.trick)) {
      p.rest = p.trick === TRICK.loop ? LOOP.wait : ROLL.wait;
      p.trick = TRICK.none;
      p.age = 0;
    }
  }
  const looping = p.trick === TRICK.loop;

  // --- Speed ---
  const wants = s.boost && !s.brake && !looping;
  p.boosting = wants && p.boost > 0 && (p.boosting || p.boost >= BOOST.needed);
  p.boost = clamp(p.boost + (p.boosting ? -BOOST_MAX / BOOST.lasts : BOOST_MAX / BOOST.fills) * dt, 0, BOOST_MAX);
  const speed = looping ? LOOP.speed : p.boosting ? SPEED.boost : s.brake ? SPEED.brake : SPEED.cruise;
  p.speed += (speed - p.speed) * share(p.boosting ? PICKUP.boost : PICKUP.other, dt);

  // --- Turning ---
  const rate = TURN.rate * (looping ? LOOP.steer : p.boosting ? TURN.boost : s.brake ? TURN.brake : 1);
  const out = Math.hypot(p.x, p.z);
  /** How far into the strip at the edge it is, 0 to 1. */
  const edge = clamp((out - (world.radius - EDGE.band)) / EDGE.band, 0, 1);
  let turn = clamp(s.steer, -1, 1) * rate;
  if (edge > 0) {
    // Right is the way `yaw` goes down.
    const home = -angleTo(p.yaw, Math.atan2(-p.x, -p.z));
    const away = Math.abs(home);
    // Heading straight out, go round whichever way they're already turning.
    const way = away > 2.5 && p.turn !== 0 ? Math.sign(p.turn) : Math.sign(home) || 1;
    // Only as long as it's heading out or along the edge.
    const pull = Math.min(1, edge * 1.6) * clamp((away - 1) / 0.6, 0, 1);
    turn += (way * TURN.rate * EDGE.turn - turn) * pull;
  }
  p.turn += (turn - p.turn) * share(TURN.ease, dt);
  p.yaw = angleTo(0, p.yaw - p.turn * dt);
  p.bank += angleTo(p.bank, clamp(p.turn / TURN.rate, -1.2, 1.2) * BANK.most) * share(BANK.ease, dt);

  // --- Climbing and diving ---
  const high = clamp((p.y - (world.ceiling - CEILING.band)) / CEILING.band, 0, 1);
  const steepest = CLIMB.most - (CLIMB.most + CEILING.dip) * high;
  const want = Math.min(clamp(s.climb, -1, 1) * CLIMB.most, steepest);
  // A loop goes round from level, so it comes out level.
  p.pitch = toward(p.pitch, looping ? Math.min(0, steepest) : want, (Math.abs(want) < 0.05 && !looping ? CLIMB.level : CLIMB.rate) * (1 + high) * dt);

  // --- Moving ---
  const nose = noseOf(p);
  p.x += nose[0] * p.speed * dt;
  p.y += nose[1] * p.speed * dt;
  p.z += nose[2] * p.speed * dt;
  if (isRoll(p.trick)) {
    // Quickest in the middle of the roll.
    const t = p.age / ROLL.lasts;
    const across = ((ROLL.side * Math.PI) / 2 / ROLL.lasts) * Math.sin(Math.PI * t) * (p.trick === TRICK.right ? 1 : -1) * dt;
    p.x -= Math.cos(p.yaw) * across;
    p.z += Math.sin(p.yaw) * across;
  }

  // --- What it runs into ---
  keepOut(p, s, dt, world);
}

/** What's left of a plane that's been taken down: it floats down for a while, where the camera watches it. */
export function drift(p: Plane, dt: number, world: World): void {
  for (let left = dt; left > 1e-6; left -= STEP_S) {
    const s = Math.min(left, STEP_S);
    p.trick = TRICK.none;
    p.age = p.turn = 0;
    p.boosting = false;
    p.speed += (DRIFT.along - p.speed) * share(DRIFT.slows, s);
    p.bank -= p.bank * share(BANK.ease, s);
    p.pitch -= p.pitch * share(BANK.ease, s);
    p.x += Math.sin(p.yaw) * p.speed * s;
    p.z += Math.cos(p.yaw) * p.speed * s;
    p.y -= DRIFT.fall * s;
    for (const o of world.obstacles) {
      const t = touching(o, p.x, p.y, p.z, DRIFT.above);
      if (t) [p.x, p.y, p.z] = [p.x + t.nx * t.deep, p.y + t.ny * t.deep, p.z + t.nz * t.deep];
    }
    p.y = Math.max(p.y, world.groundAt(p.x, p.z) + DRIFT.above);
  }
}

/** Pushes it out of the ground and obstacles and turns it along them, and keeps it inside the world. */
function keepOut(p: Plane, s: Readonly<Stick>, dt: number, world: World): void {
  // More than once, for where an obstacle meets the ground.
  for (let i = 0; i < 3; i++) {
    let clear = true;
    for (const o of world.obstacles) {
      const t = touching(o, p.x, p.y, p.z, PLANE_SIZE);
      if (!t) continue;
      clear = false;
      skim(p, s, t, i === 0 ? dt : 0);
    }
    const t = onGround(world, p.x, p.y, p.z, PLANE_SIZE);
    if (t) {
      clear = false;
      skim(p, s, t, i === 0 ? dt : 0);
    }
    if (clear) break;
  }
  const out = Math.hypot(p.x, p.z);
  if (out > world.radius) {
    p.x *= world.radius / out;
    p.z *= world.radius / out;
  }
  p.y = clamp(p.y, world.groundAt(p.x, p.z) + PLANE_SIZE, world.ceiling + CEILING.over);
}

function skim(p: Plane, s: Readonly<Stick>, t: Touch, dt: number): void {
  p.x += t.nx * t.deep;
  p.y += t.ny * t.deep;
  p.z += t.nz * t.deep;
  let [x, y, z] = noseOf(p);
  const into = -(x * t.nx + y * t.ny + z * t.nz);
  if (into <= 0 || dt === 0) return;
  if (p.touch === 0) {
    p.bumps++;
    p.hit = Math.round(into * p.speed * 10) / 10;
  }
  p.touch = SKIM.again;
  p.speed = Math.max(SPEED.least, p.speed * (1 - into * SKIM.loss * dt));
  endLoop(p);
  // Along what it hit, and a little away from it.
  x += t.nx * (into + SKIM.off);
  y += t.ny * (into + SKIM.off);
  z += t.nz * (into + SKIM.off);
  if (into > 0.9) {
    // Head on there's hardly any "along", so go round the way they're steering.
    const way = s.steer < 0 ? -1 : 1;
    x -= Math.cos(p.yaw) * way;
    z += Math.sin(p.yaw) * way;
  }
  p.yaw = angleTo(0, p.yaw + clamp(angleTo(p.yaw, Math.atan2(x, z)), -SKIM.turn * dt, SKIM.turn * dt));
  p.pitch = clamp(toward(p.pitch, Math.atan2(y, Math.hypot(x, z)), SKIM.turn * dt), -1.4, 1.4);
}

/**
 * Stops a loop where it is. Upside down, it's really heading the other way with its wings rolled
 * over, and then it rolls itself upright.
 */
function endLoop(p: Plane): void {
  if (p.trick !== TRICK.loop) return;
  const up = angleTo(0, p.pitch + loopAngle(p));
  p.trick = TRICK.none;
  p.age = 0;
  p.rest = LOOP.wait;
  p.pitch = up;
  if (Math.abs(up) <= Math.PI / 2) return;
  p.pitch = angleTo(0, Math.PI - up);
  p.yaw = angleTo(0, p.yaw + Math.PI);
  p.bank = angleTo(0, p.bank + Math.PI);
}
