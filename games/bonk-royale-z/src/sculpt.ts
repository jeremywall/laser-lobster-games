import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { cladMaterial, spotStuff, stuffCode } from './cladding.ts';
import type { Grain } from './cladding.ts';
import type { Detail } from './detail.ts';
import { litMaterial } from './lighting.ts';
import { recipeOf } from './materials.ts';
import type { Material } from './materials.ts';
import type { Vec } from './shapes.ts';

/**
 * The tools for making detailed models: smooth curved bodies, beveled boxes and rods, sweeps along
 * a curve, and `Clay`, which joins all the bits of a model into one shape with its colors painted
 * on its corners, so a model with hundreds of bits is a single draw.
 *
 * A model is written once and built twice, full and lighter: `Clay` gives the curves and bevels
 * fewer sides in the lighter one, and `clay.fine` is false there, for leaving out stitches and
 * screws. The simple version is put together from the old simple shapes with `add`.
 */

// --- Coats: what a bit is painted with ---

/** A color, or the name of one to be filled in later from a palette (`tinted`), with how it shines and what it's made of. Without that it's `plain`. */
export interface Coat { color: number | string; rough: number; metal: number; glow: number; stuff?: Material }

export const coat = (color: number | string, rough = 0.7, metal = 0, glow = 0): Coat => ({ color, rough, metal, glow });

/** A coat that says what it's made of too (see materials.ts), such as `of('leather', 0x2f2822, 0.62)`. At Low only the coat shows. */
export const of = (stuff: Material, color: number | string, rough = 0.7, metal = 0, glow = 0): Coat => ({ color, rough, metal, glow, stuff });

let claySurface: THREE.MeshStandardMaterial | null = null;
/**
 * The one material every joined model shares. Its color, roughness, metal and glow, and what it's
 * made of, come from the shape's own corners (the `color` and `finish` attributes), so skin, cloth
 * and steel are one draw. The pictures of each are laid on by cladding.ts.
 */
export function clayMaterial(): THREE.MeshStandardMaterial {
  return claySurface ??= cladMaterial(litMaterial({ vertexColors: true }));
}

// --- Shapes ---

/**
 * A smooth skin over a grid: `at(u, v)` says where each corner is, u from 0 to 1 round it and v
 * from 0 to 1 along it. The normals come from the neighbors, so any curve is lit smoothly. `loop`
 * joins u's two ends.
 */
