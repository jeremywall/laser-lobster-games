import * as THREE from 'three';
import type { Detail } from './detail.ts';
import { malletTilt } from './mallet.ts';
import { LOAD_AT } from './reload.ts';
import type { ReloadPose } from './reload.ts';
import { Clay, clayMaterial, lightShadow, of, withShadow } from './sculpt.ts';
import type { Coat, Turning } from './sculpt.ts';
import { along, ball, capsule, cone, cube, drum, rod } from './shapes.ts';
import type { Vec } from './shapes.ts';
import { soapFilm } from './soap.ts';
import type { WeaponId } from './shared.ts';

/**
 * Every weapon, in its three versions (see detail.ts). They're held at the grip (the origin) and
 * point along +z; +x is the holder's left. A weapon is a `still` piece and one for each part that
 * moves, each a single shape. The simple version is Bonk Royale's own.
 */

export interface GunModel {
  group: THREE.Group;
  /** Where shots leave the barrel, in the gun's own space. */
  muzzle: THREE.Vector3;
  /** Where the other hand holds the front of the gun when aiming, in the gun's own space. */
  fore: THREE.Vector3;
  /** Only the mallet has this: turns it about the grip, from 0 at rest to 1 bonked down (see swingAt in mallet.ts). */
  swing?: (strike: number) => void;
  /**
   * Guns that reload have this. It moves their loose bits for a reload (see reloadPose in reload.ts), or
   * puts them back with null. `loaded` is whether anything's in it, which shows on the RPG.
   */
  load?: (pose: ReloadPose | null, loaded: boolean) => void;
  /** Draws this version of it. Each is made the first time it's asked for. */
  detail(version: Detail): void;
}

interface Hold {
  muzzle: Vec;
  fore: Vec;
  /** The middle of the grip, where the shooting hand goes. */
  grip: Vec;
  /** How the other hand holds the front: round an upright handle, or flat under it. */
  front: 'round' | 'under';
  /** Where each part that moves turns or slides from. */
  parts: Record<string, Vec>;
}

const none: Vec = [0, 0, 0];
export const HOLDS: Record<WeaponId, Hold> = {
  mallet: { muzzle: [-0.22, 0.68, 0.5], fore: [0, 0.14, 0.04], grip: [0, 0, 0], front: 'round', parts: { turn: none } },
  smg: { muzzle: [0, 0.075, 0.58], fore: [0, -0.1, 0.32], grip: [0, -0.06, 0], front: 'round', parts: { bolt: none, mag: none } },
  shotgun: { muzzle: [0, 0.09, 0.76], fore: [0, -0.03, 0.32], grip: [0, -0.05, -0.04], front: 'under', parts: { pump: none, shell: LOAD_AT.shotgun } },
  sniper: { muzzle: [0, 0.06, 1.02], fore: [0, -0.06, 0.34], grip: [0, -0.06, -0.02], front: 'under', parts: { bolt: [0, 0.08, -0.02], bullet: LOAD_AT.sniper } },
  rpg: { muzzle: [0, 0.12, 0.98], fore: [0, -0.08, 0.32], grip: [0, -0.05, 0.02], front: 'round', parts: { rocket: none } },
  bubble: { muzzle: [0, 0.05, 0.58], fore: [0, -0.07, 0.3], grip: [0, -0.09, 0], front: 'round', parts: { bottle: LOAD_AT.bubble } },
  flame: { muzzle: [0, 0.1, 0.64], fore: [0, -0.06, 0.38], grip: [0, -0.07, 0.12], front: 'round', parts: {} },
};
/** The bubble gun's soap bottle is drawn at this size. */
const BOTTLE = 0.8;

type Piece = (name: string) => Clay;

const wand = new THREE.TorusGeometry(0.095, 0.016, 10, 24);

