import { BACK_Z, CANOPY, FRONT_Z, HALF_X, nestAt, PIER, STAND, UMBRELLAS } from './beach.ts';
import { clamp } from './math.ts';
import {
  CEILING, CLIMB, CLIMB_COST, CRUISE, DIVE, DIVE_BOOST, DIVE_GAS, EASE_OVER, EDGE_TURN, EDGE_WIND, FASTER, FLAP_GAS, GLIDE_GAS, GULL_WIDE,
  HEAVY_CEILING, HEAVY_CLIMB, HEAVY_SINK, HEAVY_SLOW, HEAVY_TURN, LEVEL_OUT, SINK, SKIM, SLOWER, SLOW_DOWN, SPEED_UP, SPIN_RATE, STICKY_SLOW, TANGLE_SPEED, TUMBLE_SPEED, TURN, TURN_SLOW, WOBBLE, WOBBLE_RATE,
} from './tuning.ts';
import { surfaceAt } from './wave.ts';

export { clamp };

/**
 * How gulls fly. The browser runs the same code for your own gull, so it answers the controls straight away instead of
 * waiting for the server. Nothing here can stop you: the ground and everything on it eases you over, under or along.
 */

export interface Body {
  x: number;
  y: number;
  z: number;
  /** Facing +z at 0. Turning right makes it smaller. */
  yaw: number;
  /** Forward speed, along the ground. */
  speed: number;
  /** Going up, or down if it's less than 0. */
  vy: number;
  /** Seconds left of tumbling, with no control. */
  tumble: number;
  /** How heavy what it's carrying is, 0 to 1. */
  load: number;
  /** How far through its wobble it is, in radians. */
  sway: number;
  /** Seconds left of being soaked, when it can't flap, and of being sticky, when it's slow. */
  soak: number;
  sticky: number;
  /** Seconds left of being tangled in a kite string, with no control and hardly moving. */
  tangle: number;
  /** 1 if it spins round while it tumbles. */
  spin: number;
  /** Which nest it's sitting in, robbing it, or -1. */
  sit: number;
}

export interface Fly {
  /** -1 (left) to 1 (right). */
  steer: number;
  /** -1 (slow down) to 1 (speed up). */
  push: number;
  flap: boolean;
  dive: boolean;
}

export const STILL: Fly = { steer: 0, push: 0, flap: false, dive: false };

/** The short way round from one angle to another. */
export const angleTo = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));
/** Moves `now` toward `target` by at most `most`. */
const toward = (now: number, target: number, most: number) => now + clamp(target - now, -most, most);

export const newBody = (at: { x: number; y: number; z: number; yaw: number }, speed = 0): Body => ({ x: at.x, y: at.y, z: at.z, yaw: at.yaw, speed, vy: 0, tumble: 0, load: 0, sway: 0, soak: 0, sticky: 0, tangle: 0, spin: 0, sit: -1 });

/** How high you can go with this much weight. */
export const ceilingFor = (load: number) => CEILING - HEAVY_CEILING * load;

/** Half a gull, for getting past things. */
const HALF = 0.6;

const over = (b: { x: number; z: number }, box: { x: number; z: number; halfX: number; halfZ: number }, room: number) =>
  Math.abs(b.x - box.x) < box.halfX + room && Math.abs(b.z - box.z) < box.halfZ + room;

/** The top of what's under somewhere: the pier, the stand, or 0 for the sand and the sea. For shadows, and things that fall. */
export function topAt(x: number, z: number, y = Infinity): number {
  let top = 0;
  for (const box of [...PIER, STAND]) if (over({ x, z }, box, 0) && y > (box.low + box.high) / 2) top = Math.max(top, box.high);
  return top;
}

