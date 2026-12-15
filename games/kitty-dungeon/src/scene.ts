import * as THREE from 'three';
import { drawSitting } from './kitten.ts';
import { BLOCK, isWall, WALL_HEIGHT } from './maze.ts';
import type { Maze } from './maze.ts';
import type { KittenLook } from './shared.ts';

/** Builds the things in the dungeon. Everything faces +z, like the players. */

export const DARK = 0x05030a;

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  draw(canvas.getContext('2d')!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

/** A pseudo-random number from a position, so textures come out the same every time. */
const hash = (n: number) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};

/** Old purple stone bricks, with the odd scratch where a kitten sharpened its claws. */
function brickTexture() {
  return canvasTexture(256, (g) => {
    g.fillStyle = '#2a2233';
    g.fillRect(0, 0, 256, 256);
    for (let row = 0; row < 8; row++) {
      const shift = row % 2 ? 32 : 0;
      for (let col = -1; col < 4; col++) {
        const x = col * 64 + shift;
        const y = row * 32;
        const v = hash(row * 13 + col * 7);
        g.fillStyle = `hsl(${262 + v * 20}, ${14 + v * 10}%, ${34 + v * 14}%)`;
        g.fillRect(x + 3, y + 3, 58, 26);
        g.fillStyle = '#ffffff14';
        g.fillRect(x + 3, y + 3, 58, 4);
      }
    }
    g.strokeStyle = '#00000055';
    g.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      g.beginPath();
      g.moveTo(170 + i * 9, 150);
      g.lineTo(160 + i * 9, 190);
      g.stroke();
    }
  });
}

function floorTexture() {
  return canvasTexture(256, (g) => {
    g.fillStyle = '#1d1824';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++) {
      const v = hash(i + 50);
      g.fillStyle = `hsl(${250 + v * 30}, 12%, ${26 + v * 10}%)`;
      g.fillRect((i % 2) * 128 + 4, Math.floor(i / 2) * 128 + 4, 120, 120);
    }
  });
}

function ceilingTexture() {
  return canvasTexture(128, (g) => {
    g.fillStyle = '#120e18';
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#1c1624';
    g.fillRect(6, 6, 116, 116);
  });
}