/** Bonk Royale's own weapons, from simple shapes: the simple version. */
function simpleGun(id: WeaponId, piece: Piece): void {
  const still = piece('still');
  const dark = of('gunmetal', 0x2c3138, 0.38, 0.6);
  const steel = of('metal', 0xb4bcc6, 0.22, 0.9);
  const grip = of('rubber', 0x1a1c20, 0.85);
  const orange = of('plastic', 0xff8a1f, 0.45);
  if (id === 'mallet') {
    // A giant squeaky mallet: a wooden handle, and a fat pink rubber head with yellow squeaker ribs
    // round its middle and a cream pad on each end.
    const rubber = of('plastic', 0xff5fa2, 0.35);
    const rib = of('plastic', 0xffd23f, 0.4);
    const pad = of('felt', 0xfff3dc, 0.55);
    const turn = piece('turn');
    turn.add(rod, of('wood', 0xc98a4b, 0.6), [0, 0.28, 0], [0.026, 0.8, 0.026]);
    turn.add(rod, grip, [0, 0, 0], [0.033, 0.22, 0.033]);
    turn.add(ball, rib, [0, -0.13, 0], [0.042, 0.042, 0.042]);
    turn.add(drum, rubber, [0, 0.74, 0], [0.18, 0.46, 0.18], along);
    for (const z of [-0.08, 0, 0.08]) turn.add(drum, rib, [0, 0.74, z], [0.2, 0.035, 0.2], along);
    for (const side of [-1, 1]) turn.add(drum, pad, [0, 0.74, side * 0.24], [0.2, 0.06, 0.2], along);
  } else if (id === 'smg') {
    still.add(cube, dark, [0, 0.06, 0.1], [0.085, 0.12, 0.42]);
    // The bolt on top slides back, and the magazine comes out.
    const bolt = piece('bolt');
    bolt.add(cube, steel, [0, 0.13, 0.1], [0.05, 0.025, 0.38]);
    bolt.add(cube, orange, [0.04, 0.13, 0.16], [0.05, 0.022, 0.025]);
    const mag = piece('mag');
    for (let i = 0; i < 6; i++) still.add(cube, dark, [0, 0.145, -0.06 + i * 0.065], [0.055, 0.012, 0.03]);
    still.add(rod, dark, [0, 0.075, 0.38], [0.04, 0.18, 0.04], along);
    still.add(rod, steel, [0, 0.075, 0.5], [0.022, 0.12, 0.022], along);
    still.add(rod, orange, [0, 0.075, 0.565], [0.026, 0.02, 0.026], along);
    still.add(cube, grip, [0, -0.06, 0.0], [0.06, 0.17, 0.075], [0.28, 0, 0]);
    mag.add(cube, dark, [0, -0.1, 0.17], [0.045, 0.2, 0.07], [-0.18, 0, 0]);
    mag.add(cube, orange, [0, -0.2, 0.188], [0.05, 0.02, 0.078], [-0.18, 0, 0]);
    still.add(cube, orange, [0, -0.06, 0.32], [0.05, 0.12, 0.05], [0.15, 0, 0]);
    still.add(cube, steel, [0, 0.17, 0.27], [0.012, 0.05, 0.02]);
    still.add(cube, steel, [0, 0.165, -0.05], [0.04, 0.04, 0.02]);
    for (const side of [-1, 1]) still.add(rod, steel, [side * 0.025, 0.07, -0.12], [0.01, 0.1, 0.01], along);
    still.add(cube, grip, [0, 0.07, -0.17], [0.05, 0.06, 0.02]);
  } else if (id === 'shotgun') {
    const wood = of('wood', 0x9a5d33, 0.55);
    still.add(rod, steel, [0, 0.09, 0.4], [0.034, 0.72, 0.034], along);
    still.add(rod, dark, [0, 0.03, 0.34], [0.03, 0.56, 0.03], along);
    // The pump slides back, and fat red shells go in underneath.
    const pump = piece('pump');
    pump.add(cube, wood, [0, 0.03, 0.32], [0.085, 0.085, 0.22]);
    for (let i = 0; i < 5; i++) pump.add(cube, of('wood', 0x6e3f20, 0.6), [0, 0.03, 0.23 + i * 0.045], [0.09, 0.09, 0.012]);
    still.add(cube, dark, [0, 0.05, 0.03], [0.09, 0.13, 0.22]);
    still.add(ball, orange, [0, 0.13, 0.75], [0.012, 0.012, 0.012]);
    still.add(cube, grip, [0, -0.05, -0.04], [0.05, 0.1, 0.05], [0.4, 0, 0]);
    still.add(cube, wood, [0, -0.02, -0.24], [0.075, 0.14, 0.34], [0.14, 0, 0]);
    const shell = piece('shell');
    shell.add(rod, of('plastic', 0xe0453a, 0.45), [0, 0, 0.02], [0.03, 0.09, 0.03], along);
    shell.add(rod, of('metal', 0xffc53d, 0.25, 0.7), [0, 0, -0.035], [0.032, 0.03, 0.032], along);
    still.add(cube, grip, [0, -0.05, -0.42], [0.078, 0.17, 0.03], [0.14, 0, 0]);
  } else if (id === 'sniper') {
    const body = of('paint', 0x4a6b47, 0.6, 0.15);
    still.add(cube, body, [0, 0.03, 0.12], [0.08, 0.11, 0.56]);
    still.add(rod, steel, [0, 0.06, 0.66], [0.02, 0.64, 0.02], along);
    still.add(cube, dark, [0, 0.06, 0.98], [0.045, 0.04, 0.07]);
    still.add(rod, dark, [0, 0.17, 0.1], [0.038, 0.3, 0.038], along);
    still.add(rod, dark, [0, 0.17, 0.27], [0.05, 0.06, 0.05], along);
    still.add(rod, dark, [0, 0.17, -0.06], [0.045, 0.05, 0.045], along);
    still.add(rod, of('glass', 0x6fd3ff, 0.05, 0.3, 0.6), [0, 0.17, 0.3], [0.04, 0.005, 0.04], along);
    for (const z of [0.02, 0.18]) still.add(cube, steel, [0, 0.12, z], [0.03, 0.06, 0.03]);
    // The bolt's handle turns up and pulls back, and big brass rounds go in beside it.
    const bolt = piece('bolt');
    bolt.add(rod, steel, [0.06, 0, 0], [0.012, 0.08, 0.012], [0, 0, Math.PI / 2]);
    bolt.add(ball, steel, [0.1, 0, 0], [0.02, 0.02, 0.02]);
    const bullet = piece('bullet');
    bullet.add(rod, of('metal', 0xffc53d, 0.25, 0.7), [0, 0, 0], [0.018, 0.1, 0.018], along);
    bullet.add(cone, of('metal', 0xb8703a, 0.35, 0.5), [0, 0, 0.075], [0.018, 0.05, 0.018], along);
    for (const side of [-1, 1]) still.add(rod, dark, [side * 0.03, -0.01, 0.55], [0.01, 0.22, 0.01], [Math.PI / 2 - 0.15, 0, 0]);
    still.add(cube, grip, [0, -0.06, -0.02], [0.05, 0.14, 0.06], [0.3, 0, 0]);
    still.add(cube, body, [0, 0, -0.32], [0.07, 0.16, 0.32]);
    still.add(cube, orange, [0, -0.01, -0.49], [0.074, 0.17, 0.03]);
  } else if (id === 'rpg') {
    const tube = of('paint', 0x5d6b3a, 0.65, 0.1);
    still.add(rod, tube, [0, 0.12, 0.1], [0.075, 1.05, 0.075], along);
    for (const z of [-0.3, 0.1, 0.5]) still.add(rod, dark, [0, 0.12, z], [0.082, 0.04, 0.082], along);
    still.add(cone, tube, [0, 0.12, -0.49], [0.11, 0.14, 0.11], [-Math.PI / 2, 0, 0]);
    // The rocket's nose sticks out of the front, until it's fired.
    const rocket = piece('rocket');
    rocket.add(rod, of('paint', 0xd94a3a, 0.45), [0, 0.12, 0.7], [0.05, 0.12, 0.05], along);
    rocket.add(rod, dark, [0, 0.12, 0.54], [0.04, 0.2, 0.04], along);
    rocket.add(cone, of('paint', 0xd94a3a, 0.45), [0, 0.12, 0.86], [0.1, 0.22, 0.1], along);
    still.add(cube, grip, [0, -0.04, 0.02], [0.05, 0.17, 0.06], [0.2, 0, 0]);
    still.add(cube, grip, [0, -0.03, 0.32], [0.05, 0.14, 0.06]);
    still.add(cube, dark, [0.09, 0.2, 0.18], [0.04, 0.09, 0.12]);
    still.add(rod, of('glass', 0xff4d4d, 0.1, 0, 1), [0.09, 0.22, 0.25], [0.012, 0.005, 0.012], along);
  } else if (id === 'bubble') {
    // A chunky toy: a round teal body, a pink wand ring at the front with a shiny film of soap across
    // it, and a bottle of soap plugged in upside down on top.
    const teal = of('plastic', 0x2cc4c9, 0.35);
    const pink = of('plastic', 0xff7ac0, 0.35);
    const lemon = of('plastic', 0xffe14d, 0.4);
    still.add(capsule, teal, [0, 0.03, 0.1], [0.085, 0.13, 0.085], along);
    for (const z of [0.02, 0.18]) still.add(drum, lemon, [0, 0.03, z], [0.09, 0.022, 0.09], along);
    still.add(rod, teal, [0, 0.05, 0.4], [0.034, 0.2, 0.034], along);
    still.add(cone, pink, [0, 0.05, 0.49], [0.075, 0.09, 0.075], [-Math.PI / 2, 0, 0]);
    still.add(wand, pink, [0, 0.05, 0.56], [1, 1, 1]);
    still.add(cube, grip, [0, -0.09, 0.0], [0.055, 0.17, 0.07], [0.28, 0, 0]);
    still.add(cube, pink, [0, -0.05, 0.3], [0.05, 0.1, 0.055], [0.12, 0, 0]);
    still.add(rod, lemon, [0, 0.115, 0.02], [0.045, 0.03, 0.045]);
    // The bottle: soap inside, and a pink cap for a base, now it's upside down.
    const bottle = piece('bottle');
    bottle.add(rod, lemon, [0, 0, 0], [0.026, 0.05, 0.026]);
    bottle.add(capsule, of('glass', 0x8fd8ff, 0.12, 0, 0.25), [0, 0.11, 0], [0.055, 0.055, 0.055]);
    bottle.add(cube, of('plastic', 0xffffff, 0.5), [0, 0.11, 0], [0.114, 0.05, 0.05]);
    bottle.add(rod, pink, [0, 0.195, 0], [0.048, 0.03, 0.048]);
  } else {
    const tank = of('paint', 0xff7a1a, 0.4, 0.3);
    still.add(rod, tank, [0, 0.0, -0.06], [0.09, 0.38, 0.09], along);
    for (let i = 0; i < 4; i++) still.add(rod, i % 2 ? of('paint', 0x111111, 0.6) : of('paint', 0xffd23f, 0.5), [0, 0.0, -0.18 + i * 0.07], [0.093, 0.035, 0.093], along);
    still.add(ball, tank, [0, 0, -0.25], [0.09, 0.09, 0.06]);
    still.add(rod, steel, [0, 0.1, 0.32], [0.03, 0.5, 0.03], along);
    still.add(rod, dark, [0, 0.1, 0.58], [0.052, 0.1, 0.052], along);
    for (let i = 0; i < 3; i++) still.add(rod, dark, [0, 0.1, 0.2 + i * 0.08], [0.04, 0.02, 0.04], along);
    still.add(rod, grip, [0, 0.05, 0.12], [0.015, 0.14, 0.015], [0.8, 0, 0]);
    still.add(cube, grip, [0, -0.07, 0.12], [0.05, 0.15, 0.06]);
    still.add(cube, grip, [0, -0.02, 0.38], [0.045, 0.11, 0.05]);
    still.add(ball, of('glass', 0x4fd3ff, 0.2, 0, 1.4), [0, 0.1, 0.64], [0.022, 0.022, 0.022]);
  }
}

// --- The detailed ones ---

const DARK = of('gunmetal', 0x2c3138, 0.36, 0.6);
const DEEP = of('gunmetal', 0x171a1f, 0.5, 0.5);
const STEEL = of('metal', 0xb4bcc6, 0.22, 0.9);
const WORN = of('metal', 0x8b939d, 0.32, 0.85);
const RUBBER = of('rubber', 0x1a1c20, 0.85);
const SOFT = of('rubber', 0x2a2d33, 0.8);
const ORANGE = of('plastic', 0xff8a1f, 0.45);
const BRASS = of('metal', 0xffc53d, 0.25, 0.7);
const HOLE = of('rubber', 0x050506, 0.9);

/** Lying along z, its profile going forward. */
const lengthwise = (c: Clay, paint: Coat, x: number, y: number, profile: readonly Turning[], sides?: number) => c.turn(paint, profile, [x, y, 0], along, sides);

/** A barrel from `from` to `to`, with a rounded lip and a real hole in the end. */
function barrel(c: Clay, paint: Coat, y: number, radius: number, from: number, to: number, x = 0): void {
  const hole = radius * 0.62;
  lengthwise(c, paint, x, y, [[0, from], [radius, from, 0.004], [radius, to, radius * 0.25], [hole, to, radius * 0.1], [hole, to - 0.004]]);
  lengthwise(c, HOLE, x, y, [[hole, to - 0.002], [hole, to - 0.05], [0, to - 0.05]]);
}

/** A slotted screw in the side of something, at `x` out to one side. */
function screw(c: Clay, x: number, y: number, z: number, radius = 0.007, paint = WORN): void {
  if (!c.fine) return;
  const side = Math.sign(x);
  c.turn(paint, [[0, -0.004], [radius, -0.004], [radius, 0.003, 0.002], [0, 0.0038]], [x, y, z], [0, 0, -side * Math.PI / 2], 12);
  c.box(HOLE, [x + side * 0.0036, y, z], [0.001, radius * 0.35, radius * 1.5], [y * 40 + z * 30, 0, 0], 0.0004);
}

/** A row of teeth along the top, for sights to clip to. */
function rail(c: Clay, paint: Coat, y: number, from: number, to: number, wide = 0.042): void {
  c.box(paint, [0, y - 0.004, (from + to) / 2], [wide * 0.8, 0.01, to - from], none, 0.002);
  const teeth = Math.round((to - from) / (c.fine ? 0.024 : 0.05));
  for (let i = 0; i < teeth; i++) {
    c.box(paint, [0, y + 0.004, from + ((i + 0.5) / teeth) * (to - from)], [wide, 0.011, ((to - from) / teeth) * 0.52], none, 0.0025);
  }
}

