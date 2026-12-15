import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** People, motorcycles, and cars, built from simple shapes. They all face +z. */

const SKIN = [0xf2c9a1, 0x8d5a3b, 0xd9a272, 0x5f3b28, 0xffdcc0, 0xb97a50];
const HAIR = [0x3a2618, 0x15120f, 0xd9a13b, 0x2b1a12, 0xb5502a];
const CAR_COLORS = [0xff5f56, 0xffd23d, 0x4ea3ff, 0xffffff, 0x58c98b, 0xb07cff, 0xff9447];

const ball = new THREE.SphereGeometry(1, 16, 12);
const cube = new THREE.BoxGeometry(1, 1, 1);
const rod = new THREE.CylinderGeometry(1, 1, 1, 8);
const wheel = new THREE.CylinderGeometry(1, 1, 1, 16).rotateZ(Math.PI / 2);
const tyre = new THREE.TorusGeometry(0.36, 0.13, 8, 18).rotateY(Math.PI / 2);
const smile = new THREE.TorusGeometry(1, 0.2, 6, 12, Math.PI).rotateZ(Math.PI);

type Vec = [number, number, number];
const paint = (color: THREE.ColorRepresentation) => new THREE.MeshLambertMaterial({ color });

function part(
  parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material,
  at: Vec, size: Vec, turn: Vec = [0, 0, 0],
): THREE.Mesh {
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.set(...at);
  mesh.scale.set(...size);
  mesh.rotation.set(...turn);
  parent.add(mesh);
  return mesh;
}

function pivot(parent: THREE.Object3D, ...at: Vec): THREE.Group {
  const group = new THREE.Group();
  group.position.set(...at);
  parent.add(group);
  return group;
}

export interface Pose {
  /** How far they've walked, which swings their legs. */
  stride: number;
  /** 0 is standing still and 1 is running. */
  pace: number;
  riding: boolean;
  bonking: boolean;
  flying: boolean;
}

export interface PersonModel { group: THREE.Group; pose(p: Pose): void }

