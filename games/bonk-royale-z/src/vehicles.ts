import { floorAt, groundAt, HALF, padAt, pushOut, RISE_FELT, RISES, roofBelow, SHORE, slopeBelow } from './arena.ts';
import type { Arena } from './arena.ts';
import { NOWHERE } from './lean.ts';
import { capTopAt, isAtCap } from './mushrooms.ts';
import { clamp, GRAVITY, HEIGHT, LOW_PAD_TOP, MOST_STEP, RADIUS } from './physics.ts';
import type { Cap } from './physics.ts';
import type { Usable } from './use.ts';

/**
 * Vehicles you can drive: a go-kart, a golf cart, a car, a tricycle, a bathtub on wheels and a
 * shopping cart. A few stand about on every map (see placeVehicles in arena.ts), each with a
 * bouncing arrow over it, so they aren't mistaken for the parked cars, which are only cover. Get in
 * and out with the Use button (see use.ts). Some have a second seat, for a passenger: they can look
 * about, shoot, reload and swing the mallet, which the driver can't.
 *
 * The left and right keys steer, up is gas and down is the brake, then reverse. The server moves
 * them, in match.ts, and your own browser runs the same `stepDrive` for the one you're driving, so
 * it answers straight away (see DriveSelf in self.ts).
 */

/** In the order states name them, so add new ones at the end. */
export const VEHICLE_KINDS = ['kart', 'cart', 'car', 'trike', 'tub', 'basket'] as const;
export type VehicleKind = (typeof VEHICLE_KINDS)[number];

export interface VehicleSpec {
  name: string;
  icon: string;
  /** How much it takes before it breaks down. */
  hp: number;
  /** Its top speed, and backward. Walking is 9 and sprinting 13.5. */
  top: number;
  reverse: number;
  /** How quickly it speeds up. */
  gas: number;
  /** How quickly it turns, in radians a second, and how well its tires hold: less slides out more. */
  turn: number;
  grip: number;
  /** The share of its speed it bounces back off a wall with, and off the ground after a drop. */
  bounce: number;
  hop: number;
  /** How much it weaves from side to side by itself as it goes, as a share of full steering. */
  wobble: number;
  /** The fastest it goes down a hill, in shares of its top speed. */
  downhill: number;
  /** It's a row of circles this big, this far ahead of its middle. */
  radius: number;
  along: readonly number[];
  /** How tall it is to walk into, and how high its bodywork stops shots: whoever is in it sticks out above that. */
  tall: number;
  body: number;
  /** Its seats, the driver's first and then the passenger's, if it has one: [to its left, up, ahead]. */
  seats: readonly (readonly [number, number, number])[];
  /** Heavier ones shove lighter ones further. */
  weight: number;
}

