import { floorAt } from './arena.ts';
import type { Arena } from './arena.ts';
import { clamp } from './physics.ts';
import { forwardOf, sideOf, SKID_SPEED, VEHICLES } from './vehicles.ts';
import type { Seen, VehicleKind } from './vehicles.ts';

/**
 * What the vehicles look like and how they lean, bounce and tip over, in plain numbers, so both
 * games' garage.ts can draw the same ones their own way. Nothing here changes how they drive.
 *
 * They face +z with the driver's side at +x, and stand on y = 0.
 */

type Vec = [number, number, number];
/** A ball or a drum 1 in radius, a drum and a cone 1 high standing on end, or a box 1 on each side. */
export type Shape = 'box' | 'ball' | 'drum' | 'cone';
/** One piece: its shape, its color ('paint' for the vehicle's own), where its middle is, its size, and how it's turned. `lamp` ones shine. */
export interface Piece { shape: Shape; color: number | 'paint'; at: Vec; size: Vec; turn: Vec; lamp: boolean }

const DARK = 0x2b2f36;
const BLACK = 0x17191d;
const SILVER = 0xc3cbd3;
const CREAM = 0xfff0d6;
const LAMP = 0xfff6cf;
const TAIL = 0xff3b30;
const RED = 0xe8413c;

/** Every one of them comes in a few bright colors, by its place in the map's list. */
const PAINTS: Record<VehicleKind, readonly number[]> = {
  kart: [0xff4a4a, 0x2fb4ff, 0xffcf33, 0x74dd3a],
  cart: [0x5fe3c0, 0xff8fc7, 0xffe07a, 0x8fd0ff],
  car: [0xff6b4a, 0x1fb5ab, 0x9166ff, 0xffb02e],
};
export const paintOf = (kind: VehicleKind, id: number) => PAINTS[kind][id % PAINTS[kind].length]!;

/** Where the wheels go, front pair first (they steer): [x, z], how big they are, and how wide. */
export const WHEELS: Record<VehicleKind, readonly { x: number; z: number; radius: number; wide: number; front: boolean }[]> = {
  kart: wheels(0.68, 0.76, 0.27, 0.24, 0.66, -0.74, 0.32, 0.32),
  cart: wheels(0.66, 0.98, 0.3, 0.22, 0.66, -0.95, 0.3, 0.22),
  car: wheels(0.92, 1.36, 0.38, 0.28, 0.92, -1.34, 0.38, 0.28),
};
function wheels(fx: number, fz: number, fr: number, fw: number, bx: number, bz: number, br: number, bw: number) {
  return [1, -1].flatMap((side) => [
    { x: side * fx, z: fz, radius: fr, wide: fw, front: true }, { x: side * bx, z: bz, radius: br, wide: bw, front: false },
  ]);
}