/** Sunshine and grass, seen through the way out. */
function outsideTexture() {
  const texture = canvasTexture(256, (g) => {
    const sky = g.createLinearGradient(0, 0, 0, 256);
    sky.addColorStop(0, '#8fe3ff');
    sky.addColorStop(0.65, '#fff4c2');
    g.fillStyle = sky;
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#ffe14d';
    g.beginPath();
    g.arc(180, 70, 34, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#6fd36b';
    g.beginPath();
    g.moveTo(0, 190);
    g.quadraticCurveTo(128, 150, 256, 185);
    g.lineTo(256, 256);
    g.lineTo(0, 256);
    g.fill();
  });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

/** A soft round glow, for lanterns. */
export function glowTexture() {
  const texture = canvasTexture(64, (g) => {
    const glow = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    glow.addColorStop(0, '#ffffffff');
    glow.addColorStop(0.25, '#ffffffaa');
    glow.addColorStop(1, '#ffffff00');
    g.fillStyle = glow;
    g.fillRect(0, 0, 64, 64);
  });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

/** A paw print, for marking where you've been. */
function pawTexture() {
  const texture = canvasTexture(64, (g) => {
    g.fillStyle = '#fff';
    g.beginPath();
    g.ellipse(32, 40, 13, 11, 0, 0, Math.PI * 2);
    g.fill();
    for (const [x, y] of [[16, 24], [26, 15], [38, 15], [48, 24]] as const) {
      g.beginPath();
      g.ellipse(x, y, 5, 6, 0, 0, Math.PI * 2);
      g.fill();
    }
  });
  texture.wrapS = texture.wrapT = THREE.ClampToEdgeWrapping;
  return texture;
}

/** The walls, floor and ceiling as three meshes, with only the wall faces you could ever see. */
export function createMaze(maze: Maze): THREE.Group {
  const group = new THREE.Group();
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const quad = (corners: number[][], normal: number[]) => {
    const uv = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      positions.push(...corners[i]!);
      normals.push(...normal);
      uvs.push(...uv[i]!);
    }
  };
  const H = WALL_HEIGHT;
  for (let bz = 0; bz < maze.grid; bz++) {
    for (let bx = 0; bx < maze.grid; bx++) {
      if (isWall(maze, bx, bz)) continue;
      const x0 = bx * BLOCK;
      const x1 = x0 + BLOCK;
      const z0 = bz * BLOCK;
      const z1 = z0 + BLOCK;
      // Each wall face looks into this floor block. The way out has no wall beyond it.
      const out = bx === maze.exit[0] && bz === maze.exit[1];
      if (isWall(maze, bx + 1, bz) && !(out && bx + 1 >= maze.grid)) quad([[x1, 0, z0], [x1, 0, z1], [x1, H, z1], [x1, H, z0]], [-1, 0, 0]);
      if (isWall(maze, bx - 1, bz) && !(out && bx === 0)) quad([[x0, 0, z1], [x0, 0, z0], [x0, H, z0], [x0, H, z1]], [1, 0, 0]);
      if (isWall(maze, bx, bz + 1) && !(out && bz + 1 >= maze.grid)) quad([[x1, 0, z1], [x0, 0, z1], [x0, H, z1], [x1, H, z1]], [0, 0, -1]);
      if (isWall(maze, bx, bz - 1) && !(out && bz === 0)) quad([[x0, 0, z0], [x1, 0, z0], [x1, H, z0], [x0, H, z0]], [0, 0, 1]);
    }
  }
  const walls = new THREE.BufferGeometry();
  walls.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  walls.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  walls.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  group.add(new THREE.Mesh(walls, new THREE.MeshLambertMaterial({ map: brickTexture() })));

  const span = maze.grid * BLOCK;
  const floorMap = floorTexture();
  floorMap.repeat.set(maze.grid, maze.grid);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(span, span).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: floorMap }));
  floor.position.set(span / 2, 0, span / 2);
  const ceilingMap = ceilingTexture();
  ceilingMap.repeat.set(maze.grid, maze.grid);
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(span, span).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ map: ceilingMap }));
  ceiling.position.set(span / 2, H, span / 2);
  group.add(floor, ceiling);
  group.add(createWayOut(maze));
  return group;
}

/** Daylight at the end of a corridor: a bright doorway that shows through the dark. */
function createWayOut(maze: Maze): THREE.Group {
  const group = new THREE.Group();
  const [ex, ez] = maze.exit;
  // Which way is outside.
  const dx = ex === 0 ? -1 : ex === maze.grid - 1 ? 1 : 0;
  const dz = dx !== 0 ? 0 : ez === 0 ? -1 : 1;
  const cx = (ex + 0.5) * BLOCK;
  const cz = (ez + 0.5) * BLOCK;
  const door = new THREE.Mesh(
    new THREE.PlaneGeometry(BLOCK, WALL_HEIGHT),
    new THREE.MeshBasicMaterial({ map: outsideTexture(), fog: false }),
  );
  door.position.set(cx + (dx * BLOCK) / 2, WALL_HEIGHT / 2, cz + (dz * BLOCK) / 2);
  door.rotation.y = Math.atan2(-dx, -dz);
  const light = new THREE.PointLight(0xfff1c4, 30, 14, 1.4);
  light.position.set(cx, WALL_HEIGHT * 0.7, cz);
  group.add(door, light);
  return group;
}

export function createKitten(look: KittenLook): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 160;
  drawSitting(canvas, look);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, color: 0xd8c8c0 }));
  sprite.scale.set(0.9, 0.9 * (160 / 128), 1);
  sprite.position.y = 0.56;
  return sprite;
}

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
  g.strokeStyle = '#05030a';
  g.strokeText(text, 18, 34);
  g.fillStyle = color;
  g.fillText(text, 18, 34);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, fog: false }));
  label.scale.set((0.04 * canvas.width) / canvas.height, 0.04, 1);
  return label;
}

