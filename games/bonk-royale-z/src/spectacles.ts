import * as THREE from 'three';
import { ARROW_COLOR } from './bodywork.ts';
import { cladMaterial, stuffCode } from './cladding.ts';
import { alienHead } from './folk.ts';
import type { Material } from './materials.ts';
import { Clay, of, sliceAt, surface } from './sculpt.ts';
import type { Coat, Slice } from './sculpt.ts';
import type { Vec } from './shapes.ts';

/**
 * The pieces of the events in high poly: the UFOs, the pirate ship, its chest and cannonballs, the
 * disco ball, the kraken's tentacles and the tsunami. Full and lighter versions of the simple ones
 * in models.ts and client.ts, the same size and moving the same way.
 */

const SIDES = [1, -1] as const;
const LENGTHWISE: Vec = [Math.PI / 2, 0, 0];

/** Gives a shape made without `Clay` the one coat all over that `clayMaterial` looks for: how it shines and what it's made of. */
function finished(g: THREE.BufferGeometry, stuff: Material, rough: number, metal = 0, glow = 0): THREE.BufferGeometry {
  const finish = new Float32Array(g.getAttribute('position').count * 4);
  for (let i = 0; i < finish.length; i += 4) finish.set([rough, metal, glow, stuffCode(stuff)], i);
  g.setAttribute('finish', new THREE.BufferAttribute(finish, 4));
  return g;
}
/** A material that's made the first time it's wanted, and then shared by every round. */
function once(make: () => THREE.MeshStandardMaterial): () => THREE.MeshStandardMaterial {
  let made: THREE.MeshStandardMaterial | null = null;
  return () => made ??= make();
}

// --- The UFOs ---

const HULL = of('plating', 0xc8d0da, 0.28, 0.45);
const HULL_DARK = of('plating', 0x7a828e, 0.4, 0.4);
const HULL_SEAM = of('plating', 0x565e6a, 0.5, 0.4);
const SLIME = of('glass', 0x7dff6a, 0.3, 0, 1.2);

/** A saucer's hull, 9.3 out to its rim: panels, rivets, portholes, a glowing hatch underneath, and an alien at the controls under the dome. */
export const saucerHull = (c: Clay): void => {
  const around = c.fine ? 96 : 40;
  // One smooth turned shape: a dished underside, a sharp rim, and a shoulder up to the dome.
  c.turn(HULL, [[2.6, -1.62], [4.6, -1.5, 0.3], [6.6, -1.0, 0.8], [8.7, -0.3, 0.4], [9.0, 0, 0.3], [8.7, 0.32, 0.4], [6.4, 1.0, 0.9], [4.1, 1.38, 0.3], [3.7, 1.5, 0.1], [3.4, 1.42]], [0, 0, 0], [0, 0, 0], around);
  c.turn(HULL_DARK, [[8.6, -0.18], [9.22, -0.16, 0.06], [9.32, 0, 0.1], [9.22, 0.16, 0.06], [8.6, 0.18]], [0, 0, 0], [0, 0, 0], around);
  for (const [r, y] of [[6.55, 0.93], [6.7, -0.95]] as const) c.ring(HULL_SEAM, [0, y, 0], r, 0.045);
  // The engine underneath, with vents, round the hatch the beam comes from.
  c.turn(HULL_DARK, [[2.2, -2.0], [2.75, -1.98, 0.08], [3.3, -1.8, 0.12], [4.3, -1.75, 0.15], [4.6, -1.45]], [0, 0, 0], [0, 0, 0], around);
  c.turn(SLIME, [[0, -1.9], [2.2, -1.82], [2.3, -1.6]], [0, 0, 0], [0, 0, 0], around);
  const vents = c.fine ? 24 : 12;
  for (let i = 0; i < vents; i++) {
    const a = (i / vents) * Math.PI * 2;
    c.box(HULL_SEAM, [Math.sin(a) * 3.75, -1.79, Math.cos(a) * 3.75], [0.18, 0.1, 0.75], [0, a, 0], 0.04);
  }
  const panels = 16;
  for (let i = 0; i < panels; i++) {
    const a = (i / panels) * Math.PI * 2;
    const at = (r: number, y: number, turn = a): Vec => [Math.sin(turn) * r, y, Math.cos(turn) * r];
    c.sweep(HULL_SEAM, [at(4.3, 1.36), at(6.4, 0.955), at(8.5, 0.36)], 0.035, { sides: 4, steps: c.fine ? 6 : 3 });
    c.sweep(HULL_SEAM, [at(4.7, -1.46), at(6.5, -1.01), at(8.5, -0.35)], 0.035, { sides: 4, steps: c.fine ? 6 : 3 });
    // A porthole with a lit window in every other panel, and rivets along the seams.
    if (i % 2 === 0) {
      const mid = a + Math.PI / panels;
      const tip: Vec = [0.28 * Math.cos(mid), 0, -0.28 * Math.sin(mid)];
      c.turn(HULL_DARK, [[0.32, -0.05], [0.56, -0.03, 0.04], [0.52, 0.13, 0.04], [0.4, 0.13, 0.02], [0.38, 0.04]], at(5.4, 1.17, mid), tip);
      c.turn(of('glass', 0xffe9a0, 0.3, 0, 0.9), [[0.4, 0.07], [0, 0.09]], at(5.4, 1.17, mid), tip);
    }
    if (c.fine) for (const r of [4.9, 5.7, 7.2, 7.9]) for (const d of [-0.11, 0.11]) c.turn(HULL_SEAM, [[0.06, -0.02], [0.045, 0.045, 0.02], [0, 0.055]], at(r, r > 6.4 ? 1.0 - (r - 6.4) * 0.284 : 1.36 - (r - 4.3) * 0.193, a + d / r * 2), [0, 0, 0], 6);
  }
  // A collar round the dome, the control desk, and the pilot looking out.
  c.turn(HULL_DARK, [[3.35, 1.25], [3.85, 1.28, 0.05], [3.8, 1.62, 0.09], [3.5, 1.66, 0.05], [3.4, 1.5]], [0, 0, 0], [0, 0, 0], around);
  c.turn(of('rubber', 0x3a4250, 0.7), [[3.4, 1.35], [0, 1.36]], [0, 0, 0], [0, 0, 0], around);
  c.turn(HULL_DARK, [[0.9, 1.3], [1.0, 1.7, 0.1], [1.5, 1.8, 0.05], [1.45, 1.95, 0.05], [0, 1.95]], [0, 0, 1.45], [0, 0, 0]);
  for (const [i, color] of [0xff5a5a, 0xffd23f, 0x4fd3ff, 0xb46bff, 0x7dff6a].entries()) c.ball(of('glass', color, 0.3, 0, 0.9), [(i - 2) * 0.42, 1.98, 1.75 - Math.abs(i - 2) * 0.12], [0.13, 0.09, 0.13]);
  const pilot = new Clay(c.detail, 1);
  alienHead(pilot);
  const { shape } = pilot.build();
  c.add(shape, of('slick', 0xffffff, 0.45), [0, 2.35, 0.1], [2.5, 2.5, 2.5]);
  c.turn(of('metal', 0xb4bcc6, 0.3, 0.7), [[0, 1.3], [0.62, 1.32, 0.1], [0.5, 1.75, 0.15], [0.2, 1.86]], [0, 0, 0.1]);
};
/** The dome over the pilot: see-through glass, brighter toward its edge. */
export const domeShape = (fine: boolean): THREE.BufferGeometry =>
  new Clay(fine ? 'full' : 'lighter').add(new THREE.SphereGeometry(1, fine ? 48 : 24, fine ? 20 : 10, 0, Math.PI * 2, 0, Math.PI / 2), of('glass', 0x9ff0ff, 0.04, 0.15)).build().shape;
