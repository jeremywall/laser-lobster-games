import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { seeded } from './arena.ts';
import { surface } from './sculpt.ts';
import type { Vec } from './shapes.ts';

/**
 * The high-poly trees, bushes and hedges: trunks with roots, ridges of bark and branches, and tops
 * covered in leaves, needles or fronds. Each has a full and a lighter version (`fine` or not), and
 * keeps to the outline of the simple one in world.ts, since that's what shots, landings and
 * disguises go by.
 *
 * Leaves aren't balls of texture: each one is a little folded leaf of its own, over a dark ball
 * that stops you seeing through. Their corners are painted from dark (deep inside, underneath) to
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

export const roundTop = (fine: boolean) => (fine ? leafy(ROUND_TOP, 2700, 0.48, 2, 21) : leafy(ROUND_TOP, 700, 0.84, 1, 22));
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

/** A pine's top: four tiers of drooping boughs, each one toothed like needles. */
export function pineTop(fine: boolean): THREE.BufferGeometry {
  const random = seeded(26);
  const leaves = new Leaves();
  const teeth = fine ? 3 : 2;
  const rows = fine ? [0, 0.3, 0.58, 0.82] : [0, 0.42, 0.78];
  PINE_TIERS.forEach(([r, h, y], tier) => {
    const foot = y - h / 2;
    leaves.solid(new THREE.ConeGeometry(r * 0.86, h * 0.94, fine ? 18 : 9, 1).translate(0, y + h * 0.02, 0), 0.36);
    for (const row of rows) {
      const reach = r * (1 - row);
      const count = Math.max(5, Math.round((reach * Math.PI * 2) / (fine ? 0.4 : 0.74)));
      for (let i = 0; i < count; i++) {
        const a = ((i + (row * 7 + tier * 0.37) % 1 + (random() - 0.5) * 0.5) / count) * Math.PI * 2;
        const out = new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
        const side = new THREE.Vector3(Math.cos(a), 0, -Math.sin(a));
        const long = reach * (1 + random() * 0.07);
        const back = Math.max(0.05, long - (fine ? 0.85 : 1.1) * (0.8 + r * 0.16));
        const top = foot + h * row;
        // Down along the tier's slope, then a flick up at the tip.
        const spine = (t: number) => {
          const far = back + (long - back) * t;
          return out.clone().multiplyScalar(far).setY(top + ((long - far) / r) * h + 0.05 - 0.13 * Math.sin(t * Math.PI) + 0.02 * tier);
        };
        const n = out.clone().multiplyScalar(0.75).setY(0.8).normalize();
        const wide = (fine ? 0.27 : 0.45) * (0.75 + r * 0.12);
        const shade = 0.66 + random() * 0.26 + tier * 0.04;
        for (let k = 0; k < teeth; k++) {
          const [from, to] = [spine(k / teeth), spine((k + 1) / teeth)];
          const w = wide * (1 - (k / teeth) ** 2 * 0.75);
          const tooth = from.clone().lerp(to, 0.85);
          const lit = (t: number) => shade * (0.6 + 0.6 * t);
          for (const s of [-1, 1]) {
            const point = tooth.clone().addScaledVector(side, s * w).setY(tooth.y - w * 0.3);
            const notch = from.clone().addScaledVector(side, s * w * (k === 0 ? 0.35 : 0.6)).setY(from.y - w * 0.15);
            leaves.tri(from, to, point, n, [lit(k / teeth), lit((k + 1) / teeth), lit((k + 1) / teeth) * 1.05]);
            leaves.tri(from, point, notch, n, [lit(k / teeth), lit((k + 1) / teeth) * 1.05, lit(k / teeth)]);
          }
        }
      }
    }
  });
  return leaves.build();
}

