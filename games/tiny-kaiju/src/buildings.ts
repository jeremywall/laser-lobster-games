import * as THREE from 'three';
import { clamp } from './physics.ts';
import { picture, Sculpture } from './shapes.ts';
import { heightOf, isTall, strengthOf } from './town.ts';
import type { Building, Lot } from './town.ts';
import { FLOOR_HEIGHT, TALL } from './tuning.ts';

/** The town's buildings: each floor is one chunky block that can crack, drop and disappear by itself. */

const H = FLOOR_HEIGHT;
const GLASS = 0xbfe9ff;
const TRIM = 0xfff6e2;
const HOUSES = [0xffd97a, 0xff9f8a, 0x9fd8c4, 0xa9c4f5, 0xf5b6d2, 0xe9e2c4];
const ROOFS = [0xc9463a, 0x3f6fae, 0x8a5a3c, 0x3d8a72];
const SHOPS = [0xf6efe0, 0xffe0a8, 0xd9ecf2];
const AWNINGS = [0xe5484d, 0x2f9e8f, 0xf2902e, 0x6d5bd0];
const OFFICES = [0xc7d3dd, 0xe2c9a6, 0xb9cfc6, 0xd8b7ad];
const PANES = [0x4f86a8, 0x4a7d95, 0x5a8fa0, 0x5b7fae];

const pick = <T>(list: readonly T[], n: number): T => list[n % list.length]!;

/** The color its bits fly off in. */
export function wallColor(lot: Lot, i: number): number {
  switch (lot.kind) {
    case 'house': return pick(HOUSES, i);
    case 'shop': return pick(SHOPS, i);
    case 'barn': return 0xc93f38;
    case 'hall': return 0xeadfc6;
    case 'tower': return 0x6fb7d6;
    case 'office': return pick(OFFICES, i);
    case 'stadium': return 0xf0e6d2;
    case 'bridge': return 0xd9603f;
    case 'skyscraper': return 0x8fa9c8;
    default: return 0xf7f4ec;
  }
}

function windows(s: Sculpture, w: number, d: number, count: number, y: number, wide = 0.24, high = 0.32): void {
  for (let n = 0; n < count; n++) {
    const x = ((n + 0.5) / count - 0.5) * w * 0.92;
    s.box(TRIM, [x, y, d / 2 + 0.01], [wide + 0.09, high + 0.09, 0.04]).box(GLASS, [x, y, d / 2 + 0.03], [wide, high, 0.04]);
  }
  for (const side of [-1, 1]) s.box(TRIM, [side * (w / 2 + 0.01), y, 0], [0.04, high + 0.09, wide + 0.09]).box(GLASS, [side * (w / 2 + 0.03), y, 0], [0.04, high, wide]);
}