/** The lowest and highest a gull can be right here, given which side of things it's on. */
function gap(b: Body): { floor: number; roof: number } {
  let floor = SKIM;
  let roof = Infinity;
  const layer = (low: number, high: number) => {
    if (b.y > (low + high) / 2) floor = Math.max(floor, high + SKIM);
    else roof = Math.min(roof, low - HALF);
  };
  for (const deck of PIER) if (over(b, deck, HALF)) layer(deck.low, deck.high);
  for (const u of UMBRELLAS) if (Math.hypot(b.x - u.x, b.z - u.z) < CANOPY.radius + 0.4) layer(CANOPY.low, CANOPY.high);
  if (over(b, STAND, HALF) && b.y > STAND.high - 1) floor = Math.max(floor, STAND.high + SKIM);
  return { floor, roof };
}

/** Out of the stand by the nearest side, and turned along it. */
function slideRound(b: Body, dt: number): void {
  if (!over(b, STAND, HALF) || b.y > STAND.high - 1) return;
  const [dx, dz] = [b.x - STAND.x, b.z - STAND.z];
  const [inX, inZ] = [STAND.halfX + HALF - Math.abs(dx), STAND.halfZ + HALF - Math.abs(dz)];
  const alongX = inZ < inX;
  if (alongX) b.z += (Math.sign(dz) || 1) * inZ;
  else b.x += (Math.sign(dx) || 1) * inX;
  // Head on, it goes whichever way it's facing a bit more.
  const way = alongX ? (Math.sin(b.yaw) >= 0 ? Math.PI / 2 : -Math.PI / 2) : Math.cos(b.yaw) >= 0 ? 0 : Math.PI;
  b.yaw += clamp(angleTo(b.yaw, way), -EDGE_TURN * dt, EDGE_TURN * dt);
}

/** Near the edge of the beach, the wind brings you round. In a corner it blows from both sides at once. */
function windTurn(b: Body, dt: number): void {
  const past = (n: number) => clamp(n / EDGE_WIND, 0, 1);
  const outX = past(b.x - (HALF_X - EDGE_WIND)) - past(-b.x - (HALF_X - EDGE_WIND));
  // Snacks sit nearer the edge at the back, so there it only starts late.
  const outZ = past(b.z - (FRONT_Z - EDGE_WIND)) - past((BACK_Z + EDGE_WIND * 0.6 - b.z) / 0.6);
  // Heading in already, or not near an edge.
  if (Math.max(Math.sin(b.yaw) * outX, Math.cos(b.yaw) * outZ) <= 0) return;
  const turn = angleTo(b.yaw, Math.atan2(-outX, -outZ));
  b.yaw += Math.sign(turn || 1) * Math.min(Math.abs(turn), EDGE_TURN * Math.min(1, Math.hypot(outX, outZ)) * dt);
}

/** Sitting in a nest is this far above the middle of it. */
export const PERCH = 0.75;

/** In somebody's nest: settles into it, and turns on the spot. Flapping takes off again. */
function sitStill(b: Body, fly: Fly, dt: number): void {
  if (fly.flap && b.soak <= 0) {
    takeOff(b);
    return;
  }
  const nest = nestAt(b.sit);
  const ease = 1 - Math.exp(-dt * 9);
  b.x += (nest.x - b.x) * ease;
  b.y += (nest.y + PERCH - b.y) * ease;
  b.z += (nest.z - b.z) * ease;
  b.yaw -= clamp(fly.steer, -1, 1) * TURN * dt;
  b.speed = b.vy = 0;
}

export function takeOff(b: Body): void {
  b.sit = -1;
  b.speed = CRUISE * 0.8;
  b.vy = CLIMB * 0.6;
}