/** A palm's top: arching fronds, each a stalk with a row of long leaflets down both sides. */
export function palmTop(fine: boolean): THREE.BufferGeometry {
  const random = seeded(27);
  const leaves = new Leaves();
  const frond = (turn: number, size: number, rise: number, shade: number) => {
    const pose = new THREE.Matrix4().makeRotationY(turn).multiply(new THREE.Matrix4().makeRotationX(-rise)).setPosition(0.5, 6.1, 0);
    /** Along the stalk, drooping toward the tip as the simple one's does. */
    const stalk = (far: number) => new THREE.Vector3(0, -far * far * 0.09, far).multiplyScalar(size);
    const put = (v: THREE.Vector3) => v.applyMatrix4(pose);
    const n = new THREE.Vector3(0, 1, 0.25).transformDirection(pose);
    const pairs = fine ? 17 : 8;
    const steps = fine ? 6 : 3;
    for (let k = 0; k < steps; k++) {
      const [a, b] = [(k / steps) * 3.3, ((k + 1) / steps) * 3.3];
      const [w, v] = [0.05 * (1 - a / 3.6), 0.05 * (1 - b / 3.6)];
      const spot = (far: number, x: number) => put(stalk(far).add(new THREE.Vector3(x, 0.02, 0)));
      leaves.tri(spot(a, w), spot(a, -w), spot(b, v), n, [0.8, 0.8, 0.95]);
      leaves.tri(spot(a, -w), spot(b, -v), spot(b, v), n, [0.8, 0.95, 0.95]);
    }
    for (let k = 0; k < pairs; k++) {
      const far = 0.25 + (k / (pairs - 1)) * 3.1;
      const t = far / 3.35;
      const long = 0.82 * Math.sin(Math.PI * (0.16 + t * 0.74)) + 0.08;
      for (const s of [-1, 1]) {
        const from = stalk(far).add(new THREE.Vector3(s * 0.03, 0, 0));
        const ahead = new THREE.Vector3(s * (0.86 - t * 0.42), -0.3 - random() * 0.14, 0.42 + t * 0.5).multiplyScalar(long * size);
        const wide = new THREE.Vector3(-s * 0.45, 0, 1).normalize().multiplyScalar((fine ? 0.085 : 0.17) * size);
        const lit = shade * (0.82 + random() * 0.26);
        leaves.leaf(put(from.clone()), put(from.clone().add(ahead)), wide.transformDirection(pose).multiplyScalar((fine ? 0.085 : 0.17) * size), new THREE.Vector3(0, 0.03, 0), n.clone().add(new THREE.Vector3(s * 0.2, 0, 0).transformDirection(pose).multiplyScalar(0.2)).normalize(), lit);
      }
    }
  };
  for (let i = 0; i < 9; i++) frond((i / 9) * Math.PI * 2, 1, 0.25, 1);
  // Young ones still standing up in the middle, and a bud that closes the top.
  for (let i = 0; i < (fine ? 6 : 3); i++) frond(0.35 + (i / (fine ? 6 : 3)) * Math.PI * 2, 0.55, 0.62, 1.15);
  leaves.solid(new THREE.SphereGeometry(0.27, fine ? 12 : 7, fine ? 8 : 5).scale(1, 0.8, 1).translate(0.5, 6.02, 0), 0.6);
  return leaves.build();
}

// --- Trunks, in the same textured bark as the simple ones ---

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
function trunk(height: number, top: number, bottom: number, fine: boolean, roots: number): THREE.BufferGeometry {
  const around = fine ? 30 : 12;
  const rows = fine ? 16 : 7;
  return barked(surface(around, rows, (u, v) => {
    const a = u * Math.PI * 2;
    const y = height * v ** 1.6;
    const root = Math.max(0, Math.cos(a * roots + Math.sin(a) * 0.8)) ** 1.5 * 0.62 * Math.exp(-y / 0.2);
    const ridge = fine ? 0.05 * Math.sin(a * 11 + Math.sin(y * 1.7) * 1.3) + 0.03 * Math.sin(a * 5 - y * 2.2) : 0.04 * Math.sin(a * 4 + y);
    const r = (bottom + (top - bottom) * (y / height)) * (1 + root + ridge + 0.1 * Math.exp(-y / 0.35));
    return [Math.sin(a) * r, y - (root > 0.05 ? 0.03 : 0), Math.cos(a) * r];
  }), around, height);
}

