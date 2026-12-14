import * as THREE from 'three';
import { BLOCK, BLOCKS, isPark, LIMIT, line, LINES, ROAD, solids, trees } from './city.ts';

/** Draws the parts of the city that never move. It's only a handful of meshes, so it's quick. */

export const SKY = 0x9be3f5;
const WALLS = [0xff9d7a, 0xffd479, 0x8fd8c4, 0xf7a8c4, 0xa9b8f5, 0xfff0d6, 0xc9a3e8, 0x84c5ef];
const LEAVES = [0x3fae6a, 0x5cc46b, 0xff7f9c, 0xff9f5a];

/** Collects boxes into one mesh, each with its own colour. */
class Boxes {
  private positions: number[] = [];
  private normals: number[] = [];
  private colors: number[] = [];
  private uvs: number[] = [];
  private color = new THREE.Color();

  /** A flat four-sided face. `u` and `v` say how many times a texture repeats. */
  private face(corners: number[][], normal: number[], u: number, v: number) {
    const uv = [[0, 0], [u, 0], [u, v], [0, v]];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.positions.push(...corners[i]!);
      this.normals.push(...normal);
      this.colors.push(this.color.r, this.color.g, this.color.b);
      this.uvs.push(...uv[i]!);
    }
  }

  sides(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number, size = 0) {
    this.color.set(color);
    const times = (n: number) => (size ? Math.max(1, Math.round(n / size)) : 1);
    const [u, w, v] = [times(x1 - x0), times(z1 - z0), times(y1 - y0)];
    this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], u, v);
    this.face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], u, v);
    this.face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], w, v);
    this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], w, v);
  }

  top(x0: number, x1: number, y: number, z0: number, z1: number, color: number) {
    this.color.set(color);
    this.face([[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]], [0, 1, 0], 1, 1);
  }

  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: number) {
    this.sides(x0, x1, y0, y1, z0, z1, color);
    this.top(x0, x1, y1, z0, z1, color);
  }

  mesh(map?: THREE.Texture): THREE.Mesh {
    const geometry = new THREE.BufferGeometry();
    const add = (name: string, values: number[], size: number) =>
      geometry.setAttribute(name, new THREE.Float32BufferAttribute(values, size));
    add('position', this.positions, 3);
    add('normal', this.normals, 3);
    add('color', this.colors, 3);
    add('uv', this.uvs, 2);
    return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, map: map ?? null }));
  }
}

