import * as THREE from 'three';
import { VEHICLES } from './shared.ts';

/**
 * The wacky vehicles, built from three.js shapes. Every one faces +z, is painted in the player's
 * colour, and fits the same footprint (about 2.8 wide and 4.4 long), so they only differ in looks:
 * the server uses `KART_RADIUS` for everyone.
 */

export interface Wheel {
  /** Turns left and right (front wheels only). */
  pivot: THREE.Group;
  /** Spins as the vehicle rolls. */
  tyre: THREE.Mesh;
  radius: number;
  steers: boolean;
}

type Rot = [number, number, number];
type Pos = [number, number, number];

interface Kit {
  body: THREE.Group;
  paint: THREE.Material;
  /** A plain material in any colour. */
  mat(color: number, shine?: number): THREE.Material;
  /** Adds a shape at a spot and returns it. */
  add(geometry: THREE.BufferGeometry, material: THREE.Material, at: Pos, rot?: Rot): THREE.Mesh;
}

/** Each builds the vehicle's body and returns where its wheels go as [x, z, radius]. */
type Build = (k: Kit) => [number, number, number][];

const FOUR: [number, number, number][] = [[-1.35, 1.2, 0.55], [1.35, 1.2, 0.55], [-1.35, -1.2, 0.55], [1.35, -1.2, 0.55]];
const SMALL: [number, number, number][] = [[-1.2, 1.3, 0.42], [1.2, 1.3, 0.42], [-1.2, -1.3, 0.42], [1.2, -1.3, 0.42]];

const along = (g: THREE.BufferGeometry) => g.rotateX(Math.PI / 2);