/** Everything one's made of, but for its wheels. */
export function piecesOf(kind: VehicleKind): Piece[] {
  const pieces: Piece[] = [];
  const add = (shape: Shape, color: number | 'paint', at: Vec, size: Vec, turn: Vec = [0, 0, 0]) => pieces.push({ shape, color, at, size, turn, lamp: color === LAMP || color === TAIL });
  /** One each side. */
  const both = (shape: Shape, color: number | 'paint', [x, y, z]: Vec, size: Vec, [tx, ty, tz]: Vec = [0, 0, 0]) => {
    for (const s of [1, -1]) add(shape, color, [x * s, y, z], size, [tx, ty * s, tz * s]);
  };
  const across: Vec = [0, 0, Math.PI / 2];
  const lengthwise: Vec = [Math.PI / 2, 0, 0];
  if (kind === 'kart') {
    add('box', DARK, [0, 0.19, 0.02], [0.92, 0.08, 1.95]);
    // A pointy nose with a white spot for its number, side pods, and bumpers all round.
    add('box', 'paint', [0, 0.3, 0.92], [0.62, 0.2, 0.62], [0.14, 0, 0]);
    add('ball', 'paint', [0, 0.28, 1.17], [0.44, 0.15, 0.16]);
    add('drum', 0xffffff, [0, 0.415, 0.92], [0.17, 0.02, 0.17], [0.14, 0, 0]);
    both('box', 'paint', [0.6, 0.28, 0.02], [0.24, 0.24, 0.86]);
    both('ball', 'paint', [0.6, 0.28, 0.46], [0.12, 0.12, 0.13]);
    add('drum', SILVER, [0, 0.24, 1.22], [0.035, 1.1, 0.035], across);
    for (const z of [0.76, -0.74]) add('drum', SILVER, [0, 0.28, z], [0.035, 1.25, 0.035], across);
    // A bucket seat.
    add('box', BLACK, [0, 0.29, -0.24], [0.56, 0.12, 0.5]);
    add('box', BLACK, [0, 0.54, -0.53], [0.56, 0.52, 0.1], [-0.22, 0, 0]);
    add('box', 'paint', [0, 0.62, -0.49], [0.14, 0.34, 0.06], [-0.22, 0, 0]);
    // The steering wheel, and the engine on the back with two fat pipes.
    add('drum', DARK, [0, 0.46, 0.46], [0.022, 0.46, 0.022], [-0.9, 0, 0]);
    add('drum', BLACK, [0, 0.6, 0.29], [0.17, 0.03, 0.17], [-0.9, 0, 0]);
    add('box', 0x8d99a6, [0, 0.42, -0.87], [0.5, 0.28, 0.32]);
    for (const y of [0.36, 0.44, 0.52]) add('box', SILVER, [0, y, -0.87], [0.56, 0.03, 0.38]);
    both('drum', SILVER, [0.19, 0.5, -1.12], [0.065, 0.3, 0.065], [Math.PI / 2 + 0.35, 0, 0]);
    // A whippy flag, so you can spot one coming.
    add('drum', 0xf4f4f4, [-0.4, 0.98, -0.95], [0.014, 1.25, 0.014], [-0.08, 0, 0]);
    add('box', 'paint', [-0.4, 1.5, -1.18], [0.015, 0.2, 0.36], [-0.08, 0, 0]);
  } else if (kind === 'cart') {
    add('box', DARK, [0, 0.3, 0.02], [1.24, 0.12, 2.55]);
    // A round, friendly front with two big lamps for eyes and a smile.
    add('box', 'paint', [0, 0.6, 1.0], [1.26, 0.54, 0.42]);
    add('ball', 'paint', [0, 0.6, 1.16], [0.63, 0.3, 0.26]);
    both('drum', SILVER, [0.35, 0.72, 1.35], [0.15, 0.06, 0.15], lengthwise);
    both('drum', LAMP, [0.35, 0.72, 1.375], [0.12, 0.06, 0.12], lengthwise);
    for (const [x, y] of [[0, 0.44], [0.12, 0.46], [-0.12, 0.46], [0.23, 0.51], [-0.23, 0.51]] as const) add('box', DARK, [x, y, 1.4], [0.13, 0.035, 0.06], [0, 0, x * 1.6]);
    add('box', DARK, [0, 0.9, 0.86], [1.16, 0.1, 0.22], [0.2, 0, 0]);
    add('drum', DARK, [0.42, 0.98, 0.7], [0.022, 0.4, 0.022], [-0.8, 0, 0]);
    add('drum', BLACK, [0.42, 1.11, 0.56], [0.19, 0.03, 0.19], [-0.8, 0, 0]);
    // The bench, with room for two.
    add('box', 'paint', [0, 0.5, -0.15], [1.2, 0.3, 0.62]);
    add('box', CREAM, [0, 0.71, -0.13], [1.18, 0.14, 0.6]);
    add('box', CREAM, [0, 1.02, -0.46], [1.18, 0.42, 0.11], [-0.15, 0, 0]);
    // Two bags of clubs on the back.
    add('box', 'paint', [0, 0.53, -0.93], [1.22, 0.32, 0.7]);
    for (const [x, color] of [[0.3, 0x7a4a26], [-0.3, 0x2f5fa8]] as const) {
      add('drum', color, [x, 1.02, -0.98], [0.17, 0.72, 0.17], [-0.12, 0, 0]);
      add('drum', CREAM, [x, 1.36, -1.02], [0.185, 0.07, 0.185], [-0.12, 0, 0]);
      for (const [dx, dz] of [[0.07, 0], [-0.06, 0.05], [0, -0.07]] as const) {
        add('drum', SILVER, [x + dx, 1.52, -1.03 + dz], [0.015, 0.34, 0.015]);
        add('ball', SILVER, [x + dx, 1.7, -1.02 + dz], [0.055, 0.035, 0.04]);
      }
    }
    // A roof with a scalloped edge, on four thin posts.
    for (const z of [0.86, -0.62]) both('drum', SILVER, [0.58, 1.4, z], [0.025, 1.24, 0.025]);
    add('box', 'paint', [0, 2.06, 0.12], [1.42, 0.08, 1.86]);
    add('box', CREAM, [0, 2.11, 0.12], [1.18, 0.05, 1.6]);
    for (let i = 0; i < 7; i++) both('ball', i % 2 ? 'paint' : CREAM, [0.7, 2.0, 0.93 - i * 0.27], [0.03, 0.1, 0.135]);
    both('ball', TAIL, [0.5, 0.56, -1.29], [0.08, 0.06, 0.04]);
  } else {
    // An open-topped car, so you can see who's in it.
    add('box', DARK, [0, 0.36, 0], [1.76, 0.2, 4.1]);
    add('box', 'paint', [0, 0.6, 0], [1.9, 0.36, 4.1]);
    both('ball', 'paint', [0.86, 0.6, 0], [0.12, 0.18, 2.05]);
    add('box', 'paint', [0, 0.82, 1.32], [1.72, 0.12, 1.4], [0.05, 0, 0]);
    add('ball', 'paint', [0, 0.66, 2.0], [0.92, 0.2, 0.24]);
    add('box', 'paint', [0, 0.82, -1.62], [1.72, 0.12, 0.92], [-0.05, 0, 0]);
    add('ball', 'paint', [0, 0.66, -2.02], [0.92, 0.2, 0.2]);
    both('box', 'paint', [0.87, 0.84, -0.26], [0.13, 0.16, 1.9]);
    both('box', SILVER, [0.955, 0.74, -0.45], [0.02, 0.05, 0.2]);
    add('box', BLACK, [0, 0.785, -0.26], [1.6, 0.02, 1.86]);
    // Two seats, and a bar behind them.
    both('box', CREAM, [0.47, 0.78, -0.12], [0.62, 0.12, 0.62]);
    both('box', CREAM, [0.47, 1.05, -0.5], [0.6, 0.6, 0.14], [-0.18, 0, 0]);
    both('drum', SILVER, [0.76, 1.08, -0.78], [0.035, 0.62, 0.035]);
    add('drum', SILVER, [0, 1.38, -0.78], [0.035, 1.55, 0.035], across);
    // The windshield's frame, the dashboard and the steering wheel.
    both('box', SILVER, [0.82, 1.14, 0.58], [0.05, 0.62, 0.05], [-0.4, 0, 0]);
    add('box', SILVER, [0, 1.42, 0.46], [1.69, 0.05, 0.05]);
    add('box', DARK, [0, 0.95, 0.6], [1.6, 0.16, 0.24]);
    add('drum', BLACK, [0.48, 1.07, 0.38], [0.2, 0.03, 0.2], [-0.95, 0, 0]);
    // Bumpers, lamps, and a little lobster claw on the front of the hood.
    for (const z of [2.18, -2.16]) add('drum', SILVER, [0, 0.46, z], [0.08, 1.7, 0.08], across);
    both('drum', SILVER, [0.62, 0.7, 2.14], [0.19, 0.12, 0.19], lengthwise);
    both('drum', LAMP, [0.62, 0.7, 2.18], [0.155, 0.12, 0.155], lengthwise);
    both('ball', TAIL, [0.68, 0.68, -2.17], [0.16, 0.08, 0.06]);
    add('drum', RED, [0, 0.93, 1.86], [0.025, 0.14, 0.025]);
    both('ball', RED, [0.05, 1.05, 1.86], [0.045, 0.09, 0.05], [0, 0, -0.35]);
  }
  return pieces;
}

