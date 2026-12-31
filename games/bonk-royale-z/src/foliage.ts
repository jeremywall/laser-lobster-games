import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from './arena.ts';
import { CROWN_MIDDLE, flexOn, frondShare, growTree, headingOn, longOf, outlineAt, PALM_HEART, pineShare, spotOn, thickOn } from './fractal.ts';
import type { Limb, TreeKind } from './fractal.ts';
import { surface, withShadow } from './sculpt.ts';
import type { Vec } from './shapes.ts';

/**
 * The high-poly trees, bushes and hedges. Each has a full and a lighter version (`fine` or not), and
 * keeps to the outline of the simple one in world.ts, since that's what shots, landings and
 * disguises go by.
 *
 * Where a tree's limbs go is worked out in fractal.ts. This makes shapes of them: a trunk with roots
 * and ridges of bark, limbs with fewer and fewer sides as they get thinner, and leaves, needles or
 * leaflets on the last ones. The lighter version is the same tree without its smallest limbs.
 *
 * Leaves aren't balls of texture: each one is a little folded leaf of its own. A bush's lie over a dark
 * ball that stops you seeing through, and a tree's don't. Their corners are painted from dark (deep inside, underneath) to
 * bright (the tips, on top), and lit like the ball they grow on, so a crown looks soft.
 */

/** A ball of leaves: how big it is, and where its middle is. */
export type Tuft = readonly [r: number, x: number, y: number, z: number];

/** The balls a leafy tree's top is made of, and a bush's. The simple versions are just these. */
export const ROUND_TOP: readonly Tuft[] = [[1.9, 0, 4.5, 0], [1.4, 1.2, 3.9, 0.5], [1.3, -1.1, 4.0, -0.6], [1.2, 0.3, 3.8, -1.2], [1.1, -0.4, 5.3, 0.6]];
export const BUSH_HEAP: readonly Tuft[] = [
  [0.6, 0, 0.5, 0], [0.48, 0.42, 0.36, 0.14], [0.46, -0.4, 0.38, -0.08], [0.42, 0.1, 0.33, -0.44], [0.42, -0.12, 0.33, 0.44], [0.36, 0.06, 0.84, 0.03],
];
/** A pine's four tiers: how wide and tall each is, and how high its middle is. */
export const PINE_TIERS: readonly (readonly [r: number, h: number, y: number])[] = [[2.5, 2.8, 3.2], [2.1, 2.6, 4.5], [1.6, 2.4, 5.8], [1.0, 2.0, 7.0]];

/** Collects leaves: loose triangles, each corner with its own light and shade. */
class Leaves {
  private position: number[] = [];
  private normal: number[] = [];
  private color: number[] = [];

  /** One corner: where it is, which way it's lit from, and how bright it is. */
  private corner(p: THREE.Vector3, n: THREE.Vector3, shade: number) {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.color.push(shade, shade, shade);
  }

  tri(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, n: THREE.Vector3, shades: Vec) {
    this.corner(a, n, shades[0]);
    this.corner(b, n, shades[1]);
    this.corner(c, n, shades[2]);
  }

  /** One leaf from its stalk to its tip, folded along the middle: `side` is half its width, `lift` how far its edges are raised. */
  leaf(from: THREE.Vector3, tip: THREE.Vector3, side: THREE.Vector3, lift: THREE.Vector3, n: THREE.Vector3, shade: number) {
    const middle = from.clone().lerp(tip, 0.42).add(lift);
    const [left, right] = [middle.clone().sub(side), middle.clone().add(side)];
    this.tri(from, right, tip, n, [shade * 0.62, shade, shade * 1.12]);
    this.tri(from, tip, left, n, [shade * 0.62, shade * 1.12, shade * 0.88]);
  }

  /** A solid shape in with the leaves, all one shade. */
  solid(g: THREE.BufferGeometry, shade: number) {
    const loose = g.index ? g.toNonIndexed() : g;
    const [at, out] = [loose.getAttribute('position'), loose.getAttribute('normal')];
    for (let i = 0; i < at.count; i++) this.corner(new THREE.Vector3().fromBufferAttribute(at, i), new THREE.Vector3().fromBufferAttribute(out, i), shade);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    return g;
  }
}

const UP = new THREE.Vector3(0, 1, 0);