/** A shaped pistol grip leaning back, with finger swells down the front and ribs on its sides. */
function pistolGrip(c: Clay, paint: Coat, y: number, z: number, high = 0.15, wide = 0.046, tilt = 0.28): void {
  const h = high;
  c.plate(paint, [
    [-0.034, 0.02], [0.036, 0.02], [0.031, -h * 0.18], [0.037, -h * 0.32], [0.03, -h * 0.46], [0.035, -h * 0.6], [0.028, -h * 0.74], [0.034, -h * 0.9],
    [0.026, -h], [-0.04, -h], [-0.036, -h * 0.55], [-0.046, -h * 0.12],
  ], wide, [0, y, z], [tilt, 0, 0], 0.012, 0.013);
  for (const side of [-1, 1]) {
    const ribs = c.fine ? 7 : 3;
    for (let i = 0; i < ribs; i++) {
      const down = -h * (0.18 + (0.66 * i) / (ribs - 1));
      c.box(SOFT, [side * wide * 0.5, y + down * Math.cos(tilt), z + down * Math.sin(tilt)], [0.005, h * 0.045, 0.044], [tilt, 0, 0], 0.0018);
    }
  }
}

/** A curved trigger inside its guard, hung from `y`. */
function trigger(c: Clay, y: number, z: number, long = 0.085, paint = ORANGE, guard = DARK): void {
  c.sweep(guard, [[0, y + 0.006, z], [0, y - 0.03, z + 0.004], [0, y - 0.044, z + long * 0.35], [0, y - 0.04, z + long * 0.75], [0, y + 0.006, z + long]], 0.0075, { flat: 0.45, up: [[0, 0, -1], [0, -0.5, -0.8], [0, -1, 0], [0, -0.7, 0.7], [0, 0, 1]], steps: 5 });
  c.sweep(paint, [[0, y + 0.008, z + long * 0.5], [0, y - 0.012, z + long * 0.44], [0, y - 0.027, z + long * 0.52]], (t) => 0.0065 - t * 0.0015, { steps: 4 });
}

/** A rubber pad with grooves across it, for the back of a stock. */
function buttPad(c: Clay, paint: Coat, y: number, z: number, high: number, wide: number, tilt = 0): void {
  c.box(paint, [0, y, z], [wide, high, 0.03], [tilt, 0, 0], 0.011);
  const grooves = c.fine ? 7 : 3;
  for (let i = 0; i < grooves; i++) {
    const up = ((i + 0.5) / grooves - 0.5) * high * 0.82;
    c.box(SOFT, [0, y + up * Math.cos(tilt), z - 0.013 + up * Math.sin(tilt)], [wide * 0.86, (high / grooves) * 0.42, 0.012], [tilt, 0, 0], 0.0035);
  }
}

function mallet(piece: Piece): void {
  const c = piece('turn');
  const wood = of('wood', 0xc98a4b, 0.55);
  const pink = of('plastic', 0xff5fa2, 0.32);
  const deepPink = of('plastic', 0xe0407f, 0.45);
  const rib = of('plastic', 0xffd23f, 0.38);
  const cream = of('felt', 0xfff3dc, 0.55);
  // The handle: turned wood that swells at the end, wrapped in a spiral of leather where it's held.
  c.turn(wood, [[0, -0.13], [0.03, -0.125, 0.01], [0.024, -0.02, 0.04], [0.023, 0.16, 0.05], [0.027, 0.3, 0.08], [0.024, 0.5, 0.05], [0.026, 0.6], [0, 0.6]]);
  c.turn(rib, [[0, -0.172], [0.026, -0.168, 0.016], [0.044, -0.132, 0.026], [0.03, -0.1, 0.01], [0, -0.1]]);
  c.turn(RUBBER, [[0.025, -0.1], [0.032, -0.098, 0.006], [0.031, 0.108, 0.006], [0.024, 0.11]]);
  const turns = c.fine ? 9 : 4;
  for (let i = 0; i < turns; i++) c.ring(SOFT, [0, -0.085 + (i / (turns - 1)) * 0.18, 0], 0.031, 0.0055, [0.12, 0, 0]);
  for (const y of [0.125, 0.52]) c.rod(BRASS, [0, y, 0], 0.029, 0.014);
  // The head: a soft rubber barrel, bellows round its middle, and a padded cushion on each end.
  const head = (paint: Coat, profile: readonly Turning[]) => c.turn(paint, profile, [0, 0.74, 0], along, c.fine ? 44 : 24);
  head(pink, [[0, -0.235], [0.165, -0.235, 0.02], [0.186, -0.16, 0.05], [0.176, 0, 0.08], [0.186, 0.16, 0.05], [0.165, 0.235, 0.02], [0, 0.235]]);
  for (const z of [-0.08, 0, 0.08]) head(rib, [[0.17, z - 0.026, 0.004], [0.2, z - 0.011, 0.014], [0.2, z + 0.011, 0.014], [0.17, z + 0.026, 0.004]]);
  if (c.fine) for (const z of [-0.04, 0.04]) head(deepPink, [[0.168, z - 0.012], [0.182, z, 0.01], [0.168, z + 0.012]]);
  for (const side of [-1, 1]) {
    const pad = (paint: Coat, profile: readonly Turning[]) => c.turn(paint, profile, [0, 0.74, 0], [side * Math.PI / 2, 0, 0], c.fine ? 44 : 24);
    pad(cream, [[0.16, 0.2], [0.2, 0.208, 0.012], [0.202, 0.25, 0.024], [0.17, 0.272, 0.05], [0, 0.274]]);
    pad(deepPink, [[0.13, 0.27], [0.133, 0.277, 0.004], [0.119, 0.278, 0.004], [0.116, 0.27]]);
    // A star stitched on each cushion.
    const star = Array.from({ length: 10 }, (_, i) => {
      const [a, r] = [(i / 10) * Math.PI * 2, i % 2 ? 0.034 : 0.078];
      return [Math.sin(a) * r, Math.cos(a) * r] as const;
    });
    c.plate(rib, star, 0.012, [0, 0.74, side * 0.276], [0, side * Math.PI / 2, 0], 0.006, 0.004);
    if (c.fine) {
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2;
        c.box(deepPink, [Math.sin(a) * 0.186, 0.74 + Math.cos(a) * 0.186, side * 0.261], [0.0055, 0.018, 0.0055], [0, 0, -a], 0.002);
      }
    }
  }
  // Where the handle goes in, and the little brass valve it squeaks through.
  c.turn(rib, [[0.024, 0.535], [0.046, 0.54, 0.01], [0.052, 0.575, 0.01], [0.03, 0.59]]);
  c.turn(BRASS, [[0.02, 0.905], [0.02, 0.945, 0.004], [0.012, 0.947, 0.003], [0.011, 0.93], [0, 0.93]]);
}

