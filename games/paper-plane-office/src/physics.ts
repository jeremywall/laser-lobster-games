import { aimFrom, windAt } from './air.ts';
import type { Wind } from './air.ts';
import { BALL, FOLDS } from './folds.ts';
import { ROOMS, SOLIDS } from './office.ts';
import type { Box } from './office.ts';
import {
  AIR_GAS, AIR_GRIP, BALL_CRUMPLE, BALL_DRIFT, BALL_GRAVITY, BALL_HEAVY, BALL_ROLL, BALL_SOGGY, BODY, BOUNCE, BOUNCE_DOWN, BOUNCE_SIDE, BOUNCE_UP, BUMP_COST, BUMP_LEAST, BUMP_TURN, CRUISE,
  CRUMPLE_DRAG, CRUMPLE_SINK, CUSHION, CUSHION_RATE, EASY_LOW, EASY_NOSE, EASY_PULL, EASY_SLOW, FASTEST, FLOOR, GRAVITY, HEAVY_RATE, NOSE_DOWN, NOSE_RATE, NOSE_UP, PLANE_WIDE, SETTLE, SETTLE_EASY,
  SOGGY_DRAG, SOGGY_LIFT, SOGGY_SINK, STALL, STALL_NOSE, STALL_OUT, STALL_RATE, TURN_COST,
} from './tuning.ts';

/**
 * How planes fly, and how the Crumpled Ball doesn't. The browser runs the same code for your own plane, so it answers the
 * controls straight away instead of waiting for the server.
 */

export interface Body {
  /** Which of FOLDS it is. */
  fold: number;
  x: number;
  y: number;
  z: number;
  /** Facing +z at 0. Turning right makes it smaller. */
  yaw: number;
  /** Above 0 is nose up. */
  pitch: number;
  /** Through the air, the way it's facing. */
  speed: number;
  /** Going up, or down if it's less than 0. */
  vy: number;
  /** How the air's carrying it. */
  wx: number;
  wy: number;
  wz: number;
  /** Too slow to fly, with its nose dropping. */
  stalled: boolean;
  /** Seconds left, just after the throw, when nose-down does nothing. */
  flung: number;
  /** How crumpled it is, from 0 (flat) to CRUMPLES. */
  crumple: number;
  /** Seconds left of being soggy with coffee, and of having a paper clip on its nose. */
  soggy: number;
  heavy: number;
}

export interface Fly {
  /** -1 (left) to 1 (right). */
  steer: number;
  /** -1 (nose down) to 1 (nose up). */
  nose: number;
  /** The easy setting. */
  easy: boolean;
}

export const STILL: Fly = { steer: 0, nose: 0, easy: false };

export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** Moves `now` toward `target` by at most `most`. */
const toward = (now: number, target: number, most: number) => now + clamp(target - now, -most, most);

export const newBody = (fold: number, at: { x: number; y: number; z: number; yaw: number }, speed = 0, pitch = 0): Body =>
  ({ fold, x: at.x, y: at.y, z: at.z, yaw: at.yaw, pitch, speed, vy: 0, wx: 0, wy: 0, wz: 0, stalled: false, flung: 0, crumple: 0, soggy: 0, heavy: 0 });

const over = (b: Box, x: number, z: number, room: number) => x > b.x0 - room && x < b.x1 + room && z > b.z0 - room && z < b.z1 + room;

/** The solid things near each bit of floor, so nobody has to check every one in the building. */
const TILE = 20;
const tiles = new Map<string, Box[]>();
for (const s of SOLIDS) {
  for (let i = Math.floor((s.x0 - 1) / TILE); i <= Math.floor((s.x1 + 1) / TILE); i++) {
    for (let k = Math.floor((s.z0 - 1) / TILE); k <= Math.floor((s.z1 + 1) / TILE); k++) {
      const key = `${i},${k}`;
      tiles.set(key, [...(tiles.get(key) ?? []), s]);
    }
  }
}
const NONE: Box[] = [];
export const solidsNear = (x: number, z: number): readonly Box[] => tiles.get(`${Math.floor(x / TILE)},${Math.floor(z / TILE)}`) ?? NONE;

