import * as THREE from 'three';
import { getItem } from './items.ts';
import type { ItemPaint, Paints } from './paint.ts';
import { ball, bow, bowl, box, cone, cutout, flower, gem, group, joined, moved, ring, rod, scallop, skull, star, tube } from './shapes.ts';
import type { Vec } from './shapes.ts';

/**
 * A model of every item, made from simple shapes. Each one is drawn round the middle of the part it
 * goes on (see `cat.ts` for the sizes), facing +z. `p.plain(1)` is the item's second color in
 * `items.ts`: models can only use the colors listed there.
 */

export interface Model {
  main: THREE.Object3D;
  /** Pants have legs and tops have sleeves: one for each side, -1 on the left. */
  limb?: (side: -1 | 1) => THREE.Object3D;
}

type Build = (p: ItemPaint) => Model;
const PI = Math.PI;
const SIDES = [-1, 1] as const;

/** n things, evenly round a circle. */
function around(n: number, make: (angle: number, i: number) => THREE.Object3D): THREE.Object3D[] {
  return Array.from({ length: n }, (_, i) => make((i * PI * 2) / n, i));
}

// --- Shoes. The paw is at the middle, with the toes at +z and the floor at y = -0.14. ---

const shoe = (upper: THREE.Material, sole: THREE.Material) => group(
  ball(sole, [0.165, 0.045, 0.25], [0, -0.1, 0.07]),
  ball(upper, [0.155, 0.125, 0.235], [0, -0.02, 0.07]),
  rod(upper, 0.125, 0.135, 0.1, [0, 0.06, -0.03]),
);
const boot = (upper: THREE.Material, sole: THREE.Material, cuff: THREE.Material) => group(
  shoe(upper, sole),
  rod(upper, 0.15, 0.135, 0.2, [0, 0.11, -0.03]),
  ring(cuff, 0.15, 0.035, [0, 0.21, -0.03]),
);

const SHOES: Record<string, Build> = {
  'buckle-shoes': (p) => ({
    main: group(
      shoe(p.plain(0), p.plain(1)),
      box(p.plain(1), [0.17, 0.13, 0.04], [0, 0.08, 0.2], [-0.85, 0, 0]),
      box(p.plain(0), [0.1, 0.065, 0.05], [0, 0.083, 0.203], [-0.85, 0, 0]),
      box(p.plain(1), [0.12, 0.09, 0.09], [0, -0.13, -0.11]),
    ),
  }),
  'strawberry-shoes': (p) => ({
    main: group(
      shoe(p.dots(0, 2, 3), p.plain(1)),
      ...around(6, (a) => cone(p.plain(1), 0.045, 0.14, [Math.sin(a) * 0.13, 0.1, Math.cos(a) * 0.13 - 0.03], [PI * 0.62 * Math.cos(a), 0, -PI * 0.62 * Math.sin(a)], 6)),
      ring(p.plain(1), 0.115, 0.03, [0, 0.11, -0.03]),
    ),
  }),
  'picnic-sneakers': (p) => ({
    main: group(
      shoe(p.checks(0, 1, 5), p.plain(1)),
      ball(p.plain(1), [0.125, 0.075, 0.08], [0, -0.05, 0.25]),
      ...[0.09, 0.15].map((z) => box(p.plain(1), [0.15, 0.025, 0.025], [0, 0.115 - (z - 0.09) * 0.7, z], [0.4, 0, 0])),
      bow(p.plain(1), p.plain(1), 0.11, [0, 0.12, 0.13], [-0.9, 0, 0]),
    ),
  }),
  'crystal-slippers': (p) => ({
    main: group(
      ball(p.plain(0), [0.15, 0.1, 0.24], [0, -0.03, 0.07]),
      cone(p.plain(1), 0.05, 0.16, [0, -0.08, -0.14], [PI, 0, 0]),
      ring(p.plain(1), 0.125, 0.022, [0, 0.05, 0]),
      gem(p.plain(1), 0.08, [0, 0.09, 0.2]),
      ...SIDES.map((s) => gem(p.plain(1), 0.045, [s * 0.09, 0.06, 0.18])),
    ),
  }),
  'pirate-boots': (p) => ({
    main: group(
      boot(p.plain(0), p.plain(0), p.plain(0)),
      rod(p.plain(0), 0.21, 0.155, 0.1, [0, 0.21, -0.03]),
      ring(p.plain(1), 0.205, 0.018, [0, 0.26, -0.03]),
      box(p.plain(1), [0.13, 0.11, 0.04], [0, 0.07, 0.19], [-0.9, 0, 0]),
      ring(p.plain(1), 0.14, 0.018, [0, 0.08, -0.03]),
    ),
  }),
  'moon-boots': (p) => ({
    main: group(
      shoe(p.plain(0), p.plain(1)),
      ...[0.05, 0.12, 0.19].map((y, i) => ring(p.plain(i % 2 ? 1 : 0), 0.115, 0.055, [0, y, -0.03])),
      ring(p.plain(1), 0.115, 0.04, [0, 0.25, -0.03]),
      ...[0.1, 0.18].map((z) => ball(p.plain(1), [0.13, 0.03, 0.025], [0, 0.11 - (z - 0.1) * 0.6, z])),
    ),
  }),
  'rocket-boots': (p) => ({
    main: group(
      boot(p.plain(0), p.plain(1), p.plain(1)),
      ...SIDES.map((s) => group(
        rod(p.plain(1), 0.04, 0.045, 0.17, [s * 0.18, 0.05, -0.06]),
        cone(p.plain(0), 0.045, 0.08, [s * 0.18, 0.17, -0.06]),
        cone(p.plain(2), 0.045, 0.13, [s * 0.18, -0.09, -0.06], [PI, 0, 0]),
      )),
      star(p.plain(1), 0.07, [0, 0.07, 0.24], [-0.6, 0, 0]),
    ),
  }),
  'alien-slippers': (p) => ({
    main: group(
      ball(p.plain(0), [0.18, 0.13, 0.26], [0, -0.03, 0.07]),
      ring(p.plain(0), 0.13, 0.045, [0, 0.08, -0.03]),
      ...[-0.1, 0, 0.1].map((x, i) => {
        const y = i === 1 ? 0.2 : 0.15;
        return group(
          rod(p.plain(0), 0.018, 0.022, 0.12, [x, y - 0.06, 0.2]),
          ball(p.plain(1), [0.055, 0.055, 0.055], [x, y, 0.2]),
          ball(p.plain(2), [0.026, 0.03, 0.02], [x, y, 0.248]),
        );
      }),
    ),
  }),
  flippers: (p) => ({
    main: group(
      ball(p.plain(0), [0.14, 0.1, 0.17], [0, -0.03, 0.02]),
      cutout(p.plain(0), [[-0.09, 0], [0.09, 0], [0.2, 0.36], [0.07, 0.32], [0, 0.38], [-0.07, 0.32], [-0.2, 0.36]], 0.03, [0, -0.09, 0.1], [PI / 2 - 0.2, 0, 0]),
      ...[-0.07, 0, 0.07].map((x) => rod(p.plain(1), 0.012, 0.012, 0.27, [x * 1.3, -0.05, 0.27], [PI / 2 - 0.2, 0, -x * 2.6], 6)),
      ring(p.plain(1), 0.13, 0.03, [0, 0.05, -0.02]),
    ),
  }),
  'shell-shoes': (p) => ({
    main: group(
      shoe(p.plain(0), p.plain(1)),
      scallop(p.plain(1), p.plain(0), 0.3, [0, 0.09, 0.2], [-0.6, 0, 0]),
      ring(p.plain(1), 0.125, 0.03, [0, 0.1, -0.03]),
    ),
  }),
  'fish-slippers': (p) => ({
    main: group(
      ball(p.scales(0, 1, 3), [0.16, 0.13, 0.26], [0, -0.02, 0.06]),
      cutout(p.plain(1), [[0, 0], [0.13, 0.14], [0.05, 0.12], [0, 0.16], [-0.05, 0.12], [-0.13, 0.14]], 0.03, [0, 0.02, -0.17], [-0.7, 0, 0]),
      cutout(p.plain(1), [[-0.09, 0], [0.08, 0], [0.03, 0.11]], 0.02, [0, 0.09, 0.06], [0, PI / 2, 0]),
      ...SIDES.map((s) => group(
        ball(p.plain(2), [0.05, 0.05, 0.05], [s * 0.1, 0.06, 0.22]),
        ball(p.plain(3), [0.024, 0.028, 0.02], [s * 0.115, 0.065, 0.262]),
      )),
      ring(p.plain(1), 0.04, 0.016, [0, -0.02, 0.31], [PI / 2, 0, 0]),
    ),
  }),
};