/** Four by four windows on white, so the wall's own colour shows around them. */
function windowTexture(): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16; i++) {
    const x = (i % 4) * 64 + 14;
    const y = Math.floor(i / 4) * 64 + 10;
    g.fillStyle = '#ffffff';
    g.fillRect(x - 4, y - 4, 44, 50);
    g.fillStyle = [3, 6, 13].includes(i) ? '#ffe38a' : '#35607f';
    g.fillRect(x, y, 36, 42);
    g.fillStyle = '#ffffff55';
    g.fillRect(x, y, 14, 42);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(0.25, 0.25);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export interface World {
  group: THREE.Group;
  /** Shrinks the leaves of any tree between the camera and whatever it's looking at. */
  clearView(from: THREE.Vector3, to: { x: number; z: number }, dt: number): void;
}

export function createWorld(): World {
  const world = new THREE.Group();
  const ground = new Boxes();
  const walls = new Boxes();

  // Sea, then beach, then road, then everything that sits on it.
  ground.top(-900, 900, -1.2, -900, 900, 0x2fa9c9);
  const beach = LIMIT + 14;
  ground.box(-beach, beach, -1.3, -0.12, -beach, beach, 0xf5dfa9);
  const edge = LIMIT + 0.6;
  ground.box(-edge, edge, -0.12, 0, -edge, edge, 0x4c5566);
  for (const [x0, x1, z0, z1] of [
    [-edge, edge, edge, edge + 1], [-edge, edge, -edge - 1, -edge],
    [edge, edge + 1, -edge - 1, edge + 1], [-edge - 1, -edge, -edge - 1, edge + 1],
  ] as const) ground.box(x0, x1, -0.2, 1, z0, z1, 0xfff0d6);

  for (let i = 0; i < BLOCKS; i++) {
    for (let j = 0; j < BLOCKS; j++) {
      const x = (line(i) + line(i + 1)) / 2;
      const z = (line(j) + line(j + 1)) / 2;
      const out = BLOCK / 2;
      ground.box(x - out, x + out, 0, 0.05, z - out, z + out, 0xd9d3c7);
      const inner = out - 3;
      ground.top(x - inner, x + inner, 0.09, z - inner, z + inner, isPark(i, j) ? 0x7ccf6c : 0xbfb8ab);
    }
  }

  // Dashes down the middle of each street, and stripes where people cross.
  for (let i = 0; i < LINES; i++) {
    for (let j = 0; j < LINES; j++) {
      const road = (from: number, to: number, side0: number, side1: number, color: number) => {
        if (i < BLOCKS) ground.top(line(i) + from, line(i) + to, 0.05, line(j) + side0, line(j) + side1, color);
        if (j < BLOCKS) ground.top(line(i) + side0, line(i) + side1, 0.05, line(j) + from, line(j) + to, color);
      };
      for (let at = 13; at < 38; at += 4) road(at, at + 2, -0.12, 0.12, 0xffe28a);
      for (let side = -6; side < 6; side += 1.7) {
        road(ROAD / 2 + 0.6, ROAD / 2 + 3, side, side + 0.9, 0xeef2f5);
        road(BLOCK + ROAD / 2 - 3, BLOCK + ROAD / 2 - 0.6, side, side + 0.9, 0xeef2f5);
      }
    }
  }

  for (const s of solids) {
    if (s.h < 2) { // The fountain.
      ground.box(s.x0, s.x1, 0, s.h, s.z0, s.z1, 0xf3ead9);
      ground.top(s.x0 + 0.5, s.x1 - 0.5, s.h + 0.03, s.z0 + 0.5, s.z1 - 0.5, 0x5fd0ea);
      continue;
    }
    const color = WALLS[s.look % WALLS.length]!;
    walls.sides(s.x0, s.x1, 3.4, s.h, s.z0, s.z1, color, 3.4);
    ground.top(s.x0, s.x1, s.h, s.z0, s.z1, 0xe8e0d2);
    // Shops along the bottom, with an awning and a door on each side.
    const trim = WALLS[(s.look + 3) % WALLS.length]!;
    ground.sides(s.x0, s.x1, 0, 3.4, s.z0, s.z1, 0x4a6b86);
    ground.box(s.x0 - 0.5, s.x1 + 0.5, 2.9, 3.4, s.z0 - 0.5, s.z1 + 0.5, trim);
    ground.box(s.x0 - 0.15, s.x1 + 0.15, s.h - 0.5, s.h - 0.02, s.z0 - 0.15, s.z1 + 0.15, 0xfff6e6);
    const x = (s.x0 + s.x1) / 2;
    const z = (s.z0 + s.z1) / 2;
    ground.box(x - 0.9, x + 0.9, 0, 2.5, s.z0 - 0.08, s.z1 + 0.08, trim);
    ground.box(s.x0 - 0.08, s.x1 + 0.08, 0, 2.5, z - 0.9, z + 0.9, trim);
  }
  world.add(ground.mesh(), walls.mesh(windowTexture()));

  const trunk = new THREE.CylinderGeometry(0.22, 0.36, 2.6, 7).translate(0, 1.3, 0);
  const leaf = new THREE.IcosahedronGeometry(1.5, 1);
  const trunks = new THREE.InstancedMesh(trunk, new THREE.MeshLambertMaterial({ color: 0x9a6b48 }), trees.length);
  const leaves = new THREE.InstancedMesh(leaf, new THREE.MeshLambertMaterial(), trees.length * 3);
  const spot = new THREE.Object3D();
  const color = new THREE.Color();
  /** `full` goes from 1, a whole tree, down to 0, a bare trunk. */
  function placeLeaves(i: number, full: number) {
    const t = trees[i]!;
    [[0, 3.6, 0, 1], [0.9, 3, 0.4, 0.7], [-0.8, 3.1, -0.5, 0.75]].forEach(([x, y, z, size], n) => {
      spot.position.set(t.x + x! * t.size, y! * t.size, t.z + z! * t.size);
      spot.scale.setScalar(size! * t.size * full);
      spot.updateMatrix();
      leaves.setMatrixAt(i * 3 + n, spot.matrix);
    });
    leaves.instanceMatrix.needsUpdate = true;
  }
  trees.forEach((t, i) => {
    spot.position.set(t.x, 0, t.z);
    spot.scale.setScalar(t.size);
    spot.updateMatrix();
    trunks.setMatrixAt(i, spot.matrix);
    placeLeaves(i, 1);
    for (let n = 0; n < 3; n++) leaves.setColorAt(i * 3 + n, color.set(LEAVES[i % LEAVES.length]!));
  });
  const fullness = trees.map(() => 1);
  world.add(trunks, leaves);

  const sun = new THREE.DirectionalLight(0xfff3d6, 2.2);
  sun.position.set(60, 110, 35);
  world.add(new THREE.HemisphereLight(0xe8f9ff, 0xb9a98c, 2), sun);

  return {
    group: world,
    clearView(from, to, dt) {
      const dx = to.x - from.x;
      const dz = to.z - from.z;
      const length = Math.max(0.01, dx * dx + dz * dz);
      trees.forEach((t, i) => {
        const along = Math.min(1, Math.max(0, ((t.x - from.x) * dx + (t.z - from.z) * dz) / length));
        const away = Math.hypot(from.x + dx * along - t.x, from.z + dz * along - t.z);
        const wanted = away < 3 * t.size ? 0 : 1;
        const now = fullness[i]!;
        if (Math.abs(now - wanted) < 0.01) return;
        fullness[i] = now + (wanted - now) * (1 - Math.exp(-12 * dt));
        placeLeaves(i, fullness[i]!);
      });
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
    if (node instanceof THREE.InstancedMesh) node.dispose();
  });
}
