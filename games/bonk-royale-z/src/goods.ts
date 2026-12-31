import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Detail } from './detail.ts';
import type { DisguiseKind } from './disguise.ts';
import { bushTop, treeParts } from './foliage.ts';
import { propShape } from './scenery.ts';
import { Clay, clayMaterial, coat, lightShadow, of, surface, withShadow } from './sculpt.ts';
import type { Vec } from './shapes.ts';

/**
 * The high-poly pickups, loot boxes, bounce pads and magic mushrooms: the full and lighter versions
 * of the simple ones in models.ts, the same size and the same colors, so they're as easy to spot.
 */

const DARK = of('plastic', 0x17171c, 0.25, 0.1);
const IRON = of('metal', 0x4a4f57, 0.45, 0.6);
const STEEL = of('metal', 0xc2c8cd, 0.3, 0.8);
const THREAD = of('webbing', 0xf0e6c8, 0.9);

/** A first-aid kit: a rounded white case with a glowing green cross, a seam, catches and a handle. */
function health(c: Clay): void {
  const shell = of('plastic', 0xf7f7f2, 0.4);
  const green = of('plastic', 0x2fcf63, 0.4, 0, 0.5);
  c.box(shell, [0, -0.045, 0], [0.62, 0.33, 0.42], [0, 0, 0], 0.07);
  c.box(shell, [0, 0.135, 0], [0.62, 0.15, 0.42], [0, 0, 0], 0.065);
  c.box(of('rubber', 0xc9ccc8, 0.6), [0, 0.095, 0], [0.6, 0.035, 0.4], [0, 0, 0], 0.015);
  for (const s of [-1, 1]) {
    c.box(green, [0, 0, s * 0.212], [0.36, 0.11, 0.024], [0, 0, 0], 0.011);
    c.box(green, [0, 0, s * 0.212], [0.11, 0.36, 0.024], [0, 0, 0], 0.011);
    c.box(STEEL, [s * 0.225, 0.1, 0.212], [0.05, 0.085, 0.02]);
    if (c.fine) {
      c.box(IRON, [s * 0.225, 0.075, 0.224], [0.034, 0.03, 0.014]);
      for (const x of [-0.24, 0.24]) c.rod(STEEL, [x, 0.095, -0.215], 0.016, 0.09, [0, 0, Math.PI / 2]);
      for (const y of [-0.17, 0.16]) c.ball(STEEL, [s * 0.262, y, 0.2], [0.012, 0.012, 0.012]);
    }
  }
  const handle = of('plastic', 0x888888, 0.5);
  c.sweep(handle, [[-0.13, 0.2, 0], [-0.12, 0.265, 0], [-0.07, 0.29, 0], [0.07, 0.29, 0], [0.12, 0.265, 0], [0.13, 0.2, 0]], 0.023);
  for (const s of [-1, 1]) c.box(IRON, [s * 0.13, 0.212, 0], [0.06, 0.025, 0.07]);
  if (c.fine) for (let i = -2; i <= 2; i++) c.ring(of('rubber', 0x6f6f6f, 0.7), [i * 0.026, 0.29, 0], 0.024, 0.006, [0, 0, Math.PI / 2]);
}