// --- Pants. `main` goes round the hips (about 0.38 across from the middle), and a leg hangs 0.4 down. ---

const hips = (m: THREE.Material, puff = 1) => bowl(m, [0.4 * puff, 0.29, 0.36 * puff], 0.22, 1, [0, 0.03, 0]);
const waist = (m: THREE.Material) => ring(m, 0.35, 0.035, [0, 0.19, 0]);
const leg = (m: THREE.Material, long = 0.37, top = 0.175, bottom = 0.18) => rod(m, top, bottom, long, [0, -long / 2 + 0.02, 0]);
const hem = (m: THREE.Material, y: number, r = 0.17, thick = 0.03) => ring(m, r, thick, [0, y, 0]);

const PANTS: Record<string, Build> = {
  'blanket-pants': (p) => ({
    main: group(hips(p.checks(0, 1, 4)), waist(p.plain(0)), box(p.plain(1), [0.13, 0.12, 0.03], [0.14, 0.02, 0.34], [0, 0.35, 0]), box(p.plain(0), [0.07, 0.06, 0.03], [0.142, 0.02, 0.348], [0, 0.35, 0])),
    limb: () => group(leg(p.checks(0, 1, 2)), hem(p.plain(0), -0.34)),
  }),
  'velvet-bloomers': (p) => ({
    main: group(hips(p.plain(0), 1.08), waist(p.plain(1)), bow(p.plain(1), p.plain(1), 0.16, [0, 0.17, 0.37])),
    limb: () => group(ball(p.plain(0), [0.22, 0.22, 0.22], [0, -0.14, 0]), hem(p.plain(1), -0.33, 0.15, 0.045)),
  }),
  'cake-pants': (p) => ({
    main: group(hips(p.dots(0, 1, 3)), ...around(14, (a) => ball(p.plain(1), [0.075, 0.06, 0.06], [Math.sin(a) * 0.37, 0.18, Math.cos(a) * 0.34])), ball(p.plain(2), [0.07, 0.07, 0.07], [0, 0.17, 0.41])),
    limb: () => group(leg(p.dots(0, 1, 2)), ...around(8, (a) => ball(p.plain(1), [0.06, 0.055, 0.06], [Math.sin(a) * 0.16, -0.34, Math.cos(a) * 0.16]))),
  }),
  'royal-stripes': (p) => ({
    main: group(hips(p.stripes(0, 1, 5)), waist(p.plain(1)), box(p.plain(1), [0.14, 0.1, 0.04], [0, 0.18, 0.35])),
    limb: () => group(leg(p.stripes(0, 1, 3)), hem(p.plain(1), -0.34)),
  }),
  'ragged-pants': (p) => ({
    main: group(hips(p.stripes(0, 1, 5)), ring(p.plain(1), 0.35, 0.055, [0, 0.18, 0]), cone(p.plain(1), 0.08, 0.24, [0.25, 0.05, 0.32], [0.1, 0, 0.2])),
    limb: () => group(leg(p.stripes(0, 1, 3), 0.27), ...around(7, (a) => cone(p.plain(0), 0.075, 0.13, [Math.sin(a) * 0.145, -0.29, Math.cos(a) * 0.145], [PI, 0, 0], 4))),
  }),
  'astronaut-pants': (p) => ({
    main: group(hips(p.plain(0), 1.05), ring(p.plain(1), 0.36, 0.045, [0, 0.18, 0]), box(p.plain(1), [0.16, 0.1, 0.05], [0, 0.17, 0.36])),
    limb: (side) => group(
      ...[-0.07, -0.17, -0.27].map((y) => ball(p.plain(0), [0.195, 0.075, 0.195], [0, y, 0])),
      hem(p.plain(1), -0.35, 0.16, 0.04),
      ball(p.plain(1), [0.075, 0.06, 0.04], [side * 0.02, -0.17, 0.18]),
    ),
  }),
  'galaxy-pants': (p) => ({
    main: group(hips(p.stars(0, 1, 3)), waist(p.plain(1)), star(p.plain(1), 0.1, [0, 0.16, 0.36])),
    limb: () => group(leg(p.stars(0, 1, 2)), hem(p.plain(1), -0.34)),
  }),
  'robot-pants': (p) => ({
    main: group(
      rod(p.plain(0), 0.38, 0.4, 0.24, [0, 0.06, 0], [0, PI / 8, 0], 8),
      ball(p.plain(0), [0.39, 0.17, 0.36], [0, -0.06, 0]),
      ...[-0.15, 0, 0.15].map((x) => ball(p.plain(1), [0.045, 0.045, 0.04], [x, 0.06, 0.37])),
      ring(p.plain(1), 0.39, 0.025, [0, 0.18, 0]),
    ),
    limb: () => group(
      rod(p.plain(0), 0.1, 0.1, 0.36, [0, -0.15, 0]),
      ...[-0.1, -0.2].map((y) => ring(p.plain(1), 0.12, 0.03, [0, y, 0])),
      rod(p.plain(0), 0.14, 0.2, 0.12, [0, -0.31, 0], [0, 0, 0], 8),
    ),
  }),
  'scale-leggings': (p) => ({
    main: group(hips(p.scales(0, 1, 5)), waist(p.plain(1)), ...SIDES.map((s) => cutout(p.plain(1), [[0, -0.1], [0.17, 0.02], [0.14, 0.1], [0.2, 0.16], [0, 0.1]], 0.02, [s * 0.36, 0, 0], [0, s === 1 ? 0 : PI, 0]))),
    limb: () => group(leg(p.scales(0, 1, 3), 0.37, 0.165, 0.15), hem(p.plain(1), -0.34, 0.15)),
  }),
  'seaweed-pants': (p) => ({
    main: group(
      hips(p.plain(0)),
      ring(p.plain(0), 0.34, 0.06, [0, 0.17, 0]),
      ...around(12, (a) => tube(p.plain(0), [[Math.sin(a) * 0.36, 0.14, Math.cos(a) * 0.33], [Math.sin(a + 0.12) * 0.43, -0.03, Math.cos(a + 0.12) * 0.4], [Math.sin(a - 0.08) * 0.42, -0.2, Math.cos(a - 0.08) * 0.4], [Math.sin(a + 0.1) * 0.46, -0.33, Math.cos(a + 0.1) * 0.43]], 0.035)),
      star(p.plain(1), 0.12, [0.12, 0.17, 0.38]),
    ),
    limb: () => group(leg(p.plain(0), 0.34)),
  }),
  'bubble-shorts': (p) => ({
    main: group(hips(p.dots(0, 1, 3), 1.05), waist(p.plain(1))),
    limb: () => group(ball(p.dots(0, 1, 2), [0.22, 0.18, 0.22], [0, -0.1, 0]), ...around(8, (a) => ball(p.plain(1), [0.05, 0.05, 0.05], [Math.sin(a) * 0.18, -0.24, Math.cos(a) * 0.18]))),
  }),
  'shell-shorts': (p) => ({
    main: group(hips(p.plain(0)), waist(p.plain(1)), ...[-0.24, 0, 0.24].map((x) => scallop(p.plain(1), p.plain(0), 0.26, [x, 0.04, 0.38 - Math.abs(x) * 0.4], [0, x * 1.8, 0]))),
    limb: () => group(leg(p.plain(0), 0.24, 0.18, 0.2), hem(p.plain(1), -0.21, 0.19, 0.035)),
  }),
};