export const domeGlass = once(() => cladMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0x2a8fb0, emissiveIntensity: 0.35, transparent: true, opacity: 0.34, depthWrite: false })));

// --- The pirates ---

const WOOD = of('timber', 0x7a4a26, 0.75);
const WOOD_LIGHT = of('timber', 0x96613a, 0.8);
const DARK_WOOD = of('timber', 0x4f2e17, 0.8);
const GOLD = of('metal', 0xe8b44a, 0.28, 0.65);
const SAIL = of('sail', 0xf3ead2, 0.9);
const SAIL_SEAM = of('sail', 0xd6c8a4, 0.9);
const BLACK = of('sail', 0x1b1b1f, 0.6);
const BONE = of('plastic', 0xf6f3ea, 0.5);
const IRON = of('iron', 0x2b2b30, 0.42, 0.65);
const ROPE = of('webbing', 0xc2a878, 0.95);
const GLASS = of('glass', 0xffd27a, 0.35, 0, 0.65);
const CLARET = of('timber', 0xa92f2c, 0.6);

/** The hull along its length, stern to bow: [z, half as wide, half as high, how far up, how square]. */
const KEEL: readonly (readonly [number, number, number, number, number])[] = [
  [-9.1, 0, 0, 1.9, 3], [-8.9, 2.3, 1.5, 1.6, 3.4], [-7, 3.05, 2.2, 0.9, 3], [-4, 3.45, 2.45, 0.5, 2.7], [0, 3.6, 2.55, 0.35, 2.6], [4, 3.35, 2.45, 0.5, 2.5], [7.5, 2.35, 2.05, 0.95, 2.3], [9.8, 1.05, 1.4, 1.65, 2.1], [11, 0, 0, 2.5, 2],
];
/** How far out the hull's side is at z, at this height. */
function sideAt(z: number, y: number): number {
  let i = 0;
  while (i < KEEL.length - 2 && KEEL[i + 1]![0] < z) i++;
  const [a, b] = [KEEL[i]!, KEEL[i + 1]!];
  const t = Math.max(0, Math.min(1, (z - a[0]) / (b[0] - a[0])));
  const at = (k: number) => a[k]! + (b[k]! - a[k]!) * t;
  const up = Math.min(0.999, Math.abs(y - at(3)) / (at(2) || 1));
  return at(1) * (1 - up ** at(4)) ** (1 / at(4));
}
/** The deck's height, and where the hull's sides stop curving in and go straight up past it. */
const DECK = 2.12;
const STRAIGHT = 1.5;
/** How high the sides go: up toward the bow and the stern. */
const sheer = (z: number) => 2.45 + Math.max(0, z - 2) ** 2 * 0.012 + Math.max(0, -z - 3) ** 2 * 0.012;
const shipSide = (z: number, y: number) => sideAt(z, Math.min(y, STRAIGHT));