/** A shield potion: a glowing blue flask in a metal cage, with a stopper and a little shield on its front. */
function shield(c: Clay): void {
  const glow = of('glass', 0x4fc3ff, 0.12, 0.1, 0.9);
  const metal = of('metal', 0xdfe8ef, 0.25, 0.75);
  c.turn(glow, [[0, -0.33], [0.13, -0.325, 0.05], [0.18, -0.24, 0.06], [0.18, 0.14, 0.09], [0.09, 0.28, 0.05], [0.085, 0.33]], [0, 0, 0]);
  c.turn(metal, [[0.05, -0.36], [0.14, -0.36, 0.015], [0.185, -0.27, 0.02], [0.185, -0.23, 0.01], [0.17, -0.23]]);
  for (const y of [-0.06, 0.14]) c.ring(metal, [0, y, 0], 0.182, 0.014);
  c.turn(metal, [[0.08, 0.3], [0.108, 0.3, 0.01], [0.108, 0.36, 0.012], [0.09, 0.37, 0.01], [0.09, 0.42, 0.015], [0, 0.43]]);
  c.ball(metal, [0, 0.445, 0], [0.045, 0.045, 0.045]);
  const bars = c.fine ? 6 : 4;
  for (let i = 0; i < bars; i++) {
    const a = ((i + 0.5) / bars) * Math.PI * 2;
    const at = (r: number, y: number): Vec => [Math.sin(a) * r, y, Math.cos(a) * r];
    c.sweep(metal, [at(0.186, -0.25), at(0.188, 0), at(0.184, 0.14), at(0.12, 0.27), at(0.1, 0.32)], 0.009, { sides: c.fine ? 6 : 4 });
  }
  for (const s of [-1, 1]) {
    // A plate cut like a shield. `plate` lies along z, so it's turned to face out.
    c.plate(metal, [[-0.075, 0.08], [0, 0.1], [0.075, 0.08], [0.07, -0.02], [0, -0.1], [-0.07, -0.02]], 0.02, [0, 0.04, s * 0.19], [0, Math.PI / 2, 0], 0.015);
    c.plate(of('paint', 0x2f8fd8, 0.3, 0.2, 0.4), [[-0.05, 0.055], [0, 0.07], [0.05, 0.055], [0.046, -0.015], [0, -0.068], [-0.046, -0.015]], 0.026, [0, 0.04, s * 0.19], [0, Math.PI / 2, 0], 0.01);
  }
  if (c.fine) for (const [x, y, z, r] of [[0.09, 0.02, 0.15, 0.018], [-0.12, -0.12, 0.12, 0.014], [0.13, -0.16, -0.1, 0.016], [-0.08, 0.1, -0.155, 0.012]] as const) c.ball(of('glass', 0xe6f8ff, 0.1, 0, 1), [x, y, z], [r, r, r]);
}

/** A vest: curved plates front and back, a gold stripe, buckled straps and stitching. */
function armor(c: Clay): void {
  const vest = of('quilt', 0x4b5563, 0.65, 0.2);
  const dark = of('webbing', 0x353d49, 0.8);
  const gold = of('plastic', 0xffd34f, 0.35, 0.4, 0.4);
  c.body(vest, [[-0.3, 0.235, 0.09, 0, 0, 3.4], [-0.26, 0.262, 0.105, 0, 0, 3.2], [-0.05, 0.25, 0.108, 0, 0, 3], [0.14, 0.275, 0.112, 0, 0, 3], [0.26, 0.225, 0.1, 0, 0, 3], [0.3, 0.17, 0.075, 0, 0, 3]]);
  for (const s of [-1, 1]) {
    c.box(dark, [0, -0.1, s * 0.105], [0.36, 0.26, 0.035], [0, 0, 0], 0.016);
    c.box(gold, [0, 0.115, s * 0.112], [0.42, 0.075, 0.022], [0, 0, 0], 0.01);
    // Three pouches in front, and a strap over each shoulder.
    if (s > 0) for (const x of [-0.12, 0, 0.12]) {
      c.box(vest, [x, -0.11, 0.13], [0.1, 0.16, 0.05], [0, 0, 0], 0.014);
      c.box(dark, [x, -0.05, 0.147], [0.105, 0.05, 0.03], [0, 0, 0], 0.01);
      if (c.fine) c.ball(gold, [x, -0.06, 0.163], [0.01, 0.01, 0.006]);
    }
    c.sweep(vest, [[s * 0.17, 0.2, 0.09], [s * 0.18, 0.34, 0.075], [s * 0.18, 0.4, 0], [s * 0.18, 0.34, -0.075], [s * 0.17, 0.2, -0.09]], 0.055, { flat: 0.42, up: [[0, 0, 1], [0, 0.6, 0.7], [0, 1, 0], [0, 0.6, -0.7], [0, 0, -1]] });
    c.box(gold, [s * 0.175, 0.255, 0.114], [0.085, 0.045, 0.02]);
    for (const y of [-0.2, -0.05]) c.sweep(dark, [[s * 0.2, y, 0.1], [s * 0.268, y, 0], [s * 0.2, y, -0.1]], 0.024, { flat: 0.35, up: [[0, 0, 1], [s, 0, 0], [0, 0, -1]] });
    if (c.fine) for (let i = 0; i < 9; i++) c.box(THREAD, [-0.16 + i * 0.04, 0.205, s * 0.111], [0.022, 0.005, 0.006]);
  }
}