const SKIN = [0xf2c9a1, 0x8d5a3b, 0xd9a272, 0x5f3b28, 0xffdcc0, 0xb97a50];

export interface Explorer {
  group: THREE.Group;
  /** Where the lantern hangs, so a light can follow it. */
  lantern: THREE.Object3D;
  pose(walked: number, glow: boolean, startled: boolean, time: number): void;
}

/** A little explorer in a hood with kitty ears, carrying a lantern. */
export function createExplorer(color: string, look: number, name: string, glow: THREE.Texture): Explorer {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);
  const cloak = new THREE.MeshLambertMaterial({ color });
  const skin = new THREE.MeshLambertMaterial({ color: SKIN[look % SKIN.length]! });
  const dark = new THREE.MeshBasicMaterial({ color: 0x14101a });
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    body.add(mesh);
    return mesh;
  };
  add(new THREE.ConeGeometry(0.42, 1.05, 14), cloak, 0, 0.55, 0);
  add(new THREE.SphereGeometry(0.3, 16, 12), cloak, 0, 1.15, 0);
  add(new THREE.SphereGeometry(0.23, 16, 12), skin, 0, 1.13, 0.12);
  for (const side of [-1, 1]) {
    add(new THREE.SphereGeometry(0.04, 8, 6), dark, side * 0.08, 1.17, 0.33);
    const ear = add(new THREE.ConeGeometry(0.1, 0.22, 4), cloak, side * 0.17, 1.42, 0);
    ear.rotation.z = -side * 0.35;
  }
  const lantern = new THREE.Group();
  lantern.position.set(0.32, 0.7, 0.28);
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffd27a }));
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glow, color: 0xffb347, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  }));
  lantern.add(flame, halo);
  body.add(lantern);

  const label = createLabel(name, color);
  label.position.y = 1.85;
  const shout = createLabel('!', '#ffe14d');
  shout.position.y = 2.2;
  group.add(label, shout);

  return {
    group,
    lantern,
    pose(walked, glowing, startled, time) {
      body.position.y = Math.abs(Math.sin(walked * 2.2)) * 0.06 + (startled ? Math.abs(Math.sin(time * 18)) * 0.12 : 0);
      lantern.rotation.z = Math.sin(walked * 2.2) * 0.2;
      const size = (glowing ? 1.6 : 0.75) * (1 + Math.sin(time * 9 + look) * 0.06);
      halo.scale.set(size, size, 1);
      shout.visible = startled;
    },
  };
}

/** Paw prints that glow faintly on the floor wherever you've walked, so you know where you've been. */
export function createPawPrints(count: number) {
  const mesh = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.34, 0.34).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: pawTexture(), color: 0x6ee7d8, transparent: true, opacity: 0.55, depthWrite: false }),
    count,
  );
  mesh.count = 0;
  mesh.frustumCulled = false;
  const spot = new THREE.Object3D();
  let next = 0;
  let left = false;
  return {
    mesh,
    add(x: number, z: number, yaw: number) {
      left = !left;
      const side = left ? 0.12 : -0.12;
      spot.position.set(x + Math.cos(yaw) * side, 0.02, z - Math.sin(yaw) * side);
      spot.rotation.set(0, yaw + Math.PI, 0);
      spot.updateMatrix();
      mesh.setMatrixAt(next % count, spot.matrix);
      next++;
      mesh.count = Math.min(next, count);
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

export function disposeAll(root: THREE.Object3D): void {
  root.traverse((node) => {
    const { geometry, material } = node as Partial<THREE.Mesh>;
    geometry?.dispose();
    for (const m of material ? [material].flat() : []) {
      (m as THREE.MeshBasicMaterial).map?.dispose();
      m.dispose();
    }
    if (node instanceof THREE.InstancedMesh) node.dispose();
  });
}