/** The ship but for its sails and flag. `cannons` are its cannons' mouths. */
export const shipHull = (cannons: readonly Vec[]) => (c: Clay): void => {
  // Round below, flat along the deck, with planked sides that stand up past it.
  const [around, rows] = c.fine ? [56, 36] : [24, 16];
  const ends = [KEEL[0]![0], KEEL.at(-1)![0]] as const;
  const slices = KEEL.map(([z, w, h, y, q]): Slice => [z, w, h, y, 0, q]);
  c.add(surface(around, rows, (u, v) => {
    const [z, w, h, y, , q] = sliceAt(slices, v);
    const a = -u * Math.PI * 2;
    const p = (n: number) => Math.sign(n) * Math.abs(n) ** (2 / q);
    return [p(Math.sin(a)) * w, Math.min(DECK, y + p(Math.cos(a)) * h), z];
  }), WOOD);
  for (const s of SIDES) for (const face of SIDES) c.add(surface(rows, 2, (u, v) => {
    const z = ends[0] + 0.25 + (s * face > 0 ? 1 - u : u) * (ends[1] - ends[0] - 0.6);
    const low = STRAIGHT - 0.35;
    return [s * Math.max(0, shipSide(z, STRAIGHT) + (face > 0 ? 0.03 : -0.13)), low + v * (sheer(z) - low), z];
  }, false), face > 0 ? WOOD : WOOD_LIGHT);
  // Planks along its sides, a gold stripe, and a rail that rises toward the bow.
  const stations = c.fine ? [-8.7, -7, -5, -3, -1, 1, 3, 5, 7, 8.5, 9.8] : [-8.7, -5.5, -2, 1.5, 5, 8, 9.8];
  const line = (paint: Coat, y: (z: number) => number, s: number, thick: number, out = 0, flat = 1) => c.sweep(paint, stations.map((z): Vec => [s * (shipSide(z, y(z)) + out), y(z), z]), thick, { sides: c.fine ? 7 : 4, steps: 4, flat, up: [1, 0, 0] });
  for (const s of SIDES) {
    for (const y of c.fine ? [-0.2, 0.2, 0.6, 1.0, 1.45] : [0.2, 1.0]) line(DARK_WOOD, () => y, s, 0.035);
    line(GOLD, (z) => sheer(z) - 0.42, s, 0.13, 0.02, 0.6);
    line(DARK_WOOD, sheer, s, 0.16, 0.04);
    // Bulwark posts with a handrail over them.
    const posts = c.fine ? 25 : 11;
    for (let i = 0; i < posts; i++) {
      const z = -4.1 + (i / (posts - 1)) * 12.6;
      const x = s * (shipSide(z, 2) - 0.05);
      c.turn(i % 6 ? WOOD_LIGHT : DARK_WOOD, [[0.07, 0], [0.09, 0.12, 0.03], [0.05, 0.3, 0.03], [0.09, 0.5, 0.03], [0.07, 0.72]], [x, sheer(z), z], [0, 0, 0], c.fine ? 8 : 5);
    }
    const rail = (c.fine ? [-4.1, -2, 0, 2, 4, 6, 7.6, 8.5] : [-4.1, 0, 4, 8.5]).map((z): Vec => [s * (shipSide(z, 2) - 0.05), sheer(z) + 0.76, z]);
    c.sweep(DARK_WOOD, rail, 0.14, { flat: 0.6, up: [0, 1, 0], steps: 4 });
    // An anchor hung from the bow.
    c.sweep(IRON, [[s * 2.0, 2.6, 8.0], [s * 2.15, 1.9, 8.0], [s * 2.2, 1.0, 8.0]], 0.07);
    c.sweep(IRON, [[s * 2.2, 1.35, 7.45], [s * 2.22, 1.0, 7.65], [s * 2.22, 0.88, 8.0], [s * 2.22, 1.0, 8.35], [s * 2.2, 1.35, 8.55]], (t) => 0.05 + Math.sin(t * Math.PI) * 0.05);
    c.ring(IRON, [s * 2.02, 2.68, 8.0], 0.13, 0.04, [0, 0, Math.PI / 2]);
  }
  // The deck, plank by plank, with hatches and barrels.
    const planks = c.fine ? 13 : 7;
  for (let i = 0; i < planks; i++) {
    const x = -2.4 + (i / (planks - 1)) * 4.8;
    c.box(i % 2 ? WOOD_LIGHT : WOOD, [x, 2.15, 1.4 - Math.abs(x) * 0.5], [(4.8 / (planks - 1)) * 0.93, 0.08, 11.6 - Math.abs(x) * 1.9], [0, 0, 0], 0.02);
  }
  c.box(DARK_WOOD, [0, 2.26, 0.6], [1.9, 0.24, 1.6], [0, 0, 0], 0.06);
  for (let i = 0; i < 5; i++) c.box(WOOD_LIGHT, [-0.68 + i * 0.34, 2.4, 0.6], [0.12, 0.08, 1.45], [0, 0, 0], 0.03);
  for (const [x, z] of [[1.9, -2.6], [2.1, -1.6], [-2, 5.6]] as const) {
    c.turn(WOOD_LIGHT, [[0, 0], [0.36, 0, 0.04], [0.46, 0.5, 0.3], [0.36, 1.0, 0.04], [0, 1.0]], [x, 2.18, z]);
    for (const y of [0.2, 0.8]) c.ring(IRON, [x, 2.18 + y, z], 0.43, 0.035);
  }
  // The bowsprit with its ropes, and a gold lobster claw for a figurehead.
  c.sweep(WOOD, [[0, 2.3, 9.2], [0, 3.1, 11.3], [0, 3.9, 13.6]], (t) => 0.34 - t * 0.2);
  for (const z of [10.2, 11.6]) c.ring(ROPE, [0, 2.3 + (z - 9.2) * 0.37, z], 0.33 - (z - 9.2) * 0.04, 0.05, [1.22, 0, 0]);
  c.sweep(GOLD, [[0, 1.0, 10.2], [0, 1.4, 11.0], [0, 1.9, 11.5]], (t) => 0.3 + t * 0.18);
  c.sweep(GOLD, [[0, 1.8, 11.5], [0, 2.4, 12.0], [0, 2.75, 12.6], [0, 2.7, 13.0]], (t) => 0.42 * (1 - t * 0.75));
  c.sweep(GOLD, [[0, 1.8, 11.6], [0, 1.95, 12.2], [0, 2.25, 12.7]], (t) => 0.27 * (1 - t * 0.7));
  // The captain's cabin at the back: timbers, a door, leaded windows with a glow, a balcony and lanterns.
  c.box(WOOD, [0, 3.6, -6.2], [5.5, 2.6, 4], [0, 0, 0], 0.12);
  c.box(DARK_WOOD, [0, 5, -6.2], [6, 0.3, 4.4], [0, 0, 0], 0.1);
  for (const y of c.fine ? [2.75, 3.15, 3.55, 3.95, 4.35] : [3.1, 4.1]) {
    for (const s of SIDES) c.box(DARK_WOOD, [s * 2.76, y, -6.2], [0.03, 0.05, 3.9]);
    c.box(DARK_WOOD, [0, y, -4.19], [5.3, 0.05, 0.03]);
  }
  for (const x of [-1.6, 0, 1.6]) {
    window(c, [x, 3.8, -8.24], 0.8, 0.85, -1);
    c.sweep(GOLD, [[x - 0.52, 4.32, -8.28], [x, 4.52, -8.3], [x + 0.52, 4.32, -8.28]], 0.06);
  }
  for (const s of SIDES) {
    c.box(GOLD, [s * 2.72, 3.6, -8.16], [0.22, 2.6, 0.22], [0, 0, 0], 0.07);
    c.box(DARK_WOOD, [s * 2.72, 3.6, -4.24], [0.22, 2.6, 0.22], [0, 0, 0], 0.07);
    window(c, [s * 1.75, 3.75, -4.17], 0.75, 0.75, 1);
    for (const z of [-7.2, -5.4]) porthole(c, [s * 2.77, 3.85, z], s);
    // Lanterns at the corners of the roof, and a rail round it.
    c.sweep(IRON, [[s * 2.6, 5.1, -8.1], [s * 2.65, 5.9, -8.15], [s * 2.7, 6.1, -8.4]], 0.05);
    c.turn(IRON, [[0, 5.45], [0.24, 5.5, 0.03], [0.2, 5.56]], [s * 2.7, 0, -8.45], [0, 0, 0], 8);
    c.turn(GLASS, [[0.17, 5.55], [0.2, 5.85, 0.05], [0.13, 5.98]], [s * 2.7, 0, -8.45], [0, 0, 0], 8);
    c.turn(IRON, [[0.2, 5.95], [0.22, 5.99, 0.02], [0.05, 6.15, 0.03], [0, 6.17]], [s * 2.7, 0, -8.45], [0, 0, 0], 8);
    for (let i = 0; i < (c.fine ? 6 : 3); i++) c.turn(WOOD_LIGHT, [[0.07, 0], [0.09, 0.15, 0.03], [0.05, 0.35, 0.03], [0.08, 0.6]], [s * 2.8, 5.14, -4.3 - i * (c.fine ? 0.74 : 1.85)], [0, 0, 0], c.fine ? 8 : 5);
    c.box(DARK_WOOD, [s * 2.8, 5.78, -6.15], [0.2, 0.1, 4.0], [0, 0, 0], 0.03);
    c.sweep(GOLD, [[s * 2.4, 2.9, -8.5], [s * 2.75, 2.5, -8.55], [s * 2.55, 2.05, -8.6], [s * 2.2, 2.25, -8.62]], (t) => 0.13 - t * 0.06);
  }
  c.box(DARK_WOOD, [0, 5.78, -8.2], [5.7, 0.1, 0.2], [0, 0, 0], 0.03);
  c.box(DARK_WOOD, [0, 3.28, -4.17], [1.0, 1.95, 0.1], [0, 0, 0], 0.03);
  c.box(CLARET, [0, 3.25, -4.13], [0.82, 1.8, 0.09], [0, 0, 0], 0.03);
  c.ball(GOLD, [0.3, 3.2, -4.06], [0.06, 0.06, 0.06]);
  // The ship's wheel, up on the cabin.
  c.turn(WOOD_LIGHT, [[0.24, 5.15], [0.14, 5.3, 0.05], [0.14, 5.95, 0.03], [0, 6.0]], [0, 0, -5.1]);
  c.ring(WOOD_LIGHT, [0, 6.2, -4.92], 0.52, 0.06, LENGTHWISE);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    c.sweep(DARK_WOOD, [[0, 6.2, -4.92], [Math.sin(a) * 0.72, 6.2 + Math.cos(a) * 0.72, -4.92]], 0.035, { sides: 6, steps: 2 });
  }
  // Three cannons a side, poking out of gunports with red lids.
  for (const [x, y, z] of cannons) {
    const s = Math.sign(x);
    const skin = sideAt(z, y);
    c.box(BLACK, [s * (skin - 0.02), y, z], [0.18, 0.95, 0.95], [0, 0, 0], 0.03);
    for (const d of [-0.5, 0.5]) {
      c.box(DARK_WOOD, [s * (skin + 0.03), y, z + d], [0.2, 1.1, 0.12], [0, 0, 0], 0.04);
      c.box(DARK_WOOD, [s * (skin + 0.03), y + d, z], [0.2, 0.12, 1.1], [0, 0, 0], 0.04);
    }
    c.box(CLARET, [s * (skin + 0.4), y + 0.68, z], [0.78, 0.09, 0.92], [0, 0, s * 0.35], 0.03);
    const out: Vec = [0, 0, -s * Math.PI / 2];
    c.turn(IRON, [[0, -1.2], [0.36, -1.15, 0.05], [0.34, -0.7, 0.05], [0.27, -0.12, 0.03], [0.36, -0.1, 0.03], [0.35, 0, 0.03], [0.22, 0, 0.02], [0.2, -0.4], [0, -0.42]], [x, y, z], out);
    for (const d of [-0.35, -0.7]) c.ring(IRON, [x + s * d, y, z], 0.315, 0.035, out);
  }
};
/** A leaded window, lit from inside, facing along z (`way` 1 or -1). */
function window(c: Clay, [x, y, z]: Vec, w: number, h: number, way: number): void {
  c.box(GLASS, [x, y, z], [w, h, 0.05], [0, 0, 0], 0.015);
  for (const s of SIDES) {
    c.box(GOLD, [x + s * w / 2, y, z + way * 0.03], [0.09, h + 0.12, 0.1], [0, 0, 0], 0.03);
    c.box(GOLD, [x, y + s * h / 2, z + way * 0.03], [w + 0.12, 0.09, 0.1], [0, 0, 0], 0.03);
  }
  for (const d of c.fine ? [-0.17, 0.17] : [0]) {
    c.box(DARK_WOOD, [x + d * w, y, z + way * 0.04], [0.035, h, 0.04]);
    c.box(DARK_WOOD, [x, y + d * h, z + way * 0.04], [w, 0.035, 0.04]);
  }
}
/** A round window on a wall facing out to the side `s`. */
function porthole(c: Clay, at: Vec, s: number): void {
  const out: Vec = [0, 0, -s * Math.PI / 2];
  c.turn(GOLD, [[0.26, -0.03], [0.36, -0.02, 0.02], [0.34, 0.07, 0.02], [0.27, 0.07, 0.02], [0.26, 0]], at, out);
  c.turn(GLASS, [[0.27, 0.02], [0, 0.03]], at, out);
}

