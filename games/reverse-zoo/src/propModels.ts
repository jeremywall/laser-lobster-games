import * as THREE from 'three';
import { ball, box, cone, paint, part, pivot, tube } from './shapes.ts';
import type { PropKind } from './signs.ts';

/** The props, all chunky and about 0.8 m tall so they show up on a phone. They stand on y = 0 and face +z. */

const WOOD = 0x9a6232;

const BUILD: Record<PropKind, (g: THREE.Group) => void> = {
  lamp(g) {
    part(g, tube, paint(0xc98440), [0, 0.05, 0], [0.24, 0.1, 0.24]);
    part(g, tube, paint(WOOD), [0, 0.3, 0], [0.05, 0.5, 0.05]);
    const shade = new THREE.MeshLambertMaterial({ color: 0xffd84a, emissive: 0xffb020, emissiveIntensity: 0.55 });
    part(g, new THREE.CylinderGeometry(0.2, 0.38, 0.4, 16), shade, [0, 0.68, 0], [1, 1, 1]);
  },
  phone(g) {
    const red = paint(0xe2463c);
    part(g, new THREE.CylinderGeometry(0.2, 0.36, 0.34, 4).rotateY(Math.PI / 4), red, [0, 0.17, 0], [1.1, 1, 0.95]);
    const dial = pivot(g, 0, 0.21, 0.24);
    dial.rotation.x = -0.45;
    part(dial, tube, paint(0xffffff), [0, 0, 0], [0.16, 0.05, 0.16]).rotation.x = Math.PI / 2;
    part(dial, ball, paint(0x3b2414), [0, 0, 0.03], [0.05, 0.05, 0.03]);
    part(g, tube, red, [0, 0.46, 0], [0.07, 0.6, 0.07]).rotation.z = Math.PI / 2;
    for (const side of [-1, 1]) part(g, ball, red, [side * 0.31, 0.42, 0], [0.12, 0.13, 0.14]);
  },
  shoe(g) {
    // A big sneaker, side on, so it looks like a shoe.
    const red = paint(0xf0563a);
    const white = paint(0xffffff);
    part(g, ball, white, [0.02, 0.09, 0], [0.5, 0.1, 0.22]);
    part(g, ball, red, [0.2, 0.19, 0], [0.3, 0.17, 0.2]);
    part(g, ball, red, [-0.06, 0.24, 0], [0.34, 0.2, 0.19]);
    part(g, tube, red, [-0.22, 0.38, 0], [0.2, 0.36, 0.17]);
    part(g, tube, paint(0x4a2015), [-0.22, 0.565, 0], [0.155, 0.02, 0.125]);
    part(g, ball, white, [0.44, 0.17, 0], [0.09, 0.1, 0.15]);
    for (const [x, y] of [[0, 0.44], [0.09, 0.38], [0.18, 0.34]] as const) part(g, tube, white, [x, y, 0], [0.028, 0.3, 0.028]).rotation.x = Math.PI / 2;
  },
  pillow(g) {
    const pillow = pivot(g, 0, 0.32, 0);
    pillow.rotation.x = -0.25;
    part(pillow, ball, paint(0x9ad0f5), [0, 0, 0], [0.44, 0.28, 0.16]);
    for (const x of [-1, 1]) for (const y of [-1, 1]) part(pillow, ball, paint(0x9ad0f5), [x * 0.35, y * 0.21, 0], [0.12, 0.1, 0.08]);
    for (const x of [-0.18, 0, 0.18]) part(pillow, ball, paint(0xffffff), [x, 0, 0.03], [0.03, 0.24, 0.15]);
  },
  toaster(g) {
    const steel = paint(0xb9c4cf);
    part(g, box, steel, [0, 0.24, 0], [0.66, 0.38, 0.36]);
    part(g, tube, steel, [0, 0.42, 0], [0.18, 0.66, 0.1]).rotation.z = Math.PI / 2;
    part(g, box, paint(0x5b6570), [0, 0.04, 0], [0.7, 0.08, 0.4]);
    part(g, box, paint(0xe2463c), [0.37, 0.32, 0], [0.09, 0.07, 0.13]);
    for (const x of [-0.16, 0.16]) {
      part(g, box, paint(0xd9964a), [x, 0.6, 0], [0.25, 0.26, 0.09]);
      part(g, box, paint(0xf6d9a4), [x, 0.6, 0.03], [0.19, 0.2, 0.06]);
    }
  },
  umbrella(g) {
    const colors = [0xa05ad6, 0xe9d4fa].map((c) => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }));
    for (let i = 0; i < 8; i++) {
      part(g, new THREE.SphereGeometry(1, 3, 5, (i * Math.PI) / 4, Math.PI / 4, 0, Math.PI / 2), colors[i % 2]!, [0, 0.62, 0], [0.58, 0.34, 0.58]);
    }
    part(g, tube, paint(WOOD), [0, 0.46, 0], [0.035, 0.92, 0.035]);
    part(g, new THREE.TorusGeometry(0.08, 0.032, 8, 12, Math.PI), paint(WOOD), [0.08, 0.02, 0], [1, 1, 1]).rotation.x = Math.PI;
  },
  banana(g) {
    const yellow = paint(0xffdb3d);
    const bend = pivot(g, 0, 0.52, 0);
    for (let i = 0; i <= 8; i++) {
      const a = Math.PI * (1.12 + (i / 8) * 0.76);
      const fat = 0.075 + 0.06 * Math.sin((Math.PI * i) / 8);
      part(bend, ball, yellow, [Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0], [fat * 1.15, fat * 1.15, fat]);
    }
    part(bend, tube, paint(0x7a4a22), [-0.42, -0.08, 0], [0.04, 0.16, 0.04]).rotation.z = 0.3;
    part(bend, ball, paint(0x7a4a22), [0.43, -0.12, 0], [0.05, 0.05, 0.05]);
  },
  duck(g) {
    const yellow = paint(0xffdb3d);
    part(g, ball, yellow, [-0.04, 0.24, 0], [0.38, 0.24, 0.28]);
    part(g, cone, yellow, [-0.4, 0.36, 0], [0.12, 0.24, 0.14]).rotation.z = 0.8;
    part(g, ball, yellow, [0.16, 0.56, 0], [0.22, 0.22, 0.21]);
    part(g, ball, paint(0xff9226), [0.4, 0.53, 0], [0.14, 0.05, 0.12]);
    for (const side of [-1, 1]) {
      part(g, ball, paint(0x14202b), [0.29, 0.62, side * 0.14], [0.045, 0.05, 0.04]);
      part(g, ball, paint(0xf5c21c), [-0.1, 0.28, side * 0.24], [0.2, 0.12, 0.07]);
    }
  },
};

export function createProp(kind: PropKind): THREE.Group {
  const group = new THREE.Group();
  BUILD[kind](group);
  return group;
}