/** The top of what's under somewhere, for shadows. */
export function topAt(x: number, z: number, y = Infinity): number {
  let top = 0;
  for (const s of solidsNear(x, z)) if (over(s, x, z, 0) && y > (s.y0 + s.y1) / 2) top = Math.max(top, s.y1);
  return top;
}

interface Hit { x: number; y: number; z: number }

/** Keeps it in the rooms and out of everything solid. Says which way it was pushed, or null if it's in the clear. */
function keepIn(b: Body, was: { x: number; y: number; z: number }): Hit | null {
  let hit: Hit | null = null;
  const inRoom = (r: Box, p: { x: number; y: number; z: number }) =>
    p.x >= r.x0 + BODY && p.x <= r.x1 - BODY && p.y >= r.y0 - 9 && p.y <= r.y1 - BODY && p.z >= r.z0 + BODY && p.z <= r.z1 - BODY && (r.y0 === 0 || p.y >= r.y0 + BODY);
  if (!ROOMS.some((r) => inRoom(r, b))) {
    // Through a wall: back to the nearest place in a room it was in.
    let best: { x: number; y: number; z: number } | null = null;
    let least = Infinity;
    for (const r of ROOMS) {
      if (!inRoom(r, was)) continue;
      const p = { x: clamp(b.x, r.x0 + BODY, r.x1 - BODY), y: clamp(b.y, r.y0 === 0 ? -9 : r.y0 + BODY, r.y1 - BODY), z: clamp(b.z, r.z0 + BODY, r.z1 - BODY) };
      const far = Math.hypot(p.x - b.x, p.y - b.y, p.z - b.z);
      if (far < least) [best, least] = [p, far];
    }
    const p = best ?? was;
    hit = { x: p.x - b.x, y: p.y - b.y, z: p.z - b.z };
    Object.assign(b, { x: p.x, y: p.y, z: p.z });
  }
  for (const s of solidsNear(b.x, b.z)) {
    if (!over(s, b.x, b.z, BODY) || b.y >= s.y1 + BODY || b.y <= s.y0 - BODY) continue;
    // Out by the nearest side, counting only sides it could have come in by.
    const outs = [
      { d: b.x - (s.x0 - BODY), x: -1, y: 0, z: 0 }, { d: s.x1 + BODY - b.x, x: 1, y: 0, z: 0 },
      { d: b.z - (s.z0 - BODY), x: 0, y: 0, z: -1 }, { d: s.z1 + BODY - b.z, x: 0, y: 0, z: 1 },
      { d: s.y1 + BODY - b.y, x: 0, y: 1, z: 0 },
    ];
    if (s.y0 > 1) outs.push({ d: b.y - (s.y0 - BODY), x: 0, y: -1, z: 0 });
    const [out] = outs.sort((p, q) => p.d - q.d);
    b.x += out!.x * out!.d;
    b.y += out!.y * out!.d;
    b.z += out!.z * out!.d;
    hit ??= { x: 0, y: 0, z: 0 };
    hit.x += out!.x * out!.d;
    hit.y += out!.y * out!.d;
    hit.z += out!.z * out!.d;
  }
  return hit;
}

/** Turns it away from a wall it's flown into. Says how hard it hit, 0 to 1. */
function glance(b: Body, hit: Hit, back: number): number {
  const flat = Math.hypot(hit.x, hit.z);
  if (flat < 1e-6) return 0;
  const [nx, nz] = [hit.x / flat, hit.z / flat];
  const [dx, dz] = [Math.sin(b.yaw), Math.cos(b.yaw)];
  const into = -(dx * nx + dz * nz);
  // What the air was doing into the wall stops too.
  const blown = b.wx * nx + b.wz * nz;
  if (blown < 0) {
    b.wx -= nx * blown;
    b.wz -= nz * blown;
  }
  if (into <= 0) return 0;
  b.yaw = Math.atan2(dx + nx * into * (1 + back), dz + nz * into * (1 + back));
  return into;
}

const wind: Wind = { x: 0, y: 0, z: 0 };

/** What the easy setting adds to the steering: a gentle pull toward good air. */
function pullOf(b: Body, steer: number): number {
  const aim = aimFrom(b.x, b.y, b.z);
  const off = angleTo(b.yaw, Math.atan2(aim.x - b.x, aim.z - b.z));
  return clamp(-off * 1.6, -1, 1) * (EASY_PULL / FOLDS[b.fold]!.turn) * (1 - Math.abs(steer));
}

