import * as THREE from 'three';
import { WHEELS } from './bodywork.ts';
import { of } from './sculpt.ts';
import type { Clay, Coat, Slice } from './sculpt.ts';
import type { Vec } from './shapes.ts';
import type { VehicleKind } from './vehicles.ts';

/**
 * The vehicles in high poly: the full and lighter versions of what bodywork.ts puts together from
 * boxes and drums, the same size and with everything in the same place. Each body is one shape,
 * lamps and all, in its own paint (the coat named `paint`), and its wheels are others, so they turn.
 *
 * They face +z with the driver's side at +x, and stand on y = 0.
 */

const PAINT = of('gloss', 'paint', 0.28, 0.12);
const MATT = of('plastic', 'paint', 0.6);
const DARK = of('plastic', 0x2b2f36, 0.55, 0.2);
const RUBBER = of('rubber', 0x17191d, 0.85);
const VINYL = of('vinyl', 0x1d2026, 0.5);
const CHROME = of('chrome', 0xd3dae1, 0.14, 0.85);
const STEEL = of('metal', 0x9aa4ae, 0.35, 0.7);
const CREAM = of('vinyl', 0xfff0d6, 0.6);
const PIPING = of('vinyl', 0xd8c5a2, 0.7);
const LAMP = of('glass', 0xfff6cf, 0.2, 0, 0.9);
const TAIL = of('glass', 0xff3b30, 0.25, 0, 0.8);
const AMBER = of('glass', 0xffa02e, 0.25, 0, 0.5);
const RED = of('plastic', 0xe8413c, 0.4);
const BRASS = of('metal', 0xe3b23c, 0.22, 0.75);
const PORCELAIN = of('gloss', 0xfafcff, 0.12, 0.02);
const YELLOW = of('plastic', 0xffd42e, 0.45);
const WHITE = of('plastic', 0xffffff, 0.4);
const TIRE = of('tire', 0x17191d, 0.85);
const SUDS = of('foam', 0xffffff, 0.4);
const LEATHER = of('leather', 0x7a4a26, 0.6);

const ACROSS: Vec = [0, 0, Math.PI / 2];
const LENGTHWISE: Vec = [Math.PI / 2, 0, 0];
const SIDES = [1, -1] as const;

/** A rounded panel lying along z, through slices of [how far along, half as wide, half as high, how far up, how square]. */
const hull = (c: Clay, paint: Coat, slices: readonly (readonly [z: number, wide: number, high: number, up: number, square: number])[], x = 0, along = 1): void => {
  c.body(paint, slices.map(([z, wide, high, up, square]): Slice => [z, wide, high, -up, x, square]), { turn: LENGTHWISE, along });
};

/** A steering wheel on its column: a grippy rim, three spokes and a hub. `at` is its middle, and it's tipped back by `tip`. */
function steering(c: Clay, at: Vec, radius: number, tip: number, rim: Coat, column: number): void {
  const spot = (x: number, y: number, z: number): Vec => {
    // Tipped round x, as three.js turns it.
    const [s, k] = [Math.sin(tip), Math.cos(tip)];
    return [at[0] + x, at[1] + y * k - z * s, at[2] + y * s + z * k];
  };
  c.ring(rim, at, radius - 0.018, 0.02, [tip, 0, 0]);
  for (const a of [0, 2.1, -2.1]) c.sweep(CHROME, [spot(0, -0.012, 0), spot(Math.sin(a + Math.PI) * radius * 0.5, -0.012, Math.cos(a + Math.PI) * radius * 0.5), spot(Math.sin(a + Math.PI) * (radius - 0.02), 0, Math.cos(a + Math.PI) * (radius - 0.02))], 0.013, { flat: 0.6, up: [0, 1, 0] });
  c.turn(DARK, [[0, -0.03], [0.045, -0.025, 0.01], [0.04, 0.012, 0.01], [0, 0.018]], at, [tip, 0, 0]);
  c.ball(of('gloss', 'paint', 0.3), spot(0, 0.016, 0), [0.022, 0.008, 0.022], [tip, 0, 0]);
  c.rod(DARK, spot(0, -column / 2, 0), 0.022, column, [tip, 0, 0]);
  // Bumps for your fingers.
  if (c.fine) for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    c.ball(rim, spot(Math.sin(a) * (radius - 0.018), -0.014, Math.cos(a) * (radius - 0.018)), [0.016, 0.012, 0.016]);
  }
}

/** A round lamp facing +z (or back, with `way` -1): a chrome bowl, a rim, and a bright lens with ribs. */
function lamp(c: Clay, at: Vec, radius: number, light: Coat, way = 1): void {
  const turn: Vec = [way * Math.PI / 2, 0, 0];
  c.turn(CHROME, [[0, -0.1], [radius * 0.6, -0.085, 0.03], [radius, -0.02, 0.02], [radius * 1.06, 0.015, 0.012], [radius * 0.96, 0.04, 0.01], [radius * 0.86, 0.01]], at, turn);
  c.turn(light, [[0, 0.0], [radius * 0.88, 0.012], [radius * 0.6, 0.042, 0.03], [0, 0.052]], at, turn);
  if (c.fine) for (const x of [-0.45, 0, 0.45]) c.box(light, [at[0] + x * radius, at[1], at[2] + way * 0.044], [radius * 0.05, radius * 1.3 * Math.sqrt(1 - x * x), 0.012]);
}

/** A bolt's round head, facing out from `at` along `turn`. */
const bolt = (c: Clay, at: Vec, turn: Vec = [0, 0, 0], size = 0.016, paint = STEEL) => { if (c.fine) c.turn(paint, [[size, 0], [size * 0.85, size * 0.6, size * 0.3], [0, size * 0.8]], at, turn, 7); };

/** A plump cushion with piped edges, and stitched channels down it. `turn` tips it back. */
function cushion(c: Clay, paint: Coat, piping: Coat, at: Vec, [w, h, d]: Vec, tip = 0, channels = 0): void {
  c.box(paint, at, [w, h, d], [tip, 0, 0], Math.min(h, d) * 0.45);
  if (!c.fine) return;
  const spot = (x: number, y: number, z: number): Vec => [at[0] + x, at[1] + y * Math.cos(tip) - z * Math.sin(tip), at[2] + y * Math.sin(tip) + z * Math.cos(tip)];
  const flat = h < d;
  for (let i = 1; i <= channels; i++) {
    const x = -w / 2 + (w * i) / (channels + 1);
    const face = (flat ? h : d) / 2 + 0.002;
    c.sweep(piping, flat ? [spot(x, face, -d * 0.42), spot(x, face, 0), spot(x, face, d * 0.42)] : [spot(x, -h * 0.42, face), spot(x, 0, face), spot(x, h * 0.42, face)], 0.007, { sides: 5, steps: 2 });
  }
}

// --- The go-kart ---