/** A leaf lying loosely on a surface at `at`, facing `out`, pointing any way round. */
function scatterLeaf(leaves: Leaves, random: () => number, at: THREE.Vector3, out: THREE.Vector3, long: number, stand: number, shade: number) {
  const across = new THREE.Vector3(random() - 0.5, random() - 0.8, random() - 0.5).cross(out).normalize();
  const ahead = across.clone().applyAxisAngle(out, random() * Math.PI * 2).addScaledVector(out, stand).normalize();
  const side = ahead.clone().cross(out).normalize().multiplyScalar(long * (0.24 + random() * 0.08));
  const tip = at.clone().addScaledVector(ahead, long).addScaledVector(UP, -long * 0.07);
  const n = out.clone().add(new THREE.Vector3(random() - 0.5, random() - 0.2, random() - 0.5).multiplyScalar(0.55)).normalize();
  leaves.leaf(at, tip, side, out.clone().multiplyScalar(long * 0.1), n, shade);
}

/** Balls covered in leaves: `count` of them in all, each about `long`. */
function leafy(tufts: readonly Tuft[], count: number, long: number, inside: number, seed: number): THREE.BufferGeometry {
  const random = seeded(seed);
  const leaves = new Leaves();
  const [low, high] = [Math.min(...tufts.map(([r, , y]) => y - r)), Math.max(...tufts.map(([r, , y]) => y + r))];
  const area = tufts.reduce((sum, [r]) => sum + r * r, 0);
  for (const [r, x, y, z] of tufts) {
    leaves.solid(new THREE.IcosahedronGeometry(r * 0.91, inside).translate(x, y, z), 0.42);
    for (let i = Math.round((count * r * r) / area); i > 0; i--) {
      const v = random() * 2 - 1;
      const a = random() * Math.PI * 2;
      const out = new THREE.Vector3(Math.sqrt(1 - v * v) * Math.sin(a), v, Math.sqrt(1 - v * v) * Math.cos(a));
      const at = out.clone().multiplyScalar(r * (0.93 + random() * 0.08)).add(new THREE.Vector3(x, y, z));
      // Leaves inside another ball would never be seen.
      if (tufts.some(([r2, x2, y2, z2]) => (x2 !== x || y2 !== y || z2 !== z) && Math.hypot(at.x - x2, at.y - y2, at.z - z2) < r2 * 0.9)) continue;
      const height = (at.y - low) / (high - low);
      scatterLeaf(leaves, random, at, out, long * (0.75 + random() * 0.5), 0.3, 0.6 + height * 0.42 + random() * 0.26);
    }
  }
  return leaves.build();
}

export const bushTop = (fine: boolean) => (fine ? leafy(BUSH_HEAP, 1500, 0.19, 2, 23) : leafy(BUSH_HEAP, 420, 0.3, 1, 24));

/** A clipped hedge, `size` across, standing on the ground: leaves on a box, so it's as solid as it looks. */
export function hedgeTop([w, h, d]: Vec, fine: boolean): THREE.BufferGeometry {
  const random = seeded(25);
  const leaves = new Leaves();
  leaves.solid(new THREE.BoxGeometry(w - 0.08, h - 0.04, d - 0.08).translate(0, h / 2 - 0.02, 0), 0.45);
  const long = fine ? 0.17 : 0.3;
  const thick = fine ? 105 : 34;
  for (const [out, across, along, size] of [
    [new THREE.Vector3(0, 0, 1), w, h, d], [new THREE.Vector3(0, 0, -1), w, h, d], [new THREE.Vector3(1, 0, 0), d, h, w],
    [new THREE.Vector3(-1, 0, 0), d, h, w], [new THREE.Vector3(0, 1, 0), w, d, h],
  ] as const) {
    for (let i = Math.round(across * along * thick); i > 0; i--) {
      const [u, v] = [(random() - 0.5) * across, (random() - 0.5) * along];
      const at = out.y ? new THREE.Vector3(u, h - 0.04, v) : out.x ? new THREE.Vector3(out.x * (size / 2 - 0.04), h / 2 + v, u) : new THREE.Vector3(u, h / 2 + v, out.z * (size / 2 - 0.04));
      // Clipped flat, but soft along the edges.
      scatterLeaf(leaves, random, at, out.clone().addScaledVector(UP, 0.35).normalize(), long * (0.8 + random() * 0.4), 0.18, 0.62 + (at.y / h) * 0.36 + random() * 0.24);
    }
  }
  return leaves.build();
}