// --- Tops. `main` goes round the body, from the hips at y = 0 to the neck at y = 0.7. A sleeve hangs down the arm. ---

const shirt = (m: THREE.Material, puff = 1) => bowl(m, [0.39 * puff, 0.44, 0.345 * puff], 0.06, 0.68, [0, 0.32, 0]);
const shirtHem = (m: THREE.Material) => ring(m, 0.325, 0.03, [0, 0.095, 0]);
const collar = (m: THREE.Material, r = 0.2, thick = 0.05) => ring(m, r, thick, [0, 0.67, 0]);
const sleeve = (m: THREE.Material, long = 0.28, top = 0.14, bottom = 0.155) => group(ball(m, [top + 0.01, top, top + 0.01]), rod(m, top, bottom, long, [0, -long / 2, 0]));
const cuff = (m: THREE.Material, y: number, r = 0.15, thick = 0.035) => ring(m, r, thick, [0, y, 0]);
/** How far forward the body is at this height, for things pinned to the front. */
const front = (y: number, x = 0) => 0.345 * Math.sqrt(Math.max(0, 1 - ((y - 0.32) / 0.44) ** 2 - (x / 0.39) ** 2)) + 0.01;
const button = (m: THREE.Material, y: number, x = 0, r = 0.035) => ball(m, [r, r, r * 0.7], [x, y, front(y, x)]);

