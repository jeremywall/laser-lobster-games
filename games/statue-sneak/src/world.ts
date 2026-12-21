import * as THREE from 'three';
import {
  BEAM_ANGLE, BEAM_RANGE, DOOR, doors, HALL_X, HALL_Z, lightReach, PEDESTAL_SIZE, roomAt, rooms, solids, STAND_HEIGHT, WALL, WALL_HEIGHT,
} from './hall.ts';
import type { Room, Solid } from './hall.ts';

/** Draws the parts of the museum that never move: a handful of merged meshes, so it's quick. */

export const NIGHT = 0x0a0d1f;
/** How bright the night is: for statues, and (much darker) for the guard. */
const SKY_STATUE = 2.2;
const SKY_GUARD = 0.5;
/** Each hall's checkered floor and its walls, so you can tell at a glance which one you're in. */
const COLORS: Record<Room['id'], { floor: [number, number]; wall: number }> = {
  gallery: { floor: [0x6b5a4a, 0x5a4a3c], wall: 0x7a6488 },
  dinosaurs: { floor: [0x566b58, 0x47594a], wall: 0x54787c },
  egypt: { floor: [0x9c8558, 0x87724a], wall: 0xb39360 },
};
const TRIM = 0xb9a98c;
const PILLAR = 0xd9d2c3;
const WOOD = 0x6b4426;
const ROCK = 0x6f675c;
const BONE = 0xe9e0c8;
const LEAF = [0x3f8f4a, 0x57a85a, 0x2f7440];
const SAND = 0xcfb074;
const GOLD = 0xe0b23c;
const BLUE = 0x2a5fa8;
const PAINTINGS = [0xc0392b, 0x2e86c1, 0x27ae60, 0xf1c40f, 0x8e44ad, 0xe67e22];

/** Collects boxes into one mesh, each with its own color. */
class Boxes {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private color = new THREE.Color();

  private face(corners: number[][], normal: number[]) {
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.positions.push(...corners[i]!);
      this.normals.push(...normal);
      this.colors.push(this.color.r, this.color.g, this.color.b);
    }
  }

  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number) {
    this.color.set(color);
    this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]);
    this.face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1]);
    this.face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0]);
    this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
    this.face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0]);
  }

  /** A floor tile, facing up. */
  top(x0: number, x1: number, y: number, z0: number, z1: number, color: number) {
    this.color.set(color);
    this.face([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0]);
  }

  mesh(material: THREE.Material): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

export interface Hall {
  group: THREE.Group;
  /** The guard sees the museum more dimly than the statues do. */
  setDark(guard: boolean, scene: THREE.Scene): void;
  /** Puts the pedestals where they are when the treasure is in this hall. */
  setRoom(room: Room): void;
}

/** A framed picture on a wall. `flat` is the axis it's thin along, and `at` its middle there. */
function picture(b: Boxes, flat: 'x' | 'z', at: number, along: number, wide: number, y0: number, y1: number, color: number) {
  const frame = (grow: number, deep: number, c: number) => {
    const [from, to] = [along - wide / 2 - grow, along + wide / 2 + grow];
    if (flat === 'z') b.box(from, to, y0 - grow, y1 + grow, at - deep, at + deep, c);
    else b.box(at - deep, at + deep, y0 - grow, y1 + grow, from, to, c);
  };
  frame(0.25, 0.1, TRIM);
  frame(0, 0.15, color);
}