export function surface(around: number, rows: number, at: (u: number, v: number) => Vec, loop = true): THREE.BufferGeometry {
  const wide = around + 1;
  const spots: Vec[] = [];
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= around; i++) spots.push(at(loop && i === around ? 0 : i / around, j / rows));
  const position = new Float32Array(spots.length * 3);
  const normal = new Float32Array(spots.length * 3);
  const spot = (i: number, j: number) => spots[j * wide + i]!;
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= around; i++) {
      const k = (j * wide + i) * 3;
      const here = spot(i, j);
      position.set(here, k);
      const left = loop ? spot(i === 0 ? around - 1 : i - 1, j) : spot(Math.max(0, i - 1), j);
      const right = loop ? spot(i === around ? 1 : i + 1, j) : spot(Math.min(around, i + 1), j);
      let ax = right[0] - left[0], ay = right[1] - left[1], az = right[2] - left[2];
      const below = spot(i, Math.max(0, j - 1));
      const above = spot(i, Math.min(rows, j + 1));
      const bx = above[0] - below[0], by = above[1] - below[1], bz = above[2] - below[2];
      if (Math.hypot(ax, ay, az) < 1e-6) {
        // At a closed end every corner of the ring is the same spot: go round the next ring instead.
        const next = j === 0 ? 1 : rows - 1;
        const [l, r] = [spot(i === 0 ? around - 1 : i - 1, next), spot(i === around ? 1 : i + 1, next)];
        [ax, ay, az] = [r[0] - l[0], r[1] - l[1], r[2] - l[2]];
        // Straight out of the end.
        const [m, o] = [spot(0, next), spot(Math.floor(around / 2), next)];
        const [ex, ey, ez] = [here[0] - (m[0] + o[0]) / 2, here[1] - (m[1] + o[1]) / 2, here[2] - (m[2] + o[2]) / 2];
        const e = Math.hypot(ex, ey, ez);
        if (e > 1e-6) {
          normal.set([ex / e, ey / e, ez / e], k);
          continue;
        }
      }
      const [nx, ny, nz] = [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
      const n = Math.hypot(nx, ny, nz) || 1;
      normal.set([nx / n, ny / n, nz / n], k);
    }
  }
  // Where a grid is pinched to a point at its side there's no way to tell which way it faces: go by the nearest spot that knows.
  for (let k = 0; k < normal.length; k += 3) {
    if (Math.hypot(normal[k]!, normal[k + 1]!, normal[k + 2]!) > 0.5) continue;
    const [i, j] = [(k / 3) % wide, Math.floor(k / 3 / wide)];
    let best: number | null = null;
    for (let step = 1; step < wide && best === null; step++) {
      for (const n of [i - step, i + step]) {
        const m = (j * wide + n) * 3;
        if (n >= 0 && n < wide && Math.hypot(normal[m]!, normal[m + 1]!, normal[m + 2]!) > 0.5) best = m;
      }
    }
    normal.set(best === null ? [0, 1, 0] : [normal[best]!, normal[best + 1]!, normal[best + 2]!], k);
  }
  const index: number[] = [];
  const same = (a: number, b: number) => Math.hypot(spots[a]![0] - spots[b]![0], spots[a]![1] - spots[b]![1], spots[a]![2] - spots[b]![2]) < 1e-7;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < around; i++) {
      const [a, b, c, d] = [j * wide + i, j * wide + i + 1, (j + 1) * wide + i, (j + 1) * wide + i + 1];
      // At a closed end there's only half of each square.
      if (!same(a, b)) index.push(a, b, d);
      if (!same(c, d)) index.push(a, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}

/** A slice of a curved body: how high it is, how wide and deep, how far its middle is moved forward (z) and sideways (x), and how square it is (2 is an oval, 4 nearly a box). */
export type Slice = [y: number, wide: number, deep: number, z?: number, x?: number, square?: number];

/** Smoothly through four numbers in a row, `t` of the way from the second to the third. */
const through = (a: number, b: number, c: number, d: number, t: number) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** The slice `v` (0 to 1) of the way up through `slices`, bottom first. */
export function sliceAt(slices: readonly Slice[], v: number): Required<Slice> {
  const s = Math.min(slices.length - 1.000001, Math.max(0, v * (slices.length - 1)));
  const i = Math.floor(s);
  const t = s - i;
  const get = (n: number, k: number) => slices[Math.max(0, Math.min(slices.length - 1, n))]![k] ?? (k === 5 ? 2 : 0);
  const at = (k: number) => through(get(i - 1, k), get(i, k), get(i + 1, k), get(i + 2, k), t);
  // Heights go straight from one to the next, so a slice can be looked up by its height.
  const y = get(i, 0) + (get(i + 1, 0) - get(i, 0)) * t;
  return [y, Math.max(0, at(1)), Math.max(0, at(2)), at(3), at(4), at(5)];
}

const power = (n: number, p: number) => Math.sign(n) * Math.abs(n) ** p;

/** A spot on a curved body: `turn` round it from the front (+z) toward +x, at a slice, `lift` out from the skin. */
function onSlice([y, wide, deep, z, x, square]: Required<Slice>, turn: number, lift = 0): Vec {
  const p = 2 / square;
  return [x + (wide + lift) * power(Math.sin(turn), p), y, z + (deep + lift) * power(Math.cos(turn), p)];
}

/** A spot on a curved body's skin, `turn` round from the front at height `y`, `lift` out from it. For seams, pockets and buttons. */
export function onBody(slices: readonly Slice[], turn: number, y: number, lift = 0): Vec {
  let i = 0;
  const up = slices.at(-1)![0] > slices[0]![0];
  while (i < slices.length - 2 && (up ? slices[i + 1]![0] < y : slices[i + 1]![0] > y)) i++;
  const [from, to] = [slices[i]![0], slices[i + 1]![0]];
  return onSlice(sliceAt(slices, (i + Math.max(0, Math.min(1, (y - from) / (to - from)))) / (slices.length - 1)), turn, lift);
}

/** Smooth curves turned on a lathe, with neat rounded corners: [how far out, how far along, how much the corner's rounded off]. */
export type Turning = [out: number, along: number, round?: number];

/** The outline of something turned, with its corners rounded off in `steps` bits and the right normal at each spot, so flat parts look flat. */
function outlineOf(profile: readonly Turning[], steps: number): { r: number; y: number; nr: number; ny: number }[] {
  const out: { r: number; y: number; nr: number; ny: number }[] = [];
  const face = (a: Turning, b: Turning): [number, number] => {
    const [dr, dy] = [b[0] - a[0], b[1] - a[1]];
    const n = Math.hypot(dr, dy) || 1;
    return [dy / n, -dr / n];
  };
  profile.forEach((p, i) => {
    const before = profile[i - 1];
    const after = profile[i + 1];
    if (!before || !after) {
      const [nr, ny] = before ? face(before, p) : face(p, after!);
      out.push({ r: p[0], y: p[1], nr, ny });
      return;
    }
    const [n1, n2] = [face(before, p), face(p, after)];
    const [l1, l2] = [Math.hypot(p[0] - before[0], p[1] - before[1]), Math.hypot(after[0] - p[0], after[1] - p[1])];
    const cut = Math.min(p[2] ?? 0, l1 / 2, l2 / 2);
    if (cut <= 0) {
      out.push({ r: p[0], y: p[1], nr: n1[0], ny: n1[1] }, { r: p[0], y: p[1], nr: n2[0], ny: n2[1] });
      return;
    }
    const a = [p[0] + ((before[0] - p[0]) / l1) * cut, p[1] + ((before[1] - p[1]) / l1) * cut] as const;
    const b = [p[0] + ((after[0] - p[0]) / l2) * cut, p[1] + ((after[1] - p[1]) / l2) * cut] as const;
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const [u, v, w] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      const [nr, ny] = [n1[0] * (1 - t) + n2[0] * t, n1[1] * (1 - t) + n2[1] * t];
      const n = Math.hypot(nr, ny) || 1;
      out.push({ r: a[0] * u + p[0] * v + b[0] * w, y: a[1] * u + p[1] * v + b[1] * w, nr: nr / n, ny: ny / n });
    }
  });
  return out;
}