/** An open red tin of shells: rolled edges, a stripe or two, wire handles, and brass shells with rims poking out. */
const ammo = (big: boolean) => (c: Clay): void => {
  const [wide, deep] = [big ? 1.1 : 0.66, big ? 0.56 : 0.4];
  const tin = of('paint', 0xe0453a, 0.4, 0.25, 0.15);
  const stripe = of('plastic', 0xffd23f, 0.45, 0, 0.3);
  const brass = of('metal', 0xffc53d, 0.22, 0.75, 0.2);
  const tip = of('metal', 0xb8703a, 0.3, 0.55, 0.1);
  c.box(tin, [0, -0.1, 0], [wide, 0.34, deep], [0, 0, 0], 0.045);
  for (const s of [-1, 1]) {
    c.box(tin, [0, 0.07, s * (deep / 2 - 0.012)], [wide + 0.03, 0.045, 0.042], [0, 0, 0], 0.018);
    c.box(tin, [s * (wide / 2 - 0.012), 0.07, 0], [0.042, 0.045, deep + 0.03], [0, 0, 0], 0.018);
    c.sweep(STEEL, [[s * (wide / 2), -0.02, -0.08], [s * (wide / 2 + 0.055), -0.05, -0.075], [s * (wide / 2 + 0.055), -0.05, 0.075], [s * (wide / 2), -0.02, 0.08]], 0.014);
    if (c.fine) for (const z of [-0.08, 0.08]) c.ball(STEEL, [s * (wide / 2 + 0.004), -0.02, z], [0.012, 0.026, 0.026]);
    if (c.fine) for (const x of [-1, 1]) for (const y of [-0.22, 0.02]) c.ball(STEEL, [x * (wide / 2 - 0.045), y, s * (deep / 2)], [0.014, 0.014, 0.008]);
  }
  for (const y of big ? [-0.18, -0.02] : [-0.1]) c.box(stripe, [0, y, 0], [wide + 0.014, big ? 0.06 : 0.09, deep + 0.014], [0, 0, 0], 0.012);
  c.box(of('paint', 0x7a1f1a, 0.8), [0, 0.07, 0], [wide - 0.06, 0.02, deep - 0.06]);
  for (const x of big ? [-0.42, -0.25, -0.08, 0.08, 0.25, 0.42] : [-0.19, 0, 0.19]) {
    c.turn(brass, [[0, 0.06], [0.075, 0.06], [0.075, 0.245, 0.01], [0.058, 0.285, 0.015], [0.058, 0.295]], [x, 0, 0]);
    c.turn(tip, [[0.056, 0.285], [0.057, 0.32, 0.02], [0.034, 0.405, 0.03], [0, 0.44]], [x, 0, 0]);
    if (c.fine) c.ring(of('metal', 0xd99b20, 0.3, 0.7), [x, 0.19, 0], 0.075, 0.005);
  }
};

/** A ghost's gift: soft wrapped corners, a ribbon both ways, a big looped bow and a tag. */
function gift(c: Clay): void {
  const wrap = of('plastic', 0xc77dff, 0.4, 0, 0.25);
  const ribbon = of('ripstop', 0xffd23f, 0.3, 0.2, 0.3);
  c.box(wrap, [0, -0.02, 0], [0.42, 0.32, 0.42], [0, 0, 0], 0.03);
  c.box(wrap, [0, 0.13, 0], [0.445, 0.09, 0.445], [0, 0, 0], 0.025);
  c.box(ribbon, [0, 0, 0], [0.454, 0.36, 0.08], [0, 0, 0], 0.012);
  c.box(ribbon, [0, 0, 0], [0.08, 0.36, 0.454], [0, 0, 0], 0.012);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const at = (r: number, y: number): Vec => [Math.sin(a) * r, 0.18 + y, Math.cos(a) * r];
    c.sweep(ribbon, [at(0.01, 0.01), at(0.09, 0.1), at(0.155, 0.095), at(0.13, 0.03), at(0.01, 0.01)], 0.03, { flat: 0.22, up: [[-Math.sin(a), 1, -Math.cos(a)], [-Math.sin(a), 1, -Math.cos(a)], [Math.sin(a), 0.4, Math.cos(a)], [0, -1, 0], [0, -1, 0]] });
  }
  c.ball(ribbon, [0, 0.205, 0], [0.035, 0.03, 0.035]);
  if (c.fine) {
    c.box(of('plastic', 0xfff3dc, 0.7), [0.13, 0.186, 0.14], [0.09, 0.008, 0.055], [0, 0.6, 0]);
    for (const [x, y] of [[-0.13, -0.1], [0.13, -0.02], [-0.12, 0.05], [0.14, -0.13]] as const) for (const s of [-1, 1]) {
      c.ball(of('plastic', 0xe6c2ff, 0.4, 0, 0.3), [x, y, s * 0.21], [0.02, 0.02, 0.006]);
      c.ball(of('plastic', 0xe6c2ff, 0.4, 0, 0.3), [s * 0.21, y, -x], [0.006, 0.02, 0.02]);
    }
  }
}

