import * as THREE from 'three';
import type { PowerKind } from './shared.ts';

/** The players, built from simple chunky shapes, and the words that float over them. They face +z. */

const ball = new THREE.SphereGeometry(1, 18, 14);
const star = new THREE.OctahedronGeometry(1, 0);

type Vec = [number, number, number];

function part(parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, at: Vec, size: Vec): THREE.Mesh {
  const mesh = new THREE.Mesh(shape, material);
  mesh.position.set(...at);
  mesh.scale.set(...size);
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
  /** How high off the ground they are, from 0 to 1. */
  hop: number;
  stumbling: boolean;
  /** Can't be stomped just now: they're in a bubble. */
  safe: boolean;
  /** The power-up they're using, or null. It flickers just before it wears off. */
  power: PowerKind | null;
  /** Seconds, for things that wobble and spin. */
  time: number;
}

/** What each power-up is called, and its color. */
export const POWERS: Record<PowerKind, { name: string; icon: string; color: string }> = {
  umbrella: { name: 'Umbrella', icon: '☂️', color: '#4fc3ff' },
  stretch: { name: 'Stretch', icon: '↔️', color: '#d08bff' },
  shoes: { name: 'Speedy shoes', icon: '👟', color: '#ff8a3d' },
};

/** Eight wedges in two colors on a stick. Its middle is where the hand goes. */
function createUmbrella(color: THREE.ColorRepresentation) {
  const group = new THREE.Group();
  const colors = [color, 0xffffff].map((c) => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide }));
  for (let i = 0; i < 8; i++) {
    const wedge = new THREE.SphereGeometry(1, 3, 5, (i * Math.PI) / 4, Math.PI / 4, 0, Math.PI / 2);
    part(group, wedge, colors[i % 2]!, [0, 0.95, 0], [0.95, 0.5, 0.95]);
  }
  const wood = new THREE.MeshLambertMaterial({ color: 0x6b4226 });
  part(group, new THREE.CylinderGeometry(0.035, 0.035, 1.7, 6), wood, [0, 0.7, 0], [1, 1, 1]);
  return group;
}

/** One running shoe, pointing to +z. */
function createShoe() {
  const group = new THREE.Group();
  const red = new THREE.MeshLambertMaterial({ color: 0xff5a2b });
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const yellow = new THREE.MeshLambertMaterial({ color: 0xffe14d });
  part(group, ball, white, [0, -0.09, 0.02], [0.27, 0.1, 0.44]);
  part(group, ball, red, [0, 0.02, 0.02], [0.24, 0.17, 0.4]);
  part(group, ball, red, [0, 0.15, -0.16], [0.2, 0.2, 0.2]);
  for (const side of [-1, 1]) part(group, ball, yellow, [side * 0.24, 0.14, -0.2], [0.05, 0.16, 0.24]).rotation.x = 0.5;
  return group;
}

/** An arrow with a point at both ends. */
function createArrows() {
  const group = new THREE.Group();
  const purple = new THREE.MeshLambertMaterial({ color: 0xb45cff });
  part(group, new THREE.BoxGeometry(1, 1, 1), purple, [0, 0, 0], [0.9, 0.24, 0.24]);
  for (const side of [-1, 1]) {
    part(group, new THREE.ConeGeometry(0.36, 0.5, 4), purple, [side * 0.65, 0, 0], [1, 1, 1]).rotation.z = -side * Math.PI / 2;
  }
  return group;
}

/** The power-up waiting to be taken: its shape floating and turning over a ring, with its name over it. */
export function createPowerUp() {
  const group = new THREE.Group();
  const spin = pivot(group, 0, 1, 0);
  const shoes = new THREE.Group();
  for (const side of [-1, 1]) {
    const shoe = createShoe();
    shoe.position.x = side * 0.32;
    shoes.add(shoe);
  }
  shoes.scale.setScalar(1.45);
  const umbrella = createUmbrella(POWERS.umbrella.color);
  umbrella.position.y = -0.4;
  const shapes: Record<PowerKind, THREE.Group> = { umbrella, stretch: createArrows(), shoes };
  spin.add(...Object.values(shapes));
  const ring = createRing();
  group.add(ring.mesh);
  const labels = {} as Record<PowerKind, THREE.Sprite>;
  for (const kind of Object.keys(POWERS) as PowerKind[]) {
    labels[kind] = createLabel(POWERS[kind].name, POWERS[kind].color);
    labels[kind].position.y = 3.3;
    group.add(labels[kind]);
  }
  group.visible = false;
  let age = 0;
  let last = '';
  return {
    group,
    labels: Object.values(labels),
    show(at: { kind: PowerKind; x: number; z: number } | null, dt: number, time: number) {
      group.visible = at !== null;
      const now = at ? `${at.kind} ${at.x} ${at.z}` : '';
      if (now !== last) age = 0;
      last = now;
      if (!at) return;
      age += dt;
      group.position.set(at.x, 0, at.z);
      for (const kind of Object.keys(POWERS) as PowerKind[]) shapes[kind].visible = labels[kind].visible = kind === at.kind;
      // It pops up out of the ground.
      spin.scale.setScalar(1.15 * Math.min(1, age * 4));
      spin.position.y = 1 + Math.sin(time * 3) * 0.12;
      spin.rotation.y = time * 1.8;
      ring.show(POWERS[at.kind].color, 1.05 + Math.sin(time * 5) * 0.1);
    },
  };
}