// Change these to tune the vehicles. Distances are in units, speeds in units a second.
export const VEHICLES: Record<VehicleKind, VehicleSpec> = {
  kart: {
    name: 'Go-kart', icon: '🏎️', hp: 90, top: 22, reverse: 8, gas: 16, turn: 2.5, grip: 6, bounce: 0.35, hop: 0.3, wobble: 0, downhill: 1.15,
    radius: 0.8, along: [0.45, -0.45], tall: 0.9, body: 0.55, seats: [[0, 0.12, -0.25]], weight: 1,
  },
  cart: {
    name: 'Golf cart', icon: '⛳', hp: 120, top: 15.5, reverse: 7, gas: 9, turn: 2.1, grip: 8, bounce: 0.65, hop: 0.5, wobble: 0, downhill: 1.15,
    radius: 0.85, along: [0.65, -0.65], tall: 2.1, body: 0.8, seats: [[0.42, 0.55, -0.1], [-0.42, 0.55, -0.1]], weight: 1.4,
  },
  car: {
    name: 'Car', icon: '🚗', hp: 200, top: 19.5, reverse: 8, gas: 11, turn: 1.9, grip: 7, bounce: 0.3, hop: 0.2, wobble: 0, downhill: 1.15,
    radius: 1.05, along: [1.25, 0, -1.25], tall: 1.6, body: 0.95, seats: [[0.48, 0.38, 0], [-0.48, 0.38, 0]], weight: 2.5,
  },
  // Slow, and it weaves about. But it turns tightly, and there's not much of it to hit.
  trike: {
    name: 'Tricycle', icon: '🚲', hp: 60, top: 12, reverse: 5, gas: 8, turn: 2.9, grip: 9, bounce: 0.45, hop: 0.35, wobble: 0.32, downhill: 1.25,
    radius: 0.6, along: [0.4, -0.35], tall: 1, body: 0.5, seats: [[0, 0.3, -0.3]], weight: 0.7,
  },
  // Its little wheels hardly grip, so it goes round corners sideways.
  tub: {
    name: 'Bathtub', icon: '🛁', hp: 150, top: 17, reverse: 6, gas: 9, turn: 2.3, grip: 2, bounce: 0.55, hop: 0.3, wobble: 0, downhill: 1.2,
    radius: 0.85, along: [0.65, -0.65], tall: 1.2, body: 0.85, seats: [[0, 0.32, 0.42], [0, 0.32, -0.62]], weight: 2,
  },
  // Nothing special on the flat, but there's no holding it down a hill.
  basket: {
    name: 'Shopping cart', icon: '🛒', hp: 80, top: 14.5, reverse: 6, gas: 9, turn: 2.2, grip: 5, bounce: 0.4, hop: 0.35, wobble: 0.08, downhill: 2,
    radius: 0.72, along: [0.6, -0.6], tall: 1.35, body: 0.95, seats: [[0, 0.75, -0.55], [0, 0.42, 0.42]], weight: 0.9,
  },
};
/** The brakes, and how quickly one slows down by itself: with someone in it, and with nobody. */
export const DRIVE_BRAKE = 30;
export const DRIVE_COAST = 6;
export const DRIVE_EMPTY = 14;
/** It turns fully from this speed up, and at top speed this much less, so it's easy to hold straight. */
const TURN_FULL = 5;
const TURN_FAST = 0.35;
/** In the air it only turns this much. */
const TURN_AIR = 0.35;
/** Pushing the stick this far forward is already full gas, so steering with a thumb never slows you down. */
export const GAS_FULL = 0.55;
/** And less than this far forward or back is neither, so a stick held to one side doesn't brake. */
const STICK_FLAT = 0.2;
/** Going up a slope (or what's felt of one, on a rise: see `RISE_FELT` in arena.ts) takes this much off its top speed, for a slope of 1 in 1, but never more than this. Down one steeper than this it goes as fast as it can (`downhill`). */
const HILL_DRAG = 1.1;
const HILL_SLOWEST = 0.6;
const HILL_STEEP = 0.136;
/** It weaves once or so in every this many units. */
const WOBBLE_EVERY = 7;
/** It slides sideways faster than this: that's a skid. */
export const SKID_SPEED = 3.2;
/** A bounce pad or a mushroom cap throws one up this fast (about 10 units high), and on at least this fast, so it never lands back on it. */
export const VEHICLE_LAUNCH = 22;
export const VEHICLE_LAUNCH_ON = 8;

/** Hitting a wall, a tree or another vehicle faster than this hurts it, by this much for each unit a second over. */
export const CRASH_SPEED = 9;
export const CRASH_HURTS = 1.5;
/** Slower than this it doesn't even bounce off. */
const CRASH_BOUNCE = 2.5;

/** Driving into someone at least this fast launches them. Slower only pushes them out of the way. */
export const RAM_SPEED = 6;
/** What it takes off their health: from just that fast, up to this fast. */
export const RAM_DAMAGE: readonly [number, number] = [10, 30];
export const RAM_FULL = 19;
/** How hard it launches them, across and up: some always, and some more for each unit a second. */
export const RAM_SHOVE: readonly [number, number] = [14, 1.1];
export const RAM_UP: readonly [number, number] = [6, 0.3];
/** The same one can't launch them again for this long, nor hit you just after you get out of it. */
export const RAM_AGAIN = 2;
/** One rolling on with nobody in it still counts for whoever just got out, for this long. */
export const RAM_CREDIT = 3;
/** As the weapon in `outs`: run over. */
export const RUN_OVER = -2;

/** Tipped onto its side by a blast or the tsunami, it lies there this long before it rights itself. */
export const TIP_SECONDS = 1.3;
/** A blast this close tips one over, and it shoves one this hard. */
export const TIP_BLAST = 2;
export const BLAST_SHOVE = 13;
/** With the gas (or reverse) held but getting less than this far for this long, it's stuck, and hops somewhere clear. */
export const STUCK_REACH = 1.2;
export const STUCK_SECONDS = 2.5;
/** Whatever knocks the driver back (a sasquatch, a gust, a mallet) shoves what they're driving this much as hard. */
export const DRIVER_SHOVE = 0.45;
/** How tall whoever's sitting in one is to a shot, from its seat up, and how high their eyes are, where a passenger's shots start. */
export const SEATED = 1.25;
export const SEATED_EYE = 1.05;
/** Between honks, in seconds. */
export const HONK_EVERY = 0.35;

