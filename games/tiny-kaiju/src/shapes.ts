import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** What all the models have in common: simple shapes, joined into one with the colors painted on, so each thing is a single draw. */

export type Vec = readonly [number, number, number];

/** Everything built with `Sculpture` shares this. Its colors are in the shape itself. */
export const painted = new THREE.MeshLambertMaterial({ vertexColors: true });

const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
const ball = new THREE.SphereGeometry(1, 16, 12).toNonIndexed();
const round = new Map<string, THREE.BufferGeometry>();
/** A cylinder 1 m tall. `top` is how wide it is at the top (0 for a cone), and `sides` how many it has. */
function tube(top: number, sides: number): THREE.BufferGeometry {
  const key = `${top} ${sides}`;
  let shape = round.get(key);
  if (!shape) round.set(key, shape = new THREE.CylinderGeometry(top, 1, 1, sides).toNonIndexed());
  return shape;
}

/** A tent shape: `w` by `d` at the bottom, with its ridge along the longer way unless `across` says otherwise. */
function tent(w: number, h: number, d: number, across: boolean): THREE.BufferGeometry {
  const [x, z] = [w / 2, d / 2];
  const flat = across ? [[-x, 0, -z], [-x, 0, z], [x, 0, z], [x, 0, -z], [0, h, -z], [0, h, z]] : [[-x, 0, z], [x, 0, z], [x, 0, -z], [-x, 0, -z], [-x, h, 0], [x, h, 0]];
  const faces = [0, 1, 5, 0, 5, 4, 2, 3, 4, 2, 4, 5, 1, 2, 5, 3, 0, 4, 0, 2, 1, 0, 3, 2];
  const shape = new THREE.BufferGeometry();
  const points = faces.flatMap((i) => (across ? flat[i]! : flat[i]!));
  shape.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  shape.computeVertexNormals();
  return shape;
}

const pose = new THREE.Object3D();

/** Collects colored shapes, and joins them into one. */
export class Sculpture {
  private parts: THREE.BufferGeometry[] = [];

  add(shape: THREE.BufferGeometry, color: THREE.ColorRepresentation, at: Vec, size: Vec = [1, 1, 1], turn: Vec = [0, 0, 0]): this {
    const part = (shape.index ? shape.toNonIndexed() : shape.clone());
    for (const name of Object.keys(part.attributes)) if (name !== 'position' && name !== 'normal') part.deleteAttribute(name);
    pose.position.set(...at);
    pose.scale.set(...size);
    pose.rotation.set(...turn);
    pose.updateMatrix();
    part.applyMatrix4(pose.matrix);
    const { r, g, b } = new THREE.Color(color);
    const count = part.getAttribute('position').count;
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
    part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    this.parts.push(part);
    return this;
  }
  box(color: THREE.ColorRepresentation, at: Vec, size: Vec, turn?: Vec): this { return this.add(box, color, at, size, turn); }
  ball(color: THREE.ColorRepresentation, at: Vec, size: Vec, turn?: Vec): this { return this.add(ball, color, at, size, turn); }
  /** Standing up: `size` is its radius, height and radius. */
  tube(color: THREE.ColorRepresentation, at: Vec, size: Vec, { top = 1, sides = 14, turn }: { top?: number; sides?: number; turn?: Vec } = {}): this {
    return this.add(tube(top, sides), color, at, size, turn);
  }
  tent(color: THREE.ColorRepresentation, at: Vec, [w, h, d]: Vec, across = w < d): this { return this.add(tent(w, h, d, across), color, at); }
  ring(color: THREE.ColorRepresentation, at: Vec, radius: number, thick: number, turn?: Vec): this {
    return this.add(new THREE.TorusGeometry(radius, thick, 8, 18), color, at, [1, 1, 1], turn);
  }

  shape(): THREE.BufferGeometry {
    const shape = mergeGeometries(this.parts);
    for (const part of this.parts) part.dispose();
    this.parts = [];
    return shape;
  }
  mesh(material: THREE.Material = painted): THREE.Mesh {
    const mesh = new THREE.Mesh(this.shape(), material);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

/** A texture painted by `draw`. */
export function picture(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** Words that float over the table and stay the same size on screen (see `sizeLabel`). */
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
  g.strokeStyle = '#16232b';
  g.strokeText(text, 18, 34);
  g.fillStyle = color;
  g.fillText(text, 18, 34);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false }));
  label.userData.wide = canvas.width / canvas.height;
  label.renderOrder = 10;
  return label;
}

/** `tall` is a share of the screen's height, as three.js measures it: see `View.label` in view.ts. */
export function sizeLabel(label: THREE.Sprite, tall: number): void {
  label.scale.set(tall * (label.userData.wide as number), tall, 1);
}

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