/** Something turned on a lathe round the y axis, its profile going from the bottom up. */
export function turned(profile: readonly Turning[], around: number, steps: number): THREE.BufferGeometry {
  const line = outlineOf(profile, steps);
  const wide = around + 1;
  const position: number[] = [];
  const normal: number[] = [];
  for (const { r, y, nr, ny } of line) {
    for (let i = 0; i <= around; i++) {
      const a = i === around ? 0 : (i / around) * Math.PI * 2;
      position.push(Math.sin(a) * r, y, Math.cos(a) * r);
      normal.push(Math.sin(a) * nr, ny, Math.cos(a) * nr);
    }
  }
  const index: number[] = [];
  for (let j = 0; j < line.length - 1; j++) {
    const [p, q] = [line[j]!, line[j + 1]!];
    if (Math.hypot(p.r - q.r, p.y - q.y) < 1e-7) continue;
    for (let i = 0; i < around; i++) {
      const [a, b, c, d] = [j * wide + i, j * wide + i + 1, (j + 1) * wide + i, (j + 1) * wide + i + 1];
      if (p.r > 1e-7) index.push(a, b, d);
      if (q.r > 1e-7) index.push(a, d, c);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}

/** An outline with its corners rounded off by `round`, for `Clay.plate`. */
function rounded(points: readonly (readonly [number, number])[], round: number, steps: number): THREE.Shape {
  const shape = new THREE.Shape();
  points.forEach((p, i) => {
    const before = points[(i + points.length - 1) % points.length]!;
    const after = points[(i + 1) % points.length]!;
    const [l1, l2] = [Math.hypot(p[0] - before[0], p[1] - before[1]), Math.hypot(after[0] - p[0], after[1] - p[1])];
    const cut = Math.min(round, l1 * 0.45, l2 * 0.45);
    const a = [p[0] + ((before[0] - p[0]) / l1) * cut, p[1] + ((before[1] - p[1]) / l1) * cut] as const;
    const b = [p[0] + ((after[0] - p[0]) / l2) * cut, p[1] + ((after[1] - p[1]) / l2) * cut] as const;
    if (i === 0) shape.moveTo(...a);
    else shape.lineTo(...a);
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const [u, v, w] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      shape.lineTo(a[0] * u + p[0] * v + b[0] * w, a[1] * u + p[1] * v + b[1] * w);
    }
  });
  shape.closePath();
  return shape;
}

/**
 * A box with its edges cut off, for the map's things, which there are hundreds of: 44 triangles
 * where a rounded one takes at least 108. The light still rolls round its edges.
 */
export function bevelBox([w, h, d]: Vec, bevel = Math.min(w, h, d) * 0.18): THREE.BufferGeometry {
  const half: Vec = [w / 2, h / 2, d / 2];
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  // Three spots at each corner of the box, one on each face that meets there.
  const corner = (sx: number, sy: number, sz: number, face: number) => ((sx > 0 ? 4 : 0) + (sy > 0 ? 2 : 0) + (sz > 0 ? 1 : 0)) * 3 + face;
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    for (let face = 0; face < 3; face++) {
      const s: Vec = [sx, sy, sz];
      for (let k = 0; k < 3; k++) {
        position.push(s[k]! * (half[k]! - (k === face ? 0 : bevel)));
        normal.push(k === face ? s[k]! : 0);
      }
    }
  }
  /** One triangle, turned so it faces away from the middle. */
  const tri = (a: number, b: number, c: number) => {
    const [p, q, r] = [a, b, c].map((i) => new THREE.Vector3().fromArray(position, i * 3)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3];
    const out = q.clone().sub(p).cross(r.clone().sub(p)).dot(p.clone().add(q).add(r)) > 0;
    index.push(a, ...(out ? [b, c] : [c, b]));
  };
  const S = [-1, 1];
  for (const s of S) {
    for (let face = 0; face < 3; face++) {
      const at = (u: number, v: number) => corner(...([0, 1, 2].map((k) => (k === face ? s : k === (face + 1) % 3 ? u : v)) as Vec), face);
      tri(at(-1, -1), at(1, -1), at(1, 1));
      tri(at(-1, -1), at(1, 1), at(-1, 1));
    }
  }
  // The strip along each edge, between the two faces that meet there.
  for (let axis = 0; axis < 3; axis++) {
    const [f, g] = [(axis + 1) % 3, (axis + 2) % 3];
    for (const u of S) for (const v of S) {
      const at = (end: number, face: number) => corner(...([0, 1, 2].map((k) => (k === axis ? end : k === f ? u : v)) as Vec), face);
      tri(at(-1, f), at(1, f), at(1, g));
      tri(at(-1, f), at(1, g), at(-1, g));
    }
  }
  for (const x of S) for (const y of S) for (const z of S) tri(corner(x, y, z, 0), corner(x, y, z, 1), corner(x, y, z, 2));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setIndex(index);
  return g;
}