/** The same shape seen from both sides, for leaves. */
function bothSides(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const back = g.clone();
  const count = g.getAttribute('position').count;
  back.setIndex(Array.from({ length: count }, (_, i) => (i % 3 === 0 ? i : i % 3 === 1 ? i + 1 : i - 1)));
  const front = g.clone();
  front.setIndex(Array.from({ length: count }, (_, i) => i));
  return mergeGeometries([front, back]);
}

/** Which tree a disguise's toy one is: the same on every map. */
const TOY_TREE = 4;

/** A disguise: a toy version of the thing itself, in dark glasses with a big nose and a mustache. */
const costume = (kind: DisguiseKind) => (c: Clay): void => {
  const white = of('timber', 0xffffff, 0.8);
  const bark = of('bark', 0x8a6a4e, 0.9);
  const leaves = (shape: THREE.BufferGeometry, color: number, at: Vec, size: number) => c.add(bothSides(shape), coat(color, 0.8, 0, 0.12), at, [size, size, size]);
  /** Where the glasses sit: this high, and this far out in front. */
  let face: [number, number] = [0.02, 0.3];
  if (kind === 'bush') {
    leaves(bushTop(c.fine), 0x5fae48, [0, -0.28, 0], 0.46);
    face = [0.02, 0.36];
  } else if (kind === 'tree') {
    const { wood, green } = treeParts('pine', TOY_TREE, c.fine);
    c.add(wood, bark, [0, -0.46, 0], [0.13, 0.13, 0.13]);
    leaves(green.toNonIndexed(), 0x3a8a49, [0, -0.46, 0], 0.13);
    face = [0, 0.31];
  } else if (kind === 'palm') {
    const { wood, green } = treeParts('palm', TOY_TREE, c.fine);
    c.add(wood, bark, [-0.03, -0.43, 0], [0.13, 0.105, 0.13]);
    leaves(green.toNonIndexed(), 0x5fae48, [-0.03, -0.43, 0], 0.115);
    face = [0, 0.07];
  } else if (kind === 'gnome') {
    const coatBlue = of('cloth', 0x2f6fc8, 0.55, 0, 0.12);
    const beard = of('hair', 0xf6f3ea, 0.8);
    c.body(coatBlue, [[-0.42, 0.17, 0.15], [-0.38, 0.215, 0.195], [-0.22, 0.22, 0.2], [-0.05, 0.16, 0.145], [0, 0.1, 0.1]]);
    c.box(of('leather', 0x3a2a1c, 0.7), [0, -0.25, 0], [0.44, 0.05, 0.4], [0, 0, 0], 0.024);
    c.box(of('metal', 0xffd23f, 0.3, 0.6), [0, -0.25, 0.2], [0.075, 0.065, 0.02]);
    for (const s of [-1, 1]) {
      c.ball(of('boot', 0x3a2a1c, 0.7), [s * 0.09, -0.42, 0.05], [0.09, 0.055, 0.13]);
      c.sweep(coatBlue, [[s * 0.14, -0.08, 0], [s * 0.23, -0.17, 0.05], [s * 0.19, -0.23, 0.15]], 0.05);
      c.ball(of('skin', 0xf6c7a8, 0.6), [s * 0.18, -0.24, 0.17], [0.045, 0.045, 0.045]);
    }
    c.ball(of('skin', 0xf6c7a8, 0.6), [0, 0.06, 0], [0.16, 0.15, 0.155]);
    c.body(beard, [[-0.2, 0.01, 0.01, 0.17], [-0.12, 0.075, 0.03, 0.155], [0, 0.13, 0.06, 0.1], [0.05, 0.12, 0.06, 0.07]]);
    const hat = of('felt', 0xd8322e, 0.6, 0, 0.12);
    c.turn(hat, [[0.12, 0.14], [0.195, 0.13, 0.02], [0.19, 0.17, 0.02], [0.13, 0.3, 0.06], [0.075, 0.42, 0.05], [0.03, 0.53, 0.02], [0, 0.55]], [0, 0, 0]);
    face = [0.08, 0.17];
  } else if (kind === 'crate') {
    c.add(propShape('crate', c.fine), white, [0, -0.26, 0], [0.347, 0.347, 0.347]);
    face = [0.03, 0.28];
  } else {
    c.add(propShape('trashcan', c.fine), of('metal', 0xffffff, 0.4, 0.45, 0.06), [0, -0.29, 0], [0.56, 0.56, 0.56]);
    face = [0.02, 0.235];
  }
  const [up, out] = face;
  for (const s of [-1, 1]) {
    c.ball(DARK, [s * 0.095, up + 0.06, out], [0.075, 0.06, 0.03]);
    c.ring(DARK, [s * 0.095, up + 0.06, out + 0.006], 0.07, 0.01, [Math.PI / 2, 0, 0], [1.08, 1, 0.88]);
    if (c.fine) c.ball(of('glass', 0xffffff, 0.2, 0, 0.5), [s * 0.095 - 0.025, up + 0.085, out + 0.026], [0.016, 0.009, 0.006], [0, 0, 0.6]);
    c.sweep(DARK, [[s * 0.16, up + 0.075, out - 0.01], [s * 0.185, up + 0.08, out - 0.08], [s * 0.18, up + 0.06, out - 0.16]], 0.011);
    // Half a mustache, curling up at its end.
    c.sweep(DARK, [[s * 0.008, up - 0.085, out + 0.045], [s * 0.06, up - 0.1, out + 0.04], [s * 0.115, up - 0.09, out + 0.02], [s * 0.145, up - 0.055, out + 0.005]], (t) => 0.03 * (1 - t * 0.75));
  }
  c.sweep(DARK, [[-0.04, up + 0.075, out + 0.012], [0, up + 0.088, out + 0.024], [0.04, up + 0.075, out + 0.012]], 0.011);
  c.ball(of('plastic', 0xff9f8a, 0.5, 0, 0.15), [0, up - 0.02, out + 0.05], [0.055, 0.065, 0.065]);
  if (c.fine) for (const s of [-1, 1]) c.ball(of('plastic', 0xe07f6a, 0.6), [s * 0.022, up - 0.062, out + 0.082], [0.012, 0.009, 0.012]);
};