/** A mast and its sail, standing at 0 with its foot on the deck, `h` tall: billowing canvas with seams, on two yards, with rigging. */
export const shipRig = (h: number, main: boolean) => (c: Clay): void => {
  const foot = 2.2;
  c.turn(DARK_WOOD, [[0.36, foot], [0.32, foot + 0.4, 0.05], [0.27, foot + h * 0.5, 0.05], [0.17, foot + h - 0.2, 0.03], [0, foot + h - 0.15]], [0, 0, 0]);
  for (const y of c.fine ? [0.1, 0.24, 0.38, 0.62, 0.88] : [0.24, 0.62]) c.ring(IRON, [0, foot + h * y, 0], 0.31 - y * 0.1, 0.045);
  const [low, high] = [foot + h * 0.3, foot + h * 0.79];
  for (const [y, w] of [[low, 3.4], [high, 3.5]] as const) c.sweep(DARK_WOOD, [[-w, y, 0.2], [0, y, 0.24], [w, y, 0.2]], (t) => 0.09 + Math.sin(t * Math.PI) * 0.09);
  // The canvas: full of wind, and in at its bottom corners, with seams, a red stripe and a patch.
  const at = (u: number, v: number, lift = 0): Vec => {
    const w = 3.15 - v * 0.05 - Math.sin(v * Math.PI) * 0.25;
    const belly = Math.sin(Math.min(1, u * 1.0) * Math.PI) ** 0.7 * Math.sin((v * 0.86 + 0.06) * Math.PI) * 0.95;
    return [(u * 2 - 1) * w, low + 0.06 + v * (high - low - 0.12) + (1 - v) * Math.sin(u * Math.PI) * 0.45, 0.24 + belly + lift];
  };
  const [wide, tall] = c.fine ? [30, 24] : [12, 9];
  const cloth = (paint: Coat, from: number, to: number, lift: number, rows: number) => {
    for (const face of [1, -1]) c.add(surface(wide, rows, (u, v) => at(face > 0 ? u : 1 - u, from + (to - from) * v, face * lift), false), paint);
  };
  cloth(SAIL, 0, 1, 0.025, tall);
  cloth(CLARET, 0.18, 0.34, 0.055, c.fine ? 5 : 2);
  cloth(CLARET, 0.62, 0.78, 0.055, c.fine ? 5 : 2);
  for (const u of c.fine ? [0.17, 0.335, 0.5, 0.665, 0.83] : [0.335, 0.665]) c.sweep(SAIL_SEAM, [0, 0.2, 0.4, 0.6, 0.8, 1].map((v) => at(u, v, 0.06)), 0.02, { sides: 4, steps: 4 });
  c.sweep(ROPE, [0, 0.25, 0.5, 0.75, 1].map((u) => at(u, 0, 0)), 0.045, { sides: 5 });
  for (const u of [0, 1]) c.sweep(ROPE, [0, 0.25, 0.5, 0.75, 1].map((v) => at(u, v, 0)), 0.045, { sides: 5 });
  if (c.fine) {
    // Rings of rope tie it to its yards.
    for (let i = 0; i <= 10; i++) for (const y of [low, high]) c.ring(ROPE, [-3 + i * 0.6, y, 0.24], 0.17, 0.03, [0, 0, Math.PI / 2]);
    c.sweep(ROPE, [at(0, 0), [-3.3, low, 0.2]], 0.03, { sides: 4, steps: 2 });
  }
  // Rope ladders up to the top, one each side.
  const top = foot + h * (main ? 0.72 : 0.86);
  for (const s of SIDES) {
    const spot = (t: number, d: number): Vec => [s * (2.7 - t * 2.45) + d * 0.1, foot + 0.4 + t * (top - foot - 0.4), -0.35 + d * (0.75 - t * 0.6)];
    for (const d of [-1, 0, 1]) c.sweep(ROPE, [spot(0, d), spot(1, d)], 0.03, { sides: 4, steps: 2 });
    const rungs = c.fine ? 15 : 6;
    for (let i = 1; i < rungs; i++) c.sweep(ROPE, [spot(i / rungs, -1), spot(i / rungs, 1)], 0.022, { sides: 4, steps: 2 });
  }
  if (main) {
    // The crow's nest: a tub of staves with hoops.
    c.turn(DARK_WOOD, [[0, 13.15], [0.55, 13.15, 0.04], [0.8, 13.95, 0.05], [0.82, 14.05, 0.03], [0.72, 14.05], [0.5, 13.3], [0, 13.3]], [0, 0, 0]);
    const staves = c.fine ? 16 : 8;
    for (let i = 0; i < staves; i++) {
      const a = (i / staves) * Math.PI * 2;
      c.box(WOOD, [Math.sin(a) * 0.7, 13.6, Math.cos(a) * 0.7], [0.17, 0.82, 0.06], [0.3 * Math.cos(a), a * 0, -0.3 * Math.sin(a)], 0.02);
    }
    for (const [y, r] of [[13.35, 0.63], [13.85, 0.79]] as const) c.ring(IRON, [0, y, 0], r, 0.035);
    c.turn(DARK_WOOD, [[0.14, 16.8], [0.1, 18.9, 0.02], [0.17, 18.95, 0.04], [0.12, 19.1, 0.05], [0, 19.15]], [0, 0, 0]);
  } else c.ball(GOLD, [0, foot + h - 0.05, 0], [0.24, 0.24, 0.24]);
};