// --- Clay: joining it all up ---

/** Where each corner is in its own bit's grain (x, y, z), and how much it shows (w). No two bits have the same grain. */
function grainOf(shape: THREE.BufferGeometry, size: Vec, amount: number, bit: number): THREE.BufferAttribute {
  const at = shape.getAttribute('position');
  shape.computeBoundingBox();
  const across = shape.boundingBox!.getSize(new THREE.Vector3()).toArray().map((n, k) => n * Math.abs(size[k]!));
  const longest = across.indexOf(Math.max(...across));
  const out = new Float32Array(at.count * 4);
  for (let i = 0; i < at.count; i++) {
    for (let k = 0; k < 3; k++) out[i * 4 + k] = at.getComponent(i, k) * size[k]! * (amount > 0 && k === longest ? 1.2 : amount > 0 ? 14 : 5) + ((bit * (k + 3) * 1.37) % 17);
    out[i * 4 + 3] = Math.abs(amount);
  }
  return new THREE.BufferAttribute(out, 4);
}

/** Which way a shape is longest: along x, y or z. */
function longestWay(shape: THREE.BufferGeometry): Grain {
  shape.computeBoundingBox();
  const { x, y, z } = shape.boundingBox!.getSize(new THREE.Vector3());
  shape.boundingBox = null;
  return z >= x && z >= y ? 2 : y >= x ? 1 : 0;
}