/** How close you must be to get in, how long you hold Use to get in or out, and the fastest it can be rolling to get in. */
export const ENTER_REACH = 2.9;
export const ENTER_SECONDS = 0.25;
/** A passenger holds it a bit longer to get out, as a tap of the same button on a controller (□) reloads. */
export const HOP_OFF_SECONDS = 0.5;
export const ENTER_SPEED = 4;

/** Where a vehicle is and how it's moving. `yaw` is the way it faces, which in a skid isn't the way it goes. */
export interface Drive { x: number; y: number; z: number; vy: number; yaw: number; vx: number; vz: number }

/** 0 rolling as usual, 1 being washed along by the tsunami, 2 tipped onto its side. Unless it's 0, it can't be driven. */
export type VehicleMode = 0 | 1 | 2;

export interface Vehicle extends Drive {
  /** Its place in the map's list. */
  id: number;
  kind: VehicleKind;
  hp: number;
  /** Who's driving, or ''; who's in the other seat, or ''; and whoever last drove, and until when it still counts as theirs. */
  driver: string;
  passenger: string;
  last: string;
  lastUntil: number;
  /** What the driver's doing with it. */
  steer: number;
  gas: number;
  mode: VehicleMode;
  /** Lying on its side until then. */
  tipUntil: number;
  honkAt: number;
  /** When it can next be hurt by a crash. */
  crashAt: number;
  /** Where it was when it last got anywhere, and when. */
  stuckAt: number;
  stuckSpot: { x: number; z: number };
  /** Who (or what) it can't hit again until when. */
  spared: Map<string, number>;
  /** Standing still with nobody in it, so there's nothing to work out. */
  asleep: boolean;
  /** Anything has happened to it, so it isn't just as the map has it. */
  touched: boolean;
  /** Where it was on recent ticks, newest last, for checking shots back in time: x, y, z and yaw. */
  past: [number, number, number, number][];
}

export function newVehicle(id: number, { kind, x, y, z, yaw }: Arena['vehicles'][number]): Vehicle {
  return {
    id, kind, x, y, z, yaw, vy: 0, vx: 0, vz: 0, hp: VEHICLES[kind].hp, driver: '', passenger: '', last: '', lastUntil: 0, steer: 0, gas: 0, mode: 0, tipUntil: 0,
    honkAt: 0, crashAt: 0, stuckAt: 0, stuckSpot: { x, z }, spared: new Map(), asleep: true, touched: false, past: [],
  };
}

/**
 * A vehicle as it's sent to browsers: [id, x, y, z, yaw, speed along x, speed along z, steering,
 * hp, mode, the driver's id or '', the passenger's id or '']. Only those that aren't just as the map
 * has them are sent.
 */
export type VehicleView = [number, number, number, number, number, number, number, number, number, number, string, string];

/** Whether someone's in a vehicle, driving it or not. */
export const isAboard = (p: { driving: number; passenger: number }) => p.driving >= 0 || p.passenger >= 0;

/** From its middle to its nose. */
export const longOf = (kind: VehicleKind) => Math.max(...VEHICLES[kind].along) + VEHICLES[kind].radius;
/** How fast it's going the way it faces: below 0 backward. */
export const forwardOf = (d: Pick<Drive, 'yaw' | 'vx' | 'vz'>) => d.vx * Math.sin(d.yaw) + d.vz * Math.cos(d.yaw);
/** How fast it's sliding to its left. */
export const sideOf = (d: Pick<Drive, 'yaw' | 'vx' | 'vz'>) => d.vx * Math.cos(d.yaw) - d.vz * Math.sin(d.yaw);

/** Where a seat is, for someone sitting in it: their feet. */
export function seatIn(d: Pick<Drive, 'x' | 'y' | 'z' | 'yaw'>, kind: VehicleKind, seat = 0): { x: number; y: number; z: number } {
  const [left, up, ahead] = VEHICLES[kind].seats[seat]!;
  const [sin, cos] = [Math.sin(d.yaw), Math.cos(d.yaw)];
  return { x: d.x + cos * left + sin * ahead, y: d.y + up, z: d.z - sin * left + cos * ahead };
}