/** The Jolly Roger, hung from its pole at 0 and flying back along -z: rippling cloth, with a skull in a lobster-red scarf over crossed bones. */
export const shipFlag = (c: Clay): void => {
  const wave = (u: number) => Math.sin(u * 7) * 0.17 * u;
  const at = (u: number, v: number, lift: number): Vec => [wave(u) + lift, (v - 0.5) * 1.8 * (1 - u * 0.06) - u * 0.12, -u * 2.8];
  const [wide, tall] = c.fine ? [28, 10] : [12, 4];
  for (const s of SIDES) {
    c.add(surface(wide, tall, (u, v) => at(s > 0 ? 1 - u : u, v, s * 0.012), false), BLACK);
    const x = wave(0.5) + s * 0.05;
    const flat = (paint: Coat, y: number, z: number, h: number, l: number, thick = 0.05, turn = 0) => c.ball(paint, [x, y - 0.06, -1.4 + z], [thick, h, l], [turn, 0, 0]);
    flat(BONE, 0.27, 0, 0.38, 0.4);
    c.box(BONE, [x, -0.1, -1.4], [0.09, 0.24, 0.42], [0, 0, 0], 0.04);
    for (const z of [-0.12, 0, 0.12]) c.box(BLACK, [x + s * 0.045, -0.14, -1.4 + z], [0.02, 0.17, 0.018]);
    for (const z of [-0.15, 0.15]) flat(BLACK, 0.24, z, 0.105, 0.095, 0.075);
    flat(BLACK, 0.08, 0, 0.05, 0.04, 0.07);
    c.sweep(CLARET, [[x, 0.32, -1.8], [x + s * 0.05, 0.42, -1.6], [x + s * 0.06, 0.45, -1.4], [x + s * 0.05, 0.42, -1.2], [x, 0.32, -1.0]], 0.09, { flat: 0.35, up: [1, 0, 0] });
    for (const d of SIDES) {
      c.sweep(BONE, [[x, -0.51 - d * 0.42, -1.95], [x, -0.51 + d * 0.42, -0.85]], 0.055, { steps: 2 });
      for (const e of SIDES) for (const k of SIDES) c.ball(BONE, [x, -0.51 + d * e * 0.44 + k * 0.05, -1.4 + e * 0.58], [0.05, 0.07, 0.075]);
    }
  }
  for (const y of [-0.75, 0.75]) c.ring(ROPE, [0, y, 0.02], 0.14, 0.035);
};

/** The treasure chest's box: planks, gold bands with rivets, a lock, and a heap of gold and jewels in the top. */
export const chestBox = (c: Clay): void => {
  const wood = of('timber', 0x8a5528, 0.7);
  const dark = of('timber', 0x6b3f1c, 0.8);
  const gold = of('metal', 0xffc93c, 0.26, 0.7, 0.2);
  const coin = of('metal', 0xffd94f, 0.22, 0.75, 0.4);
  c.box(dark, [0, 0.4, 0], [1.54, 0.74, 0.94], [0, 0, 0], 0.03);
  for (const [i, y] of [0.13, 0.4, 0.67].entries()) c.box(i % 2 ? wood : of('timber', 0x95602f, 0.7), [0, y, 0], [1.6, 0.255, 1], [0, 0, 0], 0.035);
  for (const x of [-0.6, 0.6]) {
    c.box(gold, [x, 0.4, 0], [0.14, 0.84, 1.045], [0, 0, 0], 0.025);
    if (c.fine) for (const y of [0.1, 0.32, 0.54, 0.74]) for (const s of SIDES) c.ball(gold, [x, y, s * 0.525], [0.026, 0.026, 0.014]);
  }
  for (const s of SIDES) {
    for (const z of SIDES) for (const y of [0.05, 0.76]) c.box(gold, [s * 0.76, y, z * 0.46], [0.12, 0.1, 0.12], [0, 0, 0], 0.03);
    c.sweep(IRON, [[s * 0.8, 0.52, -0.16], [s * 0.89, 0.44, -0.13], [s * 0.9, 0.4, 0], [s * 0.89, 0.44, 0.13], [s * 0.8, 0.52, 0.16]], 0.028);
  }
  c.plate(gold, [[-0.13, 0.76], [0.13, 0.76], [0.15, 0.6], [0.08, 0.47], [0, 0.43], [-0.08, 0.47], [-0.15, 0.6]], 0.05, [0, 0, 0.52], [0, Math.PI / 2, 0], 0.03);
  c.ball(BLACK, [0, 0.63, 0.547], [0.03, 0.03, 0.01]);
  c.box(BLACK, [0, 0.58, 0.547], [0.022, 0.08, 0.012]);
  // The treasure: a heap of coins lying every way, with a few jewels and a string of pearls.
  c.ball(coin, [0, 0.78, 0.08], [0.62, 0.13, 0.34]);
  const coins = c.fine ? 46 : 14;
  for (let i = 0; i < coins; i++) {
    const [a, r] = [i * 2.4, Math.sqrt((i + 0.5) / coins)];
    const [x, z] = [Math.sin(a) * r * 0.62, 0.1 + Math.cos(a) * r * 0.34];
    c.rod(coin, [x, 0.915 - r * r * 0.1, z], 0.085, 0.022, [Math.sin(i * 5) * 0.6, 0, Math.cos(i * 3) * 0.6], 0.006, c.fine ? 16 : 8);
  }
  for (const [x, y, z, color, r] of [[-0.24, 0.93, 0.28, 0xff3b6b, 0.075], [0.27, 0.94, 0.24, 0x3bb8ff, 0.07], [0.02, 0.97, 0.2, 0x3bd16f, 0.065]] as const) c.add(new THREE.OctahedronGeometry(1, 0), of('glass', color, 0.08, 0.2, 0.35), [x, y, z], [r, r * 0.8, r], [0.3, x * 5, 0.2]);
  for (let i = 0; i < (c.fine ? 15 : 7); i++) {
    const t = i / (c.fine ? 14 : 6);
    c.ball(BONE, [0.2 + t * 0.32, 0.93 - t * t * 0.36, 0.38 + Math.sin(t * 2.6) * 0.17], [0.028, 0.028, 0.028]);
  }
};
/** Its lid, hinged at 0 along its back edge: a barrel of staves with gold hoops. */
export const chestLid = (c: Clay): void => {
  const gold = of('metal', 0xffc93c, 0.26, 0.7, 0.2);
  const staves = c.fine ? 9 : 6;
  c.rod(of('timber', 0x6b3f1c, 0.8), [0, 0, 0.5], 0.47, 1.52, [0, 0, Math.PI / 2], 0.02);
  for (let i = 0; i < staves; i++) {
    const a = -Math.PI / 2 + ((i + 0.5) / staves) * Math.PI;
    c.box(i % 2 ? of('timber', 0x8a5528, 0.7) : of('timber', 0x95602f, 0.7), [0, Math.cos(a) * 0.475, 0.5 + Math.sin(a) * 0.475], [1.6, 0.055, (Math.PI * 0.5 * 0.94) / staves], [a, 0, 0], 0.015);
  }
  for (const x of [-0.6, 0.6]) {
    c.turn(gold, [[0.44, -0.07], [0.525, -0.07, 0.015], [0.525, 0.07, 0.015], [0.44, 0.07]], [x, 0, 0.5], [0, 0, Math.PI / 2]);
    if (c.fine) for (const a of [-1.2, -0.6, 0, 0.6, 1.2]) c.ball(gold, [x, Math.cos(a) * 0.525, 0.5 + Math.sin(a) * 0.525], [0.026, 0.02, 0.026]);
  }
  c.box(gold, [0, 0.02, 1.0], [0.2, 0.16, 0.06], [0, 0, 0], 0.02);
};