/** The outside walls, colored and decorated to suit each hall. */
function drawWalls(b: Boxes) {
  const t = 1;
  const { gallery, dinosaurs, egypt } = COLORS;
  b.box(-HALL_X - t, HALL_X + t, 0, WALL_HEIGHT, -HALL_Z - t, -HALL_Z, gallery.wall);
  b.box(-HALL_X - t, 0, 0, WALL_HEIGHT, HALL_Z, HALL_Z + t, dinosaurs.wall);
  b.box(0, HALL_X + t, 0, WALL_HEIGHT, HALL_Z, HALL_Z + t, egypt.wall);
  b.box(-HALL_X, HALL_X, 0, 0.4, -HALL_Z, -HALL_Z + 0.1, TRIM);
  b.box(-HALL_X, HALL_X, 0, 0.4, HALL_Z - 0.1, HALL_Z, TRIM);
  for (const side of [-1, 1]) {
    const [x0, x1] = side > 0 ? [HALL_X, HALL_X + t] : [-HALL_X - t, -HALL_X];
    b.box(x0, x1, 0, WALL_HEIGHT, -HALL_Z, 0, gallery.wall);
    b.box(x0, x1, 0, WALL_HEIGHT, 0, HALL_Z, side > 0 ? egypt.wall : dinosaurs.wall);
    b.box(side > 0 ? HALL_X - 0.1 : -HALL_X, side > 0 ? HALL_X : -HALL_X + 0.1, 0, 0.4, -HALL_Z, HALL_Z, TRIM);
  }
  // The gallery's paintings.
  for (let i = 0; i < 7; i++) picture(b, 'z', -HALL_Z + 0.15, -27 + i * 9, 3.6, 2.6, 4.9, PAINTINGS[i % PAINTINGS.length]!);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) picture(b, 'x', side * (HALL_X - 0.15), -22.5 + i * 9, 3.6, 2.6, 4.9, PAINTINGS[(i + 2 + side) % PAINTINGS.length]!);
  }
  // The dinosaur hall's murals: hills of long ago, under a row of footprints.
  for (let i = 0; i < 3; i++) {
    const x = -26.5 + i * 10.5;
    b.box(x - 4, x + 4, 1.6, 5.2, HALL_Z - 0.12, HALL_Z, 0x8fb7a5);
    [2.6, 3.5, 3, 2.3].forEach((h, k) => b.box(x - 4 + k * 2, x - 2 + k * 2, 1.6, h, HALL_Z - 0.2, HALL_Z, LEAF[k % 3]!));
  }
  for (let i = 0; i < 6; i++) b.box(-HALL_X, -HALL_X + 0.12, 3 + (i % 2) * 0.7, 3.9 + (i % 2) * 0.7, 3 + i * 4, 3.8 + i * 4, BONE);
  // The Egyptian room's band of picture writing.
  const glyph = (i: number) => [BLUE, 0xb5452f, 0x2f7d62, GOLD][(i * 7 + (i >> 1)) % 4]!;
  b.box(0.6, HALL_X, 3.2, 5, HALL_Z - 0.1, HALL_Z, SAND);
  b.box(HALL_X - 0.1, HALL_X, 3.2, 5, 0.6, HALL_Z, SAND);
  for (let i = 0; i < 17; i++) {
    const tall = 0.5 + ((i * 5) % 4) * 0.2;
    b.box(2 + i * 1.75, 2.9 + i * 1.75, 3.6, 3.6 + tall, HALL_Z - 0.18, HALL_Z, glyph(i));
    if (i < 14) b.box(HALL_X - 0.18, HALL_X, 3.6, 3.6 + tall, 2 + i * 1.75, 2.9 + i * 1.75, glyph(i + 3));
  }
}

/** A wall between two halls: each side in its own hall's color. */
function drawInnerWall(b: Boxes, s: Solid) {
  const color = (x: number, z: number) => COLORS[roomAt(x, z).id].wall;
  if (s.x1 - s.x0 > WALL || s.z0 < 0) {
    b.box(s.x0, s.x1, 0, s.h, s.z0, 0, color(s.x0, -1));
    // The middle piece has the dinosaur hall behind one half and the Egyptian room behind the other.
    const cuts = s.x0 < 0 && s.x1 > 0 ? [s.x0, 0, s.x1] : [s.x0, s.x1];
    for (let i = 1; i < cuts.length; i++) b.box(cuts[i - 1]!, cuts[i]!, 0, s.h, 0, s.z1, color((cuts[i - 1]! + cuts[i]!) / 2, 1));
  } else {
    b.box(s.x0, 0, 0, s.h, s.z0, s.z1, color(-1, 1));
    b.box(0, s.x1, 0, s.h, s.z0, s.z1, color(1, 1));
  }
}

const LINTEL = 5.8;

/** A stone frame round each doorway, and a sign over it on each side, naming the hall beyond. */
function drawDoors(b: Boxes, group: THREE.Group) {
  const signs = new Map(rooms.map((r) => [r.id, signMaterial(r.name)]));
  const shape = new THREE.PlaneGeometry(4.2, 0.84);
  const out = WALL / 2 + 0.08;
  for (const d of doors) {
    for (const [from, to, low] of [[-DOOR / 2 - 0.3, -DOOR / 2, 0], [DOOR / 2, DOOR / 2 + 0.3, 0], [-DOOR / 2 - 0.3, DOOR / 2 + 0.3, LINTEL]] as const) {
      if (d.across) b.box(d.x + from, d.x + to, low, WALL_HEIGHT, -out, out, TRIM);
      else b.box(-out, out, low, WALL_HEIGHT, d.z + from, d.z + to, TRIM);
    }
    for (const side of [-1, 1]) {
      const [dx, dz] = d.across ? [0, side] : [side, 0];
      const sign = new THREE.Mesh(shape, signs.get(roomAt(d.x - dx, d.z - dz).id)!);
      sign.position.set(d.x + dx * (out + 0.02), (LINTEL + WALL_HEIGHT) / 2, d.z + dz * (out + 0.02));
      sign.rotation.y = Math.atan2(dx, dz);
      group.add(sign);
    }
  }
}

