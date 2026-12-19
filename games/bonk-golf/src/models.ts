import * as THREE from 'three';

/**
 * People, balls and critters, built from simple shapes. People face +z. The person is the same
 * kind of cartoon person as Bonk Royale's (googly eyes, a silly hat in their colour), written here
 * for golf: a polo shirt in their colour and a putter instead of a gun.
 */

const SKIN = [0xf2c9a1, 0x8d5a3b, 0xd9a272, 0x5f3b28, 0xffdcc0, 0xb97a50];
const SHORTS = [0xf3ead2, 0x2f3b52, 0x8a6f4e, 0x3d3d46];

const ballShape = new THREE.SphereGeometry(1, 18, 14);
const cube = new THREE.BoxGeometry(1, 1, 1);
const rod = new THREE.CylinderGeometry(1, 1, 1, 12);
const capsule = new THREE.CapsuleGeometry(1, 1, 6, 12);
const cone = new THREE.ConeGeometry(1, 1, 14);

type Vec = [number, number, number];

const materials = new Map<string, THREE.MeshStandardMaterial>();
/** Slightly glossy paint, shared between everything of the same colour. */
export function paint(color: THREE.ColorRepresentation, rough = 0.7, metal = 0, glow = 0): THREE.MeshStandardMaterial {
  const key = `${new THREE.Color(color).getHex()}/${rough}/${metal}/${glow}`;
  let material = materials.get(key);
  if (!material) {
    material = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
    if (glow) {
      material.emissive = new THREE.Color(color);
      material.emissiveIntensity = glow;
    }
    materials.set(key, material);
  }
  return material;
}