/** A bright ring on the ground, round a power-up or someone using one. */
function createRing() {
  const material = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 32).rotateX(-Math.PI / 2), material);
  mesh.position.y = 0.09;
  mesh.renderOrder = 4;
  return {
    mesh,
    show(color: string, size: number) {
      material.color.set(color);
      mesh.scale.setScalar(size);
    },
  };
}

/** How high a stomp's hop goes, in meters. */
const HOP_HEIGHT = 1.1;

/** A chunky character, 1.9 m tall, all in their player's color, with an umbrella and shoes for the power-ups. */
export function createPerson(color: string) {
  const group = new THREE.Group();
  const body = pivot(group, 0, 0, 0);
  const main = new THREE.Color(color);
  const skin = new THREE.MeshLambertMaterial({ color: main });
  const pale = new THREE.MeshLambertMaterial({ color: main.clone().lerp(new THREE.Color(0xffffff), 0.55) });
  const dark = new THREE.MeshLambertMaterial({ color: main.clone().multiplyScalar(0.45) });
  const white = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const black = new THREE.MeshLambertMaterial({ color: 0x14202b });

  part(body, ball, skin, [0, 0.72, 0], [0.56, 0.52, 0.48]);
  part(body, ball, pale, [0, 0.7, 0.14], [0.38, 0.38, 0.38]);
  const head = pivot(body, 0, 1.4, 0);
  part(head, ball, skin, [0, 0, 0], [0.5, 0.5, 0.48]);
  for (const side of [-1, 1]) {
    part(head, ball, skin, [side * 0.34, 0.36, -0.02], [0.17, 0.17, 0.12]);
    part(head, ball, white, [side * 0.19, 0.08, 0.38], [0.15, 0.18, 0.12]);
    part(head, ball, black, [side * 0.18, 0.08, 0.47], [0.075, 0.1, 0.06]);
  }
  const feet = [-1, 1].map((side) => {
    const leg = pivot(body, side * 0.26, 0.5, 0);
    const foot = part(leg, ball, dark, [0, -0.35, 0.08], [0.22, 0.17, 0.32]);
    const shoe = createShoe();
    shoe.position.set(0, -0.32, 0.08);
    leg.add(shoe);
    return { leg, foot, shoe };
  });
  const arms = [-1, 1].map((side) => {
    const arm = pivot(body, side * 0.5, 0.98, 0);
    part(arm, ball, skin, [side * 0.1, -0.22, 0], [0.15, 0.28, 0.16]);
    part(arm, ball, pale, [side * 0.13, -0.48, 0.02], [0.15, 0.15, 0.15]);
    return arm;
  });

  // Held up in the right hand, leaning over their head.
  const umbrella = createUmbrella(main);
  umbrella.position.set(0.42, 1.55, 0.05);
  umbrella.rotation.z = 0.3;
  body.add(umbrella);
  const ring = createRing();
  group.add(ring.mesh);

  // Stars going round their head while they stumble.
  const stars = pivot(group, 0, 2.15, 0);
  const gold = new THREE.MeshBasicMaterial({ color: 0xffe14d });
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    part(stars, star, gold, [Math.cos(a) * 0.65, 0, Math.sin(a) * 0.65], [0.17, 0.17, 0.17]);
  }
  const bubble = part(
    group, ball, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.25, depthWrite: false }),
    [0, 1, 0], [1.05, 1.2, 1.05],
  );
  bubble.renderOrder = 6;

  return {
    group,
    pose({ stride, pace, hop, stumbling, safe, power, time }: Pose) {
      const swing = Math.sin(stride * 2.4) * pace;
      feet.forEach(({ leg, foot, shoe }, i) => {
        leg.rotation.x = (i ? 1 : -1) * swing * 0.9 - hop * 0.7;
        shoe.visible = power === 'shoes';
        foot.visible = !shoe.visible;
      });
      umbrella.visible = power === 'umbrella';
      ring.mesh.visible = power !== null;
      if (power) ring.show(POWERS[power].color, 0.95 + Math.sin(time * 6) * 0.06);
      arms.forEach((arm, i) => {
        const side = i ? 1 : -1;
        arm.rotation.x = -side * swing * 0.8;
        // Arms up in a hop, and flailing in a stumble.
        arm.rotation.z = side * (0.15 + hop * 2 + (stumbling ? 1.2 + Math.sin(time * 30 + i) * 0.5 : 0));
        // Holding the umbrella up.
        if (i === 1 && power === 'umbrella') arm.rotation.set(0, 0, 2.6);
      });
      body.position.y = hop * HOP_HEIGHT + Math.abs(swing) * 0.06;
      body.rotation.z = stumbling ? Math.sin(time * 22) * 0.35 : swing * 0.06;
      body.rotation.x = stumbling ? 0.35 : 0;
      stars.visible = stumbling;
      stars.rotation.y = time * 7;
      bubble.visible = safe && !stumbling;
    },
  };
}

/** Words that float over the ground and stay the same size on screen (see `sizeLabel`). */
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
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, depthTest: false }));
  label.userData.wide = canvas.width / canvas.height;
  label.renderOrder = 10;
  return label;
}

/** `tall` is a share of the screen's height, as three.js measures it: see `View.label` in view.ts. */
export function sizeLabel(label: THREE.Sprite, tall: number): void {
  label.scale.set(tall * (label.userData.wide as number), tall, 1);
}