function signMaterial(name: string): THREE.Material {
  const canvas = document.createElement('canvas');
  canvas.width = 640;
  canvas.height = 128;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#2b2238';
  g.fillRect(0, 0, 640, 128);
  g.font = '800 72px "Nunito Variable", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#ffe2a0';
  g.fillText(name[0]!.toUpperCase() + name.slice(1), 320, 70, 600);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshLambertMaterial({ map });
}

/** A skeleton standing on its rock, made of blocks. It's built facing along the rock's long side. */
function drawBones(b: Boxes, s: Solid) {
  const x = (s.x0 + s.x1) / 2;
  const z = (s.z0 + s.z1) / 2;
  const long = s.x1 - s.x0 > s.z1 - s.z0;
  const half = (long ? s.x1 - s.x0 : s.z1 - s.z0) / 2;
  // The rock, in three rough steps.
  b.box(s.x0, s.x1, 0, s.h * 0.55, s.z0, s.z1, ROCK);
  b.box(s.x0 + 0.15, s.x1 - 0.15, s.h * 0.55, s.h * 0.85, s.z0 + 0.12, s.z1 - 0.12, 0x7d7468);
  b.box(s.x0 + 0.35, s.x1 - 0.35, s.h * 0.85, s.h, s.z0 + 0.3, s.z1 - 0.3, ROCK);
  /** `a` runs along the skeleton from tail to nose, and `w` across it. */
  const bone = (a0: number, a1: number, y0: number, y1: number, w0: number, w1: number, color = BONE) => {
    if (long) b.box(x + a0, x + a1, s.h + y0, s.h + y1, z + w0, z + w1, color);
    else b.box(x + w0, x + w1, s.h + y0, s.h + y1, z + a0, z + a1, color);
  };
  const size = half / 4.5;
  const at = (n: number) => n * size;
  // The tail and the back, bone by bone, then ribs, legs and a big head.
  for (let i = 0; i < 9; i++) bone(at(-4.4 + i * 0.75), at(-3.8 + i * 0.75), at(1.1 + Math.sin(i / 3) * 0.7), at(1.35 + Math.sin(i / 3) * 0.7 + i * 0.02), -0.12, 0.12);
  for (let i = 0; i < 4; i++) {
    const a = -0.6 + i * 0.6;
    for (const side of [-1, 1]) {
      const [w0, w1] = side > 0 ? [0.45, 0.57] : [-0.57, -0.45];
      bone(at(a), at(a + 0.18), at(0.8), at(1.75), w0, w1);
    }
    bone(at(a), at(a + 0.18), at(1.7), at(1.85), -0.57, 0.57);
  }
  for (const [a, w] of [[-1.3, 0.4], [-1.3, -0.58], [1.7, 0.4], [1.7, -0.58]]) {
    bone(at(a!), at(a! + 0.3), 0, at(1.7), w!, w! + 0.18);
    bone(at(a!), at(a! + 0.6), 0, 0.12, w!, w! + 0.18);
  }
  bone(at(2.2), at(2.5), at(1.5), at(2.6), -0.13, 0.13);
  bone(at(2.3), at(4.2), at(2.45), at(3.1), -0.4, 0.4);
  bone(at(2.5), at(3.9), at(2.1), at(2.3), -0.32, 0.32);
  for (const w of [-0.42, 0.3]) bone(at(2.7), at(3.05), at(2.7), at(2.95), w, w + 0.12, 0x2a2430);
  for (let i = 0; i < 4; i++) for (const w of [-0.38, 0.28]) bone(at(3 + i * 0.3), at(3.12 + i * 0.3), at(2.3), at(2.46), w, w + 0.1);
}

