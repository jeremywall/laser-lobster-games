import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { dimmable } from './dark.ts';
import { isWood, WALL_THICK } from './house.ts';
import type { Block, Furniture, FurnitureKind, Mansion, RoomId, Spot } from './house.ts';
import { createCandles, createMoonlight, WINDOW_WIDE, windowsOf } from './lights.ts';
import type { Flame } from './lights.ts';
import { DOOR_REACH } from './tuning.ts';
import { FAR_WALL } from './view.ts';

/** Draws the house: its floors, walls, furniture and front doors, and the garden round it at night. */

const WALL_HEIGHT = 0.95;
const FLOORS: Record<RoomId, readonly [number, number]> = {
  library: [0x5a3b2e, 0x523529],
  dining: [0x63303f, 0x5a2a38],
  bathroom: [0x3f7480, 0x376873],
  music: [0x4c3a72, 0x453468],
  hall: [0x6a6480, 0x4b4662],
  bedroom: [0x34508a, 0x2e487e],
  greenhouse: [0x3b6646, 0x345b3e],
  kitchen: [0x7a6a52, 0x5f5342],
  playroom: [0x7d4f30, 0x70462a],
  ballroom: [0x8a6238, 0x7d5730],
  parlor: [0x5f3355, 0x552c4c],
  games: [0x2f5f55, 0x29554c],
  armory: [0x5c4a44, 0x52413c],
  observatory: [0x313a74, 0x2b3367],
};

type Vec = readonly [number, number, number];

/** Collects still shapes and draws them all at once, which is much quicker than one by one. */
export class Heap {
  private readonly parts: THREE.BufferGeometry[] = [];

  add(shape: THREE.BufferGeometry, color: THREE.ColorRepresentation, at: Vec, size: Vec = [1, 1, 1], turn: Vec = [0, 0, 0]) {
    const placed = shape.clone().applyMatrix4(new THREE.Matrix4().compose(
      new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...size),
    ));
    const { r, g, b } = new THREE.Color(color);
    const { count } = placed.getAttribute('position');
    placed.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: count }, () => [r, g, b]).flat()), 3));
    this.parts.push(placed);
  }
  /** A box standing on `y`. */
  box(b: Block, y: number, tall: number, color: THREE.ColorRepresentation) {
    this.add(cube, color, [(b.x0 + b.x1) / 2, y + tall / 2, (b.z0 + b.z1) / 2], [b.x1 - b.x0, tall, b.z1 - b.z0]);
  }
  shape(): THREE.BufferGeometry {
    const shape = mergeGeometries(this.parts);
    for (const part of this.parts) part.dispose();
    return shape;
  }
  build(material: THREE.Material): THREE.Mesh {
    return new THREE.Mesh(this.shape(), material);
  }
}

export const cube = new THREE.BoxGeometry(1, 1, 1);
export const ball = new THREE.SphereGeometry(1, 14, 10);
export const drum = new THREE.CylinderGeometry(1, 1, 1, 16);
export const cone = new THREE.ConeGeometry(1, 1, 10);

const inset = (b: Block, by: number): Block => ({ x0: b.x0 + by, x1: b.x1 - by, z0: b.z0 + by, z1: b.z1 - by });
export const around = (x: number, z: number, wide: number, deep = wide): Block => ({ x0: x - wide / 2, x1: x + wide / 2, z0: z - deep / 2, z1: z + deep / 2 });

export const WOOD = 0x8a5a35;
export const DARK_WOOD = 0x5b3820;
export const BOOKS = [0xc94f4f, 0x4f8fc9, 0xd9b44a, 0x5fa868, 0x9a6cc9, 0xd98a4a];

