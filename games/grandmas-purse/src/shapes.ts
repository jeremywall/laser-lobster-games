import * as THREE from 'three';
import type { Face } from './faces.ts';

/** What the items' models have in common: simple shapes, stuff to make them of, and how they're posed. */

export type Vec = [number, number, number];

export const ball = new THREE.SphereGeometry(1, 24, 18);

export function part(parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material | THREE.Material[], at: Vec, size: Vec = [1, 1, 1]): THREE.Mesh {
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.set(...at);
  mesh.scale.set(...size);
  parent.add(mesh);
  return mesh;
}

export const matte = (color: number) => new THREE.MeshLambertMaterial({ color });
export const shiny = (color: number, glow = 0x000000) => new THREE.MeshPhongMaterial({ color, emissive: glow, specular: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.4).multiplyScalar(0.45), shininess: 50 });

export interface Pose {
  /** How far it's gone along the ground, in meters, which rolls or topples it. */
  gone: number;
  /** 0 is still and 1 is top speed. */
  pace: number;
  /** Seconds, for things that wobble. */
  time: number;
  /** Which way round the camera is (see view.ts). */
  turn: number;
  /** Its trick is on. */
  trick: boolean;
  /** A smaller purse with somebody in it. */
  full: boolean;
}

export interface Model {
  /** Turns to face the way it goes. */
  body: THREE.Group;
  faces: Face[];
  /** Bits that don't count toward how big it is in its picture. */
  extras?: THREE.Object3D[];
  /** `yaw` is which way it's going. */
  pose(p: Pose, yaw: number): void;
}

/** A paper texture, painted by `draw`. */
export function paper(width: number, height: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d')!);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

/** See-through plastic or glass. */
export const glassy = (color: number, opacity: number, glow = 0x000000) =>
  new THREE.MeshPhongMaterial({ color, emissive: glow, transparent: true, opacity, specular: 0xffffff, shininess: 90, depthWrite: false });

/** Flat things are a thin line from the side, so they only turn a little away from the camera. This undoes the rest of `yaw`. */
export const facingCamera = (yaw: number, turn: number) => Math.sin(yaw - turn) * 0.55 - (yaw - turn);