const TOPS: Record<string, Build> = {
  'royal-robe': (p) => ({
    main: group(
      shirt(p.plain(0), 1.05),
      ...around(12, (a, i) => ball(p.plain(i % 3 === 0 ? 2 : 1), i % 3 === 0 ? [0.04, 0.06, 0.05] : [0.1, 0.08, 0.1], [Math.sin(a) * 0.27, 0.62, Math.cos(a) * 0.25])),
      ring(p.plain(1), 0.24, 0.075, [0, 0.61, 0]),
      ...[0.13, 0.25, 0.37, 0.48].map((y) => ball(p.plain(1), [0.065, 0.08, 0.05], [0, y, front(y) + 0.015])),
      ...[0.2, 0.42].map((y) => ball(p.plain(2), [0.022, 0.035, 0.02], [0, y, front(y) + 0.07])),
      ring(p.plain(1), 0.35, 0.055, [0, 0.09, 0]),
      cutout(p.plain(0), [[-0.2, 0.55], [0.2, 0.55], [0.5, -0.55], [-0.5, -0.55]], 0.03, [0, 0.05, -0.4], [0.15, 0, 0]),
    ),
    limb: () => group(sleeve(p.plain(0), 0.26, 0.15, 0.19), cuff(p.plain(1), -0.26, 0.17, 0.05)),
  }),
  'ball-gown-top': (p) => ({
    main: group(
      shirt(p.plain(0)),
      ring(p.plain(1), 0.33, 0.04, [0, 0.1, 0]),
      ...[-0.2, -0.1, 0, 0.1, 0.2].map((x) => ball(p.plain(1), [0.045, 0.045, 0.045], [x, 0.5 + x * x * 1.6, front(0.5 + x * x * 1.6, x)])),
      bow(p.plain(1), p.plain(1), 0.2, [0, 0.26, front(0.26) + 0.02]),
    ),
    limb: () => group(ball(p.plain(0), [0.21, 0.18, 0.21], [0, -0.03, 0]), cuff(p.plain(1), -0.15, 0.13, 0.03)),
  }),
  'fancy-vest': (p) => ({
    main: group(
      shirt(p.plain(0)),
      cutout(p.plain(2), [[-0.13, 0.14], [0.13, 0.14], [0, -0.16]], 0.05, [0, 0.52, 0.27], [-0.35, 0, 0]),
      bow(p.plain(1), p.plain(1), 0.17, [0, 0.62, 0.3]),
      ...[0.18, 0.29].map((y) => button(p.plain(1), y)),
      tube(p.plain(1), [[0.05, 0.29, front(0.29, 0.05)], [0.13, 0.22, front(0.22, 0.13) + 0.02], [0.23, 0.3, front(0.3, 0.23)]], 0.012),
      shirtHem(p.plain(1)),
      collar(p.plain(2)),
    ),
    limb: () => group(sleeve(p.plain(2), 0.27, 0.13, 0.14), cuff(p.plain(1), -0.25, 0.14, 0.025)),
  }),
  'picnic-shirt': (p) => ({
    main: group(
      shirt(p.checks(0, 1, 4)),
      ...[0.18, 0.3, 0.42].map((y) => button(p.plain(1), y)),
      ...SIDES.map((s) => cutout(p.plain(1), [[0, 0], [s * 0.18, 0.05], [s * 0.13, -0.12]], 0.03, [0, 0.63, 0.25], [-0.6, 0, 0])),
      collar(p.plain(1)),
    ),
    limb: () => group(sleeve(p.checks(0, 1, 2), 0.18), cuff(p.plain(1), -0.18, 0.155)),
  }),
  'pirate-coat': (p) => ({
    main: group(
      shirt(p.plain(0), 1.04),
      ...[0.58, 0.51, 0.44].map((y, i) => ball(p.plain(2), [0.1 - i * 0.02, 0.06, 0.06], [0, y, front(y) + 0.02])),
      ...SIDES.flatMap((s) => [
        ...[0.17, 0.28, 0.39].map((y) => button(p.plain(1), y, s * 0.12, 0.04)),
        tube(p.plain(1), [[s * 0.05, 0.12, front(0.12, 0.05) + 0.01], [s * 0.05, 0.28, front(0.28) + 0.02], [s * 0.12, 0.45, front(0.45, 0.12) + 0.02], [s * 0.2, 0.6, front(0.6, 0.2) + 0.03]], 0.015),
        group(ball(p.plain(1), [0.12, 0.045, 0.12], [s * 0.3, 0.6, 0])),
      ]),
      ring(p.plain(1), 0.34, 0.025, [0, 0.09, 0]),
      collar(p.plain(0), 0.22, 0.07),
    ),
    limb: () => group(sleeve(p.plain(0), 0.27, 0.145, 0.17), cuff(p.plain(1), -0.21, 0.17, 0.02), cuff(p.plain(2), -0.29, 0.13, 0.04)),
  }),
  'space-suit': (p) => ({
    main: group(
      shirt(p.plain(0), 1.08),
      box(p.plain(1), [0.28, 0.2, 0.06], [0, 0.34, 0.37]),
      ...[-0.08, 0, 0.08].map((x) => ball(p.plain(2), [0.03, 0.03, 0.03], [x, 0.38, 0.4])),
      box(p.plain(2), [0.2, 0.05, 0.03], [0, 0.29, 0.395]),
      ring(p.plain(1), 0.24, 0.05, [0, 0.66, 0]),
      ring(p.plain(1), 0.35, 0.04, [0, 0.1, 0]),
      ...SIDES.map((s) => rod(p.plain(1), 0.09, 0.09, 0.4, [s * 0.13, 0.4, -0.38])),
    ),
    limb: () => group(ball(p.plain(0), [0.17, 0.15, 0.17]), ...[-0.08, -0.18].map((y) => ball(p.plain(0), [0.17, 0.08, 0.17], [0, y, 0])), cuff(p.plain(1), -0.26, 0.14, 0.04)),
  }),
  'laser-vest': (p) => ({
    main: group(
      shirt(p.plain(0)),
      ...SIDES.map((s) => ball(p.plain(1), [0.16, 0.06, 0.18], [s * 0.3, 0.57, 0], [0, 0, -s * 0.35])),
      cutout(p.plain(2), [[0.03, 0.2], [-0.12, -0.02], [-0.02, -0.02], [-0.05, -0.2], [0.12, 0.04], [0.02, 0.04]], 0.05, [0, 0.33, 0.35]),
      ring(p.plain(1), 0.33, 0.04, [0, 0.1, 0]),
      collar(p.plain(1)),
    ),
    limb: () => group(ball(p.plain(1), [0.16, 0.12, 0.16]), cuff(p.plain(2), -0.1, 0.135, 0.02)),
  }),
  'deckhand-shirt': (p) => ({
    main: group(shirt(p.stripes(0, 1, 6)), collar(p.plain(1), 0.21, 0.06), cone(p.plain(1), 0.09, 0.2, [0.06, 0.53, 0.28], [-0.2, 0, 0.3]), cone(p.plain(1), 0.09, 0.2, [-0.06, 0.53, 0.28], [-0.2, 0, -0.3]), ball(p.plain(1), [0.07, 0.06, 0.06], [0, 0.61, 0.27])),
    limb: () => group(sleeve(p.stripes(0, 1, 3), 0.24)),
  }),
  'shell-top': (p) => ({
    main: group(shirt(p.plain(0)), ...SIDES.map((s) => scallop(p.plain(1), p.plain(0), 0.32, [s * 0.155, 0.38, 0.35], [-0.1, s * 0.4, 0])), shirtHem(p.plain(1)), collar(p.plain(1), 0.2, 0.04)),
    limb: () => group(ball(p.plain(0), [0.16, 0.15, 0.16], [0, -0.02, 0]), cuff(p.plain(1), -0.11, 0.13, 0.03)),
  }),
  'scale-vest': (p) => ({
    main: group(shirt(p.scales(0, 1, 6)), collar(p.plain(1), 0.21, 0.05), shirtHem(p.plain(1)), ...SIDES.map((s) => cutout(p.plain(1), [[0, -0.05], [0.2, 0.08], [0.15, 0.13], [0.18, 0.24], [0, 0.12]], 0.02, [s * 0.32, 0.54, 0], [0, s === 1 ? 0 : PI, 0]))),
    limb: () => group(ball(p.scales(0, 1, 2), [0.155, 0.15, 0.155], [0, -0.02, 0]), cuff(p.plain(1), -0.12, 0.13, 0.025)),
  }),
  'coral-jacket': (p) => {
    const sprig = (at: Vec, lean: number) => moved(group(
      rod(p.plain(1), 0.02, 0.028, 0.22, [0, 0.11, 0]),
      ...SIDES.map((s) => rod(p.plain(1), 0.016, 0.02, 0.12, [s * 0.045, 0.13 + s * 0.03, 0], [0, 0, -s * 0.8])),
      ...[[0, 0.22], [0.09, 0.2], [-0.09, 0.14]].map(([x, y]) => ball(p.plain(1), [0.03, 0.03, 0.03], [x!, y!, 0])),
    ), at, [0, 0, lean]);
    return {
      main: group(
        shirt(p.plain(0)),
        sprig([-0.14, 0.2, 0.34], 0.15), sprig([0.14, 0.2, 0.34], -0.15),
        box(p.plain(1), [0.03, 0.42, 0.03], [0, 0.3, 0.355]),
        collar(p.plain(1), 0.21, 0.055), shirtHem(p.plain(1)),
      ),
      limb: () => group(sleeve(p.plain(0), 0.26), cuff(p.plain(1), -0.26, 0.15)),
    };
  },
  'pearl-top': (p) => ({
    main: group(
      shirt(p.plain(0)),
      ...[0.25, 0.32].flatMap((r, row) => Array.from({ length: 9 }, (_, i) => {
        const a = ((i - 4) / 4) * 1.15;
        const y = 0.62 - row * 0.1 - Math.cos(a) * 0.07;
        return ball(p.plain(1), [0.038, 0.038, 0.038], [Math.sin(a) * r, y, Math.cos(a) * r + 0.02]);
      })),
      ...around(16, (a) => ball(p.plain(1), [0.04, 0.04, 0.04], [Math.sin(a) * 0.33, 0.1, Math.cos(a) * 0.3])),
      gem(p.plain(1), 0.075, [0, 0.33, 0.38]),
    ),
    limb: () => group(sleeve(p.plain(0), 0.16, 0.14, 0.17), ...around(8, (a) => ball(p.plain(1), [0.032, 0.032, 0.032], [Math.sin(a) * 0.165, -0.16, Math.cos(a) * 0.165]))),
  }),
};

