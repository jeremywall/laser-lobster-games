import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALF, SHORE, seeded, trunkHeight } from './arena.ts';
import type { Arena, Box, MapKind } from './arena.ts';

/** Merging needs every piece the same way, and some shapes come without an index already. */
const unindexed = (g: THREE.BufferGeometry) => (g.index ? g.toNonIndexed() : g);

/**
 * Draws the parts of the map that never move. Everything of one kind is merged
 * into a single mesh, so the whole map is a couple of dozen draws.
 */

export interface Mood { sky: number; horizon: number; ground: number; sun: number; fogNear: number; fogFar: number }
export const MOODS: Record<MapKind, Mood> = {
  city: { sky: 0x5aa8e6, horizon: 0xcfe6f2, ground: 0x8a8578, sun: 0xfff1d6, fogNear: 70, fogFar: 260 },
  island: { sky: 0x3fa9f0, horizon: 0xd8f3ff, ground: 0xc9b98a, sun: 0xfff6e0, fogNear: 90, fogFar: 320 },
  suburbs: { sky: 0x6cb3e8, horizon: 0xf6e3c8, ground: 0x7d8f5a, sun: 0xffe2b8, fogNear: 80, fogFar: 280 },
  forest: { sky: 0x7fb0c9, horizon: 0xc4d9c4, ground: 0x4c5a3a, sun: 0xf3f0d2, fogNear: 35, fogFar: 170 },
};

const BUILDING = [0xb5654a, 0xd8c7a6, 0x9aa3ab, 0x6f8f8a, 0xc98f5d, 0x8c6f63, 0xe0dccf];
const HOUSE = [0xf2e8d5, 0xc9d8e6, 0xe8d7a8, 0xd9b8a8, 0xbfd3b7, 0xf0f0ea];
const ROOF = [0x7a3b2e, 0x4a4f57, 0x6b4a32, 0x3f5a6b];
const CAR = [0xc8372d, 0x2f6fb5, 0xe8e8e8, 0x2b2b2b, 0xd9b23a, 0x3c8a5a, 0x8a8f96];

/** Collects flat faces into one mesh, each with its own colour. */
class Faces {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private uvs: number[] = [];
  private color = new THREE.Color();

  setColor(color: number, shade = 1) {
    this.color.set(color).multiplyScalar(shade);
  }

  /** Corners go round anticlockwise seen from the front. `u` and `v` say how often a texture repeats. */
  quad(c: number[][], u = 1, v = 1) {
    const normal = new THREE.Vector3()
      .crossVectors(
        new THREE.Vector3(c[1]![0]! - c[0]![0]!, c[1]![1]! - c[0]![1]!, c[1]![2]! - c[0]![2]!),
        new THREE.Vector3(c[2]![0]! - c[0]![0]!, c[2]![1]! - c[0]![1]!, c[2]![2]! - c[0]![2]!),
      )
      .normalize();
    const uv = [[0, 0], [u, 0], [u, v], [0, v]];
    for (const i of c.length === 3 ? [0, 1, 2] : [0, 1, 2, 0, 2, 3]) {
      this.positions.push(...c[i]!);
      this.normals.push(normal.x, normal.y, normal.z);
      this.colors.push(this.color.r, this.color.g, this.color.b);
      this.uvs.push(...uv[i]!);
    }
  }