/** `look` picks their skin and hair. Give an `allOver` colour to make a statue instead. */
export function createPerson(color: string | number, look: number, allOver?: number): PersonModel {
  const group = new THREE.Group();
  const shade = (own: THREE.ColorRepresentation) => paint(allOver ?? own);
  const shirt = shade(color);
  const skin = shade(SKIN[look % SKIN.length]!);
  const hair = shade(HAIR[look % HAIR.length]!);
  const jeans = shade(0x34507a);
  const shoes = shade(0xf5f5f5);
  const black = shade(0x14202b);

  part(group, ball, shirt, [0, 1.06, 0], [0.34, 0.42, 0.24]);
  // A stripe, so a shirt never looks like skin.
  part(group, rod, shoes, [0, 1.08, 0], [0.375, 0.12, 0.272]);
  part(group, ball, jeans, [0, 0.76, 0], [0.29, 0.18, 0.23]);
  part(group, rod, skin, [0, 1.46, 0], [0.1, 0.16, 0.1]);

  const head = pivot(group, 0, 1.76, 0);
  part(head, ball, skin, [0, 0, 0], [0.31, 0.33, 0.3]);
  for (const side of [-1, 1]) {
    part(head, ball, black, [side * 0.11, 0.03, 0.28], [0.045, 0.065, 0.03]);
    part(head, ball, skin, [side * 0.31, -0.02, 0], [0.05, 0.08, 0.06]);
  }
  part(head, ball, skin, [0, -0.05, 0.31], [0.045, 0.045, 0.045]);
  part(head, smile, black, [0, -0.12, 0.275], [0.09, 0.06, 0.06], [0.35, 0, 0]);

  const hairdo = pivot(head, 0, 0, 0);
  part(hairdo, ball, hair, [0, 0.11, -0.05], [0.34, 0.28, 0.32]);
  if (look % 3 === 1) part(hairdo, ball, hair, [0, 0.08, -0.4], [0.12, 0.26, 0.12], [0.5, 0, 0]); // A ponytail.
  if (look % 3 === 2) for (const x of [-0.14, 0, 0.14]) part(hairdo, ball, hair, [x, 0.36, 0.02], [0.08, 0.15, 0.1]);

  const helmet = pivot(head, 0, 0, 0);
  part(helmet, ball, shirt, [0, 0.08, -0.05], [0.4, 0.38, 0.39]);
  part(helmet, ball, shade(0x2b4a63), [0, 0.04, 0.14], [0.35, 0.16, 0.28]);

  const legs = [-1, 1].map((side) => {
    const leg = pivot(group, side * 0.15, 0.74, 0);
    part(leg, rod, jeans, [0, -0.32, 0], [0.115, 0.6, 0.115]);
    part(leg, ball, shoes, [0, -0.66, 0.06], [0.13, 0.09, 0.22]);
    return leg;
  });
  const glove = paint(0xe5262b);
  const arms = [-1, 1].map((side) => {
    const arm = pivot(group, side * 0.36, 1.32, 0);
    part(arm, ball, shirt, [0, -0.04, 0], [0.14, 0.15, 0.14]);
    part(arm, rod, shirt, [0, -0.14, 0], [0.105, 0.24, 0.105]);
    part(arm, rod, skin, [0, -0.36, 0], [0.075, 0.36, 0.075]);
    part(arm, ball, skin, [0, -0.57, 0], [0.1, 0.11, 0.1]);
    if (side === 1) return { arm, boxing: null };
    const boxing = pivot(arm, 0, -0.8, 0);
    part(boxing, ball, glove, [0, 0, 0], [0.4, 0.44, 0.4]);
    part(boxing, ball, glove, [0.3, 0.06, 0.1], [0.16, 0.26, 0.18]);
    part(boxing, rod, shoes, [0, 0.36, 0], [0.25, 0.18, 0.25]);
    return { arm, boxing };
  });

  return {
    group,
    pose({ stride, pace, riding, bonking, flying }) {
      const swing = Math.sin(stride * 1.9) * pace * 0.9;
      hairdo.visible = !riding;
      helmet.visible = riding;
      legs.forEach((leg, i) => {
        const side = i ? 1 : -1;
        leg.rotation.x = riding ? -1 : flying ? side * 0.9 : side * swing;
        leg.rotation.z = riding ? side * 0.4 : 0;
      });
      arms.forEach(({ arm, boxing }, i) => {
        const side = i ? 1 : -1;
        const punching = bonking && !!boxing;
        arm.rotation.x = punching ? -1.6 : riding ? -1.25 : flying ? -2.7 : -side * swing;
        arm.rotation.z = flying ? side * 0.6 : riding || punching ? 0 : side * 0.12;
        if (boxing) boxing.visible = punching;
      });
    },
  };
}

export interface BikeModel { group: THREE.Group; roll(distance: number): void }

export function createBike(color: string | number = 0xff4f4f): BikeModel {
  const group = new THREE.Group();
  const body = paint(color);
  const black = paint(0x20262e);
  const metal = paint(0xcfd6dd);
  const wheels = [0.78, -0.72].map((z) => {
    const hub = pivot(group, 0, 0.49, z);
    part(hub, tyre, black, [0, 0, 0], [1, 1, 1]);
    for (const turn of [0, 1, 2]) part(hub, cube, metal, [0, 0, 0], [0.04, 0.62, 0.05], [(turn * Math.PI) / 3, 0, 0]);
    return hub;
  });
  part(group, ball, body, [0, 0.86, 0.22], [0.22, 0.2, 0.42]);
  part(group, cube, black, [0, 0.86, -0.36], [0.32, 0.12, 0.72]);
  part(group, cube, body, [0, 0.84, -0.8], [0.22, 0.1, 0.36], [0.3, 0, 0]);
  part(group, cube, metal, [0, 0.52, 0.02], [0.3, 0.34, 0.5]);
  for (const side of [-1, 1]) {
    part(group, rod, metal, [side * 0.16, 0.86, 0.68], [0.035, 0.86, 0.035], [-0.28, 0, 0]);
    part(group, rod, metal, [side * 0.2, 0.42, -0.5], [0.06, 0.8, 0.06], [Math.PI / 2, 0, 0]);
  }
  part(group, rod, black, [0, 1.24, 0.52], [0.04, 0.86, 0.04], [0, 0, Math.PI / 2]);
  part(group, ball, paint(0xfff3b0), [0, 1.05, 0.76], [0.14, 0.14, 0.1]);
  return {
    group,
    roll(distance) {
      for (const hub of wheels) hub.rotation.x += distance / 0.49;
    },
  };
}