export function part(
  parent: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, at: Vec, size: Vec, turn: Vec = [0, 0, 0],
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

export const shapes = { ball: ballShape, cube, rod, capsule, cone };

/** A googly eye. Its pupil rolls around inside and settles at the bottom, like a real one. */
function googlyEye(head: THREE.Object3D, x: number) {
  const r = 0.052;
  const eye = pivot(head, x, 0.035, 0.118);
  part(eye, ballShape, paint(0xffffff, 0.15), [0, 0, 0], [r, r, r * 0.55]);
  const pupil = part(eye, ballShape, paint(0x111111, 0.2), [0, -r * 0.45, r * 0.42], [r * 0.5, r * 0.5, r * 0.2]);
  const at = new THREE.Vector2(0, -0.45);
  const speed = new THREE.Vector2();
  return (dt: number, shake: number) => {
    speed.y -= 9 * dt;
    speed.x += (Math.random() - 0.5) * shake * dt * 60;
    speed.y += (Math.random() - 0.45) * shake * dt * 60;
    speed.multiplyScalar(Math.exp(-3 * dt));
    at.addScaledVector(speed, dt);
    if (at.length() > 0.55) {
      at.setLength(0.55);
      const out = at.clone().normalize();
      speed.addScaledVector(out, -1.6 * speed.dot(out));
    }
    pupil.position.set(at.x * r, at.y * r, r * 0.42);
  };
}

/** A golfing hat in the player's colour, different for each player. */
function hat(head: THREE.Object3D, kind: number, team: THREE.Material): (dt: number) => void {
  const white = paint(0xf6f3ea, 0.8);
  switch (kind % 5) {
    case 1: {
      // A bobble hat.
      part(head, ballShape, team, [0, 0.06, -0.01], [0.168, 0.13, 0.172]);
      part(head, rod, white, [0, 0.03, 0], [0.172, 0.04, 0.176]);
      part(head, ballShape, white, [0, 0.21, -0.01], [0.06, 0.06, 0.06]);
      return () => {};
    }
    case 2: {
      // A flat cap.
      part(head, ballShape, team, [0, 0.07, -0.01], [0.17, 0.09, 0.18]);
      part(head, cube, team, [0, 0.06, 0.16], [0.24, 0.02, 0.12], [0.15, 0, 0]);
      return () => {};
    }
    case 3: {
      // A propeller beanie.
      part(head, ballShape, team, [0, 0.05, -0.01], [0.168, 0.14, 0.172]);
      part(head, rod, paint(0x888888, 0.3, 0.8), [0, 0.22, 0], [0.012, 0.08, 0.012]);
      const spinner = pivot(head, 0, 0.26, 0);
      part(spinner, cube, paint(0xff3b3b, 0.5), [0.1, 0, 0], [0.2, 0.012, 0.05], [0.3, 0, 0]);
      part(spinner, cube, paint(0x3b8bff, 0.5), [-0.1, 0, 0], [0.2, 0.012, 0.05], [-0.3, 0, 0]);
      return (dt) => { spinner.rotation.y += dt * 14; };
    }
    case 4: {
      // A sun visor and a sweatband.
      part(head, rod, white, [0, 0.04, 0], [0.165, 0.045, 0.17]);
      part(head, cube, team, [0, 0.05, 0.17], [0.26, 0.02, 0.14], [0.1, 0, 0]);
      return () => {};
    }
    default: {
      // A baseball cap.
      part(head, ballShape, team, [0, 0.06, -0.01], [0.17, 0.12, 0.178]);
      part(head, cube, team, [0, 0.03, 0.17], [0.2, 0.02, 0.16]);
      part(head, ballShape, white, [0, 0.18, -0.01], [0.025, 0.02, 0.025]);
      return () => {};
    }
  }
}

/** What a person is doing (see `pose`). */
export type Reaction = 'none' | 'cheer' | 'dance' | 'facepalm' | 'stumble';

export interface PersonModel {
  group: THREE.Group;
  /**
   * `stride` is how far they've walked (for the steps), `moving` 0 to 1. `swing` is the putter:
   * -1 drawn all the way back, 0 at the ball, 1 swung all the way through. `react` is a reaction,
   * `reactFor` how long it's been going.
   */
  pose(p: { stride: number; moving: number; swing: number; react: Reaction; reactFor: number; dt: number }): void;
}

/**
 * A golfer in their own colour, holding a putter. `look` picks their skin, shorts and hat. They
 * stand side-on to the ball: the ball is in front of them (+z) and the putt goes along +x.
 */
export function createPerson(color: string, look: number): PersonModel {
  const group = new THREE.Group();
  const body = pivot(group, 0, 0, 0);
  const team = paint(color, 0.55);
  const skin = paint(SKIN[look % SKIN.length]!, 0.6);
  const shorts = paint(SHORTS[look % SHORTS.length]!, 0.9);
  const shoes = paint(0xf4f4f4, 0.5);

  // A polo shirt in their colour, with a white collar, and shorts.
  part(body, capsule, team, [0, 1.2, 0], [0.24, 0.2, 0.17]);
  part(body, rod, paint(0xffffff, 0.6), [0, 1.43, 0], [0.11, 0.04, 0.1]);
  part(body, capsule, shorts, [0, 0.9, 0], [0.21, 0.1, 0.15], [0, 0, Math.PI / 2]);
  part(body, cube, paint(0x3a2a1c, 0.6), [0, 0.97, 0], [0.45, 0.05, 0.31]);
  part(body, rod, skin, [0, 1.47, 0], [0.065, 0.1, 0.065]);

  const head = pivot(body, 0, 1.6, 0);
  part(head, ballShape, skin, [0, 0, 0], [0.15, 0.17, 0.155]);
  part(head, ballShape, skin, [0, -0.025, 0.155], [0.03, 0.035, 0.03]);
  for (const side of [-1, 1]) part(head, ballShape, skin, [side * 0.15, 0, 0], [0.025, 0.045, 0.03]);
  const mouth = part(head, ballShape, paint(0x5a1f1f, 0.6), [0, -0.085, 0.12], [0.06, 0.022, 0.03]);
  const eyes = [googlyEye(head, -0.06), googlyEye(head, 0.06)];
  const hatTick = hat(head, look, team);

  const legs = [-1, 1].map((side) => {
    const leg = pivot(body, side * 0.12, 0.92, 0);
    part(leg, capsule, skin, [0, -0.3, 0], [0.075, 0.3, 0.075]);
    part(leg, capsule, shorts, [0, -0.1, 0], [0.09, 0.12, 0.09]);
    const knee = pivot(leg, 0, -0.47, 0);
    part(knee, capsule, skin, [0, -0.2, 0], [0.07, 0.24, 0.07]);
    part(knee, cube, shoes, [0, -0.42, 0.05], [0.13, 0.1, 0.26]);
    return { leg, knee };
  });

  // Both arms hold the putter, and swing it together like a pendulum from the shoulders.
  const arms = pivot(body, 0, 1.36, 0.02);
  for (const side of [-1, 1]) {
    part(arms, capsule, team, [side * 0.2, -0.02, 0.02], [0.08, 0.08, 0.08]);
    part(arms, capsule, skin, [side * 0.1, -0.2, 0.17], [0.055, 0.2, 0.055], [-0.7, 0, -side * 0.45]);
  }
  part(arms, ballShape, paint(0xffffff, 0.8), [0, -0.33, 0.3], [0.07, 0.07, 0.07]);
  // The putter: a shaft from the hands to a head on the ground, by the ball.
  const putter = pivot(arms, 0, -0.33, 0.3);
  const shaftLength = 1.0;
  const lean = Math.atan2(0.45, shaftLength);
  part(putter, rod, paint(0xc9ccd2, 0.25, 0.9), [0, -shaftLength / 2, 0.22], [0.016, shaftLength, 0.016], [lean, 0, 0]);
  part(putter, rod, paint(0x222222, 0.6), [0, 0.05, 0], [0.026, 0.14, 0.026]);
  part(putter, cube, paint(0x9aa0a8, 0.3, 0.9), [0.05, -shaftLength + 0.03, 0.45], [0.2, 0.06, 0.06]);

  return {
    group,
    pose({ stride, moving, swing, react, reactFor, dt }) {
      const time = performance.now() / 1000;
      const step = Math.sin(stride * 3.2) * moving;
      legs.forEach(({ leg, knee }, i) => {
        const side = i ? 1 : -1;
        leg.rotation.set(step * side * 0.7, 0, 0);
        knee.rotation.x = Math.max(0, -step * side) * 0.9;
      });
      body.position.y = Math.abs(Math.sin(stride * 3.2)) * 0.06 * moving;
      body.rotation.set(0.08 * moving, 0, 0);
      head.rotation.set(0.35 * (1 - moving), 0, 0);
      head.position.y = 1.6;
      mouth.scale.set(0.06, 0.022, 0.03);
      // Address: bent over the ball, the putter swinging along +x.
      arms.rotation.set(0, 0, swing * 0.75);
      arms.position.set(0, 1.36, 0.02);
      body.rotation.x += 0.18 * (1 - moving);

      let shake = moving * 0.6 + Math.abs(swing) * 0.3;
      if (react === 'cheer') {
        // A fist pump: putter up in the air, and a hop.
        arms.rotation.set(-2.6 + Math.sin(reactFor * 14) * 0.25, 0, 0);
        body.position.y = Math.abs(Math.sin(reactFor * 7)) * 0.25;
        body.rotation.x = 0;
        head.rotation.x = -0.25;
        mouth.scale.set(0.07, 0.05, 0.03);
        shake = 1;
      } else if (react === 'dance') {
        // A little dance: hips wiggle, arms up and swaying.
        const beat = reactFor * 9;
        body.rotation.set(0, Math.sin(beat / 2) * 0.5, Math.sin(beat) * 0.15);
        body.position.y = Math.abs(Math.sin(beat)) * 0.12;
        arms.rotation.set(-2.2, 0, Math.sin(beat) * 0.5);
        legs.forEach(({ leg }, i) => leg.rotation.set(Math.sin(beat + i * Math.PI) * 0.4, 0, 0));
        head.rotation.set(-0.2, 0, Math.sin(beat) * 0.2);
        mouth.scale.set(0.07, 0.05, 0.03);
        shake = 1;
      } else if (react === 'facepalm') {
        // A hand to the face, and a slump.
        arms.rotation.set(-1.6, 0, 0.3);
        arms.position.set(0.05, 1.38, 0.1);
        body.rotation.x = 0.35;
        head.rotation.set(0.6, 0, Math.sin(time * 3) * 0.1);
        mouth.scale.set(0.05, 0.012, 0.03);
      } else if (react === 'stumble') {
        // Knocked off balance: wobbling side to side, arms out.
        const wobble = Math.sin(reactFor * 16) * Math.max(0, 1 - reactFor);
        body.rotation.set(0.1, 0, wobble * 0.35);
        arms.rotation.set(-0.6, 0, wobble);
        shake = 4;
      }
      for (const eye of eyes) eye(dt, shake);
      hatTick(dt);
    },
  };
}

/** A golf ball in the player's colour. */
export function createBall(color: string): THREE.Mesh {
  const mesh = new THREE.Mesh(ballShape, paint(color, 0.3));
  mesh.castShadow = true;
  return mesh;
}

/** A name on a little flag, as a sprite that's always the same size on screen. */
export function createLabel(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  const g = canvas.getContext('2d')!;
  const font = '800 40px "Nunito Variable", sans-serif';
  g.font = font;
  const width = Math.ceil(g.measureText(text).width) + 40;
  canvas.width = width + 8;
  canvas.height = 96;
  g.font = font;
  // The pole, then the flag in their colour with the name on it.
  g.fillStyle = '#ffffff';
  g.fillRect(4, 4, 5, 88);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(9, 4);
  g.lineTo(9 + width, 4);
  g.lineTo(9 + width - 12, 30);
  g.lineTo(9 + width, 56);
  g.lineTo(9, 56);
  g.closePath();
  g.fill();
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.lineWidth = 8;
  g.strokeStyle = '#04182a';
  g.strokeText(text, 16, 31);
  g.fillStyle = '#ffffff';
  g.fillText(text, 16, 31);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map, sizeAttenuation: false, fog: false, depthTest: false }));
  label.center.set(0, 0);
  label.scale.set((0.06 * canvas.width) / canvas.height, 0.06, 1);
  label.renderOrder = 5;
  return label;
}