// --- Tail decorations, round the tip of the tail, up to about 0.3 from the middle. ---

const TAILS: Record<string, Build> = {
  'satin-bow': (p) => ({ main: bow(p.plain(0), p.plain(1), 0.36, [0, 0.03, 0.06]) }),
  'picnic-basket': (p) => ({
    main: group(
      rod(p.plain(0), 0.24, 0.19, 0.22, [0, -0.13, 0.05]),
      ring(p.plain(0), 0.24, 0.025, [0, -0.02, 0.05]),
      ring(p.plain(0), 0.2, 0.022, [0, 0, 0.05], [-PI / 2, 0, 0], PI),
      ball(p.checks(1, 2, 4), [0.22, 0.09, 0.22], [0, 0, 0.05]),
      cutout(p.checks(1, 2, 3), [[-0.16, 0], [0.16, 0], [0, -0.16]], 0.02, [0, 0, 0.28], [0.1, 0, 0]),
    ),
  }),
  cupcake: (p) => ({
    main: group(
      rod(p.plain(1), 0.18, 0.13, 0.18, [0, -0.13, 0.04]),
      ...[[0.2, 0], [0.15, 0.09], [0.09, 0.17]].map(([r, y]) => ball(p.plain(0), [r!, 0.075, r!], [0, y!, 0.04])),
      ball(p.plain(2), [0.055, 0.055, 0.055], [0, 0.26, 0.04]),
      ...around(6, (a) => ball(p.plain(1), [0.02, 0.02, 0.02], [Math.sin(a) * 0.18, 0.045, 0.04 + Math.cos(a) * 0.18])),
    ),
  }),
  'rose-garland': (p) => ({
    main: group(
      ring(p.plain(1), 0.2, 0.035, [0, 0, 0.05], [PI / 2, 0, 0]),
      ...around(6, (a, i) => group(
        ball(p.plain(0), [0.075, 0.075, 0.06], [Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0.09]),
        ring(p.plain(0), 0.045, 0.02, [Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0.14], [PI / 2, 0, 0]),
        ball(p.plain(1), [0.03, 0.065, 0.02], [Math.sin(a + 0.52) * 0.23, Math.cos(a + 0.52) * 0.23, 0.09], [0, 0, i]),
      )),
    ),
  }),
  'pirate-flag': (p) => ({
    main: group(
      rod(p.plain(1), 0.018, 0.018, 0.62, [-0.2, 0.05, 0.04], [0, 0, 0], 8),
      ball(p.plain(1), [0.035, 0.035, 0.035], [-0.2, 0.37, 0.04]),
      cutout(p.plain(0), [[0, 0], [0.24, 0.03], [0.5, -0.02], [0.44, -0.16], [0.5, -0.32], [0.24, -0.27], [0, -0.3]], 0.02, [-0.19, 0.34, 0.04]),
      skull(p.plain(1), p.plain(0), 0.17, [0.04, 0.2, 0.07]),
      ...SIDES.map((s) => rod(p.plain(1), 0.014, 0.014, 0.24, [0.04, 0.12, 0.065], [0, 0, s * 1.1], 6)),
    ),
  }),
  rocket: (p) => ({
    main: moved(group(
      ball(p.plain(0), [0.13, 0.28, 0.13], [0, 0.04, 0]),
      cone(p.plain(1), 0.1, 0.17, [0, 0.27, 0]),
      ball(p.plain(1), [0.055, 0.055, 0.03], [0, 0.08, 0.12]),
      ...around(3, (a) => cutout(p.plain(1), [[0.08, 0], [0.22, -0.2], [0.08, -0.12]], 0.02, [0, -0.06, 0], [0, a - PI / 2, 0])),
      cone(p.plain(2), 0.09, 0.2, [0, -0.31, 0], [PI, 0, 0]),
    ), [0, 0.04, 0.05], [0, 0, -0.35]),
  }),
  'ringed-planet': (p) => ({
    main: group(
      ball(p.stripes(0, 1, 4), [0.19, 0.19, 0.19], [0, 0, 0.05], [0, 0, 0.4]),
      moved(group(ring(p.plain(1), 0.3, 0.03)), [0, 0, 0.05], [0.35, 0, 0.4]),
    ),
  }),
  'little-ufo': (p) => ({
    main: moved(group(
      ball(p.plain(0), [0.3, 0.075, 0.3]),
      ball(p.plain(1), [0.14, 0.15, 0.14], [0, 0.06, 0]),
      ...around(8, (a) => ball(p.plain(2), [0.035, 0.035, 0.035], [Math.sin(a) * 0.27, 0, Math.cos(a) * 0.27])),
      cone(p.plain(1), 0.12, 0.16, [0, -0.13, 0]),
    ), [0, 0.05, 0.05], [0.25, 0, 0.12]),
  }),
  'mermaid-fin': (p) => ({
    main: group(
      ball(p.scales(0, 1, 3), [0.13, 0.17, 0.13], [0, -0.1, 0.02]),
      ...SIDES.map((s) => cutout(p.plain(0), [[0, 0], [s * 0.12, 0.05], [s * 0.36, 0.3], [s * 0.24, 0.27], [s * 0.17, 0.32], [s * 0.1, 0.24], [0, 0.22]], 0.035, [0, 0, 0.03])),
      ...SIDES.map((s) => rod(p.plain(1), 0.012, 0.018, 0.24, [s * 0.12, 0.13, 0.06], [0, 0, -s * 0.8], 6)),
      ring(p.plain(1), 0.12, 0.028, [0, -0.02, 0.02]),
    ),
  }),
  starfish: (p) => ({
    main: group(
      star(p.plain(0), 0.3, [0, 0, 0.06], [0, 0, 0.15], 0.5, 0.08),
      ...around(5, (a) => ball(p.plain(1), [0.03, 0.03, 0.02], [Math.sin(a - 0.15) * 0.17, Math.cos(a - 0.15) * 0.17, 0.12])),
      ball(p.plain(1), [0.038, 0.038, 0.02], [0, 0, 0.12]),
    ),
  }),
  jellyfish: (p) => ({
    main: group(
      bowl(p.plain(0), [0.23, 0.24, 0.23], 0, 0.55, [0, 0.03, 0.05]),
      ...around(10, (a) => ball(p.plain(1), [0.05, 0.04, 0.05], [Math.sin(a) * 0.21, 0.01, 0.05 + Math.cos(a) * 0.21])),
      ...around(6, (a) => tube(p.plain(1), [[Math.sin(a) * 0.13, 0, 0.05 + Math.cos(a) * 0.13], [Math.sin(a) * 0.17, -0.1, 0.05 + Math.cos(a) * 0.13], [Math.sin(a) * 0.11, -0.19, 0.05 + Math.cos(a) * 0.13], [Math.sin(a) * 0.17, -0.3, 0.05 + Math.cos(a) * 0.13]], 0.02)),
      ...SIDES.map((s) => ball(p.plain(1), [0.03, 0.04, 0.02], [s * 0.08, 0.13, 0.25])),
    ),
  }),
  'tail-shell': (p) => ({ main: group(scallop(p.plain(0), p.plain(1), 0.52, [0, 0, 0.06]), ball(p.plain(1), [0.05, 0.05, 0.05], [0, -0.16, 0.16])) }),
};