/** The middles of the circles it's made of. */
export function circlesOf(d: Pick<Drive, 'x' | 'z' | 'yaw'>, kind: VehicleKind): { x: number; z: number }[] {
  const [sin, cos] = [Math.sin(d.yaw), Math.cos(d.yaw)];
  return VEHICLES[kind].along.map((s) => ({ x: d.x + sin * s, z: d.z + cos * s }));
}

/** What the steering, the stick or the keys ask for: [right, gas]. Triggers win over the stick. */
export function driveFrom(stick: readonly [number, number], gas = false, brake = false): [number, number] {
  const forward = Math.abs(stick[1]) < STICK_FLAT ? 0 : stick[1];
  const push = gas || brake ? Number(gas) - Number(brake) : clamp(forward / GAS_FULL, -1, 1);
  // Two keys at once, or a stick pushed right into a corner, still turns it all the way.
  const steer = clamp(stick[0] * Math.SQRT2 * 1.01, -1, 1);
  return [steer, push];
}

/**
 * How much one weaves here, -1 to 1. It's worked out from where it is, so the server and your own
 * browser agree without telling each other. Two waves, so there's no direction it doesn't weave in.
 */
const weaveAt = (x: number, z: number) => {
  const k = (Math.PI * 2) / WOBBLE_EVERY;
  return (Math.sin((x * 0.8 + z * 0.6) * k) + Math.sin((z * 0.8 - x * 0.6) * k)) / 2;
};

/** How a slope changes the top speed: down it goes faster, some of them much faster. */
const hillPace = (slope: number, downhill: number) => (
  slope > 0 ? Math.max(HILL_SLOWEST, 1 - slope * HILL_DRAG) : 1 + (downhill - 1) * Math.min(1, -slope / HILL_STEEP)
);

/** What a step of driving did. */
export interface DriveStep {
  /** How fast it ran into something solid, or 0. */
  crash: number;
  /** The bounce pad that threw it up, 0 or more, or -1. A mushroom cap is -2. */
  pad: number;
}

/**
 * A step of driving. `steer` is -1 (left) to 1 (right) and `gas` -1 (brake, then reverse) to 1.
 * `gravity` is a share of normal. `pads` says whether bounce pads work yet, and `caps` are the
 * mushroom caps that bounce right now. `empty` is with nobody in it: it soon rolls to a stop.
 */