/** A bumper crab: red, with googly eyes on stalks, snapping claws and walking legs. */
export function createCrab(): { group: THREE.Group; walk(t: number): void } {
  const group = new THREE.Group();
  const red = paint(0xff5a3c, 0.5);
  const dark = paint(0xc8341f, 0.6);
  part(group, ballShape, red, [0, 0.38, 0], [0.62, 0.3, 0.48]);
  const claws: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const stalk = pivot(group, side * 0.16, 0.62, 0.3);
    part(stalk, rod, red, [0, 0.08, 0], [0.03, 0.16, 0.03]);
    part(stalk, ballShape, paint(0xffffff, 0.2), [0, 0.2, 0], [0.09, 0.09, 0.09]);
    part(stalk, ballShape, paint(0x111111, 0.2), [0, 0.2, 0.07], [0.045, 0.045, 0.03]);
    const claw = pivot(group, side * 0.6, 0.45, 0.35);
    part(claw, ballShape, dark, [0, 0, 0.12], [0.2, 0.14, 0.22]);
    part(claw, cube, dark, [side * -0.06, 0, 0.32], [0.08, 0.08, 0.2]);
    claws.push(claw);
  }
  const legs: THREE.Mesh[] = [];
  for (const side of [-1, 1]) {
    for (let i = 0; i < 3; i++) {
      legs.push(part(group, capsule, dark, [side * 0.55, 0.18, -0.2 + i * 0.2], [0.04, 0.18, 0.04], [0, 0, side * 0.9]));
    }
  }
  return {
    group,
    walk(t) {
      legs.forEach((leg, i) => { leg.rotation.x = Math.sin(t * 14 + i * 1.7) * 0.5; });
      claws.forEach((claw, i) => { claw.rotation.y = Math.sin(t * 5 + i * Math.PI) * 0.4; });
    },
  };
}