function floorShape(lot: Lot, was: number, i: number): THREE.BufferGeometry {
  const { w, d, kind } = lot;
  const s = new Sculpture();
  const wall = wallColor(lot, i);
  if (kind === 'stadium') return stadiumFloor(s, lot, was);
  if (kind === 'bridge') return bridgeDeck(s, lot);
  s.box(wall, [0, H / 2, 0], [w, H - 0.03, d]);
  if (kind === 'house') {
    if (was === 0) {
      s.box(0x8b6b4e, [0, 0.05, 0], [w + 0.07, 0.1, d + 0.07]);
      s.box(TRIM, [0, 0.3, d / 2 + 0.01], [0.34, 0.6, 0.04]).box(pick(ROOFS, i), [0, 0.28, d / 2 + 0.03], [0.26, 0.54, 0.04]);
      for (const x of [-0.42, 0.42]) s.box(TRIM, [x, 0.42, d / 2 + 0.01], [0.3, 0.36, 0.04]).box(GLASS, [x, 0.42, d / 2 + 0.03], [0.21, 0.27, 0.04]);
    } else windows(s, w, d, 3, H * 0.52);
  } else if (kind === 'shop') {
    if (was === 0) {
      s.box(GLASS, [-0.18, 0.32, d / 2 + 0.02], [w * 0.62, 0.42, 0.05]).box(0x5b4636, [0.5, 0.28, d / 2 + 0.02], [0.26, 0.54, 0.05]);
      const stripes = 6;
      for (let n = 0; n < stripes; n++) s.box(n % 2 ? 0xffffff : pick(AWNINGS, i), [((n + 0.5) / stripes - 0.5) * w, H * 0.86, d / 2 + 0.16], [w / stripes, 0.05, 0.4], [0.5, 0, 0]);
    } else windows(s, w, d, 3, H * 0.5);
    s.box(TRIM, [0, H - 0.05, 0], [w + 0.08, 0.08, d + 0.08]);
  } else if (kind === 'barn') {
    if (was === 0) {
      s.box(TRIM, [0, 0.33, d / 2 + 0.01], [1.1, 0.66, 0.04]).box(0x9c2f2a, [0, 0.31, d / 2 + 0.03], [0.98, 0.58, 0.04]);
      for (const turn of [0.53, -0.53]) s.box(TRIM, [0, 0.31, d / 2 + 0.05], [1.05, 0.06, 0.03], [0, 0, turn]);
    }
    for (const x of [-1.15, 1.15]) s.box(TRIM, [x, H / 2, d / 2 + 0.01], [0.36, 0.36, 0.04]).box(0x4a2a22, [x, H / 2, d / 2 + 0.03], [0.26, 0.26, 0.04]);
    for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(TRIM, [x * (w / 2), H / 2, z * (d / 2)], [0.1, H - 0.03, 0.1]);
  } else if (kind === 'office') {
    const pane = pick(PANES, i);
    if (was === 0) {
      s.box(TRIM, [0, 0.31, d / 2 + 0.01], [0.62, 0.62, 0.04]).box(pane, [0, 0.29, d / 2 + 0.03], [0.5, 0.54, 0.04]).box(0x4c5563, [0, 0.29, d / 2 + 0.05], [0.03, 0.54, 0.02]);
      s.box(pick(AWNINGS, i), [0, 0.66, d / 2 + 0.12], [0.86, 0.06, 0.28]);
      for (const x of [-0.5, 0.5]) s.box(pane, [x, 0.36, d / 2 + 0.02], [0.22, 0.34, 0.04]);
    } else {
      // A band of glass right round, with posts across it.
      s.box(pane, [0, H * 0.52, 0], [w + 0.03, H * 0.5, d + 0.03]);
      for (const x of [-0.5, -0.17, 0.17, 0.5]) s.box(wall, [x * w * 0.94, H * 0.52, 0], [0.07, H * 0.5, d + 0.06]);
      for (const z of [-0.33, 0, 0.33]) s.box(wall, [0, H * 0.52, z * d], [w + 0.06, H * 0.5, 0.07]);
      // Somebody's working late.
      if ((was + i) % 2) s.box(0xffe9a0, [(((was * 3 + i) % 3) - 1) * 0.44, H * 0.52, d / 2 + 0.025], [0.24, H * 0.4, 0.02]);
    }
    s.box(TRIM, [0, H - 0.04, 0], [w + 0.05, 0.06, d + 0.05]);
  } else if (kind === 'hall') {
    if (was === 0) {
      s.box(0xbfb49a, [0, 0.06, 0.06], [w + 0.14, 0.12, d + 0.2]).box(0x5b4636, [0, 0.36, d / 2 + 0.02], [0.36, 0.56, 0.05]);
      for (const x of [-0.6, -0.32, 0.32, 0.6]) s.tube(0xffffff, [x, H / 2, d / 2 + 0.08], [0.07, H - 0.06, 0.07], { sides: 8 });
    } else if (was === lot.floors - 1) {
      s.tube(0xffffff, [0, H * 0.5, d / 2 + 0.03], [0.3, 0.06, 0.3], { sides: 20, turn: [Math.PI / 2, 0, 0] });
      s.box(0x26343c, [0, H * 0.5 + 0.08, d / 2 + 0.08], [0.04, 0.18, 0.02]).box(0x26343c, [0.06, H * 0.5, d / 2 + 0.08], [0.14, 0.04, 0.02]);
      for (const x of [-0.55, 0.55]) s.box(GLASS, [x, H * 0.5, d / 2 + 0.02], [0.18, 0.34, 0.04]);
    } else windows(s, w, d, 4, H * 0.5, 0.18, 0.38);
    s.box(0xcdbf9f, [0, H - 0.05, 0], [w + 0.1, 0.09, d + 0.1]);
  } else {
    for (const x of [-1.1, -0.4, 0.4, 1.1]) s.box(was ? 0xf2b84b : 0x6aa9e0, [x, H * 0.5, d / 2 + 0.02], [0.2, 0.46, 0.04]).box(was ? 0xe5676b : 0x8bd3a0, [x, H * 0.62, d / 2 + 0.035], [0.12, 0.16, 0.04]);
    for (const x of [-0.75, 0.75]) s.box(0xd9d2c0, [x, H / 2, d / 2 + 0.05], [0.12, H - 0.03, 0.12]);
  }
  return s.shape();
}