function smg(piece: Piece): void {
  const c = piece('still');
  // The lower body, stepped down round the magazine, and the upper body over it.
  c.plate(DARK, [[-0.112, 0.03], [-0.112, 0.108], [0.3, 0.108], [0.31, 0.03], [0.225, 0.012], [0.222, -0.018], [0.118, -0.018], [0.112, 0.004], [0.03, 0.0], [-0.06, 0.006]], 0.078, none, none, 0.012, 0.007);
  c.box(DARK, [0, 0.108, 0.1], [0.07, 0.034, 0.415], none, 0.01);
  for (const side of [-1, 1]) {
    c.box(DEEP, [side * 0.0385, 0.062, 0.075], [0.008, 0.03, 0.2], none, 0.004);
    for (const [y, z] of [[0.09, -0.09], [0.03, -0.075], [0.085, 0.27], [0.012, 0.21]] as const) screw(c, side * 0.0395, y, z);
    if (c.fine) for (let i = 0; i < 6; i++) c.box(DARK, [side * 0.041, 0.062, 0.0 + i * 0.03], [0.007, 0.026, 0.008], [0.5, 0, 0], 0.002);
  }
  // The port the empties fly out of, on the right.
  c.box(HOLE, [-0.034, 0.112, 0.13], [0.006, 0.02, 0.075], none, 0.002);
  c.sweep(ORANGE, [[0.041, 0.028, 0.018], [0.045, 0.034, -0.004], [0.043, 0.04, -0.018]], 0.0055, { steps: 3 });
  rail(c, DARK, 0.147, -0.09, 0.012);
  rail(c, DARK, 0.147, 0.215, 0.3);
  // The bolt on top slides back in its slot, with its handle on the left.
  const bolt = piece('bolt');
  bolt.box(STEEL, [0, 0.129, 0.112], [0.042, 0.024, 0.2], none, 0.006);
  const grooves = bolt.fine ? 8 : 3;
  for (let i = 0; i < grooves; i++) bolt.box(WORN, [0, 0.1415, 0.03 + (i * 0.075) / grooves], [0.036, 0.005, 0.0045], none, 0.0015);
  bolt.rod(STEEL, [0.038, 0.13, 0.16], 0.007, 0.05, [0, 0, Math.PI / 2]);
  bolt.turn(ORANGE, [[0, -0.014], [0.011, -0.012, 0.004], [0.013, 0.006, 0.005], [0.009, 0.016, 0.005], [0, 0.017]], [0.06, 0.13, 0.16], [0, 0, -Math.PI / 2]);
  // The barrel, inside a shroud full of cooling holes.
  lengthwise(c, DARK, 0, 0.075, [[0, 0.285], [0.046, 0.285, 0.004], [0.046, 0.31, 0.006], [0.038, 0.316, 0.004], [0.038, 0.455, 0.008], [0.026, 0.468, 0.004], [0, 0.468]]);
  const holes = c.fine ? 8 : 5;
  for (let i = 0; i < holes; i++) {
    const a = (i / holes) * Math.PI * 2;
    for (const z of c.fine ? [0.34, 0.37, 0.4, 0.43] : [0.35, 0.41]) {
      c.rod(HOLE, [Math.sin(a) * 0.0365, 0.075 + Math.cos(a) * 0.0365, z + (i % 2) * 0.012], c.fine ? 0.0085 : 0.013, 0.005, [0, 0, -a], 0.001, 8);
    }
  }
  barrel(c, STEEL, 0.075, 0.021, 0.46, 0.56);
  lengthwise(c, ORANGE, 0, 0.075, [[0.021, 0.535], [0.029, 0.536, 0.004], [0.029, 0.578, 0.005], [0.015, 0.58, 0.003], [0.014, 0.56]]);
  if (c.fine) for (let i = 0; i < 6; i++) c.box(DARK, [Math.sin(i * 1.047) * 0.0285, 0.075 + Math.cos(i * 1.047) * 0.0285, 0.557], [0.004, 0.004, 0.022], none, 0.0012);
  pistolGrip(c, RUBBER, 0.012, 0.01, 0.155, 0.05);
  trigger(c, 0.002, 0.036, 0.08);
  // The magazine, leaning forward, with a window of brass rounds down each side.
  const mag = piece('mag');
  const lean: Vec = [-0.18, 0, 0];
  mag.box(DARK, [0, -0.092, 0.171], [0.042, 0.19, 0.068], lean, 0.008);
  mag.box(ORANGE, [0, -0.193, 0.189], [0.054, 0.024, 0.082], lean, 0.008);
  for (const side of [-1, 1]) {
    mag.box(HOLE, [side * 0.0198, -0.095, 0.171], [0.005, 0.13, 0.018], lean, 0.002);
    const rounds = mag.fine ? 9 : 4;
    for (let i = 0; i < rounds; i++) {
      const y = -0.04 - (i / (rounds - 1)) * 0.11;
      mag.ball(BRASS, [side * 0.019, y, 0.171 + (y + 0.092) * -0.18], [0.0055, 0.0055, 0.009]);
    }
    if (mag.fine) for (const z of [-0.022, 0.022]) mag.box(DEEP, [side * 0.0208, -0.1, 0.172 + z], [0.004, 0.15, 0.007], lean, 0.0018);
  }
  // A swelling foregrip.
  c.turn(ORANGE, [[0, -0.13], [0.026, -0.13, 0.01], [0.031, -0.112, 0.012], [0.0235, -0.092, 0.014], [0.029, -0.07, 0.014], [0.0235, -0.048, 0.014], [0.029, -0.024, 0.014], [0.025, 0.018], [0, 0.018]], [0, 0, 0.319], [0.12, 0, 0]);
  // Sights: a post in a ring at the front, and a notch at the back.
  c.box(DARK, [0, 0.142, 0.27], [0.03, 0.014, 0.03], none, 0.004);
  c.ring(STEEL, [0, 0.171, 0.27], 0.0165, 0.0035, [Math.PI / 2, 0, 0]);
  c.box(ORANGE, [0, 0.163, 0.27], [0.004, 0.022, 0.005], none, 0.001);
  c.box(DARK, [0, 0.152, -0.05], [0.036, 0.014, 0.03], none, 0.004);
  for (const side of [-1, 1]) c.box(STEEL, [side * 0.0125, 0.17, -0.05], [0.01, 0.028, 0.016], none, 0.003);
  // The stock: two steel rods, folded in, with a pad across the end.
  for (const side of [-1, 1]) c.rod(STEEL, [side * 0.026, 0.07, -0.128], 0.0085, 0.08, along);
  c.box(DARK, [0, 0.07, -0.113], [0.072, 0.05, 0.02], none, 0.006);
  buttPad(c, RUBBER, 0.068, -0.17, 0.085, 0.06);
}

function shotgun(piece: Piece): void {
  const c = piece('still');
  const wood = of('wood', 0x9a5d33, 0.48);
  const grain = of('wood', 0x7d4826, 0.55);
  barrel(c, STEEL, 0.09, 0.032, 0.1, 0.76);
  lengthwise(c, WORN, 0, 0.09, [[0.032, 0.7], [0.037, 0.701, 0.003], [0.037, 0.742, 0.005], [0.03, 0.745]]);
  // The tube the shells wait in, and the band that ties it to the barrel.
  lengthwise(c, DARK, 0, 0.03, [[0, 0.1], [0.027, 0.1], [0.027, 0.59, 0.004], [0.031, 0.592, 0.003], [0.031, 0.625, 0.008], [0.012, 0.634, 0.004], [0, 0.634]]);
  if (c.fine) for (let i = 0; i < 12; i++) c.rod(DEEP, [Math.sin(i * 0.5236) * 0.0312, 0.03 + Math.cos(i * 0.5236) * 0.0312, 0.608], 0.0028, 0.022, along, 0.0008, 6);
  for (const [y, r] of [[0.09, 0.038], [0.03, 0.034]] as const) lengthwise(c, DARK, 0, y, [[r - 0.007, 0.53], [r, 0.531, 0.003], [r, 0.555, 0.003], [r - 0.007, 0.556]]);
  c.box(DARK, [0, 0.06, 0.543], [0.02, 0.03, 0.022], none, 0.005);
  // A raised rib along the top, with a bead to aim by.
  c.box(DARK, [0, 0.132, 0.42], [0.014, 0.006, 0.62], none, 0.002);
  const posts = c.fine ? 11 : 5;
  for (let i = 0; i < posts; i++) c.box(DARK, [0, 0.125, 0.14 + (i / (posts - 1)) * 0.56], [0.008, 0.014, 0.012], none, 0.002);
  c.rod(WORN, [0, 0.137, 0.72], 0.004, 0.008);
  c.ball(ORANGE, [0, 0.145, 0.72], [0.009, 0.009, 0.009]);
  // The body: a milled block with a port, a gate underneath, and pins through it.
  c.plate(DARK, [[-0.095, 0.02], [-0.085, 0.09], [-0.05, 0.118], [0.12, 0.118], [0.145, 0.1], [0.145, 0.0], [0.11, -0.014], [-0.055, -0.014]], 0.084, none, none, 0.016, 0.008);
  c.box(HOLE, [-0.0415, 0.078, 0.065], [0.004, 0.034, 0.09], none, 0.0018);
  c.box(STEEL, [-0.041, 0.078, 0.058], [0.004, 0.026, 0.07], none, 0.0018);
  c.box(DEEP, [0, -0.013, 0.075], [0.044, 0.006, 0.1], none, 0.002);
  for (const side of [-1, 1]) for (const [y, z] of [[0.02, -0.06], [0.015, 0.0], [0.03, 0.12]] as const) screw(c, side * 0.0425, y, z, 0.0085);
  if (c.fine) {
    // A swirl engraved on its side.
    c.sweep(WORN, [[0.042, 0.05, -0.05], [0.0425, 0.085, -0.02], [0.0425, 0.06, 0.02], [0.0425, 0.045, 0.005], [0.0425, 0.06, -0.01]], 0.0024, { steps: 5, sides: 5 });
    c.sweep(WORN, [[0.0425, 0.06, 0.02], [0.0425, 0.085, 0.05], [0.0425, 0.05, 0.085], [0.0425, 0.04, 0.065]], 0.0024, { steps: 5, sides: 5 });
  }
  trigger(c, -0.008, -0.045, 0.085, STEEL);
  // The stock: one curved piece of wood from the wrist of the grip to a rubber pad.
  c.plate(wood, [[-0.07, 0.088], [-0.075, -0.012], [-0.075, -0.075], [-0.11, -0.082], [-0.15, -0.045], [-0.25, -0.082], [-0.4, -0.132], [-0.405, 0.032], [-0.28, 0.046], [-0.16, 0.05]], 0.066, none, none, 0.025, 0.018);
  for (const side of [-1, 1]) {
    if (c.fine) for (const [y, z, l] of [[0.01, -0.28, 0.17], [-0.02, -0.3, 0.14], [-0.05, -0.32, 0.12], [0.03, -0.25, 0.14]] as const) c.sweep(grain, [[side * 0.0325, y, z - l / 2], [side * 0.033, y + 0.006, z], [side * 0.0325, y - 0.002, z + l / 2]], 0.0017, { steps: 4, sides: 4 });
    // Checkered where the hand goes.
    const rows = c.fine ? 6 : 0;
    for (let i = 0; i < rows; i++) for (const turn of [0.7, -0.7]) c.box(grain, [side * 0.0325, -0.022, -0.135 + i * 0.011], [0.004, 0.003, 0.05], [turn, 0, 0], 0.001);
  }
  buttPad(c, RUBBER, -0.05, -0.418, 0.17, 0.07, 0.04);
  c.ring(STEEL, [0, -0.128, -0.33], 0.014, 0.0035, [0, 0, Math.PI / 2]);
  // Spare shells in loops on its left side.
  for (let i = 0; i < 4; i++) {
    const z = -0.015 + i * 0.037;
    c.turn(of('plastic', 0xe0453a, 0.45), [[0, -0.02], [0.0135, -0.02, 0.002], [0.0135, 0.035, 0.005], [0, 0.036]], [0.056, 0.05, z], none);
    c.turn(BRASS, [[0, -0.034], [0.0155, -0.034, 0.002], [0.0155, -0.03, 0.001], [0.014, -0.029], [0.014, -0.014], [0, -0.014]], [0.056, 0.05, z], none);
  }
  c.box(SOFT, [0.05, 0.058, 0.04], [0.02, 0.014, 0.16], none, 0.004);
  // The pump: turned wood with deep ridges.
  const pump = piece('pump');
  const ridges = pump.fine ? 8 : 5;
  lengthwise(pump, wood, 0, 0.034, [[0, 0.205], [0.036, 0.205, 0.01], [0.045, 0.222, 0.012], [0.045, 0.418, 0.012], [0.036, 0.435, 0.01], [0, 0.435]]);
  for (let i = 0; i < ridges; i++) {
    const z = 0.238 + (i / (ridges - 1)) * 0.164;
    lengthwise(pump, of('wood', 0x6e3f20, 0.55), 0, 0.034, [[0.04, z - 0.009], [0.049, z - 0.005, 0.004], [0.049, z + 0.005, 0.004], [0.04, z + 0.009]]);
  }
  const shell = piece('shell');
  lengthwise(shell, of('plastic', 0xe0453a, 0.45), 0, 0, [[0, -0.022], [0.029, -0.022], [0.029, 0.06, 0.005], [0.02, 0.066, 0.004], [0, 0.06]]);
  if (shell.fine) for (let i = 0; i < 12; i++) shell.box(of('plastic', 0xc0332b, 0.5), [Math.sin(i * 0.5236) * 0.029, Math.cos(i * 0.5236) * 0.029, 0.02], [0.003, 0.003, 0.07], [0, 0, 0], 0.001);
  lengthwise(shell, BRASS, 0, 0, [[0, -0.05], [0.007, -0.05], [0.008, -0.048], [0.034, -0.05, 0.002], [0.034, -0.044, 0.002], [0.031, -0.042], [0.031, -0.016, 0.002], [0, -0.016]]);
}