/** Moves it by `dt` seconds. `flips` is which switches have been flown through. Says how hard it bumped into something, 0 to 1. */
export function stepPlane(b: Body, fly: Fly, dt: number, flips = 0): number {
  const was = { x: b.x, y: b.y, z: b.z, pitch: b.pitch };
  const fold = FOLDS[b.fold]!;
  let steer = clamp(fly.steer, -1, 1);
  const nose = clamp(fly.nose, b.flung > 0 ? 0 : -1, 1);
  b.flung = Math.max(0, b.flung - dt);
  b.soggy = Math.max(0, b.soggy - dt);
  b.heavy = Math.max(0, b.heavy - dt);
  const wet = b.soggy > 0;
  if (fly.easy) steer = clamp(steer + pullOf(b, steer), -1, 1);
  windAt(b.x, b.y, b.z, wind, flips);
  const grip = 1 - Math.exp(-dt * AIR_GRIP);
  b.wx += (wind.x - b.wx) * grip;
  b.wz += (wind.z - b.wz) * grip;
  if (b.fold === BALL) return stepBall(b, steer, nose, dt, was);
  b.wy += (wind.y * fold.lift * (wet ? SOGGY_LIFT : 1) - b.wy) * grip;

  // The nose.
  if (b.speed < STALL) b.stalled = true;
  else if (b.speed > STALL_OUT) b.stalled = false;
  if (b.stalled) b.pitch = toward(b.pitch, -STALL_NOSE, STALL_RATE * dt);
  else {
    let push = nose;
    let rest = fold.trim;
    let [least, most] = [-NOSE_DOWN, NOSE_UP];
    if (fly.easy) {
      const spare = clamp((b.speed - EASY_SLOW) / 3, -1, 1);
      const low = clamp((EASY_LOW - b.y) / 3, 0, 1);
      // It won't climb until it stalls, or fly into the floor if it can help it.
      push = Math.min(push, spare);
      rest += low * Math.max(0, spare) * 0.6;
      [least, most] = [mix(-EASY_NOSE, rest, low), EASY_NOSE];
    }
    if (Math.abs(nose) > 0.05) b.pitch += push * NOSE_RATE * dt;
    else b.pitch += (rest - b.pitch) * (1 - Math.exp(-dt * (fly.easy ? SETTLE_EASY : SETTLE)));
    if (b.heavy > 0) b.pitch -= HEAVY_RATE * dt;
    if (b.pitch < 0 && b.y < CUSHION) b.pitch = Math.min(0, b.pitch + CUSHION_RATE * (1 - b.y / CUSHION) * dt);
    // Eased back inside what's allowed, so switching the easy setting on never jerks the nose.
    b.pitch = clamp(b.pitch, Math.min(least, was.pitch + NOSE_RATE * 1.5 * dt), Math.max(most, was.pitch - NOSE_RATE * 1.5 * dt));
  }

  // Speed: down is faster, up is slower, and the air holds you back.
  const [sinP, cosP] = [Math.sin(b.pitch), Math.cos(b.pitch)];
  const [sinY, cosY] = [Math.sin(b.yaw), Math.cos(b.yaw)];
  const behind = Math.max(0, wind.x * sinY + wind.z * cosY);
  b.speed += (-GRAVITY * sinP - fold.drag * (1 + b.crumple * CRUMPLE_DRAG + (wet ? SOGGY_DRAG : 0)) * b.speed * b.speed - TURN_COST * Math.abs(steer) + behind * AIR_GAS) * dt;
  b.speed = clamp(b.speed, 3, FASTEST);
  b.yaw -= steer * fold.turn * clamp(b.speed / CRUISE, 0.6, 1.1) * dt;

  b.vy = b.speed * sinP - (fold.sink + b.crumple * CRUMPLE_SINK + (wet ? SOGGY_SINK : 0)) * clamp(CRUISE / b.speed, 0.6, 2.2) + b.wy;
  b.x += (Math.sin(b.yaw) * b.speed * cosP + b.wx) * dt;
  b.y += b.vy * dt;
  b.z += (Math.cos(b.yaw) * b.speed * cosP + b.wz) * dt;

  const hit = keepIn(b, was);
  if (!hit) return 0;
  if (hit.y < -1e-9) {
    // The ceiling.
    b.pitch = Math.min(b.pitch, fold.trim);
    b.wy = Math.min(b.wy, 0);
  } else if (hit.y > 1e-9) {
    // Skidding over the top of something, until it slides off the edge.
    b.pitch = Math.max(b.pitch, 0);
    b.stalled = false;
    b.speed = Math.max(b.speed - 6 * dt, BUMP_LEAST);
  }
  const hard = glance(b, hit, BUMP_TURN);
  if (hard > 0) {
    b.speed = Math.max(Math.min(b.speed, BUMP_LEAST), b.speed * (1 - BUMP_COST * hard));
    b.stalled &&= b.speed < STALL;
  }
  return hard;
}

