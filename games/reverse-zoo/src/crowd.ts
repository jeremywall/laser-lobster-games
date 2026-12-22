import * as THREE from 'three';
import { clamp } from './room.ts';
import { ball, cone, paint, part, pivot, tube } from './shapes.ts';
import type { createView, Rect } from './view.ts';

/**
 * The visitors: a row of animals' heads along the bottom of the screen, seen from behind as they look into the
 * room. They're placed in the strip of screen kept for them, just in front of the camera, so they can never
 * cover the players whatever the screen's shape.
 */

/** Built facing away from the camera (toward -z). Their tops are at about 1 once they're scaled by `size`. */
type Build = (g: THREE.Group) => void;

/** How much bigger to draw each, and the color of their shoulders. */
const SIZES: readonly (readonly [size: number, shoulders: number])[] = [
  [1.25, 0x8f9fb0], [1.1, 0xf0bd55], [1, 0xf4f0ea], [1.2, 0xeeb04a], [1.35, 0x2a3442], [1.4, 0x8a5530], [1.4, 0xf6a5b4], [1.2, 0x7a5c9e],
];

const eyes = (g: THREE.Group, x: number, y: number, z: number) => {
  for (const side of [-1, 1]) part(g, ball, paint(0x14202b), [side * x, y, z], [0.08, 0.1, 0.06]);
};

