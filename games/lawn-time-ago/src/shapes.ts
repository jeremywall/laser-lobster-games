import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * What all the models have in common: simple shapes, joined into one with the colors painted on,
 * so each thing is a single draw. Copied from Tiny Kaiju, with rounder things made of fewer pieces.
 */

export type Vec = readonly [number, number, number];

const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
const ball = new THREE.SphereGeometry(1, 10, 8).toNonIndexed();
const lump = new THREE.IcosahedronGeometry(1, 1);
const tubes = new Map<string, THREE.BufferGeometry>();
/** A cylinder 1 tall. `top` is how wide it is at the top (0 for a cone), and `sides` how many it has. */
function tube(top: number, sides: number): THREE.BufferGeometry {
  const key = `${top} ${sides}`;
  let shape = tubes.get(key);
  if (!shape) tubes.set(key, shape = new THREE.CylinderGeometry(top, 1, 1, sides).toNonIndexed());
  return shape;
}

const pose = new THREE.Object3D();

/** Collects colored shapes, and joins them into one. */
export class Sculpture {
  private parts: THREE.BufferGeometry[] = [];

  add(shape: THREE.BufferGeometry, color: THREE.ColorRepresentation, at: Vec, size: Vec = [1, 1, 1], turn: Vec = [0, 0, 0]): this {
    const part = shape.index ? shape.toNonIndexed() : shape.clone();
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
  /** A faceted lump, for leaves and rocks. */
  lump(color: THREE.ColorRepresentation, at: Vec, size: Vec, turn?: Vec): this { return this.add(lump, color, at, size, turn); }
  /** Standing up: `size` is its radius, height and radius. */
  tube(color: THREE.ColorRepresentation, at: Vec, size: Vec, { top = 1, sides = 10, turn }: { top?: number; sides?: number; turn?: Vec } = {}): this {
    return this.add(tube(top, sides), color, at, size, turn);
  }
  ring(color: THREE.ColorRepresentation, at: Vec, radius: number, thick: number, turn?: Vec): this {
    return this.add(new THREE.TorusGeometry(radius, thick, 6, 16), color, at, [1, 1, 1], turn);
  }

  shape(): THREE.BufferGeometry {
    const shape = mergeGeometries(this.parts);
    for (const part of this.parts) part.dispose();
    this.parts = [];
    return shape;
  }
  mesh(): THREE.Mesh {
    const mesh = new THREE.Mesh(this.shape(), paint());
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  }
}

/** The colors are in the shape itself. */
export const paint = () => new THREE.MeshLambertMaterial({ vertexColors: true });

/** Repeatable random numbers, so everyone's scenery is the same. */
export function dice(seed: number): () => number {
  let n = seed;
  return () => ((n = (n * 1664525 + 1013904223) % 4294967296) / 4294967296);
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

/** Words that float over a mower or a spot, on a `plate` with an `edge` if they're given. `userData.wide` is its width for a height of 1. */
export function createLabel(text: string, color: string, plate?: string, edge?: string): THREE.Sprite {
  const font = '800 44px "Nunito Variable", "Nunito", system-ui, sans-serif';
  const measure = document.createElement('canvas').getContext('2d')!;
  measure.font = font;
  const width = Math.ceil(measure.measureText(text).width) + 40;
  const map = picture(width, 68, (g) => {
    if (plate) {
      g.fillStyle = plate;
      g.beginPath();
      g.roundRect(2, 2, width - 4, 64, 30);
      g.fill();
      if (edge) {
        g.strokeStyle = edge;
        g.lineWidth = 5;
        g.beginPath();
        g.roundRect(4.5, 4.5, width - 9, 59, 28);
        g.stroke();
      }
    }
    g.font = font;
    g.textBaseline = 'middle';
    g.textAlign = 'center';
    g.lineJoin = 'round';
    g.lineWidth = 12;
    g.strokeStyle = '#1c2b1a';
    if (!plate) g.strokeText(text, width / 2, 36);
    g.fillStyle = color;
    g.fillText(text, width / 2, 36);
  });
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, depthTest: false, transparent: true, fog: false }));
  label.userData.wide = width / 68;
  label.renderOrder = 10;
  return label;
}

/** Frees everything these use on the graphics card. */
export function disposeAll(root: THREE.Object3D): void {
  root.traverse((node) => {
    const { geometry, material } = node as Partial<THREE.Mesh>;
    if (!(node instanceof THREE.Sprite)) geometry?.dispose();
    for (const m of material ? [material].flat() : []) {
      (m as THREE.MeshLambertMaterial).map?.dispose();
      m.dispose();
    }
    if (node instanceof THREE.InstancedMesh) node.dispose();
  });
}