/** A wheel lying on its side round y: a fat tire with a bright hub each side, and studs, so you can see it turn. Sized like WHEELS. */
export function wheelPieces(radius: number, wide: number): Piece[] {
  const piece = (shape: Shape, color: number, at: Vec, size: Vec): Piece => ({ shape, color, at, size, turn: [0, 0, 0], lamp: false });
  return [
    piece('drum', BLACK, [0, 0, 0], [radius, wide, radius]),
    piece('drum', SILVER, [0, 0, 0], [radius * 0.55, wide + 0.02, radius * 0.55]),
    ...[0, 1, 2, 3].map((i) => piece('box', DARK, [Math.sin(i * Math.PI / 2) * radius * 0.36, 0, Math.cos(i * Math.PI / 2) * radius * 0.36], [radius * 0.22, wide + 0.04, radius * 0.22])),
  ];
}

/** The arrow bouncing over one nobody's in: how high it is, and how far round it has turned. */
export const arrowAt = (id: number, time: number) => ({ up: 0.55 + 0.32 * Math.abs(Math.sin(time * 2.6 + id * 1.3)), turn: time * 1.6 + id });
/** From its wheels to where the arrow's tip is at its lowest. */
export const ARROW_OVER: Record<VehicleKind, number> = { kart: 1.75, cart: 2.25, car: 1.75 };
export const ARROW_COLOR = 0xffe14d;