/** A cannonball, 1 in radius: iron cast in two halves, with a seam, a plug and a few dents. */
export const cannonball = (c: Clay): void => {
  const iron = of('iron', 0x1d1d22, 0.38, 0.65);
  c.add(surface(c.fine ? 48 : 20, c.fine ? 32 : 12, (u, v) => {
    const [a, e] = [u * Math.PI * 2, v * Math.PI];
    const [x, y, z] = [Math.sin(a) * Math.sin(e), -Math.cos(e), Math.cos(a) * Math.sin(e)];
    let r = 0.99;
    for (const [dx, dy, dz, size] of [[0.6, 0.6, 0.5, 0.3], [-0.7, 0.2, 0.68, 0.24], [0.1, -0.7, 0.7, 0.28], [0.3, 0.2, -0.93, 0.3], [-0.6, -0.5, -0.6, 0.26]] as const) {
      const away = Math.hypot(x - dx, y - dy, z - dz) / size;
      if (away < 1) r -= 0.045 * (1 - away * away) ** 2;
    }
    return [x * r, y * r, z * r];
  }), iron);
  c.ring(of('iron', 0x34343b, 0.4, 0.6), [0, 0, 0], 0.985, 0.022);
  c.turn(of('iron', 0x45454d, 0.35, 0.65), [[0, 0.96], [0.19, 0.96], [0.17, 1.02, 0.02], [0, 1.03]]);
};

// --- The disco storm ---

/** The mirror ball's tiles, 6 out: rows of little mirrors, each a bit out of line with the next, so they catch the light one by one. */
export function mirrorTiles(fine: boolean): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const rows = fine ? 30 : 16;
  const [out, east, up, n, spot] = Array.from({ length: 5 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  const tall = (Math.PI * 6) / rows;
  for (let j = 0; j < rows; j++) {
    const e = ((j + 0.5) / rows) * Math.PI;
    const count = Math.max(4, Math.round((Math.sin(e) * Math.PI * 2 * 6) / tall));
    for (let i = 0; i < count; i++) {
      const a = ((i + (j % 2) * 0.5) / count) * Math.PI * 2;
      out.set(Math.sin(a) * Math.sin(e), Math.cos(e), Math.cos(a) * Math.sin(e));
      east.set(Math.cos(a), 0, -Math.sin(a));
      up.crossVectors(out, east);
      const wide = (Math.sin(e) * Math.PI * 2 * 6) / count;
      const [w, h] = [wide * 0.47, tall * 0.47];
      // Tipped a little, each its own way.
      n.copy(out).addScaledVector(east, Math.sin(i * 12.9 + j * 4.1) * 0.05).addScaledVector(up, Math.cos(i * 7.3 + j * 9.7) * 0.05).normalize();
      const corner = (x: number, y: number, deep: number): Vec => spot.copy(out).multiplyScalar(deep).addScaledVector(east, x).addScaledVector(up, y).toArray() as Vec;
      const face = (p: Vec[], facing: THREE.Vector3) => { for (const k of [0, 1, 2, 0, 2, 3]) { position.push(...p[k]!); normal.push(facing.x, facing.y, facing.z); } };
      const [top, low] = [6.02, 5.85];
      const inner: Vec[] = [corner(-w * 0.86, h * 0.86, top), corner(-w * 0.86, -h * 0.86, top), corner(w * 0.86, -h * 0.86, top), corner(w * 0.86, h * 0.86, top)];
      const outer: Vec[] = [corner(-w, h, low), corner(-w, -h, low), corner(w, -h, low), corner(w, h, low)];
      face(inner, n);
      if (fine) for (let k = 0; k < 4; k++) {
        const next = (k + 1) % 4;
        const side = [[-1, 0], [0, -1], [1, 0], [0, 1]][k]!;
        const tilted = out.clone().addScaledVector(east, side[0]!).addScaledVector(up, side[1]!).normalize();
        face([inner[k]!, outer[k]!, outer[next]!, inner[next]!], tilted);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  const silver = new THREE.Color(0xd8dde6);
  g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: position.length / 3 }, () => silver.toArray()).flat(), 3));
  return finished(g, 'chrome', 0.12, 1);
}
/** What the tiles are drawn with, tinted by their glow, and what holds them up. Both are seen from right across the map, so the fog leaves them alone. */
export const mirrorLook = once(() => cladMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, emissive: 0x332244, fog: false })));
export const mirrorSteel = once(() => cladMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, fog: false })));

/** What holds the mirror ball up: the dark ball under its tiles, a steel cap with a motor, and a chain of real links. */
export const mirrorCore = (c: Clay): void => {
  c.ball(of('plastic', 0x15151c, 0.6), [0, 0, 0], [5.86, 5.86, 5.86]);
};
export const mirrorChain = (c: Clay): void => {
  const steel = of('metal', 0x9a9aa2, 0.3, 0.7);
  c.turn(steel, [[1.9, 5.6], [2.0, 5.75, 0.05], [1.3, 6.1, 0.1], [0.85, 6.2, 0.05], [0.85, 7.0, 0.1], [0.4, 7.15, 0.05], [0, 7.15]]);
  if (c.fine) for (let i = 0; i < 10; i++) c.ball(of('metal', 0x6d6d76, 0.4, 0.6), [Math.sin(i * 0.628) * 1.65, 6.0, Math.cos(i * 0.628) * 1.65], [0.12, 0.09, 0.12]);
  const links = c.fine ? 14 : 10;
  const long = 13 / links;
  for (let i = 0; i < links; i++) {
    c.add(new THREE.TorusGeometry(0.36, 0.11, c.fine ? 8 : 4, c.fine ? 20 : 8), steel, [0, 7.4 + (i + 0.4) * long, 0], [1, (long * 0.72) / 0.47, 1], [0, i % 2 ? Math.PI / 2 : 0, 0]);
  }
};