export function stepDrive(
  a: Arena, d: Drive, kind: VehicleKind, steer: number, gas: number, dt: number, gravity = 1, pads = true, caps: readonly Cap[] = [], empty = false,
): DriveStep {
  const spec = VEHICLES[kind];
  const grounded = onGround(a, d);
  let ahead = forwardOf(d);
  // It only turns while it's rolling, and the other way backing up, like a real one.
  const pace = Math.min(1, Math.abs(ahead) / TURN_FULL) * (1 - TURN_FAST * Math.min(1, Math.abs(ahead) / spec.top));
  // A wobbly one weaves too, whatever the steering says, and more the faster it goes.
  const turn = steer + (spec.wobble ? spec.wobble * weaveAt(d.x, d.z) * Math.min(1, Math.abs(ahead) / spec.top) : 0);
  d.yaw -= turn * spec.turn * pace * Math.sign(ahead) * (grounded ? 1 : TURN_AIR) * dt;
  d.yaw = Math.atan2(Math.sin(d.yaw), Math.cos(d.yaw));
  ahead = forwardOf(d);
  let side = sideOf(d);
  let [sin, cos] = [Math.sin(d.yaw), Math.cos(d.yaw)];
  if (grounded) {
    side *= Math.exp(-spec.grip * dt);
    const [x0, z0, x1, z1] = [d.x - sin * 0.6, d.z - cos * 0.6, d.x + sin * 0.6, d.z + cos * 0.6];
    let slope = (floorAt(a, x1, z1, d.y) - floorAt(a, x0, z0, d.y)) / 1.2;
    // The City's and the Suburbs' rises are hardly felt, so a street drives as if it was flat.
    if (RISES[a.kind]) slope -= ((1 - RISE_FELT) * (groundAt(a, x1, z1) - groundAt(a, x0, z0))) / 1.2;
    const hill = hillPace(slope, spec.downhill);
    const want = gas > 0 ? spec.top * gas * hill : gas < 0 ? spec.reverse * gas : 0;
    // The brakes, when it's asked to go the other way; the engine, to go faster; and otherwise it slows down by itself.
    const rate = want * ahead < 0 && Math.abs(ahead) > 0.5 ? DRIVE_BRAKE
      : Math.abs(want) > Math.abs(ahead) ? spec.gas * Math.max(1, hill) : empty ? DRIVE_EMPTY : DRIVE_COAST;
    ahead += clamp(want - ahead, -rate * dt, rate * dt);
  }
  d.vx = sin * ahead + cos * side;
  d.vz = cos * ahead - sin * side;

  let crash = 0;
  const steps = Math.max(1, Math.ceil((Math.hypot(d.vx, d.vz) * dt) / MOST_STEP - 1e-9));
  for (let i = 0; i < steps; i++) {
    d.x += (d.vx * dt) / steps;
    d.z += (d.vz * dt) / steps;
    stopAtEdge(a, d, longOf(kind));
    for (const s of spec.along) {
      const at = { x: d.x + sin * s, y: d.y, z: d.z + cos * s };
      const [cx, cz] = [at.x, at.z];
      if (!pushOut(a, at, spec.radius)) continue;
      const [dx, dz] = [at.x - cx, at.z - cz];
      const far = Math.hypot(dx, dz);
      if (far < 1e-9) continue;
      d.x += dx;
      d.z += dz;
      const [nx, nz] = [dx / far, dz / far];
      const into = -(d.vx * nx + d.vz * nz);
      if (into > 0) {
        crash = Math.max(crash, into);
        const back = into * (1 + (into > CRASH_BOUNCE ? spec.bounce : 0));
        d.vx += nx * back;
        d.vz += nz * back;
      }
      // Its nose or its tail is turned along the wall, so it slides off rather than getting wedged.
      if (Math.abs(s) > 0.1) {
        d.yaw += clamp(((dx * cos - dz * sin) / s) * 0.5, -0.08, 0.08);
        [sin, cos] = [Math.sin(d.yaw), Math.cos(d.yaw)];
      }
    }
    if (grounded) {
      const down = roofBelow(a, d.x, d.z, d.y);
      const slope = down > NOWHERE ? NOWHERE : slopeBelow(a, d.x, d.z, d.y);
      if (down > NOWHERE) d.y = down;
      else if (slope > NOWHERE) d.y = slope;
      else d.y = Math.max(d.y, floorAt(a, d.x, d.z, d.y));
    }
  }
  const floor = floorAt(a, d.x, d.z, d.y);
  d.vy -= GRAVITY * gravity * dt;
  d.y += d.vy * dt;
  let pad = -1;
  if (pads && d.vy <= 0) {
    if (caps.some((c) => isAtCap(capTopAt(a, c, d.x, d.z, spec.radius), d.y))) pad = -2;
    else if (d.y <= floor) pad = padAt(a, d.x, d.z, floor);
  }
  if (d.y <= floor) {
    d.y = floor;
    // It hops once or twice after a big drop.
    d.vy = d.vy < -7 ? -d.vy * spec.hop : 0;
  }
  if (pad !== -1) {
    // Up it goes, and on, the way it was going.
    d.vy = VEHICLE_LAUNCH * Math.sqrt(Math.min(1, LOW_PAD_TOP * gravity));
    const speed = Math.hypot(d.vx, d.vz);
    const [ux, uz] = speed > 0.5 ? [d.vx / speed, d.vz / speed] : [sin, cos];
    const on = Math.max(speed, VEHICLE_LAUNCH_ON);
    d.vx = ux * on;
    d.vz = uz * on;
  }
  return { crash, pad };
}

/** Whether its wheels are on something. */
export const onGround = (a: Arena, d: Drive) => d.vy <= 0 && d.y - floorAt(a, d.x, d.z, d.y) < 0.15;