/** How each piece of furniture is drawn inside its box. */
const FURNISH: Record<FurnitureKind, (heap: Heap, b: Furniture, x: number, z: number, light: (x: number, y: number, z: number) => void) => void> = {
  bookcase(heap, b) {
    heap.box(b, 0, 0.95, DARK_WOOD);
    const long = b.x1 - b.x0 > b.z1 - b.z0;
    const from = long ? b.x0 : b.z0;
    const length = long ? b.x1 - b.x0 : b.z1 - b.z0;
    const count = Math.floor(length / 0.2);
    for (let i = 0; i < count; i++) {
      const along = from + ((i + 0.5) * length) / count;
      const [x, z] = long ? [along, (b.z0 + b.z1) / 2] : [(b.x0 + b.x1) / 2, along];
      heap.box(long ? around(x, z, 0.15, 0.42) : around(x, z, 0.42, 0.15), 0.95, 0.22 + ((i * 7) % 5) * 0.03, BOOKS[(i * 5) % BOOKS.length]!);
    }
  },
  diningTable(heap, b, x, z, light) {
    heap.box(inset(b, 0.3), 0, 0.6, DARK_WOOD);
    heap.box(b, 0.6, 0.12, WOOD);
    heap.box(around(x, z, 2.9, 0.42), 0.72, 0.02, 0xd8cfe8);
    for (const side of [-1, 0, 1]) {
      heap.add(drum, 0xf6f0ff, [x + side * 0.95, 0.75, z + 0.32], [0.18, 0.03, 0.18]);
      heap.add(drum, 0xf6f0ff, [x + side * 0.95, 0.75, z - 0.32], [0.18, 0.03, 0.18]);
    }
    for (const side of [-0.45, 0.45]) {
      heap.add(drum, 0xe8c34a, [x + side, 0.86, z], [0.05, 0.28, 0.05]);
      light(x + side, 1, z);
    }
  },
  bathtub(heap, b) {
    heap.box(b, 0, 0.62, 0xf2f6fa);
    heap.box(inset(b, 0.14), 0.62, 0.02, 0x7fd0ee);
    for (const [dx, dz, r] of [[0.5, 0.4, 0.2], [0.8, 0.65, 0.26], [1.15, 0.45, 0.18], [1.7, 0.6, 0.22]] as const) {
      heap.add(ball, 0xffffff, [b.x0 + dx, 0.68, b.z0 + dz], [r, r * 0.7, r]);
    }
  },
  plant(heap, _b, x, z) {
    heap.add(drum, 0xb5623d, [x, 0.25, z], [0.3, 0.5, 0.3]);
    for (let i = 0; i < 5; i++) heap.add(ball, i % 2 ? 0x4f9a55 : 0x5fb065, [x + Math.cos(i * 1.26) * 0.18, 0.75 + (i % 3) * 0.12, z + Math.sin(i * 1.26) * 0.18], [0.24, 0.28, 0.24]);
  },
  piano(heap, b, x) {
    heap.box(inset(b, 0.35), 0, 0.55, 0x15131f);
    heap.box(b, 0.55, 0.3, 0x211d30);
    heap.box({ ...b, z0: b.z1 - 0.34 }, 0.85, 0.03, 0xf6f0ff);
    for (let i = 0; i < 8; i++) heap.box(around(b.x0 + 0.2 + i * 0.2, b.z1 - 0.22, 0.08, 0.2), 0.88, 0.02, 0x15131f);
    heap.add(cube, 0x2c2740, [x - 0.05, 1.05, b.z0 + 0.5], [1.6, 0.06, 1], [-0.35, 0, 0]);
  },
  bed(heap, b, x) {
    heap.box(b, 0, 0.4, WOOD);
    heap.box({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z0 + 0.14 }, 0.4, 0.5, DARK_WOOD);
    heap.box(inset(b, 0.08), 0.4, 0.14, 0xf0ecff);
    heap.box({ x0: b.x0 + 0.04, x1: b.x1 - 0.04, z0: b.z0 + 0.85, z1: b.z1 - 0.04 }, 0.42, 0.2, 0x7a5fd0);
    for (const side of [-0.42, 0.42]) heap.add(ball, 0xffffff, [x + side, 0.6, b.z0 + 0.48], [0.34, 0.12, 0.22]);
  },
  clock(heap, b, x, z) {
    heap.box(b, 0, 1.5, 0x6e4526);
    heap.box(around(x, z, 0.98, 0.64), 1.5, 0.12, DARK_WOOD);
    heap.add(drum, 0xfff4d6, [x, 1.15, b.z1 + 0.01], [0.3, 0.04, 0.3], [Math.PI / 2, 0, 0]);
    heap.box(around(x, b.z1 + 0.04, 0.04, 0.02), 1.15, 0.24, 0x2a1a10);
    heap.add(cube, 0x2a1a10, [x + 0.07, 1.15, b.z1 + 0.04], [0.16, 0.04, 0.02]);
    heap.add(drum, 0xe8c34a, [x, 0.4, b.z1 + 0.01], [0.13, 0.04, 0.13], [Math.PI / 2, 0, 0]);
    // Its face on top too, for looking down on.
    heap.add(drum, 0xfff4d6, [x, 1.63, z], [0.26, 0.04, 0.26]);
  },
  planter(heap, b, x, z) {
    heap.box(b, 0, 0.45, 0x9a6a42);
    heap.box(inset(b, 0.1), 0.45, 0.02, 0x3c2a1c);
    const long = b.x1 - b.x0 > b.z1 - b.z0;
    for (let i = 0; i < 5; i++) {
      const [along, side] = [(i - 2) * 0.45, i % 2 ? 0.2 : -0.2];
      const [px, pz] = long ? [x + along, z + side] : [x + side, z + along];
      heap.add(ball, 0x58a860, [px, 0.62, pz], [0.2, 0.22, 0.2]);
      heap.add(ball, [0xff8fb8, 0xffe066, 0xb79bff][i % 3]!, [px, 0.86, pz], [0.12, 0.1, 0.12]);
    }
  },
  island(heap, b, x, z) {
    heap.box(inset(b, 0.08), 0, 0.7, 0x4f7a8c);
    heap.box(b, 0.7, 0.1, 0xe6dccb);
    heap.add(drum, 0x8d97a8, [x - 0.8, 0.95, z], [0.27, 0.3, 0.27]);
    heap.add(ball, 0xe0603c, [x + 0.5, 0.92, z + 0.1], [0.17, 0.16, 0.17]);
    heap.add(ball, 0x8fc04a, [x + 0.85, 0.92, z - 0.1], [0.16, 0.16, 0.16]);
  },
  counter(heap, b, _x, z) {
    heap.box(b, 0, 0.7, 0x4f7a8c);
    heap.box(b, 0.7, 0.08, 0xe6dccb);
    for (const dx of [0.4, 0.85]) heap.add(drum, 0x22262e, [b.x0 + dx, 0.79, z], [0.17, 0.03, 0.17]);
  },
  toyShelf(heap, b, x) {
    heap.box(b, 0, 0.6, 0x4a78c4);
    [0xff6b6b, 0xffd23d, 0x6bd08a, 0xc58bff].forEach((color, i) => {
      heap.add(i % 2 ? ball : cube, color, [x, 0.8, b.z0 + 0.5 + i * 0.83], i % 2 ? [0.21, 0.21, 0.21] : [0.36, 0.36, 0.36]);
    });
  },
  trainTable(heap, b, x, z) {
    heap.box(inset(b, 0.06), 0, 0.42, WOOD);
    heap.box(b, 0.42, 0.06, 0x6bb070);
    [0xe05050, 0x4f8fe0, 0xffd23d].forEach((color, i) => heap.box(around(x - 0.62 + i * 0.6, z, 0.5, 0.28), 0.5, 0.26, color));
    heap.add(drum, 0x222222, [x - 0.76, 0.86, z], [0.07, 0.22, 0.07]);
  },
  sofa(heap, b, x, z) {
    const plush = 0xa8466a;
    heap.box(b, 0, 0.42, plush);
    heap.box({ ...b, z0: b.z1 - 0.24 }, 0.42, 0.42, 0x933a5b);
    for (const [x0, x1] of [[b.x0, b.x0 + 0.24], [b.x1 - 0.24, b.x1]] as const) heap.box({ ...b, x0, x1 }, 0.42, 0.22, 0x933a5b);
    heap.box({ x0: b.x0 + 0.28, x1: x - 0.03, z0: b.z0 + 0.04, z1: b.z1 - 0.26 }, 0.42, 0.1, 0xc05d82);
    heap.box({ x0: x + 0.03, x1: b.x1 - 0.28, z0: b.z0 + 0.04, z1: b.z1 - 0.26 }, 0.42, 0.1, 0xc05d82);
    heap.add(ball, 0xffd23d, [b.x0 + 0.5, 0.66, z], [0.17, 0.17, 0.12]);
  },
  poolTable(heap, b, x, z) {
    heap.box(inset(b, 0.12), 0, 0.5, DARK_WOOD);
    heap.box(b, 0.5, 0.16, WOOD);
    heap.box(inset(b, 0.1), 0.66, 0.02, 0x2f9a63);
    for (const cx of [b.x0 + 0.1, x, b.x1 - 0.1]) for (const cz of [b.z0 + 0.1, b.z1 - 0.1]) heap.add(drum, 0x15131f, [cx, 0.68, cz], [0.08, 0.03, 0.08]);
    [0xffffff, 0xe0453f, 0xffd23d, 0x4f8fe0, 0xff9a3d].forEach((color, i) =>
      heap.add(ball, color, [x - 0.5 + i * 0.26, 0.74, z + (i % 2 ? 0.14 : -0.1)], [0.07, 0.07, 0.07]));
  },
  fountain(heap, b, x, z) {
    const [rx, rz] = [(b.x1 - b.x0) / 2, (b.z1 - b.z0) / 2];
    heap.add(drum, 0x9aa3c8, [x, 0.22, z], [rx, 0.44, rz]);
    heap.add(drum, 0x6fd0f0, [x, 0.45, z], [rx - 0.14, 0.03, rz - 0.14]);
    heap.add(drum, 0x9aa3c8, [x, 0.6, z], [0.14, 0.7, 0.14]);
    heap.add(drum, 0xb4bcdc, [x, 0.95, z], [0.42, 0.09, 0.42]);
    heap.add(drum, 0x9fe4fa, [x, 1, z], [0.35, 0.03, 0.35]);
    heap.add(ball, 0xd9f6ff, [x, 1.12, z], [0.12, 0.2, 0.12]);
  },
  organ(heap, b, x, z) {
    heap.box(b, 0, 0.75, DARK_WOOD);
    heap.box({ ...b, x1: b.x0 + 0.34 }, 0.75, 0.04, 0xf6f0ff);
    for (let i = 0; i < 9; i++) heap.box(around(b.x0 + 0.12, z + (i - 4) * 0.22, 0.2, 0.08), 0.79, 0.02, 0x15131f);
    // Tall pipes in the middle, and shorter ones out to the sides.
    for (let i = 0; i < 9; i++) heap.add(drum, i % 2 ? 0xd9ae45 : 0xf2c95e, [x + 0.22, 0.75 + (1.15 - Math.abs(i - 4) * 0.15) / 2, z + (i - 4) * 0.25], [0.11, 1.15 - Math.abs(i - 4) * 0.15, 0.11]);
  },
  armor(heap, b, x, z) {
    const steel = 0xaab4d4;
    heap.box(b, 0, 0.16, 0x4a4468);
    for (const side of [-0.11, 0.11]) heap.add(drum, 0x8d97b8, [x + side, 0.42, z], [0.09, 0.54, 0.09]);
    heap.add(ball, steel, [x, 0.92, z], [0.26, 0.3, 0.2]);
    for (const side of [-0.3, 0.3]) heap.add(ball, 0x8d97b8, [x + side, 1.02, z], [0.12, 0.13, 0.12]);
    heap.add(ball, steel, [x, 1.36, z], [0.17, 0.2, 0.17]);
    heap.box(around(x, z + 0.15, 0.22, 0.06), 1.35, 0.05, 0x15131f);
    heap.add(cone, 0xe0453f, [x, 1.64, z - 0.02], [0.07, 0.24, 0.12]);
  },
  telescope(heap, _b, x, z) {
    for (const turn of [0, 1, 2]) {
      const a = (turn * Math.PI * 2) / 3;
      heap.add(drum, DARK_WOOD, [x + Math.sin(a) * 0.17, 0.4, z + Math.cos(a) * 0.17], [0.04, 0.86, 0.04], [Math.cos(a) * -0.4, 0, Math.sin(a) * 0.4]);
    }
    heap.add(drum, 0xf2c23e, [x, 1, z - 0.06], [0.14, 1, 0.14], [-0.95, 0, 0]);
    heap.add(drum, 0x4f8fe0, [x, 1.31, z - 0.49], [0.18, 0.14, 0.18], [-0.95, 0, 0]);
  },
  pillar(heap, b, x, z) {
    heap.box(b, 0, 0.18, 0x9a90bd);
    heap.add(drum, 0xb9b0d8, [x, 0.75, z], [0.25, 1.2, 0.25]);
    heap.box(inset(b, 0.04), 1.32, 0.16, 0xcfc7ea);
  },
};