/** One ring of the stadium: an oval drum of arches, with flags of color between them. */
function stadiumFloor(s: Sculpture, { w, d }: Lot, was: number): THREE.BufferGeometry {
  const [rx, rz] = [w / 2 - (was ? 0.07 : 0), d / 2 - (was ? 0.07 : 0)];
  s.tube(0xf0e6d2, [0, H / 2, 0], [rx, H - 0.03, rz], { sides: 28 }).tube(TRIM, [0, H - 0.05, 0], [rx + 0.05, 0.08, rz + 0.05], { sides: 28 });
  const arches = 16;
  for (let n = 0; n < arches; n++) {
    const a = ((n + 0.5) / arches) * Math.PI * 2;
    s.box(was ? pick(AWNINGS, n) : 0x5b5f7a, [Math.sin(a) * rx * 0.985, H * 0.42, Math.cos(a) * rz * 0.985], [0.34, H * 0.56, 0.09], [0, Math.atan2(Math.sin(a) / rx, Math.cos(a) / rz), 0]);
  }
  return s.shape();
}

/** The road over the river, on stone piers, low enough to hop onto. */
function bridgeDeck(s: Sculpture, { w, d }: Lot): THREE.BufferGeometry {
  s.box(0x5d6470, [0, H - 0.08, 0], [w, 0.14, d]).box(0xd9603f, [0, H - 0.2, 0], [w, 0.12, d + 0.06]);
  for (let n = -3; n <= 3; n++) s.box(0xf7e08a, [n * 0.7, H - 0.005, 0], [0.34, 0.012, 0.06]);
  for (const x of [-1.45, 1.45]) s.box(0xbfb49a, [x, (H - 0.2) / 2, 0], [0.5, H - 0.2, d - 0.1]);
  for (const x of [-1, 1]) s.box(0xbfb49a, [x * (w / 2 - 0.35), (H - 0.2) / 2, 0], [0.7, H - 0.2, d]);
  // Arches between the piers.
  for (const z of [-1, 1]) for (const x of [-0.75, 0.75]) s.box(0xd9603f, [x, H - 0.34, z * (d / 2 - 0.04)], [0.08, 0.5, 0.06], [0, 0, Math.sign(x) * -0.9]);
  return s.shape();
}

