import * as THREE from 'three';
import { spotCode } from './cladding.ts';
import { FEATHERS } from './materials.ts';
import { onBody } from './sculpt.ts';
import type { Clay, Coat, Slice } from './sculpt.ts';
import type { Vec } from './shapes.ts';

/**
 * Fur and feathers: hundreds of little locks laid over a curved skin in rows, like tiles on a
 * roof, each overlapping the next. They're part of the model's one shape, so they cost triangles
 * but no draws. The lighter version has fewer, bigger ones.
 */

/** One lock or feather: where its root is, which way is out from the skin and which way it lies, its size, how far its tip lifts and curls out (shares of its length), and its color. */
export interface Tuft { at: Vec; out: Vec; way: Vec; long: number; wide: number; lift?: number; curl?: number; color?: number; shade?: number }

/** Fur is a pointed lock. A feather has a round end. A quill is a long flight feather, seen from both sides. */
export type TuftKind = 'fur' | 'feather' | 'quill';

/** Along each one: how far, how wide it is there, and how high its middle ridge is. It ends in a point at 1. */
const OUTLINES: Record<TuftKind, { full: readonly Vec[]; lighter: readonly Vec[] }> = {
  fur: { full: [[0, 0.6, 0.3], [0.45, 0.85, 0.4]], lighter: [[0, 0.8, 0.35]] },
  feather: { full: [[0, 0.5, 0.12], [0.4, 0.95, 0.2], [0.85, 0.8, 0.14]], lighter: [[0, 0.65, 0.15], [0.7, 1, 0.2]] },
  quill: { full: [[0, 0.4, 0.1], [0.25, 0.85, 0.14], [0.65, 1, 0.12], [0.92, 0.7, 0.06]], lighter: [[0, 0.5, 0.1], [0.75, 1, 0.1]] },
};

/** The feathers in the picture that are whole, not cut in two by its end: [across, along] where each one starts. */
const WHOLE: readonly (readonly [across: number, along: number])[] = Array.from({ length: FEATHERS.across * FEATHERS.along }, (_, i) => {
  const [column, row] = [i % FEATHERS.across, Math.floor(i / FEATHERS.across)];
  return [column / FEATHERS.across, (row + (column % 2) / 2) / FEATHERS.along] as const;
}).filter(([, along]) => along + 1 / FEATHERS.along <= 1);
/** How much of the picture of strands goes on one lock of fur: across it, and along it. */
const LOCK = { across: 0.15, along: 0.45 };
/** Which spot of its material's picture goes on the `i`th one, `x` across it (-1 to 1) and `y` along it: a feather gets a whole feather, and a lock its own few strands. */
export function spotFor(kind: TuftKind, i: number, x: number, y: number): number {
  const half = (x + 1) / 2;
  if (kind !== 'fur') {
    const [across, along] = WHOLE[(i * 5 + (i >> 3)) % WHOLE.length]!;
    return spotCode(along + (0.01 + y * 0.97) / FEATHERS.along, across + (0.04 + half * 0.92) / FEATHERS.across);
  }
  return spotCode(((i * 0.618) % 1) * (1 - LOCK.along) + y * LOCK.along, ((i * 0.382) % 1) * (1 - LOCK.across) + half * LOCK.across);
}