const GOODS = {
  health, shield, armor, gift, ammo: ammo(false), bigammo: ammo(true),
  bush: costume('bush'), tree: costume('tree'), gnome: costume('gnome'), crate: costume('crate'), trashcan: costume('trashcan'), palm: costume('palm'),
};
export type Good = keyof typeof GOODS;
export const GOOD_NAMES = Object.keys(GOODS) as Good[];
export const isGood = (kind: string): kind is Good => kind in GOODS;

const made = new Map<string, THREE.BufferGeometry>();
function shapeOf(name: string, version: Detail, make: (c: Clay) => void, smooth = 0.8): THREE.BufferGeometry {
  const key = `${name}/${version}`;
  let shape = made.get(key);
  if (!shape) {
    const c = new Clay(version, smooth);
    make(c);
    shape = c.build().shape;
    if (version === 'full') shape = withShadow(shape, shapeOf(name, 'lighter', make, smooth));
    made.set(key, shape);
  }
  return shape;
}
function meshOf(name: string, version: Detail, make: (c: Clay) => void): THREE.Mesh {
  const mesh = lightShadow(new THREE.Mesh(shapeOf(name, version, make), clayMaterial()));
  mesh.castShadow = true;
  return mesh;
}

/** What's in a pickup that isn't a weapon, full or lighter: one mesh. */
export const goodMesh = (kind: Good, version: Detail): THREE.Mesh => meshOf(kind, version, GOODS[kind]);

// --- Loot boxes ---

const TEAL = of('timber', 0x1fa8a0, 0.45, 0, 0.12);
const CREAM = of('timber', 0xfff3dc, 0.55);
const CORAL = of('timber', 0xff7f6b, 0.4, 0, 0.12);

