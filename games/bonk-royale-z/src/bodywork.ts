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
const GOLD = 0xe3b23c;
const PORCELAIN = 0xfafcff;
const WATER = 0x86dbff;
const YELLOW = 0xffd42e;

/** Every one of them comes in a few bright colors, by its place in the map's list. */
const PAINTS: Record<VehicleKind, readonly number[]> = {
  kart: [0xff4a4a, 0x2fb4ff, 0xffcf33, 0x74dd3a],
  cart: [0x5fe3c0, 0xff8fc7, 0xffe07a, 0x8fd0ff],
  car: [0xff6b4a, 0x1fb5ab, 0x9166ff, 0xffb02e],
  trike: [0xff3f5e, 0x3f8cff, 0xffa3d7, 0x35c46a],
  tub: [0xff9ecb, 0x4fc3f7, 0xb794ff, 0x5ad1a5],
  basket: [0xff5a36, 0x2f9bff, 0x62c93a, 0xffc21f],
};
export const paintOf = (kind: VehicleKind, id: number) => PAINTS[kind][id % PAINTS[kind].length]!;

/** Where the wheels go, front pair first (they steer): [x, z], how big they are, and how wide. */
export const WHEELS: Record<VehicleKind, readonly { x: number; z: number; radius: number; wide: number; front: boolean }[]> = {
  kart: wheels(0.68, 0.76, 0.27, 0.24, 0.66, -0.74, 0.32, 0.32),
  cart: wheels(0.66, 0.98, 0.3, 0.22, 0.66, -0.95, 0.3, 0.22),
  car: wheels(0.92, 1.36, 0.38, 0.28, 0.92, -1.34, 0.38, 0.28),
  // One big one in front, and two little ones behind.
  trike: [
    { x: 0, z: 0.58, radius: 0.36, wide: 0.1, front: true },
    { x: 0.46, z: -0.52, radius: 0.24, wide: 0.12, front: false }, { x: -0.46, z: -0.52, radius: 0.24, wide: 0.12, front: false },
  ],
  tub: wheels(0.56, 0.84, 0.23, 0.14, 0.56, -0.84, 0.23, 0.14),
  basket: wheels(0.48, 0.86, 0.21, 0.1, 0.52, -0.84, 0.21, 0.1),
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
  } else if (kind === 'trike') {
    // A bent frame, the fork, and handlebars with streamers and a bell.
    add('box', 'paint', [0, 0.55, 0.02], [0.11, 0.11, 0.98], [-0.42, 0, 0]);
    both('drum', SILVER, [0.09, 0.6, 0.52], [0.026, 0.56, 0.026], [-0.25, 0, 0]);
    add('drum', SILVER, [0, 0.93, 0.44], [0.032, 0.24, 0.032], [-0.25, 0, 0]);
    add('drum', SILVER, [0, 1.03, 0.4], [0.026, 0.76, 0.026], across);
    both('drum', RED, [0.37, 1.03, 0.4], [0.042, 0.16, 0.042], across);
    for (const [dy, dz, color] of [[-0.05, -0.05, YELLOW], [-0.1, 0, 0xff8fc7], [-0.07, 0.05, 0x8fd0ff]] as const) both('box', color, [0.47, 1.0 + dy, 0.4 + dz], [0.03, 0.2, 0.025], [dz * 6, 0, 0.35]);
    add('ball', SILVER, [0.17, 1.09, 0.42], [0.055, 0.05, 0.055]);
    // Over the big wheel: a mudguard, pedals, and a wicker basket with a flower on it.
    add('ball', 'paint', [0, 0.73, 0.56], [0.09, 0.05, 0.27], [0.12, 0, 0]);
    both('box', DARK, [0.17, 0.36, 0.58], [0.15, 0.04, 0.09]);
    add('box', 0xc99a5b, [0, 0.95, 0.68], [0.42, 0.22, 0.24]);
    add('box', 0xa87a40, [0, 1.06, 0.68], [0.46, 0.04, 0.28]);
    for (let i = 0; i < 5; i++) add('ball', 0xffffff, [Math.sin(i * 1.257) * 0.055, 0.96 + Math.cos(i * 1.257) * 0.055, 0.805], [0.036, 0.036, 0.015]);
    add('ball', YELLOW, [0, 0.96, 0.815], [0.03, 0.03, 0.015]);
    // The saddle, the back axle and the step to stand on.
    add('drum', SILVER, [0, 0.43, -0.3], [0.03, 0.16, 0.03]);
    add('ball', BLACK, [0, 0.5, -0.32], [0.23, 0.07, 0.24]);
    add('drum', SILVER, [0, 0.24, -0.52], [0.03, 0.84, 0.03], across);
    add('box', 'paint', [0, 0.35, -0.55], [0.6, 0.05, 0.32]);
    both('ball', 'paint', [0.46, 0.49, -0.52], [0.09, 0.04, 0.2]);
    add('ball', TAIL, [0, 0.39, -0.72], [0.07, 0.05, 0.03]);
  } else if (kind === 'tub') {
    // Porcelain inside and painted outside, with a fat rolled rim. It's full, with foam on top.
    add('box', PORCELAIN, [0, 0.4, 0], [1.16, 0.08, 2.4]);
    both('box', PORCELAIN, [0.63, 0.68, 0], [0.08, 0.56, 2.44], [0, 0, -0.14]);
    both('box', 'paint', [0.69, 0.66, 0], [0.08, 0.5, 2.36], [0, 0, -0.14]);
    for (const [z, lean] of [[1.25, 0.16], [-1.25, -0.16]] as const) {
      add('box', PORCELAIN, [0, 0.68, z], [1.24, 0.56, 0.08], [lean, 0, 0]);
      add('box', 'paint', [0, 0.66, z * 1.045], [1.2, 0.5, 0.08], [lean, 0, 0]);
      add('drum', PORCELAIN, [0, 0.96, z * 1.035], [0.075, 1.38, 0.075], across);
      both('ball', PORCELAIN, [0.7, 0.96, z * 1.03], [0.09, 0.08, 0.09]);
      both('drum', GOLD, [0.52, 0.34, z * 0.67], [0.075, 0.16, 0.075]);
      both('ball', GOLD, [0.55, 0.42, z * 0.7], [0.13, 0.08, 0.13]);
    }
    both('drum', PORCELAIN, [0.72, 0.96, 0], [0.075, 2.56, 0.075], lengthwise);
    add('box', WATER, [0, 0.66, 0], [1.2, 0.04, 2.36]);
    for (const [x, z, size] of [[0.42, 0.95, 0.16], [-0.44, 0.75, 0.18], [0.47, 0.1, 0.15], [-0.46, -0.1, 0.17], [0.42, -0.95, 0.18], [-0.4, -1.0, 0.14], [0.1, 1.02, 0.12], [-0.1, -0.12, 0.12]] as const) {
      add('ball', 0xffffff, [x, 0.69, z], [size, size * 0.65, size]);
    }
    // Taps in front, steered with a big brass wheel, and a shower over the back.
    add('drum', GOLD, [0, 1.1, 1.24], [0.04, 0.3, 0.04]);
    add('drum', GOLD, [0, 1.23, 1.13], [0.045, 0.26, 0.045], [Math.PI / 2 - 0.2, 0, 0]);
    add('ball', RED, [0.24, 1.07, 1.24], [0.075, 0.06, 0.075]);
    add('ball', 0x2f7bff, [-0.24, 1.07, 1.24], [0.075, 0.06, 0.075]);
    add('drum', GOLD, [0, 1.02, 1.0], [0.022, 0.3, 0.022], [-0.9, 0, 0]);
    add('drum', GOLD, [0, 1.12, 0.88], [0.18, 0.03, 0.18], [-0.9, 0, 0]);
    add('drum', GOLD, [-0.5, 1.42, -1.27], [0.028, 0.95, 0.028]);
    add('drum', GOLD, [-0.5, 1.88, -1.12], [0.028, 0.32, 0.028], lengthwise);
    add('cone', GOLD, [-0.5, 1.84, -0.96], [0.14, 0.14, 0.14]);
    // And a rubber duck on the rim.
    add('ball', YELLOW, [0.6, 1.1, 1.02], [0.11, 0.09, 0.14]);
    add('ball', YELLOW, [0.6, 1.23, 1.09], [0.075, 0.075, 0.075]);
    add('cone', 0xff8a1f, [0.6, 1.22, 1.18], [0.035, 0.08, 0.035], [Math.PI / 2, 0, 0]);
    both('ball', BLACK, [0.6, 1.25, 1.15], [0.014, 0.014, 0.014]);
  } else if (kind === 'basket') {
    // Rails, legs, and a cage of wires, wider at the top. Thin boxes, as they're cheap to draw.
    both('box', SILVER, [0.46, 0.33, 0], [0.06, 0.05, 1.86]);
    both('box', SILVER, [0.5, 0.62, -0.9], [0.05, 0.62, 0.05], [0.1, 0, 0]);
    add('box', SILVER, [0, 0.33, 0.9], [0.92, 0.05, 0.05]);
    both('drum', DARK, [0.48, 0.3, 0.86], [0.05, 0.12, 0.05]);
    for (const x of [-0.4, -0.2, 0, 0.2, 0.4]) add('box', SILVER, [x, 0.55, 0.06], [0.022, 0.022, 1.86]);
    for (const [y, x] of [[0.58, 0.49], [0.75, 0.53], [0.92, 0.57]] as const) {
      both('box', SILVER, [x, y, 0.04], [0.02, 0.02, 1.94]);
      for (const z of [1.02 + (y - 0.58) * 0.2, -0.92]) add('box', SILVER, [0, y, z], [x * 2, 0.02, 0.02]);
    }
    for (let i = 0; i <= 8; i++) both('box', SILVER, [0.55, 0.84, -0.9 + i * 0.24], [0.016, 0.58, 0.016], [0, 0, -0.23]);
    for (const x of [-0.36, -0.18, 0, 0.18, 0.36]) add('box', SILVER, [x, 0.84, 1.06], [0.016, 0.58, 0.016], [0.2, 0, 0]);
    both('box', 'paint', [0.62, 1.12, 0.05], [0.05, 0.05, 2.0]);
    add('box', 'paint', [0, 1.12, 1.1], [1.26, 0.05, 0.05]);
    add('box', 'paint', [0, 0.88, 1.1], [0.62, 0.24, 0.03], [0.2, 0, 0]);
    // The fold-down seat at the back, the handle, and a toy steering wheel clipped on.
    add('box', 'paint', [0, 0.94, -0.6], [0.9, 0.06, 0.46]);
    add('box', 'paint', [0, 1.14, -0.88], [0.9, 0.36, 0.05], [-0.12, 0, 0]);
    both('box', SILVER, [0.6, 1.2, -1.04], [0.04, 0.04, 0.3], [0.5, 0, 0]);
    add('drum', 'paint', [0, 1.29, -1.16], [0.045, 1.24, 0.045], across);
    add('box', DARK, [0, 1.2, -0.02], [1.2, 0.05, 0.05]);
    add('drum', DARK, [0, 1.27, -0.05], [0.022, 0.18, 0.022], [-0.9, 0, 0]);
    add('drum', YELLOW, [0, 1.33, -0.12], [0.17, 0.035, 0.17], [-0.9, 0, 0]);
    // The shopping: a melon, a stick of bread, a carton of milk and some oranges.
    add('ball', 0x3f9b3a, [0.3, 0.72, 0.86], [0.17, 0.16, 0.17]);
    add('drum', 0xd99a4e, [-0.36, 0.95, 0.8], [0.055, 0.75, 0.055], [0.25, 0, 0.12]);
    add('box', PORCELAIN, [-0.12, 0.74, 0.9], [0.17, 0.34, 0.17], [0, 0.3, 0]);
    add('box', 0x3f8cff, [-0.12, 0.78, 0.9], [0.175, 0.1, 0.175], [0, 0.3, 0]);
    for (const [x, z] of [[0.05, 0.72], [0.16, 0.66], [0.08, 0.94]] as const) add('ball', 0xff9a2e, [x, 0.64, z], [0.075, 0.075, 0.075]);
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
export const ARROW_OVER: Record<VehicleKind, number> = { kart: 1.75, cart: 2.25, car: 1.75, trike: 1.5, tub: 2.1, basket: 1.75 };
export const ARROW_COLOR = 0xffe14d;

/** How one's body sits this frame, on top of where it is: lifted this far, nose down (+) or up, left side up (+) or down, how far its wheels have rolled, and which way the front ones point. */
export interface Stance { lift: number; pitch: number; roll: number; spin: number; steer: number }

/** How much each one leans into a turn, bounces along, waddles from side to side, and rattles. */
const SPRINGS: Record<VehicleKind, { lean: number; bounce: number; waddle: number; rattle: number }> = {
  kart: { lean: 0.03, bounce: 0.012, waddle: 0, rattle: 0 }, cart: { lean: 0.13, bounce: 0.075, waddle: 0, rattle: 0 }, car: { lean: 0.07, bounce: 0.02, waddle: 0, rattle: 0 },
  trike: { lean: -0.08, bounce: 0.02, waddle: 0.085, rattle: 0 }, tub: { lean: 0.09, bounce: 0.03, waddle: 0.02, rattle: 0 }, basket: { lean: 0.05, bounce: 0.02, waddle: 0, rattle: 0.022 },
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
        const tilt = (a: number, b: number, far: number) => clamp(Math.atan2(a - b, far * 2), -0.65, 0.65);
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
    const { lean, bounce, waddle, rattle } = SPRINGS[this.kind];
    // Rattling, it shakes whenever it's rolling, however slowly, and flat out it's a blur.
    const shaking = this.grounded ? rattle * Math.min(1, Math.abs(ahead) / 5) : 0;
    stance.steer += (clamp(at.steer, -1, 1) - stance.steer) * (1 - Math.exp(-12 * dt));
    stance.spin = this.rolled;
    // Tipped over it falls onto its side, and springs back up after.
    if (at.mode === 2 && this.over < 0.05) this.side = Math.sin(at.id * 7.3 + at.x) > 0 ? 1 : -1;
    this.over += ((at.mode === 2 ? 1 : 0) - this.over) * (1 - Math.exp(-(at.mode === 2 ? 9 : 7) * dt));
    const wash = at.mode === 1 ? 1 : 0;
    stance.lift = (this.grounded ? bounce * speed * Math.abs(Math.sin(this.rolled * 1.1)) : 0) - 0.09 * this.squash * Math.cos(time * 26) * Math.min(1, this.squash) + shaking * Math.abs(Math.sin(time * 47))
      + this.over * spec.radius * 0.75 + wash * (0.35 + 0.15 * Math.sin(time * 4));
    stance.pitch = this.slope - clamp(push * 0.006, -0.09, 0.07) + (this.grounded ? bounce * speed * 0.7 * Math.sin(this.rolled * 1.7) : 0) + wash * 0.12 * Math.sin(time * 3.1);
    stance.roll = this.bank - stance.steer * lean * speed * 1.4 * Math.sign(ahead || 1) + this.over * this.side * (ON_SIDE + 0.05 * Math.sin(time * 11)) + wash * 0.16 * Math.sin(time * 3.7)
      + 0.05 * Math.min(1, this.squash) * Math.sin(time * 31) + (this.grounded ? waddle * Math.min(1, speed * 2) * Math.sin(this.rolled * 1.3) : 0) + shaking * Math.sin(time * 61);
    return stance;
  }
}