function stepBall(b: Body, steer: number, nose: number, dt: number, was: { x: number; y: number; z: number }): number {
  const fold = FOLDS[BALL]!;
  const floor = Math.max(FLOOR, topAt(b.x, b.z, b.y + 1) + BODY);
  const rolling = b.y <= floor + 0.08 && b.vy <= 0.5;
  b.pitch = 0;
  b.stalled = false;
  b.wy = 0;
  const behind = Math.max(0, wind.x * Math.sin(b.yaw) + wind.z * Math.cos(b.yaw));
  // Heavy paper falls harder and bounces less.
  const weight = (b.soggy > 0 ? BALL_SOGGY : 1) * (b.heavy > 0 ? BALL_HEAVY : 1);
  const slower = (1 - b.crumple * BALL_CRUMPLE) / (b.soggy > 0 ? BALL_SOGGY : 1);
  b.speed = toward(b.speed, (rolling ? BALL_ROLL + Math.max(0, -nose) * 2 : BALL_DRIFT) * slower + behind * 0.4, (rolling ? 14 : 5) * dt);
  b.yaw -= steer * fold.turn * dt;
  b.vy -= BALL_GRAVITY * weight * (1 - Math.max(0, nose) * 0.15) * dt;
  // Rising air throws it up in the end, however heavily it's coming down.
  if (wind.y !== 0) b.vy += (wind.y * fold.lift * (b.soggy > 0 ? SOGGY_LIFT : 1) - b.vy) * (1 - Math.exp(-dt * Math.abs(wind.y) * 0.35));
  b.x += (Math.sin(b.yaw) * b.speed + b.wx) * dt;
  b.y += b.vy * dt;
  b.z += (Math.cos(b.yaw) * b.speed + b.wz) * dt;

  const hit = keepIn(b, was) ?? { x: 0, y: 0, z: 0 };
  let hard = glance(b, hit, BOUNCE_SIDE) * 0.8;
  const landed = b.y < FLOOR;
  b.y = Math.max(b.y, FLOOR);
  if ((landed || hit.y > 1e-9) && b.vy < 0) {
    const back = (nose > 0.3 ? BOUNCE_UP : nose < -0.3 ? BOUNCE_DOWN : BOUNCE) / weight;
    hard = Math.max(hard, clamp((-b.vy - 4) / 16, 0, 0.45));
    // Little bounces come to nothing, unless it's being bounced on purpose.
    b.vy = b.vy < (nose > 0.3 ? -0.8 : -2) ? -b.vy * back : 0;
  } else if (hit.y < -1e-9) b.vy = Math.min(0, -b.vy * BOUNCE);
  return hard;
}

/** Two planes who brush against each other are eased apart. With `still`, only the first one moves. */
export function brush(a: Body, b: Body, still = false): void {
  const [dx, dy, dz] = [a.x - b.x, a.y - b.y, a.z - b.z];
  const far = Math.hypot(dx, dy, dz);
  if (far >= PLANE_WIDE) return;
  const [nx, nz] = Math.hypot(dx, dz) > 0.01 ? [dx / Math.hypot(dx, dz), dz / Math.hypot(dx, dz)] : [1, 0];
  const each = (PLANE_WIDE - far) * (still ? 0.6 : 0.3);
  a.x += nx * each;
  a.z += nz * each;
  if (still) return;
  b.x -= nx * each;
  b.z -= nz * each;
}