function kart(c: Clay): void {
  // A flat floor pan with a bent-tube frame round it.
  c.box(DARK, [0, 0.19, 0.02], [0.92, 0.06, 1.95], [0, 0, 0], 0.025);
  for (const s of SIDES) {
    c.sweep(STEEL, [[s * 0.3, 0.2, 1.12], [s * 0.44, 0.19, 0.7], [s * 0.45, 0.19, 0], [s * 0.4, 0.2, -0.6], [s * 0.3, 0.24, -1.02]], 0.034);
    // Side pods, rounded off front and back, with a scoop and a white stripe.
    hull(c, PAINT, [[-0.44, 0, 0, 0.27, 3], [-0.41, 0.09, 0.085, 0.27, 3], [-0.1, 0.12, 0.12, 0.28, 3.4], [0.3, 0.122, 0.125, 0.28, 3.4], [0.5, 0.1, 0.1, 0.28, 3], [0.585, 0, 0, 0.27, 2.4]], s * 0.6);
    c.box(WHITE, [s * 0.72, 0.3, 0.05], [0.012, 0.045, 0.72], [0, 0, 0], 0.005);
    c.box(DARK, [s * 0.6, 0.385, 0.36], [0.13, 0.05, 0.14], [0.25, 0, 0], 0.02);
    for (const z of [-0.3, 0.2]) bolt(c, [s * 0.6, 0.402, z]);
    // The steering arms out to the front wheels, and pedals.
    c.sweep(STEEL, [[s * 0.12, 0.25, 0.62], [s * 0.36, 0.27, 0.7], [s * 0.6, 0.27, 0.76]], 0.02);
    c.box(STEEL, [s * 0.16, 0.3, 0.66], [0.09, 0.12, 0.02], [-0.5, 0, 0]);
    if (c.fine) for (const y of [-0.03, 0, 0.03]) c.box(RUBBER, [s * 0.16, 0.3 + y, 0.645 + y * 0.5], [0.08, 0.012, 0.012], [-0.5, 0, 0]);
  }
  // A pointy nose with a number on a white plate, and a wide front bumper.
  hull(c, PAINT, [[0.58, 0.29, 0.06, 0.31, 3], [0.66, 0.31, 0.1, 0.315, 3.2], [0.9, 0.32, 0.115, 0.31, 3], [1.1, 0.4, 0.12, 0.285, 2.6], [1.24, 0.38, 0.095, 0.265, 2.4], [1.33, 0, 0, 0.26, 2.2]]);
  c.turn(WHITE, [[0, 0], [0.17, 0.002], [0.165, 0.016, 0.006], [0, 0.018]], [0, 0.418, 0.9], [0.05, 0, 0]);
  c.box(DARK, [0.012, 0.437, 0.9], [0.032, 0.008, 0.2], [0.05, 0, 0]);
  c.box(DARK, [-0.022, 0.437, 0.835], [0.06, 0.008, 0.032], [0.05, 0.75, 0]);
  c.box(DARK, [0.012, 0.437, 0.995], [0.12, 0.008, 0.03], [0.05, 0, 0]);
  c.sweep(CHROME, [[-0.55, 0.24, 1.0], [-0.5, 0.24, 1.2], [-0.25, 0.24, 1.3], [0.25, 0.24, 1.3], [0.5, 0.24, 1.2], [0.55, 0.24, 1.0]], 0.034);
  for (const z of [0.76, -0.74]) c.rod(STEEL, [0, 0.28, z], 0.035, 1.25, ACROSS);
  // A bucket seat with rolled sides, a stripe up it and a harness.
  cushion(c, VINYL, MATT, [0, 0.29, -0.24], [0.5, 0.13, 0.5], 0, 3);
  cushion(c, VINYL, MATT, [0, 0.55, -0.53], [0.5, 0.52, 0.11], -0.22, 3);
  for (const s of SIDES) {
    c.sweep(VINYL, [[s * 0.255, 0.3, 0.02], [s * 0.27, 0.34, -0.24], [s * 0.275, 0.45, -0.44], [s * 0.265, 0.62, -0.53], [s * 0.2, 0.8, -0.58]], 0.05);
    c.sweep(RED, [[s * 0.11, 0.78, -0.53], [s * 0.1, 0.6, -0.455], [s * 0.05, 0.4, -0.38]], 0.028, { flat: 0.25, up: [0, 0.4, 1] });
  }
  c.sweep(VINYL, [[-0.2, 0.8, -0.58], [-0.1, 0.835, -0.59], [0.1, 0.835, -0.59], [0.2, 0.8, -0.58]], 0.05);
  c.box(MATT, [0, 0.62, -0.485], [0.12, 0.34, 0.03], [-0.22, 0, 0], 0.012);
  c.box(CHROME, [0, 0.39, -0.375], [0.07, 0.05, 0.025], [-0.3, 0, 0], 0.01);
  steering(c, [0, 0.6, 0.29], 0.17, -0.9, RUBBER, 0.42);
  // The engine: a block with cooling fins, an air filter, a pull cord, and two fat pipes.
  c.box(STEEL, [0, 0.4, -0.87], [0.48, 0.24, 0.32], [0, 0, 0], 0.03);
  for (let i = 0; i < (c.fine ? 7 : 4); i++) c.box(CHROME, [0, 0.34 + i * (c.fine ? 0.033 : 0.06), -0.87], [0.56, 0.014, 0.38], [0, 0, 0], 0.006);
  c.turn(RED, [[0, 0], [0.095, 0, 0.015], [0.1, 0.075, 0.02], [0.06, 0.1, 0.015], [0, 0.1]], [0.12, 0.56, -0.86]);
  if (c.fine) for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    c.box(DARK, [0.12 + Math.sin(a) * 0.098, 0.6, -0.86 + Math.cos(a) * 0.098], [0.012, 0.05, 0.008], [0, a, 0]);
  }
  c.turn(STEEL, [[0, 0], [0.11, 0, 0.015], [0.11, 0.045, 0.015], [0.03, 0.055, 0.01], [0, 0.055]], [-0.28, 0.42, -0.87], [0, 0, Math.PI / 2]);
  c.box(BRASS, [-0.13, 0.575, -0.8], [0.05, 0.05, 0.05], [0, 0, 0], 0.012);
  for (const s of SIDES) {
    c.sweep(CHROME, [[s * 0.14, 0.4, -0.98], [s * 0.18, 0.44, -1.03], [s * 0.19, 0.5, -1.12]], 0.05);
    c.pipe(CHROME, [s * 0.19, 0.535, -1.17], 0.066, 0.05, 0.22, [Math.PI / 2 + 0.35, 0, 0]);
    c.rod(RUBBER, [s * 0.19, 0.53, -1.16], 0.052, 0.17, [Math.PI / 2 + 0.35, 0, 0]);
  }
  // A whippy flag, so you can spot one coming.
  c.sweep(WHITE, [[-0.4, 0.3, -0.92], [-0.4, 0.9, -0.94], [-0.4, 1.35, -0.99], [-0.4, 1.61, -1.045]], (t) => 0.016 - t * 0.007, { sides: c.fine ? 8 : 5 });
  c.add(cloth(c.fine ? 14 : 6, c.fine ? 6 : 3, (u, v) => [-0.4 + Math.sin(u * 5) * 0.028 * u, 1.59 - v * 0.2 + (v - 0.5) * u * 0.06, -1.03 - u * 0.33]), of('ripstop', 'paint', 0.6));
}