  /** Four walls. `tile` is the size of one texture repeat, or 0 to stretch it once. */
  sides(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, tile = 0) {
    const times = (n: number) => (tile ? Math.max(1, Math.round(n / tile)) : 1);
    const [u, w, v] = [times(x1 - x0), times(z1 - z0), times(y1 - y0)];
    this.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], u, v);
    this.quad([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], u, v);
    this.quad([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], w, v);
    this.quad([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], w, v);
  }

  top(x0: number, x1: number, y: number, z0: number, z1: number, tile = 0) {
    const u = tile ? (x1 - x0) / tile : 1;
    const v = tile ? (z1 - z0) / tile : 1;
    this.quad([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], u, v);
  }

  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
    this.sides(x0, x1, y0, y1, z0, z1);
    this.top(x0, x1, y1, z0, z1);
  }

  /** A pitched roof over a rectangle, with the ridge along its longer side. */
  roof(b: { x0: number; x1: number; z0: number; z1: number }, y: number, rise: number, overhang: number) {
    const x0 = b.x0 - overhang;
    const x1 = b.x1 + overhang;
    const z0 = b.z0 - overhang;
    const z1 = b.z1 + overhang;
    const top = y + rise;
    if (x1 - x0 >= z1 - z0) {
      const mid = (z0 + z1) / 2;
      this.quad([[x0, y, z1], [x1, y, z1], [x1, top, mid], [x0, top, mid]]);
      this.quad([[x1, y, z0], [x0, y, z0], [x0, top, mid], [x1, top, mid]]);
      this.quad([[x1, y, z1], [x1, y, z0], [x1, top, mid]]);
      this.quad([[x0, y, z0], [x0, y, z1], [x0, top, mid]]);
    } else {
      const mid = (x0 + x1) / 2;
      this.quad([[x1, y, z1], [x1, y, z0], [mid, top, z0], [mid, top, z1]]);
      this.quad([[x0, y, z0], [x0, y, z1], [mid, top, z1], [mid, top, z0]]);
      this.quad([[x0, y, z1], [x1, y, z1], [mid, top, z1]]);
      this.quad([[x1, y, z0], [x0, y, z0], [mid, top, z0]]);
    }
  }

  /** A four-sided pointed roof, for huts. */
  pyramid(x0: number, x1: number, z0: number, z1: number, y: number, top: number) {
    const mx = (x0 + x1) / 2;
    const mz = (z0 + z1) / 2;
    this.quad([[x0, y, z1], [x1, y, z1], [mx, top, mz]]);
    this.quad([[x1, y, z0], [x0, y, z0], [mx, top, mz]]);
    this.quad([[x1, y, z1], [x1, y, z0], [mx, top, mz]]);
    this.quad([[x0, y, z0], [x0, y, z1], [mx, top, mz]]);
  }

  mesh(material: THREE.Material): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    const add = (name: string, values: number[], size: number) =>
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
    add('position', this.positions, 3);
    add('normal', this.normals, 3);
    add('color', this.colors, 3);
    add('uv', this.uvs, 2);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D) => void, repeat = true): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