/** Rugs, just for looks. Later ones lie on top of earlier ones. */
function drawRugs(heap: Heap, { rugs }: Mansion) {
  rugs.forEach(({ x, z, wide, deep, color, round }, i) => {
    const high = 0.018 + i * 0.002;
    if (round) heap.add(drum, color, [x, high / 2, z], [wide / 2, high, deep / 2]);
    else heap.box(around(x, z, wide, deep), 0, high, color);
  });
}

/** Two walls each for the far side, seen straight on and from the side: tall at the back and low everywhere else. */
function drawOutside(material: THREE.Material, mansion: Mansion) {
  const [x, z, t] = [mansion.half.x, mansion.half.z, WALL_THICK];
  const OUT = 0x7d6f9c;
  const TOP = 0xa294c4;
  const back: Block = { x0: -x - t, x1: x + t, z0: -z - t, z1: -z };
  const left: Block = { x0: -x - t, x1: -x, z0: -z - t, z1: z + t };
  const build = (tall: boolean, b: Block) => {
    const heap = new Heap();
    const height = tall ? FAR_WALL : WALL_HEIGHT;
    heap.box(b, 0, height, OUT);
    heap.box({ x0: b.x0 - 0.04, x1: b.x1 + 0.04, z0: b.z0 - 0.04, z1: b.z1 + 0.04 }, height, 0.07, TOP);
    if (tall) {
      // Windows with the moon coming in, between the front doors.
      const wide = b.x1 - b.x0 > b.z1 - b.z0;
      for (const along of windowsOf(mansion, !wide)) {
        const frame = wide ? around(along, b.z1, WINDOW_WIDE, 0.1) : around(b.x1, along, 0.1, WINDOW_WIDE);
        const glass = wide ? around(along, b.z1 + 0.03, 1.06, 0.1) : around(b.x1 + 0.03, along, 0.1, 1.06);
        heap.box(frame, 0.75, 1.1, 0x4a3a66);
        heap.box(glass, 0.86, 0.88, 0xbfd8ff);
        heap.box(wide ? around(along, b.z1 + 0.06, 0.07, 0.1) : around(b.x1 + 0.06, along, 0.1, 0.07), 0.86, 0.88, 0x4a3a66);
      }
    }
    return heap.build(material);
  };
  return { backTall: build(true, back), backLow: build(false, back), leftTall: build(true, left), leftLow: build(false, left) };
}

