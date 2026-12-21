import * as THREE from 'three';
import { HALL_X, HALL_Z, PEDESTAL_SIZE, pedestals, solids, STAND_HEIGHT, WALL_HEIGHT } from './hall.ts';

/** Draws the parts of the hall that never move: a handful of merged meshes, so it's quick. */

export const NIGHT = 0x0a0d1f;
/** How bright the night is: for statues, and (much darker) for the guard. */
const SKY_STATUE = 2.2;
const SKY_GUARD = 0.5;
const FLOOR_A = 0x6b5a4a;
const FLOOR_B = 0x5a4a3c;
const WALL = 0x6d6a86;
const TRIM = 0xb9a98c;
const PILLAR = 0xd9d2c3;
const WOOD = 0x6b4426;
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
  /** The guard sees the hall more dimly than the statues do. */
  setDark(guard: boolean, scene: THREE.Scene): void;
}

export function createHall(): Hall {
  const group = new THREE.Group();
  const solid = new Boxes();

  // A checkered floor, two meters a tile.
  for (let x = -HALL_X; x < HALL_X; x += 2) {
    for (let z = -HALL_Z; z < HALL_Z; z += 2) {
      solid.top(x, x + 2, 0, z, z + 2, Math.abs((x + z) / 2) % 2 === 0 ? FLOOR_A : FLOOR_B);
    }
  }
  // Walls, with a skirting board and paintings.
  const t = 1;
  solid.box(-HALL_X - t, HALL_X + t, 0, WALL_HEIGHT, HALL_Z, HALL_Z + t, WALL);
  solid.box(-HALL_X - t, HALL_X + t, 0, WALL_HEIGHT, -HALL_Z - t, -HALL_Z, WALL);
  solid.box(HALL_X, HALL_X + t, 0, WALL_HEIGHT, -HALL_Z, HALL_Z, WALL);
  solid.box(-HALL_X - t, -HALL_X, 0, WALL_HEIGHT, -HALL_Z, HALL_Z, WALL);
  for (const side of [-1, 1]) {
    solid.box(-HALL_X, HALL_X, 0, 0.4, side > 0 ? HALL_Z - 0.1 : -HALL_Z, side > 0 ? HALL_Z : -HALL_Z + 0.1, TRIM);
    solid.box(side > 0 ? HALL_X - 0.1 : -HALL_X, side > 0 ? HALL_X : -HALL_X + 0.1, 0, 0.4, -HALL_Z, HALL_Z, TRIM);
    for (let i = 0; i < 5; i++) {
      const along = -18 + i * 9;
      const color = PAINTINGS[(i + (side > 0 ? 0 : 3)) % PAINTINGS.length]!;
      const z = side * (HALL_Z - 0.15);
      solid.box(along - 2.1, along + 2.1, 2.3, 5.2, z - 0.1, z + 0.1, TRIM);
      solid.box(along - 1.8, along + 1.8, 2.6, 4.9, z - 0.15, z + 0.15, color);
      if (i < 4) {
        const x = side * (HALL_X - 0.15);
        const away = -13.5 + i * 9;
        solid.box(x - 0.1, x + 0.1, 2.3, 5.2, away - 2.1, away + 2.1, TRIM);
        solid.box(x - 0.15, x + 0.15, 2.6, 4.9, away - 1.8, away + 1.8, PAINTINGS[(i + 2) % PAINTINGS.length]!);
      }
    }
  }

  const glass: THREE.Mesh[] = [];
  for (const s of solids) {
    if (s.kind === 'pillar') {
      solid.box(s.x0 - 0.2, s.x1 + 0.2, 0, 0.5, s.z0 - 0.2, s.z1 + 0.2, TRIM);
      solid.box(s.x0, s.x1, 0.5, s.h - 0.5, s.z0, s.z1, PILLAR);
      solid.box(s.x0 - 0.2, s.x1 + 0.2, s.h - 0.5, s.h, s.z0 - 0.2, s.z1 + 0.2, TRIM);
    } else if (s.kind === 'case') {
      // A wooden cabinet with a glass top and something precious inside.
      solid.box(s.x0, s.x1, 0, 1.1, s.z0, s.z1, WOOD);
      solid.box(s.x0, s.x1, s.h - 0.12, s.h, s.z0, s.z1, WOOD);
      const x = (s.x0 + s.x1) / 2;
      const z = (s.z0 + s.z1) / 2;
      solid.box(x - 0.25, x + 0.25, 1.1, 1.8, z - 0.25, z + 0.25, PAINTINGS[Math.abs(Math.round(x + z)) % PAINTINGS.length]!);
      const pane = new THREE.Mesh(
        new THREE.BoxGeometry(s.x1 - s.x0, s.h - 1.22, s.z1 - s.z0),
        new THREE.MeshLambertMaterial({ color: 0x9fd8ff, transparent: true, opacity: 0.25, depthWrite: false }),
      );
      pane.position.set(x, 1.1 + (s.h - 1.22) / 2, z);
      glass.push(pane);
    } else {
      // The treasure's stand.
      solid.box(s.x0, s.x1, 0, STAND_HEIGHT, s.z0, s.z1, TRIM);
      solid.box(s.x0 - 0.15, s.x1 + 0.15, STAND_HEIGHT - 0.12, STAND_HEIGHT, s.z0 - 0.15, s.z1 + 0.15, PILLAR);
    }
  }
  group.add(solid.mesh(new THREE.MeshLambertMaterial({ vertexColors: true })), ...glass);

  // The pedestals. Each statue's gets a ring in its player's color (see `createRing`).
  const plinth = new THREE.CylinderGeometry(PEDESTAL_SIZE, PEDESTAL_SIZE * 1.1, 0.14, 24);
  const stone = new THREE.MeshLambertMaterial({ color: 0x8f8a80 });
  for (const spot of pedestals) {
    const base = new THREE.Mesh(plinth, stone);
    base.position.set(spot.x, 0.07, spot.z);
    base.receiveShadow = true;
    group.add(base);
  }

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