function roofShape(lot: Lot, i: number): THREE.BufferGeometry {
  const { w, d, kind } = lot;
  const s = new Sculpture();
  if (kind === 'house') {
    s.tent(pick(ROOFS, i * 3 + 1), [0, 0, 0], [w + 0.24, 0.6, d + 0.24]).box(0x9a5b45, [w * 0.28, 0.42, -0.2], [0.18, 0.5, 0.18]).box(TRIM, [w * 0.28, 0.68, -0.2], [0.24, 0.07, 0.24]);
  } else if (kind === 'shop') {
    s.box(0xb9c4c9, [0, 0.05, 0], [w + 0.04, 0.1, d + 0.04]).box(pick(AWNINGS, i), [0, 0.22, d / 2 - 0.05], [w + 0.08, 0.3, 0.1]);
    // What it sells, much too big.
    const what = i % 3;
    if (what === 0) s.ring(0xd99a5b, [0, 0.62, 0], 0.27, 0.15).ring(0xff8cc6, [0, 0.62, 0.05], 0.27, 0.13);
    else if (what === 1) s.tube(0xe0a458, [0, 0.42, 0], [0.24, 0.6, 0.24], { top: 0.02, turn: [Math.PI, 0, 0] }).ball(0xffc9de, [0, 0.82, 0], [0.29, 0.29, 0.29]).ball(0xe5484d, [0, 1.12, 0], [0.09, 0.09, 0.09]);
    else s.tube(0xffffff, [0, 0.4, 0], [0.26, 0.5, 0.26], { top: 1.1 }).ring(0xffffff, [0.36, 0.42, 0], 0.13, 0.045).tube(0x6b3f22, [0, 0.655, 0], [0.24, 0.02, 0.24]);
  } else if (kind === 'barn') {
    s.box(0x5f6b70, [0, 0.26, d * 0.42], [w + 0.2, 0.07, 0.62], [0.95, 0, 0]).box(0x5f6b70, [0, 0.26, -d * 0.42], [w + 0.2, 0.07, 0.62], [-0.95, 0, 0]);
    s.box(0xc93f38, [0, 0.24, 0], [w - 0.02, 0.48, d * 0.72]).tent(0x76848a, [0, 0.46, 0], [w + 0.22, 0.34, d * 0.74]);
  } else if (kind === 'office') {
    s.box(0x9aa5ad, [0, 0.04, 0], [w, 0.08, d]);
    // A water tank, a sign or a helicopter's landing spot.
    if (i % 3 === 0) s.tube(0x9a6b48, [0.3, 0.42, -0.25], [0.24, 0.42, 0.24], { sides: 12 }).tube(0x6b4a33, [0.3, 0.72, -0.25], [0.29, 0.2, 0.29], { top: 0, sides: 12 }).box(0xb9c4c9, [-0.35, 0.17, 0.1], [0.4, 0.2, 0.4]);
    else if (i % 3 === 1) s.box(pick(AWNINGS, i), [0, 0.42, d / 2 - 0.12], [w * 0.86, 0.44, 0.08]).box(0xffffff, [0, 0.42, d / 2 - 0.07], [w * 0.7, 0.1, 0.02]).box(0x4c5563, [-0.4, 0.14, d / 2 - 0.16], [0.05, 0.24, 0.05]).box(0x4c5563, [0.4, 0.14, d / 2 - 0.16], [0.05, 0.24, 0.05]);
    else s.tube(0x5d6470, [0, 0.1, 0], [0.52, 0.04, 0.52], { sides: 20 }).box(0xffffff, [-0.14, 0.125, 0], [0.07, 0.02, 0.44]).box(0xffffff, [0.14, 0.125, 0], [0.07, 0.02, 0.44]).box(0xffffff, [0, 0.125, 0], [0.24, 0.02, 0.07]);
  } else if (kind === 'stadium') {
    // The pitch is right at the top, so nobody who hops up there sinks into it, with a rim of seats all round.
    s.tube(0x63b356, [0, 0.01, 0], [w / 2 - 0.3, 0.03, d / 2 - 0.3], { sides: 28 });
    for (const x of [-0.72, -0.24, 0.24, 0.72]) s.box(0x74c566, [x, 0.03, 0], [0.24, 0.012, d - 1.1]);
    s.box(0xffffff, [0, 0.04, 0], [0.04, 0.012, d - 0.95]).ring(0xffffff, [0, 0.03, 0], 0.34, 0.02, [Math.PI / 2, 0, 0]);
    for (const x of [-1, 1]) s.box(0xffffff, [x * 1.08, 0.2, -0.26], [0.04, 0.36, 0.04]).box(0xffffff, [x * 1.08, 0.2, 0.26], [0.04, 0.36, 0.04]).box(0xffffff, [x * 1.08, 0.38, 0], [0.04, 0.04, 0.56]);
    const seats = 28;
    for (let n = 0; n < seats; n++) {
      const a = ((n + 0.5) / seats) * Math.PI * 2;
      const turn = Math.atan2(Math.sin(a) / w, Math.cos(a) / d);
      s.box(pick(AWNINGS, Math.floor(n / 2)), [Math.sin(a) * (w / 2 - 0.17), 0.13, Math.cos(a) * (d / 2 - 0.17)], [0.37, 0.3, 0.26], [0, turn, 0]);
    }
    for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(0x8b8f94, [x * w * 0.36, 0.6, z * d * 0.36], [0.06, 1, 0.06]).box(0xfff8d8, [x * w * 0.36, 1.12, z * d * 0.36], [0.34, 0.2, 0.08], [0, x * z * 0.8, 0]);
  } else if (kind === 'bridge') {
    // Two towers and the cables, along the edges so there's room to stand between them.
    for (const z of [-1, 1]) {
      const side = z * (d / 2 - 0.02);
      s.box(0xd9603f, [0, 0.16, side], [w - 0.1, 0.05, 0.05]);
      for (const x of [-1.45, 1.45]) s.box(0xd9603f, [x, 0.7, side], [0.2, 1.42, 0.14]).ball(0xf2b84b, [x, 1.46, side], [0.1, 0.1, 0.1]);
      const cable = (x: number) => (Math.abs(x) < 1.45 ? 0.3 + (x / 1.45) ** 2 * 1 : 1.3 - ((Math.abs(x) - 1.45) / 1.05) * 1.12);
      for (let x = -2.5; x < 2.49; x += 0.25) {
        const [from, to] = [cable(x), cable(x + 0.25)];
        s.box(0xf0b9a5, [x + 0.125, (from + to) / 2, side], [Math.hypot(0.25, to - from) + 0.02, 0.05, 0.05], [0, 0, Math.atan2(to - from, 0.25)]);
        s.box(0xf0b9a5, [x + 0.125, (from + to) / 4, side], [0.025, (from + to) / 2, 0.025]);
      }
    }
    for (const x of [-1.45, 1.45]) s.box(0xd9603f, [x, 1.3, 0], [0.16, 0.14, d - 0.1]);
  } else if (kind === 'hall') {
    s.tube(0x59a58e, [0, 0.12, 0], [0.62, 0.24, 0.62], { sides: 20 }).ball(0x59a58e, [0, 0.24, 0], [0.56, 0.5, 0.56]);
    s.tube(0x8b8f94, [0, 0.98, 0], [0.025, 0.6, 0.025], { sides: 6 }).box(0xe5484d, [0.18, 1.18, 0], [0.34, 0.2, 0.02]);
  } else {
    s.tent(0x5a6f8f, [0, 0, 0], [w + 0.2, 0.75, d + 0.24]);
  }
  return s.shape();
}