/** One of the things standing in the halls. Glass goes in `glass`, to be drawn see-through. */
function drawSolid(b: Boxes, s: Solid, glass: THREE.BufferGeometry[]) {
  const { x0, x1, z0, z1, h } = s;
  const x = (x0 + x1) / 2;
  const z = (z0 + z1) / 2;
  /** A box as wide as the whole thing, plus `grow` each side. */
  const slab = (y0: number, y1: number, grow: number, color: number) => b.box(x0 - grow, x1 + grow, y0, y1, z0 - grow, z1 + grow, color);
  switch (s.kind) {
    case 'wall':
      drawInnerWall(b, s);
      break;
    case 'pillar':
      slab(0, 0.5, 0.2, TRIM);
      slab(0.5, h - 0.5, 0, PILLAR);
      slab(h - 0.5, h, 0.2, TRIM);
      break;
    case 'column':
      // Sandstone, with painted bands.
      slab(0, 0.5, 0.15, SAND);
      slab(0.5, h - 0.8, 0, 0xc2a066);
      [1.3, 2.9, 4.5].forEach((y, i) => slab(y, y + 0.35, 0.04, [BLUE, 0xb5452f, 0x2f7d62][i]!));
      slab(h - 0.8, h, 0.25, GOLD);
      break;
    case 'case': {
      // A wooden cabinet with a glass top and something precious inside.
      slab(0, 1.1, 0, WOOD);
      slab(h - 0.12, h, 0, WOOD);
      const inside = roomAt(x, z).id === 'dinosaurs' ? BONE : PAINTINGS[Math.abs(Math.round(x + z)) % PAINTINGS.length]!;
      b.box(x - 0.25, x + 0.25, 1.1, 1.8, z - 0.25, z + 0.25, inside);
      glass.push(new THREE.BoxGeometry(x1 - x0, h - 1.22, z1 - z0).translate(x, 1.1 + (h - 1.22) / 2, z));
      break;
    }
    case 'panel': {
      // A free-standing wall with a painting on each side.
      slab(0, 0.25, 0.08, TRIM);
      slab(0.25, h, 0, 0x8d7f9c);
      const color = (side: number) => PAINTINGS[Math.abs(Math.round(x * 3 + z + side)) % PAINTINGS.length]!;
      for (const side of [-1, 1]) {
        if (x1 - x0 > z1 - z0) picture(b, 'z', side > 0 ? z1 : z0, x, 3.4, 0.9, 2.6, color(side));
        else picture(b, 'x', side > 0 ? x1 : x0, z, 3.4, 0.9, 2.6, color(side));
      }
      break;
    }
    case 'bones':
      drawBones(b, s);
      break;
    case 'fern':
      // A stone planter packed with leaves.
      slab(0, 0.8, 0, ROCK);
      slab(0.8, 1.5, -0.1, LEAF[2]!);
      slab(1.5, h, -0.35, LEAF[0]!);
      for (let i = 0; i < 10; i++) {
        const angle = i * 2.4;
        const out = 0.45 + (i % 3) * 0.2;
        const [lx, lz, top] = [x + Math.sin(angle) * out, z + Math.cos(angle) * out, 1.9 + (i % 4) * 0.35];
        b.box(lx - 0.16, lx + 0.16, 0.8, top, lz - 0.16, lz + 0.16, LEAF[i % 3]!);
      }
      break;
    case 'coffin': {
      // A mummy's coffin, standing up: gold and blue, with a face on both long sides.
      slab(0, 0.3, 0.05, SAND);
      slab(0.3, h, 0, GOLD);
      for (const y of [0.6, 1, 1.4]) slab(y, y + 0.18, 0.03, BLUE);
      const wide = x1 - x0 > z1 - z0;
      for (const side of [-1, 1]) {
        const face = (w: number, y0: number, y1: number, deep: number, color: number, shift = 0) => (wide
          ? b.box(x + shift - w, x + shift + w, y0, y1, (side > 0 ? z1 : z0) - deep, (side > 0 ? z1 : z0) + deep, color)
          : b.box((side > 0 ? x1 : x0) - deep, (side > 0 ? x1 : x0) + deep, y0, y1, z + shift - w, z + shift + w, color));
        face(0.6, 1.7, 2.75, 0.06, BLUE);
        face(0.36, 1.8, 2.6, 0.1, 0xd9a878);
        for (const eye of [-0.16, 0.16]) face(0.07, 2.2, 2.32, 0.13, 0x1c1a24, eye);
      }
      break;
    }
    case 'obelisk':
      slab(0, 0.6, 0.1, SAND);
      slab(0.6, h * 0.5, -0.1, 0xc2a066);
      slab(h * 0.5, h * 0.88, -0.25, SAND);
      slab(h * 0.88, h, -0.45, GOLD);
      break;
    case 'pyramid':
      for (let i = 0; i < 6; i++) slab((h * i) / 6, (h * (i + 1)) / 6, -0.38 * i, i === 5 ? GOLD : i % 2 ? SAND : 0xc2a066);
      break;
    case 'stand':
      // Where the treasure sits when it's this hall's turn.
      slab(0, STAND_HEIGHT, 0, TRIM);
      slab(STAND_HEIGHT - 0.12, STAND_HEIGHT, 0.15, PILLAR);
      break;
  }
}

