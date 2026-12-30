import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Small shapes that clothes and the cat are built from. */

export type Vec = readonly [number, number, number];
type Mat = THREE.Material;
const ZERO: Vec = [0, 0, 0];

function place(geometry: THREE.BufferGeometry, material: Mat, at: Vec, turn: Vec): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...at);
  mesh.rotation.set(...turn);
  return mesh;
}

export function group(...parts: THREE.Object3D[]): THREE.Group {
  const g = new THREE.Group();
  g.add(...parts);
  return g;
}

export function moved<T extends THREE.Object3D>(thing: T, at: Vec, turn: Vec = ZERO, scale = 1): T {
  thing.position.set(...at);
  thing.rotation.set(...turn);
  thing.scale.setScalar(scale);
  return thing;
}

/** Little balls, such as pearls and fluff, are drawn with fewer corners. */
export const ball = (m: Mat, [x, y, z]: Vec, at: Vec = ZERO, turn: Vec = ZERO) => {
  const size = Math.max(x, y, z);
  const [round, tall] = size < 0.08 ? [12, 8] : size < 0.11 ? [16, 11] : [24, 16];
  return place(new THREE.SphereGeometry(1, round, tall).scale(x, y, z), m, at, turn);
};

/**
 * Joins everything in here that shares a material into one mesh, which draws much faster. For things
 * whose pieces never move on their own.
 */
export function joined(thing: THREE.Object3D): THREE.Group {
  const holder = group(thing);
  holder.updateMatrixWorld(true);
  const byMaterial = new Map<Mat, THREE.BufferGeometry[]>();
  thing.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const shape = node.geometry as THREE.BufferGeometry;
    const geometry = (shape.index ? shape.toNonIndexed() : shape.clone()).applyMatrix4(node.matrixWorld);
    const list = byMaterial.get(node.material as Mat) ?? [];
    list.push(geometry);
    byMaterial.set(node.material as Mat, list);
    node.geometry.dispose();
  });
  return group(...[...byMaterial].map(([material, list]) => new THREE.Mesh(mergeGeometries(list), material)));
}

/** A ball with its top or bottom cut off. `from` and `to` go from 0 at the top to 1 at the bottom. */
export const bowl = (m: Mat, [x, y, z]: Vec, from: number, to: number, at: Vec = ZERO, turn: Vec = ZERO) =>
  place(new THREE.SphereGeometry(1, 28, 16, 0, Math.PI * 2, from * Math.PI, (to - from) * Math.PI).scale(x, y, z), m, at, turn);

export const rod = (m: Mat, top: number, bottom: number, height: number, at: Vec = ZERO, turn: Vec = ZERO, sides = 20) =>
  place(new THREE.CylinderGeometry(top, bottom, height, sides), m, at, turn);

export const cone = (m: Mat, r: number, height: number, at: Vec = ZERO, turn: Vec = ZERO, sides = 18) =>
  place(new THREE.ConeGeometry(r, height, sides), m, at, turn);

/** Lies flat, round the y axis, unless turned. */
export const ring = (m: Mat, r: number, thick: number, at: Vec = ZERO, turn: Vec = ZERO, arc = Math.PI * 2) =>
  place(new THREE.TorusGeometry(r, thick, 10, 32, arc).rotateX(Math.PI / 2), m, at, turn);

export const box = (m: Mat, [x, y, z]: Vec, at: Vec = ZERO, turn: Vec = ZERO) => place(new THREE.BoxGeometry(x, y, z), m, at, turn);

export const gem = (m: Mat, r: number, at: Vec = ZERO, turn: Vec = ZERO) => place(new THREE.OctahedronGeometry(r), m, at, turn);

export const tube = (m: Mat, points: readonly Vec[], r: number) =>
  new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), points.length * 6, r, 8), m);

function flat(m: Mat, shape: THREE.Shape, thick: number, at: Vec, turn: Vec) {
  const bevel = Math.min(0.02, thick / 2);
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 8 });
  return place(geometry.translate(0, 0, -thick / 2), m, at, turn);
}

