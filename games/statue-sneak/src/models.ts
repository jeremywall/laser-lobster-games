import * as THREE from 'three';

/** Statues, the guard, and the treasure, built from simple shapes. They all face +z. */

const ball = new THREE.SphereGeometry(1, 16, 12);
const rod = new THREE.CylinderGeometry(1, 1, 1, 10);
const cube = new THREE.BoxGeometry(1, 1, 1);
const STONE = 0xc9c2b4;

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
  mesh.castShadow = true;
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
  /** 0 is standing still and 1 is walking. */
  pace: number;
}

export interface PersonModel { group: THREE.Group; pose(p: Pose): void }

/**
 * A person: the guard in a uniform and cap with a flashlight, or a statue in carved stone
 * tinted with its player's color, standing on a little plinth of its own.
 */
export function createPerson(color: string, guard: boolean): PersonModel {
  const group = new THREE.Group();
  const tint = new THREE.Color(color).lerp(new THREE.Color(STONE), 0.4);
  const stone = paint(tint);
  const dark = paint(tint.clone().multiplyScalar(0.55));
  const shirt = guard ? paint(0x2c4a7a) : stone;
  const trousers = guard ? paint(0x1d2a40) : stone;
  const skin = guard ? paint(0xe0b48c) : stone;
  const eyes = guard ? paint(0x14202b) : dark;

  part(group, ball, shirt, [0, 1.06, 0], [0.34, 0.42, 0.24]);
  part(group, ball, trousers, [0, 0.76, 0], [0.29, 0.18, 0.23]);
  part(group, rod, skin, [0, 1.46, 0], [0.1, 0.16, 0.1]);
  const head = pivot(group, 0, 1.76, 0);
  part(head, ball, skin, [0, 0, 0], [0.31, 0.33, 0.3]);
  for (const side of [-1, 1]) part(head, ball, eyes, [side * 0.11, 0.03, 0.28], [0.045, 0.065, 0.03]);
  if (guard) {
    // A cap with a peak, and a badge.
    part(head, ball, trousers, [0, 0.14, -0.02], [0.33, 0.2, 0.32]);
    part(head, rod, trousers, [0, 0.13, 0.25], [0.2, 0.03, 0.14]);
    part(group, cube, paint(0xffd23d), [0.14, 1.22, 0.22], [0.08, 0.1, 0.04]);
  } else {
    // Carved curls, so a statue never looks like a person.
    for (const [x, y, z] of [[-0.15, 0.22, 0.05], [0.15, 0.22, 0.05], [0, 0.27, -0.05], [-0.2, 0.08, -0.12], [0.2, 0.08, -0.12]] as Vec[]) {
      part(head, ball, dark, [x, y, z], [0.12, 0.12, 0.12]);
    }
  }

  const legs = [-1, 1].map((side) => {
    const leg = pivot(group, side * 0.15, 0.74, 0);
    part(leg, rod, trousers, [0, -0.32, 0], [0.115, 0.6, 0.115]);
    part(leg, ball, guard ? paint(0x14202b) : stone, [0, -0.66, 0.06], [0.13, 0.09, 0.22]);
    return leg;
  });
  const arms = [-1, 1].map((side) => {
    const arm = pivot(group, side * 0.36, 1.32, 0);
    part(arm, ball, shirt, [0, -0.04, 0], [0.14, 0.15, 0.14]);
    part(arm, rod, shirt, [0, -0.2, 0], [0.1, 0.36, 0.1]);
    part(arm, rod, skin, [0, -0.45, 0], [0.075, 0.2, 0.075]);
    part(arm, ball, skin, [0, -0.57, 0], [0.1, 0.11, 0.1]);
    return arm;
  });
  if (guard) {
    // The flashlight, held out in the right hand.
    const torch = pivot(arms[0]!, 0, -0.6, 0.1);
    part(torch, rod, paint(0x30343a), [0, 0, 0.1], [0.07, 0.34, 0.07], [Math.PI / 2, 0, 0]);
    part(torch, rod, new THREE.MeshBasicMaterial({ color: 0xfff4c2 }), [0, 0, 0.28], [0.1, 0.06, 0.1], [Math.PI / 2, 0, 0]);
  } else {
    // The statue's own little plinth, so it looks carved even off its pedestal.
    part(group, cube, dark, [0, 0.04, 0], [0.75, 0.08, 0.75]);
  }

  return {
    group,
    pose({ stride, pace }) {
      const swing = Math.sin(stride * 1.9) * pace * 0.9;
      legs.forEach((leg, i) => { leg.rotation.x = (i ? 1 : -1) * swing; });
      arms.forEach((arm, i) => {
        const side = i ? 1 : -1;
        // The guard holds the flashlight out in front; a still statue strikes a pose.
        if (guard && i === 0) {
          arm.rotation.set(-1.35, 0, 0);
          return;
        }
        arm.rotation.x = guard ? -side * swing : -side * swing + (1 - pace) * (i ? -2.4 : -0.5);
        arm.rotation.z = side * (0.12 + (guard ? 0 : (1 - pace) * 0.25));
      });
    },
  };
}

/** The treasure: a big glowing gem in a gold setting. */
export function createTreasure(): THREE.Group {
  const group = new THREE.Group();
  const gem = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.42, 0),
    new THREE.MeshLambertMaterial({ color: 0x7ff0ff, emissive: 0x1d8fb0 }),
  );
  gem.scale.set(1, 1.35, 1);
  gem.position.y = 0.55;
  gem.castShadow = true;
  const gold = new THREE.MeshLambertMaterial({ color: 0xffc933, emissive: 0x5a3c00 });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.07, 8, 20).rotateX(Math.PI / 2), gold);
  ring.position.y = 0.5;
  group.add(gem, ring);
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