export interface DoorOwner { door: number; color: string; mine: boolean }

export function createWorld(scene: THREE.Scene, mansion: Mansion) {
  const { half, rooms, walls, furniture, doors } = mansion;
  scene.background = new THREE.Color(0x0d1230);
  const material = dimmable(new THREE.MeshLambertMaterial({ vertexColors: true }));

  // --- The house ---

  const heap = new Heap();
  // The garden.
  heap.box(around(0, 0, 200), -0.6, 0.4, 0x141f38);
  heap.box(around(0, 0, half.x * 2 + 2.2, half.z * 2 + 2.2), -0.25, 0.1, 0x1d2c4a);
  for (const room of rooms) {
    const [a, b] = FLOORS[room.id];
    // Tiles are square, and everything else has boards.
    const tiled = !isWood(room.id);
    const across = Math.round((room.x1 - room.x0) / (tiled ? 1.1 : 50));
    const down = Math.round((room.z1 - room.z0) / (tiled ? 1.1 : 0.7));
    const [cols, rows] = [Math.max(1, across), Math.max(1, down)];
    const [w, d] = [(room.x1 - room.x0) / cols, (room.z1 - room.z0) / rows];
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        heap.box({ x0: room.x0 + c * w, x1: room.x0 + (c + 1) * w, z0: room.z0 + r * d, z1: room.z0 + (r + 1) * d }, -0.1, 0.1, (c + r) % 2 ? a : b);
      }
    }
  }
  drawRugs(heap, mansion);
  for (const wall of walls) {
    heap.box(wall, 0, WALL_HEIGHT, 0x85769f);
    heap.box({ x0: wall.x0 - 0.03, x1: wall.x1 + 0.03, z0: wall.z0 - 0.03, z1: wall.z1 + 0.03 }, WALL_HEIGHT, 0.06, 0xb6a8d8);
  }
  for (const [b, out] of [
    [{ x0: -half.x - WALL_THICK, x1: half.x + WALL_THICK, z0: half.z, z1: half.z + WALL_THICK }, 0x7d6f9c],
    [{ x0: half.x, x1: half.x + WALL_THICK, z0: -half.z - WALL_THICK, z1: half.z + WALL_THICK }, 0x7d6f9c],
  ] as const) {
    heap.box(b, 0, WALL_HEIGHT, out);
    heap.box(b, WALL_HEIGHT, 0.07, 0xa294c4);
  }
  const flames: Flame[] = [];
  for (const f of furniture) FURNISH[f.kind](heap, f, (f.x0 + f.x1) / 2, (f.z0 + f.z1) / 2, (x, y, z) => flames.push({ x, y, z, glow: 1.3 }));
  // A candle on the wall each side of every doorway.
  for (const { x, z } of mansion.doorposts) {
    heap.add(drum, 0xc99a28, [x, WALL_HEIGHT + 0.08, z], [0.11, 0.04, 0.11]);
    heap.add(drum, 0xf6f0ff, [x, WALL_HEIGHT + 0.18, z], [0.055, 0.2, 0.055]);
    flames.push({ x, z, y: WALL_HEIGHT + 0.27, glow: 1.15 });
  }
  scene.add(heap.build(material));
  const outside = drawOutside(material, mansion);
  scene.add(...Object.values(outside));

  // --- The front doors ---

  const matShape = new THREE.CircleGeometry(DOOR_REACH, 32).rotateX(-Math.PI / 2);
  const ringShape = new THREE.RingGeometry(DOOR_REACH - 0.12, DOOR_REACH, 40).rotateX(-Math.PI / 2);
  const frames = doors.map((d) => {
    const group = new THREE.Group();
    group.position.set(d.wall.x, 0, d.wall.z);
    group.rotation.y = d.yaw;
    const panel = new THREE.Mesh(cube, new THREE.MeshLambertMaterial({ color: 0x3f3350 }));
    group.add(panel);
    scene.add(group);
    return { group, panel };
  });
  let mine: { ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>; beam: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> } | null = null;

  // --- Moonlight and lamplight ---

  const candles = createCandles(scene, flames);
  const moonBack = createMoonlight(scene, mansion, false);
  const moonLeft = createMoonlight(scene, mansion, true);

  scene.add(new THREE.HemisphereLight(0xcfd4ff, 0x6a5a80, 2.1));
  const moon = new THREE.DirectionalLight(0xdfe6ff, 1.5);
  moon.position.set(6, 14, 7);
  scene.add(moon);

  return {
    /** Paints everyone's front door, once it's known whose is whose. */
    paintDoors(owners: readonly DoorOwner[]) {
      for (const { door, color, mine: isMine } of owners) {
        const { panel } = frames[door]!;
        panel.material.color.set(color);
        panel.material.emissive.set(color).multiplyScalar(0.35);
        const at = doors[door]!;
        const mat = new THREE.Mesh(matShape, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: isMine ? 0.5 : 0.3, depthWrite: false }));
        const ring = new THREE.Mesh(ringShape, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, depthWrite: false }));
        mat.position.set(at.x, 0.04, at.z);
        ring.position.set(at.x, 0.05, at.z);
        scene.add(mat, ring);
        if (!isMine) continue;
        const beam = new THREE.Mesh(
          new THREE.CylinderGeometry(DOOR_REACH * 0.9, DOOR_REACH * 0.9, 2.6, 28, 1, true),
          new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }),
        );
        beam.position.set(at.x, 1.3, at.z);
        beam.renderOrder = 5;
        scene.add(beam);
        mine = { ring, beam };
      }
    },
    /** The wall furthest from the camera is the tall one. */
    face(side: boolean) {
      outside.backTall.visible = !side;
      outside.backLow.visible = side;
      outside.leftTall.visible = side;
      outside.leftLow.visible = !side;
      moonBack.light.visible = !side;
      moonLeft.light.visible = side;
      doors.forEach((d, i) => {
        const far = side ? d.wall.x === -half.x : d.wall.z === -half.z;
        const tall = far ? 1.75 : WALL_HEIGHT + 0.16;
        const { panel } = frames[i]!;
        panel.scale.set(1.5, tall, WALL_THICK * 2 + 0.14);
        panel.position.y = tall / 2;
      });
    },
    /** Candles flicker, and clouds go over the moon. */
    flicker(time: number) {
      candles.update(time);
      moonBack.update(time);
      moonLeft.update(time);
    },
    /** Your own door lights up when you've something to bring to it. */
    showHome(carrying: boolean, time: number) {
      if (!mine) return;
      const pulse = 0.5 + Math.sin(time * 6) * 0.5;
      mine.beam.visible = carrying;
      mine.beam.material.opacity = 0.18 + pulse * 0.2;
      mine.ring.scale.setScalar(carrying ? 1 + pulse * 0.16 : 1);
    },
  };
}