/** Which bones a spot on the body moves with, and how much of each. */
export type Bind = (x: number, y: number, z: number) => readonly (readonly [bone: number, share: number])[];

/** A finished model: one shape, and which of its corners take which named color. */
export interface Sculpture {
  shape: THREE.BufferGeometry;
  named: { name: string; from: number; count: number }[];
}

export class Clay {
  readonly detail: Detail;
  /** Whether the smallest bits are worth modeling: stitches, screws, knurls. Only in the full version. */
  readonly fine: boolean;
  /** What the next bits move with, on a model with bones. */
  bind: Bind | null = null;
  /**
   * How much the next bits show their grain, on the map's things (see scenery.ts): over 0 it runs
   * along each bit's longest way, as in wood, and under 0 it's blotchy, as in stone. Null leaves it out.
   * A bit whose coat doesn't say what it's made of goes by it: wood, bark from 0.5 up, or stone.
   */
  grain: number | null = null;
  private bits: THREE.BufferGeometry[] = [];
  private named: Sculpture['named'] = [];
  private corners = 0;

  /** `smooth` is how many sides round things get, against the usual: less for something seen from further off. */
  private smooth: number;

  constructor(detail: Detail, smooth = 1) {
    this.detail = detail;
    this.smooth = smooth;
    this.fine = detail === 'full';
  }

  /** How many sides something round needs, by how big it is. */
  sides(radius: number): number {
    const full = Math.max(7, Math.round(Math.min(42 * this.smooth, 8 + 220 * radius * this.smooth)));
    return this.fine ? full : Math.max(6, Math.round(full * 0.5));
  }

  private get bevels(): number {
    return this.fine ? 2 : 1;
  }