const carPaint = new THREE.MeshLambertMaterial({ vertexColors: true });

/**
 * A car is a dozen boxes and wheels, but they're welded into one mesh so the
 * graphics chip draws it in one go. Twenty cars were 240 draws, which slow laptops felt.
 */
export function createCar(index: number): THREE.Group {
  const parts = carParts(index);
  parts.updateMatrixWorld(true);
  const pieces: THREE.BufferGeometry[] = [];
  parts.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const piece = (node.geometry as THREE.BufferGeometry).clone().applyMatrix4(node.matrixWorld);
    const { r, g, b } = (node.material as THREE.MeshLambertMaterial).color;
    const count = piece.getAttribute('position').count;
    piece.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [r, g, b]).flat(), 3));
    pieces.push(piece);
    (node.material as THREE.Material).dispose();
  });
  const group = new THREE.Group();
  group.add(new THREE.Mesh(mergeGeometries(pieces), carPaint));
  for (const piece of pieces) piece.dispose();
  return group;
}

function carParts(index: number): THREE.Group {
  const group = new THREE.Group();
  const body = paint(CAR_COLORS[index % CAR_COLORS.length]!);
  const glass = paint(0x2b4a63);
  const black = paint(0x20262e);
  part(group, cube, body, [0, 0.75, 0], [2.2, 0.7, 4.7]);
  if (index % 4 === 3) { // A delivery van.
    part(group, cube, body, [0, 1.75, -0.6], [2.15, 1.5, 3.4]);
    part(group, cube, glass, [0, 1.45, 1.2], [2, 0.8, 0.7]);
  } else {
    part(group, cube, glass, [0, 1.35, -0.2], [1.85, 0.6, 2.4]);
    part(group, cube, body, [0, 1.7, -0.2], [1.9, 0.12, 2]);
  }
  part(group, cube, black, [0, 0.5, 0], [2.26, 0.2, 4.8]);
  for (const x of [-1, 1]) {
    for (const z of [-1.5, 1.5]) part(group, wheel, black, [x, 0.42, z], [0.35, 0.42, 0.42]);
    part(group, cube, paint(0xfff6c2), [x * 0.75, 0.8, 2.36], [0.45, 0.22, 0.06]);
    part(group, cube, paint(0xd8303a), [x * 0.75, 0.8, -2.36], [0.45, 0.2, 0.06]);
  }
  return group;
}

/** A name that floats over someone's head and stays the same size on screen. */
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
  g.strokeStyle = '#04182a';
  g.strokeText(text, 18, 34);
  g.fillStyle = color;
  g.fillText(text, 18, 34);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, fog: false }));
  label.scale.set((0.045 * canvas.width) / canvas.height, 0.045, 1);
  return label;
}

/** Stars that circle a dizzy head. */
export function createStars(): THREE.Group {
  const group = new THREE.Group();
  const gold = new THREE.MeshBasicMaterial({ color: 0xffe14d });
  const star = new THREE.OctahedronGeometry(0.13);
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2;
    part(group, star, gold, [Math.sin(angle) * 0.55, 0, Math.cos(angle) * 0.55], [1, 1.4, 1]);
  }
  return group;
}