/** Rings that puff out: white for a dash, golden for a score, and the ghost's own color for a knockdown. */
export function createPuffs(scene: THREE.Scene) {
  const shape = new THREE.RingGeometry(0.72, 1, 28).rotateX(-Math.PI / 2);
  const puffs = Array.from({ length: 14 }, () => {
    const mesh = new THREE.Mesh(shape, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }));
    mesh.renderOrder = 4;
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, age: 1, size: 1 };
  });
  let next = 0;
  return {
    add(at: Spot, color: THREE.ColorRepresentation, size: number) {
      const puff = puffs[next++ % puffs.length]!;
      puff.mesh.position.set(at.x, 0.09, at.z);
      puff.mesh.material.color.set(color);
      puff.age = 0;
      puff.size = size;
    },
    update(dt: number) {
      for (const puff of puffs) {
        puff.age = Math.min(1, puff.age + dt * 2.6);
        puff.mesh.visible = puff.age < 1;
        puff.mesh.scale.setScalar(0.5 + (puff.size - 0.5) * (1 - (1 - puff.age) ** 2));
        puff.mesh.material.opacity = (1 - puff.age) * 0.85;
      }
    },
  };
}

/** Frees everything a scene put on the graphics card. */
export function disposeAll(root: THREE.Object3D): void {
  root.traverse((node) => {
    const { geometry, material } = node as Partial<THREE.Mesh>;
    geometry?.dispose();
    for (const m of material ? [material].flat() : []) {
      (m as THREE.MeshLambertMaterial).map?.dispose();
      m.dispose();
    }
  });
}