/** A loot box without its lid: rounded teal boards, cream corners with screws, googly eyes in rims, and light leaking out of the top. */
export const lootBody = (version: Detail): THREE.Mesh => meshOf('loot body', version, (c) => {
  for (const [y, h] of [[0.21, 0.215], [0.44, 0.215], [0.67, 0.215]] as const) c.box(TEAL, [0, y, 0], [1.3, h, 0.96], [0, 0, 0], 0.035);
  c.box(of('timber', 0x14706b, 0.7), [0, 0.42, 0], [1.26, 0.7, 0.92]);
  c.box(CREAM, [0, 0.07, 0], [1.4, 0.14, 1.06], [0, 0, 0], 0.045);
  for (const x of [-0.62, 0.62]) for (const z of [-0.45, 0.45]) {
    c.box(CREAM, [x, 0.42, z], [0.17, 0.74, 0.17], [0, 0, 0], 0.045);
    if (c.fine) for (const y of [0.24, 0.62]) {
      c.turn(STEEL, [[0, 0], [0.03, 0], [0.026, 0.014, 0.006], [0, 0.018]], [x, y, z + Math.sign(z) * 0.083], [Math.sign(z) * Math.PI / 2, 0, 0]);
      c.box(DARK, [x, y, z + Math.sign(z) * 0.101], [0.036, 0.006, 0.004], [0, 0, 0.6]);
    }
  }
  c.box(of('glass', 0x5dffd0, 0.4, 0, 1.6), [0, 0.82, 0], [1.22, 0.12, 0.88], [0, 0, 0], 0.03);
  for (const s of [-1, 1]) {
    c.ball(of('plastic', 0xffffff, 0.15), [s * 0.24, 0.5, 0.49], [0.17, 0.17, 0.07]);
    c.ring(CREAM, [s * 0.24, 0.5, 0.488], 0.172, 0.02, [Math.PI / 2, 0, 0]);
    c.ball(of('plastic', 0x16161a, 0.2), [s * 0.21, 0.46 + s * 0.03, 0.54], [0.08, 0.08, 0.04]);
    if (c.fine) c.ball(of('plastic', 0xffffff, 0.1, 0, 0.6), [s * 0.21 + 0.03, 0.495 + s * 0.03, 0.575], [0.02, 0.02, 0.008]);
    // Rope handles on the ends.
    c.sweep(of('webbing', 0xe6d3a4, 0.95), [[s * 0.66, 0.56, -0.15], [s * 0.74, 0.46, -0.11], [s * 0.755, 0.43, 0], [s * 0.74, 0.46, 0.11], [s * 0.66, 0.56, 0.15]], 0.028);
    for (const z of [-0.15, 0.15]) c.ball(CREAM, [s * 0.665, 0.565, z], [0.04, 0.05, 0.05]);
  }
  // A wobbly grin.
  c.sweep(DARK, [[-0.14, 0.27, 0.488], [-0.05, 0.235, 0.492], [0.06, 0.25, 0.492], [0.15, 0.3, 0.488]], 0.017);
});

/** A loot box's lid, its middle at the hinge line's height: domed coral boards, a cream band with a clasp, and a knob. */
export const lootLid = (version: Detail): THREE.Mesh => meshOf('loot lid', version, (c) => {
  c.box(CORAL, [0, 0.075, 0], [1.42, 0.17, 1.08], [0, 0, 0], 0.06);
  c.body(CORAL, [[0.13, 0.66, 0.49, 0, 0, 6], [0.2, 0.6, 0.43, 0, 0, 5], [0.255, 0.46, 0.31, 0, 0, 4], [0.275, 0.2, 0.12, 0, 0, 3]]);
  c.box(CREAM, [0, 0.075, 0], [0.24, 0.19, 1.11], [0, 0, 0], 0.045);
  c.sweep(CREAM, [[0, 0.14, 0.5], [0, 0.225, 0.4], [0, 0.275, 0.2], [0, 0.285, 0], [0, 0.275, -0.2], [0, 0.225, -0.4], [0, 0.14, -0.5]], 0.115, { flat: 0.2, up: [[0, 0.3, 1], [0, 0.8, 0.6], [0, 1, 0.2], [0, 1, 0], [0, 1, -0.2], [0, 0.8, -0.6], [0, 0.3, -1]] });
  c.turn(CREAM, [[0.06, 0.27], [0.07, 0.29, 0.01], [0.055, 0.31, 0.01], [0.055, 0.32]]);
  c.ball(CREAM, [0, 0.36, 0], [0.105, 0.09, 0.105]);
  c.box(of('metal', 0xffd23f, 0.3, 0.6), [0, 0.02, 0.555], [0.13, 0.15, 0.03], [0, 0, 0], 0.012);
  c.ball(DARK, [0, 0.03, 0.57], [0.02, 0.02, 0.008]);
  if (c.fine) for (const x of [-0.6, -0.36, 0.36, 0.6]) for (const s of [-1, 1]) c.ball(STEEL, [x, 0.075, s * 0.541], [0.024, 0.024, 0.01]);
});