// --- Trees, from the limbs in fractal.ts ---

/** How a tree's wood is colored: its bark, which the copies' own colors leave alone. */
const BARK = new THREE.Color(0x8a6a4e);

/** Collects a tree's triangles. Each corner says where it is, how it's lit and painted, and how much it moves in the wind. */
class Growth {
  private position: number[] = [];
  private normal: number[] = [];
  private color: number[] = [];
  private uv: number[] = [];
  private flex: number[] = [];
  private index: number[] = [];

  corner(p: THREE.Vector3, n: THREE.Vector3, shade: number, flex: number, u = 0, v = 0): number {
    this.position.push(p.x, p.y, p.z);
    this.normal.push(n.x, n.y, n.z);
    this.color.push(shade, shade, shade);
    this.uv.push(u, v);
    this.flex.push(flex);
    return this.flex.length - 1;
  }
  tri(a: number, b: number, c: number) {
    this.index.push(a, b, c);
  }

  /** A leaf from its stalk to its tip, folded along the middle: `side` is half its width, `lift` how far its edges are raised. */
  leaf(from: THREE.Vector3, tip: THREE.Vector3, side: THREE.Vector3, lift: THREE.Vector3, n: THREE.Vector3, shade: number, flex: number, widest = 0.42) {
    const middle = from.clone().lerp(tip, widest).add(lift);
    const a = this.corner(from, n, shade * 0.62, flex);
    const b = this.corner(middle.clone().add(side), n, shade, flex + 0.08);
    const c = this.corner(tip, n, shade * 1.12, flex + 0.16);
    const d = this.corner(middle.sub(side), n, shade * 0.88, flex + 0.08);
    this.tri(a, b, c);
    this.tri(a, c, d);
  }

  /** A limb with this many sides and bends, coming to a point if nothing carries on from it. */
  limb(limb: Limb, sides: number, bends: number, pointed: boolean, shade = 1) {
    const long = longOf(limb);
    const rings: number[][] = [];
    for (let j = 0; j <= bends; j++) {
      const t = j / bends;
      const at = spotOn(limb, t);
      const ahead = headingOn(limb, t);
      const across = new THREE.Vector3(0.31, 0.17, 0.93).cross(ahead).normalize();
      const up = ahead.clone().cross(across);
      const flex = flexOn(limb, t);
      if (pointed && j === bends) {
        rings.push([this.corner(at, ahead, shade, flex, 0.5, (t * long) / 1.4)]);
        continue;
      }
      const ring: number[] = [];
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const out = across.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
        ring.push(this.corner(at.clone().addScaledVector(out, thickOn(limb, t)), out, shade, flex, i / sides, (t * long) / 1.4));
      }
      rings.push(ring);
    }
    for (let j = 0; j < bends; j++) {
      const [low, high] = [rings[j]!, rings[j + 1]!];
      for (let i = 0; i < sides; i++) {
        if (high.length === 1) this.tri(low[i]!, low[i + 1]!, high[0]!);
        else {
          this.tri(low[i]!, low[i + 1]!, high[i + 1]!);
          this.tri(low[i]!, high[i + 1]!, high[i]!);
        }
      }
    }
  }

  /** Another shape in with the rest. */
  add(g: THREE.BufferGeometry, shade: (y: number) => number = () => 1, flex: (y: number) => number = () => 0) {
    const [at, out, uv] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('uv') as THREE.BufferAttribute | undefined];
    const first = this.flex.length;
    for (let i = 0; i < at.count; i++) {
      this.corner(new THREE.Vector3().fromBufferAttribute(at, i), new THREE.Vector3().fromBufferAttribute(out, i), shade(at.getY(i)), flex(at.getY(i)), uv?.getX(i), uv?.getY(i));
    }
    for (const i of g.index!.array) this.index.push(first + i);
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('flex', new THREE.Float32BufferAttribute(this.flex, 1));
    g.setIndex(this.index);
    return g;
  }
}