/** How one's body sits this frame, on top of where it is: lifted this far, nose down (+) or up, left side up (+) or down, how far its wheels have rolled, and which way the front ones point. */
export interface Stance { lift: number; pitch: number; roll: number; spin: number; steer: number }

/** How much each one leans into a turn, and bounces along. */
const SPRINGS: Record<VehicleKind, { lean: number; bounce: number }> = {
  kart: { lean: 0.03, bounce: 0.012 }, cart: { lean: 0.13, bounce: 0.075 }, car: { lean: 0.07, bounce: 0.02 },
};
/** It lies this far over on its side. */
const ON_SIDE = 1.45;

/** Follows one vehicle from frame to frame, and works out how it leans, bounces, skids and tips. */
export class Rig {
  readonly stance: Stance = { lift: 0, pitch: 0, roll: 0, spin: 0, steer: 0 };
  /** How hard its tires are sliding on the ground, 0 to 1. */
  skid = 0;
  /** Its wheels are on something. */
  grounded = true;
  private kind: VehicleKind;
  private rolled = 0;
  private ahead = 0;
  private y: number | null = null;
  /** Where it was last looked up, and how the ground slopes there, along it and across it. */
  private here = { x: NaN, y: NaN, z: NaN, yaw: NaN, slope: 0, bank: 0 };
  private slope = 0;
  private bank = 0;
  /** How far onto its side it is, 0 to 1, and which side. */
  private over = 0;
  private side = 1;
  /** A squash on landing, or a shudder from a shot. */
  private squash = 0;
  private falling = 0;

  constructor(kind: VehicleKind) {
    this.kind = kind;
  }

  /** Shot, or bumped. */
  shake(): void {
    this.squash = Math.max(this.squash, 0.6);
  }