/** Our own skyscraper: three steps up, striped with windows, and a great big red ball on top. It's 7.2 m to the tip. */
function skyscraperShape(s: Sculpture, { w, d }: Lot): THREE.BufferGeometry {
  const [stone, pale, glass, gold] = [0x8fa9c8, 0xd5e2ee, 0x31567c, 0xf2b84b];
  s.box(0x5f748f, [0, 0.45, 0], [w, 0.9, d]).box(gold, [0, 0.93, 0], [w + 0.08, 0.08, d + 0.08]);
  for (const x of [-0.55, 0, 0.55]) s.box(gold, [x, 0.36, d / 2 + 0.01], [0.4, 0.66, 0.04]).box(0xffeeb0, [x, 0.33, d / 2 + 0.03], [0.3, 0.58, 0.04]);
  const steps = [{ y: 0.97, high: 2.5, size: 0.94 }, { y: 3.47, high: 1.75, size: 0.76 }, { y: 5.22, high: 0.85, size: 0.52 }];
  for (const { y, high, size } of steps) {
    const [wide, deep] = [w * size, d * size];
    s.box(stone, [0, y + high / 2, 0], [wide, high, deep]);
    // Rows of windows all the way round, and pale ribs up over them.
    for (let up = 0.2; up < high - 0.1; up += 0.3) s.box(glass, [0, y + up, 0], [wide + 0.03, 0.17, deep + 0.03]);
    const ribs = Math.round(wide / 0.34);
    for (let n = 0; n <= ribs; n++) s.box(pale, [(n / ribs - 0.5) * wide, y + high / 2, 0], [0.09, high, deep + 0.09]);
    const sides = Math.round(deep / 0.36);
    for (let n = 1; n < sides; n++) s.box(pale, [0, y + high / 2, (n / sides - 0.5) * deep], [wide + 0.09, high, 0.09]);
    s.box(gold, [0, y + high, 0], [wide + 0.12, 0.09, deep + 0.12]);
  }
  // A few lights on.
  for (const [x, up] of [[-0.42, 1.47], [0.2, 2.07], [0.45, 2.97], [-0.18, 2.67], [0.25, 4.27], [-0.3, 3.97]] as const) s.box(0xffe9a0, [x, up, (up > 3.4 ? 0.38 : 0.47) * d + 0.02], [0.16, 0.15, 0.03]);
  return s.tube(gold, [0, 6.3, 0], [0.3, 0.46, 0.3], { top: 0.35, sides: 8 }).tube(0xb9c4c9, [0, 6.65, 0], [0.05, 0.5, 0.05], { sides: 8 }).ball(0xe5484d, [0, 6.98, 0], [0.23, 0.23, 0.23]).shape();
}