function sniper(piece: Piece): void {
  const c = piece('still');
  const green = of('paint', 0x4a6b47, 0.6, 0.15);
  const pale = of('paint', 0x5f845b, 0.62, 0.1);
  // The stock: one long shaped piece, with a hole for the thumb and a rest for the cheek.
  c.plate(green, [[0.4, 0.075], [0.41, 0.022], [0.36, -0.014], [0.17, -0.026], [0.05, -0.02], [-0.06, 0.0], [-0.11, 0.0], [-0.11, 0.08]], 0.078, none, none, 0.02, 0.012);
  c.plate(green, [[-0.09, 0.08], [-0.09, 0.022], [-0.17, 0.018], [-0.3, 0.0], [-0.33, -0.088], [-0.47, -0.092], [-0.47, 0.07], [-0.2, 0.074]], 0.062, none, none, 0.022, 0.014);
  c.sweep(green, [[0, -0.12, -0.075], [0, -0.115, -0.16], [0, -0.075, -0.26], [0, -0.04, -0.33]], (t) => 0.017 + t * 0.006, { steps: 6 });
  c.plate(pale, [[-0.2, 0.06], [-0.19, 0.088], [-0.22, 0.102], [-0.38, 0.102], [-0.4, 0.088], [-0.39, 0.06]], 0.05, none, none, 0.014, 0.012);
  buttPad(c, ORANGE, -0.01, -0.485, 0.168, 0.066);
  pistolGrip(c, RUBBER, 0.005, -0.03, 0.14, 0.05, 0.3);
  trigger(c, -0.012, 0.012, 0.085, STEEL);
  for (const side of [-1, 1]) {
    const slots = c.fine ? 5 : 3;
    for (let i = 0; i < slots; i++) c.box(HOLE, [side * 0.0375, 0.045, 0.23 + (i * 0.17) / slots], [0.005, 0.014, 0.022], none, 0.0022);
    for (const [y, z] of [[0.04, 0.17], [0.03, -0.06], [0.03, -0.42], [-0.05, -0.42]] as const) screw(c, side * (z < -0.1 ? 0.0315 : 0.0395), y, z, 0.008);
  }
  // The action, with a hole the bolt slides in and the port beside it.
  lengthwise(c, DARK, 0, 0.07, [[0, -0.12], [0.03, -0.12, 0.006], [0.032, 0.28, 0.006], [0.026, 0.3, 0.006], [0, 0.3]]);
  c.box(HOLE, [0.026, 0.084, 0.05], [0.016, 0.022, 0.11], none, 0.004);
  c.box(DARK, [0, -0.045, 0.13], [0.046, 0.06, 0.085], [-0.06, 0, 0], 0.008);
  c.box(DEEP, [0, -0.077, 0.132], [0.052, 0.012, 0.092], [-0.06, 0, 0], 0.004);
  // The barrel, thinner toward the end, with grooves down it and a chunky muzzle brake.
  lengthwise(c, STEEL, 0, 0.06, [[0, 0.28], [0.027, 0.28, 0.006], [0.024, 0.4, 0.03], [0.018, 0.93], [0, 0.93]]);
  const flutes = c.fine ? 8 : 4;
  for (let i = 0; i < flutes; i++) {
    const a = (i / flutes) * Math.PI * 2;
    c.sweep(WORN, [[Math.sin(a) * 0.0225, 0.06 + Math.cos(a) * 0.0225, 0.44], [Math.sin(a) * 0.0195, 0.06 + Math.cos(a) * 0.0195, 0.74]], 0.003, { steps: 2, sides: 4 });
  }
  barrel(c, DARK, 0.06, 0.027, 0.915, 1.015);
  for (const side of [-1, 1]) for (const z of c.fine ? [0.94, 0.962, 0.984] : [0.95, 0.98]) c.box(HOLE, [side * 0.0245, 0.06, z], [0.008, 0.026, 0.011], none, 0.003);
  // The scope: glass at both ends, and dials to turn.
  lengthwise(c, DARK, 0, 0.17, [
    [0.02, -0.075], [0.036, -0.084, 0.005], [0.043, -0.08, 0.005], [0.043, -0.03, 0.01], [0.027, -0.005, 0.015], [0.027, 0.2, 0.015], [0.05, 0.24, 0.015], [0.05, 0.3, 0.005], [0.043, 0.302, 0.003], [0.041, 0.285], [0, 0.285],
  ]);
  c.ball(of('glass', 0x6fd3ff, 0.04, 0.3, 0.6), [0, 0.17, 0.283], [0.041, 0.041, 0.011]);
  c.ball(of('glass', 0x2f6f9a, 0.04, 0.3, 0.3), [0, 0.17, -0.076], [0.033, 0.033, 0.009]);
  for (const z of [-0.055, 0.255]) lengthwise(c, SOFT, 0, 0.17, [[z < 0 ? 0.04 : 0.047, z - 0.014], [z < 0 ? 0.0465 : 0.0535, z - 0.012, 0.003], [z < 0 ? 0.0465 : 0.0535, z + 0.012, 0.003], [z < 0 ? 0.04 : 0.047, z + 0.014]]);
  for (const [at, turn] of [[[0, 0.2, 0.09], none], [[0.03, 0.17, 0.09], [0, 0, -Math.PI / 2]]] as const) {
    c.turn(DARK, [[0, -0.004], [0.02, -0.004], [0.02, 0.008, 0.002], [0.016, 0.01], [0.0165, 0.028, 0.003], [0, 0.029]], at as unknown as Vec, turn as unknown as Vec);
    if (c.fine) for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const [x, z] = [Math.sin(a) * 0.0166, Math.cos(a) * 0.0166];
      c.box(STEEL, turn === none ? [x, at[1] + 0.019, at[2] + z] : [at[0] + 0.019, at[1] + x, at[2] + z], turn === none ? [0.002, 0.013, 0.002] : [0.013, 0.002, 0.002], none, 0.0007);
    }
  }
  for (const z of [0.02, 0.165]) {
    lengthwise(c, STEEL, 0, 0.17, [[0.026, z - 0.014], [0.0335, z - 0.013, 0.003], [0.0335, z + 0.013, 0.003], [0.026, z + 0.014]]);
    c.box(STEEL, [0, 0.122, z], [0.03, 0.05, 0.026], none, 0.006);
    for (const side of [-1, 1]) screw(c, side * 0.0345, 0.17, z, 0.006, BRASS);
  }
  rail(c, DARK, 0.106, -0.03, 0.25, 0.034);
  // A little stand, folded up under the front.
  c.box(DARK, [0, -0.002, 0.43], [0.07, 0.026, 0.034], none, 0.007);
  for (const side of [-1, 1]) {
    c.sweep(DARK, [[side * 0.03, -0.002, 0.44], [side * 0.031, 0.006, 0.55], [side * 0.032, 0.018, 0.655]], 0.0085, { steps: 3 });
    c.rod(RUBBER, [side * 0.032, 0.019, 0.665], 0.0125, 0.03, along);
    if (c.fine) for (let i = 0; i < 4; i++) c.ring(STEEL, [side * 0.031, 0.0065 + i * 0.0022, 0.56 + i * 0.014], 0.009, 0.0022, along);
  }
  for (const z of [-0.36, 0.33]) c.ring(STEEL, [0, z < 0 ? -0.098 : -0.03, z], 0.014, 0.0035, [0, 0, Math.PI / 2]);
  // The bolt's handle turns up and pulls back, and big brass rounds go in beside it.
  const bolt = piece('bolt');
  lengthwise(bolt, STEEL, 0, 0, [[0, -0.12], [0.012, -0.12, 0.004], [0.017, -0.105, 0.004], [0.017, 0.0], [0, 0]]);
  bolt.sweep(STEEL, [[0.01, 0, 0], [0.05, 0.002, 0], [0.076, -0.004, -0.004], [0.1, -0.018, -0.012]], (t) => 0.0125 - t * 0.0035, { steps: 5 });
  bolt.ball(STEEL, [0.107, -0.022, -0.014], [0.019, 0.019, 0.019]);
  if (bolt.fine) for (let i = 0; i < 3; i++) bolt.ring(WORN, [0.107, -0.022, -0.014], 0.0188 - i * i * 0.0012, 0.0016, [0, 0, 0.5 + i * 0.35]);
  const bullet = piece('bullet');
  lengthwise(bullet, BRASS, 0, 0, [[0, -0.05], [0.018, -0.05, 0.002], [0.018, -0.045], [0.015, -0.043], [0.018, -0.038], [0.018, 0.026, 0.01], [0.0125, 0.042, 0.006], [0.0125, 0.05], [0, 0.05]]);
  lengthwise(bullet, of('metal', 0xb8703a, 0.35, 0.5), 0, 0, [[0.012, 0.048], [0.0125, 0.062, 0.012], [0.008, 0.085, 0.014], [0, 0.1]]);
}