  step(arena: Arena, at: Seen, dt: number, time: number): Stance {
    const spec = VEHICLES[this.kind];
    const { stance } = this;
    const sin = Math.sin(at.yaw), cos = Math.cos(at.yaw);
    const long = spec.along[0]! + 0.3;
    const wide = spec.radius * 0.8;
    const floor = (x: number, z: number) => floorAt(arena, x, z, at.y + 0.4);
    // One standing still is on the same ground as last time, so there's nothing to look up.
    const { here } = this;
    const moved = here.x !== at.x || here.y !== at.y || here.z !== at.z || here.yaw !== at.yaw;
    if (moved) {
      Object.assign(here, { x: at.x, y: at.y, z: at.z, yaw: at.yaw });
      this.grounded = at.y - floor(at.x, at.z) < 0.25;
      if (this.grounded) {
        const tilt = (a: number, b: number, far: number) => clamp(Math.atan2(a - b, far * 2), -0.5, 0.5);
        here.slope = -tilt(floor(at.x + sin * long, at.z + cos * long), floor(at.x - sin * long, at.z - cos * long), long);
        here.bank = tilt(floor(at.x + cos * wide, at.z - sin * wide), floor(at.x - cos * wide, at.z + sin * wide), wide);
      }
    }
    const climb = this.y === null || dt <= 0 ? 0 : (at.y - this.y) / dt;
    this.y = at.y;
    const ahead = forwardOf(at);
    const speed = Math.min(1, Math.abs(ahead) / spec.top);
    // The slope it's on, along it and across it. In the air it tips the way it's going, up or down.
    let slope = -Math.atan2(climb, 22) * 0.6;
    let bank = 0;
    if (this.grounded) {
      ({ slope, bank } = here);
      if (this.falling < -6) this.squash = Math.min(1.4, -this.falling / 14);
      this.falling = 0;
    } else this.falling = climb;
    const ease = 1 - Math.exp(-14 * dt);
    this.slope += (slope - this.slope) * ease;
    this.bank += (bank - this.bank) * ease;
    // Speeding up lifts its nose and braking dips it.
    const push = dt > 0 ? clamp((ahead - this.ahead) / dt, -30, 30) : 0;
    this.ahead += (ahead - this.ahead) * (1 - Math.exp(-8 * dt));
    this.squash *= Math.exp(-5 * dt);
    this.rolled += ahead * dt;
    this.skid = this.grounded ? clamp((Math.abs(sideOf(at)) - SKID_SPEED) / 6, 0, 1) : 0;
    const { lean, bounce } = SPRINGS[this.kind];
    stance.steer += (clamp(at.steer, -1, 1) - stance.steer) * (1 - Math.exp(-12 * dt));
    stance.spin = this.rolled;
    // Tipped over it falls onto its side, and springs back up after.
    if (at.mode === 2 && this.over < 0.05) this.side = Math.sin(at.id * 7.3 + at.x) > 0 ? 1 : -1;
    this.over += ((at.mode === 2 ? 1 : 0) - this.over) * (1 - Math.exp(-(at.mode === 2 ? 9 : 7) * dt));
    const wash = at.mode === 1 ? 1 : 0;
    stance.lift = (this.grounded ? bounce * speed * Math.abs(Math.sin(this.rolled * 1.1)) : 0) - 0.09 * this.squash * Math.cos(time * 26) * Math.min(1, this.squash)
      + this.over * spec.radius * 0.75 + wash * (0.35 + 0.15 * Math.sin(time * 4));
    stance.pitch = this.slope - clamp(push * 0.006, -0.09, 0.07) + (this.grounded ? bounce * speed * 0.7 * Math.sin(this.rolled * 1.7) : 0) + wash * 0.12 * Math.sin(time * 3.1);
    stance.roll = this.bank - stance.steer * lean * speed * 1.4 * Math.sign(ahead || 1) + this.over * this.side * (ON_SIDE + 0.05 * Math.sin(time * 11)) + wash * 0.16 * Math.sin(time * 3.7)
      + 0.05 * Math.min(1, this.squash) * Math.sin(time * 31);
    return stance;
  }
}

/** How far the front wheels turn, in radians. */
export const WHEEL_TURN = 0.5;

// Change these to tune the camera behind the vehicle you're driving.
/** How far back it sits from the driver, how far up, and which way it looks: a bit down. */
export const CHASE: Record<VehicleKind, { back: number; up: number }> = {
  kart: { back: 5.6, up: 1.7 }, cart: { back: 6.8, up: 2.1 }, car: { back: 7.4, up: 2.2 },
};
export const CHASE_PITCH = -0.2;
/** It swings round behind this quickly, and after you've looked about, only this many seconds later. */
export const CHASE_TURN = 4.5;
export const CHASE_WAIT = 1.2;
/** Flat out, the view widens by this many degrees. */
export const CHASE_FOV = 9;