  /** Adds any shape, sized, then turned, then moved into place. A negative size mirrors it. */
  add(shape: THREE.BufferGeometry, paint: Coat, at: Vec = [0, 0, 0], size: Vec = [1, 1, 1], turn: Vec = [0, 0, 0], order: THREE.EulerOrder = 'XYZ'): this {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', shape.getAttribute('position').clone());
    g.setAttribute('normal', shape.getAttribute('normal').clone());
    const count = g.getAttribute('position').count;
    const index = shape.index ? Array.from(shape.index.array) : Array.from({ length: count }, (_, i) => i);
    if (size[0] * size[1] * size[2] < 0) for (let i = 0; i < index.length; i += 3) [index[i], index[i + 1]] = [index[i + 1]!, index[i]!];
    g.setIndex(index);
    g.applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn, order)), new THREE.Vector3(...size),
    ));
    const color = new THREE.Color(typeof paint.color === 'number' ? paint.color : 0xffffff);
    const colors = new Float32Array(count * 3);
    /** A shape with colors of its own, such as leaves, keeps them, under the coat's. */
    const own = shape.getAttribute('color');
    const finish = new Float32Array(count * 4);
    const grain = this.grain ?? 0;
    const stuff = paint.stuff ?? (grain >= 0.5 ? 'bark' : grain > 0 ? 'timber' : grain < 0 ? 'stone' : 'plain');
    const code = stuffCode(stuff, recipeOf(stuff)?.grain ? longestWay(g) : 2);
    /** Fur and feathers say which spot of the picture goes on each corner (see pelt.ts). */
    const spots = stuff === 'plain' ? undefined : shape.getAttribute('spot');
    for (let i = 0; i < count; i++) {
      color.toArray(colors, i * 3);
      if (own) for (let k = 0; k < 3; k++) colors[i * 3 + k]! *= own.getComponent(i, k);
      finish.set([paint.rough, paint.metal, paint.glow, spots ? spotStuff(stuff, spots.getX(i)) : code], i * 4);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    g.setAttribute('finish', new THREE.BufferAttribute(finish, 4));
    if (this.bind) {
      const spots = g.getAttribute('position');
      const bones = new Uint16Array(count * 4);
      const shares = new Float32Array(count * 4);
      for (let i = 0; i < count; i++) {
        this.bind(spots.getX(i), spots.getY(i), spots.getZ(i)).forEach(([bone, share], n) => {
          bones[i * 4 + n] = bone;
          shares[i * 4 + n] = share;
        });
      }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(shares, 4));
    }
    if (this.grain !== null) g.setAttribute('grain', grainOf(shape, size, this.grain, this.bits.length));
    if (typeof paint.color === 'string') this.named.push({ name: paint.color, from: this.corners, count });
    this.corners += count;
    this.bits.push(g);
    return this;
  }

  /** A box with rounded edges. One too thin for its edges to show, such as a stitch, is left plain. */
  box(paint: Coat, at: Vec, size: Vec, turn: Vec = [0, 0, 0], round = Math.min(...size) * 0.22): this {
    const thin = Math.min(...size);
    if (thin < (this.fine ? 0.0065 : 0.013)) return this.add(new THREE.BoxGeometry(...size), paint, at, [1, 1, 1], turn);
    return this.add(new RoundedBoxGeometry(...size, this.fine && thin > 0.03 ? 2 : 1, Math.min(round, thin * 0.499)), paint, at, [1, 1, 1], turn);
  }

  /** A box with its edges cut off, for the map's things. In the lighter version one too thin for that to show is left plain. */
  block(paint: Coat, at: Vec, size: Vec, turn: Vec = [0, 0, 0], bevel?: number, order: THREE.EulerOrder = 'YXZ'): this {
    const plain = Math.min(...size) < (this.fine ? 0.021 : 0.2);
    return this.add(plain ? new THREE.BoxGeometry(...size) : bevelBox(size, bevel), paint, at, [1, 1, 1], turn, order);
  }

  /** A smooth ball or egg. */
  ball(paint: Coat, at: Vec, size: Vec, turn: Vec = [0, 0, 0]): this {
    const around = this.sides(Math.max(...size));
    return this.add(new THREE.SphereGeometry(1, around, Math.max(4, Math.round(around * 0.5))), paint, at, size, turn);
  }

  /** Something turned on a lathe, its profile going up the y axis. */
  turn(paint: Coat, profile: readonly Turning[], at: Vec = [0, 0, 0], turn: Vec = [0, 0, 0], sides = this.sides(Math.max(...profile.map((p) => p[0])))): this {
    return this.add(turned(profile, sides, this.bevels), paint, at, [1, 1, 1], turn);
  }

  /** A round rod with neatly rounded ends, along y until it's turned. */
  rod(paint: Coat, at: Vec, radius: number, length: number, turn: Vec = [0, 0, 0], round = Math.min(radius, length) * 0.25, sides?: number): this {
    const h = length / 2;
    return this.turn(paint, [[0, -h], [radius, -h, round], [radius, h, round], [0, h]], at, turn, sides);
  }

  /** An open pipe, along y until it's turned. */
  pipe(paint: Coat, at: Vec, radius: number, inside: number, length: number, turn: Vec = [0, 0, 0]): this {
    const h = length / 2;
    const e = (radius - inside) * 0.35;
    return this.turn(paint, [[inside, h, e], [inside, -h, e], [radius, -h, e], [radius, h, e], [inside, h, e], [inside, h - e]], at, turn);
  }

  /** A ring, lying flat round y until it's turned. */
  ring(paint: Coat, at: Vec, radius: number, thick: number, turn: Vec = [0, 0, 0], squash: Vec = [1, 1, 1]): this {
    const g = new THREE.TorusGeometry(radius, thick, this.fine ? 7 : 4, Math.max(this.fine ? 14 : 8, this.sides(radius))).rotateX(Math.PI / 2);
    return this.add(g, paint, at, squash, turn);
  }

  /** A smooth curved body through these slices, bottom first. `detail` is how many sides it gets against the usual, and `along` how many rings. */
  body(paint: Coat, slices: readonly Slice[], { at = [0, 0, 0] as Vec, turn = [0, 0, 0] as Vec, size = [1, 1, 1] as Vec, lift = 0, detail = 1, along = 1 } = {}): this {
    const wide = Math.max(...slices.map((s) => Math.max(s[1], s[2])));
    const around = Math.max(8, Math.round(this.sides(wide) * detail));
    const rows = Math.round((slices.length - 1) * (this.fine ? 2 : 1) * along);
    return this.add(surface(around, rows, (u, v) => onSlice(sliceAt(slices, v), u * Math.PI * 2, lift)), paint, at, size, turn);
  }

  /**
   * A bar, cord or strap along a smooth curve through `points`, with rounded ends. `thick` is how
   * thick it is all the way, or at each share of the way along. `flat` presses it to this share of
   * its thickness, toward `up` (a direction, or one for each point).
   */
  sweep(paint: Coat, points: readonly Vec[], thick: number | ((t: number) => number), { flat = 1, up, loop = false, steps = 6, sides }: {
    flat?: number; up?: Vec | readonly Vec[]; loop?: boolean; steps?: number; sides?: number;
  } = {}): this {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), loop, 'centripetal');
    const size = typeof thick === 'number' ? () => thick : thick;
    const most = Math.max(size(0), size(0.5), size(1));
    const around = sides ?? Math.max(this.fine ? 7 : 4, Math.round(this.sides(most) * 0.7));
    const middle = Math.max(2, Math.round((points.length - 1 + (loop ? 1 : 0)) * (this.fine ? steps * 0.5 : steps / 3)));
    const ends = loop ? 0 : this.fine ? 2 : 1;
    const rows = middle + ends * 2;
    const frames = up ? null : curve.computeFrenetFrames(middle, loop);
    const spot = new THREE.Vector3();
    const ahead = new THREE.Vector3();
    const out = new THREE.Vector3();
    const side = new THREE.Vector3();
    // Work out each ring once: where its middle is, which way it lies, and how big it is.
    const rings = Array.from({ length: rows + 1 }, (_, j) => {
      const into = Math.max(0, Math.min(middle, j - ends));
      const t = into / middle;
      curve.getPoint(t, spot);
      curve.getTangent(t, ahead);
      if (frames) {
        out.copy(frames.normals[into]!);
      } else {
        const list = up as Vec | readonly Vec[];
        if (typeof list[0] === 'number') out.set(...(list as Vec));
        else {
          const s = t * (points.length - 1);
          const [a, b] = [(list as readonly Vec[])[Math.floor(s)]!, (list as readonly Vec[])[Math.min(points.length - 1, Math.floor(s) + 1)]!];
          const k = s - Math.floor(s);
          out.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
        }
      }
      side.crossVectors(ahead, out).normalize();
      out.crossVectors(side, ahead).normalize();
      // The ends are rounded off like the end of a sausage.
      const cap = j < ends ? 1 - j / ends : j > rows - ends ? 1 - (rows - j) / ends : 0;
      const r = size(t) * Math.sqrt(Math.max(0, 1 - cap * cap));
      const past = (j < ends ? -1 : 1) * cap * size(t) * Math.max(flat, 0.35);
      return { at: spot.clone().addScaledVector(ahead, past), out: out.clone(), side: side.clone(), r };
    });
    const g = surface(around, rows, (u, v) => {
      const { at, out: o, side: s, r } = rings[Math.round(v * rows)]!;
      const a = u * Math.PI * 2;
      const [x, y] = [Math.cos(a) * r * flat, Math.sin(a) * r];
      return [at.x + o.x * x + s.x * y, at.y + o.y * x + s.y * y, at.z + o.z * x + s.z * y];
    });
    return this.add(g, paint);
  }

  /** A flat plate cut to an outline of [forward (z), up (y)] spots, `thick` across (x), with beveled edges and rounded corners. */
  plate(paint: Coat, outline: readonly (readonly [number, number])[], thick: number, at: Vec = [0, 0, 0], turn: Vec = [0, 0, 0], round = 0.01, bevel = Math.min(thick * 0.3, 0.008)): this {
    const shape = rounded(outline, round, this.fine ? 4 : 2);
    const flat = new THREE.ExtrudeGeometry(shape, {
      depth: thick - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: this.fine ? 2 : 1, curveSegments: 1,
    }).translate(0, 0, bevel - thick / 2);
    // Its depth goes across (x), and its length along z.
    return this.add(toCreasedNormals(flat.rotateY(-Math.PI / 2), 0.7), paint, at, [1, 1, 1], turn);
  }

  /** Joins everything added so far into one shape. */
  build(): Sculpture {
    const shape = mergeGeometries(this.bits);
    for (const g of this.bits) g.dispose();
    this.bits = [];
    return { shape, named: this.named };
  }

  get empty(): boolean {
    return this.bits.length === 0;
  }
}