// --- Bounce pads ---

const PINK = 0xff3fc8;

/** A bounce pad's frame, `radius` across its mat: a padded steel ring on feet, with real springs all round. */
export const padFrame = (radius: number, version: Detail): THREE.Mesh => meshOf(`pad ${radius}`, version, (c) => {
  const steel = of('paint', 0x2b3445, 0.4, 0.6);
  const yellow = of('paint', 0xffd23f, 0.35, 0.4);
  const around = c.fine ? 64 : 32;
  c.turn(steel, [[radius - 0.3, 0.02], [radius + 0.2, 0.02, 0.03], [radius + 0.24, 0.1, 0.04], [radius + 0.16, 0.24, 0.05], [radius + 0.02, 0.25, 0.03], [radius - 0.02, 0.1], [0, 0.09]], [0, 0, 0], [0, 0, 0], around);
  // Stripes of padding over the ring.
  const pads = 16;
  for (let i = 0; i < pads; i++) {
    const a = ((i + 0.5) / pads) * Math.PI * 2;
    c.sweep(i % 2 ? yellow : of('leather', 0xf3f6fa, 0.5), [-1, 0, 1].map((k): Vec => {
      const b = a + (k * Math.PI * 0.82) / pads;
      return [Math.sin(b) * (radius + 0.09), 0.245, Math.cos(b) * (radius + 0.09)];
    }), 0.1, { flat: 0.38, up: [0, 1, 0], sides: c.fine ? 8 : 5, steps: 4 });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const [x, z] = [Math.sin(a) * (radius + 0.25), Math.cos(a) * (radius + 0.25)];
    c.rod(steel, [x, 0.03, z], 0.13, 0.06);
    c.rod(of('metal', 0x8a94a4, 0.35, 0.7), [x, 0.2, z], 0.035, 0.34);
    // The coil itself.
    const turns = 5;
    const spots = turns * (c.fine ? 8 : 5);
    c.sweep(yellow, Array.from({ length: spots + 1 }, (_, k): Vec => {
      const b = (k / spots) * turns * Math.PI * 2;
      return [x + Math.sin(b) * 0.085, 0.07 + (k / spots) * 0.27, z + Math.cos(b) * 0.085];
    }), 0.019, { sides: c.fine ? 6 : 4, steps: 2 });
    c.turn(steel, [[0, 0.34], [0.11, 0.34], [0.11, 0.385, 0.02], [0.05, 0.42, 0.02], [0, 0.42]], [x, 0, z]);
  }
});

/** A bounce pad's mat, which squashes: a glowing pink skin with a stitched edge and a white bullseye. Its foot is at 0. */
export const padMat = (radius: number, version: Detail): THREE.Mesh => meshOf(`pad mat ${radius}`, version, (c) => {
  const pink = of('canvas', PINK, 0.35, 0, 0.6);
  const around = c.fine ? 64 : 32;
  const r = radius - 0.1;
  c.turn(pink, [[r - 0.05, 0], [r, 0.02, 0.02], [r, 0.1, 0.03], [r - 0.12, 0.125, 0.03], [r - 0.2, 0.105, 0.02], [0.5, 0.11], [0, 0.115]], [0, 0, 0], [0, 0, 0], around);
  c.turn(of('canvas', 0xffffff, 0.3, 0, 0.8), [[0.44, 0.105], [0.45, 0.126, 0.01], [0, 0.13]], [0, 0, 0], [0, 0, 0], around);
  c.turn(of('canvas', 0xffffff, 0.3, 0, 0.6), [[0.92, 0.1], [0.94, 0.122, 0.01], [1.02, 0.122, 0.01], [1.04, 0.1]], [0, 0, 0], [0, 0, 0], around);
  // An arrow up, so it's plain what it does.
  c.box(pink, [0, 0.133, 0.06], [0.1, 0.012, 0.3]);
  for (const s of [-1, 1]) c.box(pink, [s * 0.075, 0.133, -0.11], [0.09, 0.012, 0.28], [0, -s * 0.75, 0]);
  const stitches = c.fine ? 48 : 0;
  for (let i = 0; i < stitches; i++) {
    const a = (i / stitches) * Math.PI * 2;
    c.box(of('webbing', 0xffd6f3, 0.6, 0, 0.4), [Math.sin(a) * (r - 0.155), 0.124, Math.cos(a) * (r - 0.155)], [0.07, 0.012, 0.018], [0, a, 0]);
  }
});