/** Gives a shape bark: how far round and up each corner is. */
function barked(g: THREE.BufferGeometry, around: number, up: number): THREE.BufferGeometry {
  const at = g.getAttribute('position');
  const uv = new Float32Array(at.count * 2);
  const wide = around + 1;
  for (let i = 0; i < at.count; i++) {
    uv[i * 2] = (i % wide) / around;
    uv[i * 2 + 1] = at.getY(i) / up;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return g;
}

/**
 * A trunk from the ground up: roots spreading out at the foot (low ones, that nobody could hide
 * behind), and ridges of bark. As wide as the simple one everywhere a shot could hit it.
 */
function trunkShape(stem: Limb, fine: boolean, roots: number, turn: number): THREE.BufferGeometry {
  const height = stem.curve[2].y;
  const around = fine ? 24 : 10;
  const rows = fine ? 14 : 6;
  return barked(surface(around, rows, (u, v) => {
    const a = u * Math.PI * 2;
    const y = height * v ** 1.8;
    const root = Math.max(0, Math.cos(a * roots + turn + Math.sin(a) * 0.8)) ** 1.5 * 0.62 * Math.exp(-y / 0.2);
    const ridge = fine ? 0.05 * Math.sin(a * 8 + Math.sin(y * 1.7) * 1.3) + 0.03 * Math.sin(a * 5 - y * 2.2) : 0.04 * Math.sin(a * 4 + y);
    const r = thickOn(stem, y / height) * (1 + root + ridge + 0.1 * Math.exp(-y / 0.35));
    return [Math.sin(a) * r, y - (root > 0.05 ? 0.03 : 0), Math.cos(a) * r];
  }), around, 3.6);
}

/** A palm's trunk: rings of old, broken-off fronds, leaning the same way on every palm. Shots go by it. */
function palmStem(fine: boolean): THREE.BufferGeometry {
  const around = fine ? 14 : 8;
  const rings = fine ? 15 : 8;
  const each = fine ? 3 : 2;
  return barked(surface(around, rings * each, (u, v) => {
    const a = u * Math.PI * 2;
    const y = v * 6.15;
    const s = y / 1.55;
    // Each ring is a cup that flares at its top, where an old frond broke off.
    const cup = (v * rings) % 1;
    const r = (0.31 - 0.055 * v) * (0.94 + 0.17 * cup) * (1 + 0.35 * Math.exp(-y / 0.22));
    return [s * 0.12 + Math.sin(a) * r, y, Math.cos(a) * r];
  }), around, 6.15);
}

/** A tree's shape in two parts, for whoever paints them differently: the wood, and everything green. */
export interface TreeParts { wood: THREE.BufferGeometry; green: THREE.BufferGeometry }

/** One tree of this kind. The same seed is always the same tree, and its lighter version (not `fine`) has the same limbs without the smallest. */
export function treeParts(kind: TreeKind, seed: number, fine: boolean, limbs = growTree(kind, seed)): TreeParts {
  const random = seeded(seed + (fine ? 1 : 2));
  const [wood, green] = [new Growth(), new Growth()];
  if (kind === 'round') leafyParts(limbs, random, fine, wood, green);
  else if (kind === 'pine') pineParts(limbs, random, fine, wood, green);
  else palmParts(limbs, random, fine, wood, green);
  return { wood: wood.build(), green: green.build() };
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

function leafyParts(limbs: readonly Limb[], random: () => number, fine: boolean, wood: Growth, green: Growth) {
  wood.add(trunkShape(limbs[0]!, fine, 5, random() * 6));
  const last = fine ? 4 : 3;
  const sides = fine ? [0, 6, 4, 3, 3] : [0, 4, 3, 3];
  const bends = fine ? [0, 4, 3, 2, 1] : [0, 3, 2, 1];
  const middle = new THREE.Vector3(0, CROWN_MIDDLE, 0);
  for (const limb of limbs) {
    const { level } = limb;
    if (level === 0 || level > last) continue;
    wood.limb(limb, sides[level]!, bends[level]!, level === last, 1.05 - level * 0.05);
    // Leaves are the last split: they come off the twigs a golden turn apart, as the twigs came off the branches.
    const count = level === last ? (fine ? 12 : 11) : level === last - 1 && fine ? 3 : 0;
    const long = fine ? 0.4 : 0.65;
    const start = random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const t = level === last ? 0.12 + (0.88 * (i + 1)) / count : 0.5 + 0.16 * i;
      const at = spotOn(limb, t);
      const ahead = headingOn(limb, t);
      const off = new THREE.Vector3(0.31, 0.17, 0.93).cross(ahead).normalize().applyAxisAngle(ahead, start + i * GOLDEN);
      const way = ahead.clone().multiplyScalar(i === count - 1 ? 1.2 : 0.35).add(off).normalize();
      const size = long * (0.8 + random() * 0.4);
      let tip = at.clone().addScaledVector(way, size).addScaledVector(UP, -size * 0.12);
      // None pokes out past the crown.
      const out = outlineAt('round', tip);
      if (out > 1) tip = tip.sub(middle).multiplyScalar(1 / out).add(middle);
      const from = at.clone().sub(middle);
      // Lit like the ball the crown is, with some of its own way of lying.
      const n = from.clone().normalize().multiplyScalar(0.9).add(way.clone().multiplyScalar(0.45)).addScaledVector(UP, 0.2).normalize();
      // Leaves lie across the light: their flat side faces out and up.
      const face = from.clone().normalize().addScaledVector(UP, 0.7).add(new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).multiplyScalar(0.9)).normalize();
      const side = way.clone().cross(face).normalize().multiplyScalar(size * (0.3 + random() * 0.08));
      const deep = Math.min(1, outlineAt('round', at));
      const shade = 0.36 + 0.42 * deep ** 1.6 + 0.3 * THREE.MathUtils.clamp((at.y - 2.6) / 3.6, 0, 1) + random() * 0.22;
      green.leaf(at, tip, side, face.multiplyScalar(size * 0.09), n, shade, flexOn(limb, t));
    }
  }
}

