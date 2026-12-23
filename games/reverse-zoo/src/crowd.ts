import * as THREE from 'three';
import { clamp } from './room.ts';
import { ball, box, cone, drawn, paint, part, pivot, tube } from './shapes.ts';
import type { createView, Rect } from './view.ts';
import { VISITORS } from './visitors.ts';
import type { Animal } from './visitors.ts';

/**
 * The visitors: a row of animals' heads along the bottom of the screen, seen from behind as they look into the
 * room. Most of them bounce when there's something to see, but some have their own ways (see `HABITS`). Who comes and what
 * they say is in visitors.ts. They're placed in the strip of screen kept for them, just in front of the camera, so they can never
 * cover the players whatever the screen's shape.
 */

/** Built facing away from the camera (toward -z). Their tops are at about 1 once they're scaled by their size. */
type Build = (g: THREE.Group) => void;

/** How much bigger to draw each, and the color of their shoulders. */
const SIZES: Record<Animal, readonly [size: number, shoulders: number | null]> = {
  elephant: [1.25, 0x8f9fb0], giraffe: [1.1, 0xf0bd55], rabbit: [1, 0xf4f0ea], lion: [1.2, 0xeeb04a], penguin: [1.35, 0x2a3442],
  bear: [1.4, 0x8a5530], pig: [1.4, 0xf6a5b4], owl: [1.2, 0x7a5c9e], ducklings: [1, null], cat: [1.35, 0xd98a3d],
};

const eyes = (g: THREE.Group, x: number, y: number, z: number) => {
  for (const side of [-1, 1]) part(g, ball, paint(0x14202b), [side * x, y, z], [0.08, 0.1, 0.06]);
};

