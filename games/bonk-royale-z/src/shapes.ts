import * as THREE from 'three';
import { litMaterial } from './lighting.ts';

/** The simplest shapes and shared paints. Low's models, and everything not yet in high poly, are built from these. */

export const ball = new THREE.SphereGeometry(1, 18, 14);
export const cube = new THREE.BoxGeometry(1, 1, 1);
export const rod = new THREE.CylinderGeometry(1, 1, 1, 12);
/** A smoother cylinder, for big round things. */
export const drum = new THREE.CylinderGeometry(1, 1, 1, 28);
export const capsule = new THREE.CapsuleGeometry(1, 1, 6, 12);
export const cone = new THREE.ConeGeometry(1, 1, 14);

export type Vec = [number, number, number];

const materials = new Map<string, THREE.MeshStandardMaterial>();
/** Slightly glossy paint, shared between everything of the same color. */
export function paint(color: THREE.ColorRepresentation, rough = 0.7, metal = 0, glow = 0): THREE.MeshStandardMaterial {
  const key = `${new THREE.Color(color).getHex()}/${rough}/${metal}/${glow}`;
  let material = materials.get(key);
  if (!material) {
    material = litMaterial({ color, roughness: rough, metalness: metal });
    if (glow) {
      material.emissive = new THREE.Color(color);
      material.emissiveIntensity = glow;
    }
    materials.set(key, material);
  }
  return material;
}

export function part(
  parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material,
  at: Vec, size: Vec, turn: Vec = [0, 0, 0],
): THREE.Mesh {
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.set(...at);
  mesh.scale.set(...size);
  mesh.rotation.set(...turn);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

export function pivot(parent: THREE.Object3D, ...at: Vec): THREE.Group {
  const group = new THREE.Group();
  group.position.set(...at);
  parent.add(group);
  return group;
}

/** Turned to lie along z. */
export const along: Vec = [Math.PI / 2, 0, 0];