/** A palm tree. */
export function createPalm(height: number, lean: number): THREE.Group {
  const group = new THREE.Group();
  const bark = paint(0x9a6b3f, 0.9);
  const leaf = paint(0x2fae4e, 0.7);
  const segments = 6;
  let x = 0;
  for (let i = 0; i < segments; i++) {
    const y = (i + 0.5) * (height / segments);
    x = Math.sin((i / segments) * 1.2) * lean;
    part(group, rod, bark, [x, y, 0], [0.22 - i * 0.015, height / segments + 0.05, 0.22 - i * 0.015], [0, 0, -lean * 0.15]);
  }
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const frond = pivot(group, x, height, 0);
    frond.rotation.set(0, a, 0);
    part(frond, cube, leaf, [0, -0.2, 1.1], [0.5, 0.05, 2.2], [0.35, 0, 0]);
  }
  part(group, ballShape, paint(0x6b4a2b, 0.7), [x + 0.15, height - 0.2, 0.1], [0.18, 0.18, 0.18]);
  return group;
}

/** A spinning power-up box with a question mark. `glow` is how bright it shines (above 1 glows with bloom on). */
export function createBox(glow = 0.4): THREE.Group {
  const group = new THREE.Group();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#ffd23f';
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = '#b37400';
  g.lineWidth = 6;
  g.strokeRect(3, 3, 58, 58);
  g.fillStyle = '#ffffff';
  g.font = '900 46px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('?', 32, 35);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.MeshStandardMaterial({ map, roughness: 0.4, emissive: 0xffb000, emissiveIntensity: glow });
  part(group, cube, material, [0, 0, 0], [0.7, 0.7, 0.7]);
  return group;
}