function rpg(piece: Piece): void {
  const c = piece('still');
  const tube = of('paint', 0x5d6b3a, 0.6, 0.1);
  const lightTube = of('paint', 0x74844b, 0.62, 0.1);
  // The tube, open at both ends, with a wide bell at the back for the blast.
  lengthwise(c, tube, 0, 0.12, [[0.056, -0.42], [0.076, -0.42, 0.01], [0.076, 0.615, 0.006], [0.084, 0.62, 0.004], [0.084, 0.645, 0.006], [0.062, 0.646, 0.004], [0.06, 0.5]]);
  lengthwise(c, tube, 0, 0.12, [[0.05, -0.36], [0.062, -0.47], [0.1, -0.556, 0.004], [0.112, -0.56, 0.004], [0.108, -0.54, 0.01], [0.078, -0.46, 0.03], [0.074, -0.4]]);
  lengthwise(c, HOLE, 0, 0.12, [[0, -0.45], [0.066, -0.45]]);
  lengthwise(c, HOLE, 0, 0.12, [[0.059, 0.6], [0, 0.6]]);
  for (const z of [-0.3, 0.1, 0.5]) {
    lengthwise(c, DARK, 0, 0.12, [[0.074, z - 0.022], [0.084, z - 0.02, 0.004], [0.084, z + 0.02, 0.004], [0.074, z + 0.022]]);
    for (const side of [-1, 1]) screw(c, side * 0.0845, 0.12, z, 0.008);
    c.box(DARK, [0, 0.04, z], [0.026, 0.02, 0.03], none, 0.005);
  }
  // Raised ribs along the tube, and a rest for the shoulder.
  const ribs = c.fine ? 10 : 5;
  for (let i = 0; i < ribs; i++) {
    const a = ((i + 0.5) / ribs) * Math.PI * 2;
    c.box(lightTube, [Math.sin(a) * 0.076, 0.12 + Math.cos(a) * 0.076, 0.3], [0.008, 0.008, 0.3], [0, 0, -a], 0.003);
  }
  c.box(SOFT, [0, 0.043, -0.14], [0.085, 0.024, 0.19], none, 0.011);
  if (c.fine) for (let i = 0; i < 7; i++) c.box(RUBBER, [0, 0.032, -0.21 + i * 0.023], [0.07, 0.008, 0.009], none, 0.003);
  pistolGrip(c, RUBBER, 0.028, 0.03, 0.155, 0.05, 0.2);
  trigger(c, 0.032, 0.062, 0.085);
  c.turn(RUBBER, [[0, -0.105], [0.024, -0.105, 0.01], [0.03, -0.086, 0.012], [0.0235, -0.066, 0.014], [0.029, -0.044, 0.014], [0.0235, -0.022, 0.014], [0.029, 0.002, 0.014], [0.027, 0.04], [0, 0.04]], [0, 0, 0.32]);
  // The sight: a box with a glowing red lens, and an iron one folded up behind it.
  c.box(DARK, [0.094, 0.206, 0.18], [0.044, 0.09, 0.13], none, 0.01);
  c.box(DARK, [0.075, 0.18, 0.18], [0.03, 0.03, 0.05], none, 0.006);
  lengthwise(c, DEEP, 0.094, 0.218, [[0.012, 0.23], [0.021, 0.24, 0.003], [0.021, 0.258, 0.004], [0.015, 0.259], [0.014, 0.25]]);
  c.ball(of('glass', 0xff4d4d, 0.1, 0, 1), [0.094, 0.218, 0.25], [0.0145, 0.0145, 0.005]);
  c.ball(of('glass', 0x7de0ff, 0.08, 0.2, 0.3), [0.094, 0.218, 0.115], [0.013, 0.013, 0.004]);
  c.rod(ORANGE, [0.094, 0.254, 0.17], 0.009, 0.014);
  if (c.fine) for (let i = 0; i < 4; i++) c.box(DEEP, [0.1165, 0.19 + i * 0.012, 0.17], [0.004, 0.005, 0.07], none, 0.0015);
  c.plate(DARK, [[0.4, 0.19], [0.4, 0.236], [0.41, 0.24], [0.424, 0.236], [0.436, 0.19]], 0.012, none, none, 0.004, 0.003);
  c.ring(STEEL, [0, 0.25, 0.412], 0.014, 0.0032, [Math.PI / 2, 0, 0]);
  // A strap hanging loose underneath.
  c.sweep(of('webbing', 0x3c4327, 0.9), [[-0.05, 0.05, -0.31], [-0.075, -0.05, -0.2], [-0.078, -0.085, -0.03], [-0.07, -0.05, 0.12], [-0.05, 0.045, 0.24]], 0.014, { flat: 0.25, up: [1, 0, 0], steps: 6 });
  // The rocket's nose sticks out of the front, until it's fired.
  const rocket = piece('rocket');
  rocketBody(rocket, 0.12);
}

/** The RPG's rocket, from its tail in the tube to its tip, along z at height `y`. */
function rocketBody(c: Clay, y: number): void {
  const red = of('paint', 0xd94a3a, 0.4);
  lengthwise(c, DARK, 0, y, [[0, 0.44], [0.04, 0.44, 0.006], [0.04, 0.62, 0.004], [0.05, 0.655, 0.01], [0.05, 0.745, 0.01], [0, 0.745]]);
  lengthwise(c, red, 0, y, [[0.045, 0.735], [0.075, 0.745, 0.012], [0.098, 0.785, 0.022], [0.088, 0.84, 0.03], [0.045, 0.915, 0.03], [0.022, 0.94, 0.006], [0, 0.94]]);
  lengthwise(c, of('plastic', 0xffd23f, 0.4), 0, y, [[0.09, 0.772], [0.0975, 0.778, 0.004], [0.1, 0.796, 0.004], [0.092, 0.804]]);
  lengthwise(c, STEEL, 0, y, [[0.02, 0.932], [0.024, 0.936, 0.004], [0.02, 0.952, 0.005], [0.012, 0.968, 0.006], [0, 0.97]]);
  if (c.fine) for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    c.box(WORN, [Math.sin(a) * 0.05, y + Math.cos(a) * 0.05, 0.7], [0.012, 0.005, 0.05], [0, 0, -a], 0.0018);
  }
}

