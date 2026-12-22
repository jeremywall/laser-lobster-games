import * as THREE from 'three';

/** Small helpers for building things out of simple shapes. */

export type Vec = [number, number, number];

export const ball = new THREE.SphereGeometry(1, 18, 14);
export const box = new THREE.BoxGeometry(1, 1, 1);
export const tube = new THREE.CylinderGeometry(1, 1, 1, 14);
export const cone = new THREE.ConeGeometry(1, 1, 14);
const disc = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);

export const paint = (color: THREE.ColorRepresentation) => new THREE.MeshLambertMaterial({ color });

export function part(parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, at: Vec, size: Vec): THREE.Mesh {
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.set(...at);
  mesh.scale.set(...size);
  parent.add(mesh);
  return mesh;
}

export function pivot(parent: THREE.Object3D, ...at: Vec): THREE.Group {
  const group = new THREE.Group();
  group.position.set(...at);
  parent.add(group);
  return group;
}

/** A soft dark spot on the floor under something. */
export function createBlob(size: number): THREE.Mesh {
  const blob = new THREE.Mesh(disc, new THREE.MeshBasicMaterial({ color: 0x2b1608, transparent: true, opacity: 0.28, depthWrite: false }));
  blob.scale.setScalar(size);
  blob.renderOrder = 2;
  return blob;
}

/** A picture drawn on a canvas, to put on something. */
export function drawn(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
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