const ANIMALS: Build[] = [
  // Elephant
  (g) => {
    const gray = paint(0x8f9fb0);
    part(g, ball, gray, [0, -0.15, 0], [0.55, 0.6, 0.55]);
    for (const side of [-1, 1]) part(g, ball, paint(0x7d8c9d), [side * 0.72, -0.05, 0.05], [0.45, 0.58, 0.12]).rotation.y = side * 0.3;
    const trunk = pivot(g, 0, -0.2, -0.5);
    for (let i = 0; i < 5; i++) part(trunk, ball, gray, [0, -i * 0.1 + i * i * 0.05, -i * 0.16], [0.2 - i * 0.02, 0.18 - i * 0.015, 0.18]);
    eyes(g, 0.26, 0, -0.48);
  },
  // Giraffe
  (g) => {
    const tan = paint(0xf0bd55);
    const brown = paint(0x9a5a26);
    part(g, tube, tan, [0, -0.9, 0], [0.26, 1.3, 0.26]);
    part(g, ball, tan, [0, -0.1, -0.1], [0.38, 0.42, 0.5]);
    part(g, ball, paint(0xf7dca0), [0, -0.22, -0.52], [0.26, 0.22, 0.26]);
    for (const side of [-1, 1]) {
      part(g, tube, tan, [side * 0.16, 0.45, 0.05], [0.06, 0.45, 0.06]);
      part(g, ball, brown, [side * 0.16, 0.7, 0.05], [0.12, 0.12, 0.12]);
      part(g, ball, tan, [side * 0.46, 0.12, 0.05], [0.24, 0.11, 0.08]).rotation.z = side * 0.35;
    }
    for (const [x, y] of [[0.12, 0.02], [-0.16, -0.12], [0.02, -0.55], [-0.12, -0.8], [0.15, -0.78]] as const) part(g, ball, brown, [x, y, y < -0.4 ? 0.22 : 0.34], [0.09, 0.1, 0.06]);
    eyes(g, 0.3, -0.02, -0.36);
  },
  // Rabbit
  (g) => {
    const white = paint(0xf4f0ea);
    part(g, ball, white, [0, -0.4, 0], [0.5, 0.48, 0.48]);
    for (const side of [-1, 1]) {
      const ear = pivot(g, side * 0.2, 0, 0.05);
      ear.rotation.z = -side * 0.16;
      part(ear, ball, white, [0, 0.45, 0], [0.14, 0.5, 0.09]);
      part(ear, ball, paint(0xffb3c4), [0, 0.45, -0.06], [0.08, 0.38, 0.06]);
    }
    part(g, ball, paint(0xff8fa8), [0, -0.42, -0.48], [0.07, 0.05, 0.05]);
    eyes(g, 0.2, -0.3, -0.42);
  },
  // Lion
  (g) => {
    const mane = paint(0xb5601f);
    const gold = paint(0xeeb04a);
    part(g, ball, mane, [0, -0.2, 0.08], [0.72, 0.72, 0.42]);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2;
      part(g, cone, mane, [Math.sin(a) * 0.72, -0.2 + Math.cos(a) * 0.72, 0.08], [0.2, 0.34, 0.2]).rotation.z = -a;
    }
    part(g, ball, gold, [0, -0.2, -0.2], [0.48, 0.48, 0.42]);
    for (const side of [-1, 1]) part(g, ball, gold, [side * 0.42, 0.36, 0], [0.16, 0.16, 0.1]);
    part(g, ball, paint(0xfff0d0), [0, -0.33, -0.55], [0.22, 0.17, 0.17]);
    eyes(g, 0.2, -0.08, -0.56);
  },
  // Penguin
  (g) => {
    const black = paint(0x2a3442);
    part(g, ball, black, [0, -0.2, 0], [0.5, 0.56, 0.5]);
    part(g, new THREE.TorusGeometry(0.42, 0.13, 8, 20).rotateX(Math.PI / 2), paint(0xe2463c), [0, -0.62, 0], [1, 1, 1]);
    part(g, ball, paint(0xe2463c), [0.3, -0.8, 0.42], [0.12, 0.26, 0.08]).rotation.z = 0.2;
    part(g, ball, paint(0xffffff), [0, -0.22, -0.2], [0.38, 0.4, 0.36]);
    part(g, cone, paint(0xff9a2e), [0, -0.25, -0.65], [0.13, 0.34, 0.1]).rotation.x = -Math.PI / 2;
    eyes(g, 0.16, -0.08, -0.52);
  },
  // Bear
  (g) => {
    const brown = paint(0x8a5530);
    part(g, ball, brown, [0, -0.25, 0], [0.6, 0.56, 0.52]);
    for (const side of [-1, 1]) {
      part(g, ball, brown, [side * 0.42, 0.24, 0], [0.2, 0.2, 0.12]);
      part(g, ball, paint(0xd9a878), [side * 0.42, 0.24, -0.07], [0.12, 0.12, 0.08]);
    }
    part(g, ball, paint(0xd9a878), [0, -0.38, -0.48], [0.24, 0.18, 0.2]);
    part(g, ball, paint(0x2a1a12), [0, -0.3, -0.66], [0.09, 0.06, 0.05]);
    eyes(g, 0.2, -0.15, -0.46);
  },
  // Pig
  (g) => {
    const pink = paint(0xf6a5b4);
    part(g, ball, pink, [0, -0.25, 0], [0.56, 0.54, 0.52]);
    for (const side of [-1, 1]) part(g, cone, paint(0xe88a9c), [side * 0.34, 0.3, 0], [0.18, 0.34, 0.1]).rotation.z = -side * 0.5;
    part(g, tube, paint(0xe88a9c), [0, -0.3, -0.55], [0.19, 0.18, 0.15]).rotation.x = Math.PI / 2;
    eyes(g, 0.22, -0.12, -0.46);
  },
  // Owl
  (g) => {
    const plum = paint(0x7a5c9e);
    part(g, ball, plum, [0, -0.25, 0], [0.56, 0.6, 0.5]);
    for (const side of [-1, 1]) {
      part(g, cone, plum, [side * 0.36, 0.34, 0], [0.14, 0.42, 0.12]).rotation.z = -side * 0.35;
      part(g, ball, paint(0xffffff), [side * 0.22, -0.12, -0.4], [0.21, 0.21, 0.12]);
      for (let row = 0; row < 3; row++) part(g, ball, paint(0x9577b8), [side * (0.12 + row * 0.08), -0.05 - row * 0.22, 0.45 - row * 0.02], [0.09, 0.07, 0.05]);
    }
    part(g, cone, paint(0xff9a2e), [0, -0.28, -0.54], [0.08, 0.2, 0.08]).rotation.x = -Math.PI / 2 - 0.4;
    eyes(g, 0.22, -0.12, -0.52);
  },
];