/** Moves a gull by `dt` seconds. `sea` is how many since the big wave's horn, or less than 0: the wave lifts whoever it gets under. */
export function stepGull(b: Body, fly: Fly, dt: number, sea = -1): void {
  const tangled = b.tangle > 0;
  const loose = b.tumble > 0 || tangled;
  b.tumble = Math.max(0, b.tumble - dt);
  b.tangle = Math.max(0, b.tangle - dt);
  const sticky = b.sticky > 0 && !loose ? 1 - STICKY_SLOW : 1;
  // It doesn't start to wear off until you've stopped tumbling.
  if (!loose) b.sticky = Math.max(0, b.sticky - dt);
  const soaked = b.soak > 0;
  b.soak = Math.max(0, b.soak - dt);
  if (b.sit >= 0) {
    sitStill(b, fly, dt);
    if (b.sit >= 0) return;
  }
  const { load } = b;
  const push = loose ? 0 : clamp(fly.push, -1, 1);
  const steer = loose ? 0 : clamp(fly.steer, -1, 1);
  // Flapping beats diving, so whoever presses everything goes up.
  const flap = !loose && !soaked && fly.flap;
  const dive = !loose && fly.dive && !flap;

  let want = CRUISE + push * (push > 0 ? FASTER : SLOWER) - (flap ? CLIMB_COST : 0);
  want = want * (1 - HEAVY_SLOW * load) * sticky + (dive ? DIVE_BOOST * clamp(-b.vy / DIVE, 0, 1) : 0);
  if (loose) want = tangled ? TANGLE_SPEED : TUMBLE_SPEED;
  b.speed = toward(b.speed, want, (tangled ? SPEED_UP * 4 : want > b.speed || loose || sticky < 1 ? SPEED_UP : SLOW_DOWN) * dt);

  b.sway += WOBBLE_RATE * dt;
  // Squared, so only the big things are any trouble.
  b.yaw += (Math.sin(b.sway) * WOBBLE * load * load - steer * (TURN + Math.max(0, -push) * TURN_SLOW) * (1 - HEAVY_TURN * load)) * dt;
  if (loose && b.spin) b.yaw += SPIN_RATE * dt;
  windTurn(b, dt);

  if (flap) b.vy = toward(b.vy, CLIMB * (1 - HEAVY_CLIMB * load) * sticky, FLAP_GAS * dt);
  else if (dive) b.vy = toward(b.vy, -DIVE, DIVE_GAS * dt);
  else b.vy = toward(b.vy, tangled ? 0 : loose ? -SINK * 3 : -SINK * (1 + HEAVY_SINK * load), (tangled ? DIVE_GAS : GLIDE_GAS) * dt);
  // Too high: up to a stop, or gently down if something heavy's just been picked up.
  b.vy = Math.min(b.vy, Math.max(-CLIMB, (ceilingFor(load) - b.y) * 3));

  const { floor: ground, roof } = gap(b);
  const floor = Math.max(ground, surfaceAt(b.z, sea) + SKIM);
  // A dive levels out by itself.
  if (b.y > floor) b.vy = Math.max(b.vy, -(b.y - floor) * LEVEL_OUT);
  b.x += Math.sin(b.yaw) * b.speed * dt;
  b.z += Math.cos(b.yaw) * b.speed * dt;
  b.y += b.vy * dt;
  if (b.y < floor) {
    b.y = Math.min(floor, Math.max(b.y, SKIM) + EASE_OVER * dt);
    b.vy = Math.max(0, b.vy);
  } else if (b.y > roof) {
    b.y = Math.max(roof, b.y - EASE_OVER * dt);
    b.vy = Math.min(0, b.vy);
  }
  slideRound(b, dt);
  b.x = clamp(b.x, -HALF_X, HALF_X);
  b.z = clamp(b.z, BACK_Z, FRONT_Z);
}

/** Two gulls who brush against each other are eased apart. With `still`, only the first one moves. */
export function brush(a: Body, b: Body, still = false): void {
  if (a.sit >= 0 || b.sit >= 0) return;
  const [dx, dz] = [a.x - b.x, a.z - b.z];
  const far = Math.hypot(dx, dz);
  if (far >= GULL_WIDE || Math.abs(a.y - b.y) >= 1.2) return;
  const [nx, nz] = far > 0.01 ? [dx / far, dz / far] : [1, 0];
  const each = (GULL_WIDE - far) * (still ? 0.6 : 0.3);
  a.x += nx * each;
  a.z += nz * each;
  if (still) return;
  b.x -= nx * each;
  b.z -= nz * each;
}