/** It stops dead at the water's edge, or the edge of the map, without a crash. */
function stopAtEdge(a: Arena, d: Drive, long: number): void {
  if (a.round) {
    const far = Math.hypot(d.x, d.z);
    const edge = SHORE - long;
    if (far <= edge) return;
    const [ox, oz] = [d.x / far, d.z / far];
    d.x = ox * edge;
    d.z = oz * edge;
    const out = d.vx * ox + d.vz * oz;
    if (out > 0) {
      d.vx -= ox * out;
      d.vz -= oz * out;
    }
    return;
  }
  const edge = HALF - 1 - long;
  if (Math.abs(d.x) > edge) {
    d.x = Math.sign(d.x) * edge;
    if (d.vx * d.x > 0) d.vx = 0;
  }
  if (Math.abs(d.z) > edge) {
    d.z = Math.sign(d.z) * edge;
    if (d.vz * d.z > 0) d.vz = 0;
  }
}

/** Two things overlapping: which way to push the first one out, and how far. */
export interface Overlap { nx: number; nz: number; depth: number }

/** Whether something round here is inside a vehicle, or null. `tall` is how tall it is. */
export function touching(b: { x: number; y: number; z: number }, radius: number, tall: number, d: Pick<Drive, 'x' | 'y' | 'z' | 'yaw'>, kind: VehicleKind): Overlap | null {
  const spec = VEHICLES[kind];
  // Jumping high enough clears it.
  if (b.y >= d.y + spec.tall - 0.2 || b.y + tall <= d.y) return null;
  if (Math.abs(b.x - d.x) + Math.abs(b.z - d.z) > (longOf(kind) + radius) * 1.5) return null;
  let best: Overlap | null = null;
  for (const c of circlesOf(d, kind)) {
    const [dx, dz] = [b.x - c.x, b.z - c.z];
    const far = Math.hypot(dx, dz);
    const depth = radius + spec.radius - far;
    if (depth <= 0 || (best && depth <= best.depth)) continue;
    // Right in the middle of it: out of the side.
    best = far > 1e-6 ? { nx: dx / far, nz: dz / far, depth } : { nx: Math.cos(d.yaw), nz: -Math.sin(d.yaw), depth };
  }
  return best;
}

/** The fastest a vehicle pushes someone out of it, so landing on one slides you off rather than snapping you aside. */
const PUSH_SPEED = 24;

/** Pushes someone on foot out of a vehicle they've walked into, or that's rolled into them. The server and your own browser both do it. */
export function pushFrom(a: Arena, b: { x: number; y: number; z: number }, d: Pick<Drive, 'x' | 'y' | 'z' | 'yaw'>, kind: VehicleKind, dt: number): Overlap | null {
  const over = touching(b, RADIUS, HEIGHT, d, kind);
  if (!over) return null;
  const by = Math.min(over.depth, PUSH_SPEED * dt);
  b.x += over.nx * by;
  b.z += over.nz * by;
  pushOut(a, b, RADIUS);
  return over;
}

/** Whether two vehicles overlap: which way to push the first one out, and how far. */
export function vehiclesTouch(p: Pick<Drive, 'x' | 'y' | 'z' | 'yaw'>, kind: VehicleKind, o: Pick<Drive, 'x' | 'y' | 'z' | 'yaw'>, other: VehicleKind): Overlap | null {
  const spec = VEHICLES[kind];
  if (Math.hypot(p.x - o.x, p.z - o.z) > longOf(kind) + longOf(other)) return null;
  let best: Overlap | null = null;
  for (const c of circlesOf(p, kind)) {
    const over = touching({ x: c.x, y: p.y, z: c.z }, spec.radius, spec.tall, o, other);
    if (over && (!best || over.depth > best.depth)) best = over;
  }
  return best;
}

/** What driving into someone this fast takes off their health. */
export const ramDamage = (speed: number) => RAM_DAMAGE[0] + (RAM_DAMAGE[1] - RAM_DAMAGE[0]) * clamp((speed - RAM_SPEED) / (RAM_FULL - RAM_SPEED), 0, 1);
/** How fast it throws them back and up. */
export const ramShove = (speed: number) => RAM_SHOVE[0] + RAM_SHOVE[1] * speed;
export const ramUp = (speed: number) => RAM_UP[0] + RAM_UP[1] * speed;
/** What running into something solid this fast does to it. */
export const crashDamage = (speed: number) => Math.max(0, speed - CRASH_SPEED) * CRASH_HURTS;

/** Whether one could stand here, facing this way, without touching anything solid. */
export function fits(a: Arena, x: number, y: number, z: number, yaw: number, kind: VehicleKind): boolean {
  return circlesOf({ x, z, yaw }, kind).every((c) => !pushOut(a, { x: c.x, y, z: c.z }, VEHICLES[kind].radius + 0.1));
}