// --- The kraken ---

/** How many rings a tentacle has along it and corners round it, at each version, and how many suckers in its two rows. */
const TENTACLE: Record<'full' | 'lighter', { rings: number; around: number; suckers: number }> = {
  full: { rings: 84, around: 30, suckers: 44 }, lighter: { rings: 40, around: 14, suckers: 30 },
};
/** How thick a tentacle is, at its foot and its tip. The simple one's balls are the same. */
export const ARM_THICK: readonly [number, number] = [3.5, 1.6];
/** The most suckers one tentacle has. */
export const MOST_SUCKERS = TENTACLE.full.suckers;
const CAP = 7;
/** How many squares of wet skin there are round a tentacle, and along it. */
const SKIN = { round: 3, long: 6 };
/** It's a new shape every frame, so its skin goes by where each corner is along it and round it (`laid`), and never slides about. */
const wetSkin = once(() => {
  const look = new THREE.MeshStandardMaterial({ vertexColors: true });
  look.defines = { ...look.defines, LAID: '' };
  return cladMaterial(look);
});

export interface TentacleModel {
  mesh: THREE.Mesh;
  /** How many suckers it has. */
  suckers: number;
  /**
   * Bends it along `curve` (0 at its foot to 1 at its tip). `across` is level and sideways to it. Its
   * suckers go on the inside of the bend, and `sucker` is told where each is, which way it faces, and how big it is.
   */
  bend(curve: (s: number, into: THREE.Vector3) => void, across: THREE.Vector3, sucker: (i: number, at: THREE.Vector3, out: THREE.Vector3, size: number) => void): void;
}

/** One smooth tentacle: wrinkled purple skin with darker spots, paler underneath, and a rounded tip. */
export function createTentacle(version: 'full' | 'lighter'): TentacleModel {
  const { rings, around, suckers } = TENTACLE[version];
  const rows = rings + CAP;
  const wide = around + 1;
  const count = (rows + 1) * wide;
  const position = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const normal = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const color = new Float32Array(count * 3);
  /** How far out each corner is, as a share of how thick it is there: its folds and bumps. */
  const bumps = new Float32Array(count);
  const laid = new Float32Array(count * 2);
  const [sin, cos] = [new Float32Array(wide), new Float32Array(wide)];
  const [top, spots, under, tint] = [new THREE.Color(0x9b4fd1), new THREE.Color(0x6a2c9e), new THREE.Color(0xe39ad6), new THREE.Color()];
  for (let i = 0; i < wide; i++) {
    const a = ((i % around) / around) * Math.PI * 2;
    sin[i] = Math.sin(a);
    cos[i] = Math.cos(a);
  }
  for (let j = 0; j <= rows; j++) for (let i = 0; i < wide; i++) {
    const k = j * wide + i;
    const s = Math.min(1, j / rings);
    laid.set([(j / rings) * SKIN.long, (i / around) * SKIN.round], k * 2);
    const belly = Math.max(0, cos[i]!);
    // Folds across its back, flatter underneath where the suckers are.
    bumps[k] = 1 + (j < rings ? 0.022 * Math.sin(s * 150) * (1 - belly) : 0) - 0.06 * belly ** 3 + 0.02 * Math.sin(s * 31 + sin[i]! * 4);
    const spot = Math.sin(s * 37 + sin[i]! * 5) * Math.sin(s * 23 - cos[i]! * 6 + 1.7);
    tint.copy(top).lerp(spots, belly > 0.3 ? 0 : Math.max(0, Math.min(1, (spot - 0.35) * 4)) * 0.8).lerp(under, Math.max(0, Math.min(1, (belly - 0.45) * 3)));
    tint.multiplyScalar(0.94 + 0.08 * Math.sin(s * 150));
    tint.toArray(color, k * 3);
  }
  const index: number[] = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < around; i++) {
    const a = j * wide + i;
    index.push(a, a + 1, a + wide + 1);
    if (j < rows - 1) index.push(a, a + wide + 1, a + wide);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', position);
  g.setAttribute('normal', normal);
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('laid', new THREE.BufferAttribute(laid, 2));
  g.setIndex(index);
  const mesh = new THREE.Mesh(finished(g, 'slick', 0.38), wetSkin());
  // It's bent every frame, and there are only four, so it's never skipped.
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  const [at, next, ahead, out, side] = Array.from({ length: 5 }, () => new THREE.Vector3()) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  /** The middle of it, which way it's going and which way its inside faces, `s` of the way along. */
  const frame = (s: number, curve: (s: number, into: THREE.Vector3) => void, across: THREE.Vector3) => {
    curve(Math.max(0, s - 0.01), at);
    curve(Math.min(1, s + 0.01), next);
    ahead.subVectors(next, at).normalize();
    curve(s, at);
    out.crossVectors(ahead, across).negate().normalize();
    side.crossVectors(ahead, out).normalize();
  };
  return {
    mesh,
    suckers,
    bend(curve, across, sucker) {
      const [xs, ns] = [position.array as Float32Array, normal.array as Float32Array];
      for (let j = 0; j <= rows; j++) {
        const s = Math.min(1, j / rings);
        frame(s, curve, across);
        // Past the end it's rounded off, like the last ball of the simple one.
        const e = j > rings ? ((j - rings) / CAP) * (Math.PI / 2) : 0;
        const thick = ARM_THICK[0] + (ARM_THICK[1] - ARM_THICK[0]) * s;
        const [r, past] = [thick * Math.cos(e), thick * Math.sin(e)];
        at.addScaledVector(ahead, past);
        const [flat, tip] = [Math.cos(e), Math.sin(e)];
        for (let i = 0; i < wide; i++) {
          const k = (j * wide + i) * 3;
          const [c, d] = [cos[i]!, sin[i]!];
          const [nx, ny, nz] = [out.x * c + side.x * d, out.y * c + side.y * d, out.z * c + side.z * d];
          const b = r * bumps[k / 3]!;
          xs[k] = at.x + nx * b;
          xs[k + 1] = at.y + ny * b;
          xs[k + 2] = at.z + nz * b;
          ns[k] = nx * flat + ahead.x * tip;
          ns[k + 1] = ny * flat + ahead.y * tip;
          ns[k + 2] = nz * flat + ahead.z * tip;
        }
      }
      position.needsUpdate = normal.needsUpdate = true;
      for (let i = 0; i < suckers; i++) {
        // In two rows, side by side, smaller toward the tip.
        const s = 0.04 + (Math.floor(i / 2) + (i % 2) * 0.5) * (1.92 / suckers);
        frame(Math.min(1, s), curve, across);
        const r = ARM_THICK[0] + (ARM_THICK[1] - ARM_THICK[0]) * s;
        out.multiplyScalar(0.92).addScaledVector(side, i % 2 ? 0.4 : -0.4).normalize();
        at.addScaledVector(out, r * 0.93);
        sucker(i, at, out, r * 0.32);
      }
    },
  };
}