// --- Shadows: a full model casts its lighter version's ---

/**
 * A full shape that casts the shadow of its lighter version, which is a quarter of the triangles and
 * looks the same on the ground. Both are in the one shape, and only the full one's part of it is
 * drawn (its `drawRange`). A mesh of it needs `lightShadow`.
 */
export function withShadow(full: THREE.BufferGeometry, lighter: THREE.BufferGeometry): THREE.BufferGeometry {
  const shape = mergeGeometries([full, lighter]);
  const corners = (g: THREE.BufferGeometry) => (g.index ?? g.getAttribute('position')).count;
  shape.setDrawRange(0, corners(full));
  shape.userData.shadow = [corners(full), corners(lighter)];
  shape.boundingSphere = full.boundingSphere;
  shape.boundingBox = full.boundingBox;
  return shape;
}
/** As `withShadow`, for a model with named colors. */
export function sculptureWithShadow(full: Sculpture, lighter: Sculpture): Sculpture {
  const first = full.shape.getAttribute('position').count;
  return { shape: withShadow(full.shape, lighter.shape), named: [...full.named, ...lighter.named.map((n) => ({ ...n, from: n.from + first }))] };
}
/** Lets a mesh cast the lighter shadow its shape has in it, if it has one. It's fine on any mesh, whatever shapes it's given later. */
export function lightShadow<T extends THREE.Mesh>(mesh: T): T {
  mesh.onBeforeShadow = (_, __, ___, ____, geometry) => {
    const shadow = geometry.userData.shadow as [number, number] | undefined;
    if (shadow) geometry.setDrawRange(...shadow);
  };
  mesh.onAfterShadow = (_, __, ___, ____, geometry) => {
    const shadow = geometry.userData.shadow as [number, number] | undefined;
    if (shadow) geometry.setDrawRange(0, shadow[0]);
  };
  return mesh;
}