/** The ones that come down all in one piece. */
function tallShape(lot: Lot): THREE.BufferGeometry {
  const s = new Sculpture();
  if (lot.kind === 'skyscraper') return skyscraperShape(s, lot);
  if (lot.kind === 'steeple') {
    const w = lot.w - 0.1;
    s.box(0xbfb49a, [0, 0.08, 0], [w + 0.12, 0.16, w + 0.12]).box(0xf7f4ec, [0, 1.3, 0], [w, 2.6, w]).box(0xd9d2c0, [0, 2.6, 0], [w + 0.12, 0.12, w + 0.12]);
    s.box(0x8b5a3c, [0, 0.42, w / 2 + 0.02], [0.4, 0.7, 0.05]).box(0x6aa9e0, [0, 1.35, w / 2 + 0.02], [0.24, 0.5, 0.05]);
    for (const [x, z, turn] of [[0, w / 2, 0], [w / 2, 0, Math.PI / 2], [-w / 2, 0, Math.PI / 2]] as const) s.box(0x4c5563, [x, 2.2, z], [0.42, 0.52, 0.06], [0, turn, 0]);
    s.ball(0xf2b84b, [0, 2.12, w / 2 + 0.02], [0.13, 0.16, 0.08]);
    s.tube(0x5a6f8f, [0, 3.35, 0], [0.8, 1.45, 0.8], { top: 0, sides: 4, turn: [0, Math.PI / 4, 0] }).ball(0xf2b84b, [0, 4.1, 0], [0.11, 0.11, 0.11]);
  } else {
    const wood = 0x9a6b48;
    for (const x of [-1, 1]) {
      for (const z of [-1, 1]) s.box(wood, [x * 0.42, 0.95, z * 0.42], [0.13, 1.95, 0.13], [z * 0.09, 0, -x * 0.09]);
      for (const turn of [0.75, -0.75]) s.box(0xb98a62, [0, 0.95, x * 0.42], [1.15, 0.07, 0.07], [0, 0, turn]).box(0xb98a62, [x * 0.42, 0.95, 0], [0.07, 0.07, 1.15], [turn, 0, 0]);
    }
    s.box(wood, [0, 1.92, 0], [1.25, 0.12, 1.25]).tube(0x6fb7d6, [0, 2.5, 0], [0.68, 1.06, 0.68], { sides: 18 });
    for (const y of [2.12, 2.5, 2.88]) s.ring(0x3f7f9e, [0, y, 0], 0.68, 0.035, [Math.PI / 2, 0, 0]);
    s.ball(0xffffff, [0, 2.5, 0.62], [0.27, 0.27, 0.1]).ball(0x6fb7d6, [0, 2.45, 0.7], [0.12, 0.15, 0.04]);
    s.tube(0xe5484d, [0, 3.3, 0], [0.82, 0.56, 0.82], { top: 0, sides: 18 }).ball(0xffffff, [0, 3.6, 0], [0.09, 0.09, 0.09]);
  }
  return s.shape();
}