function bubble(piece: Piece): void {
  const c = piece('still');
  const teal = of('plastic', 0x2cc4c9, 0.3);
  const deepTeal = of('plastic', 0x1c9aa2, 0.4);
  const pink = of('plastic', 0xff7ac0, 0.32);
  const lemon = of('plastic', 0xffe14d, 0.36);
  // A round, squashy body of two halves, with a seam between them and lemon bands.
  lengthwise(c, teal, 0, 0.03, [[0, -0.115], [0.04, -0.112, 0.03], [0.079, -0.07, 0.05], [0.086, 0.04, 0.06], [0.086, 0.17, 0.06], [0.074, 0.27, 0.05], [0.036, 0.315, 0.03], [0, 0.316]]);
  c.ring(deepTeal, [0, 0.03, 0.1], 0.0855, 0.0035, [0, 0, Math.PI / 2], [1, 1, 1]);
  for (const z of [0.02, 0.18]) lengthwise(c, lemon, 0, 0.03, [[0.082, z - 0.014], [0.093, z - 0.01, 0.006], [0.093, z + 0.01, 0.006], [0.082, z + 0.014]]);
  // The fan that blows, behind a grille on each side.
  for (const side of [-1, 1]) {
    const out = (paint: Coat, profile: readonly Turning[], sides?: number) => c.turn(paint, profile, [side * 0.07, 0.035, 0.1], [0, 0, -side * Math.PI / 2], sides);
    out(pink, [[0.036, 0], [0.046, 0.004, 0.003], [0.046, 0.021, 0.006], [0.036, 0.022, 0.004], [0.034, 0.012]]);
    out(of('plastic', 0x14585e, 0.6), [[0.037, 0.013], [0, 0.013]]);
    const blades = c.fine ? 6 : 4;
    for (let i = 0; i < blades; i++) {
      const a = (i / blades) * Math.PI * 2;
      c.box(lemon, [side * 0.086, 0.035 + Math.cos(a) * 0.019, 0.1 + Math.sin(a) * 0.019], [0.003, 0.03, 0.013], [a, side * 0.5, 0], 0.0014);
    }
    c.ball(pink, [side * 0.088, 0.035, 0.1], [0.007, 0.009, 0.009]);
  }
  lengthwise(c, teal, 0, 0.05, [[0.03, 0.28], [0.036, 0.29, 0.006], [0.034, 0.46], [0, 0.46]]);
  for (const z of c.fine ? [0.33, 0.36, 0.39, 0.42] : [0.34, 0.4]) lengthwise(c, deepTeal, 0, 0.05, [[0.033, z - 0.006], [0.0385, z - 0.002, 0.003], [0.0385, z + 0.002, 0.003], [0.033, z + 0.006]]);
  lengthwise(c, pink, 0, 0.05, [[0.03, 0.435], [0.04, 0.44, 0.005], [0.05, 0.475, 0.02], [0.077, 0.528, 0.008], [0.073, 0.535, 0.003], [0.04, 0.48, 0.02], [0, 0.47]]);
  // The wand: a ring of little ridges that hold the soap, on three stalks.
  c.ring(pink, [0, 0.05, 0.56], 0.095, 0.0135, along);
  const ridges = c.fine ? 26 : 12;
  for (let i = 0; i < ridges; i++) {
    const a = (i / ridges) * Math.PI * 2;
    c.box(pink, [Math.sin(a) * 0.095, 0.05 + Math.cos(a) * 0.095, 0.56], [c.fine ? 0.009 : 0.016, 0.034, 0.034], [0, 0, -a], 0.004);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const at = (r: number, z: number): Vec => [Math.sin(a) * r, 0.05 + Math.cos(a) * r, z];
    c.sweep(pink, [at(0.045, 0.485), at(0.082, 0.505), at(0.096, 0.55)], 0.007, { steps: 4 });
  }
  pistolGrip(c, RUBBER, -0.02, 0.012, 0.16, 0.052);
  trigger(c, -0.032, 0.046, 0.085, pink, deepTeal);
  c.turn(pink, [[0, -0.1], [0.024, -0.1, 0.01], [0.03, -0.082, 0.012], [0.024, -0.062, 0.014], [0.03, -0.04, 0.014], [0.026, -0.012, 0.01], [0.034, 0.02], [0, 0.02]], [0, 0, 0.3], [0.08, 0, 0]);
  // A star on its nose, and the socket the bottle plugs into.
  for (const side of [-1, 1]) {
    const star = Array.from({ length: 10 }, (_, i) => [Math.sin(i * 0.6283) * (i % 2 ? 0.01 : 0.022), Math.cos(i * 0.6283) * (i % 2 ? 0.01 : 0.022)] as const);
    c.plate(lemon, star, 0.008, [side * 0.076, 0.052, 0.225], [0, side * 0.22, -side * 0.3], 0.002, 0.002);
  }
  c.turn(lemon, [[0.052, 0.09], [0.05, 0.106, 0.006], [0.044, 0.128, 0.006], [0.032, 0.129, 0.003], [0.03, 0.11], [0, 0.11]], [0, 0, 0.02]);
  if (c.fine) for (let i = 0; i < 16; i++) c.box(lemon, [Math.sin(i * 0.3927) * 0.047, 0.116, 0.02 + Math.cos(i * 0.3927) * 0.047], [0.005, 0.02, 0.005], [0, i * 0.3927, 0], 0.0018);
  // The bottle: soap inside, and a pink cap for a base, now it's upside down.
  const bottle = piece('bottle');
  const soap = of('glass', 0x8fd8ff, 0.1, 0, 0.25);
  bottle.turn(lemon, [[0, -0.027], [0.024, -0.027, 0.004], [0.026, 0.018, 0.004], [0.036, 0.024, 0.004], [0.036, 0.036, 0.004], [0, 0.036]]);
  if (bottle.fine) for (const y of [-0.014, -0.004, 0.006]) bottle.ring(lemon, [0, y, 0], 0.026, 0.0028, [0.08, 0, 0]);
  bottle.turn(soap, [[0.02, 0.028], [0.034, 0.034, 0.012], [0.055, 0.066, 0.025], [0.055, 0.17, 0.018], [0.046, 0.188, 0.006], [0, 0.188]]);
  bottle.turn(of('plastic', 0xffffff, 0.45), [[0.054, 0.08], [0.0565, 0.081, 0.001], [0.0565, 0.142, 0.001], [0.054, 0.143]]);
  bottle.turn(pink, [[0, 0.178], [0.05, 0.178, 0.004], [0.052, 0.21, 0.008], [0.03, 0.216, 0.004], [0, 0.212]]);
  // Bubbles printed on its label, and a few rising in the soap.
  for (const [a, y, r] of [[0.2, 0.11, 0.013], [-0.4, 0.122, 0.008], [0.75, 0.098, 0.009], [3.3, 0.11, 0.013], [2.8, 0.122, 0.008], [3.9, 0.098, 0.009]] as const) {
    bottle.ball(teal, [Math.sin(a) * 0.0565, y, Math.cos(a) * 0.0565], [r, r, 0.002], [0, a, 0]);
  }
  if (bottle.fine) for (const [a, y, r] of [[1.5, 0.155, 0.007], [2.2, 0.16, 0.005], [4.6, 0.153, 0.006], [5.4, 0.16, 0.008], [0.6, 0.158, 0.005]] as const) bottle.ball(of('glass', 0xe6f8ff, 0.1, 0, 0.3), [Math.sin(a) * 0.054, y, Math.cos(a) * 0.054], [r, r, r]);
}

function flame(piece: Piece): void {
  const c = piece('still');
  const tank = of('paint', 0xff7a1a, 0.35, 0.3);
  // The tank: domed ends, warning stripes, and seams where it's welded.
  lengthwise(c, tank, 0, 0, [[0, -0.31], [0.05, -0.3, 0.04], [0.09, -0.24, 0.05], [0.09, 0.09, 0.03], [0.06, 0.125, 0.03], [0, 0.13]]);
  for (let i = 0; i < 4; i++) lengthwise(c, i % 2 ? of('paint', 0x111111, 0.6) : of('paint', 0xffd23f, 0.5), 0, 0, [[0.088, -0.197 + i * 0.07], [0.0935, -0.196 + i * 0.07, 0.002], [0.0935, -0.163 + i * 0.07, 0.002], [0.088, -0.162 + i * 0.07]]);
  for (const z of [-0.235, 0.085]) c.ring(WORN, [0, 0, z], 0.0895, 0.004, along);
  // A valve wheel and a dial at the back and on top.
  c.rod(BRASS, [0, 0, -0.325], 0.014, 0.05, along);
  c.ring(of('paint', 0xd8322e, 0.4), [0, 0, -0.345], 0.036, 0.007, along);
  for (let i = 0; i < 4; i++) c.box(of('paint', 0xd8322e, 0.4), [Math.sin(i * 1.5708) * 0.018, Math.cos(i * 1.5708) * 0.018, -0.345], [0.008, 0.034, 0.007], [0, 0, -i * 1.5708], 0.002);
  c.turn(WORN, [[0, 0.08], [0.01, 0.08], [0.01, 0.1, 0.002], [0.026, 0.104, 0.004], [0.026, 0.122, 0.004], [0.022, 0.123], [0.021, 0.119], [0, 0.119]], [0, 0, -0.03], [-0.25, 0, 0]);
  c.box(of('paint', 0xd8322e, 0.4), [0.004, 0.119, -0.058], [0.003, 0.002, 0.018], [-0.25, 0.5, 0], 0.0008);
  // The barrel, wrapped in rings that cool it, with a nozzle full of slots and a blue pilot light.
  lengthwise(c, STEEL, 0, 0.1, [[0, 0.07], [0.03, 0.07, 0.008], [0.03, 0.55], [0, 0.55]]);
  for (let i = 0; i < (c.fine ? 8 : 4); i++) lengthwise(c, DARK, 0, 0.1, [[0.028, 0.15 + i * (c.fine ? 0.028 : 0.056)], [0.042, 0.153 + i * (c.fine ? 0.028 : 0.056), 0.003], [0.042, 0.163 + i * (c.fine ? 0.028 : 0.056), 0.003], [0.028, 0.166 + i * (c.fine ? 0.028 : 0.056)]]);
  lengthwise(c, DARK, 0, 0.1, [[0.028, 0.51], [0.04, 0.515, 0.006], [0.052, 0.545, 0.01], [0.054, 0.625, 0.005], [0.042, 0.63, 0.004], [0.036, 0.59], [0, 0.59]]);
  const slots = c.fine ? 10 : 6;
  for (let i = 0; i < slots; i++) {
    const a = (i / slots) * Math.PI * 2;
    c.box(HOLE, [Math.sin(a) * 0.052, 0.1 + Math.cos(a) * 0.052, 0.585], [0.011, 0.006, 0.045], [0, 0, -a], 0.0025);
  }
  c.ball(of('glass', 0x4fd3ff, 0.2, 0, 1.4), [0, 0.1, 0.618], [0.02, 0.02, 0.026]);
  // The hose from the tank to the barrel.
  c.sweep(RUBBER, [[0, 0.06, 0.1], [0.045, 0.07, 0.14], [0.055, 0.1, 0.2], [0.02, 0.1, 0.25]], 0.014, { steps: 6 });
  if (c.fine) for (const [x, y, z] of [[0.03, 0.066, 0.12], [0.053, 0.086, 0.17], [0.045, 0.101, 0.225]] as const) c.ring(WORN, [x, y, z], 0.0145, 0.0035, [1.2, 0, 0.4]);
  pistolGrip(c, RUBBER, 0.002, 0.13, 0.145, 0.05, 0.12);
  trigger(c, 0.03, 0.17, 0.085, STEEL);
  c.turn(RUBBER, [[0, -0.085], [0.022, -0.085, 0.01], [0.028, -0.066, 0.012], [0.022, -0.046, 0.014], [0.028, -0.024, 0.014], [0.022, 0.0, 0.01], [0.026, 0.075], [0, 0.075]], [0, 0, 0.38]);
}