/** How many triangles of a shape are drawn, and how many its shadow takes. */
export function trianglesOf(g: THREE.BufferGeometry): number {
  return Math.min((g.index ?? g.getAttribute('position')).count, g.drawRange.count) / 3;
}
export function shadowOf(g: THREE.BufferGeometry): number {
  const shadow = g.userData.shadow as [number, number] | undefined;
  return shadow ? shadow[1] / 3 : trianglesOf(g);
}

/** The same shape with its named colors filled in from a palette. Everything but the colors is shared. */
export function tinted({ shape, named }: Sculpture, palette: Record<string, THREE.ColorRepresentation>): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(shape.attributes)) if (name !== 'color') g.setAttribute(name, attribute);
  g.setIndex(shape.index);
  const colors = (shape.getAttribute('color').array as Float32Array).slice();
  const color = new THREE.Color();
  for (const { name, from, count } of named) {
    color.set(palette[name] ?? 0xff00ff);
    for (let i = from; i < from + count; i++) color.toArray(colors, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  // Its shadow's part of the shape too, if it has one.
  g.setDrawRange(shape.drawRange.start, shape.drawRange.count);
  Object.assign(g.userData, shape.userData);
  g.boundingSphere = shape.boundingSphere;
  g.boundingBox = shape.boundingBox;
  return g;
}

/** How many triangles a model draws right now, and in how many draws. Hidden bits don't count. */
export function cost(model: THREE.Object3D): { triangles: number; draws: number } {
  let triangles = 0;
  let draws = 0;
  model.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    triangles += trianglesOf(o.geometry as THREE.BufferGeometry);
    draws++;
  });
  return { triangles, draws };
}