function pineParts(limbs: readonly Limb[], random: () => number, fine: boolean, wood: Growth, green: Growth) {
  wood.add(trunkShape(limbs[0]!, fine, 6, random() * 6), () => 1, (y) => flexOn(limbs[0]!, y / limbs[0]!.curve[2].y));
  for (const [i, limb] of limbs.entries()) {
    const { level, top } = limb;
    if (level === 1) wood.limb(limb, 3, fine ? 2 : 1, true, 0.8);
    if (level === 0) {
      // The tree's own tip is a bough too, standing up, with a few little ones round it.
      for (let k = 0; k < 4; k++) {
        const a = random() * 0.5 + (k / 4) * Math.PI * 2;
        const [from, way] = [spotOn(limb, 0.955 + (k % 2) * 0.02), new THREE.Vector3(Math.sin(a) * 0.7, 1, Math.cos(a) * 0.7).normalize()];
        green.leaf(from, from.clone().addScaledVector(way, 0.36), way.clone().cross(UP).setLength(0.09), new THREE.Vector3(), way.clone().setY(0.6).normalize(), 1.05 + random() * 0.2, 0.35);
      }
    }
    // In the lighter version every other pair does for two.
    if (level === 0 || (!fine && level === 2 && (i - limb.parent - 1) % 4 > 1)) continue;
    const long = longOf(limb);
    const outward = Math.min(1, outlineAt('pine', limb.curve[2]));
    const lit = 0.56 + 0.42 * outward + 0.12 * (limb.curve[0].y / 8) + random() * 0.24;
    /** A spray of needles: a blade from here, this long and wide, dark where it starts. */
    const spray = (from: THREE.Vector3, way: THREE.Vector3, size: number, wide: number, flex: number, shade: number) => {
      const n = way.clone().setY(0).normalize().multiplyScalar(0.55).addScaledVector(top, 0.8).normalize();
      const side = way.clone().cross(top).normalize().multiplyScalar(wide);
      green.leaf(from, from.clone().addScaledVector(way, size).addScaledVector(top, -size * 0.1), side, top.clone().multiplyScalar(wide * 0.35), n, shade, flex, 0.36);
    };
    if (level === 1) {
      // The bough's own tip.
      spray(spotOn(limb, 0.72), headingOn(limb, 0.9), long * 0.3 + 0.08, fine ? 0.075 : 0.13, flexOn(limb, 0.72), lit);
      continue;
    }
    const wide = (fine ? 0.075 : 0.14) + long * (fine ? 0.14 : 0.32);
    spray(limb.curve[0], headingOn(limb, 0.5), long, wide, flexOn(limb, 0), lit);
    if (!fine || long < 0.3) continue;
    // Each spray is a stem with a pair of smaller ones on it: the rule once more.
    const ahead = headingOn(limb, 0.5);
    const across = ahead.clone().cross(top).normalize();
    for (const [i, t] of [0.3, 0.58].entries()) {
      const size = long * (pineShare(t) * 1.6 + 0.12);
      for (const s of [-1, 1]) {
        const way = across.clone().multiplyScalar(s).addScaledVector(ahead, 0.9).addScaledVector(top, (random() - 0.5) * 0.3).normalize();
        spray(spotOn(limb, t), way, size, wide * 0.62, flexOn(limb, t), lit * (1.04 + i * 0.05));
      }
    }
  }
}