const ANIMALS: Record<Animal, Build> = {
  elephant(g) {
    const gray = paint(0x8f9fb0);
    part(g, ball, gray, [0, -0.15, 0], [0.55, 0.6, 0.55]);
    for (const side of [-1, 1]) part(g, ball, paint(0x7d8c9d), [side * 0.72, -0.05, 0.05], [0.45, 0.58, 0.12]).rotation.y = side * 0.3;
    const trunk = pivot(g, 0, -0.2, -0.5);
    for (let i = 0; i < 5; i++) part(trunk, ball, gray, [0, -i * 0.1 + i * i * 0.05, -i * 0.16], [0.2 - i * 0.02, 0.18 - i * 0.015, 0.18]);
    eyes(g, 0.26, 0, -0.48);
  },
  giraffe(g) {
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
  rabbit(g) {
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
  lion(g) {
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
  penguin(g) {
    const black = paint(0x2a3442);
    part(g, ball, black, [0, -0.2, 0], [0.5, 0.56, 0.5]);
    part(g, new THREE.TorusGeometry(0.42, 0.13, 8, 20).rotateX(Math.PI / 2), paint(0xe2463c), [0, -0.62, 0], [1, 1, 1]);
    part(g, ball, paint(0xe2463c), [0.3, -0.8, 0.42], [0.12, 0.26, 0.08]).rotation.z = 0.2;
    part(g, ball, paint(0xffffff), [0, -0.22, -0.2], [0.38, 0.4, 0.36]);
    part(g, cone, paint(0xff9a2e), [0, -0.25, -0.65], [0.13, 0.34, 0.1]).rotation.x = -Math.PI / 2;
    eyes(g, 0.16, -0.08, -0.52);
  },
  bear(g) {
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
  pig(g) {
    const pink = paint(0xf6a5b4);
    part(g, ball, pink, [0, -0.25, 0], [0.56, 0.54, 0.52]);
    for (const side of [-1, 1]) part(g, cone, paint(0xe88a9c), [side * 0.34, 0.3, 0], [0.18, 0.34, 0.1]).rotation.z = -side * 0.5;
    part(g, tube, paint(0xe88a9c), [0, -0.3, -0.55], [0.19, 0.18, 0.15]).rotation.x = Math.PI / 2;
    eyes(g, 0.22, -0.12, -0.46);
  },
  owl(g) {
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
  // A school trip: three of them in matching caps. Each is its own group, for hopping one after another.
  ducklings(g) {
    const yellow = paint(0xffdb3d);
    const red = paint(0xe2463c);
    for (let i = 0; i < 3; i++) {
      const duck = pivot(g, (i - 1) * 0.72, -0.55 - (i % 2) * 0.12, (i % 2) * 0.3);
      part(duck, ball, yellow, [0, 0, 0], [0.34, 0.34, 0.34]);
      part(duck, ball, yellow, [0, -0.66, 0.05], [0.42, 0.44, 0.44]);
      part(duck, ball, red, [0, 0.16, 0], [0.35, 0.22, 0.35]);
      part(duck, ball, red, [0, 0.2, -0.3], [0.22, 0.05, 0.2]);
      part(duck, ball, paint(0xffffff), [0, 0.4, 0], [0.07, 0.07, 0.07]);
      part(duck, ball, paint(0xff9226), [0, -0.08, -0.36], [0.14, 0.05, 0.14]);
      // Little backpacks.
      part(duck, box, paint([0x3f7fd1, 0xa05ad6, 0x3d9b6a][i]!), [0, -0.6, 0.46], [0.42, 0.44, 0.2]);
      for (const side of [-1, 1]) part(duck, ball, paint(0x14202b), [side * 0.17, 0.02, -0.29], [0.05, 0.06, 0.04]);
    }
    // They need a crate to stand on, to see anything.
    part(g, box, paint(0xb0763c), [0, -3.6, 0.1], [2.1, 4.4, 0.9]);
    part(g, box, paint(0x8a5a2b), [0, -1.42, 0.1], [2.2, 0.12, 1]);
  },
  cat(g) {
    const ginger = paint(0xe39a4a);
    const dark = paint(0xb8702a);
    part(g, ball, ginger, [0, -0.25, 0], [0.54, 0.48, 0.46]);
    for (const side of [-1, 1]) {
      part(g, cone, ginger, [side * 0.33, 0.26, 0], [0.2, 0.4, 0.12]).rotation.z = -side * 0.22;
      part(g, cone, paint(0xffb3a7), [side * 0.33, 0.23, -0.07], [0.11, 0.26, 0.07]).rotation.z = -side * 0.22;
      // Eyes half shut. It isn't tired: this is its opinion.
      part(g, ball, paint(0xd9ff8a), [side * 0.2, -0.17, -0.4], [0.13, 0.12, 0.07]);
      part(g, ball, paint(0x14202b), [side * 0.2, -0.2, -0.46], [0.04, 0.09, 0.03]);
      part(g, ball, dark, [side * 0.2, -0.1, -0.41], [0.16, 0.085, 0.09]).rotation.z = side * 0.12;
      for (const y of [-0.36, -0.42]) part(g, box, paint(0xffffff), [side * 0.42, y, -0.38], [0.3, 0.015, 0.015]).rotation.z = side * (y + 0.4) * 3;
    }
    part(g, ball, paint(0xffe6c4), [0, -0.38, -0.4], [0.19, 0.13, 0.12]);
    part(g, ball, paint(0xff8fa8), [0, -0.31, -0.52], [0.05, 0.035, 0.03]);
    part(g, box, paint(0x3b2414), [0, -0.44, -0.51], [0.17, 0.02, 0.02]);
    for (const x of [-0.18, 0, 0.18]) part(g, box, dark, [x, 0.12, 0.26], [0.07, 0.2, 0.2]).rotation.x = -0.6;
  },
};

/** What the penguins hold up when nobody's doing the sign. It faces us, so we get the message. */
function createRefund(parent: THREE.Object3D): THREE.Group {
  // Clear of the back of its head.
  const group = pivot(parent, 0, 0, 0.95);
  const map = drawn(256, 128, (g) => {
    g.fillStyle = '#fffaf0';
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = '#a83a2c';
    g.lineWidth = 12;
    g.strokeRect(6, 6, 244, 116);
    g.fillStyle = '#a83a2c';
    g.font = '900 56px "Nunito Variable", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('REFUND', 128, 68, 220);
  });
  group.add(new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.65), new THREE.MeshLambertMaterial({ map })));
  part(group, box, paint(0x9a6232), [0, -0.7, -0.03], [0.08, 0.9, 0.05]);
  return group;
}

/** What they're reacting to. */
interface Scene {
  /** How much to turn to see whoever they're watching, or null with nothing to watch. */
  turn: number | null;
  /** From 0 to 1. */
  joy: number;
  /** Nobody's done the sign for too long. */
  refund: boolean;
  /** Which one in the row this is, so they don't all move together. */
  i: number;
  time: number;
}
interface Pose { turn: number; lift: number; tilt: number }

const bounce = ({ joy, i, time }: Scene) => Math.abs(Math.sin(time * (5.2 + (i % 3) * 0.5) + i * 1.3)) * joy;
const sway = ({ joy, i, time }: Scene) => Math.sin(time * 3 + i) * 0.05 * (1 + joy * 2);
/** With nothing to see, some of them turn to a neighbor for a mutter. */
const glance = ({ i, time }: Scene) => (Math.sin(time * 0.5 + i * 2.1) > 0.35 ? (i % 2 ? 1.25 : -1.25) : Math.sin(time * 0.7 + i) * 0.3);

const ordinary = (s: Scene): Pose => ({ turn: s.turn ?? glance(s), lift: bounce(s), tilt: sway(s) });
/** How the ones with their own ways move. A `lift` of 0 to 1 is all there's room for: any more would cover the players. */
const HABITS: Partial<Record<Animal, (s: Scene) => Pose>> = {
  // Waddles from foot to foot, and stamps its feet when it wants its money back.
  penguin: (s) => ({
    turn: s.refund ? 0 : s.turn ?? glance(s),
    lift: s.refund ? Math.abs(Math.sin(s.time * 9 + s.i)) * 0.7 : 0.2 * s.joy,
    tilt: s.refund ? 0 : Math.sin(s.time * (3 + s.joy * 5) + s.i) * (0.07 + s.joy * 0.16),
  }),
  // Keeps its head down, then cranes its neck for a good look over everyone.
  giraffe: (s) => ({ turn: s.turn ?? Math.sin(s.time * 0.6 + s.i) * 1.1, lift: -1.6 + 2.6 * Math.min(1, s.joy * 1.2) * (0.8 + 0.2 * Math.sin(s.time * 1.4)), tilt: sway(s) }),
  // Stand in a line and look where they're told.
  ducklings: (s) => ({ turn: (s.turn ?? Math.sin(s.time * 0.8) * 0.5) * 0.6, lift: 0, tilt: 0 }),
  // The better the show, the less it cares. It would rather look at you.
  cat: (s) => ({ turn: s.joy > 0.4 && Math.sin(s.time * 0.4) > -0.4 ? Math.PI - 0.35 : Math.sin(s.time * 0.3) * 0.5, lift: 0, tilt: 0 }),
};

/** How tall a head is, ears and all, in its own units, and how much of the strip is left for bouncing. */
const HEAD_TALL = 1.9;
const BOUNCE = 0.18;
export function createCrowd(scene: THREE.Scene) {
  const group = new THREE.Group();
  scene.add(group);
  const heads = VISITORS.map(({ animal, at }) => {
    const spot = pivot(group, 0, 0, 0);
    const head = pivot(spot, 0, 0, 0);
    const [size, shoulders] = SIZES[animal];
    const top = pivot(head, 0, 0, 0);
    top.scale.setScalar(size);
    ANIMALS[animal](top);
    // Shoulders, running down off the bottom of the screen or behind the buttons.
    if (shoulders !== null) part(spot, ball, paint(shoulders), [0, -3.35, 0.1], [1.2, 2.75, 0.6]);
    const refund = animal === 'penguin' ? createRefund(spot) : null;
    return { animal, at, spot, head, refund, young: animal === 'ducklings' ? top.children.slice(0, 3) : [], x: 0, turn: 0, lift: 0, tilt: 0, raised: 0 };
  });
  type Head = (typeof heads)[number];
  /** The ones there's room for, from left to right. */
  let here: Head[] = [];
  let joy = 0;
  const at = new THREE.Vector3();

  return {
    /** Who's here and where across the screen, in pixels, for the words they say. */
    get here(): readonly { animal: Animal; x: number }[] {
      return here;
    },
    /** Lines the heads up in this strip of the screen. */
    fit(view: ReturnType<typeof createView>, width: number, height: number, strip: Rect) {
      const { camera } = view;
      const depth = camera.near * 1.15;
      const each = clamp(strip.height * 1.12, 34, 130);
      const shown = clamp(Math.floor(strip.width / each), 3, heads.length);
      here = heads.slice(0, shown).sort((a, b) => a.at - b.at);
      const scale = (view.pixel(depth, height) * strip.height) / (HEAD_TALL + BOUNCE);
      group.position.copy(camera.position);
      group.quaternion.copy(camera.quaternion);
      group.updateMatrixWorld();
      for (const h of heads) h.spot.visible = here.includes(h);
      here.forEach((h, i) => {
        h.x = strip.x + ((i + 0.5) * strip.width) / shown;
        const y = strip.y + strip.height * 0.54;
        // Find where that pixel is in front of the camera, at that depth.
        at.set((h.x / width) * 2 - 1, 1 - (y / height) * 2, 0).unproject(camera).applyMatrix4(camera.matrixWorldInverse);
        at.multiplyScalar(-depth / at.z);
        h.spot.position.copy(at);
        h.spot.scale.setScalar(scale);
      });
    },
    /**
     * `lookAt` is who they're watching, in pixels across the screen, and `happy` is how good the show is, from 0 to 1.
     * `refund` is when nobody's done the sign for too long.
     */
    show(lookAt: number | null, happy: number, refund: boolean, dt: number, time: number) {
      const ease = 1 - Math.exp(-5 * dt);
      joy += (happy - joy) * ease;
      here.forEach((h, i) => {
        const scene: Scene = { turn: lookAt === null ? null : clamp((h.x - lookAt) / 260, -0.9, 0.9), joy, refund, i, time };
        const want = (HABITS[h.animal] ?? ordinary)(scene);
        h.turn += (want.turn - h.turn) * ease;
        // Bounces are quick, so they aren't smoothed away.
        h.lift += (want.lift - h.lift) * (want.lift < 0 || h.lift < 0 ? ease : 1);
        h.tilt += (want.tilt - h.tilt) * (1 - Math.exp(-14 * dt));
        h.head.rotation.set(0, h.turn, h.tilt);
        h.head.position.y = h.lift * BOUNCE - BOUNCE / 2;
        // The ducklings hop one after another, in the order they were lined up in.
        h.young.forEach((duck, n) => {
          duck.position.y = -0.55 - (n % 2) * 0.12 + Math.max(0, Math.sin(time * 6 - n * 0.9)) * 0.3 * joy;
        });
        if (h.refund) {
          h.raised += ((refund ? 1 : 0) - h.raised) * ease;
          h.refund.visible = h.raised > 0.02;
          h.refund.position.y = -1.9 + h.raised * 1.5 + (refund ? Math.sin(time * 9 + i) * 0.04 : 0);
          h.refund.rotation.z = Math.sin(time * 4.5 + i) * 0.09;
        }
      });
    },
  };
}
