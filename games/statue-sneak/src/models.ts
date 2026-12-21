import * as THREE from 'three';
import type { Look } from './shared.ts';

/** Statues, the guard, and the treasure, built from simple shapes. They all face +z. */

const ball = new THREE.SphereGeometry(1, 16, 12);
const rod = new THREE.CylinderGeometry(1, 1, 1, 10);
const cube = new THREE.BoxGeometry(1, 1, 1);
const spike = new THREE.ConeGeometry(1, 1, 7);
const STONE = 0xc9c2b4;

type Vec = [number, number, number];
const paint = (color: THREE.ColorRepresentation) => new THREE.MeshLambertMaterial({ color });

function part(
  parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material,
  at: Vec, size: Vec, turn: Vec = [0, 0, 0],
): THREE.Mesh {
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.set(...at);
  mesh.scale.set(...size);
  mesh.rotation.set(...turn);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

function pivot(parent: THREE.Object3D, ...at: Vec): THREE.Group {
  const group = new THREE.Group();
  group.position.set(...at);
  parent.add(group);
  return group;
}

export interface Pose {
  /** How far they've walked, which swings their legs. */
  stride: number;
  /** 0 is standing still and 1 is walking. */
  pace: number;
}

export interface PersonModel { group: THREE.Group; pose(p: Pose): void }

/** What a look is carved onto. `arms` are the right one, then the left. */
interface Figure {
  group: THREE.Group;
  head: THREE.Group;
  arms: THREE.Group[];
  legs: THREE.Group[];
  stone: THREE.Material;
  dark: THREE.Material;
  pale: THREE.Material;
}

interface Carving {
  /** How each arm is held (its turn forward and up, in radians) while the statue stands still: right, then left. */
  still: [number, number];
  /** Leave the plain eyes off: the look carves its own. */
  ownEyes?: boolean;
  carve(f: Figure): void;
}

/** A tail made of balls, each further back and smaller. */
function tail(f: Figure, sizes: number[], drop: number): THREE.Group {
  const root = pivot(f.group, 0, 0.78, -0.2);
  sizes.forEach((size, i) => part(root, ball, i % 2 ? f.dark : f.stone, [0, drop * i, -0.16 * i], [size, size * 0.8, 0.16]));
  return root;
}

/** The statues to pick from (LOOKS in shared.ts). They share one body and one walk, so none has an edge. */
const CARVINGS: Record<Look, Carving> = {
  classic: {
    still: [-0.5, -2.4],
    carve({ head, dark }) {
      for (const [x, y, z] of [[-0.15, 0.22, 0.05], [0.15, 0.22, 0.05], [0, 0.27, -0.05], [-0.2, 0.08, -0.12], [0.2, 0.08, -0.12]] as Vec[]) {
        part(head, ball, dark, [x, y, z], [0.12, 0.12, 0.12]);
      }
    },
  },
  knight: {
    still: [-1.7, -0.9],
    ownEyes: true,
    carve({ group, head, arms, stone, dark, pale }) {
      // A helmet with a slit to see through, and a plume.
      part(head, rod, stone, [0, 0.02, 0], [0.35, 0.44, 0.35]);
      part(head, ball, stone, [0, 0.23, 0], [0.35, 0.2, 0.35]);
      part(head, cube, dark, [0, 0.07, 0.33], [0.42, 0.07, 0.08]);
      for (const x of [-0.1, 0, 0.1]) part(head, cube, dark, [x, -0.1, 0.34], [0.03, 0.12, 0.04]);
      for (const [y, z] of [[0.46, 0.08], [0.5, -0.06], [0.44, -0.2], [0.32, -0.32]]) part(head, ball, pale, [0, y!, z!], [0.07, 0.12, 0.11]);
      part(group, cube, pale, [0, 1.14, 0.23], [0.08, 0.36, 0.05]);
      part(group, cube, pale, [0, 1.2, 0.23], [0.28, 0.08, 0.05]);
      for (const arm of arms) part(arm, ball, dark, [0, 0.03, 0], [0.2, 0.15, 0.2]);
      const sword = pivot(arms[0]!, 0, -0.58, 0.06);
      part(sword, cube, dark, [0, 0, 0.12], [0.26, 0.07, 0.05]);
      part(sword, cube, pale, [0, 0, 0.55], [0.08, 0.03, 0.82]);
      part(arms[1]!, cube, dark, [0.14, -0.38, 0], [0.05, 0.6, 0.5]);
      part(arms[1]!, cube, pale, [0.17, -0.38, 0], [0.03, 0.44, 0.1]);
    },
  },
  dinosaur: {
    still: [-1.1, -1.1],
    ownEyes: true,
    carve(f) {
      const { group, head, arms, stone, dark, pale } = f;
      // A long snout full of teeth, little arms, and spikes all the way down to the tail.
      part(head, ball, stone, [0, -0.02, 0.32], [0.23, 0.15, 0.34]);
      part(head, ball, dark, [0, -0.16, 0.26], [0.19, 0.08, 0.3]);
      for (const side of [-1, 1]) {
        for (const z of [0.34, 0.46, 0.56]) part(head, spike, pale, [side * (0.24 - z * 0.2), -0.13, z], [0.03, 0.09, 0.03], [Math.PI, 0, 0]);
        part(head, ball, pale, [side * 0.18, 0.2, 0.17], [0.09, 0.1, 0.09]);
        part(head, ball, dark, [side * 0.19, 0.21, 0.24], [0.045, 0.06, 0.04]);
      }
      for (const [y, z] of [[2.1, -0.05], [1.92, -0.26], [1.45, -0.2], [1.22, -0.28], [0.98, -0.28]]) {
        part(group, spike, dark, [0, y!, z!], [0.09, 0.24, 0.12], [-0.9, 0, 0]);
      }
      tail(f, [0.24, 0.2, 0.16, 0.12, 0.08], -0.07);
      for (const arm of arms) arm.scale.setScalar(0.62);
    },
  },
  mummy: {
    still: [-1.5, -1.35],
    ownEyes: true,
    carve({ group, head, arms, legs, dark, pale }) {
      // Wrapped up tight, with one eye peeping out and an end trailing loose.
      for (const [y, size, tilt] of [[-0.2, 0.25, 0.1], [-0.09, 0.31, -0.12], [0.15, 0.3, 0.14], [0.25, 0.22, -0.1]]) {
        part(head, rod, pale, [0, y!, 0], [size! + 0.02, 0.07, size! + 0.02], [0, 0, tilt!]);
      }
      part(head, ball, dark, [0.11, 0.03, 0.28], [0.075, 0.075, 0.04]);
      part(head, ball, pale, [0.11, 0.03, 0.315], [0.03, 0.03, 0.02]);
      [0.78, 0.92, 1.06, 1.2, 1.33].forEach((y, i) => {
        const wide = Math.sqrt(1 - ((y - 1.06) / 0.44) ** 2) * 0.35 + 0.01;
        part(group, rod, pale, [0, y, 0], [wide, 0.07, wide * 0.73], [0, 0, i % 2 ? 0.13 : -0.13]);
      });
      for (const arm of arms) for (const y of [-0.12, -0.28, -0.44]) part(arm, rod, pale, [0, y, 0], [0.115, 0.06, 0.115], [0, 0, 0.15]);
      for (const leg of legs) for (const y of [-0.15, -0.33, -0.51]) part(leg, rod, pale, [0, y, 0], [0.13, 0.06, 0.13], [0, 0, -0.15]);
      part(group, cube, pale, [0.12, 0.72, -0.3], [0.09, 0.6, 0.03], [0.22, 0, 0.1]);
      part(arms[1]!, cube, pale, [0, -0.62, -0.16], [0.07, 0.03, 0.34], [0.3, 0, 0]);
    },
  },
  lobster: {
    still: [-2.5, -2.3],
    ownEyes: true,
    carve(f) {
      const { group, head, arms, dark, pale } = f;
      // Big claws, eyes on stalks, long feelers, little side legs and a fan of a tail.
      for (const side of [-1, 1]) {
        part(head, rod, dark, [side * 0.14, 0.34, 0.12], [0.03, 0.2, 0.03]);
        part(head, ball, pale, [side * 0.14, 0.46, 0.12], [0.08, 0.08, 0.08]);
        part(head, ball, dark, [side * 0.14, 0.47, 0.18], [0.04, 0.05, 0.03]);
        part(head, rod, dark, [side * 0.24, 0.42, 0.38], [0.016, 0.8, 0.016], [0.8, 0, -side * 0.35]);
        for (const y of [0.88, 1, 1.12]) part(group, rod, dark, [side * 0.4, y, 0.05], [0.025, 0.26, 0.025], [0, 0, side * 1.1]);
      }
      for (const arm of arms) {
        part(arm, ball, f.stone, [0, -0.68, 0], [0.19, 0.2, 0.11]);
        part(arm, spike, f.stone, [-0.1, -0.94, 0], [0.09, 0.34, 0.08], [Math.PI, 0, 0.15]);
        part(arm, spike, dark, [0.1, -0.9, 0], [0.065, 0.26, 0.07], [Math.PI, 0, -0.2]);
      }
      const back = tail(f, [0.27, 0.25, 0.22, 0.19], -0.11);
      for (const x of [-1, 0, 1]) part(back, ball, x ? dark : f.stone, [x * 0.16, -0.46, -0.66], [0.11, 0.04, 0.2], [0, x * -0.5, 0]);
    },
  },
};

/** A guard in a uniform and cap, holding a flashlight. */
export const createGuard = (color: string) => createPerson(color, null);
/** A statue in carved stone tinted with its player's color, on a little plinth of its own. */
export const createStatue = (color: string, look: Look) => createPerson(color, CARVINGS[look]);

/** A person: a statue with this carving, or without one, the guard. */
function createPerson(color: string, carving: Carving | null): PersonModel {
  const group = new THREE.Group();
  const guard = carving === null;
  const tint = new THREE.Color(color).lerp(new THREE.Color(STONE), 0.4);
  const stone = paint(tint);
  const dark = paint(tint.clone().multiplyScalar(0.55));
  const shirt = guard ? paint(0x2c4a7a) : stone;
  const trousers = guard ? paint(0x1d2a40) : stone;
  const skin = guard ? paint(0xe0b48c) : stone;
  const eyes = guard ? paint(0x14202b) : dark;

  part(group, ball, shirt, [0, 1.06, 0], [0.34, 0.42, 0.24]);
  part(group, ball, trousers, [0, 0.76, 0], [0.29, 0.18, 0.23]);
  part(group, rod, skin, [0, 1.46, 0], [0.1, 0.16, 0.1]);
  const head = pivot(group, 0, 1.76, 0);
  part(head, ball, skin, [0, 0, 0], [0.31, 0.33, 0.3]);
  if (!carving?.ownEyes) for (const side of [-1, 1]) part(head, ball, eyes, [side * 0.11, 0.03, 0.28], [0.045, 0.065, 0.03]);

  const legs = [-1, 1].map((side) => {
    const leg = pivot(group, side * 0.15, 0.74, 0);
    part(leg, rod, trousers, [0, -0.32, 0], [0.115, 0.6, 0.115]);
    part(leg, ball, guard ? eyes : stone, [0, -0.66, 0.06], [0.13, 0.09, 0.22]);
    return leg;
  });
  const arms = [-1, 1].map((side) => {
    const arm = pivot(group, side * 0.36, 1.32, 0);
    part(arm, ball, shirt, [0, -0.04, 0], [0.14, 0.15, 0.14]);
    part(arm, rod, shirt, [0, -0.2, 0], [0.1, 0.36, 0.1]);
    part(arm, rod, skin, [0, -0.45, 0], [0.075, 0.2, 0.075]);
    part(arm, ball, skin, [0, -0.57, 0], [0.1, 0.11, 0.1]);
    return arm;
  });
  if (carving) {
    // The statue's own little plinth, so it looks carved even off its pedestal.
    part(group, cube, dark, [0, 0.04, 0], [0.75, 0.08, 0.75]);
    carving.carve({ group, head, arms, legs, stone, dark, pale: paint(tint.clone().lerp(new THREE.Color(0xffffff), 0.45)) });
  } else {
    // A cap with a peak, a badge, and the flashlight held out in the right hand.
    part(head, ball, trousers, [0, 0.14, -0.02], [0.33, 0.2, 0.32]);
    part(head, rod, trousers, [0, 0.13, 0.25], [0.2, 0.03, 0.14]);
    part(group, cube, paint(0xffd23d), [0.14, 1.22, 0.22], [0.08, 0.1, 0.04]);
    const torch = pivot(arms[0]!, 0, -0.6, 0.1);
    part(torch, rod, paint(0x30343a), [0, 0, 0.1], [0.07, 0.34, 0.07], [Math.PI / 2, 0, 0]);
    part(torch, rod, new THREE.MeshBasicMaterial({ color: 0xfff4c2 }), [0, 0, 0.28], [0.1, 0.06, 0.1], [Math.PI / 2, 0, 0]);
  }

  return {
    group,
    pose({ stride, pace }) {
      const swing = Math.sin(stride * 1.9) * pace * 0.9;
      legs.forEach((leg, i) => { leg.rotation.x = (i ? 1 : -1) * swing; });
      arms.forEach((arm, i) => {
        const side = i ? 1 : -1;
        // The guard holds the flashlight out in front; a still statue strikes its look's pose.
        if (guard && i === 0) {
          arm.rotation.set(-1.35, 0, 0);
          return;
        }
        arm.rotation.x = -side * swing + (carving ? (1 - pace) * carving.still[i]! : 0);
        arm.rotation.z = side * (0.12 + (guard ? 0 : (1 - pace) * 0.25));
      });
    },
  };
}

/** The treasure: a big glowing gem in a gold setting. */
export function createTreasure(): THREE.Group {
  const group = new THREE.Group();
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshLambertMaterial({ color: 0x7ff0ff, emissive: 0x1d8fb0 }),
  );
  gem.scale.set(1, 1.35, 1);
  gem.position.y = 0.55;
  gem.castShadow = true;
  const gold = new THREE.MeshLambertMaterial({ color: 0xffc933, emissive: 0x5a3c00 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.07, 8, 20).rotateX(Math.PI / 2), gold);
  ring.position.y = 0.5;
  group.add(gem, ring);
  return group;
}

/** A name that floats over someone's head and stays the same size on screen. */
export function createLabel(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d')!;
  const font = '800 44px "Nunito Variable", sans-serif';
  g.font = font;
  canvas.width = Math.ceil(g.measureText(text).width) + 36;
  canvas.height = 64;
  g.font = font;
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 12;
  g.strokeStyle = '#04182a';
  g.strokeText(text, 18, 34);
  g.fillStyle = color;
  g.fillText(text, 18, 34);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, fog: false }));
  label.scale.set((0.045 * canvas.width) / canvas.height, 0.045, 1);
  return label;
}