const DETAILED: Record<WeaponId, (piece: Piece) => void> = { mallet, smg, shotgun, sniper, rpg, bubble, flame };

// --- Putting them together ---

interface GunShape { name: string; shape: THREE.BufferGeometry; at: Vec }
const shapes = new Map<string, GunShape[]>();
/** A weapon's pieces in one version, made once and shared by everyone who holds one. */
function gunShapes(id: WeaponId, version: Detail): GunShape[] {
  const key = `${id}/${version}`;
  let made = shapes.get(key);
  if (!made) {
    const clays = new Map<string, Clay>();
    const piece: Piece = (name) => {
      if (!clays.has(name)) clays.set(name, new Clay(version));
      return clays.get(name)!;
    };
    if (version === 'simple') simpleGun(id, piece);
    else DETAILED[id](piece);
    made = [...clays].filter(([, clay]) => !clay.empty).map(([name, clay]) => ({ name, shape: clay.build().shape, at: HOLDS[id].parts[name] ?? none }));
    if (version === 'full') {
      const lighter = gunShapes(id, 'lighter');
      made = made.map((bit) => {
        const same = lighter.find((o) => o.name === bit.name);
        return same ? { ...bit, shape: withShadow(bit.shape, same.shape) } : bit;
      });
    }
    shapes.set(key, made);
  }
  return made;
}

/** Moves a weapon's loose bits: `part` finds one by name, in the version that's showing. */
function loosen(id: WeaponId, part: (name: string) => THREE.Object3D, pose: ReloadPose | null, loaded: boolean): void {
  /** Something that's only there while it's going in. */
  const feed = (name: string) => {
    const at = pose?.load;
    const o = part(name);
    o.visible = !!at;
    const from = HOLDS[id].parts[name]!;
    if (at) o.position.set(from[0] + at[0], from[1] + at[1], from[2] + at[2]);
  };
  const slide = pose?.slide ?? 0;
  if (id === 'smg') {
    // The bolt on top slides back, and the magazine comes out.
    part('bolt').position.z = -0.1 * slide;
    part('mag').visible = !pose || !!pose.load;
    part('mag').position.set(...(pose?.load ?? none));
  } else if (id === 'shotgun') {
    part('pump').position.z = -0.12 * slide;
    feed('shell');
  } else if (id === 'sniper') {
    part('bolt').position.z = -0.02 - 0.12 * slide;
    part('bolt').rotation.z = 0.9 * (pose?.lift ?? 0);
    feed('bullet');
  } else if (id === 'rpg') {
    part('rocket').visible = pose ? !!pose.load : loaded;
    part('rocket').position.set(...(pose?.load ?? none));
  } else if (id === 'bubble') {
    const at = pose ? pose.load : none;
    const from = HOLDS.bubble.parts.bottle!;
    part('bottle').visible = !!at;
    if (at) part('bottle').position.set(from[0] + at[0], from[1] + at[1], from[2] + at[2]);
  }
}

/** A weapon held at its grip, pointing along +z. Real-ish metal with bright toy-colored bits. */
export function createGun(id: WeaponId, version: Detail = 'full'): GunModel {
  const group = new THREE.Group();
  const versions = new Map<Detail, THREE.Group>();
  let now: THREE.Group | null = null;
  let strike = 0;
  let last: [ReloadPose | null, boolean] = [null, true];
  const part = (name: string) => now!.getObjectByName(name)!;
  const swing = id !== 'mallet' ? undefined : (to: number) => {
    strike = to;
    const { tip, lean } = malletTilt(to);
    part('turn').rotation.set(tip, 0, lean);
  };
  const load = id === 'mallet' || id === 'flame' ? undefined : (pose: ReloadPose | null, loaded: boolean) => {
    last = [pose, loaded];
    loosen(id, part, pose, loaded);
  };
  const detail = (to: Detail) => {
    let next = versions.get(to);
    if (next && next === now) return;
    if (!next) {
      next = new THREE.Group();
      for (const { name, shape, at } of gunShapes(id, to)) {
        const mesh = lightShadow(new THREE.Mesh(shape, clayMaterial()));
        mesh.name = name;
        mesh.position.set(...at);
        if (name === 'bottle') mesh.scale.setScalar(BOTTLE);
        mesh.castShadow = true;
        next.add(mesh);
      }
      if (id === 'bubble') {
        // The shiny film of soap across the wand.
        const film = new THREE.Mesh(drum, soapFilm());
        film.position.set(0, 0.05, 0.56);
        film.rotation.set(...along);
        film.scale.set(0.09, 0.004, 0.09);
        next.add(film);
      }
      versions.set(to, next);
      group.add(next);
    }
    if (now) now.visible = false;
    now = next;
    now.visible = true;
    swing?.(strike);
    load?.(...last);
  };
  detail(version);
  return { group, muzzle: new THREE.Vector3(...HOLDS[id].muzzle), fore: new THREE.Vector3(...HOLDS[id].fore), swing, load, detail };
}

const rocketShapes = new Map<Detail, THREE.BufferGeometry>();
/** A rocket on its way, flying along +z with fire at its tail. */
export function createRocket(version: Detail = 'full'): THREE.Group {
  const group = new THREE.Group();
  let shape = rocketShapes.get(version);
  if (!shape) {
    const c = new Clay(version);
    if (version === 'simple') {
      c.add(new THREE.CylinderGeometry(0.08, 0.08, 0.7, 10).rotateX(Math.PI / 2), of('paint', 0x5d6b3a, 0.6));
      c.add(new THREE.ConeGeometry(0.09, 0.25, 10).rotateX(Math.PI / 2), of('paint', 0xd94a3a, 0.5), [0, 0, 0.47]);
    } else {
      const olive = of('paint', 0x5d6b3a, 0.55, 0.1);
      const red = of('paint', 0xd94a3a, 0.4);
      lengthwise(c, olive, 0, 0, [[0, -0.35], [0.055, -0.35, 0.008], [0.062, -0.3, 0.01], [0.08, -0.22, 0.03], [0.08, 0.34, 0.01], [0, 0.34]]);
      lengthwise(c, HOLE, 0, 0, [[0, -0.3515], [0.044, -0.3515]]);
      lengthwise(c, red, 0, 0, [[0.07, 0.335], [0.09, 0.345, 0.012], [0.092, 0.4, 0.03], [0.05, 0.53, 0.04], [0.02, 0.57, 0.006], [0, 0.57]]);
      lengthwise(c, STEEL, 0, 0, [[0.018, 0.565], [0.02, 0.57, 0.003], [0.012, 0.595, 0.006], [0, 0.6]]);
      for (const z of [-0.12, 0.3]) lengthwise(c, of('plastic', 0xffd23f, 0.4), 0, 0, [[0.078, z - 0.018], [0.0835, z - 0.016, 0.003], [0.0835, z + 0.016, 0.003], [0.078, z + 0.018]]);
      for (let i = 0; i < 4; i++) c.plate(red, [[-0.37, 0.05], [-0.4, 0.15], [-0.34, 0.155], [-0.2, 0.07], [-0.2, 0.05]], 0.012, none, [0, 0, (i + 0.5) * Math.PI / 2], 0.008, 0.004);
      if (c.fine) for (let i = 0; i < 8; i++) c.ball(WORN, [Math.sin(i * 0.785) * 0.08, Math.cos(i * 0.785) * 0.08, 0.24], [0.006, 0.006, 0.006]);
    }
    shape = c.build().shape;
    rocketShapes.set(version, shape);
  }
  const body = new THREE.Mesh(shape, clayMaterial());
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffc24f }));
  glow.position.z = -0.4;
  group.add(body, glow);
  return group;
}