// --- Things for the head and face. The head is about 0.6 wide and 0.52 high from its middle; eyes at y = -0.03. ---

const eyepatch = (m: THREE.Material) => group(
  ball(m, [0.17, 0.18, 0.08], [0.235, -0.02, 0.5], [0, 0.38, 0]),
  moved(group(ring(m, 0.59, 0.018)), [0, 0.08, 0], [0.08, 0, 0.35]),
);

const HEADS: Record<string, Build> = {
  crown: (p) => ({
    main: moved(group(
      rod(p.plain(0), 0.3, 0.27, 0.14),
      ...around(6, (a) => group(
        cone(p.plain(0), 0.1, 0.24, [Math.sin(a) * 0.27, 0.17, Math.cos(a) * 0.27], [0, 0, 0], 8),
        ball(p.plain(1), [0.045, 0.045, 0.045], [Math.sin(a) * 0.27, 0.3, Math.cos(a) * 0.27]),
      )),
      ...around(6, (a) => gem(p.plain(1), 0.055, [Math.sin(a + 0.52) * 0.29, 0, Math.cos(a + 0.52) * 0.29])),
      ball(p.plain(1), [0.25, 0.12, 0.25], [0, 0.07, 0]),
    ), [0, 0.54, 0.05], [0.1, 0, 0]),
  }),
  'sun-hat': (p) => ({
    main: moved(group(
      ball(p.plain(0), [0.66, 0.035, 0.6]),
      ball(p.plain(0), [0.32, 0.27, 0.32], [0, 0.03, 0]),
      ring(p.plain(1), 0.315, 0.04, [0, 0.08, 0]),
      flower(p.plain(1), p.plain(0), 0.2, [0.2, 0.12, 0.32], [-0.1, 0.4, 0]),
      ball(p.plain(2), [0.09, 0.035, 0.03], [0.36, 0.06, 0.25], [0, 0.5, -0.4]),
      ball(p.plain(2), [0.09, 0.035, 0.03], [0.06, 0.06, 0.36], [0, 0, 0.4]),
    ), [0, 0.5, 0.02], [0.05, 0, -0.12]),
  }),
  'top-hat': (p) => ({
    main: group(
      moved(group(
        rod(p.plain(0), 0.4, 0.4, 0.035),
        rod(p.plain(0), 0.29, 0.25, 0.42, [0, 0.2, 0]),
        ring(p.plain(2), 0.255, 0.04, [0, 0.06, 0]),
      ), [0, 0.52, 0.03], [0.05, 0, 0.12]),
      ring(p.plain(1), 0.15, 0.022, [0.22, -0.02, 0.53], [PI / 2, 0, -0.35]),
      tube(p.plain(1), [[0.36, -0.08, 0.48], [0.44, -0.25, 0.42], [0.42, -0.42, 0.3]], 0.012),
    ),
  }),
  'flower-crown': (p) => ({
    main: moved(group(
      ring(p.plain(2), 0.44, 0.035),
      ...around(9, (a, i) => flower(p.plain(i % 2), p.plain(3), 0.19, [Math.sin(a) * 0.46, 0.02, Math.cos(a) * 0.43], [0, a, 0])),
      ...around(9, (a) => ball(p.plain(2), [0.05, 0.03, 0.03], [Math.sin(a + 0.35) * 0.46, -0.05, Math.cos(a + 0.35) * 0.44], [0, a, 0.5])),
    ), [0, 0.32, 0.04], [0.22, 0, 0]),
  }),
  'pirate-hat': (p) => ({
    main: group(
      moved(group(
        cutout(p.plain(0), [[-0.6, -0.08], [0.6, -0.08], [0.5, 0.12], [0.25, 0.24], [0, 0.42], [-0.25, 0.24], [-0.5, 0.12]], 0.05, [0, 0, 0.2]),
        ball(p.plain(0), [0.36, 0.25, 0.3], [0, 0, 0]),
        tube(p.plain(2), [[-0.6, -0.06, 0.25], [-0.5, 0.13, 0.25], [-0.25, 0.25, 0.25], [0, 0.42, 0.25], [0.25, 0.25, 0.25], [0.5, 0.13, 0.25], [0.6, -0.06, 0.25]], 0.022),
        skull(p.plain(1), p.plain(0), 0.24, [0, 0.12, 0.26]),
      ), [0, 0.5, 0.05], [-0.1, 0, 0]),
      eyepatch(p.plain(0)),
    ),
  }),
  'space-helmet': (p) => ({
    main: group(
      ball(p.glass(1), [0.82, 0.8, 0.74], [0, 0.12, 0]),
      ring(p.plain(0), 0.52, 0.085, [0, -0.45, 0]),
      ...SIDES.map((s) => group(
        rod(p.plain(0), 0.15, 0.15, 0.1, [s * 0.8, 0.02, 0], [0, 0, PI / 2]),
        rod(p.plain(2), 0.09, 0.09, 0.14, [s * 0.81, 0.02, 0], [0, 0, PI / 2]),
        rod(p.plain(0), 0.014, 0.014, 0.3, [s * 0.84, 0.25, 0], [0, 0, 0], 6),
        ball(p.plain(2), [0.05, 0.05, 0.05], [s * 0.84, 0.42, 0]),
      )),
      box(p.plain(2), [0.2, 0.09, 0.08], [0, -0.45, 0.56]),
    ),
  }),
  antennae: (p) => ({
    main: group(
      moved(group(ring(p.plain(1), 0.56, 0.035, [0, 0, 0], [-PI / 2, 0, 0], PI)), [0, 0, 0.06]),
      ...SIDES.map((s) => group(
        tube(p.plain(0), [[s * 0.14, 0.52, 0.06], [s * 0.2, 0.7, 0.08], [s * 0.15, 0.82, 0.1], [s * 0.26, 0.95, 0.12]], 0.025),
        ball(p.plain(0), [0.1, 0.1, 0.1], [s * 0.28, 1, 0.12]),
        ring(p.plain(1), 0.1, 0.02, [s * 0.28, 1, 0.12], [0.3, 0, s * 0.4]),
      )),
    ),
  }),
  'space-bandana': (p) => ({
    main: group(
      bowl(p.stars(0, 1, 3), [0.64, 0.56, 0.58], 0, 0.36, [0, 0.02, 0], [0.12, 0, 0]),
      moved(group(ring(p.plain(0), 0.585, 0.035)), [0, 0.22, 0], [0.12, 0, 0]),
      bow(p.plain(0), p.plain(0), 0.24, [-0.6, 0.14, 0.1], [0, -0.6, 0.4]),
      eyepatch(p.plain(2)),
    ),
  }),
  snorkel: (p) => ({
    main: group(
      moved(group(ring(p.plain(1), 0.6, 0.03)), [0, 0.02, -0.02]),
      ...SIDES.map((s) => group(
        ball(p.glass(0), [0.2, 0.18, 0.08], [s * 0.21, 0, 0.53], [0, s * 0.3, 0]),
        moved(group(ring(p.plain(0), 0.2, 0.04, [0, 0, 0], [PI / 2, 0, 0])), [s * 0.21, 0, 0.55], [0, s * 0.3, 0]),
      )),
      ball(p.plain(0), [0.06, 0.04, 0.04], [0, 0.03, 0.6]),
      tube(p.plain(1), [[0.1, -0.33, 0.5], [0.4, -0.4, 0.42], [0.66, -0.2, 0.2], [0.68, 0.2, 0.15], [0.68, 0.62, 0.15]], 0.045),
      rod(p.plain(0), 0.06, 0.06, 0.16, [0.68, 0.66, 0.15]),
    ),
  }),
  'seaweed-wig': (p) => ({
    main: group(
      bowl(p.plain(0), [0.63, 0.57, 0.57], 0, 0.36, [0, 0.02, -0.03]),
      ...[-1.9, -1.55, -1.2, 1.2, 1.55, 1.9].map((a, i) => tube(p.plain(0), [[Math.sin(a) * 0.5, 0.3, Math.cos(a) * 0.45], [Math.sin(a) * 0.66, 0.05, Math.cos(a) * 0.5], [Math.sin(a) * 0.6, -0.2, Math.cos(a) * 0.5], [Math.sin(a) * 0.72, -0.5 - (i % 2) * 0.08, Math.cos(a) * 0.55]], 0.065)),
      ...[-0.36, -0.12, 0.12, 0.36].map((x) => tube(p.plain(0), [[x * 0.7, 0.5, 0.2], [x * 1.1, 0.4, 0.43], [x * 1.35, 0.25, 0.51]], 0.06)),
      star(p.plain(1), 0.15, [-0.36, 0.42, 0.42], [-0.4, -0.4, 0.2]),
    ),
  }),
  'octopus-hat': (p) => ({
    main: moved(group(
      ball(p.plain(0), [0.34, 0.34, 0.32], [0, 0.22, 0]),
      ...around(8, (a) => tube(p.plain(0), [[Math.sin(a) * 0.24, 0.06, Math.cos(a) * 0.24], [Math.sin(a) * 0.42, 0, Math.cos(a) * 0.4], [Math.sin(a) * 0.55, -0.12, Math.cos(a) * 0.5], [Math.sin(a + 0.2) * 0.64, -0.04, Math.cos(a + 0.2) * 0.58]], 0.055)),
      ...SIDES.map((s) => group(
        ball(p.plain(1), [0.09, 0.1, 0.06], [s * 0.13, 0.24, 0.29]),
        ball(p.plain(2), [0.045, 0.055, 0.03], [s * 0.12, 0.23, 0.345]),
      )),
      ring(p.plain(2), 0.06, 0.012, [0, 0.12, 0.31], [PI / 2, 0, 0], PI),
    ), [0, 0.5, 0.02]),
  }),
  'coral-crown': (p) => ({
    main: moved(group(
      ring(p.plain(0), 0.38, 0.05),
      ...[-0.9, -0.45, 0, 0.45, 0.9].map((a) => {
        const tall = 0.42 - Math.abs(a) * 0.17;
        return moved(group(
          rod(p.plain(0), 0.03, 0.045, tall, [0, tall / 2, 0]),
          ...SIDES.map((s) => rod(p.plain(0), 0.022, 0.03, tall * 0.5, [s * 0.07, tall * 0.62, 0], [0, 0, -s * 0.75])),
          ball(p.plain(1), [0.045, 0.045, 0.045], [0, tall, 0]),
          ...SIDES.map((s) => ball(p.plain(1), [0.035, 0.035, 0.035], [s * 0.13, tall * 0.8, 0])),
        ), [Math.sin(a) * 0.38, 0, Math.cos(a) * 0.36], [0, 0, -a * 0.45]);
      }),
      ...[-0.7, -0.23, 0.23, 0.7].map((a) => ball(p.plain(1), [0.05, 0.05, 0.05], [Math.sin(a) * 0.4, 0, Math.cos(a) * 0.4])),
    ), [0, 0.42, 0.06], [0.05, 0, 0]),
  }),
};