const builders: Record<(typeof VEHICLES)[number], Build> = {
  bathtub(k) {
    k.add(new THREE.BoxGeometry(2.6, 1.1, 4), k.paint, [0, 1.15, 0]);
    k.add(new THREE.BoxGeometry(2.1, 0.2, 3.5), k.mat(0x9be3ff), [0, 1.72, 0]);
    k.add(new THREE.BoxGeometry(2.7, 0.2, 4.1), k.mat(0xffffff, 40), [0, 1.74, 0]).scale.set(1, 0.4, 1);
    k.add(new THREE.CylinderGeometry(0.12, 0.12, 1.4, 8), k.mat(0xcfd8dc, 80), [0, 2.4, -1.7]);
    k.add(new THREE.CylinderGeometry(0.12, 0.12, 0.9, 8).rotateX(Math.PI / 2), k.mat(0xcfd8dc, 80), [0, 3.05, -1.35]);
    k.add(new THREE.SphereGeometry(0.28, 8, 6), k.mat(0xffffff), [-0.6, 2.0, 0.4]);
    k.add(new THREE.SphereGeometry(0.2, 8, 6), k.mat(0xffffff), [0.5, 2.0, 0.9]);
    return FOUR;
  },
  'hot dog'(k) {
    k.add(along(new THREE.CapsuleGeometry(0.95, 2.9, 6, 12)), k.mat(0xe8b25e), [0, 1.15, 0]);
    k.add(along(new THREE.CapsuleGeometry(0.7, 3.3, 6, 12)), k.paint, [0, 1.85, 0]);
    const mustard = k.mat(0xffeb3b);
    for (let i = 0; i < 6; i++) k.add(new THREE.SphereGeometry(0.22, 8, 6), mustard, [i % 2 ? 0.25 : -0.25, 2.55, -1.6 + i * 0.64]);
    return FOUR;
  },
  'giant shoe'(k) {
    const white = k.mat(0xffffff);
    k.add(new THREE.BoxGeometry(2.4, 0.5, 4.3), white, [0, 0.85, 0]);
    k.add(new THREE.BoxGeometry(2.3, 1.5, 2.2), k.paint, [0, 1.85, -0.9]);
    k.add(new THREE.SphereGeometry(1.15, 14, 10), k.paint, [0, 1.5, 1.0]).scale.set(1, 0.85, 1.4);
    k.add(new THREE.BoxGeometry(1.6, 0.15, 1.3), k.mat(0x263238), [0, 2.62, -1.0]);
    k.add(new THREE.BoxGeometry(1.5, 1.3, 0.3), white, [0, 2.7, 0.2], [0.5, 0, 0]);
    for (let i = 0; i < 3; i++) k.add(new THREE.BoxGeometry(1.7, 0.1, 0.18), white, [0, 2.35 - i * 0.1, 0.5 + i * 0.5], [0.4, 0, 0]);
    k.add(new THREE.BoxGeometry(2.4, 0.9, 0.2), white, [0, 1.35, -2.0]);
    return FOUR;
  },
  toaster(k) {
    k.add(new THREE.BoxGeometry(2.7, 1.9, 3.3), k.paint, [0, 1.65, 0]);
    const dark = k.mat(0x263238);
    const bread = k.mat(0xe8b25e);
    for (const x of [-0.65, 0.65]) {
      k.add(new THREE.BoxGeometry(0.7, 0.1, 2.3), dark, [x, 2.63, 0]);
      k.add(new THREE.BoxGeometry(0.55, 0.9, 1.9), bread, [x, 3.0, 0]);
    }
    k.add(new THREE.BoxGeometry(0.3, 0.3, 0.7), k.mat(0xeceff1, 80), [1.45, 2.3, 0.3]);
    k.add(new THREE.BoxGeometry(2.4, 0.2, 0.1), k.mat(0xeceff1, 80), [0, 1.0, 1.68]);
    return FOUR;
  },
  'shopping cart'(k) {
    const metal = k.mat(0xcfd8dc, 80);
    k.add(new THREE.BoxGeometry(2.4, 0.2, 3.4), metal, [0, 1.1, 0.1]);
    k.add(new THREE.BoxGeometry(2.4, 1.5, 0.2), k.paint, [0, 1.85, -1.6]);
    k.add(new THREE.BoxGeometry(0.2, 1.5, 3.4), k.paint, [-1.2, 1.85, 0.1]);
    k.add(new THREE.BoxGeometry(0.2, 1.5, 3.4), k.paint, [1.2, 1.85, 0.1]);
    k.add(new THREE.BoxGeometry(2.4, 0.9, 0.2), k.paint, [0, 1.55, 1.8]);
    k.add(new THREE.CylinderGeometry(0.1, 0.1, 2.6, 8).rotateZ(Math.PI / 2), metal, [0, 3.0, -2.0]);
    for (const x of [-1.2, 1.2]) k.add(new THREE.CylinderGeometry(0.1, 0.1, 1.2, 8), metal, [x, 2.45, -1.9], [0.35, 0, 0]);
    k.add(new THREE.SphereGeometry(0.5, 10, 8), k.mat(0xe53935), [-0.5, 1.7, 0.3]);
    k.add(new THREE.SphereGeometry(0.45, 10, 8), k.mat(0x7cb342), [0.5, 1.65, -0.6]);
    k.add(new THREE.SphereGeometry(0.4, 10, 8), k.mat(0xffb300), [0.4, 1.6, 0.9]);
    return SMALL;
  },
  'rubber duck'(k) {
    const orange = k.mat(0xff9800);
    k.add(new THREE.SphereGeometry(1.5, 16, 12), k.paint, [0, 1.6, -0.1]).scale.set(1, 0.85, 1.35);
    k.add(new THREE.SphereGeometry(0.85, 14, 10), k.paint, [0, 3.0, 1.1]);
    k.add(new THREE.BoxGeometry(0.9, 0.25, 0.8), orange, [0, 2.9, 1.9]);
    for (const x of [-0.35, 0.35]) k.add(new THREE.SphereGeometry(0.12, 8, 6), k.mat(0x111111), [x, 3.25, 1.75]);
    k.add(new THREE.ConeGeometry(0.5, 1.2, 8).rotateX(-Math.PI / 2 - 0.5), k.paint, [0, 2.4, -2.0]);
    for (const x of [-1.5, 1.5]) k.add(new THREE.SphereGeometry(0.7, 10, 8), k.paint, [x * 0.92, 1.8, -0.2]).scale.set(0.4, 0.8, 1.2);
    return FOUR;
  },
  armchair(k) {
    k.add(new THREE.BoxGeometry(2.4, 0.9, 2.5), k.paint, [0, 1.15, 0.2]);
    k.add(new THREE.BoxGeometry(2.6, 2.3, 0.7), k.paint, [0, 2.3, -1.4]);
    for (const x of [-1.2, 1.2]) k.add(new THREE.BoxGeometry(0.5, 1.4, 2.6), k.paint, [x, 1.75, 0.2]);
    k.add(new THREE.BoxGeometry(1.8, 0.35, 1.9), k.mat(0xfff3c4), [0, 1.75, 0.35]);
    for (const x of [-0.7, 0.7]) k.add(new THREE.SphereGeometry(0.25, 8, 6), k.mat(0xfff3c4), [x, 3.5, -1.4]);
    return SMALL;
  },
  teacup(k) {
    k.add(new THREE.CylinderGeometry(1.7, 1.2, 0.25, 20), k.mat(0xffffff, 60), [0, 0.95, 0]);
    const cup = k.add(new THREE.CylinderGeometry(1.4, 0.9, 1.9, 20, 1, true), k.paint, [0, 2.0, 0]);
    (cup.material as THREE.Material).side = THREE.DoubleSide;
    k.add(new THREE.CylinderGeometry(0.9, 0.9, 0.2, 20), k.paint, [0, 1.1, 0]);
    k.add(new THREE.CylinderGeometry(1.3, 1.3, 0.1, 20), k.mat(0x8d5524), [0, 2.75, 0]);
    k.add(new THREE.TorusGeometry(0.55, 0.15, 8, 14), k.paint, [0, 2.0, -1.6]);
    k.add(new THREE.TorusGeometry(1.4, 0.1, 6, 20).rotateX(Math.PI / 2), k.mat(0xffd54f, 60), [0, 2.95, 0]);
    return FOUR;
  },
  'bumper car'(k) {
    k.add(new THREE.SphereGeometry(1.5, 18, 12), k.paint, [0, 1.5, 0]).scale.set(1, 0.7, 1.35);
    k.add(new THREE.TorusGeometry(1.5, 0.3, 8, 20).rotateX(Math.PI / 2), k.mat(0x263238), [0, 1.2, 0]).scale.set(1, 1, 1.35);
    k.add(new THREE.CylinderGeometry(0.09, 0.09, 3.2, 6), k.mat(0xcfd8dc, 80), [0, 3.1, -1.3]);
    k.add(new THREE.SphereGeometry(0.28, 8, 6), k.mat(0xfff176), [0, 4.7, -1.3]);
    k.add(new THREE.CylinderGeometry(0.5, 0.5, 0.1, 12), k.mat(0x263238), [0, 2.4, 0.7], [0.9, 0, 0]);
    k.add(new THREE.SphereGeometry(0.4, 10, 8), k.mat(0xffffff), [0, 2.35, -0.3]);
    return FOUR;
  },
  rocket(k) {
    k.add(along(new THREE.CylinderGeometry(0.95, 0.95, 3.4, 16)), k.paint, [0, 1.7, 0]);
    k.add(along(new THREE.ConeGeometry(0.95, 1.6, 16)), k.mat(0xffffff), [0, 1.7, 2.5]);
    const fin = k.mat(0xe53935);
    k.add(new THREE.BoxGeometry(0.15, 1.5, 1.3), fin, [0, 2.9, -1.4]);
    for (const x of [-1, 1]) k.add(new THREE.BoxGeometry(1.3, 0.15, 1.3), fin, [x * 1.1, 1.4, -1.4]);
    k.add(new THREE.SphereGeometry(0.5, 10, 8), k.mat(0x81d4fa, 90), [0, 2.4, 0.6]);
    k.add(along(new THREE.CylinderGeometry(0.55, 0.75, 0.6, 12)), k.mat(0x37474f), [0, 1.7, -1.9]);
    return FOUR;
  },
};