/** A thin sheet of cloth seen from both sides: `at(u, v)` says where each spot on it is. */
function cloth(wide: number, tall: number, at: (u: number, v: number) => Vec): THREE.BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  for (const face of [0, 1]) {
    const from = position.length / 3;
    for (let j = 0; j <= tall; j++) for (let i = 0; i <= wide; i++) position.push(...at(i / wide, j / tall));
    for (let j = 0; j < tall; j++) for (let i = 0; i < wide; i++) {
      const a = from + j * (wide + 1) + i;
      const [b, d, e] = [a + 1, a + wide + 1, a + wide + 2];
      index.push(...(face ? [a, b, e, a, e, d] : [a, e, b, a, d, e]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

// --- The golf cart ---

function cart(c: Clay): void {
  c.box(DARK, [0, 0.3, 0.02], [1.24, 0.12, 2.55], [0, 0, 0], 0.05);
  // A round, friendly front with two big lamps for eyes, a smile, and a little badge.
  hull(c, PAINT, [[0.78, 0.6, 0.26, 0.6, 5], [0.86, 0.63, 0.275, 0.6, 5], [1.05, 0.63, 0.285, 0.605, 4.4], [1.25, 0.6, 0.27, 0.6, 3.2], [1.38, 0.44, 0.19, 0.58, 2.6], [1.42, 0, 0, 0.57, 2.2]]);
  for (const s of SIDES) {
    lamp(c, [s * 0.35, 0.72, 1.36], 0.145, LAMP);
    c.sweep(PAINT, [[s * 0.2, 0.86, 1.36], [s * 0.35, 0.905, 1.4], [s * 0.5, 0.855, 1.32]], 0.03);
    c.ball(AMBER, [s * 0.53, 0.55, 1.29], [0.05, 0.035, 0.03]);
    // Wheel arches in front and at the back.
    for (const z of [0.98, -0.95]) c.sweep(MATT, [-1.25, -0.8, -0.3, 0.3, 0.8, 1.25].map((a): Vec => [s * 0.63, 0.3 + Math.cos(a) * 0.36, z + Math.sin(a) * 0.36]), 0.045);
  }
  c.sweep(DARK, [[-0.27, 0.53, 1.375], [-0.14, 0.46, 1.41], [0, 0.44, 1.42], [0.14, 0.46, 1.41], [0.27, 0.53, 1.375]], 0.022);
  c.turn(CHROME, [[0, 0], [0.05, 0, 0.01], [0.04, 0.02, 0.01], [0, 0.024]], [0, 0.64, 1.415], LENGTHWISE);
  c.rod(CHROME, [0, 0.36, 1.33], 0.035, 1.1, ACROSS);
  // A dashboard with a shelf, dials and a cup in its holder.
  c.box(DARK, [0, 0.9, 0.86], [1.16, 0.12, 0.24], [0.2, 0, 0], 0.045);
  for (const x of [0.3, 0.54]) {
    c.turn(CHROME, [[0, 0], [0.045, 0, 0.01], [0.042, 0.012, 0.005], [0.034, 0.008]], [x, 0.94, 0.735], [-1.1, 0, 0]);
    c.turn(WHITE, [[0.034, 0.004], [0, 0.006]], [x, 0.94, 0.735], [-1.1, 0, 0]);
  }
  c.turn(RED, [[0, 0], [0.032, 0, 0.006], [0.042, 0.12, 0.006], [0.036, 0.122], [0.03, 0.05], [0, 0.05]], [-0.4, 0.94, 0.8]);
  steering(c, [0.42, 1.11, 0.56], 0.19, -0.8, RUBBER, 0.42);
  // The bench, with room for two: plump cream cushions, and rails at the ends.
  hull(c, PAINT, [[-0.48, 0.57, 0.13, 0.5, 5], [-0.44, 0.6, 0.15, 0.5, 5], [0.12, 0.6, 0.15, 0.5, 5], [0.16, 0.57, 0.13, 0.5, 5]]);
  for (const s of SIDES) {
    cushion(c, CREAM, PIPING, [s * 0.295, 0.71, -0.13], [0.575, 0.15, 0.6], 0, 3);
    cushion(c, CREAM, PIPING, [s * 0.295, 1.02, -0.46], [0.575, 0.42, 0.12], -0.15, 3);
    c.sweep(CHROME, [[s * 0.59, 0.72, 0.1], [s * 0.6, 0.9, 0.06], [s * 0.6, 0.93, -0.1], [s * 0.6, 0.92, -0.38]], 0.018);
  }
  // Two bags of clubs strapped on the back.
  c.box(PAINT, [0, 0.53, -0.93], [1.22, 0.32, 0.7], [0, 0, 0], 0.08);
  c.box(DARK, [0, 0.695, -0.95], [1.1, 0.02, 0.56]);
  for (const [x, color] of [[0.3, LEATHER], [-0.3, of('leather', 0x2f5fa8, 0.7)]] as const) {
    const lean = -0.12;
    const up = (y: number, dx = 0, dz = 0): Vec => [x + dx, 0.66 + y, -0.94 - y * 0.12 + dz];
    c.turn(color, [[0, 0], [0.15, 0, 0.02], [0.17, 0.05, 0.03], [0.16, 0.36, 0.05], [0.172, 0.68, 0.03], [0.16, 0.7]], up(0), [lean, 0, 0]);
    for (const y of [0.12, 0.42]) c.ring(PIPING, up(y), 0.166, 0.014, [lean, 0, 0]);
    c.turn(CREAM, [[0.15, 0.64], [0.188, 0.645, 0.012], [0.188, 0.73, 0.02], [0.15, 0.74], [0.1, 0.68]], up(0), [lean, 0, 0]);
    c.box(color, up(0.24, 0, -0.165), [0.17, 0.24, 0.07], [lean, 0, 0], 0.03);
    c.sweep(PIPING, [up(0.62, 0.15, 0.06), up(0.5, 0.21, 0.03), up(0.3, 0.2, 0.02), up(0.14, 0.15, 0.04)], 0.018, { flat: 0.4, up: [1, 0, 0] });
    for (const [i, [dx, dz]] of ([[0.075, 0.01], [-0.07, 0.05], [0, -0.07], [0.02, 0.075]] as const).entries()) {
      if (i > 2 && !c.fine) break;
      const top = 0.98 + (i % 3) * 0.035;
      c.sweep(CHROME, [up(0.6, dx, dz), up(top, dx * 1.25, dz * 1.2)], 0.012, { sides: c.fine ? 7 : 4, steps: 2 });
      // A driver, an iron, and one in a knitted cover.
      if (i === 0) c.ball(DARK, up(top + 0.03, dx * 1.25 + 0.03, dz), [0.075, 0.045, 0.05]);
      else if (i === 2) c.ball(RED, up(top + 0.03, dx, dz), [0.055, 0.075, 0.055]);
      else c.box(CHROME, up(top + 0.02, dx * 1.25 + 0.025, dz), [0.085, 0.06, 0.022], [0, 0.4, 0.3], 0.01);
    }
  }
  // A roof with a scalloped awning, on four thin posts, and a handle for getting in.
  for (const s of SIDES) {
    for (const z of [0.86, -0.62]) c.sweep(CHROME, [[s * 0.58, 0.78, z], [s * 0.585, 1.5, z - 0.01], [s * 0.575, 2.03, z]], 0.024);
    c.sweep(CHROME, [[s * 0.585, 1.6, 0.86], [s * 0.6, 1.58, 0.75], [s * 0.6, 1.3, 0.74], [s * 0.585, 1.27, 0.86]], 0.014);
  }
  hull(c, PAINT, [[-0.86, 0, 0, 2.05, 5], [-0.82, 0.66, 0.035, 2.05, 6], [-0.5, 0.71, 0.05, 2.06, 6], [0.74, 0.71, 0.05, 2.06, 6], [1.06, 0.66, 0.035, 2.05, 6], [1.1, 0, 0, 2.05, 5]]);
  hull(c, CREAM, [[-0.72, 0, 0, 2.1, 5], [-0.68, 0.56, 0.02, 2.1, 6], [0.12, 0.6, 0.038, 2.105, 6], [0.92, 0.56, 0.02, 2.1, 6], [0.96, 0, 0, 2.1, 5]]);
  const scallops = 7;
  for (const s of SIDES) for (let i = 0; i < scallops; i++) {
    const z = 0.93 - i * 0.27;
    c.ball(i % 2 ? MATT : CREAM, [s * 0.7, 2.0, z], [0.018, 0.1, 0.134]);
    if (c.fine) c.sweep(i % 2 ? CREAM : MATT, [-1.3, -0.65, 0, 0.65, 1.3].map((a): Vec => [s * 0.716, 2.0 - Math.cos(a) * 0.082, z + Math.sin(a) * 0.112]), 0.006, { sides: 5 });
  }
  for (const s of SIDES) lamp(c, [s * 0.5, 0.56, -1.28], 0.075, TAIL, -1);
  c.box(WHITE, [0, 0.5, -1.29], [0.3, 0.13, 0.015], [0, 0, 0], 0.006);
  for (const x of [-0.08, 0, 0.08]) c.box(DARK, [x, 0.5, -1.3], [0.035, 0.07, 0.008]);
}

// --- The tricycle ---

function trike(c: Clay): void {
  // A bent frame, the fork, and handlebars with grips, streamers and a bell.
  c.sweep(PAINT, [[0, 0.87, 0.45], [0, 0.72, 0.36], [0, 0.5, 0.06], [0, 0.38, -0.25], [0, 0.33, -0.52]], 0.058);
  for (const s of SIDES) {
    c.sweep(CHROME, [[s * 0.05, 0.89, 0.45], [s * 0.09, 0.8, 0.475], [s * 0.095, 0.55, 0.535], [s * 0.09, 0.35, 0.58]], (t) => 0.03 - t * 0.006);
    c.turn(CHROME, [[0, 0], [0.034, 0, 0.008], [0.034, 0.03, 0.008], [0, 0.036]], [s * 0.1, 0.36, 0.58], [0, 0, -s * Math.PI / 2]);
    // The pedals, on cranks, one forward and one back.
    c.sweep(CHROME, [[s * 0.1, 0.36, 0.58], [s * 0.115, 0.36 + s * 0.03, 0.58 + s * 0.04], [s * 0.12, 0.36, 0.58 + s * 0.075]], 0.014);
    c.box(DARK, [s * 0.19, 0.36, 0.58 + s * 0.075], [0.13, 0.04, 0.095], [0, 0, 0], 0.016);
    if (c.fine) for (const z of [-0.03, 0.03]) c.box(AMBER, [s * 0.19, 0.36, 0.58 + s * 0.075 + z * 1.65], [0.08, 0.02, 0.008]);
  }
  c.rod(CHROME, [0, 0.93, 0.44], 0.034, 0.24, [-0.25, 0, 0]);
  c.sweep(CHROME, [[-0.4, 1.03, 0.36], [-0.3, 1.045, 0.385], [-0.1, 1.03, 0.42], [0, 1.02, 0.42], [0.1, 1.03, 0.42], [0.3, 1.045, 0.385], [0.4, 1.03, 0.36]], 0.025);
  for (const s of SIDES) {
    c.turn(RED, [[0.03, -0.09], [0.044, -0.085, 0.01], [0.036, -0.05, 0.01], [0.042, -0.02, 0.01], [0.036, 0.015, 0.01], [0.044, 0.06, 0.01], [0.05, 0.08, 0.01], [0, 0.092]], [s * 0.38, 1.032, 0.366], [0, s * -0.2, -s * Math.PI / 2]);
    // Streamers from the ends of the grips.
    for (const [i, color] of [YELLOW, of('ripstop', 0xff8fc7, 0.6), of('ripstop', 0x8fd0ff, 0.6), ...(c.fine ? [WHITE, RED] : [])].entries()) {
      const a = i * 1.25;
      c.sweep(color, [[s * 0.465, 1.03, 0.35], [s * 0.505, 1.0 + Math.sin(a) * 0.02, 0.33 + Math.cos(a) * 0.03], [s * (0.515 + 0.015 * Math.sin(a * 2)), 0.9, 0.31 + Math.cos(a) * 0.055], [s * (0.5 + 0.03 * Math.sin(a * 3)), 0.8, 0.28 + Math.cos(a) * 0.07]], 0.013, { flat: 0.3, up: [0, 0, 1], sides: 5 });
    }
  }
  c.turn(CHROME, [[0, -0.02], [0.03, -0.02], [0.056, 0.0, 0.01], [0.05, 0.028, 0.02], [0, 0.05]], [0.17, 1.085, 0.42]);
  c.ball(CHROME, [0.17, 1.14, 0.42], [0.012, 0.012, 0.012]);
  c.sweep(CHROME, [[0.21, 1.085, 0.4], [0.24, 1.09, 0.38]], 0.008, { sides: 5 });
  // Over the big wheel: a mudguard, and a woven basket with a flower on it.
  c.sweep(PAINT, [-0.95, -0.5, 0, 0.5, 1.0].map((a): Vec => [0, 0.36 + Math.cos(a) * 0.405, 0.58 + Math.sin(a) * 0.405]), 0.085, { flat: 0.24, up: [-0.95, -0.5, 0, 0.5, 1.0].map((a): Vec => [0, Math.cos(a), Math.sin(a)]) });
  const straw = of('timber', 0xc99a5b, 0.85);
  const weave = of('timber', 0xa87a40, 0.85);
  c.box(of('timber', 0x8a6230, 0.9), [0, 0.95, 0.68], [0.36, 0.2, 0.19], [0, 0, 0], 0.03);
  const rows = c.fine ? 6 : 3;
  for (let j = 0; j < rows; j++) {
    const y = 0.86 + (j / (rows - 1)) * 0.17;
    const grow = 0.9 + (j / (rows - 1)) * 0.1;
    const [w, d] = [0.21 * grow, 0.12 * grow];
    c.sweep(j % 2 ? weave : straw, [[-w, y, 0.68 - d], [w, y, 0.68 - d], [w, y, 0.68 + d], [-w, y, 0.68 + d]].map((p) => p as Vec), c.fine ? 0.017 : 0.032, { loop: true, sides: 6 });
  }
  const posts = c.fine ? 7 : 0;
  for (const s of SIDES) for (let i = 0; i < posts; i++) c.box(straw, [-0.18 + i * 0.06, 0.945, 0.68 + s * 0.13], [0.018, 0.18, 0.014], [s * 0.05, 0, 0]);
  c.sweep(weave, [[-0.215, 1.055, 0.56], [0.215, 1.055, 0.56], [0.215, 1.055, 0.8], [-0.215, 1.055, 0.8]], 0.027, { loop: true });
  for (let i = 0; i < 5; i++) c.ball(WHITE, [Math.sin(i * 1.257) * 0.055, 0.96 + Math.cos(i * 1.257) * 0.055, 0.836], [0.036, 0.036, 0.013]);
  c.ball(YELLOW, [0, 0.96, 0.846], [0.03, 0.03, 0.015]);
  // The saddle on its springs, the back axle, and the step to stand on.
  c.rod(CHROME, [0, 0.42, -0.3], 0.03, 0.14);
  c.body(VINYL, [[-0.56, 0, 0, -0.49], [-0.53, 0.16, 0.05, -0.495], [-0.42, 0.225, 0.07, -0.5], [-0.28, 0.17, 0.065, -0.505], [-0.14, 0.075, 0.05, -0.5], [-0.08, 0.05, 0.035, -0.49], [-0.06, 0, 0, -0.485]], { turn: LENGTHWISE });
  for (const s of SIDES) {
    if (c.fine) c.sweep(STEEL, Array.from({ length: 25 }, (_, i): Vec => [s * 0.11 + Math.sin(i) * 0.028, 0.38 + i * 0.0032, -0.44 + Math.cos(i) * 0.028]), 0.007, { sides: 5, steps: 2 });
    c.ball(TAIL, [s * 0.24, 0.39, -0.705], [0.035, 0.03, 0.02]);
    // Mudguards over the back wheels.
    c.sweep(PAINT, [-1.0, -0.4, 0.2, 0.9].map((a): Vec => [s * 0.46, 0.24 + Math.cos(a) * 0.275, -0.52 + Math.sin(a) * 0.275]), 0.08, { flat: 0.25, up: [-1.0, -0.4, 0.2, 0.9].map((a): Vec => [0, Math.cos(a), Math.sin(a)]) });
  }
  c.rod(CHROME, [0, 0.24, -0.52], 0.03, 0.84, ACROSS);
  c.box(PAINT, [0, 0.35, -0.55], [0.6, 0.05, 0.32], [0, 0, 0], 0.022);
  if (c.fine) for (let i = 0; i < 6; i++) c.box(DARK, [-0.2 + i * 0.08, 0.378, -0.58], [0.03, 0.008, 0.22], [0, 0, 0]);
  lamp(c, [0, 0.39, -0.71], 0.045, TAIL, -1);
}

// --- The bathtub ---

function tub(c: Clay): void {
  /** Round the tub: half its width and its length at a height, `out` further out. */
  const ring = (y: number, out: number): Vec[] => {
    const t = (y - 0.4) / 0.56;
    const [w, l] = [0.6 + t * 0.1 + out, 1.18 + t * 0.11 + out];
    return Array.from({ length: 16 }, (_, i): Vec => {
      const a = (i / 16) * Math.PI * 2;
      const p = (n: number) => Math.sign(n) * Math.abs(n) ** 0.5;
      return [p(Math.sin(a)) * w, y, p(Math.cos(a)) * l];
    });
  };
  // Painted outside and porcelain inside, one smooth shell, with a fat rolled rim.
  c.body(PAINT, [[0.36, 0, 0, 0, 0, 4], [0.38, 0.5, 1.08, 0, 0, 4], [0.45, 0.62, 1.2, 0, 0, 4.2], [0.65, 0.68, 1.26, 0, 0, 4.4], [0.93, 0.725, 1.31, 0, 0, 4.4]], { detail: 1.2 });
  c.add(inside(c.fine ? 44 : 22, c.fine ? 6 : 3), PORCELAIN);
  c.sweep(PORCELAIN, ring(0.96, 0.02), 0.078, { loop: true, up: [0, 1, 0], steps: 5 });
  for (const s of SIDES) for (const z of [0.84, -0.84]) {
    // Brass lion's feet: a curled leg and three toes.
    c.sweep(BRASS, [[s * 0.6, 0.52, z * 1.02], [s * 0.6, 0.42, z], [s * 0.53, 0.33, z], [s * 0.5, 0.27, z]], (t) => 0.085 - t * 0.03);
    for (const d of [-0.035, 0, 0.035]) c.ball(BRASS, [s * 0.565, 0.48, z + d * 1.6], [0.045, 0.06, 0.035]);
  }
  // Full of water, with heaps of foam.
  c.add(water(c.fine ? 30 : 14, c.fine ? 16 : 8), of('water', 0x86dbff, 0.08, 0.05));
  const heaps: readonly (readonly [number, number, number])[] = [[0.42, 0.95, 0.16], [-0.44, 0.75, 0.18], [0.47, 0.1, 0.15], [-0.46, -0.1, 0.17], [0.42, -0.95, 0.18], [-0.4, -1.0, 0.14], [0.1, 1.02, 0.12], [-0.1, -0.12, 0.12]];
  heaps.forEach(([x, z, size], n) => {
    c.ball(SUDS, [x, 0.69, z], [size, size * 0.65, size]);
    const suds = c.fine ? 7 : 2;
    for (let i = 0; i < suds; i++) {
      const a = i * 2.4 + n;
      const r = size * (0.45 + (i % 3) * 0.14);
      c.ball(SUDS, [x + Math.sin(a) * r, 0.7 + size * (0.42 - (i % 3) * 0.14), z + Math.cos(a) * r], [size * 0.38, size * 0.33, size * 0.38]);
    }
  });
  // Taps in front, hot and cold, with cross handles.
  c.sweep(BRASS, [[0, 0.94, 1.27], [0, 1.12, 1.27], [0, 1.25, 1.2], [0, 1.25, 1.08], [0, 1.17, 1.0]], (t) => 0.048 - t * 0.008);
  c.turn(BRASS, [[0, 0.95], [0.09, 0.95], [0.08, 1.0, 0.02], [0.045, 1.02, 0.02], [0.045, 1.05]], [0, 0, 1.27]);
  c.pipe(BRASS, [0, 1.155, 0.99], 0.052, 0.034, 0.05, [0.4, 0, 0]);
  for (const s of SIDES) {
    const [x, z] = [s * 0.24, 1.25];
    c.turn(BRASS, [[0, 0.94], [0.055, 0.95, 0.01], [0.03, 0.99, 0.01], [0.03, 1.06, 0.01], [0, 1.07]], [x, 0, z]);
    for (const turn of [0.3, 0.3 + Math.PI / 2]) c.sweep(BRASS, [[x - Math.sin(turn) * 0.075, 1.075, z - Math.cos(turn) * 0.075], [x, 1.08, z], [x + Math.sin(turn) * 0.075, 1.075, z + Math.cos(turn) * 0.075]], 0.017, { sides: c.fine ? 8 : 5 });
    c.ball(s > 0 ? RED : of('plastic', 0x2f7bff, 0.3), [x, 1.098, z], [0.03, 0.018, 0.03]);
  }
  steering(c, [0, 1.12, 0.88], 0.18, -0.9, BRASS, 0.32);
  // A shower over the back, its hose looped down the pipe, and a drip.
  c.sweep(BRASS, [[-0.5, 0.95, -1.27], [-0.5, 1.6, -1.27], [-0.5, 1.85, -1.24], [-0.5, 1.94, -1.12], [-0.5, 1.92, -0.99]], 0.028);
  c.turn(BRASS, [[0, 0.1], [0.03, 0.09, 0.01], [0.05, 0.03, 0.02], [0.14, -0.03, 0.02], [0.14, -0.055, 0.01], [0, -0.06]], [-0.5, 1.84, -0.95], [0.18, 0, 0]);
  if (c.fine) for (let i = 0; i < 16; i++) {
    const [a, r] = [i * 2.4, 0.115 * Math.sqrt(i / 16)];
    c.ball(DARK, [-0.5 + Math.sin(a) * r, 1.782 - Math.cos(a) * r * 0.17, -0.96 + Math.cos(a) * r], [0.007, 0.004, 0.007]);
  }
  if (c.fine) for (const y of [1.15, 1.5]) c.ring(BRASS, [-0.5, y, -1.27], 0.034, 0.012);
  // And a rubber duck on the rim.
  c.body(YELLOW, [[1.03, 0.06, 0.08, 0], [1.05, 0.1, 0.13, 0], [1.1, 0.11, 0.145, -0.01], [1.15, 0.085, 0.11, -0.02], [1.19, 0.03, 0.05, 0.02], [1.2, 0, 0, 0.03]], { at: [0.6, 0, 1.02] });
  c.sweep(YELLOW, [[0.6, 1.1, 0.94], [0.6, 1.14, 0.87], [0.6, 1.185, 0.85]], (t) => 0.055 * (1 - t * 0.65));
  c.ball(YELLOW, [0.6, 1.23, 1.09], [0.075, 0.075, 0.075]);
  c.sweep(of('plastic', 0xff8a1f, 0.4), [[0.6, 1.215, 1.15], [0.6, 1.212, 1.19], [0.6, 1.225, 1.215]], (t) => 0.036 * (1 - t * 0.4), { flat: 0.45, up: [0, 1, 0] });
  for (const s of SIDES) {
    c.ball(YELLOW, [0.6 + s * 0.1, 1.11, 1.0], [0.03, 0.045, 0.075], [-0.3, 0, 0]);
    c.ball(RUBBER, [0.6 + s * 0.042, 1.25, 1.147], [0.014, 0.017, 0.01]);
    if (c.fine) c.ball(WHITE, [0.6 + s * 0.045, 1.256, 1.156], [0.005, 0.005, 0.003]);
  }
}

/** The bathtub's inside, seen from inside: from its rim down to its floor. */
function inside(around: number, rows: number): THREE.BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  const p = (n: number) => Math.sign(n) * Math.abs(n) ** 0.48;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= around; i++) {
    const [a, t] = [(i / around) * Math.PI * 2, j / rows];
    position.push(p(Math.sin(a)) * (0.5 + t * 0.17), 0.44 + t * 0.53, p(Math.cos(a)) * (1.05 + t * 0.2));
  }
  for (let j = 0; j < rows; j++) for (let i = 0; i < around; i++) {
    const a = j * (around + 1) + i;
    index.push(a, a + around + 2, a + 1, a, a + around + 1, a + around + 2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** The bath water, with little waves. */
function water(long: number, wide: number): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(1.2, 2.36, wide, long).rotateX(-Math.PI / 2).translate(0, 0.675, 0);
  const at = g.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    // In at the corners, as the tub is.
    const z = at.getZ(i) * 0.985;
    at.setX(i, at.getX(i) * (1 - Math.min(1, Math.abs(z) / 1.175) ** 4.2) ** (1 / 4.2));
    at.setZ(i, z);
  }
  for (let i = 0; i < at.count; i++) at.setY(i, at.getY(i) + Math.sin(at.getX(i) * 9 + at.getZ(i) * 5) * 0.008 + Math.sin(at.getZ(i) * 13 - at.getX(i) * 4) * 0.007);
  g.computeVertexNormals();
  return g;
}

// --- The shopping cart ---

function basket(c: Clay): void {
  const wire = (points: readonly Vec[], thick = 0.0095) => c.sweep(CHROME, points, thick, { sides: c.fine ? 6 : 4, steps: 2 });
  // Rails, legs, and casters' forks.
  c.sweep(CHROME, [[-0.5, 0.92, -0.93], [-0.5, 0.6, -0.91], [-0.47, 0.36, -0.86], [-0.46, 0.33, -0.6], [-0.44, 0.33, 0.6], [-0.36, 0.33, 0.9], [0.36, 0.33, 0.9], [0.44, 0.33, 0.6], [0.46, 0.33, -0.6], [0.47, 0.36, -0.86], [0.5, 0.6, -0.91], [0.5, 0.92, -0.93]], 0.028);
  for (const s of SIDES) {
    for (const w of WHEELS.basket) if (Math.sign(w.x) === s) {
      c.turn(DARK, [[0, 0.03], [0.05, 0.03, 0.01], [0.05, 0.1, 0.01], [0.03, 0.13]], [w.x, 0.21, w.z]);
      for (const d of [-0.075, 0.075]) c.box(STEEL, [w.x + d, 0.23, w.z], [0.014, 0.12, 0.06], [0, 0, 0], 0.006);
    }
    c.sweep(CHROME, [[s * 0.45, 0.35, 0.3], [s * 0.445, 0.55, 0.3]], 0.02);
  }
  // A cage of wires, wider at the top.
  const side = (y: number) => 0.45 + (y - 0.55) * 0.235;
  const front = (y: number) => 1.02 + (y - 0.58) * 0.2;
  const up = c.fine ? [0.55, 0.64, 0.73, 0.82, 0.91, 1.0, 1.09] : [0.55, 0.75, 0.92];
  for (const y of up) wire([[-side(y), y, -0.92], [-side(y), y, front(y) - 0.08], [-side(y) + 0.08, y, front(y)], [side(y) - 0.08, y, front(y)], [side(y), y, front(y) - 0.08], [side(y), y, -0.92], [-side(y), y, -0.921]], 0.0085);
  const bars = c.fine ? 17 : 9;
  for (const s of SIDES) for (let i = 0; i < bars; i++) {
    const z = -0.9 + (i / (bars - 1)) * 1.9;
    wire([[s * side(0.55), 0.55, z], [s * side(1.12), 1.12, z]], 0.007);
  }
  const across = c.fine ? 9 : 5;
  for (let i = 0; i < across; i++) {
    const x = -0.38 + (i / (across - 1)) * 0.76;
    wire([[x, 0.55, -0.92], [x, 0.55, front(0.55)], [x * 1.25, 1.12, front(1.12)]], 0.008);
    wire([[x, 0.55, -0.92], [x * 1.2, 0.93, -0.92]], 0.007);
  }
  if (c.fine) for (let i = 0; i < 9; i++) wire([[-0.44, 0.553, -0.8 + i * 0.22], [0.44, 0.553, -0.8 + i * 0.22]], 0.006);
  // A painted rail round the top, and a sign on the front with a lobster-red heart.
  c.sweep(PAINT, [[-0.6, 1.12, -0.95], [-0.605, 1.12, 0.95], [-0.52, 1.12, 1.1], [0.52, 1.12, 1.1], [0.605, 1.12, 0.95], [0.6, 1.12, -0.95]], 0.03);
  c.box(PAINT, [0, 0.88, 1.1], [0.62, 0.24, 0.03], [0.2, 0, 0], 0.013);
  c.box(WHITE, [0, 0.88, 1.117], [0.55, 0.17, 0.008], [0.2, 0, 0]);
  for (const s of SIDES) c.ball(RED, [s * 0.03, 0.895, 1.128], [0.044, 0.055, 0.01], [0.2, 0, s * 0.65]);
  // The fold-down seat at the back, with leg holes, the handle, and a toy steering wheel clipped on.
  c.box(PAINT, [0, 0.94, -0.6], [0.9, 0.05, 0.46], [0, 0, 0], 0.022);
  c.box(PAINT, [0, 1.14, -0.88], [0.9, 0.36, 0.045], [-0.12, 0, 0], 0.02);
  for (const s of SIDES) {
    c.sweep(CHROME, [[s * 0.6, 1.12, -0.93], [s * 0.6, 1.2, -1.02], [s * 0.6, 1.29, -1.16]], 0.022);
    c.box(WHITE, [s * 0.22, 1.14, -0.853], [0.24, 0.2, 0.012], [-0.12, 0, 0], 0.005);
    c.turn(DARK, [[0.05, 0], [0.056, 0.0, 0.01], [0.056, 0.08, 0.02], [0, 0.085]], [s * 0.56, 1.29, -1.16], [0, 0, -s * Math.PI / 2]);
  }
  c.rod(MATT, [0, 1.29, -1.16], 0.045, 1.14, ACROSS);
  if (c.fine) for (let i = -4; i <= 4; i++) c.ring(MATT, [i * 0.1, 1.29, -1.16], 0.045, 0.006, ACROSS);
  c.box(DARK, [0, 1.2, -0.02], [1.2, 0.05, 0.05], [0, 0, 0], 0.02);
  steering(c, [0, 1.33, -0.12], 0.17, -0.9, YELLOW, 0.18);
  // The shopping: a striped melon, a stick of bread, a carton of milk, and oranges.
  c.ball(of('shell', 0x3f9b3a, 0.4), [0.3, 0.72, 0.86], [0.17, 0.16, 0.17]);
  const stripes = c.fine ? 9 : 5;
  for (let i = 0; i < stripes; i++) {
    const a = (i / stripes) * Math.PI * 2;
    c.sweep(of('shell', 0x235f25, 0.45), [0.25, 0.8, 1.57, 2.3, 2.9].map((e, k): Vec => [0.3 + Math.sin(a + (k % 2) * 0.12) * Math.sin(e) * 0.166, 0.72 + Math.cos(e) * 0.158, 0.86 + Math.cos(a + (k % 2) * 0.12) * Math.sin(e) * 0.166]), 0.016, { sides: 5 });
  }
  c.sweep(of('wood', 0x6b4a24, 0.8), [[0.3, 0.87, 0.86], [0.31, 0.915, 0.87], [0.335, 0.93, 0.87]], 0.012, { sides: 5 });
  const crust = of('shell', 0xd99a4e, 0.75);
  c.sweep(crust, [[-0.31, 0.58, 0.71], [-0.36, 0.95, 0.8], [-0.4, 1.31, 0.9]], (t) => 0.062 * (0.75 + 0.25 * Math.sin(t * Math.PI)));
  for (let i = 0; i < (c.fine ? 6 : 3); i++) {
    const t = 0.2 + i * (c.fine ? 0.13 : 0.28);
    c.ball(of('shell', 0xf2cf94, 0.85), [-0.31 - t * 0.09, 0.58 + t * 0.73, 0.755 + t * 0.19], [0.036, 0.018, 0.02], [0.25, 0, 0.7]);
  }
  c.box(PORCELAIN, [-0.12, 0.71, 0.9], [0.17, 0.28, 0.17], [0, 0.3, 0], 0.012);
  c.box(of('gloss', 0x3f8cff, 0.4), [-0.12, 0.74, 0.9], [0.176, 0.1, 0.176], [0, 0.3, 0], 0.008);
  for (const s of SIDES) c.box(PORCELAIN, [-0.12 + s * 0.0115, 0.88, 0.9 + s * 0.037], [0.168, 0.105, 0.012], [-s * 0.72, 0.3, 0]);
  c.box(PORCELAIN, [-0.12, 0.935, 0.9], [0.168, 0.05, 0.014], [0, 0.3, 0]);
  for (const [x, z] of [[0.05, 0.72], [0.16, 0.66], [0.08, 0.94]] as const) {
    c.ball(of('scales', 0xff9a2e, 0.55), [x, 0.64, z], [0.075, 0.073, 0.075]);
    c.ball(of('shell', 0x3a6b22, 0.7), [x + 0.01, 0.713, z], [0.012, 0.006, 0.012]);
  }
}

// --- The car ---

function car(c: Clay): void {
  // An open-topped car, so you can see who's in it.
  c.box(DARK, [0, 0.36, 0], [1.7, 0.2, 3.9], [0, 0, 0], 0.08);
  // The sides, the hood and the trunk: smooth panels with a crease, rounded off at both ends.
  for (const s of SIDES) {
    hull(c, PAINT, [[-2.12, 0, 0, 0.62, 3], [-2.06, 0.1, 0.17, 0.62, 3.2], [-1.7, 0.15, 0.225, 0.64, 3.6], [-0.9, 0.15, 0.225, 0.65, 3.8], [0.2, 0.15, 0.225, 0.65, 3.8], [1.2, 0.15, 0.225, 0.645, 3.6], [1.8, 0.14, 0.2, 0.63, 3.2], [2.08, 0.09, 0.14, 0.61, 3], [2.14, 0, 0, 0.6, 3]], s * 0.8);
    // Wheel arches, and a dark hollow behind each wheel.
    for (const z of [1.36, -1.34]) {
      const arch = [-1.75, -1.2, -0.6, 0, 0.6, 1.2, 1.75];
      c.sweep(PAINT, arch.map((a): Vec => [s * 0.925, 0.38 + Math.cos(a) * 0.45, z + Math.sin(a) * 0.45]), 0.055, { sides: c.fine ? 12 : 6 });
      c.turn(RUBBER, [[0, 0], [0.35, 0, 0.02], [0.35, 0.02, 0.01], [0, 0.025]], [s * 0.94, 0.42, z], [0, 0, -s * Math.PI / 2]);
    }
    // The door: its seams, a chrome handle, a trim strip and a mirror.
    c.sweep(DARK, [[s * 0.956, 0.84, 0.52], [s * 0.965, 0.62, 0.54], [s * 0.95, 0.47, 0.5], [s * 0.95, 0.46, -0.6], [s * 0.965, 0.62, -0.72], [s * 0.956, 0.84, -0.74]], 0.0075, { sides: 5 });
    c.box(CHROME, [s * 0.95, 0.585, -0.05], [0.025, 0.03, 1.7], [0, 0, 0], 0.01);
    c.sweep(CHROME, [[s * 0.95, 0.74, -0.35], [s * 0.985, 0.745, -0.37], [s * 0.985, 0.745, -0.53], [s * 0.95, 0.74, -0.55]], 0.014);
    c.sweep(CHROME, [[s * 0.88, 0.92, 0.55], [s * 0.97, 1.0, 0.54], [s * 1.0, 1.05, 0.52]], 0.016);
    c.ball(PAINT, [s * 1.0, 1.07, 0.53], [0.085, 0.06, 0.05]);
    c.ball(CHROME, [s * 1.0, 1.07, 0.495], [0.068, 0.045, 0.02]);
    // A padded sill along the top of the door.
    c.sweep(VINYL, [[s * 0.86, 0.9, 0.62], [s * 0.86, 0.915, 0], [s * 0.86, 0.915, -0.7], [s * 0.84, 0.9, -1.15]], 0.065, { flat: 0.55, up: [0, 1, 0] });
  }
  hull(c, PAINT, [[0.56, 0.78, 0.1, 0.8, 4], [0.7, 0.83, 0.125, 0.79, 4], [1.3, 0.84, 0.15, 0.76, 3.6], [1.8, 0.82, 0.16, 0.7, 3.2], [2.06, 0.74, 0.14, 0.64, 2.8], [2.16, 0, 0, 0.6, 2.4]]);
  hull(c, PAINT, [[-2.16, 0, 0, 0.62, 2.4], [-2.08, 0.76, 0.13, 0.65, 2.8], [-1.85, 0.83, 0.16, 0.7, 3.2], [-1.45, 0.84, 0.14, 0.76, 3.8], [-1.16, 0.8, 0.1, 0.79, 4]]);
  // A crease down the hood, a scoop, a seam round the trunk, and the filler cap.
  for (const s of SIDES) c.sweep(PAINT, [[s * 0.33, 0.905, 0.75], [s * 0.36, 0.905, 1.3], [s * 0.3, 0.845, 1.85]], 0.022);
  hull(c, PAINT, [[0.98, 0.1, 0.02, 0.905, 3], [1.05, 0.13, 0.045, 0.92, 3], [1.28, 0.15, 0.06, 0.915, 3.2], [1.33, 0.14, 0.05, 0.915, 3.2]]);
  c.box(RUBBER, [0, 0.925, 1.332], [0.24, 0.06, 0.012]);
  c.sweep(DARK, [[-0.6, 0.895, -1.25], [-0.62, 0.86, -1.7], [-0.5, 0.79, -1.98], [0.5, 0.79, -1.98], [0.62, 0.86, -1.7], [0.6, 0.895, -1.25]], 0.007, { sides: 5 });
  c.turn(CHROME, [[0, 0], [0.06, 0, 0.01], [0.055, 0.02, 0.008], [0, 0.026]], [-0.72, 0.835, -1.6]);
  // The cabin: a carpet, two bucket seats with headrests, a gear stick, and a bar behind.
  c.box(of('felt', 0x3a2f2c, 0.95), [0, 0.6, -0.26], [1.5, 0.05, 1.9], [0, 0, 0], 0.02);
  c.box(VINYL, [0, 0.72, -0.05], [0.24, 0.2, 1.2], [0, 0, 0], 0.06);
  c.sweep(CHROME, [[0, 0.8, 0.22], [0, 0.92, 0.2]], 0.012, { sides: 6 });
  c.ball(RED, [0, 0.95, 0.195], [0.036, 0.036, 0.036]);
  for (const s of SIDES) {
    cushion(c, CREAM, PIPING, [s * 0.47, 0.75, -0.12], [0.6, 0.17, 0.62], 0, 4);
    cushion(c, CREAM, PIPING, [s * 0.47, 1.05, -0.5], [0.58, 0.58, 0.15], -0.18, 4);
    cushion(c, CREAM, PIPING, [s * 0.47, 1.4, -0.57], [0.3, 0.15, 0.11], -0.18);
    for (const x of [-0.27, 0.27]) c.sweep(CREAM, [[s * 0.47 + x, 0.8, -0.38], [s * 0.47 + x, 1.05, -0.45], [s * 0.47 + x * 0.94, 1.28, -0.51]], 0.05);
    c.sweep(CHROME, [[s * 0.76, 0.8, -0.78], [s * 0.77, 1.2, -0.78], [s * 0.7, 1.36, -0.78], [s * 0.4, 1.39, -0.78], [0, 1.39, -0.78]], 0.036);
    // The windshield's frame. The glass is only a glint of light, as it always was.
    c.sweep(CHROME, [[s * 0.82, 0.86, 0.7], [s * 0.825, 1.15, 0.575], [s * 0.8, 1.41, 0.465], [s * 0.7, 1.43, 0.46], [0, 1.435, 0.455]], 0.026);
    if (c.fine) c.sweep(DARK, [[s * 0.15, 0.93, 0.7], [s * 0.35, 1.02, 0.655], [s * 0.6, 1.06, 0.635]], 0.009, { sides: 5 });
  }
  c.box(CHROME, [0, 1.36, 0.45], [0.24, 0.07, 0.03], [0.1, 0, 0], 0.013);
  // The dashboard, with two dials, a radio and knobs.
  c.box(DARK, [0, 0.95, 0.6], [1.56, 0.17, 0.25], [0, 0, 0], 0.07);
  for (const x of [0.38, 0.58]) {
    c.turn(CHROME, [[0, 0], [0.062, 0, 0.01], [0.058, 0.016, 0.006], [0.048, 0.01]], [x, 0.98, 0.475], [-Math.PI / 2, 0, 0]);
    c.turn(WHITE, [[0.048, 0.005], [0, 0.007]], [x, 0.98, 0.475], [-Math.PI / 2, 0, 0]);
    c.box(RED, [x + 0.01, 0.99, 0.464], [0.006, 0.05, 0.004], [0, 0, -0.5]);
  }
  c.box(CHROME, [-0.05, 0.96, 0.473], [0.22, 0.07, 0.014], [0, 0, 0], 0.006);
  c.box(AMBER, [-0.05, 0.965, 0.466], [0.12, 0.03, 0.01]);
  for (const x of [-0.14, 0.04]) c.ball(DARK, [x, 0.96, 0.462], [0.014, 0.014, 0.012]);
  c.box(DARK, [-0.48, 0.95, 0.472], [0.4, 0.09, 0.012], [0, 0, 0], 0.005);
  steering(c, [0.48, 1.07, 0.38], 0.2, -0.95, RUBBER, 0.25);
  // Chrome bumpers with overriders, a grille, lamps, and plates.
  for (const [z, w] of [[2.18, 1], [-2.16, -1]] as const) {
    c.sweep(CHROME, [[-0.9, 0.46, z - w * 0.2], [-0.78, 0.46, z - w * 0.02], [-0.4, 0.46, z + w * 0.03], [0.4, 0.46, z + w * 0.03], [0.78, 0.46, z - w * 0.02], [0.9, 0.46, z - w * 0.2]], 0.078, { flat: 0.6, up: [0, 0, 1] });
    for (const s of SIDES) c.ball(CHROME, [s * 0.36, 0.48, z + w * 0.05], [0.045, 0.095, 0.05]);
    c.box(w > 0 ? WHITE : YELLOW, [0, 0.46, z + w * 0.075], [0.36, 0.1, 0.012], [0, 0, 0], 0.005);
    if (c.fine) for (let i = 0; i < 5; i++) c.box(DARK, [-0.12 + i * 0.06, 0.46, z + w * 0.083], [0.032, 0.056, 0.006]);
  }
  c.box(RUBBER, [0, 0.66, 2.115], [0.72, 0.16, 0.06], [0, 0, 0], 0.025);
  c.sweep(CHROME, [[-0.37, 0.58, 2.145], [0.37, 0.58, 2.145], [0.37, 0.74, 2.125], [-0.37, 0.74, 2.125]], 0.016, { loop: true, steps: 8 });
  for (let i = 0; i < (c.fine ? 11 : 6); i++) c.box(CHROME, [-0.32 + (i / (c.fine ? 10 : 5)) * 0.64, 0.66, 2.145], [0.014, 0.15, 0.02], [-0.1, 0, 0]);
  for (const s of SIDES) {
    lamp(c, [s * 0.62, 0.7, 2.13], 0.18, LAMP);
    c.ball(AMBER, [s * 0.86, 0.66, 1.97], [0.05, 0.04, 0.07]);
    c.ball(CHROME, [s * 0.68, 0.68, -2.12], [0.185, 0.1, 0.05]);
    c.ball(TAIL, [s * 0.68, 0.68, -2.15], [0.16, 0.08, 0.045]);
    c.pipe(CHROME, [s * 0.5, 0.33, -2.12], 0.045, 0.034, 0.24, LENGTHWISE);
  }
  // A little lobster claw on the front of the hood.
  c.turn(CHROME, [[0, 0.84], [0.045, 0.85, 0.01], [0.02, 0.88, 0.01], [0.018, 0.93]], [0, 0, 1.86]);
  c.sweep(RED, [[0, 0.9, 1.86], [0, 0.96, 1.86], [0, 1.0, 1.86]], (t) => 0.024 + t * 0.022);
  c.sweep(RED, [[0.02, 0.99, 1.86], [0.07, 1.05, 1.86], [0.065, 1.11, 1.86], [0.02, 1.14, 1.86]], (t) => 0.042 * (1 - t * 0.7));
  c.sweep(RED, [[-0.015, 0.99, 1.86], [-0.055, 1.03, 1.86], [-0.055, 1.08, 1.86], [-0.025, 1.11, 1.86]], (t) => 0.03 * (1 - t * 0.65));
}

export const BODIES: Record<VehicleKind, (c: Clay) => void> = { kart, cart, car, trike, tub, basket };

// --- Wheels ---

/** How each one's wheels are made: a slick racing tire on a deep rim, a chunky one with spokes, a thin one on wires, or a little caster. */
const WHEEL_LOOK: Record<VehicleKind, 'slick' | 'chunky' | 'wires' | 'caster'> = { kart: 'slick', cart: 'chunky', car: 'chunky', trike: 'wires', tub: 'chunky', basket: 'caster' };

/** A wheel standing up, its axle along x, sized like WHEELS: a tire with rounded shoulders and tread, a rim, spokes and nuts. */
export const wheelOf = (kind: VehicleKind, r: number, wide: number) => (c: Clay): void => {
  const look = WHEEL_LOOK[kind];
  const w = wide / 2;
  const turn: Vec = [0, 0, Math.PI / 2];
  const rim = look === 'wires' ? 0.86 : look === 'caster' ? 0.72 : 0.62;
  const around = c.fine ? 44 : 18;
  const steps = Math.min(w * 0.7, r * 0.16);
  // On a lathe round y, then turned to lie along x.
  c.turn(TIRE, [[r * rim, -w * 0.82], [r * (rim + 0.06), -w * 0.98, 0.01], [r * 0.93, -w, steps * 0.6], [r, -w * 0.55, steps], [r, w * 0.55, steps], [r * 0.93, w, steps * 0.6], [r * (rim + 0.06), w * 0.98, 0.01], [r * rim, w * 0.82]], [0, 0, 0], turn, around);
  if (c.fine && look === 'chunky') {
    // Blocks of tread, two rows of them half a step apart.
    const blocks = 22;
    for (const s of SIDES) for (let i = 0; i < blocks; i++) {
      const a = ((i + (s > 0 ? 0.5 : 0)) / blocks) * Math.PI * 2;
      c.block(of('tire', 0x24272d, 0.9), [s * w * 0.42, Math.cos(a) * r * 0.99, Math.sin(a) * r * 0.99], [w * 0.75, r * 0.05, r * 0.17], [a, 0, 0]);
    }
  } else if (c.fine) {
    for (const x of look === 'slick' ? [-0.3, 0, 0.3] : [0]) c.ring(of('tire', 0x0e0f11, 0.9), [x * wide, 0, 0], r * 0.996, r * 0.012, turn);
  }
  if (look === 'slick') for (const s of SIDES) c.ring(TIRE_YELLOW, [s * w * 0.99, 0, 0], r * 0.8, r * 0.022, turn, [1, 0.5, 1]);
  if (look === 'chunky' && kind === 'car') for (const s of SIDES) c.ring(TIRE_WHITE, [s * w * 0.985, 0, 0], r * 0.78, r * 0.04, turn, [1, 0.4, 1]);
  const metal = kind === 'tub' ? BRASS : CHROME;
  if (look === 'wires' || kind === 'tub') {
    c.turn(metal, [[r * (rim - 0.1), -w * 0.8], [r * rim, -w * 0.85, 0.005], [r * rim, w * 0.85, 0.005], [r * (rim - 0.1), w * 0.8], [r * (rim - 0.1), -w * 0.8]], [0, 0, 0], turn, around);
    const spokes = c.fine ? 14 : 8;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      const lean = i % 2 ? 0.7 : -0.7;
      c.sweep(metal, [[lean * w * 0.75, Math.cos(a) * r * 0.1, Math.sin(a) * r * 0.1], [0, Math.cos(a) * r * (rim - 0.05), Math.sin(a) * r * (rim - 0.05)]], kind === 'tub' ? 0.014 : 0.0075, { sides: c.fine ? 6 : 4, steps: 2 });
    }
    c.turn(metal, [[0, -w * 1.1], [r * 0.08, -w * 1.1, 0.006], [r * 0.14, -w * 0.7, 0.008], [r * 0.14, w * 0.7, 0.008], [r * 0.08, w * 1.1, 0.006], [0, w * 1.1]], [0, 0, 0], turn);
    // A reflector, so you can see it turn.
    c.box(AMBER, [0, r * 0.45, 0], [0.012, r * 0.18, r * 0.1], [0, 0, 0], 0.005);
    return;
  }
  // A dish set into each side, with five fat spokes, nuts and a cap.
  for (const s of SIDES) {
    const face = s * w;
    const out: Vec = [0, 0, -s * Math.PI / 2];
    c.turn(metal, [[0, -w * 0.5], [r * rim * 0.72, -w * 0.45, 0.01], [r * rim * 0.9, -w * 0.06, 0.012], [r * (rim + 0.03), 0.004, 0.008], [r * (rim + 0.02), -w * 0.1]], [face, 0, 0], out, around);
    const spokes = look === 'caster' ? 3 : 5;
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2;
      const at = (d: number, x: number): Vec => [face + s * x, Math.cos(a) * r * rim * d, Math.sin(a) * r * rim * d];
      c.sweep(i || kind !== 'kart' ? metal : RED, [at(0.1, -w * 0.08), at(0.55, -w * 0.12), at(0.95, -w * 0.05)], r * (c.fine ? 0.085 : 0.1), { flat: 0.45, up: [1, 0, 0], steps: 3 });
      if (look !== 'caster') {
        const b = a + Math.PI / spokes;
        const n: Vec = [face - s * w * 0.35, Math.cos(b) * r * rim * 0.42, Math.sin(b) * r * rim * 0.42];
        if (c.fine) c.turn(STEEL, [[0.014, -0.02], [0.014, 0.014, 0.004], [0, 0.018]], n, out, 6);
      }
    }
    c.turn(kind === 'cart' ? PAINT_CAP : metal, [[r * rim * 0.24, -w * 0.3], [r * rim * 0.24, 0.0, 0.01], [r * rim * 0.12, 0.012, 0.01], [0, 0.014]], [face, 0, 0], out);
  }
};
const TIRE_YELLOW = of('tire', 0xffd42e, 0.45);
const TIRE_WHITE = of('tire', 0xffffff, 0.4);
const PAINT_CAP = of('gloss', 0xf4f6f8, 0.3);