export function createHall(): Hall {
  const group = new THREE.Group();
  const solid = new Boxes();

  // Each hall's checkered floor.
  const deep = HALL_Z / 12;
  for (let i = 0; i < HALL_X; i++) {
    for (let k = 0; k < 24; k++) {
      const x = -HALL_X + i * 2;
      const z = -HALL_Z + k * deep;
      solid.top(x, x + 2, 0, z, z + deep, COLORS[roomAt(x + 1, z + deep / 2).id].floor[(i + k) % 2]!);
    }
  }
  drawWalls(solid);
  drawDoors(solid, group);
  const panes: THREE.BufferGeometry[] = [];
  for (const s of solids) drawSolid(solid, s, panes);
  const glass = new THREE.MeshLambertMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.25, depthWrite: false });
  group.add(solid.mesh(new THREE.MeshLambertMaterial({ vertexColors: true })), ...panes.map((pane) => {
    const mesh = new THREE.Mesh(pane, glass);
    // The rules say a case stops the flashlight, so its glass throws a shadow too.
    mesh.castShadow = true;
    return mesh;
  }));

  // The pedestals. Each statue's gets a ring in its player's color (see `createRing`).
  const plinth = new THREE.CylinderGeometry(PEDESTAL_SIZE, PEDESTAL_SIZE * 1.1, 0.14, 24);
  const stone = new THREE.MeshLambertMaterial({ color: 0x8f8a80 });
  const bases = rooms[0]!.pedestals.map(() => {
    const base = new THREE.Mesh(plinth, stone);
    base.receiveShadow = true;
    group.add(base);
    return base;
  });

  const sky = new THREE.HemisphereLight(0x7f8fe0, 0x2a2430, 2);
  const moon = new THREE.DirectionalLight(0x9fb2ff, 1);
  moon.position.set(-20, 40, 12);
  group.add(sky, moon);

  return {
    group,
    setDark(guard, scene) {
      // Statues have got used to the dark; the guard, with a bright light in hand, hasn't.
      sky.intensity = guard ? SKY_GUARD : SKY_STATUE;
      moon.intensity = guard ? SKY_GUARD * 0.4 : SKY_STATUE * 0.45;
      scene.fog = guard ? new THREE.Fog(NIGHT, 6, 30) : new THREE.Fog(NIGHT, 30, 90);
    },
    setRoom(room) {
      bases.forEach((base, i) => base.position.set(room.pedestals[i]!.x, 0.07, room.pedestals[i]!.z));
    },
  };
}

/**
 * The flashlight's beam, as a faint cone you can see. It stops where the light does, at the first
 * thing in the way, so it never shows through a wall.
 */
export function createCone(): { mesh: THREE.Mesh; point(x: number, y: number, z: number, aim: number): void } {
  const SIDES = 40;
  const spots = new THREE.BufferAttribute(new Float32Array((SIDES + 1) * 3), 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', spots);
  geometry.setIndex(Array.from({ length: SIDES }, (_, i) => [0, i + 1, ((i + 1) % SIDES) + 1]).flat());
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
    color: 0xfff2c8, transparent: true, opacity: 0.07, depthWrite: false,
    side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  }));
  mesh.frustumCulled = false;
  const way = new THREE.Vector3();
  const turn = new THREE.Euler(0, 0, 0, 'YXZ');
  return {
    mesh,
    point(x, y, z, aim) {
      spots.setXYZ(0, x, y, z);
      turn.set(Math.atan2(y, BEAM_RANGE), aim, 0);
      for (let i = 0; i < SIDES; i++) {
        const round = (i / SIDES) * Math.PI * 2;
        const wide = Math.tan(BEAM_ANGLE);
        way.set(Math.cos(round) * wide, Math.sin(round) * wide, 1).applyEuler(turn);
        const across = Math.hypot(way.x, way.z);
        const reach = lightReach(x, z, Math.atan2(way.x, way.z)) / across;
        spots.setXYZ(i + 1, x + way.x * reach, y + way.y * reach, z + way.z * reach);
      }
      spots.needsUpdate = true;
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

/** A ring round a statue's pedestal, in its player's color. */
export function createRing(color: string): THREE.Mesh {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(PEDESTAL_SIZE + 0.05, 0.09, 6, 28).rotateX(Math.PI / 2),
    new THREE.MeshBasicMaterial({ color }),
  );
  ring.position.y = 0.16;
  return ring;
}