/** How much clear road it wants in front of it when it rights itself. */
const CLEAR_AHEAD = 7;

/**
 * Somewhere clear for one that's stuck, close to where it is, facing somewhere it can drive: as
 * near to the way it faced as possible. If there's nowhere, it stays put.
 */
export function clearSpot(a: Arena, d: Drive, kind: VehicleKind, taken: (x: number, z: number) => boolean = () => false): { x: number; z: number; yaw: number } {
  for (let ring = 0; ring < 8; ring++) {
    const around = Math.max(1, ring * 6);
    for (let i = 0; i < around; i++) {
      const angle = d.yaw + (i / around) * Math.PI * 2;
      const [x, z] = [d.x + Math.sin(angle) * ring * 1.2, d.z + Math.cos(angle) * ring * 1.2];
      if (taken(x, z)) continue;
      for (const turn of [0, 0.6, -0.6, 1.2, -1.2, 1.8, -1.8, 2.5, -2.5, Math.PI]) {
        const yaw = d.yaw + turn;
        let clear = fits(a, x, d.y, z, yaw, kind);
        for (let s = 1; clear && s <= CLEAR_AHEAD; s++) clear = fits(a, x + Math.sin(yaw) * s, d.y + 0.2, z + Math.cos(yaw) * s, yaw, kind);
        if (clear) return { x, z, yaw };
      }
    }
  }
  return { x: d.x, z: d.z, yaw: d.yaw };
}

/**
 * The ones someone could get into, as things to use: standing on their wheels, hardly rolling, and
 * with an empty seat. With nobody driving, that's the driver's. `mayShare` says whether they can
 * ride with someone who's in it already: with teams, only with their own.
 */
export function vehiclesToUse(
  vehicles: Iterable<Pick<Vehicle, 'id' | 'kind' | 'x' | 'y' | 'z' | 'vx' | 'vz' | 'mode' | 'driver' | 'passenger'>>, mayShare: (id: string) => boolean = () => true,
): Usable[] {
  const things: Usable[] = [];
  for (const v of vehicles) {
    if (v.mode !== 0 || Math.hypot(v.vx, v.vz) > ENTER_SPEED) continue;
    if ((v.driver && !mayShare(v.driver)) || (v.passenger && !mayShare(v.passenger))) continue;
    if (v.driver && (v.passenger || VEHICLES[v.kind].seats.length < 2)) continue;
    things.push({ kind: v.driver ? 'hop' : 'drive', id: v.id, x: v.x, y: v.y, z: v.z, reach: ENTER_REACH, seconds: ENTER_SECONDS });
  }
  return things;
}

/** What Use does for someone in one: gets them out, or with nobody driving, lets the passenger take over. */
export const insideToUse = (v: Pick<Vehicle, 'id' | 'x' | 'y' | 'z' | 'driver'>, passenger = false): Usable => ({
  kind: v.driver ? 'leave' : 'take', id: v.id, x: v.x, y: v.y, z: v.z, reach: Infinity, seconds: passenger && v.driver ? HOP_OFF_SECONDS : ENTER_SECONDS,
});

/** A vehicle as browsers know it. */
export interface Seen extends Omit<Drive, 'vy'> { id: number; kind: VehicleKind; steer: number; hp: number; mode: VehicleMode; driver: string; passenger: string }

/** Every vehicle there is right now: as the last state has them, or as the map does if nothing has happened to them. */
export function vehiclesIn(arena: Pick<Arena, 'vehicles'>, state: { vehicles: readonly VehicleView[]; broken: readonly number[] }): Seen[] {
  const sent = new Map(state.vehicles.map((v) => [v[0], v]));
  return arena.vehicles.flatMap((spot, id): Seen[] => {
    if (state.broken.includes(id)) return [];
    const v = sent.get(id);
    if (!v) return [{ id, kind: spot.kind, x: spot.x, y: spot.y, z: spot.z, yaw: spot.yaw, vx: 0, vz: 0, steer: 0, hp: VEHICLES[spot.kind].hp, mode: 0, driver: '', passenger: '' }];
    const [, x, y, z, yaw, vx, vz, steer, hp, mode, driver, passenger] = v;
    return [{ id, kind: spot.kind, x, y, z, yaw, vx, vz, steer, hp, mode: mode as VehicleMode, driver, passenger }];
  });
}