/** A branch, thinner toward its end. */
function branch(from: Vec, to: Vec, thick: number, fine: boolean): THREE.BufferGeometry {
  const [a, b] = [new THREE.Vector3(...from), new THREE.Vector3(...to)];
  const middle = a.clone().lerp(b, 0.5).add(new THREE.Vector3(0, -0.12, 0));
  const curve = new THREE.QuadraticBezierCurve3(a, middle, b);
  const around = fine ? 9 : 5;
  const out = new THREE.Vector3();
  return barked(surface(around, fine ? 5 : 2, (u, v) => {
    const at = curve.getPoint(v);
    const ahead = curve.getTangent(v);
    const side = new THREE.Vector3(0.3, 0, 1).cross(ahead).normalize();
    const up = side.clone().cross(ahead);
    const r = thick * (1 - v * 0.6);
    out.copy(at).addScaledVector(side, Math.sin(u * Math.PI * 2) * r).addScaledVector(up, -Math.cos(u * Math.PI * 2) * r);
    return [out.x, out.y, out.z];
  }), around, 1.2);
}

export function roundTrunk(fine: boolean): THREE.BufferGeometry {
  // Branches reach up into the leaves, never lower than a trunk stops a shot.
  const branches: [Vec, Vec, number][] = [
    [[0.1, 2.35, 0.05], [1.25, 3.5, 0.5], 0.13], [[-0.1, 2.5, -0.05], [-1.15, 3.55, -0.65], 0.12], [[0, 2.3, -0.1], [0.35, 3.35, -1.2], 0.11], [[0, 2.6, 0.1], [-0.45, 3.6, 1.0], 0.1],
  ];
  return mergeGeometries([trunk(3.5, 0.24, 0.42, fine, 5), ...branches.map(([a, b, r]) => branch(a, b, r, fine))]);
}

export function pineTrunk(fine: boolean): THREE.BufferGeometry {
  const twigs: [Vec, Vec, number][] = [[[0.25, 1.25, 0.1], [0.58, 1.42, 0.2], 0.04], [[-0.2, 1.55, 0.2], [-0.42, 1.75, 0.45], 0.035], [[0.05, 1.05, -0.3], [0.1, 1.15, -0.6], 0.035]];
  return mergeGeometries([trunk(3.6, 0.22, 0.42, fine, 6), ...(fine ? twigs : []).map(([a, b, r]) => branch(a, b, r, fine))]);
}

export function palmTrunk(fine: boolean): THREE.BufferGeometry {
  const around = fine ? 18 : 9;
  const rings = fine ? 15 : 8;
  const each = fine ? 4 : 2;
  const stem = surface(around, rings * each, (u, v) => {
    const a = u * Math.PI * 2;
    const y = v * 6.15;
    const s = y / 1.55;
    // Each ring is a cup that flares at its top, where an old frond broke off.
    const cup = (v * rings) % 1;
    const r = (0.31 - 0.055 * v) * (0.94 + 0.17 * cup) * (1 + 0.35 * Math.exp(-y / 0.22));
    return [s * 0.12 + Math.sin(a) * r, y, Math.cos(a) * r];
  });
  const nuts = [[0.27, 0.17], [-0.17, 0.27], [0.05, -0.3]].map(([dx, dz]) => {
    const nut = new THREE.SphereGeometry(0.21, fine ? 14 : 8, fine ? 10 : 6).scale(0.95, 1.1, 0.95).translate(0.5 + dx!, 5.82, dz!);
    return nut;
  });
  return mergeGeometries([barked(stem, around, 6.15), ...nuts]);
}