const BUILDS: Record<string, Build> = { ...SHOES, ...PANTS, ...TOPS, ...TAILS, ...HEADS };

/** Where glitter twinkles, for each kind of item. */
const TWINKLES: Record<string, readonly Vec[]> = {
  shoe: [[-0.12, 0.1, 0.28], [0.13, 0, 0.3]],
  pants: [[-0.25, 0.08, 0.38], [0.22, -0.08, 0.4], [0, -0.2, 0.42]],
  top: [[-0.2, 0.5, 0.36], [0.24, 0.3, 0.38], [-0.12, 0.17, 0.4]],
  tail: [[-0.18, 0.16, 0.2], [0.2, 0.05, 0.2], [0, -0.16, 0.22]],
  head: [[-0.26, 0.62, 0.42], [0.28, 0.7, 0.4], [0.02, 0.86, 0.4]],
};

/** Builds an item. Sprites in it named 'twinkle' are for the caller to make twinkle. */
export function buildItem(id: string, paints: Paints): Model {
  const item = getItem(id);
  const build = BUILDS[id];
  if (!build) throw new Error(`No model for ${id}`);
  const paint = paints.for(item);
  const { main, limb } = build(paint);
  const model: Model = { main: joined(main), limb: limb && ((side) => joined(limb(side))) };
  if (item.look.includes('sparkly')) {
    TWINKLES[item.kind]!.forEach((at, i) => {
      const sprite = new THREE.Sprite(paint.twinkle() as THREE.SpriteMaterial);
      sprite.name = 'twinkle';
      sprite.position.set(...at);
      sprite.scale.setScalar(item.kind === 'shoe' ? 0.13 : 0.18);
      sprite.userData = { size: sprite.scale.x, phase: i * 2.1 + at[0] * 9 };
      model.main = group(model.main, sprite);
    });
  }
  return model;
}

/** For tests: every item with a model. */
export const MODEL_IDS = Object.keys(BUILDS);
