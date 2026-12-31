import * as THREE from 'three';
import type { Detail } from './detail.ts';
import { clayMaterial, lightShadow, shadowOf, trianglesOf } from './sculpt.ts';

/**
 * Lots of the same small thing drawn at once: the gnomes, the chickens and their eggs. Each version
 * (see detail.ts) is one draw however many there are, so a few near you can be in full and the rest
 * lighter. Which one gets which is up to `crowdDetail`.
 */
export interface Crowd {
  /** Starts this frame's crowd off empty. */
  start(): void;
  /** Adds one, in this version, and in its own color if it has one. */
  put(version: Detail, matrix: THREE.Matrix4, color?: THREE.Color): void;
  /** That was all of them. */
  done(): void;
  /** How many triangles one takes in this version, with its shadow. */
  cost(version: Detail): number;
}

/** `shape` makes a version's shape, the first time there's one of it. `look` is what the simple ones are painted with. There are `most` at most. */
export function createCrowd(parent: THREE.Object3D, shape: (version: Detail) => THREE.BufferGeometry, look: THREE.Material, most: number, { shadow = false, colored = false } = {}): Crowd {
  const shapes = new Map<Detail, THREE.BufferGeometry>();
  const meshes = new Map<Detail, THREE.InstancedMesh>();
  const shapeOf = (version: Detail) => {
    let g = shapes.get(version);
    if (!g) shapes.set(version, g = shape(version));
    return g;
  };
  const meshOf = (version: Detail) => {
    let mesh = meshes.get(version);
    if (!mesh) {
      mesh = lightShadow(new THREE.InstancedMesh(shapeOf(version), version === 'simple' ? look : clayMaterial(), Math.max(1, most)));
      if (colored) mesh.setColorAt(0, new THREE.Color());
      mesh.count = 0;
      mesh.castShadow = shadow;
      mesh.frustumCulled = false;
      meshes.set(version, mesh);
      parent.add(mesh);
    }
    return mesh;
  };
  return {
    start() {
      for (const mesh of meshes.values()) mesh.count = 0;
    },
    put(version, matrix, color) {
      const mesh = meshOf(version);
      if (mesh.count >= most) return;
      if (color) mesh.setColorAt(mesh.count, color);
      mesh.setMatrixAt(mesh.count++, matrix);
    },
    done() {
      for (const mesh of meshes.values()) {
        mesh.visible = mesh.count > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    },
    cost(version) {
      const g = shapeOf(version);
      return trianglesOf(g) + (shadow ? shadowOf(g) : 0);
    },
  };
}