/** How someone in it is tipped, when they're turned this far round from the way it faces: a passenger can look any way they like. */
export function leanOf({ pitch, roll }: { pitch: number; roll: number }, turned: number): { pitch: number; roll: number } {
  const [sin, cos] = [Math.sin(turned), Math.cos(turned)];
  return { pitch: pitch * cos - roll * sin, roll: pitch * sin + roll * cos };
}

/** How far the front wheels turn, in radians. */
export const WHEEL_TURN = 0.5;

// Change these to tune the camera behind the vehicle you're driving.
/** How far back it sits from the driver, how far up, and which way it looks: a bit down. */
export const CHASE: Record<VehicleKind, { back: number; up: number }> = {
  kart: { back: 5.6, up: 1.7 }, cart: { back: 6.8, up: 2.1 }, car: { back: 7.4, up: 2.2 },
  trike: { back: 5.2, up: 1.7 }, tub: { back: 6.6, up: 2.1 }, basket: { back: 6, up: 1.7 },
};
export const CHASE_PITCH = -0.2;
/** It swings round behind this quickly, and after you've looked about, only this many seconds later. */
export const CHASE_TURN = 4.5;
export const CHASE_WAIT = 1.2;
/** Flat out, the view widens by this many degrees. */
export const CHASE_FOV = 9;