// --- The magic mushrooms ---

/** A mushroom's stem, 1 high and 1 in radius: a bulb at its foot, a waist, and a frilly skirt under the cap. */
export const mushroomStem = (version: Detail): THREE.Mesh => meshOf('stem', version, (c) => {
  const pale = of('skin', 0xfff3dc, 0.8);
  c.body(pale, [[0, 1.12, 1.12], [0.08, 1.24, 1.24], [0.22, 1.1, 1.1], [0.5, 0.86, 0.86], [0.8, 0.84, 0.84], [1.16, 1.02, 1.02]]);
  const around = c.fine ? 48 : 20;
  const skirt = (flip: number) => surface(around, c.fine ? 5 : 2, (u, v) => {
    const a = u * Math.PI * 2 * flip;
    const frill = 1 + 0.05 * Math.sin(a * 12) * v;
    const r = (0.86 + 0.62 * v ** 0.8) * frill;
    return [Math.sin(a) * r, 0.8 - 0.12 * v * v, Math.cos(a) * r];
  });
  for (const flip of [1, -1]) c.add(skirt(flip), of('skin', 0xffeac4, 0.8));
});

const capShapes: Partial<Record<Detail, THREE.BufferGeometry>> = {};
/** A mushroom's cap, 1 across and 1 high, with a rolled rim: its color and glow come from its paint. */
export function mushroomCap(version: Detail): THREE.BufferGeometry {
  return (capShapes[version] ??= new Clay(version, 0.9).turn(of('skin', 0xffffff, 0.45), [
    [0.9, 0.07, 0.02], [0.955, -0.045, 0.04], [1.0, 0.02, 0.05], [0.985, 0.2, 0.08], [0.9, 0.44, 0.14], [0.72, 0.69, 0.16], [0.46, 0.89, 0.14], [0.2, 0.985, 0.08], [0, 1],
  ], [0, 0, 0], [0, 0, 0], version === 'full' ? 48 : 24).build().shape);
}

/** What's under a cap, and the spots on top: gills all the way round, from the stem out to the rim. */
export const mushroomGills = (version: Detail): THREE.Mesh => meshOf('gills', version, (c) => {
  const cream = of('skin', 0xffe9c9, 0.75, 0, 0.25);
  const count = c.fine ? 44 : 20;
  const around = c.fine ? 40 : 20;
  // The skin they hang from, seen from below.
  c.add(surface(around, 3, (u, v) => {
    const a = u * Math.PI * 2;
    const r = 0.2 + 0.74 * v;
    return [Math.sin(a) * r, 0.24 - 0.2 * v * v, Math.cos(a) * r];
  }), of('skin', 0xa8743f, 0.95));
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    // Every other gill is short, as on a real one.
    const from = i % 2 ? 0.55 : 0.24;
    const steps = 4;
    for (const side of [1, -1]) {
      c.add(surface(steps, 1, (u, v) => {
        const r = from + (0.93 - from) * u;
        const t = (r - 0.2) / 0.74;
        const deep = 0.16 * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) + 0.015;
        const out = side * 0.007;
        const y = 0.245 - 0.2 * t * t - (side > 0 ? 1 - v : v) * deep;
        return [Math.sin(a) * r + Math.cos(a) * out, y, Math.cos(a) * r - Math.sin(a) * out];
      }, false), cream);
    }
  }
  const spot = of('skin', 0xffffff, 0.5, 0, 0.3);
  for (const [a, e, r] of [[0, 1.5, 0.16], [0.3, 0.6, 0.14], [1.5, 0.75, 0.12], [2.6, 0.55, 0.15], [3.7, 0.7, 0.12], [4.9, 0.6, 0.14], ...(c.fine ? [[0.95, 0.98, 0.07], [2.1, 1.05, 0.08], [3.2, 0.95, 0.07], [4.3, 1.02, 0.08], [5.6, 0.95, 0.07], [5.4, 0.3, 0.07], [2.0, 0.3, 0.06]] : [])] as const) {
    const out = Math.cos(e!) * 0.985;
    c.ball(spot, [Math.sin(a!) * out, Math.sin(e!) * 0.985, Math.cos(a!) * out], [r!, r! * 0.45, r!], [(Math.PI / 2 - e!) * Math.cos(a!), 0, -(Math.PI / 2 - e!) * Math.sin(a!)]);
  }
});

