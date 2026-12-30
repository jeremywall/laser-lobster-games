import * as THREE from 'three';
import type { ItemPaint } from './paint.ts';
import { ball, bowl, group, moved, ring, rod } from './shapes.ts';

/**
 * What the items' models are built on: a plain shoe, pants, shirt and so on, for `itemModels.ts` and
 * `themeModels.ts` to dress up, and where everything on the cat is.
 */

export interface Model {
  main: THREE.Object3D;
  /** Pants have legs and tops have sleeves: one for each side, -1 on the left. */
  limb?: (side: -1 | 1) => THREE.Object3D;
}

export type Build = (p: ItemPaint) => Model;
export const PI = Math.PI;
export const SIDES = [-1, 1] as const;

/** n things, evenly round a circle. */
export function around(n: number, make: (angle: number, i: number) => THREE.Object3D): THREE.Object3D[] {
  return Array.from({ length: n }, (_, i) => make((i * PI * 2) / n, i));
}

// --- Shoes. The paw is at the middle, with the toes at +z and the floor at y = -0.14. ---

export const shoe = (upper: THREE.Material, sole: THREE.Material) => group(
  ball(sole, [0.165, 0.045, 0.25], [0, -0.1, 0.07]),
  ball(upper, [0.155, 0.125, 0.235], [0, -0.02, 0.07]),
  rod(upper, 0.125, 0.135, 0.1, [0, 0.06, -0.03]),
);
export const boot = (upper: THREE.Material, sole: THREE.Material, cuff: THREE.Material) => group(
  shoe(upper, sole),
  rod(upper, 0.15, 0.135, 0.2, [0, 0.11, -0.03]),
  ring(cuff, 0.15, 0.035, [0, 0.21, -0.03]),
);

// --- Pants. `main` goes round the hips (about 0.38 across from the middle), and a leg hangs 0.4 down. ---

export const hips = (m: THREE.Material, puff = 1) => bowl(m, [0.4 * puff, 0.29, 0.36 * puff], 0.22, 1, [0, 0.03, 0]);
export const waist = (m: THREE.Material) => ring(m, 0.35, 0.035, [0, 0.19, 0]);
export const leg = (m: THREE.Material, long = 0.37, top = 0.175, bottom = 0.18) => rod(m, top, bottom, long, [0, -long / 2 + 0.02, 0]);
export const hem = (m: THREE.Material, y: number, r = 0.17, thick = 0.03) => ring(m, r, thick, [0, y, 0]);

// --- Tops. `main` goes round the body, from the hips at y = 0 to the neck at y = 0.7. A sleeve hangs down the arm. ---

export const shirt = (m: THREE.Material, puff = 1) => bowl(m, [0.39 * puff, 0.44, 0.345 * puff], 0.06, 0.68, [0, 0.32, 0]);
export const shirtHem = (m: THREE.Material) => ring(m, 0.325, 0.03, [0, 0.095, 0]);
export const collar = (m: THREE.Material, r = 0.2, thick = 0.05) => ring(m, r, thick, [0, 0.67, 0]);
export const sleeve = (m: THREE.Material, long = 0.28, top = 0.14, bottom = 0.155) => group(ball(m, [top + 0.01, top, top + 0.01]), rod(m, top, bottom, long, [0, -long / 2, 0]));
export const cuff = (m: THREE.Material, y: number, r = 0.15, thick = 0.035) => ring(m, r, thick, [0, y, 0]);
/** How far forward the body is at this height, for things pinned to the front. */
export const front = (y: number, x = 0) => 0.345 * Math.sqrt(Math.max(0, 1 - ((y - 0.32) / 0.44) ** 2 - (x / 0.39) ** 2)) + 0.01;
export const button = (m: THREE.Material, y: number, x = 0, r = 0.035) => ball(m, [r, r, r * 0.7], [x, y, front(y, x)]);

// --- Things for the head and face. The head is about 0.6 wide and 0.52 high from its middle; eyes at y = -0.03. ---

export const eyepatch = (m: THREE.Material) => group(
  ball(m, [0.17, 0.18, 0.08], [0.235, -0.02, 0.5], [0, 0.38, 0]),
  moved(group(ring(m, 0.59, 0.018)), [0, 0.08, 0], [0.08, 0, 0.35]),
);