/** All of these as one shape, colored from dark at the root to light at the tip. */
export function tufts(kind: TuftKind, fine: boolean, list: readonly Tuft[]): THREE.BufferGeometry {
  const rows = OUTLINES[kind][fine ? 'full' : 'lighter'];
  const both = kind === 'quill';
  const each = rows.length * 3 + 1;
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const spots: number[] = [];
  const [out, way, side, spot, n] = Array.from({ length: 5 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  const tint = new THREE.Color();
  for (const [i, t] of list.entries()) {
    out.set(...t.out).normalize();
    way.set(...t.way);
    way.addScaledVector(out, -way.dot(out)).normalize();
    side.crossVectors(way, out);
    tint.set(t.color ?? 0xffffff).multiplyScalar(t.shade ?? 1);
    const { long, wide, lift = 0.12, curl = 0 } = t;
    for (const face of both ? [1, -1] : [1]) {
      const from = position.length / 3;
      const corner = (y: number, x: number, up: number) => {
        spot.set(...t.at).addScaledVector(way, y * long).addScaledVector(side, x * wide).addScaledVector(out, up * wide + (lift * y + curl * y * y) * long);
        n.copy(out).addScaledVector(side, Math.sign(x) * 0.55).addScaledVector(way, -0.35 * (lift + 2 * curl * y) + y * 0.15).multiplyScalar(face).normalize();
        position.push(spot.x, spot.y, spot.z);
        normal.push(n.x, n.y, n.z);
        const bright = (0.66 + 0.4 * y) * (x === 0 && both ? 1.12 : 1);
        spots.push(spotFor(kind, i, x, y));
        color.push(tint.r * bright, tint.g * bright, tint.b * bright);
      };
      for (const [y, w, ridge] of rows) for (const x of [-1, 0, 1]) corner(y, x * w, x === 0 ? ridge : 0);
      corner(1, 0, 0);
      const tri = (a: number, b: number, c: number) => index.push(from + a, ...(face > 0 ? [from + b, from + c] : [from + c, from + b]));
      for (let j = 0; j < rows.length - 1; j++) for (const i of [0, 1]) {
        const a = j * 3 + i;
        tri(a, a + 1, a + 4);
        tri(a, a + 4, a + 3);
      }
      const last = (rows.length - 1) * 3;
      tri(last, last + 1, each - 1);
      tri(last + 1, last + 2, each - 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('spot', new THREE.Float32BufferAttribute(spots, 1));
  g.setIndex(index);
  return g;
}

/** A curved skin: `u` goes round it, 0 to 1, and `v` along it the way its fur lies, 0 to 1. */
export type Skin = (u: number, v: number) => Vec;

/** The skin of a body made of slices, between two heights. */
export const skinOf = (slices: readonly Slice[], from: number, to: number, lift = 0): Skin =>
  (u, v) => onBody(slices, u * Math.PI * 2, from + (to - from) * v, lift);

/** The skin of a ball or an egg, its fur lying down it, or back along it toward -z. */
export const skinOfBall = ([x, y, z]: Vec, [w, h, d]: Vec, way: 'down' | 'back' = 'down'): Skin => (u, v) => {
  const [a, e] = [u * Math.PI * 2, v * Math.PI];
  const [r, c] = [Math.sin(e), Math.cos(e)];
  return way === 'down' ? [x + Math.sin(a) * r * w, y + c * h, z + Math.cos(a) * r * d] : [x + Math.sin(a) * r * w, y + Math.cos(a) * r * h, z + c * d];
};

/** A spot on a body lying along z, for one made of slices standing up. The way `lying` lays it down. */
export const laid = (skin: Skin): Skin => (u, v) => {
  const [x, y, z] = skin(u, v);
  return [x, -z, y];
};
/** Slices of a body lying along z, back to front, as [how far along, how wide, how high, how far up]: draw it with `LYING`. */
export const lying = (slices: readonly (readonly [z: number, wide: number, high: number, up: number])[]): Slice[] => slices.map(([z, wide, high, up]) => [z, wide, high, -up]);
/** Turned to lie along z, for `Clay.body`. */
export const LYING = { turn: [Math.PI / 2, 0, 0] as Vec };

export interface Pelt {
  kind: TuftKind;
  skin: Skin;
  /** How long and wide each one is, how far apart they are round it, and from one row to the next. */
  long: number;
  wide: number;
  gap?: number;
  step?: number;
  lift?: number;
  curl?: number;
  /** How uneven it is, 0 to 1. */
  messy?: number;
  /** Leaves out the ones that start here. */
  skip?(at: Vec, u: number, v: number): boolean;
  /** The color of one that starts here, instead of the coat's. */
  color?(at: Vec, u: number, v: number, random: number): number;
}

/** The same numbers every time, so a model is the same every time it's made. */
function dice(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

/** The rows of tufts that cover a skin. */
export function rowsOf(fine: boolean, { skin: drawn, long, wide, gap = wide * 1.7, step = long * 0.58, lift = 0.12, curl = 0, messy = 0.3, skip, color }: Pelt): Tuft[] {
  // The lighter version has fewer of them, each a bit bigger.
  const grow = fine ? 1 : 1.7;
  const random = dice(4711);
  const list: Tuft[] = [];
  // Evenly along the skin itself, so a blunt end is covered as closely as a straight side.
  const marks = [0];
  let before = drawn(0.25, 0);
  for (let i = 1; i <= 48; i++) {
    const next = drawn(0.25, i / 48);
    marks.push(marks[i - 1]! + Math.hypot(next[0] - before[0], next[1] - before[1], next[2] - before[2]));
    before = next;
  }
  const length = marks[48]!;
  const skin: Skin = (u, v) => {
    const far = v * length;
    let i = 1;
    while (i < 48 && marks[i]! < far) i++;
    return drawn(u, (i - 1 + Math.min(1, (far - marks[i - 1]!) / (marks[i]! - marks[i - 1]! || 1))) / 48);
  };
  const rows = Math.max(2, Math.round(length / (step * grow)));
  const [a, b, out, fall] = Array.from({ length: 4 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  for (let j = 0; j < rows; j++) {
    const v = (j + 0.35) / rows;
    let round = 0;
    before = skin(0, v);
    for (let i = 1; i <= 16; i++) {
      const next = skin(i / 16, v);
      round += Math.hypot(next[0] - before[0], next[1] - before[1], next[2] - before[2]);
      before = next;
    }
    const count = Math.max(3, Math.round(round / (gap * grow)));
    const ring = [0, 0.25, 0.5, 0.75].map((u) => skin(u, v));
    const middle = [0, 1, 2].map((k) => ring.reduce((sum, p) => sum + p[k]! / 4, 0)) as Vec;
    for (let i = 0; i < count; i++) {
      // Every other row is half a step over, so they overlap like tiles.
      const [r1, r2, r3] = [random(), random(), random()];
      const u = ((i + (j % 2) / 2 + (r1 - 0.5) * messy) / count + 1) % 1;
      const vv = Math.min(0.995, Math.max(0.005, v + ((r2 - 0.5) * messy) / rows));
      const at = skin(u, vv);
      if (skip?.(at, u, vv)) continue;
      const [p, q, s, t] = [skin((u + 0.004) % 1, vv), skin((u + 0.996) % 1, vv), skin(u, Math.min(1, vv + 0.004)), skin(u, Math.max(0, vv - 0.004))];
      a.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
      b.set(s[0] - t[0], s[1] - t[1], s[2] - t[2]);
      out.crossVectors(b, a);
      if (out.lengthSq() < 1e-16 || b.lengthSq() < 1e-16) continue;
      // Away from the middle, whichever way round the skin was given.
      if (out.x * (at[0] - middle[0]) + out.y * (at[1] - middle[1]) + out.z * (at[2] - middle[2]) < 0) out.negate();
      const turn = (r3 - 0.5) * messy;
      b.normalize().addScaledVector(a.normalize(), turn);
      // It follows the skin as it curves away, instead of sticking out straight.
      const reach = long * grow ** 0.8 * (1 + (r1 - 0.5) * messy);
      const over = skin(u, Math.min(1, vv + reach / length));
      const bend = Math.max(-0.7, Math.min(0, fall.set(over[0] - at[0], over[1] - at[1], over[2] - at[2]).dot(out.normalize()) / reach));
      list.push({
        at, out: out.toArray() as Vec, way: b.toArray() as Vec, long: reach, wide: wide * grow * 0.95, lift, curl: curl + bend * 0.85,
        color: color?.(at, u, vv, r3), shade: 1 + (r2 - 0.5) * messy * 0.7,
      });
    }
  }
  return list;
}

/** Covers a skin in fur or feathers. */
export function cover(c: Clay, paint: Coat, pelt: Pelt): void {
  const list = rowsOf(c.fine, pelt);
  if (list.length > 0) c.add(tufts(pelt.kind, c.fine, list), pelt.color ? { ...paint, color: 0xffffff } : paint);
}