/** How tall a head is, ears and all, in its own units, and how much of the strip is left for bouncing. */
const HEAD_TALL = 1.9;
const BOUNCE = 0.18;
/** The most heads there can be. A narrow strip has fewer. */
const MOST = 12;

export function createCrowd(scene: THREE.Scene) {
  const group = new THREE.Group();
  scene.add(group);
  const heads = Array.from({ length: MOST }, (_, i) => {
    const spot = pivot(group, 0, 0, 0);
    const head = pivot(spot, 0, 0, 0);
    const [size, shoulders] = SIZES[i % ANIMALS.length]!;
    const top = pivot(head, 0, 0, 0);
    top.scale.setScalar(size);
    ANIMALS[i % ANIMALS.length]!(top);
    // Shoulders, running down off the bottom of the screen or behind the buttons.
    part(spot, ball, paint(shoulders), [0, -3.35, 0.1], [0.95, 2.7, 0.6]);
    return { spot, head, x: 0, turn: 0, lift: 0 };
  });
  let shown = 0;
  let joy = 0;
  const at = new THREE.Vector3();

  return {
    /** Where the heads are across the screen, in pixels, for the words they say. */
    get spots() {
      return heads.slice(0, shown).map((h) => h.x);
    },
    /** Lines the heads up in this strip of the screen. */
    fit(view: ReturnType<typeof createView>, width: number, height: number, strip: Rect) {
      const { camera } = view;
      const depth = camera.near * 1.15;
      const each = clamp(strip.height * 1.12, 34, 130);
      shown = clamp(Math.floor(strip.width / each), 3, MOST);
      const scale = (view.pixel(depth, height) * strip.height) / (HEAD_TALL + BOUNCE);
      group.position.copy(camera.position);
      group.quaternion.copy(camera.quaternion);
      group.updateMatrixWorld();
      heads.forEach((h, i) => {
        h.spot.visible = i < shown;
        h.x = strip.x + ((i + 0.5) * strip.width) / shown;
        const y = strip.y + strip.height * 0.54;
        // Find where that pixel is in front of the camera, at that depth.
        at.set((h.x / width) * 2 - 1, 1 - (y / height) * 2, 0).unproject(camera).applyMatrix4(camera.matrixWorldInverse);
        at.multiplyScalar(-depth / at.z);
        h.spot.position.copy(at);
        h.spot.scale.setScalar(scale);
      });
    },
    /** They turn to `lookAt` (in pixels across the screen), and the happier they are the more they bounce. */
    show(lookAt: number | null, happy: number, dt: number, time: number) {
      const ease = 1 - Math.exp(-5 * dt);
      joy += (happy - joy) * ease;
      heads.forEach((h, i) => {
        if (i >= shown) return;
        // With nothing to see, some of them turn to a neighbor for a mutter.
        const bored = Math.sin(time * 0.5 + i * 2.1);
        const side = i % 2 ? 1 : -1;
        const want = lookAt !== null ? clamp((h.x - lookAt) / 260, -0.9, 0.9) : bored > 0.35 ? side * 1.25 : Math.sin(time * 0.7 + i) * 0.3;
        h.turn += (want - h.turn) * ease;
        const beat = Math.abs(Math.sin(time * (5.2 + (i % 3) * 0.5) + i * 1.3));
        h.lift = beat * joy * BOUNCE;
        h.head.rotation.set(0, h.turn, Math.sin(time * 3 + i) * 0.05 * (1 + joy * 2));
        h.head.position.y = h.lift - BOUNCE / 2;
      });
    },
  };
}