/** Cracks, on see-through squares that wrap round a floor. */
const crackPicture = () => picture(256, 128, (g) => {
  g.clearRect(0, 0, 256, 128);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const lines = [[30, 0, 48, 34, 36, 62, 62, 96, 54, 128], [48, 34, 84, 46, 104, 38], [150, 128, 142, 92, 170, 66, 158, 30, 176, 0], [170, 66, 206, 78, 226, 70, 256, 88], [62, 96, 92, 104, 108, 128], [142, 92, 118, 80]];
  for (const [color, wide] of [['#ffffffb0', 15], ['#2b2320', 9]] as const) {
    g.strokeStyle = color;
    g.lineWidth = wide;
    for (const line of lines) {
      g.beginPath();
      for (let n = 0; n < line.length; n += 2) g.lineTo(line[n]!, line[n + 1]!);
      g.stroke();
    }
  }
});

/** Where the cracks go on each of the tall ones: how big, and how far up. */
const TALL_CRACKS = {
  steeple: { size: [1.04, 1.9, 1.04], y: 1.1 },
  tower: { size: [1.42, 1.1, 1.42], y: 2.45 },
  skyscraper: { size: [1.86, 2.4, 2.06], y: 2.2 },
} as const;

/** How see-through the skyscraper gets while you're behind it. */
const FADED = 0.38;

