import * as THREE from 'three';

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
  /** Seconds, for things that wobble and spin. */
  time: number;
}

/** How high a stomp's hop goes, in meters. */
const HOP_HEIGHT = 1.1;

/** A chunky character, 1.9 m tall, all in their player's color. */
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
    part(leg, ball, dark, [0, -0.35, 0.08], [0.22, 0.17, 0.32]);
    return leg;
  });
  const arms = [-1, 1].map((side) => {
    const arm = pivot(body, side * 0.5, 0.98, 0);
    part(arm, ball, skin, [side * 0.1, -0.22, 0], [0.15, 0.28, 0.16]);
    part(arm, ball, pale, [side * 0.13, -0.48, 0.02], [0.15, 0.15, 0.15]);
    return arm;
  });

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
    pose({ stride, pace, hop, stumbling, safe, time }: Pose) {
      const swing = Math.sin(stride * 2.4) * pace;
      feet.forEach((foot, i) => { foot.rotation.x = (i ? 1 : -1) * swing * 0.9 - hop * 0.7; });
      arms.forEach((arm, i) => {
        const side = i ? 1 : -1;
        arm.rotation.x = -side * swing * 0.8;
        // Arms up in a hop, and flailing in a stumble.
        arm.rotation.z = side * (0.15 + hop * 2 + (stumbling ? 1.2 + Math.sin(time * 30 + i) * 0.5 : 0));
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

/** Words that float in the park and stay the same size on screen (see `sizeLabel`). */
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