export interface Vehicle {
  body: THREE.Group;
  wheels: Wheel[];
}

/** Builds vehicle number `index` in `color`. */
export function createVehicle(index: number, color: string, tyreMaterial: THREE.Material): Vehicle {
  const body = new THREE.Group();
  const paint = new THREE.MeshPhongMaterial({ color, shininess: 50, specular: 0x444444 });
  const kit: Kit = {
    body,
    paint,
    mat: (c, shine = 10) => new THREE.MeshPhongMaterial({ color: c, shininess: shine, specular: 0x333333 }),
    add(geometry, material, at, rot) {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(...at);
      if (rot) mesh.rotation.set(...rot);
      body.add(mesh);
      return mesh;
    },
  };
  const name = VEHICLES[((index % VEHICLES.length) + VEHICLES.length) % VEHICLES.length]!;
  const wheels: Wheel[] = [];
  for (const [x, z, radius] of builders[name](kit)) {
    const pivot = new THREE.Group();
    pivot.position.set(x, radius, z);
    const tyre = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.5, 12).rotateZ(Math.PI / 2), tyreMaterial);
    // A pale hub so you can see the spin.
    const hub = new THREE.Mesh(new THREE.BoxGeometry(0.52, radius * 0.5, radius * 0.5), new THREE.MeshBasicMaterial({ color: 0xb0bec5 }));
    tyre.add(hub);
    pivot.add(tyre);
    body.add(pivot);
    wheels.push({ pivot, tyre, radius, steers: z > 0 });
  }
  return { body, wheels };
}