export function createTownKit() {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  const crackMap = crackPicture();
  const cracks = [0.75, 1].map((opacity) => new THREE.MeshBasicMaterial({ map: crackMap, transparent: true, opacity, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  const crackShape = new THREE.BoxGeometry(1, 1, 1);
  const glassy = new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true });
  const block = (shape: THREE.BufferGeometry, paint = material) => {
    const mesh = new THREE.Mesh(shape, paint);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };

  return {
    create(lot: Lot, i: number) {
      const group = new THREE.Group();
      group.position.set(lot.x, 0, lot.z);
      const tall = isTall(lot.kind);
      const overlay = (parent: THREE.Object3D, size: readonly [number, number, number], y: number) => {
        const mesh = new THREE.Mesh(crackShape, cracks[0]!);
        mesh.scale.set(...size);
        mesh.position.y = y;
        mesh.visible = false;
        parent.add(mesh);
        return mesh;
      };
      const blocks = Array.from({ length: lot.floors }, (_, was) => {
        const mesh = tall ? block(tallShape(lot), lot.kind === 'skyscraper' ? glassy : material) : block(floorShape(lot, was, i));
        const on = isTall(lot.kind) ? TALL_CRACKS[lot.kind] : { size: [lot.w + 0.1, H, lot.d + 0.12], y: H / 2 } as const;
        const crack = overlay(mesh, on.size, on.y);
        group.add(mesh);
        return { mesh, crack, y: was * H, vy: 0, hurt: 0, lean: 0 };
      });
      const roof = tall ? null : { mesh: block(roofShape(lot, i)), y: lot.floors * H, vy: 0 };
      if (roof) group.add(roof.mesh);
      let shake = 0;
      let bounce = 0;
      let falling = -1;
      const axis = new THREE.Vector3();

      /** Lets something above a popped floor drop onto what's below. */
      function drop(thing: { y: number; vy: number }, to: number, dt: number) {
        if (thing.y <= to) return;
        thing.vy -= 22 * dt;
        thing.y += thing.vy * dt;
        if (thing.y > to) return;
        thing.y = to;
        if (thing.vy < -1.5) bounce = 1;
        thing.vy = 0;
      }

      return {
        group,
        color: wallColor(lot, i),
        /** The skyscraper's so big that it goes see-through while your own monster's behind it. */
        fade(hidden: boolean, dt: number) {
          glassy.opacity += ((hidden ? FADED : 1) - glassy.opacity) * (1 - Math.exp(-9 * dt));
        },
        hit() { shake = 1; },
        show(b: Building, tough: number, dt: number, time: number) {
          shake = Math.max(0, shake - dt * 4);
          bounce = Math.max(0, bounce - dt * 5);
          const { fall } = b;
          group.visible = b.floors.length > 0 || fall !== null;
          if (!group.visible) return;
          const wobble = Math.sin(time * 55) * shake * 0.05;
          group.position.set(lot.x + wobble, 0, lot.z + wobble * 0.6);
          if (fall) {
            const { seconds } = TALL[lot.kind as keyof typeof TALL];
            falling = falling < 0 ? seconds - fall.left : falling + dt;
            const t = clamp(falling / seconds, 0, 1);
            // Slowly at first, as if it might not.
            group.quaternion.setFromAxisAngle(axis.set(Math.cos(fall.yaw), 0, -Math.sin(fall.yaw)), (Math.PI / 2) * (0.12 * t + 0.88 * t ** 3.2));
            return;
          }
          group.quaternion.identity();
          group.scale.set(1 + Math.sin(bounce * Math.PI) * 0.05, 1 - Math.sin(bounce * Math.PI) * 0.09, 1 + Math.sin(bounce * Math.PI) * 0.05);
          const strength = strengthOf(lot.kind, tough);
          for (const [was, one] of blocks.entries()) {
            const level = b.floors.findIndex((f) => f.was === was);
            one.mesh.visible = level >= 0;
            if (level < 0) continue;
            drop(one, tall ? 0 : level * H, dt);
            const share = b.floors[level]!.hurt / strength;
            one.lean += (share * (was % 2 ? -0.13 : 0.13) - one.lean) * Math.min(1, dt * 12);
            one.mesh.position.y = one.y;
            one.mesh.rotation.set(tall ? one.lean * 0.5 : 0, one.lean, 0);
            one.crack.visible = share > 0;
            one.crack.material = cracks[share > 0.5 ? 1 : 0]!;
          }
          if (!roof) return;
          drop(roof, heightOf(b), dt);
          roof.mesh.position.y = roof.y;
        },
        remove() {
          group.removeFromParent();
          for (const one of blocks) one.mesh.geometry.dispose();
          roof?.mesh.geometry.dispose();
        },
      };
    },
  };
}
export type BuildingModel = ReturnType<ReturnType<typeof createTownKit>['create']>;