function palmParts(limbs: readonly Limb[], random: () => number, fine: boolean, wood: Growth, green: Growth) {
  wood.add(palmStem(fine));
  const start = random() * Math.PI * 2;
  const nuts = 2 + Math.floor(random() * 3);
  for (let i = 0; i < nuts; i++) {
    const a = start + (i / nuts) * Math.PI * 2 + random() * 0.4;
    wood.add(new THREE.SphereGeometry(0.21, fine ? 10 : 6, fine ? 7 : 4).scale(0.95, 1.1, 0.95).translate(0.5 + Math.sin(a) * 0.3, 5.8, Math.cos(a) * 0.3));
  }
  // A bud that closes the top.
  green.add(new THREE.SphereGeometry(0.27, fine ? 10 : 6, fine ? 6 : 4).scale(1, 0.8, 1).translate(PALM_HEART.x, 6.02, 0), () => 0.6);
  for (const limb of limbs) {
    const { level, top, curve } = limb;
    if (level === 0) continue;
    const long = longOf(limb);
    /** A flat strip along the limb, as wide as it's thick. */
    const strip = (bends: number, wide: (t: number) => number, shade: number) => {
      let before: [number, number] | null = null;
      for (let j = 0; j <= bends; j++) {
        const t = j / bends;
        const at = spotOn(limb, t).addScaledVector(top, 0.012);
        const side = headingOn(limb, t).cross(top).normalize().multiplyScalar(wide(t));
        const flex = flexOn(limb, t);
        const pair: [number, number] = [green.corner(at.clone().sub(side), top, shade * (0.85 + t * 0.2), flex), green.corner(at.add(side), top, shade * (0.85 + t * 0.2), flex)];
        if (before) {
          green.tri(before[0], before[1], pair[1]);
          green.tri(before[0], pair[1], pair[0]);
        }
        before = pair;
      }
    };
    if (level === 1) {
      strip(fine ? 7 : 4, (t) => thickOn(limb, t) + 0.012, 0.92);
      continue;
    }
    const young = limbs[limb.parent]!.curve[2].y > 6.2;
    const lit = (young ? 1.08 : 0.94) * (0.84 + random() * 0.24);
    const out = headingOn(limb, 0.5);
    const across = out.clone().cross(top).normalize();
    const n = top.clone().addScaledVector(out, 0.25).normalize();
    // Each leaflet is a small frond: a rib of its own with leaflets down both sides, which are the last split.
    const tip = long * 0.42;
    if (fine) {
      green.leaf(spotOn(limb, 0.5), curve[2], across.clone().multiplyScalar(0.035 + long * 0.03), top.clone().multiplyScalar(0.012), n, lit * 1.05, flexOn(limb, 0.5));
      green.leaf(curve[0], spotOn(limb, 0.62), across.clone().multiplyScalar(0.028), top.clone().multiplyScalar(0.006), n, lit * 0.95, flexOn(limb, 0));
    } else {
      green.leaf(curve[0], curve[2], across.clone().multiplyScalar(0.04 + long * 0.05), top.clone().multiplyScalar(0.03), n, lit, flexOn(limb, 0), 0.6);
    }
    // The lighter version has fewer and wider ones, and none on the smallest.
    const pairs = fine ? 4 : long > 0.36 ? 2 : 0;
    const broad = fine ? 1 : 1.9;
    for (let k = 0; k < pairs; k++) {
      const t = 0.14 + (k / pairs) * 0.76;
      const from = spotOn(limb, t);
      const size = Math.min(tip, long * frondShare(t) * 1.55);
      for (const s of [-1, 1]) {
        const way = across.clone().multiplyScalar(s * (0.86 - t * 0.4)).addScaledVector(out, 0.55 + t * 0.4).addScaledVector(top, -0.12 - random() * 0.12).normalize();
        const flex = flexOn(limb, t);
        const wide = out.clone().multiplyScalar((0.03 + long * 0.034) * broad);
        const a = green.corner(from.clone().sub(wide), n, lit * 0.78, flex);
        const b = green.corner(from.clone().add(wide), n, lit * 0.86, flex);
        const c = green.corner(from.clone().addScaledVector(way, size), n, lit * 1.12, flex + 0.08);
        green.tri(a, b, c);
      }
    }
  }
}