/** Soft speckles, so big flat areas don't look like plastic. */
function grainTexture(): THREE.Texture {
  const random = seeded(5);
  return canvasTexture(256, (g) => {
    g.fillStyle = '#e8e8e8';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 2600; i++) {
      const shade = 200 + Math.floor(random() * 55);
      g.fillStyle = `rgb(${shade},${shade},${shade})`;
      const r = 1 + random() * 4;
      g.beginPath();
      g.arc(random() * 256, random() * 256, r, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/** Windows on a white wall, so the wall's own colour shows around them. */
function windowTexture(): THREE.Texture {
  return canvasTexture(128, (g) => {
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#e4e4e4';
    g.fillRect(0, 120, 128, 8);
    for (const x of [14, 74]) {
      g.fillStyle = '#d8d8d8';
      g.fillRect(x - 4, 20, 48, 76);
      const glass = g.createLinearGradient(0, 24, 0, 92);
      glass.addColorStop(0, '#5d7f99');
      glass.addColorStop(1, '#2c4256');
      g.fillStyle = glass;
      g.fillRect(x, 24, 40, 68);
      g.fillStyle = '#ffffff40';
      g.fillRect(x + 4, 28, 10, 60);
    }
  });
}

function plankTexture(): THREE.Texture {
  return canvasTexture(64, (g) => {
    g.fillStyle = '#d9b07a';
    g.fillRect(0, 0, 64, 64);
    g.strokeStyle = '#8a6237';
    g.lineWidth = 6;
    g.strokeRect(3, 3, 58, 58);
    g.lineWidth = 3;
    for (const y of [22, 42]) {
      g.beginPath();
      g.moveTo(6, y);
      g.lineTo(58, y);
      g.stroke();
    }
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(6, 6);
    g.lineTo(58, 58);
    g.stroke();
  }, false);
}

/** A sky that fades from blue overhead to pale at the horizon. */
function createSky(mood: Mood): THREE.Mesh {
  const geometry = new THREE.SphereGeometry(900, 24, 12);
  const top = new THREE.Color(mood.sky);
  const bottom = new THREE.Color(mood.horizon);
  const colors: number[] = [];
  const position = geometry.getAttribute('position');
  const c = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const t = Math.max(0, position.getY(i) / 900);
    c.copy(bottom).lerp(top, Math.pow(t, 0.6));
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
}

export interface World {
  group: THREE.Group;
  mood: Mood;
  /** Keeps the sun's shadows around the player. */
  follow(x: number, z: number): void;
  update(time: number): void;
}

export function createWorld(arena: Arena, shadows: boolean): World {
  const world = new THREE.Group();
  const mood = MOODS[arena.kind];
  const random = seeded(arena.seed + 11);
  const pick = <T>(list: readonly T[], n: number) => list[n % list.length]!;
  const grain = grainTexture();
  const solid = (map: THREE.Texture | null = null, rough = 0.85) =>
    new THREE.MeshStandardMaterial({ vertexColors: true, map, roughness: rough, metalness: 0 });

  world.add(createSky(mood));

  // --- The ground ---
  const ground = new Faces();
  const far = 700;
  let water: THREE.Mesh | null = null;
  if (arena.round) {
    water = new THREE.Mesh(
      new THREE.PlaneGeometry(far * 2, far * 2).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ color: 0x1f8fc9, roughness: 0.12, metalness: 0.2, transparent: true, opacity: 0.92 }),
    );
    water.position.y = -0.6;
    water.receiveShadow = true;
    world.add(water);
    // Round ground has 0 to 1 texture coordinates, so it needs its own, repeated copy.
    const sand = grain.clone();
    sand.repeat.set(40, 40);
    sand.needsUpdate = true;
    const disc = (radius: number, y: number, color: number) => {
      const mesh = new THREE.Mesh(
        new THREE.CircleGeometry(radius, 72).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({ color, map: sand, roughness: 0.95 }),
      );
      (mesh.material.map as THREE.Texture).repeat.set(40, 40);
      mesh.position.y = y;
      mesh.receiveShadow = true;
      world.add(mesh);
    };
    disc(SHORE + 10, -0.25, 0xe3cf98);
    disc(SHORE + 4, -0.02, 0xead8a4);
    disc(78, 0, 0x7fb85a);
  } else {
    ground.setColor(mood.ground);
    ground.top(-far, far, -0.02, -far, far, 4);
    // A low wall around the edge, so it's clear where the map ends.
    ground.setColor(0xb8b2a6);
    const e = HALF;
    for (const [x0, x1, z0, z1] of [[-e - 1, e + 1, e, e + 1], [-e - 1, e + 1, -e - 1, -e], [e, e + 1, -e, e], [-e - 1, -e, -e, e]] as const) {
      ground.box(x0, x1, 0, 1.1, z0, z1);
    }
  }
  const STRIPS = { road: 0x4a4d52, sidewalk: 0xb4b0a6, lawn: 0x6fa84f, sand: 0xe3cf98, path: 0x9c8a6a };
  const lift = { lawn: 0.005, sidewalk: 0.04, road: 0.02, sand: 0.01, path: 0.01 };
  for (const s of arena.strips) {
    ground.setColor(STRIPS[s.look], 0.95 + random() * 0.1);
    ground.top(s.x0, s.x1, lift[s.look], s.z0, s.z1, 4);
  }
  // Dashes down the middle of the roads.
  ground.setColor(0xf2d24b);
  for (const s of arena.strips) {
    if (s.look !== 'road') continue;
    const alongX = s.x1 - s.x0 > s.z1 - s.z0;
    const mid = alongX ? (s.z0 + s.z1) / 2 : (s.x0 + s.x1) / 2;
    for (let at = -HALF; at < HALF; at += 6) {
      if (alongX) ground.top(at, at + 3, 0.03, mid - 0.12, mid + 0.12);
      else ground.top(mid - 0.12, mid + 0.12, 0.03, at, at + 3);
    }
  }
  const groundMesh = ground.mesh(solid(grain, 0.95));
  groundMesh.castShadow = false;
  world.add(groundMesh);

  // --- Everything solid ---
  const walls = new Faces();
  const plain = new Faces();
  const crates = new Faces();
  const rocks: THREE.BufferGeometry[] = [];
  const logs: THREE.BufferGeometry[] = [];
  const c = new THREE.Color();
  const shaded = (geometry: THREE.BufferGeometry, color: number) => {
    c.set(color);
    const count = geometry.getAttribute('position').count;
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [c.r, c.g, c.b]).flat(), 3));
    return geometry;
  };

  for (const b of arena.boxes) drawBox(b);
  function drawBox(b: Box) {
    const { x0, x1, z0, z1, h } = b;
    const mx = (x0 + x1) / 2;
    const mz = (z0 + z1) / 2;
    switch (b.look) {
      case 'building': {
        walls.setColor(pick(BUILDING, b.tint));
        walls.sides(x0, x1, 3.5, h, z0, z1, 3.5);
        plain.setColor(0x3b4652);
        plain.sides(x0, x1, 0, 3.5, z0, z1);
        plain.setColor(pick(BUILDING, b.tint + 3), 0.8);
        plain.box(x0 - 0.3, x1 + 0.3, 3.3, 3.7, z0 - 0.3, z1 + 0.3);
        plain.setColor(0x9a9a94);
        plain.top(x0, x1, h, z0, z1);
        plain.setColor(0xd6d0c4);
        plain.sides(x0 - 0.2, x1 + 0.2, h - 0.6, h + 0.5, z0 - 0.2, z1 + 0.2);
        if (b.tint % 3 === 0) {
          plain.setColor(0x8f969c);
          plain.box(mx - 1.5, mx + 1.5, h, h + 1.6, mz - 1.2, mz + 1.2);
        }
        break;
      }
      case 'house': {
        const wallTop = h - 1.2;
        walls.setColor(pick(HOUSE, b.tint));
        walls.sides(x0, x1, 0, wallTop, z0, z1, 3.4);
        plain.setColor(pick(ROOF, b.tint));
        plain.roof(b, wallTop, 2.6, 0.6);
        plain.setColor(0x6b4a32);
        plain.box(mx - 0.6, mx + 0.6, 0, 2.2, z0 - 0.08, z1 + 0.08);
        plain.setColor(0xf3f0e8);
        plain.box(x1 - 2.5, x1 - 1.5, wallTop, wallTop + 2.6, mz - 0.5, mz + 0.5);
        break;
      }
      case 'cabin': {
        plain.setColor(0x7a5233);
        plain.sides(x0, x1, 0, h, z0, z1);
        for (let y = 0.4; y < h; y += 0.55) {
          plain.setColor(0x5e3d24);
          plain.box(x0 - 0.12, x1 + 0.12, y, y + 0.12, z0 - 0.12, z1 + 0.12);
        }
        plain.setColor(0x3e4a3a);
        plain.roof(b, h, 2.2, 0.7);
        plain.setColor(0x3b2a1c);
        plain.box(mx - 0.6, mx + 0.6, 0, 2.2, z0 - 0.15, z1 + 0.15);
        break;
      }
      case 'hut': {
        plain.setColor(0xb98b5a);
        plain.sides(x0, x1, 0, h, z0, z1);
        plain.setColor(0xd9b86a);
        plain.pyramid(x0 - 0.9, x1 + 0.9, z0 - 0.9, z1 + 0.9, h, h + 2.6);
        plain.setColor(0x4a3423);
        plain.box(mx - 0.7, mx + 0.7, 0, 2.2, z0 - 0.08, z1 + 0.08);
        break;
      }
      case 'shed':
        plain.setColor(0x8f6a48);
        plain.sides(x0, x1, 0, h, z0, z1);
        plain.setColor(0x5a5f66);
        plain.box(x0 - 0.2, x1 + 0.2, h, h + 0.15, z0 - 0.2, z1 + 0.2);
        break;
      case 'crate':
        crates.setColor(0xffffff, 0.9 + (b.tint % 10) / 50);
        crates.box(x0, x1, 0, h, z0, z1);
        break;
      case 'car': {
        const color = pick(CAR, b.tint);
        const alongX = x1 - x0 > z1 - z0;
        const shrink = (n: number) => (alongX ? [x0 + n, x1 - n, z0, z1] : [x0, x1, z0 + n, z1 - n]) as [number, number, number, number];
        const [a0, a1, b0, b1] = shrink(0);
        plain.setColor(0x1d1f22);
        plain.box(a0, a1, 0, 0.45, b0, b1);
        plain.setColor(color);
        plain.box(a0, a1, 0.35, 0.95, b0, b1);
        const [c0, c1, d0, d1] = shrink(1);
        plain.setColor(0x2b3a48);
        plain.box(c0 + 0.1, c1 - 0.1, 0.95, 1.45, d0 + 0.1, d1 - 0.1);
        plain.setColor(color);
        plain.top(c0 + 0.1, c1 - 0.1, h, d0 + 0.1, d1 - 0.1);
        break;
      }
      case 'fence':
        plain.setColor(0xefe9dc);
        plain.box(x0, x1, 0.15, h, z0, z1);
        break;
      case 'hedge':
        plain.setColor(0x3f7d3a, 0.9 + random() * 0.2);
        plain.box(x0, x1, 0, h, z0, z1);
        break;
      case 'fountain':
        plain.setColor(0xd7d0c2);
        plain.box(x0, x1, 0, h, z0, z1);
        plain.setColor(0x4fb3d9);
        plain.top(x0 + 0.4, x1 - 0.4, h + 0.02, z0 + 0.4, z1 - 0.4);
        break;
      case 'bench':
        plain.setColor(0x8a5a36);
        plain.box(x0, x1, 0.4, h, z0, z1);
        plain.setColor(0x333333);
        plain.box(x0 + 0.1, x1 - 0.1, 0, 0.4, z0 + 0.2, z1 - 0.2);
        break;
      case 'tower': {
        const radius = (x1 - x0) / 2;
        const stripes = 6;
        for (let i = 0; i < stripes; i++) {
          const y0 = (h / stripes) * i;
          const piece = new THREE.CylinderGeometry(radius * (1 - (i + 1) * 0.04), radius * (1 - i * 0.04), h / stripes, 20);
          piece.translate(mx, y0 + h / stripes / 2, mz);
          rocks.push(shaded(piece, i % 2 ? 0xd8312a : 0xf5f2ea));
        }
        const lamp = new THREE.CylinderGeometry(radius * 0.6, radius * 0.6, 1.6, 16).translate(mx, h + 0.8, mz);
        rocks.push(shaded(lamp, 0xfff3a0));
        rocks.push(shaded(new THREE.ConeGeometry(radius * 0.8, 1.4, 16).translate(mx, h + 2.3, mz), 0xd8312a));
        break;
      }
      case 'rock': {
        const shape = new THREE.DodecahedronGeometry(1, 0);
        shape.scale((x1 - x0) / 1.6, h / 1.2, (z1 - z0) / 1.6);
        shape.rotateY(random() * Math.PI);
        shape.translate(mx, h * 0.42, mz);
        const grey = 0x8a8a86 + Math.floor(random() * 3) * 0x080808;
        rocks.push(shaded(unindexed(shape), grey));
        break;
      }
      case 'log': {
        const alongX = x1 - x0 > z1 - z0;
        const length = Math.max(x1 - x0, z1 - z0);
        const shape = new THREE.CylinderGeometry(h / 2, h / 2, length, 10);
        shape.rotateZ(Math.PI / 2);
        if (!alongX) shape.rotateY(Math.PI / 2);
        shape.translate(mx, h / 2, mz);
        logs.push(shaded(shape, 0x6e4a2e));
        break;
      }
    }
  }
  const wallTexture = windowTexture();
  world.add(walls.mesh(solid(wallTexture, 0.8)), plain.mesh(solid(null, 0.75)), crates.mesh(solid(plankTexture(), 0.9)));
  for (const list of [rocks, logs]) {
    if (list.length === 0) continue;
    const mesh = new THREE.Mesh(mergeGeometries(list.map(unindexed)), solid(null, 0.9));
    (mesh.material as THREE.MeshStandardMaterial).flatShading = true;
    mesh.castShadow = mesh.receiveShadow = true;
    world.add(mesh);
    for (const g of list) g.dispose();
  }

  // --- Trees, one instanced mesh per part ---
  const spot = new THREE.Object3D();
  const color = new THREE.Color();
  const bark = new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.95 });
  const leaves = new THREE.MeshStandardMaterial({ roughness: 0.85, flatShading: true });
  function plant(kind: 'pine' | 'round' | 'palm', trunk: THREE.BufferGeometry, crown: THREE.BufferGeometry, tints: number[]) {
    const list = arena.trees.filter((t) => t.kind === kind);
    if (list.length === 0) return;
    const trunks = new THREE.InstancedMesh(trunk, bark, list.length);
    const crowns = new THREE.InstancedMesh(crown, leaves, list.length);
    list.forEach((t, i) => {
      spot.position.set(t.x, 0, t.z);
      spot.rotation.set(0, (t.x * 13 + t.z * 7) % Math.PI, 0);
      spot.scale.setScalar(t.size);
      spot.updateMatrix();
      trunks.setMatrixAt(i, spot.matrix);
      crowns.setMatrixAt(i, spot.matrix);
      crowns.setColorAt(i, color.set(tints[i % tints.length]!).multiplyScalar(0.9 + ((i * 37) % 20) / 100));
    });
    for (const mesh of [trunks, crowns]) mesh.castShadow = mesh.receiveShadow = true;
    world.add(trunks, crowns);
  }
  plant('pine',
    new THREE.CylinderGeometry(0.28, 0.42, 3.2, 8).translate(0, 1.6, 0),
    mergeGeometries([
      new THREE.ConeGeometry(2.3, 3.2, 9).translate(0, 3.6, 0),
      new THREE.ConeGeometry(1.8, 2.8, 9).translate(0, 5.2, 0),
      new THREE.ConeGeometry(1.2, 2.4, 9).translate(0, 6.7, 0),
    ].map(unindexed)),
    [0x2f6b3a, 0x295e35, 0x3a7a44]);
  plant('round',
    new THREE.CylinderGeometry(0.28, 0.42, trunkHeight({ kind: 'round', size: 1, x: 0, z: 0 }) + 0.5, 8).translate(0, 1.75, 0),
    mergeGeometries([
      new THREE.IcosahedronGeometry(1.9, 1).translate(0, 4.4, 0),
      new THREE.IcosahedronGeometry(1.4, 1).translate(1.1, 3.8, 0.5),
      new THREE.IcosahedronGeometry(1.3, 1).translate(-1, 3.9, -0.6),
    ].map(unindexed)),
    [0x4f9a3f, 0x5fae48, 0x3f8a3a, 0x7aa83a]);
  const fronds = Array.from({ length: 7 }, (_, i) => {
    const leaf = new THREE.BoxGeometry(0.7, 0.06, 3.2).translate(0, 0, 1.6).rotateX(0.35);
    return unindexed(leaf.rotateY((i / 7) * Math.PI * 2).translate(0.5, 6.1, 0));
  });
  plant('palm',
    mergeGeometries([0, 1, 2, 3].map((i) =>
      unindexed(new THREE.CylinderGeometry(0.26, 0.32, 1.6, 8).translate(0, 0.8, 0).rotateZ(-0.05 * i).translate(i * 0.12, i * 1.55, 0)))),
    mergeGeometries([...fronds, unindexed(new THREE.IcosahedronGeometry(0.45, 0).translate(0.5, 6.1, 0))]),
    [0x4f9a3f, 0x5aa845]);

  // --- Light ---
  const sun = new THREE.DirectionalLight(mood.sun, 2.6);
  const toSun = new THREE.Vector3(55, 95, 35);
  sun.position.copy(toSun);
  const hemi = new THREE.HemisphereLight(mood.horizon, mood.ground, 1.25);
  if (shadows) {
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const cam = sun.shadow.camera;
    cam.left = cam.bottom = -55;
    cam.right = cam.top = 55;
    cam.near = 10;
    cam.far = 260;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
  }
  world.add(sun, sun.target, hemi);

  return {
    group: world,
    mood,
    follow(x, z) {
      // Snap to whole units so shadows don't shimmer as you walk.
      const sx = Math.round(x);
      const sz = Math.round(z);
      sun.position.set(sx + toSun.x, toSun.y, sz + toSun.z);
      sun.target.position.set(sx, 0, sz);
    },
    update(time) {
      if (water) water.position.y = -0.6 + Math.sin(time * 0.8) * 0.08;
    },
  };
}

/** Frees everything a scene put on the graphics card. */
export function disposeAll(root: THREE.Object3D): void {
  root.traverse((node) => {
    const { geometry, material } = node as Partial<THREE.Mesh>;
    geometry?.dispose();
    for (const m of material ? [material].flat() : []) {
      (m as THREE.MeshStandardMaterial).map?.dispose();
      m.dispose();
    }
    if (node instanceof THREE.InstancedMesh) node.dispose();
  });
}