/** Cut from flat stuff: a list of corners, facing +z. */
export function cutout(m: Mat, corners: readonly (readonly [number, number])[], thick: number, at: Vec = ZERO, turn: Vec = ZERO) {
  return flat(m, new THREE.Shape(corners.map(([x, y]) => new THREE.Vector2(x, y))), thick, at, turn);
}

export function star(m: Mat, r: number, at: Vec = ZERO, turn: Vec = ZERO, inner = 0.48, thick = r * 0.3) {
  const corners = Array.from({ length: 10 }, (_, i) => {
    const size = i % 2 ? r * inner : r;
    const a = (i * Math.PI) / 5 + Math.PI / 2;
    return [Math.cos(a) * size, Math.sin(a) * size] as const;
  });
  return cutout(m, corners, thick, at, turn);
}

/** A scallop shell standing up, facing +z, with ribs in two colors. */
export function scallop(a: Mat, b: Mat, size: number, at: Vec = ZERO, turn: Vec = ZERO): THREE.Group {
  const g = new THREE.Group();
  for (let i = -3; i <= 3; i++) {
    const lean = i * 0.33;
    const long = size * (0.52 - Math.abs(i) * 0.03);
    g.add(ball(i % 2 ? b : a, [size * 0.13, long, size * 0.12], [Math.sin(lean) * long, Math.cos(lean) * long - size * 0.45, -Math.abs(i) * size * 0.015], [0, 0, -lean]));
  }
  g.add(ball(b, [size * 0.24, size * 0.12, size * 0.13], [0, -size * 0.45, 0]));
  return moved(g, at, turn);
}

/** A bow, facing +z. */
export function bow(m: Mat, knot: Mat, size: number, at: Vec = ZERO, turn: Vec = ZERO): THREE.Group {
  const g = new THREE.Group();
  for (const side of [-1, 1]) {
    const loop = cone(m, size * 0.5, size * 0.85, [side * size * 0.45, 0, 0], [0, 0, side * (Math.PI / 2)]);
    loop.scale.z = 0.45;
    const end = cone(m, size * 0.24, size * 0.75, [side * size * 0.28, -size * 0.5, 0], [0, 0, side * 0.45]);
    end.scale.z = 0.4;
    g.add(loop, end);
  }
  g.add(ball(knot, [size * 0.2, size * 0.22, size * 0.2], [0, 0, 0.02]));
  return moved(g, at, turn);
}

export function flower(petal: Mat, middle: Mat, size: number, at: Vec = ZERO, turn: Vec = ZERO): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const a = (i * Math.PI * 2) / 5 + Math.PI / 2;
    g.add(ball(petal, [size * 0.34, size * 0.34, size * 0.14], [Math.cos(a) * size * 0.42, Math.sin(a) * size * 0.42, 0]));
  }
  g.add(ball(middle, [size * 0.26, size * 0.26, size * 0.2], [0, 0, size * 0.06]));
  return moved(g, at, turn);
}

/** A friendly skull, facing +z. */
export function skull(bone: Mat, hole: Mat, size: number, at: Vec = ZERO, turn: Vec = ZERO): THREE.Group {
  const g = group(
    ball(bone, [size * 0.5, size * 0.44, size * 0.25], [0, size * 0.1, 0]),
    box(bone, [size * 0.46, size * 0.3, size * 0.25], [0, -size * 0.32, 0]),
  );
  for (const side of [-1, 1]) {
    g.add(ball(hole, [size * 0.14, size * 0.16, size * 0.1], [side * size * 0.2, size * 0.06, size * 0.2]));
    g.add(ball(bone, [size * 0.11, size * 0.16, size * 0.06], [side * size * 0.24, size * 0.56, -0.01]));
  }
  return moved(g, at, turn);
}

/** Frees everything under here. Materials are left alone unless asked, since `Paints` shares them. */
export function disposeAll(root: THREE.Object3D, materials = false) {
  root.traverse((node) => {
    const { geometry, material } = node as THREE.Mesh;
    if (!(node instanceof THREE.Sprite)) geometry?.dispose();
    if (!materials || !material) return;
    for (const m of [material].flat()) {
      (m as THREE.MeshBasicMaterial).map?.dispose();
      m.dispose();
    }
  });
}