/** The least there can be of a tree whose shadow still looks like its own: for the shadows of trees a bit away. */
function shadeParts(kind: TreeKind, seed: number, limbs: readonly Limb[]): TreeParts {
  const random = seeded(seed + 3);
  const [wood, green] = [new Growth(), new Growth()];
  const n = UP;
  const stem = limbs[0]!;
  const post = kind === 'palm' ? { ...stem, curve: [new THREE.Vector3(), new THREE.Vector3(0.2, 3.1, 0), PALM_HEART] as const } : stem;
  wood.limb(post, 5, kind === 'palm' ? 2 : 1, false);
  for (const limb of limbs) {
    const long = longOf(limb);
    const ahead = headingOn(limb, 0.5);
    if (kind === 'round') {
      if (limb.level === 1 || limb.level === 2) wood.limb(limb, 3, 1, limb.level === 2);
      if (limb.level !== 3) continue;
      // Two leaves crossed, as big as all of a twig's together.
      const at = limb.curve[0].clone().lerp(limb.curve[1], 0.6);
      for (const turn of [0, 1]) {
        const way = new THREE.Vector3(0.31, 0.17, 0.93).cross(ahead).normalize().applyAxisAngle(ahead, random() * 3 + turn * 1.6);
        green.leaf(at.clone().addScaledVector(way, -0.5), at.clone().addScaledVector(way, 0.5), way.clone().cross(ahead).setLength(0.36), new THREE.Vector3(), n, 1, flexOn(limb, 1), 0.5);
      }
    } else if (limb.level === 1) {
      const across = ahead.clone().cross(limb.top).normalize();
      green.leaf(limb.curve[0], limb.curve[2], across.multiplyScalar(long * (kind === 'pine' ? 0.42 : 0.2)), limb.curve[1].clone().sub(limb.curve[0].clone().lerp(limb.curve[2], 0.5)), n, 1, flexOn(limb, 0.5), 0.5);
    }
  }
  return { wood: wood.build(), green: green.build() };
}

/**
 * A tree's parts as the maps draw them: wood and green in one shape, so it's one draw. Each corner's `tree` says how
 * much it moves in the wind, and whether it's green (1), which takes the copy's color, or wood (0), which doesn't.
 */
function joined({ wood, green }: TreeParts): THREE.BufferGeometry {
  const colors = wood.getAttribute('color');
  for (let i = 0; i < colors.count; i++) colors.setXYZ(i, colors.getX(i) * BARK.r, colors.getY(i) * BARK.g, colors.getZ(i) * BARK.b);
  for (const [g, leafy] of [[wood, 0], [green, 1]] as const) {
    const flex = g.getAttribute('flex');
    g.setAttribute('tree', new THREE.Float32BufferAttribute(Array.from({ length: flex.count * 2 }, (_, i) => (i % 2 ? leafy : flex.getX(i >> 1))), 2));
    g.deleteAttribute('flex');
  }
  return mergeGeometries([wood, green]);
}
/** The full and lighter versions of one tree. Each casts the shadow of something simpler: the full one the lighter one's, and that one one of a few big leaves. */
export function treeShapes(kind: TreeKind, seed: number): Record<'full' | 'lighter', THREE.BufferGeometry> {
  const limbs = growTree(kind, seed);
  const lighter = joined(treeParts(kind, seed, false, limbs));
  return { full: withShadow(joined(treeParts(kind, seed, true, limbs)), lighter), lighter: withShadow(lighter, joined(shadeParts(kind, seed, limbs))) };
}