/** A sucker, 1 across from its middle and facing +y: a soft raised rim round a dish. */
export const sucker = (c: Clay): void => {
  const pink = of('slick', 0xf8b8e4, 0.45);
  c.turn(pink, [[0.72, -0.3], [0.98, 0.05, 0.12], [0.86, 0.34, 0.16], [0.6, 0.26, 0.12], [0.34, 0.02, 0.1], [0, -0.02]], [0, 0, 0], [0, 0, 0], c.fine ? 16 : 9);
  c.turn(of('slick', 0xc9649f, 0.6), [[0.26, 0], [0.3, 0.03, 0.02], [0, 0.02]], [0, 0, 0], [0, 0, 0], c.fine ? 12 : 7);
};

// --- The tsunami ---

/** The wave and the flood behind it: see-through water with ripples in it, however far it's stretched. */
const waterLook = (more: THREE.MeshStandardMaterialParameters) => once(() => {
  const look = new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, ...more });
  look.defines = { ...look.defines, STRETCHED: '' };
  return cladMaterial(look);
});
export const waveLook = waterLook({ opacity: 0.93, side: THREE.DoubleSide });
export const floodLook = waterLook({ opacity: 0.7, depthWrite: false });

/** The wave from the side, 1 tall, from the sea behind it (-) over its crest and down its hollow face to its foot. */
const WAVE: readonly (readonly [number, number])[] = [
  [-10.4, 0], [-8.4, 0.17], [-6.4, 0.46], [-4.6, 0.72], [-3.2, 0.88], [-1.9, 0.98], [-0.8, 1.0], [0.05, 0.94], [0.42, 0.8], [0.36, 0.68], [0.05, 0.57], [-0.24, 0.44], [-0.3, 0.3], [-0.12, 0.14], [0.25, 0],
];
/** The wave, `width` across: rolling water with ripples along it, streaked with foam, bluer toward its foot. */
export function waveShape(width: number, fine: boolean): THREE.BufferGeometry {
  const [along, rows] = fine ? [220, 34] : [90, 18];
  const curve = new THREE.CatmullRomCurve3(WAVE.map(([z, y]) => new THREE.Vector3(0, y, z)), false, 'centripetal');
  const line = Array.from({ length: rows + 1 }, (_, j) => curve.getPoint(j / rows));
  const swell = (u: number) => Math.sin(u * 61) * 0.5 + Math.sin(u * 23 + 2) * 0.5;
  const g = surface(along, rows, (u, v) => {
    const p = line[Math.round(v * rows)]!;
    const high = p.y;
    return [(u - 0.5) * width, high * (1 + 0.045 * swell(u)), p.z + swell(u + v * 0.02) * 0.3 * high + Math.sin(u * 170 + v * 9) * 0.06 * high];
  }, false);
  const at = g.getAttribute('position');
  const color = new Float32Array(at.count * 3);
  const [deep, bright, white, tint] = [new THREE.Color(0x1b6fb8), new THREE.Color(0x46b3ec), new THREE.Color(0xf4fcff), new THREE.Color()];
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    tint.copy(deep).lerp(bright, Math.max(0, Math.min(1, y * 1.05)));
    const streak = Math.sin(x * 1.7 + Math.sin(y * 7 + x * 0.3) * 1.6) * 0.5 + Math.sin(x * 0.63 - z * 1.1) * 0.5;
    tint.lerp(white, Math.max(0, Math.min(1, (y - 0.8) * 4 + (streak - 0.55) * 1.8)));
    tint.toArray(color, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  return finished(g, 'water', 0.18);
}
/** The foam along its crest, `width` across: a lumpy roll of white water with drops thrown off it. It's stretched with the wave. */
export function foamShape(width: number, fine: boolean): THREE.BufferGeometry {
  const c = new Clay(fine ? 'full' : 'lighter');
  const white = of('foam', 0xffffff, 0.8);
  const [along, around] = fine ? [260, 9] : [110, 6];
  c.add(surface(around, along, (u, v) => {
    const x = (v - 0.5) * width;
    const a = u * Math.PI * 2;
    const r = 0.13 + 0.05 * Math.sin(x * 1.3) + 0.045 * Math.sin(x * 2.9 + 1) + 0.03 * Math.sin(x * 5.3 + a * 2);
    return [x, Math.cos(a) * r * 0.75 + 0.02 * Math.sin(x * 0.9), Math.sin(a) * r * 1.5 + 0.1 * Math.sin(x * 0.7)];
  }), white);
  const drops = fine ? 150 : 40;
  for (let i = 0; i < drops; i++) {
    const x = (((i * 0.618) % 1) - 0.5) * width;
    const size = 0.05 + ((i * 7) % 5) * 0.022;
    c.add(new THREE.IcosahedronGeometry(1, fine ? 1 : 0), white, [x, 0.03 + Math.sin(i * 3.1) * 0.12, 0.12 + ((i * 3) % 7) * 0.06], [size * 1.6, size * 0.5, size]);
  }
  return c.build().shape;
}
/** The flood behind it, `width` across and 1 deep, to be stretched out to sea: ripples, and ragged lines of foam. */
export function floodShape(width: number, fine: boolean): THREE.BufferGeometry {
  const [along, rows] = fine ? [150, 40] : [60, 16];
  const g = new THREE.PlaneGeometry(width, 1, along, rows).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  const at = g.getAttribute('position');
  const color = new Float32Array(at.count * 3);
  const [blue, white, tint] = [new THREE.Color(0x3aa0e0), new THREE.Color(0xeefaff), new THREE.Color()];
  for (let i = 0; i < at.count; i++) {
    const [x, z] = [at.getX(i), at.getZ(i)];
    at.setY(i, 0.05 * Math.sin(x * 0.8 + z * 40) + 0.04 * Math.sin(x * 0.31 - z * 71));
    const line = Math.sin(z * (fine ? 45 : 22) + Math.sin(x * 0.21) * 2.5 + Math.sin(x * 0.67) * 0.8);
    tint.copy(blue).lerp(white, Math.max(0, (line - 0.72) * 2.4) * (0.4 + 0.6 * (1 - z))).toArray(color, i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.computeVertexNormals();
  return finished(g, 'water', 0.15);
}

// --- Odds and ends ---

/** One of the stars round someone's head while they're knocked down, 1 across from its middle: five fat points with a raised middle. */
let star: THREE.BufferGeometry | null = null;
export function starShape(): THREE.BufferGeometry {
  if (star) return star;
  const c = new Clay('full');
  c.plate(of('plastic', 0xffd23f, 0.3, 0.2, 0.75), Array.from({ length: 10 }, (_, i) => {
    const [a, r] = [(i / 10) * Math.PI * 2, i % 2 ? 0.52 : 1.05];
    return [Math.sin(a) * r, Math.cos(a) * r] as const;
  }), 0.5, [0, 0, 0], [0, 0, 0], 0.12, 0.14);
  return (star = c.build().shape);
}
/** The arrow over an empty vehicle, its tip at 0: rounded, with a raised edge. */
export const arrowShape = (c: Clay): void => {
  const yellow = of('plastic', ARROW_COLOR, 0.5, 0, 0.9);
  c.plate(yellow, [[0, 0], [0.36, 0.42], [0.35, 0.5], [0.13, 0.5], [0.13, 0.92], [-0.13, 0.92], [-0.13, 0.5], [-0.35, 0.5], [-0.36, 0.42]], 0.2, [0, 0, 0], [0, 0, 0], 0.06, 0.05);
};
